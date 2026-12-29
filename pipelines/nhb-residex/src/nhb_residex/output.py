"""Deterministic JSON output for NHB Residex dataset."""

from __future__ import annotations

import hashlib
import json
import os
import tempfile
from datetime import datetime, timezone
from decimal import Decimal
from pathlib import Path
from typing import Any

from .merge import merge as merge_city_observations, upsert as upsert_city_observations
from .models import BenchmarkSeries, CityRef, IndexObservation, QuarterObservation


class _DecimalEncoder(json.JSONEncoder):
    def default(self, obj: Any) -> Any:
        if isinstance(obj, Decimal):
            # Emit as JSON number; preserve plain representation.
            if obj == obj.to_integral_value():
                return int(obj)
            return float(obj)
        if isinstance(obj, (datetime,)):
            return obj.isoformat()
        if hasattr(obj, "isoformat"):
            return obj.isoformat()
        return super().default(obj)


def _json_bytes(payload: Any) -> bytes:
    # Deterministic, readable JSON. Python's formatting differs from Jackson's
    # (space-before-colon) but is stable and canonical within this pipeline.
    return (json.dumps(payload, indent=2, ensure_ascii=False, cls=_DecimalEncoder) + "\n").encode("utf-8")


def sha256_hex(content: bytes) -> str:
    return hashlib.sha256(content).hexdigest()


def _atomic_write(path: Path, content: bytes) -> bool:
    path.parent.mkdir(parents=True, exist_ok=True)
    if path.exists() and path.read_bytes() == content:
        return False
    fd, tmp_name = tempfile.mkstemp(prefix=path.name + ".", suffix=".tmp", dir=str(path.parent))
    tmp_path = Path(tmp_name)
    try:
        with os.fdopen(fd, "wb") as f:
            f.write(content)
        try:
            os.replace(tmp_path, path)
        except OSError:
            # fallback for cross-device or atomic issues
            path.write_bytes(content)
            tmp_path.unlink(missing_ok=True)
    finally:
        if tmp_path.exists():
            try:
                tmp_path.unlink()
            except OSError:
                pass
    return True


def _remove_stale_files(directory: Path, current_files: set[str]) -> bool:
    changed = False
    if not directory.is_dir():
        return False
    for path in sorted(directory.glob("*.json")):
        if path.is_file() and path.name not in current_files:
            path.unlink()
            changed = True
    return changed


def _validate_city(city: CityRef, observations: list[QuarterObservation]) -> None:
    import re
    if city is None or not re.fullmatch(r"[A-Za-z0-9_-]+", city.file_id):
        raise ValueError("Invalid NHB city identifier")
    if not observations:
        raise ValueError(f"NHB city must have at least one observation: {city}")


def _validate_benchmark(series: BenchmarkSeries) -> None:
    import re
    benchmark = series.definition
    if benchmark is None or not re.fullmatch(r"[a-z0-9-]+", benchmark.id):
        raise ValueError("Invalid benchmark identifier")
    if not series.observations:
        raise ValueError(f"Benchmark must have at least one observation: {benchmark}")


def _read_json(path: Path) -> Any:
    # Parse numbers as Decimal to avoid float precision drift when round-tripping.
    return json.loads(path.read_text(encoding="utf-8"), parse_float=Decimal, parse_int=int)


def _read_existing_city(path: Path) -> list[QuarterObservation] | None:
    if not path.is_file():
        return None
    data = _read_json(path)
    obs = data.get("observations", [])
    result: list[QuarterObservation] = []
    for row in obs:
        result.append(
            QuarterObservation(
                quarter_end=_parse_date(row["quarterEnd"]),
                base_year=str(row["baseYear"]),
                weighted_average_composite=_opt_decimal(row.get("weightedAverageComposite")),
                weighted_average_less_than_60=_opt_decimal(row.get("weightedAverageLessThan60")),
                weighted_average_60_to_110=_opt_decimal(row.get("weightedAverage60To110")),
                weighted_average_greater_than_110=_opt_decimal(row.get("weightedAverageGreaterThan110")),
                hfc_index=_opt_decimal(row.get("hfcIndex")),
                source_endpoint=str(row.get("sourceEndpoint", "")),
            )
        )
    return result


def _read_existing_benchmark(path: Path) -> list[IndexObservation] | None:
    if not path.is_file():
        return None
    data = _read_json(path)
    obs = data.get("observations", [])
    return [IndexObservation(date=_parse_date(row["date"]), value=_decimal(row["value"])) for row in obs]


def _parse_date(value: str):
    from datetime import date
    return date.fromisoformat(value)


def _decimal(value: Any) -> Decimal:
    if isinstance(value, Decimal):
        return value
    return Decimal(str(value))


def _opt_decimal(value: Any) -> Decimal | None:
    if value is None:
        return None
    return _decimal(value)


def _normalize_decimal_for_json(value: Decimal | None) -> Any:
    if value is None:
        return None
    if value == value.to_integral_value():
        return int(value)
    # Preserve non-integer decimals without scientific notation.
    s = format(value, "f")
    if "." in s:
        s = s.rstrip("0").rstrip(".")
    return Decimal(s)


def _city_file_payload(city: CityRef, observations: list[QuarterObservation]) -> dict[str, Any]:
    return {
        "city": city.to_json(),
        "valueUnit": "INR per sq. ft.",
        "source": "NHB Residex",
        "observations": [
            {
                "quarterEnd": obs.quarter_end.isoformat(),
                "baseYear": obs.base_year,
                "weightedAverageComposite": _normalize_decimal_for_json(obs.weighted_average_composite),
                "weightedAverageLessThan60": _normalize_decimal_for_json(obs.weighted_average_less_than_60),
                "weightedAverage60To110": _normalize_decimal_for_json(obs.weighted_average_60_to_110),
                "weightedAverageGreaterThan110": _normalize_decimal_for_json(obs.weighted_average_greater_than_110),
                "hfcIndex": _normalize_decimal_for_json(obs.hfc_index),
                "sourceEndpoint": obs.source_endpoint,
            }
            for obs in observations
        ],
    }


def _benchmark_file_payload(series: BenchmarkSeries, observations: list[IndexObservation]) -> dict[str, Any]:
    return {
        "id": series.definition.id,
        "name": series.definition.name,
        "valueUnit": "Index points",
        "source": "Screener.in",
        "observations": [
            {"date": obs.date.isoformat(), "value": _normalize_decimal_for_json(obs.value)}
            for obs in observations
        ],
    }


def _merge_index_observations(existing: list[IndexObservation], incoming: list[IndexObservation]) -> list[IndexObservation]:
    by_date = {obs.date: obs for obs in existing}
    for obs in incoming:
        by_date[obs.date] = obs
    return [by_date[d] for d in sorted(by_date.keys())]


def write_all(
    cities: dict[CityRef, list[QuarterObservation]],
    benchmarks: list[BenchmarkSeries],
    output_directory: str | Path,
) -> bool:
    output_dir = Path(output_directory)
    if not cities or not benchmarks:
        raise ValueError("NHB city and benchmark data must both be non-empty")

    (output_dir / "cities").mkdir(parents=True, exist_ok=True)
    (output_dir / "benchmarks").mkdir(parents=True, exist_ok=True)

    city_files: dict[str, bytes] = {}
    city_manifest: list[dict[str, Any]] = []
    for city in sorted(cities.keys(), key=lambda c: c.file_id):
        incoming = cities[city]
        _validate_city(city, incoming)
        existing = _read_existing_city(output_dir / "cities" / f"{city.file_id}.json")
        observations = upsert_city_observations(existing or [], incoming) if existing is not None else merge_city_observations(incoming)
        payload = _city_file_payload(city, observations)
        content = _json_bytes(payload)
        file_name = f"{city.file_id}.json"
        city_files[file_name] = content
        city_manifest.append({
            "stateId": city.state_id,
            "stateName": city.state_name,
            "cityId": city.city_id,
            "cityName": city.city_name,
            "file": f"cities/{file_name}",
            "sha256": sha256_hex(content),
        })

    benchmark_files: dict[str, bytes] = {}
    benchmark_manifest: list[dict[str, Any]] = []
    for series in sorted(benchmarks, key=lambda s: s.definition.id):
        existing = _read_existing_benchmark(output_dir / "benchmarks" / f"{series.definition.id}.json")
        observations = _merge_index_observations(existing or [], list(series.observations))
        merged_series = BenchmarkSeries(definition=series.definition, observations=tuple(observations))
        _validate_benchmark(merged_series)
        content = _json_bytes(_benchmark_file_payload(merged_series, observations))
        file_name = f"{series.definition.id}.json"
        benchmark_files[file_name] = content
        benchmark_manifest.append({
            "id": series.definition.id,
            "name": series.definition.name,
            "valueUnit": "Index points",
            "firstDate": observations[0].date.isoformat(),
            "lastDate": observations[-1].date.isoformat(),
            "observationCount": len(observations),
            "file": f"benchmarks/{file_name}",
            "sha256": sha256_hex(content),
        })

    files_changed = False
    for name, content in city_files.items():
        files_changed |= _atomic_write(output_dir / "cities" / name, content)
    for name, content in benchmark_files.items():
        files_changed |= _atomic_write(output_dir / "benchmarks" / name, content)

    manifest_content = {
        "schemaVersion": 1,
        "cityPriceUnit": "INR per sq. ft.",
        "cities": city_manifest,
        "benchmarks": benchmark_manifest,
        "sources": ["NHB Residex", "Screener.in"],
    }
    manifest_path = output_dir / "manifest.json"
    if manifest_path.exists():
        existing_manifest = _read_json(manifest_path)
        if isinstance(existing_manifest, dict):
            existing_semantic = dict(existing_manifest)
            existing_semantic.pop("generatedAt", None)
            if existing_semantic == manifest_content:
                stale_removed = _remove_stale_files(output_dir / "cities", set(city_files.keys()))
                stale_removed |= _remove_stale_files(output_dir / "benchmarks", set(benchmark_files.keys()))
                return files_changed or stale_removed

    manifest_payload = dict(manifest_content)
    manifest_payload["generatedAt"] = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")
    manifest_changed = _atomic_write(manifest_path, _json_bytes(manifest_payload))
    stale_removed = _remove_stale_files(output_dir / "cities", set(city_files.keys()))
    stale_removed |= _remove_stale_files(output_dir / "benchmarks", set(benchmark_files.keys()))
    return files_changed or manifest_changed or stale_removed
