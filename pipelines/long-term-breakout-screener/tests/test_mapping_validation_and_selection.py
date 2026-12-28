from __future__ import annotations

import copy
import json
from datetime import date
from pathlib import Path

import pytest

from ltb_yfinance.mapping import (
    CandidateResult,
    MappingStore,
    MappingValidationError,
    load_mapping,
    select_candidate,
    validate_mapping_data,
)


def test_seeded_mapping_is_valid_and_has_phase_zero_samples(mapping_path: Path) -> None:
    store = load_mapping(mapping_path)

    assert store.schema_version == 1
    assert {"2726", "1274695", "834"} <= set(store.stocks)
    assert store.stocks["2726"]["selectedSymbol"] == "RELIANCE.NS"
    assert store.stocks["1274695"]["selectedSymbol"] == "360ONE.NS"
    assert store.stocks["834"]["selectedSymbol"] == "DISAQ.BO"
    assert store.stocks["834"]["selectedExchange"] == "BSE"
    assert store.stocks["834"]["companyCode"] == "DISAQ"

    assert len(store.indices) == 22
    assert store.indices["nifty-50"]["source"] == "screener"
    assert store.indices["nifty-50"]["yfinanceSymbol"] == "^NSEI"
    assert store.indices["nifty-consumer-durables"]["yfinanceSymbol"] is None
    assert store.indices["nifty-oil-and-gas"]["yfinanceSymbol"] == "NIFTY_OIL_AND_GAS.NS"


def test_missing_required_field_is_rejected(store: MappingStore) -> None:
    data = store.to_dict()
    del data["stocks"]["2726"]["companyCode"]

    with pytest.raises(MappingValidationError) as exc_info:
        validate_mapping_data(data)

    assert "companyCode" in str(exc_info.value)


def test_invalid_status_exchange_and_unknown_fields_are_rejected(store: MappingStore) -> None:
    data = store.to_dict()
    data["stocks"]["2726"]["status"] = "broken"
    data["stocks"]["2726"]["yfinanceSymbols"] = {"NSE": "RELIANCE.NS", "LSE": "RELIANCE.L"}
    data["unexpected"] = True

    with pytest.raises(MappingValidationError) as exc_info:
        validate_mapping_data(data)

    message = str(exc_info.value)
    assert "unknown top-level" in message
    assert "LSE" in message
    assert "status must be one of" in message


def test_selected_symbol_invariants_are_enforced(store: MappingStore) -> None:
    data = store.to_dict()
    entry = data["stocks"]["2726"]
    entry["selectedSymbol"] = "WRONG.NS"

    with pytest.raises(MappingValidationError, match="selectedSymbol must match"):
        validate_mapping_data(data)

    data = store.to_dict()
    entry = data["stocks"]["2726"]
    entry["selectedSymbol"] = None
    entry["selectedExchange"] = None

    with pytest.raises(MappingValidationError, match="no selectedSymbol"):
        validate_mapping_data(data)


def test_failed_status_and_run_fields_are_enforced(store: MappingStore) -> None:
    data = store.to_dict()
    entry = data["stocks"]["834"]
    entry["status"] = "unresolved"  # still has selectedSymbol/selectedExchange

    with pytest.raises(MappingValidationError, match="still has selectedSymbol"):
        validate_mapping_data(data)

    data = store.to_dict()
    entry = data["stocks"]["2726"]
    entry["lastSuccessAt"] = None

    with pytest.raises(MappingValidationError, match="lastSuccessAt is required"):
        validate_mapping_data(data)

    data = store.to_dict()
    entry = data["stocks"]["2726"]
    entry["lastError"] = "stale error"

    with pytest.raises(MappingValidationError, match="lastError must be null"):
        validate_mapping_data(data)


def test_duplicate_json_keys_are_rejected(tmp_path: Path) -> None:
    path = tmp_path / "mapping.json"
    path.write_text(
        '{"schemaVersion": 1, "stocks": {"834": {}, "834": {}}, "indices": {}}',
        encoding="utf-8",
    )

    with pytest.raises(MappingValidationError, match="duplicate JSON key '834'"):
        load_mapping(path)


def test_duplicate_symbols_within_entry_and_across_entries_are_rejected(store: MappingStore) -> None:
    data = store.to_dict()
    data["stocks"]["2726"]["yfinanceSymbols"]["BSE"] = "RELIANCE.NS"

    with pytest.raises(MappingValidationError) as exc_info:
        validate_mapping_data(data)

    assert "duplicates symbol 'RELIANCE.NS'" in str(exc_info.value)

    data = store.to_dict()
    duplicate = copy.deepcopy(data["stocks"]["2726"])
    duplicate["companyCode"] = "DUPLICATE"
    data["stocks"]["999999"] = duplicate

    with pytest.raises(MappingValidationError, match="duplicates symbol"):
        validate_mapping_data(data)


def test_candidate_history_validation(store: MappingStore) -> None:
    data = store.to_dict()
    data["stocks"]["2726"]["candidateHistory"]["NSE"]["bars"] = -1
    data["stocks"]["2726"]["candidateHistory"]["NSE"]["start"] = "2026-12-23"
    data["stocks"]["2726"]["candidateHistory"]["NSE"]["end"] = "2026-01-01"

    with pytest.raises(MappingValidationError) as exc_info:
        validate_mapping_data(data)

    message = str(exc_info.value)
    assert "non-negative integer" in message
    assert "start must not be after end" in message


def test_select_candidate_uses_documented_longer_history_order() -> None:
    symbols = {"NSE": "ABC.NS", "BSE": "ABC.BO"}

    # Earlier valid history wins, even when the other exchange has more rows.
    selected = select_candidate(
        symbols,
        [
            CandidateResult("NSE", bars=100, start=date(2000, 1, 1), end=date(2026, 1, 1)),
            CandidateResult("BSE", bars=5000, start=date(2001, 1, 1), end=date(2026, 1, 1)),
        ],
    )
    assert selected is not None
    assert selected.exchange == "NSE"
    assert selected.symbol == "ABC.NS"

    # Same start date: more valid bars wins.
    selected = select_candidate(
        symbols,
        [
            CandidateResult("NSE", bars=100, start=date(2020, 1, 1), end=date(2026, 1, 1)),
            CandidateResult("BSE", bars=101, start=date(2020, 1, 1), end=date(2026, 1, 1)),
        ],
    )
    assert selected is not None and selected.exchange == "BSE"

    # Same start and bars: more recent end date wins.
    selected = select_candidate(
        symbols,
        [
            CandidateResult("NSE", bars=100, start=date(2020, 1, 1), end=date(2026, 1, 1)),
            CandidateResult("BSE", bars=100, start=date(2020, 1, 1), end=date(2026, 2, 1)),
        ],
    )
    assert selected is not None and selected.exchange == "BSE"

    # Fully tied: prefer NSE.
    selected = select_candidate(
        symbols,
        [
            CandidateResult("BSE", bars=100, start=date(2020, 1, 1), end=date(2026, 1, 1)),
            CandidateResult("NSE", bars=100, start=date(2020, 1, 1), end=date(2026, 1, 1)),
        ],
    )
    assert selected is not None and selected.exchange == "NSE"


def test_select_candidate_rejects_unusable_candidates_and_validates_inputs() -> None:
    symbols = {"NSE": "ABC.NS", "BSE": "ABC.BO"}
    assert select_candidate(
        symbols,
        [
            CandidateResult("NSE", bars=1, start=date(2026, 12, 24)),
            CandidateResult("BSE", bars=0, error_kind="not_found"),
        ],
    ) is None

    selected = select_candidate(
        symbols,
        [
            CandidateResult("NSE", bars=1, start=date(2026, 12, 24)),
            CandidateResult("BSE", bars=0, error_kind="not_found"),
        ],
        min_bars=1,
    )
    assert selected is not None and selected.exchange == "NSE"

    partial_history = select_candidate(
        symbols,
        [
            CandidateResult(
                "NSE",
                bars=1,
                start=date(2026, 12, 24),
                error="insufficient history",
                error_kind="too_short",
            ),
            CandidateResult("BSE", bars=0, error_kind="not_found"),
        ],
    )
    assert partial_history is not None and partial_history.exchange == "NSE"

    stale_history = select_candidate(
        symbols,
        [
            CandidateResult(
                "NSE",
                bars=10,
                start=date(2024, 1, 1),
                end=date(2024, 2, 1),
                error="stale history",
                error_kind="stale",
            ),
            CandidateResult("BSE", bars=0, error_kind="not_found"),
        ],
    )
    assert stale_history is not None and stale_history.exchange == "NSE"

    with pytest.raises(ValueError, match="not configured"):
        select_candidate({"NSE": "ABC.NS"}, [CandidateResult("BSE", bars=10, start=date(2025, 1, 1))])

    with pytest.raises(ValueError, match="duplicate candidate"):
        select_candidate(
            symbols,
            [
                CandidateResult("NSE", bars=10, start=date(2025, 1, 1)),
                CandidateResult("NSE", bars=10, start=date(2025, 1, 1)),
            ],
        )

    with pytest.raises(ValueError, match="unsupported exchange"):
        CandidateResult("LSE", bars=10, start=date(2025, 1, 1))
    with pytest.raises(ValueError, match="non-negative integer"):
        CandidateResult("NSE", bars=-1)
    with pytest.raises(ValueError, match="start must not be after end"):
        CandidateResult("NSE", bars=10, start=date(2026, 1, 1), end=date(2025, 1, 1))


def test_mapping_store_round_trip_and_duplicate_key_load(tmp_path: Path, store: MappingStore) -> None:
    target = tmp_path / "round-trip.json"
    store.save(target)
    loaded = load_mapping(target)
    assert loaded.to_dict() == store.to_dict()

    loading = tmp_path / "loading.json"
    loading.write_text(
        json.dumps({"schemaVersion": 1, "stocks": {}, "indices": {}}),
        encoding="utf-8",
    )
    mapping = load_mapping(loading)
    assert isinstance(mapping, MappingStore)
    assert mapping.stocks == {}
