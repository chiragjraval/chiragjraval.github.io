"""Static Screener company ID -> yfinance symbol mapping foundation.

Phase 1 scope:
- schema validation for ``config/yfinance-symbol-map.json``
- NSE/BSE candidate selection (longer usable history first)
- stock mapping status transitions and failure metadata
- retry-failed selection
- mapping failure-rate summary and unresolved report
"""

from __future__ import annotations

import copy
import json
import math
import os
import re
import tempfile
from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from datetime import date, datetime, timezone
from pathlib import Path
from typing import Any

SCHEMA_VERSION = 1
STOCK_STATUSES = frozenset({"candidate", "verified", "unresolved", "data_issue"})
INDEX_STATUSES = STOCK_STATUSES
RUN_STATUSES = frozenset({"ok", "failed", "not_run"})
EXCHANGES = ("NSE", "BSE")
FAILED_MAPPING_STATUSES = frozenset({"unresolved", "data_issue"})
ERROR_KINDS = frozenset(
    {"not_found", "too_short", "stale", "invalid_data", "transient", "rate_limited"}
)
DEFAULT_MIN_BARS = 2

_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")

_STOCK_ALLOWED_FIELDS = frozenset(
    {
        "companyCode",
        "companyName",
        "yfinanceSymbols",
        "selectedSymbol",
        "selectedExchange",
        "candidateHistory",
        "status",
        "lastRunStatus",
        "lastCheckedAt",
        "lastSuccessAt",
        "lastError",
        "failureCount",
        "notes",
    }
)
_HISTORY_ALLOWED_FIELDS = frozenset({"start", "end", "bars", "error", "qualityWarnings"})
_INDEX_ALLOWED_FIELDS = frozenset(
    {
        "name",
        "screenerCompanyId",
        "source",
        "yfinanceSymbol",
        "status",
        "lastRunStatus",
        "lastCheckedAt",
        "lastSuccessAt",
        "lastError",
        "failureCount",
        "notes",
    }
)


class MappingValidationError(ValueError):
    """Raised when the mapping file is malformed or violates schema invariants."""

    def __init__(self, errors: str | Sequence[str]):
        if isinstance(errors, str):
            self.errors = [errors]
        else:
            self.errors = list(errors)
        super().__init__("; ".join(self.errors))


def _is_nonblank_str(value: Any) -> bool:
    return isinstance(value, str) and bool(value.strip())


def _is_nonnegative_int(value: Any) -> bool:
    return isinstance(value, int) and not isinstance(value, bool) and value >= 0


def _is_valid_symbol(value: Any) -> bool:
    return (
        isinstance(value, str)
        and bool(value)
        and value == value.strip()
        and not any(ch.isspace() for ch in value)
    )


def _parse_date(value: str) -> date:
    return date.fromisoformat(value)


def _validate_date(value: Any, ctx: str, errors: list[str]) -> date | None:
    if not isinstance(value, str) or not _DATE_RE.match(value):
        errors.append(f"{ctx} must be a YYYY-MM-DD date string")
        return None
    try:
        return _parse_date(value)
    except ValueError:
        errors.append(f"{ctx} is not a valid calendar date")
        return None


def _validate_timestamp(value: Any, ctx: str, errors: list[str]) -> None:
    if value is None:
        return
    if not isinstance(value, str) or not value.strip():
        errors.append(f"{ctx} must be an ISO-8601 datetime string with timezone or null")
        return
    try:
        parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        errors.append(f"{ctx} is not a valid ISO-8601 datetime")
        return
    if parsed.tzinfo is None:
        errors.append(f"{ctx} must include a timezone offset")


def _validate_common_run_fields(entry: dict[str, Any], ctx: str, errors: list[str]) -> None:
    if "lastCheckedAt" in entry:
        _validate_timestamp(entry["lastCheckedAt"], f"{ctx}.lastCheckedAt", errors)
    if "lastSuccessAt" in entry:
        _validate_timestamp(entry["lastSuccessAt"], f"{ctx}.lastSuccessAt", errors)
    if "lastError" in entry and entry["lastError"] is not None and not isinstance(entry["lastError"], str):
        errors.append(f"{ctx}.lastError must be a string or null")
    if "failureCount" in entry and not _is_nonnegative_int(entry["failureCount"]):
        errors.append(f"{ctx}.failureCount must be a non-negative integer")
    if "notes" in entry and entry["notes"] is not None and not isinstance(entry["notes"], str):
        errors.append(f"{ctx}.notes must be a string or null")


def _validate_stock_entry(
    company_id: str,
    entry: Any,
    errors: list[str],
    seen_symbols: dict[str, str],
) -> None:
    ctx = f"stocks[{company_id!r}]"
    if not _is_nonblank_str(company_id):
        errors.append("stock mapping keys must be non-blank Screener company IDs")
    if not isinstance(entry, dict):
        errors.append(f"{ctx} must be an object")
        return

    unknown = set(entry) - _STOCK_ALLOWED_FIELDS
    if unknown:
        errors.append(f"{ctx} has unknown fields: {sorted(unknown)}")

    if "companyCode" not in entry:
        errors.append(f"{ctx}.companyCode is required")
    elif not _is_nonblank_str(entry["companyCode"]):
        errors.append(f"{ctx}.companyCode must be a non-blank string")

    if "companyName" in entry and not _is_nonblank_str(entry["companyName"]):
        errors.append(f"{ctx}.companyName must be a non-blank string")

    symbols: dict[str, str] = {}
    raw_symbols = entry.get("yfinanceSymbols")
    if not isinstance(raw_symbols, dict) or not raw_symbols:
        errors.append(f"{ctx}.yfinanceSymbols must be a non-empty object")
    else:
        for exchange, symbol in raw_symbols.items():
            if exchange not in EXCHANGES:
                errors.append(f"{ctx}.yfinanceSymbols has unsupported exchange {exchange!r}")
                continue
            if not _is_valid_symbol(symbol):
                errors.append(f"{ctx}.yfinanceSymbols[{exchange!r}] must be a valid symbol string")
                continue
            symbols[exchange] = symbol
            owner = seen_symbols.get(symbol)
            if owner is not None:
                errors.append(f"{ctx}.yfinanceSymbols[{exchange!r}] duplicates symbol {symbol!r} already used by {owner}")
            else:
                seen_symbols[symbol] = f"stock {company_id} ({exchange})"

    selected_symbol = entry.get("selectedSymbol")
    selected_exchange = entry.get("selectedExchange")
    if selected_symbol is not None and not _is_valid_symbol(selected_symbol):
        errors.append(f"{ctx}.selectedSymbol must be a valid symbol string or null")
    if selected_exchange is not None and selected_exchange not in EXCHANGES:
        errors.append(f"{ctx}.selectedExchange must be NSE, BSE, or null")
    if (selected_symbol is None) != (selected_exchange is None):
        errors.append(f"{ctx}.selectedSymbol and selectedExchange must both be set or both be null")
    elif selected_symbol is not None and selected_exchange is not None:
        expected = raw_symbols.get(selected_exchange) if isinstance(raw_symbols, dict) else None
        if expected != selected_symbol:
            errors.append(f"{ctx}.selectedSymbol must match yfinanceSymbols[{selected_exchange!r}]")

    histories = entry.get("candidateHistory", {})
    if histories is not None and not isinstance(histories, dict):
        errors.append(f"{ctx}.candidateHistory must be an object")
    elif isinstance(histories, dict):
        for exchange, hist in histories.items():
            hctx = f"{ctx}.candidateHistory[{exchange!r}]"
            if exchange not in EXCHANGES:
                errors.append(f"{hctx} has unsupported exchange {exchange!r}")
                continue
            if symbols and exchange not in symbols:
                errors.append(f"{hctx} references an exchange not present in yfinanceSymbols")
            if not isinstance(hist, dict):
                errors.append(f"{hctx} must be an object")
                continue
            unknown_hist = set(hist) - _HISTORY_ALLOWED_FIELDS
            if unknown_hist:
                errors.append(f"{hctx} has unknown fields: {sorted(unknown_hist)}")
            bars = hist.get("bars")
            if not _is_nonnegative_int(bars):
                errors.append(f"{hctx}.bars must be a non-negative integer")
                bars = None
            start_date: date | None = None
            end_date: date | None = None
            if "start" in hist and hist["start"] is not None:
                start_date = _validate_date(hist["start"], f"{hctx}.start", errors)
            if "end" in hist and hist["end"] is not None:
                end_date = _validate_date(hist["end"], f"{hctx}.end", errors)
            if bars is not None and bars > 0 and hist.get("start") is None:
                errors.append(f"{hctx}.start is required when bars > 0")
            if start_date is not None and end_date is not None and start_date > end_date:
                errors.append(f"{hctx}.start must not be after end")
            if "error" in hist and hist["error"] is not None and not isinstance(hist["error"], str):
                errors.append(f"{hctx}.error must be a string or null")
            quality_warnings = hist.get("qualityWarnings", [])
            if not isinstance(quality_warnings, list) or any(
                not isinstance(item, str) or not item.strip() for item in quality_warnings
            ):
                errors.append(f"{hctx}.qualityWarnings must be an array of non-empty strings")

    status = entry.get("status")
    if status not in STOCK_STATUSES:
        errors.append(f"{ctx}.status must be one of {sorted(STOCK_STATUSES)}")
    last_run = entry.get("lastRunStatus")
    if last_run not in RUN_STATUSES:
        errors.append(f"{ctx}.lastRunStatus must be one of {sorted(RUN_STATUSES)}")

    if status == "verified" and selected_symbol is None:
        errors.append(f"{ctx} has status 'verified' but no selectedSymbol/selectedExchange")
    if status in FAILED_MAPPING_STATUSES and selected_symbol is not None:
        errors.append(f"{ctx} has failed status {status!r} but still has selectedSymbol/selectedExchange")

    _validate_common_run_fields(entry, ctx, errors)

    if last_run == "ok":
        if entry.get("lastSuccessAt") is None:
            errors.append(f"{ctx}.lastSuccessAt is required when lastRunStatus is 'ok'")
        if entry.get("lastError") is not None:
            errors.append(f"{ctx}.lastError must be null when lastRunStatus is 'ok'")
    elif last_run == "failed":
        if not _is_nonblank_str(entry.get("lastError")):
            errors.append(f"{ctx}.lastError must be non-blank when lastRunStatus is 'failed'")
        if entry.get("lastCheckedAt") is None:
            errors.append(f"{ctx}.lastCheckedAt is required when lastRunStatus is 'failed'")


def _validate_index_entry(
    index_id: str,
    entry: Any,
    errors: list[str],
    seen_symbols: dict[str, str],
) -> None:
    ctx = f"indices[{index_id!r}]"
    if not _is_nonblank_str(index_id):
        errors.append("index mapping keys must be non-blank index IDs")
    if not isinstance(entry, dict):
        errors.append(f"{ctx} must be an object")
        return

    unknown = set(entry) - _INDEX_ALLOWED_FIELDS
    if unknown:
        errors.append(f"{ctx} has unknown fields: {sorted(unknown)}")

    for field in ("name", "screenerCompanyId"):
        if field in entry and not _is_nonblank_str(entry[field]):
            errors.append(f"{ctx}.{field} must be a non-blank string")
    if "source" in entry and entry["source"] not in {"screener", "yfinance"}:
        errors.append(f"{ctx}.source must be 'screener' or 'yfinance'")
    if "yfinanceSymbol" not in entry:
        errors.append(f"{ctx}.yfinanceSymbol is required (may be null)")
    symbol = entry.get("yfinanceSymbol")
    if symbol is not None:
        if not _is_valid_symbol(symbol):
            errors.append(f"{ctx}.yfinanceSymbol must be a valid symbol string or null")
        else:
            owner = seen_symbols.get(symbol)
            if owner is not None:
                errors.append(f"{ctx}.yfinanceSymbol duplicates symbol {symbol!r} already used by {owner}")
            else:
                seen_symbols[symbol] = f"index {index_id}"

    status = entry.get("status")
    if status not in INDEX_STATUSES:
        errors.append(f"{ctx}.status must be one of {sorted(INDEX_STATUSES)}")
    if "lastRunStatus" in entry and entry["lastRunStatus"] not in RUN_STATUSES:
        errors.append(f"{ctx}.lastRunStatus must be one of {sorted(RUN_STATUSES)}")
    if status == "verified" and symbol is None:
        errors.append(f"{ctx} has status 'verified' but yfinanceSymbol is null")

    _validate_common_run_fields(entry, ctx, errors)

    last_run = entry.get("lastRunStatus")
    if last_run == "ok":
        if entry.get("lastSuccessAt") is None:
            errors.append(f"{ctx}.lastSuccessAt is required when lastRunStatus is 'ok'")
        if entry.get("lastError") is not None:
            errors.append(f"{ctx}.lastError must be null when lastRunStatus is 'ok'")
    elif last_run == "failed":
        if not _is_nonblank_str(entry.get("lastError")):
            errors.append(f"{ctx}.lastError must be non-blank when lastRunStatus is 'failed'")
        if entry.get("lastCheckedAt") is None:
            errors.append(f"{ctx}.lastCheckedAt is required when lastRunStatus is 'failed'")


def validate_mapping_data(data: Any) -> None:
    """Validate mapping data and raise ``MappingValidationError`` with all issues."""
    if not isinstance(data, dict):
        raise MappingValidationError("mapping root must be a JSON object")

    errors: list[str] = []
    top_allowed = {"schemaVersion", "stocks", "indices"}
    unknown_top = set(data) - top_allowed
    if unknown_top:
        errors.append(f"unknown top-level fields: {sorted(unknown_top)}")
    schema_version = data.get("schemaVersion")
    if not isinstance(schema_version, int) or isinstance(schema_version, bool) or schema_version != SCHEMA_VERSION:
        errors.append(f"schemaVersion must be {SCHEMA_VERSION}")

    stocks = data.get("stocks")
    indices = data.get("indices")
    if not isinstance(stocks, dict):
        errors.append("stocks must be an object")
    if not isinstance(indices, dict):
        errors.append("indices must be an object")

    seen_symbols: dict[str, str] = {}
    if isinstance(stocks, dict):
        for company_id, entry in stocks.items():
            _validate_stock_entry(company_id, entry, errors, seen_symbols)
    if isinstance(indices, dict):
        for index_id, entry in indices.items():
            _validate_index_entry(index_id, entry, errors, seen_symbols)

    if errors:
        raise MappingValidationError(errors)


def _reject_duplicate_json_keys(pairs: list[tuple[str, Any]]) -> dict[str, Any]:
    result: dict[str, Any] = {}
    for key, value in pairs:
        if key in result:
            raise MappingValidationError(f"duplicate JSON key {key!r}")
        result[key] = value
    return result


def _write_json_atomic(path: str | Path, payload: Any) -> None:
    target = Path(path)
    target.parent.mkdir(parents=True, exist_ok=True)
    text = json.dumps(payload, indent=2, ensure_ascii=False) + "\n"
    fd, temp_name = tempfile.mkstemp(prefix=f".{target.name}.", suffix=".tmp", dir=str(target.parent))
    try:
        with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as handle:
            handle.write(text)
        os.replace(temp_name, target)
    except Exception:
        try:
            os.unlink(temp_name)
        except OSError:
            pass
        raise


class MappingStore:
    """Mutable mapping document with validation and atomic persistence."""

    def __init__(self, data: dict[str, Any]):
        self.data = data

    @classmethod
    def from_dict(cls, data: Any) -> MappingStore:
        validate_mapping_data(data)
        return cls(copy.deepcopy(data))

    @property
    def schema_version(self) -> int:
        return self.data["schemaVersion"]

    @property
    def stocks(self) -> dict[str, dict[str, Any]]:
        return self.data["stocks"]

    @property
    def indices(self) -> dict[str, dict[str, Any]]:
        return self.data["indices"]

    def validate(self) -> None:
        validate_mapping_data(self.data)

    def to_dict(self) -> dict[str, Any]:
        return copy.deepcopy(self.data)

    def save(self, path: str | Path) -> None:
        self.validate()
        _write_json_atomic(path, self.data)


def load_mapping(path: str | Path) -> MappingStore:
    """Load, parse (rejecting duplicate JSON keys), and validate a mapping file."""
    source = Path(path)
    try:
        with source.open("r", encoding="utf-8") as handle:
            data = json.load(handle, object_pairs_hook=_reject_duplicate_json_keys)
    except json.JSONDecodeError as exc:
        raise MappingValidationError(f"invalid JSON: {exc}") from exc
    return MappingStore.from_dict(data)


@dataclass(frozen=True)
class CandidateResult:
    """One exchange candidate's fetched history summary or failure."""

    exchange: str
    bars: int = 0
    start: date | None = None
    end: date | None = None
    error: str | None = None
    error_kind: str | None = None
    data_quality_warnings: tuple[str, ...] = ()
    split_events: tuple[tuple[date, float], ...] = ()

    def __post_init__(self) -> None:
        if self.exchange not in EXCHANGES:
            raise ValueError(f"unsupported exchange {self.exchange!r}")
        if not _is_nonnegative_int(self.bars):
            raise ValueError("bars must be a non-negative integer")
        for name, value in (("start", self.start), ("end", self.end)):
            if value is not None and not isinstance(value, date):
                raise ValueError(f"{name} must be a date or None")
        if self.start is not None and self.end is not None and self.start > self.end:
            raise ValueError("start must not be after end")
        if self.error is not None and not isinstance(self.error, str):
            raise ValueError("error must be a string or None")
        if self.error_kind is not None and self.error_kind not in ERROR_KINDS:
            raise ValueError(f"error_kind must be one of {sorted(ERROR_KINDS)} or None")
        if not isinstance(self.data_quality_warnings, tuple) or any(
            not isinstance(item, str) or not item.strip()
            for item in self.data_quality_warnings
        ):
            raise ValueError("data_quality_warnings must be a tuple of non-empty strings")
        if not isinstance(self.split_events, tuple):
            raise ValueError("split_events must be a tuple")
        for event_date, ratio in self.split_events:
            if not isinstance(event_date, date) or isinstance(ratio, bool) or not isinstance(ratio, (int, float)):
                raise ValueError("split events must contain a date and numeric ratio")
            if not math.isfinite(float(ratio)) or float(ratio) <= 0 or float(ratio) == 1:
                raise ValueError("split event ratios must be positive and not equal to one")

    @property
    def has_error(self) -> bool:
        return bool(self.error and self.error.strip())

    def usable(self, min_bars: int = DEFAULT_MIN_BARS) -> bool:
        if self.error_kind in {"too_short", "stale"}:
            return self.bars > 0 and self.start is not None
        return (
            self.error_kind is None
            and not self.has_error
            and self.bars >= min_bars
            and self.start is not None
        )


@dataclass(frozen=True)
class CandidateSelection:
    exchange: str
    symbol: str
    bars: int
    start: date
    end: date | None


@dataclass(frozen=True)
class StockUpdateOutcome:
    company_id: str
    outcome: str
    selected: CandidateSelection | None = None


@dataclass(frozen=True)
class RetryTarget:
    kind: str
    id: str
    entry: dict[str, Any]


def _candidate_usable(candidate: CandidateResult, min_bars: int) -> bool:
    return candidate.usable(min_bars)


def select_candidate(
    symbols: Mapping[str, str],
    candidates: Sequence[CandidateResult],
    *,
    min_bars: int = DEFAULT_MIN_BARS,
) -> CandidateSelection | None:
    """Choose the longer-history candidate using the documented tie-break rules.

    Order: earliest valid start date, then most valid bars, then most recent end
    date, then prefer NSE, then lexicographic symbol order.
    """
    if not isinstance(symbols, Mapping) or not symbols:
        raise ValueError("symbols must be a non-empty mapping")
    if not _is_nonnegative_int(min_bars) or min_bars < 1:
        raise ValueError("min_bars must be a positive integer")

    usable: list[CandidateResult] = []
    seen_exchanges: set[str] = set()
    for candidate in candidates:
        if not isinstance(candidate, CandidateResult):
            raise TypeError("candidates must contain CandidateResult instances")
        if candidate.exchange not in symbols:
            raise ValueError(f"candidate exchange {candidate.exchange!r} is not configured in symbols")
        if candidate.exchange in seen_exchanges:
            raise ValueError(f"duplicate candidate result for exchange {candidate.exchange!r}")
        seen_exchanges.add(candidate.exchange)
        if _candidate_usable(candidate, min_bars):
            usable.append(candidate)

    if not usable:
        return None

    def sort_key(candidate: CandidateResult) -> tuple[date, int, int, int, str]:
        assert candidate.start is not None
        end_ordinal = candidate.end.toordinal() if candidate.end is not None else 0
        exchange_rank = 0 if candidate.exchange == "NSE" else 1
        return (
            candidate.start,
            -candidate.bars,
            -end_ordinal,
            exchange_rank,
            symbols[candidate.exchange],
        )

    best = min(usable, key=sort_key)
    assert best.start is not None
    return CandidateSelection(
        exchange=best.exchange,
        symbol=symbols[best.exchange],
        bars=best.bars,
        start=best.start,
        end=best.end,
    )


def _coerce_candidates(
    candidates: Sequence[CandidateResult] | Mapping[str, CandidateResult],
) -> list[CandidateResult]:
    if isinstance(candidates, Mapping):
        result: list[CandidateResult] = []
        for exchange, candidate in candidates.items():
            if not isinstance(candidate, CandidateResult):
                raise TypeError("candidate mapping values must be CandidateResult instances")
            if candidate.exchange != exchange:
                raise ValueError(f"candidate key {exchange!r} does not match candidate.exchange {candidate.exchange!r}")
            result.append(candidate)
        return result
    result = list(candidates)
    for candidate in result:
        if not isinstance(candidate, CandidateResult):
            raise TypeError("candidates must contain CandidateResult instances")
    return result


def _now_iso(checked_at: datetime | None) -> str:
    moment = checked_at if checked_at is not None else datetime.now(timezone.utc)
    if not isinstance(moment, datetime):
        raise TypeError("checked_at must be a timezone-aware datetime or None")
    if moment.tzinfo is None:
        raise ValueError("checked_at must be timezone-aware")
    return moment.isoformat()


def _candidate_error_text(candidate: CandidateResult, min_bars: int) -> str | None:
    if candidate.has_error:
        return candidate.error
    if candidate.error_kind == "transient":
        return "transient error"
    if candidate.error_kind == "rate_limited":
        return "Yahoo rate limit"
    if candidate.error_kind == "too_short" or (candidate.bars > 0 and candidate.bars < min_bars):
        return f"insufficient history ({candidate.bars} bars; minimum {min_bars})"
    if candidate.error_kind == "stale":
        return "stale history"
    if candidate.error_kind == "invalid_data":
        return "invalid daily data"
    if candidate.error_kind == "not_found":
        return "symbol/history not found"
    if candidate.bars == 0:
        return "no daily history"
    if candidate.start is None:
        return "history missing start date"
    return None


def _history_summary(candidate: CandidateResult, min_bars: int) -> dict[str, Any]:
    summary: dict[str, Any] = {
        "start": candidate.start.isoformat() if candidate.start is not None else None,
        "end": candidate.end.isoformat() if candidate.end is not None else None,
        "bars": candidate.bars,
    }
    error_text = _candidate_error_text(candidate, min_bars)
    if error_text is not None:
        summary["error"] = error_text
    if candidate.data_quality_warnings:
        summary["qualityWarnings"] = list(candidate.data_quality_warnings)
    return summary


def _format_failure_errors(candidates: Sequence[CandidateResult], min_bars: int) -> str:
    parts: list[str] = []
    for candidate in candidates:
        text = _candidate_error_text(candidate, min_bars) or "no usable history"
        if candidate.error_kind in {"transient", "rate_limited"} and not text.lower().startswith("transient"):
            text = f"transient: {text}"
        parts.append(f"{candidate.exchange}: {text}")
    return "; ".join(parts)


def _is_data_issue(candidate: CandidateResult, min_bars: int) -> bool:
    return candidate.error_kind in {"too_short", "stale", "invalid_data"} or (
        candidate.bars > 0 and not _candidate_usable(candidate, min_bars)
    )


def apply_stock_fetch_result(
    store: MappingStore,
    company_id: str,
    candidates: Sequence[CandidateResult] | Mapping[str, CandidateResult],
    *,
    checked_at: datetime | None = None,
    min_bars: int = DEFAULT_MIN_BARS,
) -> StockUpdateOutcome:
    """Apply NSE/BSE fetch results to one stock mapping entry and save state in memory."""
    if company_id not in store.stocks:
        raise KeyError(f"unknown stock mapping entry {company_id!r}")
    if not _is_nonnegative_int(min_bars) or min_bars < 1:
        raise ValueError("min_bars must be a positive integer")

    entry = store.stocks[company_id]
    symbols: dict[str, str] = entry["yfinanceSymbols"]
    candidate_list = _coerce_candidates(candidates)
    candidate_exchanges = [candidate.exchange for candidate in candidate_list]
    if len(candidate_exchanges) != len(set(candidate_exchanges)):
        raise ValueError("duplicate candidate exchange")
    unknown_exchanges = set(candidate_exchanges) - set(symbols)
    if unknown_exchanges:
        raise ValueError(f"candidates include unconfigured exchanges: {sorted(unknown_exchanges)}")
    missing_exchanges = set(symbols) - set(candidate_exchanges)
    if missing_exchanges:
        raise ValueError(f"candidates missing configured exchanges: {sorted(missing_exchanges)}")

    timestamp = _now_iso(checked_at)
    selection = select_candidate(symbols, candidate_list, min_bars=min_bars)

    if selection is not None:
        history: dict[str, Any] = {}
        for exchange in EXCHANGES:
            matching = [candidate for candidate in candidate_list if candidate.exchange == exchange]
            if matching:
                history[exchange] = _history_summary(matching[0], min_bars)
        entry["candidateHistory"] = history
        entry["selectedSymbol"] = selection.symbol
        entry["selectedExchange"] = selection.exchange
        entry["status"] = "verified"
        entry["lastRunStatus"] = "ok"
        entry["lastCheckedAt"] = timestamp
        entry["lastSuccessAt"] = timestamp
        entry["lastError"] = None
        entry["failureCount"] = 0
        store.validate()
        return StockUpdateOutcome(company_id=company_id, outcome="selected", selected=selection)

    has_transient = any(
        candidate.error_kind in {"transient", "rate_limited"}
        for candidate in candidate_list
    )
    error_text = _format_failure_errors(candidate_list, min_bars)
    entry["lastRunStatus"] = "failed"
    entry["lastCheckedAt"] = timestamp
    entry["failureCount"] = int(entry.get("failureCount", 0)) + 1

    if has_transient:
        # Keep confirmed status/selection/history intact; retry before declaring the mapping bad.
        entry["lastError"] = f"transient: {error_text}"
        store.validate()
        return StockUpdateOutcome(company_id=company_id, outcome="transient_failure", selected=None)

    status = "data_issue" if any(_is_data_issue(candidate, min_bars) for candidate in candidate_list) else "unresolved"
    history = {}
    for exchange in EXCHANGES:
        matching = [candidate for candidate in candidate_list if candidate.exchange == exchange]
        if matching:
            history[exchange] = _history_summary(matching[0], min_bars)
    entry["candidateHistory"] = history
    entry["selectedSymbol"] = None
    entry["selectedExchange"] = None
    entry["status"] = status
    entry["lastError"] = error_text
    store.validate()
    return StockUpdateOutcome(company_id=company_id, outcome=status, selected=None)


def _is_retryable(entry: Mapping[str, Any]) -> bool:
    return entry.get("lastRunStatus") == "failed" or entry.get("status") in FAILED_MAPPING_STATUSES


def select_retry_targets(store: MappingStore, *, include_indices: bool = False) -> list[RetryTarget]:
    """Select failed/unresolved entries for ``--retry-failed`` processing."""
    targets: list[RetryTarget] = []
    for company_id in sorted(store.stocks):
        entry = store.stocks[company_id]
        if _is_retryable(entry):
            targets.append(RetryTarget(kind="stock", id=company_id, entry=copy.deepcopy(entry)))
    if include_indices:
        for index_id in sorted(store.indices):
            entry = store.indices[index_id]
            if _is_retryable(entry):
                targets.append(RetryTarget(kind="index", id=index_id, entry=copy.deepcopy(entry)))
    return targets


def summarize_mapping(store: MappingStore, *, include_indices: bool = False) -> dict[str, Any]:
    """Return the summary.json ``dataQuality.mapping`` contract shape."""
    entries: list[dict[str, Any]] = list(store.stocks.values())
    if include_indices:
        entries.extend(store.indices.values())
    total = len(entries)
    verified = sum(1 for entry in entries if entry.get("status") == "verified")
    failed = sum(1 for entry in entries if entry.get("status") in FAILED_MAPPING_STATUSES)
    retryable = len(select_retry_targets(store, include_indices=include_indices))
    return {
        "total": total,
        "verified": verified,
        "failed": failed,
        "failureRate": round(failed / total, 6) if total else 0.0,
        "lastRetryableCount": retryable,
    }


def _report_entry(target: RetryTarget) -> dict[str, Any]:
    entry = target.entry
    return {
        "kind": target.kind,
        "id": target.id,
        "companyCode": entry.get("companyCode"),
        "companyName": entry.get("companyName"),
        "name": entry.get("name"),
        "screenerCompanyId": entry.get("screenerCompanyId"),
        "yfinanceSymbols": entry.get("yfinanceSymbols"),
        "yfinanceSymbol": entry.get("yfinanceSymbol"),
        "status": entry.get("status"),
        "lastRunStatus": entry.get("lastRunStatus"),
        "lastCheckedAt": entry.get("lastCheckedAt"),
        "lastSuccessAt": entry.get("lastSuccessAt"),
        "lastError": entry.get("lastError"),
        "failureCount": entry.get("failureCount", 0),
        "notes": entry.get("notes"),
        "retryable": True,
    }


def build_unresolved_report(
    store: MappingStore,
    *,
    include_indices: bool = False,
    generated_at: datetime | None = None,
) -> dict[str, Any]:
    """Build a diagnostic report of retryable/unresolved mapping entries."""
    targets = select_retry_targets(store, include_indices=include_indices)
    return {
        "schemaVersion": SCHEMA_VERSION,
        "generatedAt": _now_iso(generated_at),
        "scope": "stocks+indices" if include_indices else "stocks",
        "summary": summarize_mapping(store, include_indices=include_indices),
        "entries": [_report_entry(target) for target in targets],
    }


def write_unresolved_report(
    store: MappingStore,
    path: str | Path,
    *,
    include_indices: bool = False,
    generated_at: datetime | None = None,
) -> dict[str, Any]:
    """Build and atomically write the unresolved/retryable mapping report."""
    report = build_unresolved_report(store, include_indices=include_indices, generated_at=generated_at)
    _write_json_atomic(path, report)
    return report
