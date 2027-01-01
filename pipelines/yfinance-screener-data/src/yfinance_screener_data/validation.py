"""Contract validation for the shared YFinance screener dataset (schema v1)."""

from __future__ import annotations

from datetime import date
from pathlib import Path
from typing import Any, Mapping, Sequence

from .dataset import INDEX_WEEKLY_COLUMNS, QUARTERLY_COLUMNS, SCHEMA_VERSION, STOCK_DAILY_COLUMNS, STOCK_WEEKLY_COLUMNS


class DatasetValidationError(ValueError):
    pass


def _require(condition: bool, message: str) -> None:
    if not condition:
        raise DatasetValidationError(message)


def _is_number(value: Any) -> bool:
    return isinstance(value, (int, float)) and not isinstance(value, bool) and value == value and value not in (float("inf"), float("-inf"))


def _validate_columns(rows_container: Mapping[str, Any], expected: Sequence[str], label: str) -> list[list[Any]]:
    columns = rows_container.get("columns")
    rows = rows_container.get("rows")
    _require(columns == list(expected), f"{label}.columns must be {list(expected)}")
    _require(isinstance(rows, list), f"{label}.rows must be a list")
    for i, row in enumerate(rows):
        _require(isinstance(row, list), f"{label}.rows[{i}] must be a list")
        _require(len(row) == len(expected), f"{label}.rows[{i}] length must match columns")
    return rows


def _validate_iso_date(value: Any, label: str) -> str:
    _require(isinstance(value, str), f"{label} must be an ISO date string")
    date.fromisoformat(value[:10])
    _require(len(value) == 10, f"{label} must be a YYYY-MM-DD date")
    return value


def _validate_iso_timestamp(value: Any, label: str) -> str:
    _require(isinstance(value, str) and value.strip(), f"{label} must be an ISO timestamp string")
    from datetime import datetime
    datetime.fromisoformat(value.replace('Z', '+00:00'))
    return value


def _validate_stock_record(record: Mapping[str, Any], cid: str) -> None:
    _require(record.get("schemaVersion") == SCHEMA_VERSION, f"stock {cid}: schemaVersion must be {SCHEMA_VERSION}")
    _validate_iso_timestamp(record.get("generatedAt"), f"stock {cid}.generatedAt")
    _validate_iso_date(record.get("asOfWeek"), f"stock {cid}.asOfWeek")
    entity = record.get("entity")
    _require(isinstance(entity, dict), f"stock {cid}.entity must be an object")
    _require(entity.get("screenerCompanyId") == cid, f"stock {cid}: entity.screenerCompanyId mismatch")
    _require(isinstance(entity.get("companyCode"), str) and entity["companyCode"].strip(), f"stock {cid}: companyCode required")
    _require(isinstance(entity.get("companyName"), str) and entity["companyName"].strip(), f"stock {cid}: companyName required")
    daily_rows = _validate_columns(record.get("daily", {}), STOCK_DAILY_COLUMNS, f"stock {cid}.daily")
    weekly_rows = _validate_columns(record.get("weekly", {}), STOCK_WEEKLY_COLUMNS, f"stock {cid}.weekly")
    _validate_columns(record.get("quarterly", {}), QUARTERLY_COLUMNS, f"stock {cid}.quarterly")
    _require(daily_rows, f"stock {cid}: daily rows must not be empty")
    _require(weekly_rows, f"stock {cid}: weekly rows must not be empty")
    prev = None
    for i, row in enumerate(daily_rows):
        d = _validate_iso_date(row[0], f"stock {cid}.daily.rows[{i}][date]")
        _require(prev is None or d > prev, f"stock {cid}: daily dates must be strictly ascending")
        prev = d
        for j, name in enumerate(STOCK_DAILY_COLUMNS[1:6], start=1):
            _require(_is_number(row[j]), f"stock {cid}.daily.rows[{i}].{name} must be finite number")
        _require(row[2] >= row[1] and row[2] >= row[4] and row[3] <= row[1] and row[3] <= row[4], f"stock {cid}.daily.rows[{i}] OHLC inconsistent")
    prev = None
    for i, row in enumerate(weekly_rows):
        d = _validate_iso_date(row[0], f"stock {cid}.weekly.rows[{i}][date]")
        week_start = _validate_iso_date(row[1], f"stock {cid}.weekly.rows[{i}][weekStartDate]")
        _require(week_start <= d, f"stock {cid}.weekly.rows[{i}]: weekStartDate must not be after date")
        _require(prev is None or d > prev, f"stock {cid}: weekly dates must be strictly ascending")
        prev = d
    prov = record.get("provenance")
    _require(isinstance(prov, dict), f"stock {cid}.provenance must be object")
    _require(isinstance(prov.get("appliedOverrides"), list), f"stock {cid}.provenance.appliedOverrides must be list")
    _require(isinstance(prov.get("appliedSplitAdjustments"), list), f"stock {cid}.provenance.appliedSplitAdjustments must be list")
    _require(isinstance(record.get("dataQualityWarnings"), list), f"stock {cid}.dataQualityWarnings must be list")


def _validate_index_record(record: Mapping[str, Any], index_id: str) -> None:
    _require(record.get("schemaVersion") == SCHEMA_VERSION, f"index {index_id}: schemaVersion must be {SCHEMA_VERSION}")
    entity = record.get("entity")
    _require(isinstance(entity, dict), f"index {index_id}.entity must be object")
    _require(entity.get("indexId") == index_id, f"index {index_id}: entity.indexId mismatch")
    rows = _validate_columns(record.get("weekly", {}), INDEX_WEEKLY_COLUMNS, f"index {index_id}.weekly")
    _require(rows, f"index {index_id}: weekly rows must not be empty")
    prev = None
    for i, row in enumerate(rows):
        d = _validate_iso_date(row[0], f"index {index_id}.weekly.rows[{i}][date]")
        week_start = _validate_iso_date(row[1], f"index {index_id}.weekly.rows[{i}][weekStartDate]")
        _require(week_start <= d, f"index {index_id}.weekly.rows[{i}]: weekStartDate must not be after date")
        _require(prev is None or d > prev, f"index {index_id}: weekly dates must be strictly ascending")
        prev = d
        _require(_is_number(row[2]) and row[2] > 0, f"index {index_id}.weekly.rows[{i}].price must be positive number")


def validate_dataset(dataset: Any) -> None:
    manifest = dataset.manifest
    universe = dataset.universe
    quality = dataset.quality
    _require(manifest.get("schemaVersion") == SCHEMA_VERSION, "manifest.schemaVersion invalid")
    _require(manifest.get("dataset") == "yfinance-screener-data", "manifest.dataset invalid")
    _validate_iso_timestamp(manifest.get("generatedAt"), "manifest.generatedAt")
    as_of = _validate_iso_date(manifest.get("asOfWeek"), "manifest.asOfWeek")
    _require(isinstance(manifest.get("weeklyDates"), list) and manifest["weeklyDates"], "manifest.weeklyDates must be non-empty list")
    _require(manifest["weeklyDates"][-1] == as_of, "manifest.weeklyDates last value must equal asOfWeek")
    _require(isinstance(universe.get("entities"), list), "universe.entities must be list")
    _require(isinstance(quality.get("skippedStocks"), list), "quality.skippedStocks must be list")
    _require(isinstance(quality.get("stocksWithMissingFundamentals"), int), "quality.stocksWithMissingFundamentals must be int")
    _require(isinstance(quality.get("mapping"), dict), "quality.mapping must be object")

    seen = set()
    for i, entry in enumerate(universe["entities"]):
        cid = entry.get("screenerCompanyId")
        _require(isinstance(cid, str) and cid.strip(), f"universe.entities[{i}].screenerCompanyId required")
        _require(cid not in seen, f"duplicate universe entity {cid}")
        seen.add(cid)
    for cid, record in dataset.stock_records.items():
        _require(cid in seen, f"stock record {cid} missing from universe")
        _validate_stock_record(record, cid)
    for index_id, record in dataset.index_records.items():
        _validate_index_record(record, index_id)
    counts = manifest.get("counts", {})
    _require(counts.get("stocksIncluded") == len(dataset.stock_records), "manifest.counts.stocksIncluded mismatch")
    _require(counts.get("indicesIncluded") == len(dataset.index_records), "manifest.counts.indicesIncluded mismatch")


def validate_output_directory(output_dir: str | Path) -> Any:
    from .dataset import load_dataset
    root = Path(output_dir)
    for name in ("manifest.json", "universe.json", "quality.json"):
        _require((root / name).is_file(), f"Missing required file: {root / name}")
    dataset = load_dataset(root)
    validate_dataset(dataset)
    return dataset
