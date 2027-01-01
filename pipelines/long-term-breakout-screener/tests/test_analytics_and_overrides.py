from __future__ import annotations

import json
from datetime import date, timedelta
from pathlib import Path

import pytest

from ltb_yfinance.analytics import (
    IndicatorIssue,
    IndicatorRow,
    IndicatorSeries,
    analyze_breakouts,
    calculate_atr,
    calculate_ema,
    calculate_supertrend,
    compute_durability,
    compute_hlc_indicators,
    compute_indicator_series,
    format_indicator_warnings,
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


def test_hlc_ema_values_and_warmup_boundaries() -> None:
    rows = compute_hlc_indicators(
        [10.0, 20.0, 30.0],
        [8.0, 18.0, 28.0],
        [9.0, 19.0, 29.0],
        ema_period=2,
        atr_period=2,
        multiplier=1.0,
    )
    assert rows[0].ema50_high is None
    assert rows[0].ema50_low is None
    assert rows[0].ema50 is None
    assert rows[1].ema50_high == pytest.approx(15.0)
    assert rows[1].ema50_low == pytest.approx(13.0)
    assert rows[1].ema50 == pytest.approx(14.0)
    assert rows[1].supertrend_direction == "UP"
    assert rows[1].supertrend == pytest.approx(12.5)
    assert rows[2].ema50_high == pytest.approx(25.0)
    assert rows[2].ema50_low == pytest.approx(23.0)
    assert rows[2].ema50 == pytest.approx(24.0)
    assert rows[2].supertrend_direction == "UP"
    assert rows[2].supertrend == pytest.approx(20.25)

    close_only = compute_hlc_indicators(None, None, [9.0, 19.0, 29.0], ema_period=2)
    assert close_only[1].ema50 == pytest.approx(14.0)
    assert close_only[1].ema50_high is None
    assert close_only[1].ema50_low is None
    assert close_only[1].supertrend is None
    assert close_only[1].supertrend_direction is None
    with pytest.raises(ValueError):
        compute_hlc_indicators([1.0], None, [1.0])


def test_atr_wilder_warmup_reset_and_non_finite_handling() -> None:
    highs = [10.0, 11.0, 12.0, 11.0, float("nan"), 10.0, 11.0]
    lows = [8.0, 9.0, 10.0, 7.0, 8.0, 9.0, 10.0]
    closes = [9.0, 10.0, 11.0, 8.0, 9.0, 10.0, 11.0]
    atr = calculate_atr(highs, lows, closes, 2)
    assert atr[0] is None
    assert atr[1] == pytest.approx(2.0)
    assert atr[2] == pytest.approx(2.0)
    assert atr[3] == pytest.approx((2.0 + 4.0) / 2.0)
    assert atr[4] is None
    assert atr[5] is None
    assert atr[6] == pytest.approx(1.0)

    with pytest.raises(ValueError):
        calculate_atr([1.0], [1.0, 2.0], [1.0], 2)
    with pytest.raises(ValueError):
        calculate_atr([1.0], [1.0], [1.0], 0)


def test_supertrend_direction_reversals_and_flat_atr() -> None:
    highs = [10.0, 11.0, 12.0, 11.0, 14.0]
    lows = [8.0, 9.0, 10.0, 7.0, 10.0]
    closes = [9.0, 10.0, 11.0, 8.0, 13.0]
    points = calculate_supertrend(highs, lows, closes, period=2, multiplier=1.0)
    assert points[0] == type(points[0])(value=None, direction=None)
    assert points[1].direction == "UP"
    assert points[1].value == pytest.approx(8.0)
    assert points[2].direction == "UP"
    assert points[2].value == pytest.approx(9.0)
    assert points[3].direction == "DOWN"
    assert points[3].value == pytest.approx(12.0)
    assert points[4].direction == "UP"
    assert points[4].value == pytest.approx(7.5)

    flat = calculate_supertrend([11.0] * 8, [9.0] * 8, [10.0] * 8, period=3, multiplier=2.0)
    assert [point.value for point in flat[:2]] == [None, None]
    assert all(point.direction == "UP" for point in flat[2:])
    assert all(point.value == pytest.approx(6.0) for point in flat[2:])

    reset = calculate_supertrend(
        [10.0, 11.0, 12.0, float("nan"), 10.0, 11.0],
        [8.0, 9.0, 10.0, 8.0, 8.0, 9.0],
        [9.0, 10.0, 11.0, 9.0, 9.0, 10.0],
        period=2,
        multiplier=1.0,
    )
    assert reset[3].value is None and reset[3].direction is None
    assert reset[4] == type(reset[4])(value=None, direction=None)
    assert reset[5].direction is not None and reset[5].value is not None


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
                open=price + 0.5,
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
                high=price,
                supertrend=101.0 if index == 13 else 80.0,
                supertrend_direction="DOWN" if index == 13 else "UP",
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
    assert event.breakout_date == rows[12].date
    assert event.entry_date == rows[13].date
    assert event.entry_price == pytest.approx(100.5)  # next-week open after breakout signal
    assert event.weeks_to_break == 7
    assert event.is_long_term is False
    assert event.is_ath is True
    assert event.status == "CLOSED"
    assert event.exit_date == rows[14].date
    assert event.exit_price == pytest.approx(90.5)  # next-week open after exit signal
    assert event.hold_weeks == 1
    assert event.return_pct == pytest.approx((90.5 / 100.5 - 1.0) * 100.0)
    assert event.momentum_score == pytest.approx(88.0)
    assert event.fundamentals_score == pytest.approx(100.0)
    assert event.fundamentals_quarter == date(2025, 1, 31)
    assert event.sales_durability == pytest.approx(100.0)
    assert event.net_profit_durability == pytest.approx(100.0)


def _make_series(
    count: int,
    *,
    closes: list[float],
    opens: list[float] | None = None,
    highs: list[float] | None = None,
    emas: list[float] | None = None,
    supertrends: list[float | None] | None = None,
) -> list[IndicatorRow]:
    start = date(2025, 1, 3)
    rows: list[IndicatorRow] = []
    for index in range(count):
        close = closes[index]
        open_price = opens[index] if opens is not None else close
        high = highs[index] if highs is not None else close
        ema = emas[index] if emas is not None else 80.0
        supertrend = supertrends[index] if supertrends is not None else 1.0
        rows.append(
            IndicatorRow(
                date=start + timedelta(days=7 * index),
                price=close,
                open=open_price,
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
                momentum_score=None,
                high=high,
                supertrend=supertrend,
                supertrend_direction=None if supertrend is None else "UP",
            )
        )
    return rows


def test_high_based_peak_and_close_above_peak_high_breakout() -> None:
    closes = [90.0] * 26
    highs = [95.0] * 26
    opens = [90.0] * 26
    emas = [80.0] * 26
    # Earlier high (outside the peak's 5-week neighbor window) makes it non-ATH.
    highs[2] = 120.0
    # Peak candle: high 110, close 100. Neighbors must stay below 110.
    highs[10] = 110.0
    closes[10] = 100.0
    opens[10] = 100.0
    # Sub-threshold close still above peak close but below 110 * 1.02.
    closes[16] = 112.0
    highs[16] = 113.0
    emas[16] = 95.0
    # First qualifying close strictly above peak high with 2% buffer and EMA50.
    closes[17] = 112.5
    highs[17] = 114.0
    emas[17] = 95.0
    # Entry executes at next-week open after breakout signal (index 18).
    opens[18] = 113.0
    closes[18] = 114.0
    highs[18] = 115.0
    emas[18] = 95.0
    # Exit signal: close below supertrend on index 19; executes at index 20 open.
    supers = [80.0] * 26
    supers[19] = 115.0
    closes[19] = 111.0
    highs[19] = 116.0
    emas[19] = 70.0  # still above EMA, proving exit uses Supertrend only
    opens[20] = 110.0
    closes[20] = 109.0

    series = IndicatorSeries(
        tuple(
            _make_series(
                26,
                closes=closes,
                opens=opens,
                highs=highs,
                emas=emas,
                supertrends=supers,
            )
        )
    )
    analysis = analyze_breakouts(series, date(2025, 7, 4), "stock:1")

    broken = [peak for peak in analysis.peaks if peak.status == "BROKEN"]
    assert len(broken) == 1
    assert broken[0].date == series.row(10).date
    assert broken[0].price == pytest.approx(110.0)
    assert broken[0].breakout_date == series.row(17).date

    event = analysis.breakouts[0]
    assert event.peak_price == pytest.approx(110.0)
    assert event.breakout_date == series.row(17).date
    assert event.entry_date == series.row(18).date
    assert event.entry_price == pytest.approx(113.0)  # next-week open
    assert event.weeks_to_break == 7
    assert event.is_ath is False
    assert event.status == "CLOSED"
    assert event.exit_date == series.row(20).date
    assert event.exit_price == pytest.approx(110.0)  # next-week open after exit signal
    assert event.hold_weeks == 2
    assert event.return_pct == pytest.approx((110.0 / 113.0 - 1.0) * 100.0)


def test_breakout_requires_close_above_supertrend_instead_of_ema50() -> None:
    closes = [90.0] * 26
    opens = [90.0] * 26
    highs = [95.0] * 26
    closes[5] = 100.0
    highs[5] = 100.0
    # Clears the peak-high buffer, but close is not above Supertrend yet.
    closes[12] = 103.0
    # Close beats Supertrend and sits below EMA50, proving EMA50 is not the gate.
    closes[13] = 105.0
    opens[14] = 106.0  # next-week open entry
    emas = [80.0] * 26
    emas[12] = 200.0
    emas[13] = 200.0
    supers = [1.0] * 26
    supers[12] = 104.0
    supers[13] = 104.0
    series = IndicatorSeries(
        tuple(
            _make_series(
                26,
                closes=closes,
                opens=opens,
                highs=highs,
                emas=emas,
                supertrends=supers,
            )
        )
    )
    analysis = analyze_breakouts(series, date(2025, 7, 4), "stock:1")
    assert len(analysis.breakouts) == 1
    event = analysis.breakouts[0]
    assert event.breakout_date == series.row(13).date
    assert event.entry_date == series.row(14).date
    assert event.entry_price == pytest.approx(106.0)
    assert event.status == "OPEN"


def test_supertrend_exit_ignores_ema50_and_open_trade_uses_latest_close() -> None:
    closes = [90.0] * 26
    opens = [90.0] * 26
    highs = [95.0] * 26
    closes[5] = 100.0
    highs[5] = 100.0
    closes[12] = 103.0
    highs[12] = 104.0
    opens[13] = 104.0  # next-week open entry
    # Close falls below EMA50 after breakout but stays above Supertrend.
    closes[13] = 99.0
    highs[13] = 100.0
    supers: list[float | None] = [80.0] * 26
    supers[13] = 95.0
    for index in range(14, 26):
        supers[index] = None  # warm-up / missing Supertrend cannot trigger an exit
    closes[14] = 50.0
    closes[25] = 50.0
    emas = [80.0] * 26
    emas[13] = 105.0

    series = IndicatorSeries(
        tuple(
            _make_series(
                26,
                closes=closes,
                opens=opens,
                highs=highs,
                emas=emas,
                supertrends=supers,
            )
        )
    )
    analysis = analyze_breakouts(series, date(2025, 7, 4), "stock:1")
    assert len(analysis.breakouts) == 1
    event = analysis.breakouts[0]
    assert event.status == "OPEN"
    assert event.breakout_date == series.row(12).date
    assert event.entry_date == series.row(13).date
    assert event.entry_price == pytest.approx(104.0)
    assert event.exit_date == date(2025, 7, 4)
    assert event.exit_price == pytest.approx(50.0)
    assert event.hold_weeks == 12
    assert event.return_pct == pytest.approx((50.0 / 104.0 - 1.0) * 100.0)


def test_close_only_index_entry_uses_ema50_fallback_and_never_uses_ema_exit() -> None:
    closes = [90.0] * 26
    opens = [90.0] * 26
    closes[5] = 100.0
    # Clears the 2% peak buffer but remains below EMA50.
    closes[12] = 103.0
    emas = [80.0] * 26
    emas[12] = 104.0
    # First close above both the peak buffer and EMA50 enters without Supertrend.
    closes[13] = 105.0
    emas[13] = 104.0
    opens[14] = 106.0  # next-week open entry
    # A later close below EMA50 must not exit because close-only indices have no Supertrend.
    closes[14] = 70.0
    emas[14] = 104.0

    series = IndicatorSeries(
        tuple(
            _make_series(
                26,
                closes=closes,
                opens=opens,
                highs=list(closes),
                emas=emas,
                supertrends=[None] * 26,
            )
        )
    )
    analysis = analyze_breakouts(series, date(2025, 7, 4), "index:close-only")

    assert len(analysis.breakouts) == 1
    event = analysis.breakouts[0]
    assert event.breakout_date == series.row(13).date
    assert event.entry_date == series.row(14).date
    assert event.entry_price == pytest.approx(106.0)
    assert event.status == "OPEN"
    assert event.exit_date == date(2025, 7, 4)
    assert event.exit_price == pytest.approx(90.0)
    assert event.hold_weeks == 11
    assert event.return_pct == pytest.approx((90.0 / 106.0 - 1.0) * 100.0)

def test_nonpositive_supertrend_is_nullified_and_reported() -> None:
    issues: list[IndicatorIssue] = []
    points = calculate_supertrend(
        [10.0],
        [1.0],
        [6.0],
        period=1,
        multiplier=2.0,
        issue_sink=issues,
    )
    assert points[0].value is None
    assert points[0].direction is None
    assert issues
    assert issues[0].indicator == "supertrend"
    assert "must be positive" in issues[0].reason

    start = date(2025, 1, 3)
    dates = [start + timedelta(days=7 * index) for index in range(10)]
    weekly_issues: list[IndicatorIssue] = []
    series = compute_indicator_series(
        dates,
        [6.0] * 10,
        [1000.0] * 10,
        dates,
        [100.0] * 10,
        highs=[10.0] * 10,
        lows=[1.0] * 10,
        is_benchmark=False,
        issue_sink=weekly_issues,
    )
    assert series.row(9).supertrend is None
    assert series.row(9).supertrend_direction is None
    assert len(weekly_issues) == 1
    assert weekly_issues[0].date == dates[9]
    warnings = format_indicator_warnings(weekly_issues, timeframe="weekly")
    assert warnings == (
        "weekly supertrend set to null on 1 date(s) (2025-03-07): "
        "calculated value must be positive (received -21.5); "
        "supertrendDirection cleared where present.",
    )


def test_invalid_calculated_ema_is_nullified_and_reported() -> None:
    issues: list[IndicatorIssue] = []
    ema = calculate_ema(
        [2.0, 0.0, -1.0],
        1,
        issue_sink=issues,
        indicator="ema50",
        require_positive=True,
    )
    assert ema == [2.0, None, None]
    assert [issue.indicator for issue in issues] == ["ema50", "ema50"]
    assert all("must be positive" in issue.reason for issue in issues)


def test_stock_with_null_weekly_supertrend_cannot_qualify_breakout_entry() -> None:
    closes = [90.0] * 26
    highs = [95.0] * 26
    closes[5] = 100.0
    highs[5] = 100.0
    closes[12] = 103.0
    closes[13] = 105.0
    series = IndicatorSeries(
        tuple(
            _make_series(
                26,
                closes=closes,
                highs=highs,
                emas=[80.0] * 26,
                supertrends=[None] * 26,
            )
        )
    )
    analysis = analyze_breakouts(series, date(2025, 7, 4), "stock:1")
    assert analysis.breakouts == ()
    broken = [peak for peak in analysis.peaks if peak.status == "BROKEN"]
    assert broken == []
    assert any(peak.status == "UNBROKEN" for peak in analysis.peaks)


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






def test_breakout_signal_on_last_bar_emits_pending_entry() -> None:
    closes = [90.0] * 26
    highs = [95.0] * 26
    closes[5] = 100.0
    highs[5] = 100.0
    closes[25] = 120.0  # breakout signal on final bar
    highs[25] = 121.0
    series = IndicatorSeries(tuple(_make_series(26, closes=closes, highs=highs, supertrends=[80.0] * 26)))
    analysis = analyze_breakouts(series, date(2025, 7, 4), "stock:1")
    assert [p for p in analysis.peaks if p.status == "BROKEN"]
    assert len(analysis.breakouts) == 1
    e = analysis.breakouts[0]
    assert e.status == "PENDING_ENTRY"
    assert e.breakout_date == date(2025, 6, 27)
    assert e.entry_date is None
    assert e.entry_price is None
    assert e.exit_date is None
    assert e.exit_price is None
    assert e.hold_weeks is None
    assert e.return_pct is None


def test_exit_signal_on_last_bar_keeps_trade_open_pending_execution() -> None:
    closes = [90.0] * 26
    highs = [95.0] * 26
    opens = [90.0] * 26
    closes[5] = 100.0
    highs[5] = 100.0
    closes[12] = 103.0
    highs[12] = 104.0
    opens[13] = 104.0  # entry executes next-week open
    # Exit signal on final bar: close below supertrend, but no next bar for open execution.
    closes[25] = 80.0
    supers = [80.0] * 26
    supers[25] = 100.0
    series = IndicatorSeries(tuple(_make_series(26, closes=closes, opens=opens, highs=highs, supertrends=supers)))
    analysis = analyze_breakouts(series, date(2025, 7, 4), "stock:1")
    assert len(analysis.breakouts) == 1
    event = analysis.breakouts[0]
    assert event.entry_date == series.row(13).date
    assert event.entry_price == pytest.approx(104.0)
    assert event.status == "OPEN"
    assert event.exit_date == date(2025, 7, 4)
    assert event.exit_price == pytest.approx(80.0)  # mark-to-market fallback; execution pending

def _row(i, *, o, h, l, c, v=1000.0, vavg=1000.0, st=80.0, ema=80.0):
    return IndicatorRow(
        date=date(2025, 1, 3) + timedelta(days=7 * i),
        price=c,
        open=o,
        high=h,
        low=l,
        ema50=ema,
        volume=v,
        volume_ema50=vavg,
        roc13=None, roc26=None, roc52=None,
        benchmark_roc26=None, relative_return=None, absolute_score=None, relative_score=None,
        momentum_score=50.0,
        ema50_high=ema, ema50_low=ema, supertrend=st, supertrend_direction="UP",
    )


def _base_rows_for_breakout():
    # 26 rows. Peak at index 5 (high 100). Breakout signal at index 12 close > 102.
    rows = []
    for i in range(26):
        o=h=l=c=90.0
        if i == 5:
            o,h,l,c = 95.0, 100.0, 90.0, 99.0  # peak candle
        elif i == 12:
            o,h,l,c = 100.0, 110.0, 99.0, 108.0  # breakout signal candle (strong body, high vol)
        rows.append(_row(i, o=o, h=h, l=l, c=c, st=80.0))
    return rows


def test_breakout_candle_strength_and_volume_tags() -> None:
    rows = _base_rows_for_breakout()
    # breakout candle index 12: body=(108-100)=8, range=(110-99)=11 => 72.73% Non-Strong
    rows[12] = _row(12, o=100.0, h=110.0, l=99.0, c=108.0, v=2500.0, vavg=1000.0, st=80.0)
    # entry at 13 open
    rows[13] = _row(13, o=109.0, h=112.0, l=108.0, c=111.0, v=1000.0, vavg=1000.0, st=80.0)
    analysis = analyze_breakouts(IndicatorSeries(tuple(rows)), date(2025, 7, 4), "stock:1")
    assert len(analysis.breakouts) == 1
    e = analysis.breakouts[0]
    assert e.entry_date == rows[13].date
    assert e.breakout_body_pct == pytest.approx((8.0 / 11.0) * 100.0)
    assert e.breakout_candle_strength == "Non-Strong"
    assert e.breakout_volume_pct == pytest.approx(250.0)
    assert e.breakout_volume_strength == "Strong"


def test_breakout_candle_strong_body_and_non_strong_volume() -> None:
    rows = _base_rows_for_breakout()
    # strong body: (109-100)/(110-100)=90%
    rows[12] = _row(12, o=100.0, h=110.0, l=100.0, c=109.0, v=1500.0, vavg=1000.0, st=80.0)
    rows[13] = _row(13, o=110.0, h=111.0, l=108.0, c=110.0, v=1000.0, vavg=1000.0, st=80.0)
    e = analyze_breakouts(IndicatorSeries(tuple(rows)), date(2025, 7, 4), "stock:1").breakouts[0]
    assert e.breakout_body_pct == pytest.approx(90.0)
    assert e.breakout_candle_strength == "Strong"
    assert e.breakout_volume_pct == pytest.approx(150.0)
    assert e.breakout_volume_strength == "Non-Strong"


def test_follow_up_case1_close_above_breakout_high() -> None:
    rows = _base_rows_for_breakout()
    rows[12] = _row(12, o=100.0, h=110.0, l=99.0, c=108.0, v=1000.0, vavg=1000.0, st=80.0)  # breakout
    rows[13] = _row(13, o=109.0, h=111.0, l=108.0, c=110.0, v=1000.0, vavg=1000.0, st=80.0)  # entry exec
    # case 1: close 112 > breakout high 110
    rows[14] = _row(14, o=110.0, h=113.0, l=109.0, c=112.0, v=3000.0, vavg=1000.0, st=80.0)
    e = analyze_breakouts(IndicatorSeries(tuple(rows)), date(2025, 7, 4), "stock:1").breakouts[0]
    assert e.follow_up_date == rows[14].date
    assert e.follow_up_type == "case1"
    assert e.follow_up_body_pct == pytest.approx((2.0 / 4.0) * 100.0)
    assert e.follow_up_candle_strength == "Non-Strong"
    assert e.follow_up_volume_pct == pytest.approx(300.0)
    assert e.follow_up_volume_strength == "Strong"


def test_follow_up_case2_pullback_to_peak_then_strong_positive_candle() -> None:
    rows = _base_rows_for_breakout()
    rows[12] = _row(12, o=100.0, h=110.0, l=99.0, c=108.0, v=1000.0, vavg=1000.0, st=80.0)  # breakout
    rows[13] = _row(13, o=109.0, h=111.0, l=108.0, c=110.0, v=1000.0, vavg=1000.0, st=80.0)  # entry
    # pullback touches peak price 100 (low <= 100) and strong positive body: (109-100)/(110-99)=81.8%
    rows[14] = _row(14, o=100.0, h=110.0, l=99.0, c=109.0, v=2200.0, vavg=1000.0, st=80.0)
    e = analyze_breakouts(IndicatorSeries(tuple(rows)), date(2025, 7, 4), "stock:1").breakouts[0]
    assert e.follow_up_date == rows[14].date
    assert e.follow_up_type == "case2"
    assert e.follow_up_body_pct == pytest.approx((9.0 / 11.0) * 100.0)
    assert e.follow_up_candle_strength == "Strong"
    assert e.follow_up_volume_pct == pytest.approx(220.0)
    assert e.follow_up_volume_strength == "Strong"


def test_no_follow_up_when_conditions_not_met() -> None:
    rows = _base_rows_for_breakout()
    rows[12] = _row(12, o=100.0, h=110.0, l=99.0, c=108.0, v=1000.0, vavg=1000.0, st=80.0)
    rows[13] = _row(13, o=109.0, h=109.5, l=107.0, c=108.0, v=1000.0, vavg=1000.0, st=80.0)
    rows[14] = _row(14, o=108.0, h=109.0, l=106.0, c=107.0, v=1000.0, vavg=1000.0, st=80.0)
    e = analyze_breakouts(IndicatorSeries(tuple(rows)), date(2025, 7, 4), "stock:1").breakouts[0]
    assert e.follow_up_date is None
    assert e.follow_up_type is None
    assert e.follow_up_body_pct is None
    assert e.follow_up_candle_strength is None
    assert e.follow_up_volume_pct is None
    assert e.follow_up_volume_strength is None

def test_follow_up_case1_and_case2_both_recorded_option2() -> None:
    rows = _base_rows_for_breakout()
    rows[12] = _row(12, o=100.0, h=110.0, l=99.0, c=108.0, v=1000.0, vavg=1000.0, st=80.0)  # breakout
    rows[13] = _row(13, o=109.0, h=111.0, l=108.0, c=110.0, v=1000.0, vavg=1000.0, st=80.0)  # entry
    # case 1: close 112 > breakout high 110
    rows[14] = _row(14, o=110.0, h=113.0, l=109.0, c=112.0, v=3000.0, vavg=1000.0, st=80.0)
    # case 2: pullback to peak (low 100) and strong positive body, but does not close above breakout high (close 109 <= 110)
    rows[15] = _row(15, o=100.0, h=110.0, l=99.0, c=109.0, v=2200.0, vavg=1000.0, st=80.0)
    e = analyze_breakouts(IndicatorSeries(tuple(rows)), date(2025, 7, 4), "stock:1").breakouts[0]
    assert e.follow_up_case1_date == rows[14].date
    assert e.follow_up_case1_candle_strength == "Non-Strong"
    assert e.follow_up_case1_volume_strength == "Strong"
    assert e.follow_up_case2_date == rows[15].date
    assert e.follow_up_case2_candle_strength == "Strong"
    assert e.follow_up_case2_volume_strength == "Strong"
    # primary follow-up remains case1
    assert e.follow_up_type == "case1"
    assert e.follow_up_date == rows[14].date
