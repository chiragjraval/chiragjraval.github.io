from __future__ import annotations

import json
import shutil
from datetime import datetime, timezone
from pathlib import Path

from ltb_yfinance.config import (
    DEFAULT_FIXTURE_MAPPING_FILE,
    DEFAULT_INDICES_FILE,
    DEFAULT_OVERRIDES_FILE,
    DEFAULT_SCREENER_FIXTURE_DIR,
    DEFAULT_YFINANCE_FIXTURE_DIR,
    PipelineConfig,
)
from ltb_yfinance.parity import build_parity_report, main, write_parity_report
from ltb_yfinance.pipeline import run_pipeline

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


def _read_json(path: Path):
    return json.loads(path.read_text(encoding="utf-8"))


def _write_json(path: Path, payload) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")


def _make_fixture_pair(tmp_path: Path) -> tuple[Path, Path]:
    new_dir = tmp_path / "new"
    run_pipeline(_fixture_config(new_dir))
    old_dir = tmp_path / "old"
    shutil.copytree(new_dir, old_dir, ignore=shutil.ignore_patterns("daily"))

    summary = _read_json(old_dir / "summary.json")
    summary["schemaVersion"] = 3
    for key in ("priceSource", "indexPriceSource", "adjustmentMode", "generatedBy"):
        summary.pop(key, None)
    summary["dataQuality"].pop("mapping", None)
    for stock in summary["stocks"]:
        stock.pop("dailyFile", None)
        stock.pop("dataQualityWarnings", None)
    _write_json(old_dir / "summary.json", summary)

    breakouts = _read_json(old_dir / "breakouts.json")
    breakouts["schemaVersion"] = 3
    for key in ("priceSource", "indexPriceSource", "adjustmentMode", "generatedBy"):
        breakouts.pop(key, None)
    _write_json(old_dir / "breakouts.json", breakouts)

    for detail_path in (old_dir / "details" / "stocks").glob("*.json"):
        detail = _read_json(detail_path)
        detail["schemaVersion"] = 3
        detail["entity"].pop("dataQualityWarnings", None)
        for key in (
            "priceSource",
            "adjustmentMode",
            "generatedBy",
            "selectedSymbol",
            "selectedExchange",
            "appliedOverrides",
            "indicatorMetadata",
        ):
            detail.pop(key, None)
        weekly = detail["weekly"]
        columns = weekly["columns"]
        legacy_removed = {
            "open",
            "high",
            "low",
            "close",
            "ema50High",
            "ema50Low",
            "supertrend",
            "supertrendDirection",
        }
        keep_indices = [
            index for index, column in enumerate(columns) if column not in legacy_removed
        ]
        weekly["columns"] = [columns[index] for index in keep_indices]
        weekly["rows"] = [[row[index] for index in keep_indices] for row in weekly["rows"]]
        _write_json(detail_path, detail)

    for detail_path in (old_dir / "details" / "indices").glob("*.json"):
        detail = _read_json(detail_path)
        detail["schemaVersion"] = 3
        for key in ("priceSource", "generatedBy"):
            detail.pop(key, None)
        _write_json(detail_path, detail)

    return old_dir, new_dir


def test_parity_report_passes_and_records_only_expected_additive_fields(tmp_path: Path) -> None:
    old_dir, new_dir = _make_fixture_pair(tmp_path)
    report = build_parity_report(
        old_dir,
        new_dir,
        mapping_file=DEFAULT_FIXTURE_MAPPING_FILE,
        overrides_file=DEFAULT_OVERRIDES_FILE,
    )

    assert report["status"] == "pass"
    assert report["contractParity"]["passed"] is True
    assert report["contractParity"]["unexpectedDifferences"] == []
    additive = set(report["contractParity"]["observedAdditiveFields"])
    assert "summary.json.priceSource" in additive
    assert "summary.json.dataQuality.mapping" in additive
    assert "summary.json.stocks[*].dailyFile" in additive
    assert "summary.json.stocks[*].dataQualityWarnings" in additive
    assert "details/stocks/*.json.entity.dataQualityWarnings" in additive
    assert "breakouts.json.priceSource" in additive
    assert "details/stocks/*.json.appliedOverrides" in additive
    assert "details/stocks/*.json.indicatorMetadata" in additive
    for column in (
        "open",
        "high",
        "low",
        "close",
        "ema50High",
        "ema50Low",
        "supertrend",
        "supertrendDirection",
    ):
        assert f"details/stocks/*.json.weekly.column.{column}" in additive
    assert "details/indices/*.json.priceSource" in additive

    value = report["valueDiagnostics"]
    assert value["asOfWeek"] == {"old": "2026-12-11", "new": "2026-12-11", "matches": True}
    assert value["universe"]["oldStockCount"] == 2
    assert value["universe"]["newStockCount"] == 2
    assert value["universe"]["missingInNewStockIds"] == []
    assert value["universe"]["extraInNewStockIds"] == []
    assert value["universe"]["oldIndexCount"] == 4
    assert value["universe"]["newIndexCount"] == 4
    assert value["stocks"]["compared"] == 2
    assert value["stocks"]["weeklyPriceRowsCompared"] == 280
    assert value["stocks"]["quarterly"]["differencesBeyondTolerance"] == 0
    assert value["stocks"]["quarterly"]["maxAbsDifference"] <= 0.01
    assert value["indices"]["compared"] == 4
    assert value["indices"]["weeklyPriceRowsCompared"] == 560
    assert value["overrides"]["activeOverrideCount"] == 0
    assert value["overrides"]["valid"] is True
    assert value["mapping"]["newSummaryMapping"]["total"] == 2
    assert value["mapping"]["unresolvedMappingCount"] == 0

    output_file = tmp_path / "parity-report.json"
    write_parity_report(report, output_file)
    assert _read_json(output_file)["status"] == "pass"


def test_parity_cli_writes_report_and_detects_structural_differences(tmp_path: Path) -> None:
    old_dir, new_dir = _make_fixture_pair(tmp_path)
    summary_path = new_dir / "summary.json"
    summary = _read_json(summary_path)
    summary.pop("weeklyDates")
    summary["stocks"][0]["unexpectedField"] = True
    _write_json(summary_path, summary)
    (new_dir / "daily" / "stocks" / "2726.json").unlink()
    stock_detail_path = new_dir / "details" / "stocks" / "100.json"
    stock_detail = _read_json(stock_detail_path)
    stock_detail.pop("quarterly")
    _write_json(stock_detail_path, stock_detail)

    output_file = tmp_path / "reports" / "parity.json"
    exit_code = main(
        [
            "--old-dir",
            str(old_dir),
            "--new-dir",
            str(new_dir),
            "--output-file",
            str(output_file),
            "--overrides-file",
            str(DEFAULT_OVERRIDES_FILE),
        ]
    )
    assert exit_code == 1
    report = _read_json(output_file)
    assert report["status"] == "fail"
    assert report["contractParity"]["passed"] is False
    errors = "\n".join(report["contractParity"]["unexpectedDifferences"])
    assert "missing required field 'weeklyDates'" in errors
    assert "unexpected field 'unexpectedField'" in errors
    assert "new daily stock 2726" in errors
    assert "field 'quarterly' present in old dataset but missing in new dataset" in errors


def test_parity_reports_universe_value_and_mapping_differences_without_failing_contract(
    tmp_path: Path,
) -> None:
    old_dir, new_dir = _make_fixture_pair(tmp_path)

    summary_path = new_dir / "summary.json"
    summary = _read_json(summary_path)
    summary["stocks"] = [row for row in summary["stocks"] if row["screenerCompanyId"] != "100"]
    summary["totalStocks"] = len(summary["stocks"])
    summary["dataQuality"]["skippedStocks"] = [{"screenerCompanyId": "100", "reason": "mapping_failed"}]
    summary["dataQuality"]["mapping"] = {
        "total": 2,
        "verified": 1,
        "failed": 1,
        "failureRate": 0.5,
        "lastRetryableCount": 1,
    }
    for row in summary["stocks"]:
        if row["screenerCompanyId"] == "2726":
            row["latestPrice"] = 176.0
            row["latestMomentumScore"] = 90.0
    _write_json(summary_path, summary)
    (new_dir / "details" / "stocks" / "100.json").unlink()
    (new_dir / "daily" / "stocks" / "100.json").unlink()

    detail_path = new_dir / "details" / "stocks" / "2726.json"
    detail = _read_json(detail_path)
    columns = detail["weekly"]["columns"]
    date_idx = columns.index("date")
    price_idx = columns.index("price")
    target_date = detail["weekly"]["rows"][-1][date_idx]
    for row in detail["weekly"]["rows"]:
        if row[date_idx] == target_date:
            row[price_idx] = float(row[price_idx]) * 1.1
            break
    _write_json(detail_path, detail)

    report = build_parity_report(old_dir, new_dir, overrides_file=DEFAULT_OVERRIDES_FILE)
    assert report["status"] == "pass"
    assert report["contractParity"]["passed"] is True
    value = report["valueDiagnostics"]
    assert value["universe"]["missingInNewStockIds"] == ["100"]
    assert value["universe"]["extraInNewStockIds"] == []
    assert [item["screenerCompanyId"] for item in value["universe"]["newSkippedStocks"]] == ["100"]
    assert value["stocks"]["latestPricePctDifference"]["maxAbsPct"] == 10.0
    assert value["stocks"]["weeklyPricePctDifference"]["maxAbsPct"] == 10.0
    assert value["stocks"]["topPriceDifferenceStocks"][0]["screenerCompanyId"] == "2726"
    assert value["mapping"]["newSummaryMapping"] == {
        "total": 2,
        "verified": 1,
        "failed": 1,
        "failureRate": 0.5,
        "lastRetryableCount": 1,
    }


def test_parity_treats_weekly_history_length_and_latest_date_differences_as_value_diagnostics(
    tmp_path: Path,
) -> None:
    old_dir, new_dir = _make_fixture_pair(tmp_path)
    old_detail_path = old_dir / "details" / "stocks" / "2726.json"
    old_detail = _read_json(old_detail_path)
    old_detail["weekly"]["rows"] = old_detail["weekly"]["rows"][1:-1]
    _write_json(old_detail_path, old_detail)

    report = build_parity_report(
        old_dir,
        new_dir,
        overrides_file=DEFAULT_OVERRIDES_FILE,
    )

    assert report["status"] == "pass"
    assert report["contractParity"]["passed"] is True
    assert report["contractParity"]["unexpectedDifferences"] == []
    assert report["valueDiagnostics"]["stocks"]["compared"] == 2
    assert report["valueDiagnostics"]["stocks"]["weeklyPriceRowsCompared"] > 0


def test_parity_accepts_old_schema_3_or_4_and_requires_new_schema_4(tmp_path: Path) -> None:
    old_dir, new_dir = _make_fixture_pair(tmp_path)
    report = build_parity_report(old_dir, new_dir, overrides_file=DEFAULT_OVERRIDES_FILE)
    assert report["contractParity"]["passed"] is True

    for filename in ("summary.json", "breakouts.json"):
        path = old_dir / filename
        payload = _read_json(path)
        payload["schemaVersion"] = 4
        _write_json(path, payload)
    for path in (old_dir / "details").glob("*/*.json"):
        payload = _read_json(path)
        payload["schemaVersion"] = 4
        _write_json(path, payload)
    report = build_parity_report(old_dir, new_dir, overrides_file=DEFAULT_OVERRIDES_FILE)
    assert report["contractParity"]["passed"] is True

    new_summary_path = new_dir / "summary.json"
    new_summary = _read_json(new_summary_path)
    new_summary["schemaVersion"] = 3
    _write_json(new_summary_path, new_summary)
    report = build_parity_report(old_dir, new_dir, overrides_file=DEFAULT_OVERRIDES_FILE)
    assert report["status"] == "fail"
    errors = "\n".join(report["contractParity"]["unexpectedDifferences"])
    assert "summary.json: new schemaVersion must be 4 (got 3)" in errors

    new_summary["schemaVersion"] = 4
    _write_json(new_summary_path, new_summary)
    old_summary_path = old_dir / "summary.json"
    old_summary = _read_json(old_summary_path)
    old_summary["schemaVersion"] = 2
    _write_json(old_summary_path, old_summary)
    report = build_parity_report(old_dir, new_dir, overrides_file=DEFAULT_OVERRIDES_FILE)
    assert report["status"] == "fail"
    errors = "\n".join(report["contractParity"]["unexpectedDifferences"])
    assert "summary.json: unsupported old schemaVersion 2" in errors


def test_parity_requires_indicator_metadata_on_daily_documents(tmp_path: Path) -> None:
    old_dir, new_dir = _make_fixture_pair(tmp_path)
    daily_path = new_dir / "daily" / "stocks" / "100.json"
    daily = _read_json(daily_path)
    daily.pop("indicatorMetadata")
    _write_json(daily_path, daily)

    report = build_parity_report(old_dir, new_dir, overrides_file=DEFAULT_OVERRIDES_FILE)
    assert report["status"] == "fail"
    errors = "\n".join(report["contractParity"]["unexpectedDifferences"])
    assert "daily/stocks/100.json: missing required field 'indicatorMetadata'" in errors


def test_parity_audits_applied_overrides_against_active_config(tmp_path: Path) -> None:
    old_dir, new_dir = _make_fixture_pair(tmp_path)
    overrides_file = tmp_path / "overrides.json"
    _write_json(
        overrides_file,
        {
            "schemaVersion": 1,
            "overrides": [
                {
                    "id": "test-override",
                    "screenerCompanyId": "2726",
                    "companyCode": "XYZ",
                    "type": "split",
                    "exDate": "2024-07-01",
                    "priceFactor": 1.0,
                    "volumeFactor": 1.0,
                    "source": "test",
                    "confidence": "high",
                    "notes": "parity audit test",
                }
            ],
        },
    )
    detail_path = new_dir / "details" / "stocks" / "2726.json"
    detail = _read_json(detail_path)
    detail["appliedOverrides"] = [
        {
            "id": "test-override",
            "screenerCompanyId": "2726",
            "companyCode": "XYZ",
            "type": "split",
            "exDate": "2024-07-01",
            "priceFactor": 1.0,
            "volumeFactor": 1.0,
            "source": "test",
            "confidence": "high",
            "notes": "parity audit test",
        },
        {
            "id": "stray-override",
            "screenerCompanyId": "2726",
            "companyCode": "XYZ",
            "type": "split",
            "exDate": "2024-08-01",
            "priceFactor": 1.0,
            "volumeFactor": 1.0,
            "source": "test",
            "confidence": "high",
            "notes": "not in active config",
        },
    ]
    _write_json(detail_path, detail)

    report = build_parity_report(old_dir, new_dir, overrides_file=overrides_file)
    assert report["status"] == "pass"
    overrides = report["valueDiagnostics"]["overrides"]
    assert overrides["activeOverrideIds"] == ["test-override"]
    assert overrides["appliedOverrideCount"] == 2
    assert overrides["activeOverridesNotApplied"] == []
    assert overrides["unmatchedAppliedOverrideIds"] == ["stray-override"]
    assert overrides["valid"] is False
