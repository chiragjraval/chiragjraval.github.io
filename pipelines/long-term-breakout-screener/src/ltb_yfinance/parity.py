"""Shadow/parity diagnostics comparing Java Screener and yfinance LTB datasets.

Contract parity is the gate: the new yfinance dataset must publish the same
required files/entities/columns as the Java dataset, with only the documented
additives (OHLC columns, HLC EMA/Supertrend indicator fields, daily files,
source/adjustment metadata, indicator metadata, and mapping/override/data-quality
audit metadata). Price-derived value differences are reported as diagnostics,
not as contract failures.
"""

from __future__ import annotations

import argparse
import json
import math
import re
import statistics
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Sequence

from .config import DEFAULT_OVERRIDES_FILE
from .dataset import SCHEMA_VERSION
from .mapping import build_unresolved_report, load_mapping, summarize_mapping
from .overrides import load_overrides

REPORT_SCHEMA_VERSION = 1
SUPPORTED_OLD_SCHEMA_VERSIONS = frozenset({3, SCHEMA_VERSION})
ROUNDING_TOLERANCE = 0.01

REQUIRED_SUMMARY_KEYS = (
    "schemaVersion",
    "generatedAt",
    "asOfWeek",
    "weeklyDates",
    "benchmark",
    "totalStocks",
    "totalIndices",
    "dataQuality",
    "stocks",
    "indices",
)
ALLOWED_SUMMARY_ADDITIVE = frozenset(
    {"priceSource", "indexPriceSource", "adjustmentMode", "generatedBy"}
)
REQUIRED_BENCHMARK_KEYS = ("id", "name", "screenerCompanyId")
REQUIRED_DATA_QUALITY_KEYS = ("skippedStocks", "stocksWithMissingFundamentals")
ALLOWED_DATA_QUALITY_ADDITIVE = frozenset({"mapping"})
REQUIRED_MAPPING_FIELDS = ("total", "verified", "failed", "failureRate", "lastRetryableCount")

REQUIRED_STOCK_SUMMARY_KEYS = (
    "id",
    "type",
    "screenerCompanyId",
    "companyCode",
    "companyName",
    "screenerCompanyLink",
    "detailFile",
    "marketCap",
    "peRatio",
    "latestDate",
    "latestPrice",
    "latestMomentumScore",
    "latestFundamentalsScore",
    "isLongTermBreakoutThisWeek",
    "thisWeekBreakouts",
    "longTermBreakoutCount",
    "openTradeCount",
)
ALLOWED_STOCK_SUMMARY_ADDITIVE = frozenset({"dailyFile", "dataQualityWarnings"})
REQUIRED_INDEX_SUMMARY_KEYS = (
    "id",
    "type",
    "indexId",
    "name",
    "screenerCompanyId",
    "screenerCompanyLink",
    "detailFile",
    "latestDate",
    "latestPrice",
    "latestMomentumScore",
    "isBreakoutThisWeek",
    "breakoutCount",
)
ALLOWED_INDEX_SUMMARY_ADDITIVE = frozenset()

REQUIRED_SUMMARY_BREAKOUT_KEYS = (
    "eventId",
    "peakDate",
    "peakPrice",
    "breakoutDate",
    "entryDate",
    "entryPrice",
    "weeksToBreak",
    "isLongTerm",
    "isAth",
    "status",
    "exitDate",
    "exitPrice",
    "holdWeeks",
    "returnPct",
    "momentumScore",
    "fundamentalsScore",
    "breakoutBodyPct",
    "breakoutCandleStrength",
    "breakoutVolumePct",
    "breakoutVolumeStrength",
    "followUpDate",
    "followUpType",
    "followUpBodyPct",
    "followUpCandleStrength",
    "followUpVolumePct",
    "followUpVolumeStrength",
    "followUpCase1Date",
    "followUpCase1BodyPct",
    "followUpCase1CandleStrength",
    "followUpCase1VolumePct",
    "followUpCase1VolumeStrength",
    "followUpCase2Date",
    "followUpCase2BodyPct",
    "followUpCase2CandleStrength",
    "followUpCase2VolumePct",
    "followUpCase2VolumeStrength",
)

REQUIRED_BREAKOUTS_KEYS = ("schemaVersion", "generatedAt", "asOfWeek", "breakouts")
ALLOWED_BREAKOUTS_ADDITIVE = frozenset(
    {"priceSource", "indexPriceSource", "adjustmentMode", "generatedBy"}
)
REQUIRED_FLAT_BREAKOUT_KEYS = (
    "eventId",
    "screenerCompanyId",
    "companyCode",
    "companyName",
    "marketCap",
    "peakDate",
    "peakPrice",
    "breakoutDate",
    "breakoutYear",
    "entryDate",
    "entryPrice",
    "weeksToBreak",
    "isLongTerm",
    "isAth",
    "status",
    "exitDate",
    "exitPrice",
    "holdWeeks",
    "returnPct",
    "momentumScore",
    "fundamentalsScore",
    "fundamentalsQuarter",
    "salesDurability",
    "netProfitDurability",
    "breakoutBodyPct",
    "breakoutCandleStrength",
    "breakoutVolumePct",
    "breakoutVolumeStrength",
    "followUpDate",
    "followUpType",
    "followUpBodyPct",
    "followUpCandleStrength",
    "followUpVolumePct",
    "followUpVolumeStrength",
    "followUpCase1Date",
    "followUpCase1BodyPct",
    "followUpCase1CandleStrength",
    "followUpCase1VolumePct",
    "followUpCase1VolumeStrength",
    "followUpCase2Date",
    "followUpCase2BodyPct",
    "followUpCase2CandleStrength",
    "followUpCase2VolumePct",
    "followUpCase2VolumeStrength",
)

REQUIRED_STOCK_DETAIL_KEYS = (
    "schemaVersion",
    "generatedAt",
    "entity",
    "asOfWeek",
    "weekly",
    "quarterly",
    "peaks",
    "breakouts",
)
ALLOWED_STOCK_DETAIL_ADDITIVE = frozenset(
    {
        "priceSource",
        "adjustmentMode",
        "generatedBy",
        "selectedSymbol",
        "selectedExchange",
        "appliedOverrides",
        "appliedSplitAdjustments",
        "dataQualityWarnings",
        "indicatorMetadata",
    }
)
REQUIRED_INDEX_DETAIL_KEYS = (
    "schemaVersion",
    "generatedAt",
    "entity",
    "asOfWeek",
    "weekly",
    "peaks",
    "breakouts",
)
ALLOWED_INDEX_DETAIL_ADDITIVE = frozenset({"priceSource", "generatedBy"})
REQUIRED_STOCK_ENTITY_KEYS = (
    "id",
    "type",
    "screenerCompanyId",
    "companyCode",
    "companyName",
    "screenerCompanyLink",
    "marketCap",
    "peRatio",
    "description",
)
ALLOWED_STOCK_ENTITY_ADDITIVE = frozenset({"dataQualityWarnings"})
REQUIRED_INDEX_ENTITY_KEYS = (
    "id",
    "type",
    "indexId",
    "name",
    "screenerCompanyId",
    "screenerCompanyLink",
)
ALLOWED_INDEX_ENTITY_ADDITIVE = frozenset()
REQUIRED_PEAK_KEYS = ("peakDate", "peakPrice", "status", "breakoutDate")
REQUIRED_DETAIL_BREAKOUT_KEYS = (
    "eventId",
    "peakDate",
    "peakPrice",
    "breakoutDate",
    "entryDate",
    "entryPrice",
    "weeksToBreak",
    "isLongTerm",
    "isAth",
    "status",
    "exitDate",
    "exitPrice",
    "holdWeeks",
    "returnPct",
    "momentumScore",
    "fundamentalsScore",
    "fundamentalsQuarter",
    "breakoutBodyPct",
    "breakoutCandleStrength",
    "breakoutVolumePct",
    "breakoutVolumeStrength",
    "followUpDate",
    "followUpType",
    "followUpBodyPct",
    "followUpCandleStrength",
    "followUpVolumePct",
    "followUpVolumeStrength",
    "followUpCase1Date",
    "followUpCase1BodyPct",
    "followUpCase1CandleStrength",
    "followUpCase1VolumePct",
    "followUpCase1VolumeStrength",
    "followUpCase2Date",
    "followUpCase2BodyPct",
    "followUpCase2CandleStrength",
    "followUpCase2VolumePct",
    "followUpCase2VolumeStrength",
)

REQUIRED_STOCK_WEEKLY_COLUMNS = ("date", "price", "ema50", "volume", "volumeEma50", "momentumScore")
ALLOWED_STOCK_WEEKLY_ADDITIVE = frozenset(
    {
        "open",
        "high",
        "low",
        "close",
        "ema50High",
        "ema50Low",
        "supertrend",
        "supertrendDirection",
    }
)
REQUIRED_INDEX_WEEKLY_COLUMNS = ("date", "price", "ema50", "momentumScore")
ALLOWED_INDEX_WEEKLY_ADDITIVE = frozenset()
REQUIRED_QUARTERLY_COLUMNS = (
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
)
DAILY_COLUMNS = (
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
)

# Fields that legacy Java datasets may have emitted but the current schema-v4
# public contract intentionally does not publish. They are ignored only on the
# old side; a current dataset must not add them back.
LEGACY_OLD_ONLY_FIELDS = frozenset({"cagrPct"})


def _write_json(path: str | Path, payload: Any) -> None:
    target = Path(path)
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps(payload, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def _normalize_additive_label(label: str) -> str:
    normalized = re.sub(r"details/(stocks|indices)/[^/]+\.json", r"details/\1/*.json", label)
    return re.sub(r"\[[^\]]+\]", "[*]", normalized)


def _try_load_json(path: Path, label: str, errors: list[str]) -> Any | None:
    if not path.is_file():
        errors.append(f"{label}: missing file {path}")
        return None
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        errors.append(f"{label}: could not read JSON {path}: {exc}")
        return None


def _is_number(value: Any) -> bool:
    return isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(float(value))


def _check_keys(
    label: str,
    old_obj: Any,
    new_obj: Any,
    required: Sequence[str],
    allowed_new_extra: frozenset[str],
    errors: list[str],
    observed_additive: set[str],
) -> None:
    if not isinstance(old_obj, dict) or not isinstance(new_obj, dict):
        errors.append(f"{label}: expected JSON objects on both sides")
        return
    required_set = set(required)
    for key in required:
        if key not in old_obj:
            errors.append(f"{label}: old dataset missing required field '{key}'")
        if key not in new_obj:
            errors.append(f"{label}: new dataset missing required field '{key}'")
    old_keys = set(old_obj)
    new_keys = set(new_obj)
    for key in sorted(old_keys - new_keys):
        if key in LEGACY_OLD_ONLY_FIELDS:
            continue
        errors.append(f"{label}: field '{key}' present in old dataset but missing in new dataset")
    for key in sorted(new_keys - old_keys):
        if key in allowed_new_extra:
            observed_additive.add(f"{label}.{key}")
            continue
        errors.append(f"{label}: unexpected new-only field '{key}'")
    for key in sorted(new_keys & old_keys):
        if key not in required_set and key not in LEGACY_OLD_ONLY_FIELDS:
            # Fields outside the canonical contract are unexpected unless they
            # are explicitly allowed additives on the new side.
            if key in allowed_new_extra:
                observed_additive.add(f"{label}.{key}")
            else:
                errors.append(f"{label}: unexpected field '{key}'")


def _check_required_only(
    label: str,
    obj: Any,
    required: Sequence[str],
    allowed_extra: frozenset[str],
    errors: list[str],
    observed_additive: set[str],
) -> None:
    if not isinstance(obj, dict):
        errors.append(f"{label}: expected JSON object")
        return
    keys = set(obj)
    for key in required:
        if key not in keys:
            errors.append(f"{label}: missing required field '{key}'")
    for key in sorted(keys - set(required)):
        if key in LEGACY_OLD_ONLY_FIELDS:
            continue
        if key in allowed_extra:
            observed_additive.add(f"{label}.{key}")
        else:
            errors.append(f"{label}: unexpected field '{key}'")


def _check_numeric_summary(label: str, old: Any, new: Any, errors: list[str]) -> None:
    if not isinstance(old, dict) or not isinstance(new, dict):
        return
    for key in sorted(set(old) & set(new)):
        if _is_number(old[key]) and not _is_number(new[key]):
            errors.append(f"{label}.{key}: expected a finite number in new dataset")


def _check_ordered_rows(
    label: str,
    old_rows: Any,
    new_rows: Any,
    old_columns: Sequence[str],
    new_columns: Sequence[str],
    errors: list[str],
) -> None:
    if not isinstance(old_rows, list) or not isinstance(new_rows, list):
        errors.append(f"{label}: rows must be arrays on both sides")
        return
    if old_rows and len(old_rows[0]) != len(old_columns):
        errors.append(f"{label}: old rows do not match old columns")
    if new_rows and len(new_rows[0]) != len(new_columns):
        errors.append(f"{label}: new rows do not match new columns")
    # Row counts and latest dates are value/universe diagnostics: yfinance and
    # Screener can have different history depths or latest completed sessions.
    # Contract parity only requires structurally valid, date-ascending rows.
    old_index = {column: old_columns.index(column) for column in old_columns if column in old_columns}
    new_index = {column: new_columns.index(column) for column in new_columns if column in new_columns}
    if "date" in old_index and "date" in new_index:
        old_dates = [row[old_index["date"]] for row in old_rows if isinstance(row, list)]
        new_dates = [row[new_index["date"]] for row in new_rows if isinstance(row, list)]
        if old_dates != sorted(old_dates):
            errors.append(f"{label}: old rows are not ascending by date")
        if new_dates != sorted(new_dates):
            errors.append(f"{label}: new rows are not ascending by date")


def _check_weekly_table(
    label: str,
    old_weekly: Any,
    new_weekly: Any,
    required_columns: Sequence[str],
    allowed_new_columns: frozenset[str],
    errors: list[str],
    observed_additive: set[str],
) -> None:
    if not isinstance(old_weekly, dict) or not isinstance(new_weekly, dict):
        errors.append(f"{label}: weekly must be an object on both sides")
        return
    old_columns = old_weekly.get("columns")
    new_columns = new_weekly.get("columns")
    if not isinstance(old_columns, list) or not isinstance(new_columns, list):
        errors.append(f"{label}: weekly.columns must be arrays on both sides")
        return
    for column in required_columns:
        if column not in old_columns:
            errors.append(f"{label}: old weekly columns missing '{column}'")
        if column not in new_columns:
            errors.append(f"{label}: new weekly columns missing '{column}'")
    for column in new_columns:
        if column in old_columns:
            continue
        if column in allowed_new_columns:
            observed_additive.add(f"{label}.weekly.column.{column}")
        else:
            errors.append(f"{label}: unexpected new weekly column '{column}'")
    for column in old_columns:
        if column not in new_columns and column not in LEGACY_OLD_ONLY_FIELDS:
            errors.append(f"{label}: old weekly column '{column}' missing in new dataset")
    _check_ordered_rows(
        f"{label}.weekly",
        old_weekly.get("rows"),
        new_weekly.get("rows"),
        old_columns,
        new_columns,
        errors,
    )


def _check_quarterly_table(
    label: str,
    old_quarterly: Any,
    new_quarterly: Any,
    errors: list[str],
) -> None:
    if not isinstance(old_quarterly, dict) or not isinstance(new_quarterly, dict):
        errors.append(f"{label}: quarterly must be an object on both sides")
        return
    old_columns = old_quarterly.get("columns")
    new_columns = new_quarterly.get("columns")
    if not isinstance(old_columns, list) or not isinstance(new_columns, list):
        errors.append(f"{label}: quarterly.columns must be arrays on both sides")
        return
    if tuple(old_columns) != REQUIRED_QUARTERLY_COLUMNS:
        errors.append(f"{label}: old quarterly columns do not match contract")
    if tuple(new_columns) != REQUIRED_QUARTERLY_COLUMNS:
        errors.append(f"{label}: new quarterly columns do not match contract")
    if old_columns != new_columns:
        errors.append(f"{label}: quarterly columns differ")
    _check_ordered_rows(
        f"{label}.quarterly",
        old_quarterly.get("rows"),
        new_quarterly.get("rows"),
        old_columns,
        new_columns,
        errors,
    )


def _check_common_lists(
    label: str,
    old_items: Any,
    new_items: Any,
    required_keys: Sequence[str],
    allowed_new_extra: frozenset[str],
    errors: list[str],
    observed_additive: set[str],
) -> None:
    if not isinstance(old_items, list) or not isinstance(new_items, list):
        errors.append(f"{label}: expected arrays on both sides")
        return
    for index, item in enumerate(old_items):
        _check_required_only(f"{label}[{index}]", item, required_keys, frozenset(), errors, observed_additive)
    for index, item in enumerate(new_items):
        _check_required_only(
            f"{label}[{index}]",
            item,
            required_keys,
            allowed_new_extra,
            errors,
            observed_additive,
        )


def _compare_stock_detail(
    company_id: str,
    old_detail: Any,
    new_detail: Any,
    errors: list[str],
    observed_additive: set[str],
) -> None:
    label = f"details/stocks/{company_id}.json"
    if not isinstance(old_detail, dict) or not isinstance(new_detail, dict):
        errors.append(f"{label}: detail documents must be objects")
        return
    _check_keys(
        label,
        old_detail,
        new_detail,
        REQUIRED_STOCK_DETAIL_KEYS,
        ALLOWED_STOCK_DETAIL_ADDITIVE,
        errors,
        observed_additive,
    )
    _check_keys(
        f"{label}.entity",
        old_detail.get("entity"),
        new_detail.get("entity"),
        REQUIRED_STOCK_ENTITY_KEYS,
        ALLOWED_STOCK_ENTITY_ADDITIVE,
        errors,
        observed_additive,
    )
    _check_weekly_table(
        label,
        old_detail.get("weekly"),
        new_detail.get("weekly"),
        REQUIRED_STOCK_WEEKLY_COLUMNS,
        ALLOWED_STOCK_WEEKLY_ADDITIVE,
        errors,
        observed_additive,
    )
    _check_quarterly_table(label, old_detail.get("quarterly"), new_detail.get("quarterly"), errors)
    _check_common_lists(
        f"{label}.peaks",
        old_detail.get("peaks"),
        new_detail.get("peaks"),
        REQUIRED_PEAK_KEYS,
        frozenset(),
        errors,
        observed_additive,
    )
    _check_common_lists(
        f"{label}.breakouts",
        old_detail.get("breakouts"),
        new_detail.get("breakouts"),
        REQUIRED_DETAIL_BREAKOUT_KEYS,
        frozenset(),
        errors,
        observed_additive,
    )
    if new_detail.get("appliedOverrides") is not None and not isinstance(
        new_detail.get("appliedOverrides"), list
    ):
        errors.append(f"{label}.appliedOverrides: must be an array when present")
    if new_detail.get("appliedSplitAdjustments") is not None and not isinstance(
        new_detail.get("appliedSplitAdjustments"), list
    ):
        errors.append(f"{label}.appliedSplitAdjustments: must be an array when present")


def _compare_index_detail(
    index_id: str,
    old_detail: Any,
    new_detail: Any,
    errors: list[str],
    observed_additive: set[str],
) -> None:
    label = f"details/indices/{index_id}.json"
    if not isinstance(old_detail, dict) or not isinstance(new_detail, dict):
        errors.append(f"{label}: detail documents must be objects")
        return
    _check_keys(
        label,
        old_detail,
        new_detail,
        REQUIRED_INDEX_DETAIL_KEYS,
        ALLOWED_INDEX_DETAIL_ADDITIVE,
        errors,
        observed_additive,
    )
    _check_keys(
        f"{label}.entity",
        old_detail.get("entity"),
        new_detail.get("entity"),
        REQUIRED_INDEX_ENTITY_KEYS,
        ALLOWED_INDEX_ENTITY_ADDITIVE,
        errors,
        observed_additive,
    )
    _check_weekly_table(
        label,
        old_detail.get("weekly"),
        new_detail.get("weekly"),
        REQUIRED_INDEX_WEEKLY_COLUMNS,
        ALLOWED_INDEX_WEEKLY_ADDITIVE,
        errors,
        observed_additive,
    )
    _check_common_lists(
        f"{label}.peaks",
        old_detail.get("peaks"),
        new_detail.get("peaks"),
        REQUIRED_PEAK_KEYS,
        frozenset(),
        errors,
        observed_additive,
    )
    _check_common_lists(
        f"{label}.breakouts",
        old_detail.get("breakouts"),
        new_detail.get("breakouts"),
        REQUIRED_DETAIL_BREAKOUT_KEYS,
        frozenset(),
        errors,
        observed_additive,
    )


def _check_daily_document(
    company_id: str,
    detail: Any,
    errors: list[str],
) -> None:
    label = f"daily/stocks/{company_id}.json"
    if not isinstance(detail, dict):
        errors.append(f"{label}: daily document must be an object")
        return
    for key in (
        "schemaVersion",
        "generatedAt",
        "entity",
        "asOfWeek",
        "daily",
        "appliedOverrides",
        "appliedSplitAdjustments",
        "indicatorMetadata",
    ):
        if key not in detail:
            errors.append(f"{label}: missing required field '{key}'")
    if "indicatorMetadata" in detail and not isinstance(detail.get("indicatorMetadata"), dict):
        errors.append(f"{label}: indicatorMetadata must be an object")
    daily = detail.get("daily")
    if not isinstance(daily, dict):
        errors.append(f"{label}: daily must be an object")
        return
    if daily.get("columns") != list(DAILY_COLUMNS):
        errors.append(f"{label}: daily columns do not match OHLCV contract")
    rows = daily.get("rows")
    if not isinstance(rows, list):
        errors.append(f"{label}: daily.rows must be an array")
    else:
        for row_index, row in enumerate(rows):
            if not isinstance(row, list) or len(row) != len(DAILY_COLUMNS):
                errors.append(f"{label}: daily row {row_index} does not match columns")
                break
    if not isinstance(detail.get("appliedOverrides"), list):
        errors.append(f"{label}: appliedOverrides must be an array")
    if "appliedSplitAdjustments" in detail and not isinstance(detail.get("appliedSplitAdjustments"), list):
        errors.append(f"{label}: appliedSplitAdjustments must be an array")


def _summarize_numbers(values: Sequence[float]) -> dict[str, Any]:
    if not values:
        return {"count": 0, "meanAbs": 0.0, "medianAbs": 0.0, "maxAbs": 0.0}
    absolute = [abs(float(value)) for value in values]
    return {
        "count": len(absolute),
        "meanAbs": round(statistics.fmean(absolute), 6),
        "medianAbs": round(statistics.median(absolute), 6),
        "maxAbs": round(max(absolute), 6),
    }


def _summarize_percent_differences(values: Sequence[float]) -> dict[str, Any]:
    if not values:
        return {"count": 0, "meanAbsPct": 0.0, "medianAbsPct": 0.0, "maxAbsPct": 0.0}
    absolute = [abs(float(value)) for value in values]
    return {
        "count": len(absolute),
        "meanAbsPct": round(statistics.fmean(absolute), 6),
        "medianAbsPct": round(statistics.median(absolute), 6),
        "maxAbsPct": round(max(absolute), 6),
    }


def _pct_diff(old_value: Any, new_value: Any) -> float | None:
    if not _is_number(old_value) or not _is_number(new_value):
        return 0.0 if old_value == new_value else None
    old_float = float(old_value)
    new_float = float(new_value)
    if old_float == 0:
        return 0.0 if new_float == 0 else None
    return abs(new_float - old_float) / abs(old_float) * 100.0


def _weekly_price_differences(
    old_detail: Any,
    new_detail: Any,
) -> tuple[int, list[float], list[float]]:
    if not isinstance(old_detail, dict) or not isinstance(new_detail, dict):
        return 0, [], []
    old_weekly = old_detail.get("weekly")
    new_weekly = new_detail.get("weekly")
    if not isinstance(old_weekly, dict) or not isinstance(new_weekly, dict):
        return 0, [], []
    old_columns = old_weekly.get("columns")
    new_columns = new_weekly.get("columns")
    if not isinstance(old_columns, list) or not isinstance(new_columns, list):
        return 0, [], []
    if "date" not in old_columns or "price" not in old_columns:
        return 0, [], []
    if "date" not in new_columns or "price" not in new_columns:
        return 0, [], []
    old_date_idx = old_columns.index("date")
    old_price_idx = old_columns.index("price")
    new_date_idx = new_columns.index("date")
    new_price_idx = new_columns.index("price")
    old_rows = old_weekly.get("rows")
    new_rows = new_weekly.get("rows")
    if not isinstance(old_rows, list) or not isinstance(new_rows, list):
        return 0, [], []
    old_map = {
        row[old_date_idx]: row[old_price_idx]
        for row in old_rows
        if isinstance(row, list) and len(row) > max(old_date_idx, old_price_idx)
    }
    new_map = {
        row[new_date_idx]: row[new_price_idx]
        for row in new_rows
        if isinstance(row, list) and len(row) > max(new_date_idx, new_price_idx)
    }
    count = 0
    pct_diffs: list[float] = []
    abs_diffs: list[float] = []
    for date_value in sorted(set(old_map) & set(new_map)):
        old_price = old_map[date_value]
        new_price = new_map[date_value]
        if not _is_number(old_price) or not _is_number(new_price):
            continue
        count += 1
        abs_diff = abs(float(new_price) - float(old_price))
        abs_diffs.append(abs_diff)
        pct = _pct_diff(old_price, new_price)
        if pct is not None:
            pct_diffs.append(pct)
    return count, pct_diffs, abs_diffs


def _quarterly_differences(
    old_detail: Any,
    new_detail: Any,
) -> tuple[int, list[float], list[str]]:
    if not isinstance(old_detail, dict) or not isinstance(new_detail, dict):
        return 0, [], []
    old_quarterly = old_detail.get("quarterly")
    new_quarterly = new_detail.get("quarterly")
    if not isinstance(old_quarterly, dict) or not isinstance(new_quarterly, dict):
        return 0, [], []
    old_columns = old_quarterly.get("columns")
    new_columns = new_quarterly.get("columns")
    old_rows = old_quarterly.get("rows")
    new_rows = new_quarterly.get("rows")
    if not all(isinstance(value, list) for value in (old_columns, new_columns, old_rows, new_rows)):
        return 0, [], []
    old_map = {row[0]: row for row in old_rows if isinstance(row, list) and row}
    new_map = {row[0]: row for row in new_rows if isinstance(row, list) and row}
    compared = 0
    abs_diffs: list[float] = []
    significant_fields: list[str] = []
    for date_value in sorted(set(old_map) & set(new_map)):
        old_row = old_map[date_value]
        new_row = new_map[date_value]
        for column in old_columns:
            if column not in new_columns or column not in old_columns:
                continue
            old_index = old_columns.index(column)
            new_index = new_columns.index(column)
            if old_index >= len(old_row) or new_index >= len(new_row):
                continue
            old_value = old_row[old_index]
            new_value = new_row[new_index]
            compared += 1
            if _is_number(old_value) and _is_number(new_value):
                diff = abs(float(new_value) - float(old_value))
                abs_diffs.append(diff)
                if diff > ROUNDING_TOLERANCE:
                    significant_fields.append(f"{date_value}.{column}")
            elif old_value != new_value:
                significant_fields.append(f"{date_value}.{column}")
    return compared, abs_diffs, significant_fields


def _collect_applied_overrides(stock_details: dict[str, Any]) -> list[dict[str, Any]]:
    applied: list[dict[str, Any]] = []
    seen: set[tuple[str, str, str]] = set()
    for company_id in sorted(stock_details):
        detail = stock_details[company_id]
        if not isinstance(detail, dict):
            continue
        for item in detail.get("appliedOverrides", []) or []:
            if not isinstance(item, dict):
                continue
            key = (
                str(item.get("screenerCompanyId", company_id)),
                str(item.get("id", "")),
                str(item.get("exDate", "")),
            )
            if key in seen:
                continue
            seen.add(key)
            applied.append({"screenerCompanyId": company_id, **item})
    return applied


def build_parity_report(
    old_dir: str | Path,
    new_dir: str | Path,
    *,
    mapping_file: str | Path | None = None,
    overrides_file: str | Path | None = None,
) -> dict[str, Any]:
    old_root = Path(old_dir)
    new_root = Path(new_dir)
    errors: list[str] = []
    observed_additive: set[str] = set()

    old_summary = _try_load_json(old_root / "summary.json", "old summary.json", errors)
    new_summary = _try_load_json(new_root / "summary.json", "new summary.json", errors)
    old_breakouts = _try_load_json(old_root / "breakouts.json", "old breakouts.json", errors)
    new_breakouts = _try_load_json(new_root / "breakouts.json", "new breakouts.json", errors)

    # --- Contract parity -------------------------------------------------
    if isinstance(old_summary, dict) and isinstance(new_summary, dict):
        _check_keys(
            "summary.json",
            old_summary,
            new_summary,
            REQUIRED_SUMMARY_KEYS,
            ALLOWED_SUMMARY_ADDITIVE,
            errors,
            observed_additive,
        )
        old_version = old_summary.get("schemaVersion")
        new_version = new_summary.get("schemaVersion")
        if new_version != SCHEMA_VERSION:
            errors.append(
                f"summary.json: new schemaVersion must be {SCHEMA_VERSION} (got {new_version})"
            )
        if old_version not in SUPPORTED_OLD_SCHEMA_VERSIONS:
            errors.append(f"summary.json: unsupported old schemaVersion {old_version}")
        _check_keys(
            "summary.json.benchmark",
            old_summary.get("benchmark"),
            new_summary.get("benchmark"),
            REQUIRED_BENCHMARK_KEYS,
            frozenset(),
            errors,
            observed_additive,
        )
        _check_keys(
            "summary.json.dataQuality",
            old_summary.get("dataQuality"),
            new_summary.get("dataQuality"),
            REQUIRED_DATA_QUALITY_KEYS,
            ALLOWED_DATA_QUALITY_ADDITIVE,
            errors,
            observed_additive,
        )
        new_mapping = (new_summary.get("dataQuality") or {}).get("mapping")
        if isinstance(new_mapping, dict):
            for key in REQUIRED_MAPPING_FIELDS:
                if key not in new_mapping:
                    errors.append(f"summary.json.dataQuality.mapping: missing required field '{key}'")

    if isinstance(old_breakouts, dict) and isinstance(new_breakouts, dict):
        _check_keys(
            "breakouts.json",
            old_breakouts,
            new_breakouts,
            REQUIRED_BREAKOUTS_KEYS,
            ALLOWED_BREAKOUTS_ADDITIVE,
            errors,
            observed_additive,
        )
        old_version = old_breakouts.get("schemaVersion")
        new_version = new_breakouts.get("schemaVersion")
        if new_version != SCHEMA_VERSION:
            errors.append(
                f"breakouts.json: new schemaVersion must be {SCHEMA_VERSION} (got {new_version})"
            )
        if old_version not in SUPPORTED_OLD_SCHEMA_VERSIONS:
            errors.append(f"breakouts.json: unsupported old schemaVersion {old_version}")
        old_events = old_breakouts.get("breakouts")
        new_events = new_breakouts.get("breakouts")
        if not isinstance(old_events, list) or not isinstance(new_events, list):
            errors.append("breakouts.json: breakouts must be an array on both sides")
        else:
            for index, event in enumerate(old_events):
                _check_required_only(
                    f"breakouts.json.breakouts[{index}]",
                    event,
                    REQUIRED_FLAT_BREAKOUT_KEYS,
                    frozenset(),
                    errors,
                    observed_additive,
                )
            for index, event in enumerate(new_events):
                _check_required_only(
                    f"breakouts.json.breakouts[{index}]",
                    event,
                    REQUIRED_FLAT_BREAKOUT_KEYS,
                    frozenset(),
                    errors,
                    observed_additive,
                )

    old_stock_summaries: dict[str, dict[str, Any]] = {}
    new_stock_summaries: dict[str, dict[str, Any]] = {}
    old_index_summaries: dict[str, dict[str, Any]] = {}
    new_index_summaries: dict[str, dict[str, Any]] = {}

    if isinstance(old_summary, dict) and isinstance(new_summary, dict):
        old_stock_rows = old_summary.get("stocks")
        new_stock_rows = new_summary.get("stocks")
        old_index_rows = old_summary.get("indices")
        new_index_rows = new_summary.get("indices")
        if not isinstance(old_stock_rows, list) or not isinstance(new_stock_rows, list):
            errors.append("summary.json: stocks must be arrays on both sides")
            old_stock_rows, new_stock_rows = [], []
        if not isinstance(old_index_rows, list) or not isinstance(new_index_rows, list):
            errors.append("summary.json: indices must be arrays on both sides")
            old_index_rows, new_index_rows = [], []

        for row in old_stock_rows:
            if isinstance(row, dict) and isinstance(row.get("screenerCompanyId"), str):
                old_stock_summaries[row["screenerCompanyId"]] = row
                _check_required_only(
                    f"summary.json.stocks[{row['screenerCompanyId']}]",
                    row,
                    REQUIRED_STOCK_SUMMARY_KEYS,
                    frozenset(),
                    errors,
                    observed_additive,
                )
            else:
                errors.append("summary.json: old stock row missing screenerCompanyId")
        for row in new_stock_rows:
            if isinstance(row, dict) and isinstance(row.get("screenerCompanyId"), str):
                new_stock_summaries[row["screenerCompanyId"]] = row
                _check_required_only(
                    f"summary.json.stocks[{row['screenerCompanyId']}]",
                    row,
                    REQUIRED_STOCK_SUMMARY_KEYS,
                    ALLOWED_STOCK_SUMMARY_ADDITIVE,
                    errors,
                    observed_additive,
                )
                _check_numeric_summary(
                    f"summary.json.stocks[{row['screenerCompanyId']}]",
                    row,
                    row,
                    errors,
                )
            else:
                errors.append("summary.json: new stock row missing screenerCompanyId")
        for row in old_index_rows:
            if isinstance(row, dict) and isinstance(row.get("indexId"), str):
                old_index_summaries[row["indexId"]] = row
                _check_required_only(
                    f"summary.json.indices[{row['indexId']}]",
                    row,
                    REQUIRED_INDEX_SUMMARY_KEYS,
                    frozenset(),
                    errors,
                    observed_additive,
                )
            else:
                errors.append("summary.json: old index row missing indexId")
        for row in new_index_rows:
            if isinstance(row, dict) and isinstance(row.get("indexId"), str):
                new_index_summaries[row["indexId"]] = row
                _check_required_only(
                    f"summary.json.indices[{row['indexId']}]",
                    row,
                    REQUIRED_INDEX_SUMMARY_KEYS,
                    ALLOWED_INDEX_SUMMARY_ADDITIVE,
                    errors,
                    observed_additive,
                )
            else:
                errors.append("summary.json: new index row missing indexId")

        for company_id in sorted(set(old_stock_summaries) & set(new_stock_summaries)):
            old_events = old_stock_summaries[company_id].get("thisWeekBreakouts")
            new_events = new_stock_summaries[company_id].get("thisWeekBreakouts")
            _check_common_lists(
                f"summary.json.stocks[{company_id}].thisWeekBreakouts",
                old_events,
                new_events,
                REQUIRED_SUMMARY_BREAKOUT_KEYS,
                frozenset(),
                errors,
                observed_additive,
            )

    old_stock_details: dict[str, Any] = {}
    new_stock_details: dict[str, Any] = {}
    new_daily_details: dict[str, Any] = {}
    old_index_details: dict[str, Any] = {}
    new_index_details: dict[str, Any] = {}

    for company_id, row in old_stock_summaries.items():
        rel = row.get("detailFile")
        if not isinstance(rel, str) or not rel:
            errors.append(f"summary.json.stocks[{company_id}]: invalid detailFile")
            continue
        detail = _try_load_json(old_root / rel, f"old detail stock {company_id}", errors)
        if detail is not None:
            old_stock_details[company_id] = detail
    for company_id, row in new_stock_summaries.items():
        rel = row.get("detailFile")
        if not isinstance(rel, str) or not rel:
            errors.append(f"summary.json.stocks[{company_id}]: invalid detailFile")
            continue
        detail = _try_load_json(new_root / rel, f"new detail stock {company_id}", errors)
        if detail is not None:
            new_stock_details[company_id] = detail
        daily_rel = row.get("dailyFile")
        if not isinstance(daily_rel, str) or not daily_rel:
            errors.append(f"summary.json.stocks[{company_id}]: invalid dailyFile")
        else:
            daily = _try_load_json(new_root / daily_rel, f"new daily stock {company_id}", errors)
            if daily is not None:
                new_daily_details[company_id] = daily
                _check_daily_document(company_id, daily, errors)

    for company_id in sorted(set(old_stock_details) & set(new_stock_details)):
        _compare_stock_detail(
            company_id,
            old_stock_details[company_id],
            new_stock_details[company_id],
            errors,
            observed_additive,
        )

    for index_id, row in old_index_summaries.items():
        rel = row.get("detailFile")
        if not isinstance(rel, str) or not rel:
            errors.append(f"summary.json.indices[{index_id}]: invalid detailFile")
            continue
        detail = _try_load_json(old_root / rel, f"old detail index {index_id}", errors)
        if detail is not None:
            old_index_details[index_id] = detail
    for index_id, row in new_index_summaries.items():
        rel = row.get("detailFile")
        if not isinstance(rel, str) or not rel:
            errors.append(f"summary.json.indices[{index_id}]: invalid detailFile")
            continue
        detail = _try_load_json(new_root / rel, f"new detail index {index_id}", errors)
        if detail is not None:
            new_index_details[index_id] = detail
    for index_id in sorted(set(old_index_details) & set(new_index_details)):
        _compare_index_detail(
            index_id,
            old_index_details[index_id],
            new_index_details[index_id],
            errors,
            observed_additive,
        )

    # Check stale/unreferenced detail files on the new dataset side.
    referenced_new_stock_details = {
        str(row.get("detailFile")) for row in new_stock_summaries.values() if row.get("detailFile")
    }
    referenced_new_daily_details = {
        str(row.get("dailyFile")) for row in new_stock_summaries.values() if row.get("dailyFile")
    }
    referenced_new_index_details = {
        str(row.get("detailFile")) for row in new_index_summaries.values() if row.get("detailFile")
    }
    new_stock_detail_files = {
        str(path.relative_to(new_root)).replace("\\", "/")
        for path in (new_root / "details" / "stocks").glob("*.json")
    }
    new_daily_files = {
        str(path.relative_to(new_root)).replace("\\", "/")
        for path in (new_root / "daily" / "stocks").glob("*.json")
    }
    new_index_detail_files = {
        str(path.relative_to(new_root)).replace("\\", "/")
        for path in (new_root / "details" / "indices").glob("*.json")
    }
    for extra in sorted(new_stock_detail_files - referenced_new_stock_details):
        errors.append(f"new dataset has unreferenced stock detail file '{extra}'")
    for extra in sorted(new_daily_files - referenced_new_daily_details):
        errors.append(f"new dataset has unreferenced daily file '{extra}'")
    for extra in sorted(new_index_detail_files - referenced_new_index_details):
        errors.append(f"new dataset has unreferenced index detail file '{extra}'")

    # --- Value diagnostics ----------------------------------------------
    common_stock_ids = sorted(set(old_stock_summaries) & set(new_stock_summaries))
    missing_in_new_stock_ids = sorted(set(old_stock_summaries) - set(new_stock_summaries))
    extra_in_new_stock_ids = sorted(set(new_stock_summaries) - set(old_stock_summaries))
    common_index_ids = sorted(set(old_index_summaries) & set(new_index_summaries))
    missing_in_new_index_ids = sorted(set(old_index_summaries) - set(new_index_summaries))
    extra_in_new_index_ids = sorted(set(new_index_summaries) - set(old_index_summaries))

    price_pct_diffs: list[float] = []
    price_abs_diffs: list[float] = []
    momentum_abs_diffs: list[float] = []
    fundamentals_abs_diffs: list[float] = []
    weekly_price_pct_diffs: list[float] = []
    weekly_price_abs_diffs: list[float] = []
    weekly_price_rows_compared = 0
    per_stock_price_diffs: list[dict[str, Any]] = []
    for company_id in common_stock_ids:
        old_row = old_stock_summaries[company_id]
        new_row = new_stock_summaries[company_id]
        old_price = old_row.get("latestPrice")
        new_price = new_row.get("latestPrice")
        pct_price = _pct_diff(old_price, new_price)
        if pct_price is not None:
            price_pct_diffs.append(pct_price)
        if _is_number(old_price) and _is_number(new_price):
            price_abs_diffs.append(float(new_price) - float(old_price))
        old_momentum = old_row.get("latestMomentumScore")
        new_momentum = new_row.get("latestMomentumScore")
        if _is_number(old_momentum) and _is_number(new_momentum):
            momentum_abs_diffs.append(float(new_momentum) - float(old_momentum))
        old_fundamentals = old_row.get("latestFundamentalsScore")
        new_fundamentals = new_row.get("latestFundamentalsScore")
        if _is_number(old_fundamentals) and _is_number(new_fundamentals):
            fundamentals_abs_diffs.append(float(new_fundamentals) - float(old_fundamentals))

        rows_compared, stock_pct_diffs, stock_abs_diffs = _weekly_price_differences(
            old_stock_details.get(company_id), new_stock_details.get(company_id)
        )
        weekly_price_rows_compared += rows_compared
        weekly_price_pct_diffs.extend(stock_pct_diffs)
        weekly_price_abs_diffs.extend(stock_abs_diffs)
        if stock_pct_diffs:
            per_stock_price_diffs.append(
                {
                    "screenerCompanyId": company_id,
                    "companyCode": new_row.get("companyCode") or old_row.get("companyCode"),
                    "overlappingWeeklyRows": rows_compared,
                    "meanAbsPctDiff": round(statistics.fmean(stock_pct_diffs), 6),
                    "maxAbsPctDiff": round(max(stock_pct_diffs), 6),
                }
            )
    per_stock_price_diffs.sort(
        key=lambda item: (-float(item["maxAbsPctDiff"]), item["screenerCompanyId"])
    )

    quarterly_rows_compared = 0
    quarterly_abs_diffs: list[float] = []
    quarterly_significant_by_stock: dict[str, list[str]] = {}
    for company_id in common_stock_ids:
        compared, abs_diffs, significant = _quarterly_differences(
            old_stock_details.get(company_id), new_stock_details.get(company_id)
        )
        quarterly_rows_compared += compared
        quarterly_abs_diffs.extend(abs_diffs)
        if significant:
            quarterly_significant_by_stock[company_id] = significant[:20]

    old_flat_events = old_breakouts.get("breakouts", []) if isinstance(old_breakouts, dict) else []
    new_flat_events = new_breakouts.get("breakouts", []) if isinstance(new_breakouts, dict) else []
    old_event_ids = {
        str(event.get("eventId")) for event in old_flat_events if isinstance(event, dict) and event.get("eventId")
    }
    new_event_ids = {
        str(event.get("eventId")) for event in new_flat_events if isinstance(event, dict) and event.get("eventId")
    }
    old_event_by_stock: dict[str, set[str]] = {}
    new_event_by_stock: dict[str, set[str]] = {}
    for event in old_flat_events:
        if isinstance(event, dict) and event.get("eventId"):
            old_event_by_stock.setdefault(str(event.get("screenerCompanyId")), set()).add(
                str(event["eventId"])
            )
    for event in new_flat_events:
        if isinstance(event, dict) and event.get("eventId"):
            new_event_by_stock.setdefault(str(event.get("screenerCompanyId")), set()).add(
                str(event["eventId"])
            )
    stocks_with_breakout_event_differences = sorted(
        stock_id
        for stock_id in set(old_event_by_stock) | set(new_event_by_stock)
        if old_event_by_stock.get(stock_id, set()) != new_event_by_stock.get(stock_id, set())
    )

    index_weekly_pct_diffs: list[float] = []
    index_weekly_abs_diffs: list[float] = []
    index_weekly_rows_compared = 0
    for index_id in common_index_ids:
        rows_compared, pct_diffs, abs_diffs = _weekly_price_differences(
            old_index_details.get(index_id), new_index_details.get(index_id)
        )
        index_weekly_rows_compared += rows_compared
        index_weekly_pct_diffs.extend(pct_diffs)
        index_weekly_abs_diffs.extend(abs_diffs)

    applied_overrides = _collect_applied_overrides(new_stock_details)
    overrides_info: dict[str, Any] = {
        "overridesFile": str(overrides_file) if overrides_file is not None else None,
        "activeOverrideCount": 0,
        "activeOverrideIds": [],
        "appliedOverrideCount": len(applied_overrides),
        "appliedOverrides": applied_overrides[:100],
        "activeOverridesNotApplied": [],
        "unmatchedAppliedOverrideIds": [],
        "valid": True,
    }
    if overrides_file is not None:
        override_set = load_overrides(overrides_file)
        active_ids = sorted(item.override_id for item in override_set.overrides)
        applied_ids = sorted(
            {
                str(item.get("id"))
                for item in applied_overrides
                if item.get("id") is not None
            }
        )
        overrides_info.update(
            {
                "activeOverrideCount": len(active_ids),
                "activeOverrideIds": active_ids[:100],
                "activeOverridesNotApplied": sorted(set(active_ids) - set(applied_ids)),
                "unmatchedAppliedOverrideIds": sorted(set(applied_ids) - set(active_ids)),
            }
        )
        overrides_info["valid"] = not overrides_info["unmatchedAppliedOverrideIds"]

    mapping_info: dict[str, Any] = {
        "newSummaryMapping": (
            (new_summary.get("dataQuality") or {}).get("mapping")
            if isinstance(new_summary, dict)
            else None
        ),
        "mappingFile": str(mapping_file) if mapping_file is not None else None,
        "mappingFileSummary": None,
        "unresolvedMappingCount": None,
        "unresolvedMappingEntriesPreview": [],
    }
    if mapping_file is not None:
        mapping_store = load_mapping(mapping_file)
        unresolved = build_unresolved_report(mapping_store)
        mapping_info.update(
            {
                "mappingFileSummary": summarize_mapping(mapping_store),
                "unresolvedMappingCount": len(unresolved["entries"]),
                "unresolvedMappingEntriesPreview": unresolved["entries"][:50],
            }
        )

    new_skipped = (
        (new_summary.get("dataQuality") or {}).get("skippedStocks", [])
        if isinstance(new_summary, dict)
        else []
    )
    old_skipped = (
        (old_summary.get("dataQuality") or {}).get("skippedStocks", [])
        if isinstance(old_summary, dict)
        else []
    )
    as_of_week_old = old_summary.get("asOfWeek") if isinstance(old_summary, dict) else None
    as_of_week_new = new_summary.get("asOfWeek") if isinstance(new_summary, dict) else None

    contract_passed = not errors
    return {
        "reportSchemaVersion": REPORT_SCHEMA_VERSION,
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "oldDataset": str(old_root),
        "newDataset": str(new_root),
        "status": "pass" if contract_passed else "fail",
        "contractParity": {
            "passed": contract_passed,
            "unexpectedDifferences": errors,
            "observedAdditiveFields": sorted(
                {_normalize_additive_label(label) for label in observed_additive}
            ),
            "expectedAdditiveNotes": [
                "Schema-v4 additive metadata: priceSource/indexPriceSource/adjustmentMode/generatedBy.",
                "Stock summaries add dailyFile and data-quality warnings; stock details add OHLC columns, HLC EMA/Supertrend indicator fields, indicatorMetadata, and override/selection/data-quality audit metadata.",
                "New dataset adds daily OHLCV indicator files and dataQuality.mapping; zero or more active overrides are audited in stock details.",
            ],
        },
        "valueDiagnostics": {
            "asOfWeek": {
                "old": as_of_week_old,
                "new": as_of_week_new,
                "matches": as_of_week_old == as_of_week_new,
            },
            "universe": {
                "oldStockCount": len(old_stock_summaries),
                "newStockCount": len(new_stock_summaries),
                "commonStockIds": common_stock_ids,
                "missingInNewStockIds": missing_in_new_stock_ids,
                "extraInNewStockIds": extra_in_new_stock_ids,
                "oldIndexCount": len(old_index_summaries),
                "newIndexCount": len(new_index_summaries),
                "missingInNewIndexIds": missing_in_new_index_ids,
                "extraInNewIndexIds": extra_in_new_index_ids,
                "oldSkippedStocks": old_skipped,
                "newSkippedStocks": new_skipped,
            },
            "stocks": {
                "compared": len(common_stock_ids),
                "latestPriceDifference": _summarize_numbers(price_abs_diffs),
                "latestPricePctDifference": _summarize_percent_differences(price_pct_diffs),
                "latestMomentumDifference": _summarize_numbers(momentum_abs_diffs),
                "latestFundamentalsDifference": _summarize_numbers(fundamentals_abs_diffs),
                "weeklyPriceRowsCompared": weekly_price_rows_compared,
                "weeklyPriceDifference": _summarize_numbers(weekly_price_abs_diffs),
                "weeklyPricePctDifference": _summarize_percent_differences(weekly_price_pct_diffs),
                "topPriceDifferenceStocks": per_stock_price_diffs[:25],
                "quarterly": {
                    "valuesCompared": quarterly_rows_compared,
                    "maxAbsDifference": round(max(quarterly_abs_diffs), 6) if quarterly_abs_diffs else 0.0,
                    "roundingTolerance": ROUNDING_TOLERANCE,
                    "differencesBeyondTolerance": sum(
                        len(fields) for fields in quarterly_significant_by_stock.values()
                    ),
                    "stocksWithDifferencesBeyondTolerance": {
                        stock_id: fields[:10]
                        for stock_id, fields in sorted(quarterly_significant_by_stock.items())[:50]
                    },
                },
                "breakoutEvents": {
                    "oldEventCount": len(old_event_ids),
                    "newEventCount": len(new_event_ids),
                    "commonEventCount": len(old_event_ids & new_event_ids),
                    "onlyInOldEventIds": sorted(old_event_ids - new_event_ids)[:100],
                    "onlyInNewEventIds": sorted(new_event_ids - old_event_ids)[:100],
                    "onlyInOldCount": len(old_event_ids - new_event_ids),
                    "onlyInNewCount": len(new_event_ids - old_event_ids),
                    "stocksWithEventDifferences": stocks_with_breakout_event_differences[:100],
                    "stockCountWithEventDifferences": len(stocks_with_breakout_event_differences),
                },
            },
            "indices": {
                "compared": len(common_index_ids),
                "weeklyPriceRowsCompared": index_weekly_rows_compared,
                "weeklyPriceDifference": _summarize_numbers(index_weekly_abs_diffs),
                "weeklyPricePctDifference": _summarize_percent_differences(index_weekly_pct_diffs),
            },
            "overrides": overrides_info,
            "mapping": mapping_info,
        },
        "notes": [
            "Contract parity checks required Java baseline fields/files/columns as a subset of the new schema-v4 contract, plus documented additive OHLC/daily/indicator/source/audit metadata.",
            "Weekly row-count and latest-date differences across sources are value diagnostics, not contract failures; date ordering and row widths are still validated.",
            "Price and momentum differences are expected where yfinance and Screener use different price sources or adjustment conventions.",
            "Small numeric differences (<= 0.01) in quarterly fundamentals reflect Java output rounding vs Python full-precision serialization; larger differences should be reviewed.",
            "Mapping failure rate is diagnostic and never a rollout blocker; unresolved entries are reviewed offline and resolved with --retry-failed.",
        ],
    }


def write_parity_report(report: dict[str, Any], output_file: str | Path) -> None:
    _write_json(output_file, report)


def _build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Compare old Java and new yfinance Long-Term Breakout datasets"
    )
    parser.add_argument("--old-dir", required=True, help="Old Java/Screener dataset directory")
    parser.add_argument("--new-dir", required=True, help="New yfinance dataset directory")
    parser.add_argument("--output-file", required=True, help="Parity report JSON output path")
    parser.add_argument("--mapping-file", help="Optional yfinance symbol mapping JSON for mapping diagnostics")
    parser.add_argument(
        "--overrides-file",
        default=str(DEFAULT_OVERRIDES_FILE),
        help="Corporate-action overrides JSON to validate against applied override metadata",
    )
    return parser


def main(argv: Sequence[str] | None = None) -> int:
    parser = _build_parser()
    args = parser.parse_args(list(argv) if argv is not None else None)
    try:
        report = build_parity_report(
            args.old_dir,
            args.new_dir,
            mapping_file=args.mapping_file,
            overrides_file=args.overrides_file,
        )
        write_parity_report(report, args.output_file)
    except Exception as exc:
        print(f"Parity report failed: {exc}", file=sys.stderr)
        return 1
    contract = report["contractParity"]
    universe = report["valueDiagnostics"]["universe"]
    stocks = report["valueDiagnostics"]["stocks"]
    print(
        f"Parity status={report['status']} "
        f"(oldStocks={universe['oldStockCount']}, newStocks={universe['newStockCount']}, "
        f"missingInNew={len(universe['missingInNewStockIds'])}, "
        f"extraInNew={len(universe['extraInNewStockIds'])}, "
        f"breakoutEventDiffs={stocks['breakoutEvents']['onlyInOldCount'] + stocks['breakoutEvents']['onlyInNewCount']})"
    )
    if not contract["passed"]:
        for difference in contract["unexpectedDifferences"]:
            print(f"Contract difference: {difference}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":  # pragma: no cover
    raise SystemExit(main())
