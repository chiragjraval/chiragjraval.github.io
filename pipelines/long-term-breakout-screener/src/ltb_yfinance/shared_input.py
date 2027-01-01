"""Load and validate shared yfinance-screener-data artifacts for strategy consumption."""

from __future__ import annotations

import json
from dataclasses import dataclass
from datetime import date
from pathlib import Path
from typing import Any

SUPPORTED_SHARED_SCHEMA_VERSIONS = {1, 2}


class SharedInputError(ValueError):
    pass


@dataclass
class SharedDatasetInput:
    root: Path
    manifest: dict[str, Any]
    universe: dict[str, Any]
    quality: dict[str, Any]
    stock_records: dict[str, dict[str, Any]]
    index_records: dict[str, dict[str, Any]]

    @property
    def as_of_week(self) -> date:
        return date.fromisoformat(self.manifest["asOfWeek"])

    @property
    def benchmark_id(self) -> str:
        return str(self.manifest["benchmark"]["id"])


def _load_json(path: Path) -> dict[str, Any]:
    if not path.is_file():
        raise SharedInputError(f"Missing required shared-data file: {path}")
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        raise SharedInputError(f"Invalid JSON in shared-data file: {path}") from exc


def load_shared_dataset(root: str | Path) -> SharedDatasetInput:
    base = Path(root)
    manifest = _load_json(base / "manifest.json")
    universe = _load_json(base / "universe.json")
    quality = _load_json(base / "quality.json")

    version = manifest.get("schemaVersion")
    if version not in SUPPORTED_SHARED_SCHEMA_VERSIONS:
        raise SharedInputError(f"Unsupported shared-data schemaVersion: {version!r}")
    if manifest.get("dataset") != "yfinance-screener-data":
        raise SharedInputError("manifest.dataset must be 'yfinance-screener-data'")
    for field in ("asOfWeek", "generatedAt", "benchmark", "weeklyDates"):
        if field not in manifest:
            raise SharedInputError(f"manifest missing required field: {field}")
    if not isinstance(universe.get("entities"), list):
        raise SharedInputError("universe.entities must be a list")
    if not isinstance(quality.get("mapping"), dict):
        raise SharedInputError("quality.mapping must be an object")

    stock_records: dict[str, dict[str, Any]] = {}
    stocks_dir = base / "stocks"
    if stocks_dir.is_dir():
        for path in stocks_dir.glob("*.json"):
            stock_records[path.stem] = json.loads(path.read_text(encoding="utf-8"))
    index_records: dict[str, dict[str, Any]] = {}
    indices_dir = base / "indices"
    if indices_dir.is_dir():
        for path in indices_dir.glob("*.json"):
            index_records[path.stem] = json.loads(path.read_text(encoding="utf-8"))

    if not stock_records:
        raise SharedInputError("Shared dataset contains no stock records")
    if not index_records:
        raise SharedInputError("Shared dataset contains no index records")

    # Basic shape checks for strategy consumption.
    for cid, record in stock_records.items():
        for field in ("entity", "daily", "weekly", "quarterly", "provenance"):
            if field not in record:
                raise SharedInputError(f"Stock record {cid} missing required field: {field}")
        if str(record.get("entity", {}).get("screenerCompanyId")) != cid:
            raise SharedInputError(f"Stock record {cid} has mismatched entity.screenerCompanyId")
    for index_id, record in index_records.items():
        if "weekly" not in record or "entity" not in record:
            raise SharedInputError(f"Index record {index_id} missing required fields")

    return SharedDatasetInput(root=base, manifest=manifest, universe=universe, quality=quality, stock_records=stock_records, index_records=index_records)
