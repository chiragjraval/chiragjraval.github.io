from __future__ import annotations

import copy
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

from ltb_yfinance.mapping import (
    CandidateResult,
    MappingStore,
    apply_stock_fetch_result,
    build_unresolved_report,
    select_retry_targets,
    summarize_mapping,
    write_unresolved_report,
)

IST = timezone(timedelta(hours=5, minutes=30))
CHECKED_AT = datetime(2026, 12, 25, 12, 30, tzinfo=IST)


def _candidate_histories(store: MappingStore, company_id: str) -> dict[str, dict]:
    return copy.deepcopy(store.stocks[company_id]["candidateHistory"])


def test_seeded_summary_and_retry_selection(store: MappingStore) -> None:
    assert summarize_mapping(store) == {
        "total": 3,
        "verified": 3,
        "failed": 0,
        "failureRate": 0.0,
        "lastRetryableCount": 0,
    }
    assert select_retry_targets(store) == []

    summary_with_indices = summarize_mapping(store, include_indices=True)
    assert summary_with_indices == {
        "total": 25,
        "verified": 16,
        "failed": 9,
        "failureRate": 0.36,
        "lastRetryableCount": 9,
    }
    index_targets = select_retry_targets(store, include_indices=True)
    assert len(index_targets) == 9
    assert all(target.kind == "index" for target in index_targets)
    assert {target.id for target in index_targets} == {
        "nifty-private-bank",
        "nifty-financial-services-25-50",
        "nifty-healthcare",
        "nifty-consumer-durables",
        "nifty-chemicals",
        "nifty-cement",
        "nifty-oil-and-gas",
        "nifty-media",
        "nifty-reits-and-realty",
    }


def test_success_transition_from_candidate_updates_selection_and_history(store: MappingStore) -> None:
    candidate = copy.deepcopy(store.stocks["2726"])
    candidate.update(
        {
            "companyCode": "NEWCO",
            "companyName": "New Co Ltd",
            "yfinanceSymbols": {"NSE": "NEWCO.NS", "BSE": "NEWCO.BO"},
            "selectedSymbol": None,
            "selectedExchange": None,
            "candidateHistory": {},
            "status": "candidate",
            "lastRunStatus": "not_run",
            "lastCheckedAt": None,
            "lastSuccessAt": None,
            "lastError": None,
            "failureCount": 0,
        }
    )
    store.stocks["999999"] = candidate
    store.validate()

    outcome = apply_stock_fetch_result(
        store,
        "999999",
        {
            "NSE": CandidateResult("NSE", bars=1200, start=date(2020, 1, 1), end=date(2026, 12, 23)),
            "BSE": CandidateResult("BSE", bars=300, start=date(2024, 1, 1), end=date(2026, 12, 23)),
        },
        checked_at=CHECKED_AT,
    )

    assert outcome.outcome == "selected"
    assert outcome.selected is not None
    assert outcome.selected.exchange == "NSE"
    assert outcome.selected.symbol == "NEWCO.NS"
    entry = store.stocks["999999"]
    assert entry["selectedSymbol"] == "NEWCO.NS"
    assert entry["selectedExchange"] == "NSE"
    assert entry["status"] == "verified"
    assert entry["lastRunStatus"] == "ok"
    assert entry["lastCheckedAt"] == "2026-12-25T12:30:00+05:30"
    assert entry["lastSuccessAt"] == "2026-12-25T12:30:00+05:30"
    assert entry["lastError"] is None
    assert entry["failureCount"] == 0
    assert entry["candidateHistory"] == {
        "NSE": {"start": "2020-01-01", "end": "2026-12-23", "bars": 1200},
        "BSE": {"start": "2024-01-01", "end": "2026-12-23", "bars": 300},
    }
    store.validate()


def test_deterministic_not_found_failure_marks_unresolved(store: MappingStore) -> None:
    original_last_success = store.stocks["2726"]["lastSuccessAt"]

    outcome = apply_stock_fetch_result(
        store,
        "2726",
        {
            "NSE": CandidateResult("NSE", bars=0, error="symbol not found", error_kind="not_found"),
            "BSE": CandidateResult("BSE", bars=0, error="symbol not found", error_kind="not_found"),
        },
        checked_at=CHECKED_AT,
    )

    assert outcome.outcome == "unresolved"
    assert outcome.selected is None
    entry = store.stocks["2726"]
    assert entry["status"] == "unresolved"
    assert entry["lastRunStatus"] == "failed"
    assert entry["selectedSymbol"] is None
    assert entry["selectedExchange"] is None
    assert entry["lastCheckedAt"] == "2026-12-25T12:30:00+05:30"
    assert entry["lastSuccessAt"] == original_last_success
    assert "NSE: symbol not found" in entry["lastError"]
    assert "BSE: symbol not found" in entry["lastError"]
    assert entry["failureCount"] == 1
    assert entry["candidateHistory"]["NSE"]["bars"] == 0
    assert entry["candidateHistory"]["NSE"]["error"] == "symbol not found"
    store.validate()

    assert [target.id for target in select_retry_targets(store)] == ["2726"]


def test_too_short_history_remains_selectable_and_verified(store: MappingStore) -> None:
    outcome = apply_stock_fetch_result(
        store,
        "1274695",
        {
            "NSE": CandidateResult("NSE", bars=1, start=date(2026, 12, 24), error_kind="too_short"),
            "BSE": CandidateResult("BSE", bars=0, error="no bars", error_kind="not_found"),
        },
        checked_at=CHECKED_AT,
    )

    assert outcome.outcome == "selected"
    entry = store.stocks["1274695"]
    assert entry["status"] == "verified"
    assert entry["lastRunStatus"] == "ok"
    assert entry["selectedSymbol"] == entry["yfinanceSymbols"]["NSE"]
    assert entry["candidateHistory"]["NSE"]["error"] == "insufficient history (1 bars; minimum 2)"
    assert entry["lastError"] is None
    assert entry["failureCount"] == 0
    store.validate()


def test_transient_failure_preserves_confirmed_mapping_and_is_retryable(store: MappingStore) -> None:
    entry = store.stocks["2726"]
    original_history = _candidate_histories(store, "2726")
    original_last_success = entry["lastSuccessAt"]

    outcome = apply_stock_fetch_result(
        store,
        "2726",
        {
            "NSE": CandidateResult("NSE", bars=0, error="rate limited", error_kind="transient"),
            "BSE": CandidateResult("BSE", bars=0, error="timeout", error_kind="transient"),
        },
        checked_at=CHECKED_AT,
    )

    assert outcome.outcome == "transient_failure"
    assert entry["status"] == "verified"
    assert entry["selectedSymbol"] == "RELIANCE.NS"
    assert entry["selectedExchange"] == "NSE"
    assert entry["candidateHistory"] == original_history
    assert entry["lastSuccessAt"] == original_last_success
    assert entry["lastRunStatus"] == "failed"
    assert entry["lastCheckedAt"] == "2026-12-25T12:30:00+05:30"
    assert entry["lastError"].startswith("transient:")
    assert entry["failureCount"] == 1
    store.validate()

    targets = select_retry_targets(store)
    assert [(target.kind, target.id) for target in targets] == [("stock", "2726")]


def test_offline_symbol_correction_then_retry_selects_and_verifies(store: MappingStore) -> None:
    entry = store.stocks["834"]
    entry.update(
        {
            "yfinanceSymbols": {"NSE": "DISAQ.NS", "BSE": "DISAQ_BAD.BO"},
            "selectedSymbol": None,
            "selectedExchange": None,
            "candidateHistory": {},
            "status": "unresolved",
            "lastRunStatus": "failed",
            "lastCheckedAt": "2026-12-25T00:00:00+05:30",
            "lastSuccessAt": None,
            "lastError": "BSE: symbol not found",
            "failureCount": 2,
        }
    )
    store.validate()
    assert [target.id for target in select_retry_targets(store)] == ["834"]

    # Offline correction: fix the BSE symbol and leave the retry metadata unchanged.
    entry["yfinanceSymbols"]["BSE"] = "DISAQ.BO"
    store.validate()
    assert [target.id for target in select_retry_targets(store)] == ["834"]

    outcome = apply_stock_fetch_result(
        store,
        "834",
        {
            "NSE": CandidateResult("NSE", bars=170, start=date(2026, 4, 21), end=date(2026, 12, 24)),
            "BSE": CandidateResult("BSE", bars=6507, start=date(2000, 11, 3), end=date(2026, 12, 23)),
        },
        checked_at=CHECKED_AT,
    )

    assert outcome.outcome == "selected"
    assert outcome.selected is not None
    assert outcome.selected.exchange == "BSE"
    assert outcome.selected.symbol == "DISAQ.BO"
    assert entry["selectedSymbol"] == "DISAQ.BO"
    assert entry["selectedExchange"] == "BSE"
    assert entry["status"] == "verified"
    assert entry["lastRunStatus"] == "ok"
    assert entry["lastCheckedAt"] == "2026-12-25T12:30:00+05:30"
    assert entry["lastSuccessAt"] == "2026-12-25T12:30:00+05:30"
    assert entry["lastError"] is None
    assert entry["failureCount"] == 0
    store.validate()
    assert select_retry_targets(store) == []


def test_retry_selection_excludes_non_failed_candidates_and_handles_indices(store: MappingStore) -> None:
    candidate = copy.deepcopy(store.stocks["2726"])
    candidate.update(
        {
            "companyCode": "PENDING",
            "companyName": "Pending Co Ltd",
            "yfinanceSymbols": {"NSE": "PENDING.NS", "BSE": "PENDING.BO"},
            "selectedSymbol": None,
            "selectedExchange": None,
            "candidateHistory": {},
            "status": "candidate",
            "lastRunStatus": "not_run",
            "lastCheckedAt": None,
            "lastSuccessAt": None,
            "lastError": None,
            "failureCount": 0,
        }
    )
    store.stocks["900000"] = candidate

    apply_stock_fetch_result(
        store,
        "2726",
        {
            "NSE": CandidateResult("NSE", bars=0, error="timeout", error_kind="transient"),
            "BSE": CandidateResult("BSE", bars=0, error="timeout", error_kind="transient"),
        },
        checked_at=CHECKED_AT,
    )
    apply_stock_fetch_result(
        store,
        "1274695",
        {
            "NSE": CandidateResult("NSE", bars=0, error="not found", error_kind="not_found"),
            "BSE": CandidateResult("BSE", bars=0, error="not found", error_kind="not_found"),
        },
        checked_at=CHECKED_AT,
    )

    targets = select_retry_targets(store)
    assert [(target.kind, target.id) for target in targets] == [
        ("stock", "1274695"),
        ("stock", "2726"),
    ]
    assert "900000" not in {target.id for target in targets}
    assert "834" not in {target.id for target in targets}

    targets_with_indices = select_retry_targets(store, include_indices=True)
    assert [(target.kind, target.id) for target in targets_with_indices[:2]] == [
        ("stock", "1274695"),
        ("stock", "2726"),
    ]
    assert len(targets_with_indices) == 11


def test_failure_rate_summary_unresolved_report_and_writer(
    tmp_path: Path,
    store: MappingStore,
) -> None:
    apply_stock_fetch_result(
        store,
        "834",
        {
            "NSE": CandidateResult("NSE", bars=0, error="not found", error_kind="not_found"),
            "BSE": CandidateResult("BSE", bars=0, error="not found", error_kind="not_found"),
        },
        checked_at=CHECKED_AT,
    )
    apply_stock_fetch_result(
        store,
        "2726",
        {
            "NSE": CandidateResult("NSE", bars=0, error="timeout", error_kind="transient"),
            "BSE": CandidateResult("BSE", bars=0, error="timeout", error_kind="transient"),
        },
        checked_at=CHECKED_AT,
    )

    summary = summarize_mapping(store)
    assert summary == {
        "total": 3,
        "verified": 2,
        "failed": 1,
        "failureRate": 0.333333,
        "lastRetryableCount": 2,
    }

    report = build_unresolved_report(store, generated_at=CHECKED_AT)
    assert report["schemaVersion"] == 1
    assert report["generatedAt"] == "2026-12-25T12:30:00+05:30"
    assert report["scope"] == "stocks"
    assert report["summary"] == summary
    assert [entry["id"] for entry in report["entries"]] == ["2726", "834"]
    assert all(entry["kind"] == "stock" and entry["retryable"] is True for entry in report["entries"])
    unresolved = report["entries"][1]
    assert unresolved["companyCode"] == "DISAQ"
    assert unresolved["status"] == "unresolved"
    assert unresolved["lastRunStatus"] == "failed"
    assert unresolved["failureCount"] == 1

    report_path = tmp_path / "reports" / "mapping-unresolved.json"
    written = write_unresolved_report(
        store,
        report_path,
        generated_at=CHECKED_AT,
    )
    assert written == report
    assert report_path.exists()
    assert '"unresolved"' in report_path.read_text(encoding="utf-8")

    with_indices = build_unresolved_report(store, include_indices=True, generated_at=CHECKED_AT)
    assert with_indices["scope"] == "stocks+indices"
    assert with_indices["summary"] == {
        "total": 25,
        "verified": 15,
        "failed": 10,
        "failureRate": 0.4,
        "lastRetryableCount": 11,
    }
    assert len(with_indices["entries"]) == 11
