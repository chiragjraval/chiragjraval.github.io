from __future__ import annotations

import copy
import json
import re
import shutil
import threading
from dataclasses import replace
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

import pytest

import ltb_yfinance.dataset as dataset_module
import ltb_yfinance.pipeline as pipeline_module
from ltb_yfinance.analytics import IndicatorSeries
from ltb_yfinance.cli import main, parse_args
from ltb_yfinance.config import (
    DEFAULT_FIXTURE_MAPPING_FILE,
    DEFAULT_INDICES_FILE,
    DEFAULT_MAPPING_FILE,
    DEFAULT_OVERRIDES_FILE,
    DEFAULT_SCREENER_FIXTURE_DIR,
    DEFAULT_YFINANCE_FIXTURE_DIR,
    PipelineConfig,
)
from ltb_yfinance.analytics import compute_hlc_indicators
from ltb_yfinance.dataset import (
    _json_ready,
    _write_json_atomic,
    build_stock_daily_output,
    build_stock_outputs,
    load_dataset,
)
from ltb_yfinance.mapping import CandidateResult, load_mapping
from ltb_yfinance.models import CollectedStock, DailyBar, ScreenerEntityRef, WeeklyPricePoint
from ltb_yfinance.overrides import EMPTY_OVERRIDES
from ltb_yfinance.pipeline import (
    _StockCandidateFetch,
    _assemble_stock_from_candidates,
    _retry_retryable_company_fetches,
    run,
    run_pipeline,
)
from ltb_yfinance.validation import DatasetValidationError, validate_dataset, validate_output_directory
from ltb_yfinance.yfinance_client import aggregate_weekly_bars

ROOT = Path(__file__).resolve().parents[1]
FIXED_NOW = datetime(2026, 12, 18, 15, 30, tzinfo=timezone.utc)


def _fixture_config(output_dir: Path, **overrides) -> PipelineConfig:
    values = {
        "mode": "fixtures",
        "environment": "TEST",
        "output_dir": output_dir,
        "indices_file": DEFAULT_INDICES_FILE,
        "mapping_file": DEFAULT_FIXTURE_MAPPING_FILE,
        "overrides_file": DEFAULT_OVERRIDES_FILE,
        "fixture_dir": DEFAULT_SCREENER_FIXTURE_DIR,
        "yfinance_fixture_dir": DEFAULT_YFINANCE_FIXTURE_DIR,
        "fixed_now": FIXED_NOW,
        "request_delay_ms": 0,
        "save_mapping": False,
    }
    values.update(overrides)
    return PipelineConfig(**values)


def _no_temp_files(root: Path) -> None:
    leftovers = [path for path in root.rglob("*") if path.is_file() and path.name.endswith(".tmp")]
    assert leftovers == []


def _read_json(path: Path):
    return json.loads(path.read_text(encoding="utf-8"))


def test_holiday_shortened_benchmark_week_retains_last_stock_bar() -> None:
    first_friday = date.fromisoformat("2025-01-03")
    fridays = [first_friday + timedelta(days=7 * index) for index in range(104)]
    holiday_week_thursday = date.fromisoformat("2026-12-24")
    daily_bars = [
        DailyBar(day, 100 + index, 101 + index, 99 + index, 100 + index, 1000)
        for index, day in enumerate(fridays[:-1])
    ]
    daily_bars.extend(
        [
            DailyBar(date.fromisoformat("2026-12-21"), 202, 205, 200, 204, 1000),
            DailyBar(date.fromisoformat("2026-12-22"), 204, 207, 203, 206, 1100),
            DailyBar(date.fromisoformat("2026-12-23"), 206, 209, 205, 208, 1200),
            DailyBar(holiday_week_thursday, 208, 211, 207, 210, 1300),
        ]
    )
    bars = tuple(aggregate_weekly_bars(daily_bars))
    assert bars[-1].date == date.fromisoformat("2026-12-25")
    stock = CollectedStock(
        entity=ScreenerEntityRef("42", "HOLIDAY", "Holiday Corp"),
        attributes=None,
        weekly_bars=bars,
        quarterly_results=(),
    )

    summary, detail, _ = build_stock_outputs(
        stock,
        benchmark_dates=[*fridays[:-1], holiday_week_thursday],
        benchmark_closes=[200.0] * len(fridays),
        as_of_week=holiday_week_thursday,
        generated_at="2026-12-25T00:00:00",
    )

    assert summary["latestDate"] == "2026-12-24"
    assert detail["weekly"]["rows"][-1][0] == "2026-12-24"


def test_fixture_pipeline_matches_java_fixture_contract_and_adds_ohlc_metadata(
    tmp_path: Path,
    capsys,
) -> None:
    output_dir = tmp_path / "out"
    result = run_pipeline(_fixture_config(output_dir))
    progress_output = capsys.readouterr().out
    assert re.search(
        r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}\+00:00 Stage started:",
        progress_output,
    )
    assert "Stage completed in" in progress_output
    assert "YFinance collection: starting 2 companies with 4 Yahoo fetch workers" in progress_output
    assert "company 1/2 ABC & Co [companyId=100] status=collected" in progress_output
    assert "company 2/2 XYZ Ltd [companyId=2726] status=collected" in progress_output
    assert "YFinance collection progress: completed 2/2 companies; collected=2, skipped=0" in progress_output
    validate_output_directory(output_dir)
    _no_temp_files(output_dir)

    summary = _read_json(output_dir / "summary.json")
    breakouts = _read_json(output_dir / "breakouts.json")
    assert summary["schemaVersion"] == 4
    assert summary["generatedAt"] == "2026-12-18T21:00:00"
    assert summary["asOfWeek"] == "2026-12-11"
    assert len(summary["weeklyDates"]) == 140
    assert summary["weeklyDates"][-1] == "2026-12-11"
    assert summary["benchmark"] == {
        "id": "nifty-500",
        "name": "NIFTY 500",
        "screenerCompanyId": "1272615",
    }
    assert summary["totalStocks"] == 2
    assert summary["totalIndices"] == 4
    assert summary["dataQuality"]["skippedStocks"] == []
    assert summary["dataQuality"]["stocksWithMissingFundamentals"] == 0
    assert summary["dataQuality"]["mapping"] == {
        "total": 2,
        "verified": 2,
        "failed": 0,
        "failureRate": 0.0,
        "lastRetryableCount": 0,
    }
    assert summary["priceSource"] == "yfinance"
    assert summary["indexPriceSource"] == "screener"
    assert summary["adjustmentMode"] == "yfinance_auto_adjust_false"
    assert summary["generatedBy"] == "ltb-yfinance"

    stocks = {stock["screenerCompanyId"]: stock for stock in summary["stocks"]}
    xyz = stocks["2726"]
    assert xyz["id"] == "stock:2726"
    assert xyz["companyCode"] == "XYZ"
    assert xyz["detailFile"] == "details/stocks/2726.json"
    assert xyz["dailyFile"] == "daily/stocks/2726.json"
    assert xyz["latestDate"] == "2026-12-11"
    assert xyz["latestPrice"] == pytest.approx(160.0)
    # Last-bar breakout emits PENDING_ENTRY (visible) but entry cannot execute without next open.
    assert xyz["isLongTermBreakoutThisWeek"] is True
    assert len(xyz["thisWeekBreakouts"]) == 1
    tw = xyz["thisWeekBreakouts"][0]
    assert tw["status"] == "PENDING_ENTRY"
    assert tw["entryDate"] is None
    assert tw["entryPrice"] is None
    assert tw["isLongTerm"] is True
    assert xyz["longTermBreakoutCount"] == 2
    assert xyz["openTradeCount"] == 0

    abc = stocks["100"]
    assert abc["detailFile"] == "details/stocks/100.json"
    assert abc["dailyFile"] == "daily/stocks/100.json"
    # Last-bar breakout emits PENDING_ENTRY (visible) but entry cannot execute without next open.
    assert abc["isLongTermBreakoutThisWeek"] is False
    assert len(abc["thisWeekBreakouts"]) == 1
    abc_tw = abc["thisWeekBreakouts"][0]
    assert abc_tw["status"] == "PENDING_ENTRY"
    assert abc_tw["entryDate"] is None
    assert abc_tw["isLongTerm"] is False
    assert abc["longTermBreakoutCount"] == 0
    assert abc["openTradeCount"] == 0

    xyz_detail = _read_json(output_dir / "details/stocks/2726.json")
    assert xyz_detail["schemaVersion"] == 4
    assert xyz_detail["generatedAt"] == "2026-12-18T21:00:00"
    assert xyz_detail["entity"]["id"] == "stock:2726"
    assert "XYZ Ltd manufactures widgets" in xyz_detail["entity"]["description"]
    assert xyz_detail["asOfWeek"] == "2026-12-11"
    assert xyz_detail["weekly"]["columns"] == [
        "date",
        "price",
        "open",
        "high",
        "low",
        "close",
        "ema50",
        "volume",
        "volumeEma50",
        "momentumScore",
        "ema50High",
        "ema50Low",
        "supertrend",
        "supertrendDirection",
    ]
    assert len(xyz_detail["weekly"]["rows"]) == 140
    first_xyz_row = xyz_detail["weekly"]["rows"][0]
    assert first_xyz_row[:6] == ["2024-04-12", 60.0, 60.0, 60.0, 60.0, 60.0]
    assert len(first_xyz_row) == 14
    assert first_xyz_row[10:] == [None, None, None, None]
    last_xyz_row = xyz_detail["weekly"]["rows"][-1]
    assert xyz_detail["weekly"]["rows"][48][6] is None
    assert xyz_detail["weekly"]["rows"][48][10] is None
    assert xyz_detail["weekly"]["rows"][49][6] is not None
    assert xyz_detail["weekly"]["rows"][49][10] is not None
    assert xyz_detail["weekly"]["rows"][8][12] is None
    assert xyz_detail["weekly"]["rows"][9][12] is not None
    assert xyz_detail["weekly"]["rows"][9][13] in {"UP", "DOWN"}
    assert last_xyz_row[10] is not None
    assert last_xyz_row[11] is not None
    assert last_xyz_row[12] is not None
    assert last_xyz_row[13] in {"UP", "DOWN"}
    assert xyz_detail["quarterly"]["columns"] == [
        "date",
        "sales",
        "gpm",
        "opm",
        "npm",
        "grossProfit",
        "operatingProfit",
        "netProfit",
        "salesTtm",
        "grossProfitTtm",
        "operatingProfitTtm",
        "netProfitTtm",
        "salesDurability",
        "grossProfitDurability",
        "operatingProfitDurability",
        "netProfitDurability",
        "fundamentalsScore",
        "priorQuarterCount",
    ]
    assert len(xyz_detail["quarterly"]["rows"]) == 12
    assert len(xyz_detail["peaks"]) == 2
    assert len(xyz_detail["breakouts"]) == 2
    xyz_pending = next(e for e in xyz_detail["breakouts"] if e["status"] == "PENDING_ENTRY")
    assert xyz_pending["breakoutDate"] == "2026-12-11"
    assert xyz_pending["entryDate"] is None
    assert xyz_pending["entryPrice"] is None
    assert xyz_pending["exitDate"] is None
    assert xyz_pending["returnPct"] is None
    assert xyz_detail["priceSource"] == "yfinance"
    assert xyz_detail["adjustmentMode"] == "yfinance_auto_adjust_false"
    assert xyz_detail["generatedBy"] == "ltb-yfinance"
    assert xyz_detail["selectedSymbol"] == "XYZ.NS"
    assert xyz_detail["selectedExchange"] == "NSE"
    assert xyz_detail["appliedOverrides"] == []
    assert xyz_detail["indicatorMetadata"] == {
        "emaPeriod": 50,
        "supertrendAtrPeriod": 10,
        "supertrendMultiplier": 3.0,
        "supertrendDirectionValues": ["UP", "DOWN"],
    }

    xyz_daily = _read_json(output_dir / "daily/stocks/2726.json")
    assert xyz_daily["schemaVersion"] == 4
    assert xyz_daily["generatedAt"] == "2026-12-18T21:00:00"
    assert xyz_daily["asOfWeek"] == "2026-12-11"
    assert xyz_daily["entity"] == xyz_detail["entity"]
    assert xyz_daily["selectedSymbol"] == "XYZ.NS"
    assert xyz_daily["selectedExchange"] == "NSE"
    assert xyz_daily["priceSource"] == "yfinance"
    assert xyz_daily["adjustmentMode"] == "yfinance_auto_adjust_false"
    assert xyz_daily["generatedBy"] == "ltb-yfinance"
    assert xyz_daily["appliedOverrides"] == []
    assert xyz_daily["indicatorMetadata"] == xyz_detail["indicatorMetadata"]
    assert xyz_daily["daily"]["columns"] == [
        "date",
        "open",
        "high",
        "low",
        "close",
        "volume",
        "ema50High",
        "ema50Low",
        "ema50",
        "supertrend",
        "supertrendDirection",
    ]
    assert len(xyz_daily["daily"]["rows"]) == 140
    assert xyz_daily["daily"]["rows"][0] == [
        "2024-04-12",
        60.0,
        60.0,
        60.0,
        60.0,
        100000,
        None,
        None,
        None,
        None,
        None,
    ]
    assert xyz_daily["daily"]["rows"][48][8] is None
    assert xyz_daily["daily"]["rows"][49][8] is not None
    assert xyz_daily["daily"]["rows"][8][9] is None
    assert xyz_daily["daily"]["rows"][9][9] is not None
    assert xyz_daily["daily"]["rows"][-1][0] == "2026-12-11"
    assert xyz_daily["daily"]["rows"][-1][4] == pytest.approx(160.0)
    assert xyz_daily["daily"]["rows"][-1][6] is not None
    assert xyz_daily["daily"]["rows"][-1][8] is not None
    assert xyz_daily["daily"]["rows"][-1][9] is not None
    assert xyz_daily["daily"]["rows"][-1][10] in {"UP", "DOWN"}

    abc_detail = _read_json(output_dir / "details/stocks/100.json")
    # Last-bar breakout emits PENDING_ENTRY (visible) but entry cannot execute without next open.
    assert len(abc_detail["breakouts"]) == 1
    assert abc_detail["breakouts"][0]["status"] == "PENDING_ENTRY"
    assert abc_detail["breakouts"][0]["entryDate"] is None
    assert abc_detail["selectedSymbol"] == "ABC.NS"
    abc_daily = _read_json(output_dir / "daily/stocks/100.json")
    assert abc_daily["entity"] == abc_detail["entity"]
    assert abc_daily["selectedSymbol"] == "ABC.NS"
    assert len(abc_daily["daily"]["rows"]) == 140
    assert not (output_dir / "daily/stocks/nifty-50.json").exists()

    assert breakouts["schemaVersion"] == 4
    assert breakouts["generatedAt"] == "2026-12-18T21:00:00"
    assert breakouts["asOfWeek"] == "2026-12-11"
    assert breakouts["priceSource"] == "yfinance"
    assert breakouts["indexPriceSource"] == "screener"
    assert breakouts["adjustmentMode"] == "yfinance_auto_adjust_false"
    assert breakouts["generatedBy"] == "ltb-yfinance"
    flat = breakouts["breakouts"]
    # Includes executed breakout + pending-entry signals (no next-week open yet).
    assert len(flat) == 3
    closed = next(e for e in flat if e["eventId"] == "stock:2726:2024-06-21:2025-08-15")
    assert closed["screenerCompanyId"] == "2726"
    assert closed["breakoutYear"] == 2025
    assert closed["entryDate"] == "2025-08-22"
    assert closed["entryPrice"] == pytest.approx(109.56)
    assert closed["status"] == "CLOSED"
    assert closed["exitDate"] == "2025-10-17"
    assert closed["exitPrice"] == pytest.approx(132.44)
    assert closed["holdWeeks"] == 8
    assert closed["salesDurability"] is not None
    assert closed["netProfitDurability"] is not None
    pending_xyz = next(e for e in flat if e["eventId"] == "stock:2726:2025-09-19:2026-12-11")
    assert pending_xyz["status"] == "PENDING_ENTRY"
    assert pending_xyz["entryDate"] is None
    assert pending_xyz["entryPrice"] is None
    pending_abc = next(e for e in flat if e["eventId"] == "stock:100:2026-10-02:2026-12-11")
    assert pending_abc["status"] == "PENDING_ENTRY"

    indices = {index["indexId"]: index for index in summary["indices"]}
    assert set(indices) == {"nifty-50", "nifty-500", "nifty-midcap-150", "nifty-smallcap-250"}
    # Last-bar breakout emits PENDING_ENTRY (visible) but cannot execute entry.
    assert indices["nifty-50"]["isBreakoutThisWeek"] is True
    assert indices["nifty-50"]["breakoutCount"] == 1
    assert indices["nifty-500"]["isBreakoutThisWeek"] is False
    assert indices["nifty-500"]["breakoutCount"] == 0
    assert indices["nifty-50"]["screenerCompanyLink"] == "https://www.screener.in/company/NIFTY/"
    assert indices["nifty-500"]["screenerCompanyLink"] == "https://www.screener.in/company/CNX500/"
    nifty50_detail = _read_json(output_dir / "details/indices/nifty-50.json")
    assert nifty50_detail["weekly"]["columns"] == ["date", "price", "ema50", "momentumScore"]
    assert len(nifty50_detail["weekly"]["rows"]) == 140
    assert len(nifty50_detail["weekly"]["rows"][0]) == 4
    assert nifty50_detail["entity"]["id"] == "index:nifty-50"
    assert nifty50_detail["entity"]["screenerCompanyLink"] == "https://www.screener.in/company/NIFTY/"
    assert len(nifty50_detail["peaks"]) == 2
    assert len(nifty50_detail["breakouts"]) == 1
    assert nifty50_detail["breakouts"][0]["status"] == "PENDING_ENTRY"
    assert "quarterly" not in nifty50_detail
    assert nifty50_detail["priceSource"] == "screener"
    assert nifty50_detail["generatedBy"] == "ltb-yfinance"
    nifty500_detail = _read_json(output_dir / "details/indices/nifty-500.json")
    assert nifty500_detail["weekly"]["columns"] == ["date", "price", "ema50", "momentumScore"]
    assert nifty500_detail["peaks"] == []
    assert nifty500_detail["breakouts"] == []

    # Fixture mode defaults to not persisting mapping updates.
    saved_mapping = load_mapping(DEFAULT_FIXTURE_MAPPING_FILE)
    assert saved_mapping.stocks["2726"]["status"] == "candidate"
    assert saved_mapping.stocks["100"]["status"] == "candidate"

    # Config correctness check.
    assert result.output_dir == output_dir
    assert result.entity_count == 2
    assert result.failed_targets == []
    assert result.dataset.summary["totalStocks"] == 2


def _assert_indicator_rows_match(
    rows: list[list[object]],
    value_indices: tuple[int, int, int, int, int],
    high_index: int,
    low_index: int,
    close_index: int,
) -> None:
    expected_rows = compute_hlc_indicators(
        [float(row[high_index]) for row in rows],
        [float(row[low_index]) for row in rows],
        [float(row[close_index]) for row in rows],
    )
    ema_high_index, ema_low_index, ema_close_index, supertrend_index, direction_index = value_indices
    for row, expected in zip(rows, expected_rows, strict=True):
        for index, expected_value in (
            (ema_high_index, expected.ema50_high),
            (ema_low_index, expected.ema50_low),
            (ema_close_index, expected.ema50),
            (supertrend_index, expected.supertrend),
        ):
            if expected_value is None:
                assert row[index] is None
            else:
                assert row[index] == pytest.approx(expected_value)
        assert row[direction_index] == expected.supertrend_direction


def test_fixture_indicator_values_match_computed_weekly_and_daily_series(tmp_path: Path) -> None:
    output_dir = tmp_path / "out"
    run_pipeline(_fixture_config(output_dir))
    for company_id in ("2726", "100"):
        detail = _read_json(output_dir / "details" / "stocks" / f"{company_id}.json")
        weekly_rows = detail["weekly"]["rows"]
        weekly_columns = detail["weekly"]["columns"]
        _assert_indicator_rows_match(
            weekly_rows,
            (
                weekly_columns.index("ema50High"),
                weekly_columns.index("ema50Low"),
                weekly_columns.index("ema50"),
                weekly_columns.index("supertrend"),
                weekly_columns.index("supertrendDirection"),
            ),
            3,
            4,
            5,
        )
        assert weekly_rows[0][10:14] == [None, None, None, None]
        assert all(row[10] is not None for row in weekly_rows[49:])
        assert all(row[12] is not None for row in weekly_rows[9:])
        assert all(row[13] in {"UP", "DOWN"} for row in weekly_rows[9:])

        daily = _read_json(output_dir / "daily" / "stocks" / f"{company_id}.json")
        daily_rows = daily["daily"]["rows"]
        daily_columns = daily["daily"]["columns"]
        _assert_indicator_rows_match(
            daily_rows,
            (
                daily_columns.index("ema50High"),
                daily_columns.index("ema50Low"),
                daily_columns.index("ema50"),
                daily_columns.index("supertrend"),
                daily_columns.index("supertrendDirection"),
            ),
            2,
            3,
            4,
        )
        assert daily_rows[0][6:11] == [None, None, None, None, None]
        assert all(row[6] is not None for row in daily_rows[49:])
        assert all(row[8] is not None for row in daily_rows[49:])
        assert all(row[9] is not None for row in daily_rows[9:])
        assert all(row[10] in {"UP", "DOWN"} for row in daily_rows[9:])


def test_daily_indicators_do_not_enter_or_exit_weekly_trades() -> None:
    start = date(2025, 1, 3)
    fridays = [start + timedelta(days=7 * index) for index in range(70)]
    weekly_closes: list[float] = []
    for index in range(70):
        if index == 5:
            weekly_closes.append(120.0)
        elif index == 15:
            weekly_closes.append(130.0)
        elif index >= 60:
            weekly_closes.append(90.0)
        elif index < 15:
            weekly_closes.append(100.0)
        else:
            weekly_closes.append(130.0)
    friday_daily_bars = [
        DailyBar(day, price, price, price, price, 1000.0)
        for day, price in zip(fridays, weekly_closes, strict=True)
    ]
    weekly_bars = tuple(aggregate_weekly_bars(friday_daily_bars))
    daily_crash_dates = {
        fridays[14] + timedelta(days=3): 1.0,
        fridays[30] + timedelta(days=3): 1.0,
    }
    daily_bars = tuple(
        sorted(
            [
                *friday_daily_bars,
                *[
                    DailyBar(day, price, price, price, price, 1000.0)
                    for day, price in daily_crash_dates.items()
                ],
            ],
            key=lambda bar: bar.date,
        )
    )
    stock = CollectedStock(
        entity=ScreenerEntityRef("42", "DAILY", "Daily Indicators Corp"),
        attributes=None,
        weekly_bars=weekly_bars,
        daily_bars=daily_bars,
        quarterly_results=(),
    )
    generated_at = "2026-12-18T21:00:00"
    _, detail, _ = build_stock_outputs(
        stock,
        benchmark_dates=fridays,
        benchmark_closes=[100.0] * len(fridays),
        as_of_week=fridays[-1],
        generated_at=generated_at,
    )

    assert len(detail["breakouts"]) == 1
    event = detail["breakouts"][0]
    assert event["breakoutDate"] == fridays[15].isoformat()
    assert event["entryDate"] == fridays[16].isoformat()
    assert event["entryPrice"] == pytest.approx(130.0)
    assert event["exitDate"] == fridays[61].isoformat()
    assert event["exitPrice"] == pytest.approx(90.0)
    assert event["holdWeeks"] == 45

    daily_detail = build_stock_daily_output(stock, fridays[-1], generated_at)
    daily_by_date = {row[0]: row for row in daily_detail["daily"]["rows"]}
    for crash_date in daily_crash_dates:
        crash_row = daily_by_date[crash_date.isoformat()]
        assert crash_row[4] == pytest.approx(1.0)
        assert crash_row[10] == "DOWN"

def test_pipeline_keeps_short_stale_history_and_reports_quality_warnings(tmp_path: Path) -> None:
    fixture_dir = tmp_path / "yfinance"
    shutil.copytree(DEFAULT_YFINANCE_FIXTURE_DIR, fixture_dir)
    abc_path = fixture_dir / "ABC.NS.csv"
    abc_lines = abc_path.read_text(encoding="utf-8").splitlines()
    malformed_row = "2024-04-19,90.0,80.0,70.0,90.0,90.0,100000"
    abc_path.write_text("\n".join([abc_lines[0], abc_lines[1], malformed_row]) + "\n", encoding="utf-8")

    result = run_pipeline(
        _fixture_config(
            tmp_path / "out",
            yfinance_fixture_dir=fixture_dir,
            min_bars=2,
        )
    )

    stock = next(
        item
        for item in result.dataset.summary["stocks"]
        if item["screenerCompanyId"] == "100"
    )
    warnings = stock["dataQualityWarnings"]
    assert any("1 valid daily bar" in warning for warning in warnings)
    assert any("1 malformed or conflicting daily row" in warning for warning in warnings)
    assert any("stale warning threshold: 7 days" in warning for warning in warnings)
    assert len(result.dataset.stock_details["100"]["weekly"]["rows"]) == 1
    assert len(result.dataset.stock_daily_details["100"]["daily"]["rows"]) == 1
    short_weekly_row = result.dataset.stock_details["100"]["weekly"]["rows"][0]
    short_daily_row = result.dataset.stock_daily_details["100"]["daily"]["rows"][0]
    assert short_weekly_row[10:14] == [None, None, None, None]
    assert short_daily_row[6:11] == [None, None, None, None, None]
    assert result.dataset.summary["dataQuality"]["skippedStocks"] == []


def test_fixture_pipeline_fetches_companies_concurrently(tmp_path: Path, monkeypatch, capsys) -> None:
    original_fetch = pipeline_module._fetch_stock_candidates
    barrier = threading.Barrier(2)
    active_fetches = 0
    peak_active_fetches = 0
    lock = threading.Lock()

    def synchronized_fetch(*args, **kwargs):
        nonlocal active_fetches, peak_active_fetches
        with lock:
            active_fetches += 1
            peak_active_fetches = max(peak_active_fetches, active_fetches)
        try:
            barrier.wait(timeout=5)
            return original_fetch(*args, **kwargs)
        finally:
            with lock:
                active_fetches -= 1

    monkeypatch.setattr(pipeline_module, "_fetch_stock_candidates", synchronized_fetch)
    result = run_pipeline(_fixture_config(tmp_path / "out"))
    progress_output = capsys.readouterr().out

    assert result.dataset.summary["totalStocks"] == 2
    assert peak_active_fetches == 2
    assert progress_output.count("status=collected") == 2


def test_full_pipeline_retries_mapping_data_issue_entries(tmp_path: Path) -> None:
    mapping_path = tmp_path / "mapping.json"
    mapping = _read_json(DEFAULT_FIXTURE_MAPPING_FILE)
    entry = mapping["stocks"]["100"]
    entry["status"] = "data_issue"
    entry["lastRunStatus"] = "failed"
    entry["lastError"] = "historical Yahoo OHLC issue"
    entry["lastCheckedAt"] = "2026-12-25T12:30:00+05:30"
    entry["failureCount"] = 1
    mapping_path.write_text(json.dumps(mapping, indent=2) + "\n", encoding="utf-8")

    result = run_pipeline(
        _fixture_config(tmp_path / "out", mapping_file=mapping_path, save_mapping=True)
    )

    assert result.dataset.summary["totalStocks"] == 2
    assert result.mapping_store.stocks["100"]["status"] == "verified"
    assert result.mapping_store.stocks["100"]["lastRunStatus"] == "ok"


def test_rate_limited_candidate_is_retried_after_initial_pass(tmp_path: Path) -> None:
    mapping_store = load_mapping(DEFAULT_FIXTURE_MAPPING_FILE)
    entity = ScreenerEntityRef(
        screener_company_id="2726",
        company_code="XYZ",
        company_name="XYZ Ltd",
        company_link="https://www.screener.in/company/XYZ/",
    )
    initial = _StockCandidateFetch(
        candidates=[
            CandidateResult(
                "NSE",
                error="XYZ.NS: Too Many Requests",
                error_kind="rate_limited",
            ),
            CandidateResult("BSE", error="missing history", error_kind="not_found"),
        ],
        bars_by_exchange={"NSE": [], "BSE": []},
    )
    attempts: list[tuple[str, str]] = []
    sleeps: list[float] = []

    class RetryClient:
        def fetch_exchange_candidate(self, exchange, symbol, *, min_bars):
            attempts.append((exchange, symbol))
            return (
                CandidateResult(
                    exchange,
                    error=f"{symbol}: still rate limited",
                    error_kind="rate_limited",
                ),
                [],
            )

    _retry_retryable_company_fetches(
        {1: (entity, initial)},
        mapping_store=mapping_store,
        yfinance_client=RetryClient(),
        min_bars=2,
        sleep=sleeps.append,
        operation="YFinance collection",
    )

    assert attempts == [("NSE", "XYZ.NS")] * 9
    assert sleeps == [5.0] * 9
    assert initial.candidates[0].error_kind == "rate_limited"


def test_rate_limit_retries_stop_after_exchange_recovers() -> None:
    mapping_store = load_mapping(DEFAULT_FIXTURE_MAPPING_FILE)
    entity = ScreenerEntityRef(
        screener_company_id="2726",
        company_code="XYZ",
        company_name="XYZ Ltd",
        company_link="https://www.screener.in/company/XYZ/",
    )
    initial = _StockCandidateFetch(
        candidates=[CandidateResult("NSE", error="transient provider error", error_kind="transient")],
        bars_by_exchange={"NSE": []},
    )
    attempts = 0
    sleeps: list[float] = []

    class RecoveringClient:
        def fetch_exchange_candidate(self, exchange, symbol, *, min_bars):
            nonlocal attempts
            attempts += 1
            if attempts == 1:
                return CandidateResult(exchange, error="still transient", error_kind="transient"), []
            return CandidateResult(exchange, bars=2), []

    _retry_retryable_company_fetches(
        {1: (entity, initial)},
        mapping_store=mapping_store,
        yfinance_client=RecoveringClient(),
        min_bars=2,
        sleep=sleeps.append,
        operation="YFinance collection",
    )

    assert attempts == 2
    assert sleeps == [5.0, 5.0]
    assert initial.candidates[0].error_kind is None


def test_fixture_pipeline_stale_cleanup_and_cli_run(tmp_path: Path, capsys) -> None:
    output_dir = tmp_path / "out"
    config = _fixture_config(output_dir)
    run_pipeline(config)
    (output_dir / "details/stocks/stale.json").write_text("{}", encoding="utf-8")
    (output_dir / "details/indices/stale.json").write_text("{}", encoding="utf-8")
    (output_dir / "daily/stocks/stale.json").write_text("{}", encoding="utf-8")
    run_pipeline(config)
    assert not (output_dir / "details/stocks/stale.json").exists()
    assert not (output_dir / "details/indices/stale.json").exists()
    assert not (output_dir / "daily/stocks/stale.json").exists()
    assert (output_dir / "details/stocks/2726.json").is_file()
    assert (output_dir / "details/stocks/100.json").is_file()
    assert (output_dir / "daily/stocks/2726.json").is_file()
    assert (output_dir / "daily/stocks/100.json").is_file()
    _no_temp_files(output_dir)

    cli_output = tmp_path / "cli-out"
    exit_code = main(
        [
            "--fixtures",
            "-e",
            "TEST",
            "--output-dir",
            str(cli_output),
            "--request-delay-ms",
            "0",
            "--now",
            "2026-12-18T15:30:00Z",
        ]
    )
    captured = capsys.readouterr()
    assert exit_code == 0
    assert "Pipeline complete (fixtures, TEST)" in captured.out
    assert "totalStocks=2" in captured.out
    assert "totalIndices=4" in captured.out
    assert "Warning:" not in captured.err
    validate_output_directory(cli_output)


def test_missing_quarterly_fundamentals_is_reported_not_fatal(tmp_path: Path) -> None:
    fixture_copy = tmp_path / "screener-fixtures"
    shutil.copytree(DEFAULT_SCREENER_FIXTURE_DIR, fixture_copy)
    (fixture_copy / "companies" / "100" / "quarterly.json").unlink()
    output_dir = tmp_path / "out"
    result = run_pipeline(_fixture_config(output_dir, fixture_dir=fixture_copy))
    validate_output_directory(output_dir)
    summary = result.dataset.summary
    assert summary["totalStocks"] == 2
    assert summary["totalIndices"] == 4
    assert summary["dataQuality"]["skippedStocks"] == []
    assert summary["dataQuality"]["stocksWithMissingFundamentals"] == 1
    stocks = {stock["screenerCompanyId"]: stock for stock in summary["stocks"]}
    assert stocks["100"]["latestFundamentalsScore"] is None
    abc_detail = _read_json(output_dir / "details/stocks/100.json")
    assert abc_detail["quarterly"]["rows"] == []
    # No executable breakout remains for ABC in this fixture under next-week-open timing.
    for event in abc_detail["breakouts"]:
        assert event["fundamentalsScore"] is None
        assert event["fundamentalsQuarter"] is None


def test_benchmark_index_failure_is_mandatory(tmp_path: Path) -> None:
    empty_fixtures = tmp_path / "empty"
    empty_fixtures.mkdir()
    with pytest.raises(RuntimeError, match="momentum benchmark index 'nifty-500'"):
        run_pipeline(_fixture_config(tmp_path / "out", fixture_dir=empty_fixtures))


def test_empty_universe_fails_fast_and_max_entities_uses_numeric_id_order(tmp_path: Path) -> None:
    fixture_copy = tmp_path / "screener-fixtures"
    shutil.copytree(DEFAULT_SCREENER_FIXTURE_DIR, fixture_copy)
    shutil.rmtree(fixture_copy / "query")
    with pytest.raises(RuntimeError, match="returned zero companies"):
        run_pipeline(_fixture_config(tmp_path / "empty-universe-out", fixture_dir=fixture_copy))

    capped_output = tmp_path / "capped-out"
    result = run_pipeline(_fixture_config(capped_output, max_entities=1))
    validate_output_directory(capped_output)
    summary = result.dataset.summary
    assert summary["totalStocks"] == 1
    assert [stock["screenerCompanyId"] for stock in summary["stocks"]] == ["100"]
    assert result.entity_count == 1


def test_new_universe_company_auto_creates_candidate_mapping_and_saves_it(tmp_path: Path) -> None:
    mapping_path = tmp_path / "mapping.json"
    mapping = _read_json(DEFAULT_FIXTURE_MAPPING_FILE)
    del mapping["stocks"]["100"]
    mapping_path.write_text(json.dumps(mapping), encoding="utf-8")
    output_dir = tmp_path / "out"
    result = run_pipeline(
        _fixture_config(
            output_dir,
            mapping_file=mapping_path,
            save_mapping=True,
        )
    )
    validate_output_directory(output_dir)
    saved = load_mapping(mapping_path)
    assert set(saved.stocks) == {"2726", "100"}
    created = saved.stocks["100"]
    assert created["status"] == "verified"
    assert created["lastRunStatus"] == "ok"
    assert created["selectedSymbol"] == "ABC.NS"
    assert created["selectedExchange"] == "NSE"
    assert created["yfinanceSymbols"] == {"NSE": "ABC.NS", "BSE": "ABC.BO"}
    assert result.dataset.summary["totalStocks"] == 2


def test_retry_failed_merges_only_targeted_stock_and_preserves_untouched_files(tmp_path: Path) -> None:
    mapping_path = tmp_path / "mapping.json"
    mapping = _read_json(DEFAULT_FIXTURE_MAPPING_FILE)
    mapping["stocks"]["100"] = {
        "companyCode": "ABC",
        "companyName": "ABC & Co",
        "yfinanceSymbols": {"NSE": "MISSING.NS", "BSE": "MISSING.BO"},
        "status": "unresolved",
        "lastRunStatus": "failed",
        "lastCheckedAt": "2026-12-18T00:00:00+05:30",
        "lastError": "offline mapping correction required",
        "failureCount": 1,
    }
    mapping_path.write_text(json.dumps(mapping, indent=2) + "\n", encoding="utf-8")

    output_dir = tmp_path / "out"
    initial_config = _fixture_config(
        output_dir,
        mapping_file=mapping_path,
        save_mapping=True,
    )
    initial_result = run_pipeline(initial_config)
    validate_output_directory(output_dir)
    initial_summary = _read_json(output_dir / "summary.json")
    assert initial_summary["totalStocks"] == 1
    assert [stock["screenerCompanyId"] for stock in initial_summary["stocks"]] == ["2726"]
    assert len(initial_summary["dataQuality"]["skippedStocks"]) == 1
    assert initial_summary["dataQuality"]["skippedStocks"][0]["screenerCompanyId"] == "100"
    assert initial_summary["dataQuality"]["mapping"] == {
        "total": 2,
        "verified": 1,
        "failed": 1,
        "failureRate": 0.5,
        "lastRetryableCount": 1,
    }
    assert not (output_dir / "details/stocks/100.json").exists()
    assert not (output_dir / "daily/stocks/100.json").exists()
    persisted_mapping = _read_json(mapping_path)
    persisted_mapping["stocks"]["100"]["yfinanceSymbols"] = {"NSE": "ABC.NS", "BSE": "ABC.BO"}
    mapping_path.write_text(json.dumps(persisted_mapping, indent=2) + "\n", encoding="utf-8")

    before_xyz_detail = (output_dir / "details/stocks/2726.json").read_bytes()
    before_xyz_daily = (output_dir / "daily/stocks/2726.json").read_bytes()
    before_index_details = {
        path.name: path.read_bytes() for path in (output_dir / "details/indices").glob("*.json")
    }
    before_xyz_summary = copy.deepcopy(initial_summary["stocks"][0])
    before_breakouts = _read_json(output_dir / "breakouts.json")["breakouts"]
    before_xyz_events = [copy.deepcopy(event) for event in before_breakouts if event["screenerCompanyId"] == "2726"]
    # XYZ has 1 executed closed breakout + 1 pending-entry signal (last bar, no next open).
    assert len(before_xyz_events) == 2

    retry_now = datetime(2026, 12, 18, 16, 0, tzinfo=timezone.utc)
    retry_config = _fixture_config(
        output_dir,
        mapping_file=mapping_path,
        save_mapping=True,
        retry_failed=True,
        fixed_now=retry_now,
    )
    retry_result = run(retry_config)
    validate_output_directory(output_dir)
    assert retry_result.retry_mode is True
    assert retry_result.updated_stock_ids == ["100"]

    merged_summary = _read_json(output_dir / "summary.json")
    assert merged_summary["generatedAt"] == "2026-12-18T21:30:00"
    assert merged_summary["asOfWeek"] == "2026-12-11"
    assert merged_summary["totalStocks"] == 2
    assert merged_summary["totalIndices"] == 4
    assert merged_summary["dataQuality"]["skippedStocks"] == []
    assert merged_summary["dataQuality"]["stocksWithMissingFundamentals"] == 0
    assert merged_summary["dataQuality"]["mapping"] == {
        "total": 2,
        "verified": 2,
        "failed": 0,
        "failureRate": 0.0,
        "lastRetryableCount": 0,
    }
    merged_stocks = {stock["screenerCompanyId"]: stock for stock in merged_summary["stocks"]}
    assert set(merged_stocks) == {"2726", "100"}
    assert merged_stocks["2726"] == before_xyz_summary
    assert merged_stocks["100"]["companyCode"] == "ABC"
    # Last-bar breakout emits PENDING_ENTRY (visible) but entry cannot execute (no next candle).
    assert len(merged_stocks["100"]["thisWeekBreakouts"]) == 1
    assert merged_stocks["100"]["thisWeekBreakouts"][0]["status"] == "PENDING_ENTRY"

    # Untouched stock/index details and daily files must remain byte-for-byte unchanged.
    assert (output_dir / "details/stocks/2726.json").read_bytes() == before_xyz_detail
    assert (output_dir / "daily/stocks/2726.json").read_bytes() == before_xyz_daily
    for name, content in before_index_details.items():
        assert (output_dir / "details/indices" / name).read_bytes() == content

    abc_detail = _read_json(output_dir / "details/stocks/100.json")
    assert abc_detail["generatedAt"] == "2026-12-18T21:30:00"
    assert abc_detail["selectedSymbol"] == "ABC.NS"
    assert abc_detail["weekly"]["columns"][:6] == ["date", "price", "open", "high", "low", "close"]
    assert len(abc_detail["weekly"]["columns"]) == 14
    assert len(abc_detail["weekly"]["rows"][-1]) == 14
    assert all(value is not None for value in abc_detail["weekly"]["rows"][-1][10:14])
    assert abc_detail["weekly"]["rows"][-1][13] in {"UP", "DOWN"}
    assert abc_detail["indicatorMetadata"] == {
        "emaPeriod": 50,
        "supertrendAtrPeriod": 10,
        "supertrendMultiplier": 3.0,
        "supertrendDirectionValues": ["UP", "DOWN"],
    }
    abc_daily = _read_json(output_dir / "daily/stocks/100.json")
    assert abc_daily["generatedAt"] == "2026-12-18T21:30:00"
    assert abc_daily["selectedSymbol"] == "ABC.NS"
    assert abc_daily["entity"] == abc_detail["entity"]
    assert len(abc_daily["daily"]["rows"]) == 140
    assert len(abc_daily["daily"]["columns"]) == 11
    assert all(value is not None for value in abc_daily["daily"]["rows"][-1][6:11])
    assert abc_daily["daily"]["rows"][-1][10] in {"UP", "DOWN"}
    assert abc_daily["indicatorMetadata"] == abc_detail["indicatorMetadata"]

    merged_breakouts = _read_json(output_dir / "breakouts.json")
    assert merged_breakouts["generatedAt"] == "2026-12-18T21:30:00"
    # XYZ keeps its existing events (including pending-entry signal); ABC adds its pending-entry signal.
    assert len(merged_breakouts["breakouts"]) == 3
    merged_xyz_events = [
        event for event in merged_breakouts["breakouts"] if event["screenerCompanyId"] == "2726"
    ]
    assert merged_xyz_events == before_xyz_events
    abc_events = [event for event in merged_breakouts["breakouts"] if event["screenerCompanyId"] == "100"]
    assert len(abc_events) == 1
    assert abc_events[0]["status"] == "PENDING_ENTRY"

    saved = load_mapping(mapping_path)
    assert saved.stocks["100"]["status"] == "verified"
    assert saved.stocks["100"]["lastRunStatus"] == "ok"
    assert saved.stocks["100"]["selectedSymbol"] == "ABC.NS"
    assert saved.stocks["100"]["lastError"] is None
    _no_temp_files(output_dir)


def test_retry_failed_requires_existing_output(tmp_path: Path) -> None:
    config = _fixture_config(tmp_path / "missing", retry_failed=True)
    with pytest.raises(FileNotFoundError, match="requires an existing dataset"):
        run(config)


def test_invalid_derived_indicator_values_become_null_with_shared_warnings(
    tmp_path: Path,
    monkeypatch,
) -> None:
    original_series = dataset_module.compute_indicator_series
    original_daily = dataset_module.compute_hlc_indicators

    def injected_series(*args, **kwargs):
        series = original_series(*args, **kwargs)
        if (
            kwargs.get("is_benchmark") is False
            and len(args) > 1
            and args[1]
            and args[1][0] == pytest.approx(60.0)
        ):
            rows = list(series.rows)
            rows[50] = replace(
                rows[50],
                ema50=float("nan"),
                ema50_high=float("inf"),
                ema50_low=0.0,
                supertrend=0.0,
                supertrend_direction="UP",
                volume_ema50=-5.0,
                momentum_score=150.0,
            )
            return IndicatorSeries(tuple(rows))
        return series

    def injected_daily(*args, **kwargs):
        rows = original_daily(*args, **kwargs)
        if len(args) > 2 and args[2] and args[2][0] == pytest.approx(60.0):
            normalized = list(rows)
            normalized[20] = replace(
                normalized[20],
                ema50_high=float("nan"),
                ema50_low=float("-inf"),
                ema50=0.0,
                supertrend=float("inf"),
                supertrend_direction="DOWN",
            )
            return normalized
        return rows

    monkeypatch.setattr(dataset_module, "compute_indicator_series", injected_series)
    monkeypatch.setattr(dataset_module, "compute_hlc_indicators", injected_daily)

    output_dir = tmp_path / "out"
    result = run_pipeline(_fixture_config(output_dir))
    validate_output_directory(output_dir)

    stocks = {stock["screenerCompanyId"]: stock for stock in result.dataset.summary["stocks"]}
    xyz = stocks["2726"]
    warnings = xyz["dataQualityWarnings"]
    for fragment in (
        "weekly ema50 set to null on 1 date(s)",
        "weekly ema50High set to null on 1 date(s)",
        "weekly ema50Low set to null on 1 date(s)",
        "weekly supertrend set to null on 1 date(s)",
        "weekly volumeEma50 set to null on 1 date(s)",
        "weekly momentumScore set to null on 1 date(s)",
        "daily ema50 set to null on 1 date(s)",
        "daily supertrend set to null on 1 date(s)",
    ):
        assert any(fragment in warning for warning in warnings), fragment

    detail = _read_json(output_dir / "details/stocks/2726.json")
    daily = _read_json(output_dir / "daily/stocks/2726.json")
    assert detail["entity"]["dataQualityWarnings"] == warnings
    assert daily["entity"]["dataQualityWarnings"] == warnings

    weekly_row = detail["weekly"]["rows"][50]
    assert all(value is not None for value in weekly_row[:6])
    assert weekly_row[7] is not None
    assert weekly_row[6] is None
    assert weekly_row[8:14] == [None] * 6
    assert any(
        weekly_row[0] in warning
        for warning in warnings
        if "weekly supertrend set to null" in warning
    )

    daily_row = daily["daily"]["rows"][20]
    assert all(value is not None for value in daily_row[:6])
    assert daily_row[6:11] == [None] * 5
    assert any(
        daily_row[0] in warning
        for warning in warnings
        if "daily supertrend set to null" in warning
    )

    abc = stocks["100"]
    assert not any("derived indicators" in warning for warning in abc["dataQualityWarnings"])
    assert not any("set to null" in warning for warning in abc["dataQualityWarnings"])
    abc_detail = _read_json(output_dir / "details/stocks/100.json")
    assert any(value is not None for value in abc_detail["weekly"]["rows"][-1][10:14])


def test_expected_indicator_calculation_failure_is_isolated_per_stock(
    tmp_path: Path,
    monkeypatch,
) -> None:
    original_series = dataset_module.compute_indicator_series
    original_daily = dataset_module.compute_hlc_indicators

    def failing_series(*args, **kwargs):
        if (
            kwargs.get("is_benchmark") is False
            and len(args) > 1
            and args[1]
            and args[1][0] == pytest.approx(60.0)
        ):
            raise ValueError("synthetic weekly indicator failure")
        return original_series(*args, **kwargs)

    def failing_daily(*args, **kwargs):
        if len(args) > 2 and args[2] and args[2][0] == pytest.approx(60.0):
            raise OverflowError("synthetic daily indicator failure")
        return original_daily(*args, **kwargs)

    monkeypatch.setattr(dataset_module, "compute_indicator_series", failing_series)
    monkeypatch.setattr(dataset_module, "compute_hlc_indicators", failing_daily)

    output_dir = tmp_path / "out"
    result = run_pipeline(_fixture_config(output_dir))
    validate_output_directory(output_dir)

    stocks = {stock["screenerCompanyId"]: stock for stock in result.dataset.summary["stocks"]}
    xyz = stocks["2726"]
    warnings = xyz["dataQualityWarnings"]
    assert any(
        "weekly derived indicators" in warning
        and "synthetic weekly indicator failure" in warning
        for warning in warnings
    )
    assert any(
        "daily derived indicators" in warning
        and "synthetic daily indicator failure" in warning
        for warning in warnings
    )
    detail = _read_json(output_dir / "details/stocks/2726.json")
    daily = _read_json(output_dir / "daily/stocks/2726.json")
    assert detail["entity"]["dataQualityWarnings"] == warnings
    assert daily["entity"]["dataQualityWarnings"] == warnings
    weekly_rows = detail["weekly"]["rows"]
    assert len(weekly_rows) == 140
    assert all(weekly_rows[0][column] is not None for column in range(6))
    assert weekly_rows[0][7] is not None
    assert all(
        row[column] is None
        for row in weekly_rows
        for column in (6, 8, 9, 10, 11, 12, 13)
    )
    daily_rows = daily["daily"]["rows"]
    assert len(daily_rows) == 140
    assert all(daily_rows[0][column] is not None for column in range(6))
    assert all(row[column] is None for row in daily_rows for column in range(6, 11))

    abc = stocks["100"]
    assert not any("derived indicators" in warning for warning in abc["dataQualityWarnings"])
    abc_detail = _read_json(output_dir / "details/stocks/100.json")
    assert any(value is not None for value in abc_detail["weekly"]["rows"][-1][10:14])


def test_unexpected_indicator_programming_error_is_not_swallowed(
    tmp_path: Path,
    monkeypatch,
) -> None:
    original_series = dataset_module.compute_indicator_series

    def failing_series(*args, **kwargs):
        if (
            kwargs.get("is_benchmark") is False
            and len(args) > 1
            and args[1]
            and args[1][0] == pytest.approx(60.0)
        ):
            raise RuntimeError("programming bug")
        return original_series(*args, **kwargs)

    monkeypatch.setattr(dataset_module, "compute_indicator_series", failing_series)
    with pytest.raises(RuntimeError, match="programming bug"):
        run_pipeline(_fixture_config(tmp_path / "out"))


def test_retry_failed_preserves_indicator_warnings_across_outputs(
    tmp_path: Path,
    monkeypatch,
) -> None:
    mapping_path = tmp_path / "mapping.json"
    mapping = _read_json(DEFAULT_FIXTURE_MAPPING_FILE)
    mapping["stocks"]["100"] = {
        "companyCode": "ABC",
        "companyName": "ABC & Co",
        "yfinanceSymbols": {"NSE": "MISSING.NS", "BSE": "MISSING.BO"},
        "status": "unresolved",
        "lastRunStatus": "failed",
        "lastCheckedAt": "2026-12-18T00:00:00+05:30",
        "lastError": "offline mapping correction required",
        "failureCount": 1,
    }
    mapping_path.write_text(json.dumps(mapping, indent=2) + "\n", encoding="utf-8")

    output_dir = tmp_path / "out"
    initial_result = run_pipeline(
        _fixture_config(output_dir, mapping_file=mapping_path, save_mapping=True)
    )
    assert [stock["screenerCompanyId"] for stock in initial_result.dataset.summary["stocks"]] == ["2726"]

    persisted_mapping = _read_json(mapping_path)
    persisted_mapping["stocks"]["100"]["yfinanceSymbols"] = {
        "NSE": "ABC.NS",
        "BSE": "ABC.BO",
    }
    mapping_path.write_text(
        json.dumps(persisted_mapping, indent=2) + "\n",
        encoding="utf-8",
    )

    original_series = dataset_module.compute_indicator_series
    original_daily = dataset_module.compute_hlc_indicators

    def injected_series(*args, **kwargs):
        series = original_series(*args, **kwargs)
        if (
            kwargs.get("is_benchmark") is False
            and len(args) > 1
            and args[1]
            and args[1][0] == pytest.approx(90.0)
        ):
            rows = list(series.rows)
            rows[50] = replace(rows[50], supertrend=float("nan"), supertrend_direction="UP")
            return IndicatorSeries(tuple(rows))
        return series

    def injected_daily(*args, **kwargs):
        rows = original_daily(*args, **kwargs)
        if len(args) > 2 and args[2] and args[2][0] == pytest.approx(90.0):
            normalized = list(rows)
            normalized[20] = replace(
                normalized[20],
                supertrend=-3.0,
                supertrend_direction="DOWN",
            )
            return normalized
        return rows

    monkeypatch.setattr(dataset_module, "compute_indicator_series", injected_series)
    monkeypatch.setattr(dataset_module, "compute_hlc_indicators", injected_daily)

    retry_result = run(
        _fixture_config(
            output_dir,
            mapping_file=mapping_path,
            save_mapping=True,
            retry_failed=True,
            fixed_now=datetime(2026, 12, 18, 16, 0, tzinfo=timezone.utc),
        )
    )
    validate_output_directory(output_dir)
    assert retry_result.updated_stock_ids == ["100"]

    merged_summary = _read_json(output_dir / "summary.json")
    stocks = {stock["screenerCompanyId"]: stock for stock in merged_summary["stocks"]}
    warnings = stocks["100"]["dataQualityWarnings"]
    assert any("weekly supertrend set to null" in warning for warning in warnings)
    assert any("daily supertrend set to null" in warning for warning in warnings)
    abc_detail = _read_json(output_dir / "details/stocks/100.json")
    abc_daily = _read_json(output_dir / "daily/stocks/100.json")
    assert abc_detail["entity"]["dataQualityWarnings"] == warnings
    assert abc_daily["entity"]["dataQualityWarnings"] == warnings
    assert abc_detail["weekly"]["rows"][50][12] is None
    assert abc_detail["weekly"]["rows"][50][13] is None
    assert abc_daily["daily"]["rows"][20][9] is None
    assert abc_daily["daily"]["rows"][20][10] is None


def test_validation_rejects_corrupted_contract_fields(tmp_path: Path) -> None:
    output_dir = tmp_path / "out"
    run_pipeline(_fixture_config(output_dir))
    dataset = load_dataset(output_dir)
    validate_dataset(dataset)

    bad = copy.deepcopy(dataset)
    bad.summary["totalStocks"] = 99
    with pytest.raises(DatasetValidationError, match="totalStocks"):
        validate_dataset(bad)

    bad = copy.deepcopy(dataset)
    bad.summary["dataQuality"]["mapping"]["failureRate"] = 0.5
    with pytest.raises(DatasetValidationError, match="failureRate"):
        validate_dataset(bad)

    bad = copy.deepcopy(dataset)
    bad.stock_details["2726"]["weekly"]["columns"].pop()
    with pytest.raises(DatasetValidationError, match="weekly.columns"):
        validate_dataset(bad)

    bad = copy.deepcopy(dataset)
    bad.stock_details["2726"]["weekly"]["rows"][0][5] = None
    with pytest.raises(DatasetValidationError, match="weekly"):
        validate_dataset(bad)

    bad = copy.deepcopy(dataset)
    bad.breakouts["breakouts"].pop()
    with pytest.raises(DatasetValidationError, match="breakouts.json"):
        validate_dataset(bad)

    bad = copy.deepcopy(dataset)
    bad.summary["generatedBy"] = "something-else"
    with pytest.raises(DatasetValidationError, match="summary.generatedBy"):
        validate_dataset(bad)

    bad = copy.deepcopy(dataset)
    del bad.stock_details["2726"]["selectedSymbol"]
    with pytest.raises(DatasetValidationError, match="selectedSymbol"):
        validate_dataset(bad)

    bad = copy.deepcopy(dataset)
    bad.stock_details["2726"]["appliedOverrides"] = "not-an-array"
    with pytest.raises(DatasetValidationError, match="appliedOverrides"):
        validate_dataset(bad)

    bad = copy.deepcopy(dataset)
    bad.stock_details["2726"]["breakouts"][0]["isAth"] = "yes"
    with pytest.raises(DatasetValidationError, match="isAth"):
        validate_dataset(bad)

    bad = copy.deepcopy(dataset)
    bad.index_details["nifty-50"]["priceSource"] = "yfinance"
    with pytest.raises(DatasetValidationError, match="priceSource"):
        validate_dataset(bad)

    bad = copy.deepcopy(dataset)
    bad.summary["stocks"][0]["latestFundamentalsScore"] = 12.0
    with pytest.raises(DatasetValidationError, match="latestFundamentalsScore"):
        validate_dataset(bad)

    bad = copy.deepcopy(dataset)
    bad.summary["stocks"][0]["dailyFile"] = "daily/stocks/wrong.json"
    with pytest.raises(DatasetValidationError, match="dailyFile"):
        validate_dataset(bad)

    bad = copy.deepcopy(dataset)
    del bad.stock_daily_details["2726"]
    with pytest.raises(DatasetValidationError, match="daily document is missing"):
        validate_dataset(bad)

    bad = copy.deepcopy(dataset)
    bad.stock_daily_details["2726"]["daily"]["columns"].pop()
    with pytest.raises(DatasetValidationError, match="daily.columns"):
        validate_dataset(bad)

    bad = copy.deepcopy(dataset)
    bad.stock_daily_details["2726"]["daily"]["rows"][0][1] = None
    with pytest.raises(DatasetValidationError, match="daily.open"):
        validate_dataset(bad)

    bad = copy.deepcopy(dataset)
    bad.stock_daily_details["2726"]["daily"]["rows"][0][2] = 1.0
    with pytest.raises(DatasetValidationError, match="daily.high"):
        validate_dataset(bad)

    bad = copy.deepcopy(dataset)
    bad.stock_daily_details["2726"]["daily"]["rows"][1][0] = "2024-04-12"
    with pytest.raises(DatasetValidationError, match="daily dates must be strictly ascending"):
        validate_dataset(bad)

    bad = copy.deepcopy(dataset)
    bad.stock_daily_details["2726"]["daily"]["rows"][-1][0] = "2026-12-18"
    with pytest.raises(DatasetValidationError, match="on or before asOfWeek"):
        validate_dataset(bad)

    bad = copy.deepcopy(dataset)
    bad.stock_daily_details["2726"]["asOfWeek"] = "2026-12-18"
    with pytest.raises(DatasetValidationError, match="daily asOfWeek"):
        validate_dataset(bad)

    bad = copy.deepcopy(dataset)
    bad.stock_daily_details["2726"]["generatedAt"] = "2026-12-18T21:00:01"
    with pytest.raises(DatasetValidationError, match="daily generatedAt"):
        validate_dataset(bad)

    bad = copy.deepcopy(dataset)
    bad.stock_daily_details["2726"]["selectedSymbol"] = "OTHER.NS"
    with pytest.raises(DatasetValidationError, match="daily selectedSymbol"):
        validate_dataset(bad)

    bad = copy.deepcopy(dataset)
    bad.stock_daily_details["2726"]["entity"]["companyCode"] = "OTHER"
    with pytest.raises(DatasetValidationError, match="daily entity"):
        validate_dataset(bad)

    bad = copy.deepcopy(dataset)
    bad.stock_daily_details["2726"]["appliedOverrides"] = [
        {
            "id": "x",
            "priceFactor": 0.5,
            "volumeFactor": 2.0,
            "affectedBars": 0,
            "firstAffectedDate": None,
            "lastAffectedDate": None,
        }
    ]
    with pytest.raises(DatasetValidationError, match="daily appliedOverrides"):
        validate_dataset(bad)

    bad = copy.deepcopy(dataset)
    bad.stock_details["2726"]["weekly"]["rows"][-1][13] = None
    with pytest.raises(
        DatasetValidationError,
        match="supertrend and supertrendDirection must both be null or both present",
    ):
        validate_dataset(bad)

    bad = copy.deepcopy(dataset)
    bad.stock_details["2726"]["weekly"]["rows"][-1][12] = None
    with pytest.raises(
        DatasetValidationError,
        match="supertrend and supertrendDirection must both be null or both present",
    ):
        validate_dataset(bad)

    bad = copy.deepcopy(dataset)
    bad.stock_details["2726"]["weekly"]["rows"][-1][13] = "SIDEWAYS"
    with pytest.raises(DatasetValidationError, match="supertrendDirection must be UP, DOWN, or null"):
        validate_dataset(bad)

    bad = copy.deepcopy(dataset)
    bad.stock_details["2726"]["weekly"]["rows"][-1][12] = float("nan")
    with pytest.raises(DatasetValidationError, match="supertrend must be finite"):
        validate_dataset(bad)

    bad = copy.deepcopy(dataset)
    bad.stock_details["2726"]["weekly"]["rows"][-1][6] = 0.0
    with pytest.raises(DatasetValidationError, match="weekly.ema50 must be finite and positive"):
        validate_dataset(bad)

    bad = copy.deepcopy(dataset)
    bad.stock_details["2726"]["weekly"]["rows"][-1][8] = -1.0
    with pytest.raises(DatasetValidationError, match="weekly.volumeEma50 must be finite and non-negative"):
        validate_dataset(bad)

    bad = copy.deepcopy(dataset)
    bad.index_details["nifty-50"]["weekly"]["rows"][-1][2] = 0.0
    with pytest.raises(DatasetValidationError, match="weekly.ema50 must be finite and positive"):
        validate_dataset(bad)

    bad = copy.deepcopy(dataset)
    bad.stock_daily_details["2726"]["daily"]["rows"][-1][8] = -1.0
    with pytest.raises(DatasetValidationError, match="daily.ema50 must be finite and positive"):
        validate_dataset(bad)

    bad = copy.deepcopy(dataset)
    bad.stock_details["2726"]["entity"]["dataQualityWarnings"] = "not-an-array"
    with pytest.raises(DatasetValidationError, match="dataQualityWarnings"):
        validate_dataset(bad)

    bad = copy.deepcopy(dataset)
    bad.stock_daily_details["2726"]["daily"]["rows"][-1][10] = None
    with pytest.raises(
        DatasetValidationError,
        match="supertrend and supertrendDirection must both be null or both present",
    ):
        validate_dataset(bad)

    bad = copy.deepcopy(dataset)
    bad.stock_daily_details["2726"]["daily"]["rows"][-1][9] = float("inf")
    with pytest.raises(DatasetValidationError, match="supertrend must be finite"):
        validate_dataset(bad)

    bad = copy.deepcopy(dataset)
    del bad.stock_details["2726"]["indicatorMetadata"]
    with pytest.raises(DatasetValidationError, match="indicatorMetadata must be an object"):
        validate_dataset(bad)

    bad = copy.deepcopy(dataset)
    bad.stock_details["2726"]["indicatorMetadata"]["supertrendMultiplier"] = 2.0
    with pytest.raises(DatasetValidationError, match="supertrendMultiplier must be 3.0"):
        validate_dataset(bad)

    bad = copy.deepcopy(dataset)
    del bad.stock_daily_details["2726"]["indicatorMetadata"]
    with pytest.raises(DatasetValidationError, match="indicatorMetadata must be an object"):
        validate_dataset(bad)

    bad = copy.deepcopy(dataset)
    bad.summary["stocks"][0]["unexpectedMetric"] = float("nan")
    with pytest.raises(DatasetValidationError, match="not safely JSON serializable"):
        validate_dataset(bad)

    bad_output_dir = tmp_path / "missing-daily"
    shutil.copytree(output_dir, bad_output_dir)
    (bad_output_dir / "daily/stocks/100.json").unlink()
    with pytest.raises(DatasetValidationError, match="Unable to load dataset"):
        validate_output_directory(bad_output_dir)


def test_json_serialization_rejects_non_finite_values(tmp_path: Path) -> None:
    for label, value in (
        ("nan", float("nan")),
        ("inf", float("inf")),
        ("neg-inf", float("-inf")),
    ):
        with pytest.raises(ValueError, match="non-finite float"):
            _json_ready(value)
        target = tmp_path / f"{label}.json"
        with pytest.raises(ValueError, match="Out of range float values"):
            _write_json_atomic(target, {"value": value})
        assert not target.exists()
    _no_temp_files(tmp_path)


def test_daily_persistence_uses_overridden_bars_and_as_of_week_cutoff(tmp_path: Path) -> None:
    yfinance_fixtures = tmp_path / "yfinance-fixtures"
    shutil.copytree(DEFAULT_YFINANCE_FIXTURE_DIR, yfinance_fixtures)
    with (yfinance_fixtures / "ABC.NS.csv").open("a", encoding="utf-8") as handle:
        handle.write("2026-12-18,110.0,110.0,110.0,110.0,110.0,300000\n")

    overrides_path = tmp_path / "overrides.json"
    overrides_path.write_text(
        json.dumps(
            {
                "schemaVersion": 1,
                "overrides": [
                    {
                        "id": "abc-test-split",
                        "screenerCompanyId": "100",
                        "companyCode": "ABC",
                        "type": "split",
                        "exDate": "2026-12-10",
                        "priceFactor": 0.5,
                        "volumeFactor": 2.0,
                        "source": "test",
                        "confidence": "high",
                        "notes": "test split for daily persistence",
                    }
                ],
            }
        ),
        encoding="utf-8",
    )
    output_dir = tmp_path / "out"
    run_pipeline(
        _fixture_config(
            output_dir,
            yfinance_fixture_dir=yfinance_fixtures,
            overrides_file=overrides_path,
        )
    )
    validate_output_directory(output_dir)

    abc_daily = _read_json(output_dir / "daily/stocks/100.json")
    abc_detail = _read_json(output_dir / "details/stocks/100.json")
    rows_by_date = {row[0]: row for row in abc_daily["daily"]["rows"]}
    assert set(rows_by_date) == {row[0] for row in abc_detail["weekly"]["rows"]}
    assert "2026-12-18" not in rows_by_date
    assert abc_daily["daily"]["rows"][-1][0] == "2026-12-11"
    assert len(abc_daily["daily"]["rows"]) == 140

    # Bars strictly before exDate are adjusted; bars on/after exDate are unchanged.
    assert rows_by_date["2026-12-04"][:6] == [
        "2026-12-04",
        47.5,
        47.5,
        47.5,
        47.5,
        479000,
    ]
    assert rows_by_date["2026-12-11"][:6] == [
        "2026-12-11",
        103.0,
        103.0,
        103.0,
        103.0,
        1180000,
    ]
    assert len(rows_by_date["2026-12-04"]) == 11
    assert rows_by_date["2026-12-04"][8] is not None
    assert rows_by_date["2026-12-04"][9] is not None
    assert rows_by_date["2026-12-04"][10] in {"UP", "DOWN"}
    assert rows_by_date["2024-04-12"][4] == pytest.approx(45.0)
    assert rows_by_date["2024-04-12"][5] == 200000

    assert abc_daily["appliedOverrides"] == abc_detail["appliedOverrides"]
    assert len(abc_daily["appliedOverrides"]) == 1
    audit = abc_daily["appliedOverrides"][0]
    assert audit["id"] == "abc-test-split"
    assert audit["affectedBars"] == 139
    assert audit["firstAffectedDate"] == "2024-04-12"
    assert audit["lastAffectedDate"] == "2026-12-04"

    weekly_by_date = {row[0]: row for row in abc_detail["weekly"]["rows"]}
    assert weekly_by_date["2026-12-04"][5] == pytest.approx(47.5)
    assert weekly_by_date["2026-12-04"][7] == 479000
    assert weekly_by_date["2026-12-11"][5] == pytest.approx(103.0)

    # XYZ had no override: daily bars remain raw and unchanged.
    xyz_daily = _read_json(output_dir / "daily/stocks/2726.json")
    assert xyz_daily["appliedOverrides"] == []
    assert xyz_daily["daily"]["rows"][0][4] == pytest.approx(60.0)
    assert xyz_daily["daily"]["rows"][0][5] == 100000


def test_cli_validation_defaults_and_help(capsys) -> None:
    fixture_args = parse_args(["--fixtures"])
    assert fixture_args.mode == "fixtures"
    assert fixture_args.effective_mapping_file == DEFAULT_FIXTURE_MAPPING_FILE
    assert fixture_args.max_pages == 1
    live_args = parse_args(["--live"])
    assert live_args.mode == "live"
    assert live_args.effective_mapping_file == DEFAULT_MAPPING_FILE
    assert live_args.indices_file == DEFAULT_INDICES_FILE
    assert live_args.yfinance_fixture_dir == DEFAULT_YFINANCE_FIXTURE_DIR

    assert main(["--help"]) == 0
    assert "Usage: python -m ltb_yfinance" in capsys.readouterr().out

    assert main(["--fixtures", "-e", "DEV"]) == 2
    assert main(["--live", "-e", "PROD"]) == 2
    assert main(["--fixtures", "-e", "PROD", "--confirm-prod"]) == 2
    assert main(["--fixtures", "--live"]) == 2
    assert main(["--fixtures", "--unknown-option"]) == 2
    assert main([]) == 2
    capsys.readouterr()


def test_collection_fetches_screener_prices_only_for_suspicious_history(
    tmp_path: Path,
) -> None:
    bars = [
        DailyBar(date(2025, 7, 18), 1223.46, 1223.46, 1223.46, 1223.46, 100),
        DailyBar(date(2025, 7, 25), 1217.16, 1217.16, 1217.16, 1217.16, 100),
        DailyBar(date(2025, 8, 1), 1208.52, 1208.52, 1208.52, 1208.52, 100),
        DailyBar(date(2025, 8, 4), 1216.75, 1216.75, 1216.75, 1216.75, 100),
        DailyBar(date(2025, 8, 5), 1218.0, 1218.0, 1218.0, 1218.0, 100),
        DailyBar(date(2025, 8, 6), 70.95, 70.95, 70.95, 70.95, 100),
        DailyBar(date(2025, 8, 8), 74.29, 74.29, 74.29, 74.29, 100),
        DailyBar(date(2025, 8, 14), 76.4944, 76.4944, 76.4944, 76.4944, 100),
        DailyBar(date(2025, 8, 22), 71.40, 71.40, 71.40, 71.40, 100),
    ]
    screener_points = [
        WeeklyPricePoint(date(2025, 7, 18), 67.97),
        WeeklyPricePoint(date(2025, 7, 25), 67.62),
        WeeklyPricePoint(date(2025, 8, 1), 67.14),
        WeeklyPricePoint(date(2025, 8, 8), 74.29),
        WeeklyPricePoint(date(2025, 8, 14), 76.50),
        WeeklyPricePoint(date(2025, 8, 22), 71.40),
    ]

    class ScreenerStub:
        def __init__(self) -> None:
            self.weekly_price_calls: list[str] = []

        def fetch_weekly_stock_prices(self, entity: ScreenerEntityRef):
            self.weekly_price_calls.append(entity.screener_company_id)
            return screener_points

        def fetch_company_attributes(self, entity: ScreenerEntityRef):
            return None

        def fetch_quarterly_results(self, entity: ScreenerEntityRef):
            return []

    screener = ScreenerStub()
    stock, failure = _assemble_stock_from_candidates(
        ScreenerEntityRef("100", "ABC", "ABC & Co"),
        _StockCandidateFetch(
            candidates=[
                CandidateResult(
                    exchange="NSE",
                    bars=len(bars),
                    start=bars[0].date,
                    end=bars[-1].date,
                    split_events=((date(2025, 8, 18), 9.0),),
                )
            ],
            bars_by_exchange={"NSE": bars},
        ),
        mapping_store=load_mapping(DEFAULT_FIXTURE_MAPPING_FILE),
        overrides=EMPTY_OVERRIDES,
        screener=screener,
        config=_fixture_config(tmp_path / "out", min_bars=1),
        now=FIXED_NOW,
    )

    assert failure is None
    assert stock is not None
    assert screener.weekly_price_calls == ["100"]
    assert stock.applied_split_adjustments[0]["source"] == "Screener weekly close correlation"
    assert stock.applied_split_adjustments[0]["splitRatio"] == pytest.approx(18.0)
    assert next(bar for bar in stock.daily_bars if bar.date == date(2025, 8, 1)).close == pytest.approx(67.14)
    assert any("market cap" in warning.lower() for warning in stock.data_quality_warnings)

