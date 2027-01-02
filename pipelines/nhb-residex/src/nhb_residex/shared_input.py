"""Read and validate shared yfinance-screener-data index inputs for NHB."""

from __future__ import annotations

import json
from dataclasses import dataclass
from datetime import date
from decimal import Decimal, InvalidOperation
from pathlib import Path
from typing import Any, Mapping

from .config import (
    APPROVED_BENCHMARKS,
    BENCHMARKS_BY_ID,
    SHARED_DATASET_NAME,
    SUPPORTED_SHARED_SCHEMA_VERSIONS,
)
from .models import BenchmarkDefinition, BenchmarkSeries, IndexObservation

# NHB only needs date + price. Schema v2 added weekStartDate as the second column.
REQUIRED_INDEX_WEEKLY_COLUMNS = ("date", "price")


class SharedIndexInputError(ValueError):
    """Raised when shared index input is missing, invalid, or incompatible."""


@dataclass(frozen=True)
class SharedIndexDataset:
    root: Path
    manifest: dict[str, Any]
    benchmarks: tuple[BenchmarkSeries, ...]

    @property
    def as_of_week(self) -> str:
        return str(self.manifest.get("asOfWeek", ""))


def _load_json(path: Path) -> dict[str, Any]:
    if not path.is_file():
        raise SharedIndexInputError(f"Missing required shared-data file: {path}")
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        raise SharedIndexInputError(f"Invalid JSON in shared-data file: {path}") from exc
    if not isinstance(data, dict):
        raise SharedIndexInputError(f"Shared-data JSON root must be an object: {path}")
    return data


def _require(condition: bool, message: str) -> None:
    if not condition:
        raise SharedIndexInputError(message)


def _validate_manifest(manifest: Mapping[str, Any], root: Path) -> None:
    version = manifest.get("schemaVersion")
    _require(
        version in SUPPORTED_SHARED_SCHEMA_VERSIONS,
        f"Unsupported shared-data schemaVersion: {version!r}",
    )
    _require(
        manifest.get("dataset") == SHARED_DATASET_NAME,
        f"manifest.dataset must be {SHARED_DATASET_NAME!r}",
    )
    for field in ("asOfWeek", "generatedAt", "benchmark", "weeklyDates"):
        _require(field in manifest, f"manifest missing required field: {field}")
    _require(isinstance(manifest.get("asOfWeek"), str) and manifest["asOfWeek"], "manifest.asOfWeek must be a non-empty string")
    # validate ISO date format
    try:
        date.fromisoformat(manifest["asOfWeek"])
    except Exception as exc:
        raise SharedIndexInputError("manifest.asOfWeek must be an ISO date") from exc
    weekly_dates = manifest.get("weeklyDates")
    _require(isinstance(weekly_dates, list) and weekly_dates, "manifest.weeklyDates must be a non-empty list")
    counts = manifest.get("counts")
    _require(isinstance(counts, dict), "manifest.counts must be an object")
    indices_included = counts.get("indicesIncluded")
    _require(isinstance(indices_included, int) and indices_included > 0, "manifest.counts.indicesIncluded must be a positive integer")
    # Ensure the manifest declares indices; actual required IDs are validated against files.
    indices_meta = manifest.get("indices")
    if indices_meta is not None:
        _require(isinstance(indices_meta, dict), "manifest.indices must be an object when present")


def _parse_date(value: Any, label: str) -> date:
    _require(isinstance(value, str) and value.strip(), f"{label} must be an ISO date string")
    try:
        parsed = date.fromisoformat(value)
    except Exception as exc:
        raise SharedIndexInputError(f"{label} must be an ISO date string") from exc
    _require(value == parsed.isoformat(), f"{label} must be a YYYY-MM-DD date")
    return parsed


def _parse_price(value: Any, label: str) -> Decimal:
    _require(isinstance(value, (int, float)) and not isinstance(value, bool), f"{label} must be a number")
    _require(value == value and value not in (float("inf"), float("-inf")), f"{label} must be finite")
    try:
        decimal = Decimal(str(value))
    except (InvalidOperation, ValueError) as exc:
        raise SharedIndexInputError(f"{label} must be a valid decimal number") from exc
    _require(decimal > 0, f"{label} must be greater than zero")
    return decimal


def _load_index_record(root: Path, index_id: str) -> dict[str, Any]:
    path = root / "indices" / f"{index_id}.json"
    record = _load_json(path)
    version = record.get("schemaVersion")
    _require(version in SUPPORTED_SHARED_SCHEMA_VERSIONS, f"index {index_id}: unsupported schemaVersion {version!r}")
    entity = record.get("entity")
    _require(isinstance(entity, dict), f"index {index_id}: entity must be an object")
    _require(entity.get("indexId") == index_id, f"index {index_id}: entity.indexId mismatch")
    weekly = record.get("weekly")
    _require(isinstance(weekly, dict), f"index {index_id}: weekly must be an object")
    columns = weekly.get("columns")
    _require(isinstance(columns, list) and all(isinstance(c, str) for c in columns), f"index {index_id}: weekly.columns must be a list of strings")
    missing = [name for name in REQUIRED_INDEX_WEEKLY_COLUMNS if name not in columns]
    _require(not missing, f"index {index_id}: weekly.columns missing required fields: {missing}")
    rows = weekly.get("rows")
    _require(isinstance(rows, list) and rows, f"index {index_id}: weekly.rows must be a non-empty list")
    return record


def _adapt_observations(record: Mapping[str, Any], index_id: str) -> tuple[IndexObservation, ...]:
    weekly = record["weekly"]
    columns = weekly["columns"]
    date_idx = columns.index("date")
    price_idx = columns.index("price")
    rows = weekly["rows"]
    observations: list[IndexObservation] = []
    seen_dates: set[date] = set()
    previous: date | None = None
    for i, row in enumerate(rows):
        _require(isinstance(row, list), f"index {index_id}: weekly.rows[{i}] must be a list")
        _require(len(row) == len(columns), f"index {index_id}: weekly.rows[{i}] length must match columns")
        obs_date = _parse_date(row[date_idx], f"index {index_id}: weekly.rows[{i}].date")
        _require(previous is None or obs_date > previous, f"index {index_id}: weekly dates must be strictly ascending")
        _require(obs_date not in seen_dates, f"index {index_id}: duplicate weekly date {obs_date.isoformat()}")
        price = _parse_price(row[price_idx], f"index {index_id}: weekly.rows[{i}].price")
        observations.append(IndexObservation(date=obs_date, value=price))
        seen_dates.add(obs_date)
        previous = obs_date
    _require(observations, f"index {index_id}: no weekly observations")
    return tuple(observations)


def load_shared_index_dataset(
    shared_data_dir: str | Path,
    required_benchmarks: tuple[BenchmarkDefinition, ...] = APPROVED_BENCHMARKS,
) -> SharedIndexDataset:
    """Load approved NHB benchmark series from a shared yfinance-screener-data directory.

    The reader validates the shared manifest and required index records and returns
    only the approved benchmark IDs in deterministic order.
    """
    root = Path(shared_data_dir)
    _require(root.exists(), f"Shared data directory does not exist: {root}")
    _require(root.is_dir(), f"Shared data path is not a directory: {root}")

    manifest = _load_json(root / "manifest.json")
    _validate_manifest(manifest, root)

    # Ensure required IDs are known/approved.
    required_ids: list[str] = []
    for benchmark in required_benchmarks:
        _require(benchmark.id in BENCHMARKS_BY_ID, f"Benchmark is not approved for NHB: {benchmark.id}")
        required_ids.append(benchmark.id)
    _require(len(required_ids) == len(set(required_ids)), "Required benchmark IDs must be unique")

    missing = [index_id for index_id in required_ids if not (root / "indices" / f"{index_id}.json").is_file()]
    _require(not missing, f"Shared dataset is missing required index records: {missing}")

    series: list[BenchmarkSeries] = []
    for index_id in required_ids:
        benchmark = BENCHMARKS_BY_ID[index_id]
        record = _load_index_record(root, index_id)
        observations = _adapt_observations(record, index_id)
        series.append(BenchmarkSeries(definition=benchmark, observations=observations))

    # Defensive: ensure deterministic order and exact approved set.
    series.sort(key=lambda item: item.definition.id)
    expected_order = sorted(required_ids)
    got_order = [item.definition.id for item in series]
    _require(got_order == expected_order, f"Resolved benchmark IDs are not deterministic/complete: {got_order}")
    _require(len(series) == len(required_benchmarks), "Resolved benchmark series count mismatch")

    return SharedIndexDataset(root=root, manifest=manifest, benchmarks=tuple(series))
