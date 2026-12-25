from __future__ import annotations

import copy
import json
from pathlib import Path

from ltb_yfinance.ci import (
    build_mapping_diff_report,
    build_validation_report,
    mapping_status_diff_violations,
    run_test_mode_smoke,
    write_mapping_report,
)
from ltb_yfinance.config import DEFAULT_FIXTURE_MAPPING_FILE


def _fixture_mapping() -> dict:
    return json.loads(DEFAULT_FIXTURE_MAPPING_FILE.read_text(encoding="utf-8"))


def test_mapping_status_diff_allows_pipeline_metadata_and_deterministic_new_candidate() -> None:
    before = _fixture_mapping()
    after = copy.deepcopy(before)
    after["stocks"]["2726"].update(
        {
            "status": "verified",
            "lastRunStatus": "ok",
            "selectedSymbol": "XYZ.NS",
            "selectedExchange": "NSE",
            "lastCheckedAt": "2026-12-18T16:00:00+00:00",
            "lastSuccessAt": "2026-12-18T16:00:00+00:00",
            "lastError": None,
            "failureCount": 0,
            "candidateHistory": {
                "NSE": {"start": "2024-01-01", "end": "2026-12-11", "bars": 140},
            },
        }
    )
    after["stocks"]["999"] = {
        "companyCode": "NEWCO",
        "companyName": "New Co",
        "yfinanceSymbols": {"NSE": "NEWCO.NS", "BSE": "NEWCO.BO"},
        "status": "candidate",
        "lastRunStatus": "not_run",
        "lastError": None,
        "failureCount": 0,
    }
    assert mapping_status_diff_violations(before, after) == []


def test_mapping_status_diff_rejects_symbol_identity_removal_and_non_deterministic_additions() -> None:
    before = _fixture_mapping()

    changed_symbols = copy.deepcopy(before)
    changed_symbols["stocks"]["2726"]["yfinanceSymbols"]["NSE"] = "GUESS.NS"
    violations = mapping_status_diff_violations(before, changed_symbols)
    assert any("yfinanceSymbols changed" in item for item in violations)

    changed_identity = copy.deepcopy(before)
    changed_identity["stocks"]["2726"]["companyName"] = "Renamed Ltd"
    changed_identity["stocks"]["2726"]["notes"] = "auto note"
    violations = mapping_status_diff_violations(before, changed_identity)
    assert any("companyName changed" in item for item in violations)
    assert any("notes changed" in item for item in violations)

    removed = copy.deepcopy(before)
    del removed["stocks"]["100"]
    assert any("was removed" in item for item in mapping_status_diff_violations(before, removed))

    guessed_addition = copy.deepcopy(before)
    guessed_addition["stocks"]["999"] = {
        "companyCode": "NEWCO",
        "companyName": "New Co",
        "yfinanceSymbols": {"NSE": "OTHER.NS", "BSE": "OTHER.BO"},
        "status": "candidate",
        "lastRunStatus": "not_run",
        "lastError": None,
        "failureCount": 0,
    }
    assert any(
        "non-deterministic candidate symbols" in item
        for item in mapping_status_diff_violations(before, guessed_addition)
    )

    changed_indices = copy.deepcopy(before)
    changed_indices["indices"]["nifty-50"] = {
        "name": "NIFTY 50",
        "screenerCompanyId": "1272615",
        "source": "screener",
        "yfinanceSymbol": "^NSEI",
        "status": "verified",
        "lastRunStatus": "ok",
        "lastCheckedAt": "2026-12-18T16:00:00+00:00",
        "lastSuccessAt": "2026-12-18T16:00:00+00:00",
        "lastError": None,
        "failureCount": 0,
        "notes": "test",
    }
    assert any(
        "indices mapping changed" in item
        for item in mapping_status_diff_violations(before, changed_indices)
    )


def test_mapping_diff_report_and_validation_report(tmp_path: Path) -> None:
    before_path = tmp_path / "before.json"
    after_path = tmp_path / "after.json"
    before_path.write_text(json.dumps(_fixture_mapping(), indent=2) + "\n", encoding="utf-8")
    after = _fixture_mapping()
    after["stocks"]["2726"]["lastCheckedAt"] = "2026-12-18T16:00:00+00:00"
    after_path.write_text(json.dumps(after, indent=2) + "\n", encoding="utf-8")

    report = build_mapping_diff_report(before_path, after_path)
    assert report["changed"] is True
    assert report["valid"] is True
    assert report["violations"] == []

    smoke = run_test_mode_smoke(work_dir=tmp_path / "work", artifact_dir=tmp_path / "artifact")
    assert smoke["status"] == "ok"
    assert smoke["initialFailureRate"] == 0.5
    assert smoke["finalFailureRate"] == 0.0
    assert smoke["retryUpdatedStockIds"] == ["100"]

    artifact = tmp_path / "artifact"
    assert (artifact / "data/long-term-breakout-screener/yfinance/test/summary.json").is_file()
    assert (artifact / "data/long-term-breakout-screener/yfinance/test/breakouts.json").is_file()
    assert (artifact / "data/long-term-breakout-screener/yfinance/test/details/stocks/100.json").is_file()
    assert (artifact / "data/long-term-breakout-screener/yfinance/test/daily/stocks/100.json").is_file()
    assert (
        artifact
        / "mapping/pipelines/long-term-breakout-screener-yfinance/tests/fixtures/pipeline/yfinance-symbol-map.json"
    ).is_file()
    assert (artifact / "reports/unresolved-mapping-initial.json").is_file()
    assert (artifact / "reports/unresolved-mapping-final.json").is_file()
    assert (artifact / "reports/mapping-diff-report.json").is_file()
    validation_report = json.loads(
        (artifact / "reports/validation-report.json").read_text(encoding="utf-8")
    )
    assert validation_report["asOfWeek"] == "2026-12-11"
    assert validation_report["totalStocks"] == 2
    assert validation_report["totalIndices"] == 4
    assert validation_report["stockDailyCount"] == 2
    assert validation_report["mapping"]["failureRate"] == 0.0
    assert validation_report["appliedOverrides"] == []

    final_mapping_report = json.loads(
        (artifact / "reports/unresolved-mapping-final.json").read_text(encoding="utf-8")
    )
    assert final_mapping_report["entries"] == []

    direct_report = build_validation_report(
        artifact / "data/long-term-breakout-screener/yfinance/test",
        mapping_path=artifact
        / "mapping/pipelines/long-term-breakout-screener-yfinance/tests/fixtures/pipeline/yfinance-symbol-map.json",
    )
    assert direct_report["mappingFileSummary"]["failed"] == 0

    mapping_report_path = tmp_path / "mapping-report.json"
    written = write_mapping_report(
        artifact
        / "mapping/pipelines/long-term-breakout-screener-yfinance/tests/fixtures/pipeline/yfinance-symbol-map.json",
        mapping_report_path,
    )
    assert written["entries"] == []
    assert mapping_report_path.is_file()
