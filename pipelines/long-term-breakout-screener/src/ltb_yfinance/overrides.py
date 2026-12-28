"""Corporate-action/demerger override loader, validator, and daily applier."""

from __future__ import annotations

import copy
import json
import math
import os
import tempfile
from dataclasses import dataclass
from datetime import date
from pathlib import Path
from typing import Any, Iterable, Sequence

from .models import DailyBar

SCHEMA_VERSION = 1
CONFIDENCE_VALUES = frozenset({"low", "medium", "high"})

_ALLOWED_TOP_FIELDS = frozenset({"schemaVersion", "overrides"})
_ALLOWED_OVERRIDE_FIELDS = frozenset(
    {
        "id",
        "screenerCompanyId",
        "companyCode",
        "type",
        "exDate",
        "priceFactor",
        "volumeFactor",
        "source",
        "confidence",
        "notes",
    }
)


class OverrideValidationError(ValueError):
    def __init__(self, errors: str | Sequence[str]):
        if isinstance(errors, str):
            self.errors = [errors]
        else:
            self.errors = list(errors)
        super().__init__("; ".join(self.errors))


def _reject_duplicate_keys(pairs: list[tuple[str, Any]]) -> dict[str, Any]:
    result: dict[str, Any] = {}
    for key, value in pairs:
        if key in result:
            raise OverrideValidationError(f"duplicate JSON key {key!r}")
        result[key] = value
    return result


def _nonblank(value: Any) -> bool:
    return isinstance(value, str) and bool(value.strip())


def _number(value: Any) -> bool:
    return isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(float(value))


@dataclass(frozen=True)
class CorporateActionOverride:
    screener_company_id: str
    company_code: str
    type: str
    ex_date: date
    price_factor: float
    volume_factor: float
    source: str
    confidence: str
    notes: str
    override_id: str

    def to_audit_dict(self) -> dict[str, Any]:
        return {
            "id": self.override_id,
            "screenerCompanyId": self.screener_company_id,
            "companyCode": self.company_code,
            "type": self.type,
            "exDate": self.ex_date.isoformat(),
            "priceFactor": self.price_factor,
            "volumeFactor": self.volume_factor,
            "source": self.source,
            "confidence": self.confidence,
            "notes": self.notes,
        }


@dataclass(frozen=True)
class OverrideSet:
    overrides: tuple[CorporateActionOverride, ...]

    def for_company(self, screener_company_id: str, company_code: str | None = None) -> list[CorporateActionOverride]:
        matches = [item for item in self.overrides if item.screener_company_id == screener_company_id]
        if company_code is not None:
            matches = [item for item in matches if item.company_code == company_code]
        return sorted(matches, key=lambda item: (item.ex_date, item.override_id))

    def to_dict(self) -> dict[str, Any]:
        return {
            "schemaVersion": SCHEMA_VERSION,
            "overrides": [item.to_audit_dict() for item in self.overrides],
        }


EMPTY_OVERRIDES = OverrideSet(())


def validate_overrides_data(data: Any) -> None:
    if not isinstance(data, dict):
        raise OverrideValidationError("overrides root must be a JSON object")
    errors: list[str] = []
    unknown_top = set(data) - _ALLOWED_TOP_FIELDS
    if unknown_top:
        errors.append(f"unknown top-level fields: {sorted(unknown_top)}")
    schema_version = data.get("schemaVersion")
    if not isinstance(schema_version, int) or isinstance(schema_version, bool) or schema_version != SCHEMA_VERSION:
        errors.append(f"schemaVersion must be {SCHEMA_VERSION}")
    overrides = data.get("overrides")
    if not isinstance(overrides, list):
        errors.append("overrides must be an array")
        overrides = []

    seen_keys: set[tuple[str, str, str]] = set()
    seen_ids: set[str] = set()
    for index, entry in enumerate(overrides):
        ctx = f"overrides[{index}]"
        if not isinstance(entry, dict):
            errors.append(f"{ctx} must be an object")
            continue
        unknown = set(entry) - _ALLOWED_OVERRIDE_FIELDS
        if unknown:
            errors.append(f"{ctx} has unknown fields: {sorted(unknown)}")
        for field in ("screenerCompanyId", "companyCode", "type", "source", "confidence"):
            if not _nonblank(entry.get(field)):
                errors.append(f"{ctx}.{field} must be a non-blank string")
        if "notes" in entry and not isinstance(entry.get("notes"), str):
            errors.append(f"{ctx}.notes must be a string")
        ex_date = entry.get("exDate")
        parsed_date: date | None = None
        if not isinstance(ex_date, str):
            errors.append(f"{ctx}.exDate must be a YYYY-MM-DD date string")
        else:
            try:
                parsed_date = date.fromisoformat(ex_date)
            except ValueError:
                errors.append(f"{ctx}.exDate is not a valid YYYY-MM-DD date")
        if not _number(entry.get("priceFactor")) or float(entry["priceFactor"]) <= 0:
            errors.append(f"{ctx}.priceFactor must be a positive finite number")
        if "volumeFactor" in entry and (not _number(entry.get("volumeFactor")) or float(entry["volumeFactor"]) <= 0):
            errors.append(f"{ctx}.volumeFactor must be a positive finite number when provided")
        confidence = entry.get("confidence")
        if isinstance(confidence, str) and confidence.strip() and confidence not in CONFIDENCE_VALUES:
            errors.append(f"{ctx}.confidence must be one of {sorted(CONFIDENCE_VALUES)}")
        if "id" in entry and not _nonblank(entry.get("id")):
            errors.append(f"{ctx}.id must be a non-blank string when provided")

        if _nonblank(entry.get("screenerCompanyId")) and _nonblank(entry.get("companyCode")) and _nonblank(entry.get("type")) and parsed_date is not None:
            key = (entry["screenerCompanyId"].strip(), entry["type"].strip(), parsed_date.isoformat())
            if key in seen_keys:
                errors.append(f"{ctx} duplicates override key {key}")
            seen_keys.add(key)
            override_id = entry.get("id") if _nonblank(entry.get("id")) else f"{key[0]}:{key[1]}:{key[2]}"
            if override_id in seen_ids:
                errors.append(f"{ctx}.id duplicates override id {override_id!r}")
            seen_ids.add(override_id)

    if errors:
        raise OverrideValidationError(errors)


def parse_overrides_data(data: Any) -> OverrideSet:
    validate_overrides_data(data)
    parsed: list[CorporateActionOverride] = []
    for entry in data["overrides"]:
        parsed_date = date.fromisoformat(entry["exDate"])
        override_id = entry.get("id") or f"{entry['screenerCompanyId']}:{entry['type']}:{entry['exDate']}"
        parsed.append(
            CorporateActionOverride(
                screener_company_id=entry["screenerCompanyId"].strip(),
                company_code=entry["companyCode"].strip(),
                type=entry["type"].strip(),
                ex_date=parsed_date,
                price_factor=float(entry["priceFactor"]),
                volume_factor=float(entry.get("volumeFactor", 1.0)),
                source=entry["source"].strip(),
                confidence=entry["confidence"].strip(),
                notes=entry.get("notes", ""),
                override_id=override_id,
            )
        )
    return OverrideSet(tuple(parsed))


def load_overrides(path: str | Path) -> OverrideSet:
    source = Path(path)
    try:
        with source.open("r", encoding="utf-8") as handle:
            data = json.load(handle, object_pairs_hook=_reject_duplicate_keys)
    except json.JSONDecodeError as exc:
        raise OverrideValidationError(f"invalid JSON: {exc}") from exc
    return parse_overrides_data(data)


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


def apply_overrides_to_daily_bars(
    bars: Iterable[DailyBar],
    overrides: OverrideSet | Sequence[CorporateActionOverride],
    *,
    screener_company_id: str,
    company_code: str | None = None,
) -> tuple[list[DailyBar], tuple[dict[str, Any], ...]]:
    """Apply price/volume factors to daily bars strictly before each ex-date.

    Multiple applicable overrides compound on the affected bars. Returned audit
    entries record each override, its factor values, affected bar count, and
    first/last affected dates.
    """
    if isinstance(overrides, OverrideSet):
        applicable = overrides.for_company(screener_company_id, company_code)
    else:
        applicable = sorted(
            [
                item
                for item in overrides
                if item.screener_company_id == screener_company_id
                and (company_code is None or item.company_code == company_code)
            ],
            key=lambda item: (item.ex_date, item.override_id),
        )

    normalized_bars = list(bars)
    if not applicable:
        return normalized_bars, ()

    audit: list[dict[str, Any]] = []
    for item in applicable:
        affected_indices = [idx for idx, bar in enumerate(normalized_bars) if bar.date < item.ex_date]
        if affected_indices:
            for idx in affected_indices:
                bar = normalized_bars[idx]
                normalized_bars[idx] = DailyBar(
                    date=bar.date,
                    open=bar.open * item.price_factor,
                    high=bar.high * item.price_factor,
                    low=bar.low * item.price_factor,
                    close=bar.close * item.price_factor,
                    volume=bar.volume * item.volume_factor,
                    adj_close=bar.adj_close,
                    stock_splits=bar.stock_splits,
                    dividends=bar.dividends,
                )
        audit_entry = item.to_audit_dict()
        audit_entry["affectedBars"] = len(affected_indices)
        if affected_indices:
            audit_entry["firstAffectedDate"] = normalized_bars[affected_indices[0]].date.isoformat()
            audit_entry["lastAffectedDate"] = normalized_bars[affected_indices[-1]].date.isoformat()
        else:
            audit_entry["firstAffectedDate"] = None
            audit_entry["lastAffectedDate"] = None
        audit.append(audit_entry)

    return normalized_bars, tuple(audit)
