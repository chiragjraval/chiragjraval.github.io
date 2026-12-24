from __future__ import annotations

import json
from datetime import date, timedelta
from pathlib import Path

import pytest

from ltb_yfinance.analytics import (
    IndicatorRow,
    IndicatorSeries,
    analyze_breakouts,
    calculate_ema,
    compute_durability,
    compute_indicator_series,
    percent_strictly_lower,
)
from ltb_yfinance.models import DailyBar, QuarterlyResult
from ltb_yfinance.overrides import (
    CorporateActionOverride,
    OverrideValidationError,
    apply_overrides_to_daily_bars,
    load_overrides,
    parse_overrides_data,
    validate_overrides_data,
)


def _daily(day: int, *, price: float = 100.0, volume: float = 1000.0) -> DailyBar:
    return DailyBar(
        date=date(2026, 1, 1) + timedelta(days=day),
        open=price,
        high=price,
        low=price,
        close=price,
        volume=volume,
    )


def test_ema_seed_reset_and_strict_percentile() -> None:
    values = [float(value) for value in range(1, 11)]
    ema = calculate_ema(values, 3)
    assert ema[:2] == [None, None]
    assert ema[2] == pytest.approx(2.0)
    expected = 4.0 * 0.5 + 2.0 * 0.5
    assert ema[3] == pytest.approx(expected)

    reset = calculate_ema([1.0, 2.0, 3.0, None, 4.0, 5.0, 6.0], 3)
    assert reset[2] == pytest.approx(2.0)
    assert reset[3:6] == [None, None, None]
    assert reset[6] == pytest.approx(5.0)

    assert percent_strictly_lower(2.0, []) is None
    assert percent_strictly_lower(2.0, [1.0, 2.0, 3.0, None]) == pytest.approx(100.0 / 3.0)
    assert percent_strictly_lower(1.0, [1.0, 2.0]) == pytest.approx(0.0)


def test_indicator_dual_momentum_and_ema_volume() -> None:
    start = date(2025, 1, 3)
    dates = [start + timedelta(days=7 * index) for index in range(60)]
    closes = [100.0 + index for index in range(60)]
    volumes = [10.0 + (index % 2) for index in range(60)]
    benchmark_dates = list(dates)
    benchmark_closes = [200.0] * len(dates)

    series = compute_indicator_series(
        dates,
        closes,
        volumes,
        benchmark_dates,
        benchmark_closes,
        is_benchmark=False,
    )
    assert len(series) == 60
    assert series.row(48).ema50 is None
    assert series.row(49).ema50 == pytest.approx(124.5)
    assert series.row(49).volume_ema50 == pytest.approx(10.5)
    assert series.row(25).roc26 is None
    assert series.row(26).roc26 == pytest.approx(0.26)
    assert series.row(26).benchmark_roc26 == pytest.approx(0.0)
    assert series.row(27).roc26 == pytest.approx(127.0 / 101.0 - 1.0)
    assert series.row(27).absolute_score == pytest.approx(0.0)
    assert series.row(27).relative_return == pytest.approx(127.0 / 101.0 - 1.0)
    assert series.row(27).relative_score == pytest.approx(0.0)
    assert series.row(27).momentum_score == pytest.approx(0.0)
    assert series.row(52).roc13 == pytest.approx(152.0 / 139.0 - 1.0)
    assert series.row(52).roc26 == pytest.approx(152.0 / 126.0 - 1.0)
    assert series.row(52).roc52 == pytest.approx(152.0 / 100.0 - 1.0)

    benchmark_series = compute_indicator_series(
        dates,
        closes,
        None,
        benchmark_dates,
        benchmark_closes,
        is_benchmark=True,
    )
    assert benchmark_series.row(26).relative_return == pytest.approx(0.0)
    assert benchmark_series.row(26).relative_score == pytest.approx(50.0)
    assert benchmark_series.row(26).momentum_score is None


def test_durability_ttm_scores_and_quarter_join() -> None:
    rows = [
        QuarterlyResult.from_metrics(date(2024, 3, 31), 100.0, 20.0, 10.0, 5.0),
        QuarterlyResult.from_metrics(date(2024, 6, 30), 110.0, 20.0, 10.0, 5.0),
        QuarterlyResult.from_metrics(date(2024, 9, 30), 120.0, 20.0, 10.0, 5.0),
        QuarterlyResult.from_metrics(date(2024, 12, 31), 130.0, 20.0, 10.0, 5.0),
        QuarterlyResult.from_metrics(date(2025, 3, 31), 140.0, 20.0, 10.0, 5.0),
        QuarterlyResult.from_metrics(date(2025, 6, 30), 100.0, 20.0, 10.0, 5.0),
    ]
    durability = compute_durability(rows)
    assert durability[0].sales_ttm is None
    assert durability[3].sales_ttm == pytest.approx(460.0)
    assert durability[3].gross_profit_ttm == pytest.approx(92.0)
    assert durability[3].net_profit_ttm == pytest.approx(23.0)
    assert durability[3].sales_durability is None
    assert durability[3].prior_quarter_count == 0

    assert durability[4].sales_ttm == pytest.approx(500.0)
    assert durability[4].sales_durability == pytest.approx(100.0)
    assert durability[4].net_profit_durability == pytest.approx(100.0)
    assert durability[4].fundamentals_score == pytest.approx(100.0)
    assert durability[4].prior_quarter_count == 1

    assert durability[5].sales_ttm == pytest.approx(490.0)
    assert durability[5].sales_durability == pytest.approx(50.0)
    assert durability[5].net_profit_ttm == pytest.approx(24.5)
    assert durability[5].net_profit_durability == pytest.approx(50.0)
    assert durability[5].fundamentals_score == pytest.approx(50.0)
    assert durability[5].prior_quarter_count == 2


def test_peak_breakout_buffer_exit_and_fundamental_join() -> None:
    start = date(2025, 1, 3)
    rows: list[IndicatorRow] = []
    for index in range(26):
        if index <= 4:
            price, ema = 90.0, 80.0
        elif index == 5:
            price, ema = 100.0, 80.0
        elif index <= 11:
            price, ema = 90.0, 80.0
        elif index == 12:
            price, ema = 102.5, 95.0
        elif index == 13:
            price, ema = 100.0, 105.0
        else:
            price, ema = 90.0, 105.0
        rows.append(
            IndicatorRow(
                date=start + timedelta(days=7 * index),
                price=price,
                ema50=ema,
                volume=1000.0,
                volume_ema50=1000.0,
                roc13=None,
                roc26=None,
                roc52=None,
                benchmark_roc26=None,
                relative_return=None,
                absolute_score=None,
                relative_score=None,
                momentum_score=88.0 if index == 12 else None,
            )
        )
    series = IndicatorSeries(tuple(rows))
    quarterly = compute_durability(
        [
            QuarterlyResult.from_metrics(date(2024, 3, 31), 100.0, 20.0, 10.0, 5.0),
            QuarterlyResult.from_metrics(date(2024, 6, 30), 110.0, 20.0, 10.0, 5.0),
            QuarterlyResult.from_metrics(date(2024, 9, 30), 120.0, 20.0, 10.0, 5.0),
            QuarterlyResult.from_metrics(date(2024, 12, 31), 130.0, 20.0, 10.0, 5.0),
            QuarterlyResult.from_metrics(date(2025, 1, 31), 140.0, 20.0, 10.0, 5.0),
        ]
    )
    analysis = analyze_breakouts(series, date(2025, 7, 4), "stock:1", quarterly)
    broken_peaks = [peak for peak in analysis.peaks if peak.status == "BROKEN"]
    assert len(broken_peaks) == 1
    peak = broken_peaks[0]
    assert peak.date == rows[5].date
    assert peak.price == pytest.approx(100.0)
    assert peak.breakout_date == rows[12].date

    assert len(analysis.breakouts) == 1
    event = analysis.breakouts[0]
    assert event.event_id == f"stock:1:{rows[5].date.isoformat()}:{rows[12].date.isoformat()}"
    assert event.peak_price == pytest.approx(100.0)
    assert event.entry_price == pytest.approx(102.5)
    assert event.weeks_to_break == 7
    assert event.is_long_term is False
    assert event.is_ath is True
    assert event.status == "CLOSED"
    assert event.exit_date == rows[13].date
    assert event.exit_price == pytest.approx(100.0)
    assert event.hold_weeks == 1
    assert event.return_pct == pytest.approx((100.0 / 102.5 - 1.0) * 100.0)
    assert event.momentum_score == pytest.approx(88.0)
    assert event.fundamentals_score == pytest.approx(100.0)
    assert event.fundamentals_quarter == date(2025, 1, 31)
    assert event.sales_durability == pytest.approx(100.0)
    assert event.net_profit_durability == pytest.approx(100.0)


def test_override_loader_validates_schema_and_duplicate_keys(tmp_path: Path) -> None:
    empty_path = Path(__file__).resolve().parents[1] / "config" / "corporate-action-overrides.json"
    assert load_overrides(empty_path).overrides == ()

    duplicate_path = tmp_path / "duplicate.json"
    duplicate_path.write_text('{"schemaVersion": 1, "schemaVersion": 1, "overrides": []}', encoding="utf-8")
    with pytest.raises(OverrideValidationError, match="duplicate JSON key"):
        load_overrides(duplicate_path)

    bad = {
        "schemaVersion": 1,
        "overrides": [
            {
                "screenerCompanyId": "1",
                "companyCode": "ABC",
                "type": "split",
                "exDate": "2026-01-01",
                "priceFactor": 0,
                "source": "test",
                "confidence": "certain",
            }
        ],
    }
    with pytest.raises(OverrideValidationError) as exc_info:
        validate_overrides_data(bad)
    message = str(exc_info.value)
    assert "priceFactor" in message
    assert "confidence" in message

    duplicate_override = {
        "schemaVersion": 1,
        "overrides": [
            {
                "screenerCompanyId": "1",
                "companyCode": "ABC",
                "type": "split",
                "exDate": "2026-01-01",
                "priceFactor": 0.5,
                "source": "test",
                "confidence": "high",
            },
            {
                "screenerCompanyId": "1",
                "companyCode": "ABC",
                "type": "split",
                "exDate": "2026-01-01",
                "priceFactor": 0.5,
                "source": "test",
                "confidence": "high",
            },
        ],
    }
    with pytest.raises(OverrideValidationError, match="duplicates override key"):
        validate_overrides_data(duplicate_override)


def test_overrides_apply_strictly_before_ex_date_and_compound() -> None:
    bars = [
        _daily(0, price=100.0, volume=1000.0),  # before both
        _daily(9, price=100.0, volume=1000.0),  # before both
        _daily(10, price=100.0, volume=1000.0),  # on first ex-date: only second applies
        _daily(19, price=100.0, volume=1000.0),  # before second
        _daily(20, price=100.0, volume=1000.0),  # on second ex-date: no override
    ]
    override_set = parse_overrides_data(
        {
            "schemaVersion": 1,
            "overrides": [
                {
                    "id": "first",
                    "screenerCompanyId": "1",
                    "companyCode": "ABC",
                    "type": "split",
                    "exDate": "2026-01-11",
                    "priceFactor": 0.5,
                    "volumeFactor": 2.0,
                    "source": "test",
                    "confidence": "high",
                    "notes": "first action",
                },
                {
                    "id": "second",
                    "screenerCompanyId": "1",
                    "companyCode": "ABC",
                    "type": "demerger",
                    "exDate": "2026-01-21",
                    "priceFactor": 0.8,
                    "source": "test",
                    "confidence": "medium",
                },
            ],
        }
    )
    adjusted, audit = apply_overrides_to_daily_bars(
        bars,
        override_set,
        screener_company_id="1",
        company_code="ABC",
    )
    assert adjusted[0].open == pytest.approx(40.0)
    assert adjusted[0].volume == pytest.approx(2000.0)
    assert adjusted[1].close == pytest.approx(40.0)
    assert adjusted[2].close == pytest.approx(80.0)  # only second override applies on first ex-date
    assert adjusted[2].volume == pytest.approx(1000.0)
    assert adjusted[3].close == pytest.approx(80.0)
    assert adjusted[4].close == pytest.approx(100.0)
    assert adjusted[4].volume == pytest.approx(1000.0)

    assert [entry["id"] for entry in audit] == ["first", "second"]
    assert audit[0]["affectedBars"] == 2
    assert audit[0]["firstAffectedDate"] == "2026-01-01"
    assert audit[0]["lastAffectedDate"] == "2026-01-10"
    assert audit[0]["priceFactor"] == pytest.approx(0.5)
    assert audit[0]["volumeFactor"] == pytest.approx(2.0)
    assert audit[1]["affectedBars"] == 4
    assert audit[1]["firstAffectedDate"] == "2026-01-01"
    assert audit[1]["lastAffectedDate"] == "2026-01-20"
    assert audit[1]["volumeFactor"] == pytest.approx(1.0)

    # Other companies or mismatched company codes are not affected.
    untouched, empty_audit = apply_overrides_to_daily_bars(
        bars,
        override_set,
        screener_company_id="2",
        company_code="ABC",
    )
    assert not empty_audit
    assert untouched == bars
    mismatched, mismatched_audit = apply_overrides_to_daily_bars(
        bars,
        override_set,
        screener_company_id="1",
        company_code="OTHER",
    )
    assert not mismatched_audit
    assert mismatched == bars

    # No affected pre-ex-date bars still yields a deterministic zero-bar audit row.
    no_effect, zero_audit = apply_overrides_to_daily_bars(
        [_daily(30)],
        [CorporateActionOverride("1", "ABC", "split", date(2026, 1, 1), 0.5, 1.0, "test", "high", "", "id")],
        screener_company_id="1",
    )
    assert no_effect[0].close == pytest.approx(100.0)
    assert zero_audit[0]["affectedBars"] == 0
    assert zero_audit[0]["firstAffectedDate"] is None
    assert zero_audit[0]["lastAffectedDate"] is None
