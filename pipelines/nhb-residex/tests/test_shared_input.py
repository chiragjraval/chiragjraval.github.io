from __future__ import annotations

import json
from pathlib import Path

import pytest

from nhb_residex.config import APPROVED_BENCHMARK_IDS
from nhb_residex.shared_input import SharedIndexInputError, load_shared_index_dataset


def _write_json(path: Path, payload: object) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload), encoding="utf-8")


def _index_record(index_id: str, rows: list[list[object]]) -> dict[str, object]:
    return {
        "schemaVersion": 1,
        "entity": {"indexId": index_id, "name": index_id.upper()},
        "weekly": {
            "columns": ["date", "price", "ema50", "momentumScore"],
            "rows": rows,
        },
    }


def _manifest(*, as_of: str = "2026-12-25", dataset: str = "yfinance-screener-data", schema_version: int = 1) -> dict[str, object]:
    return {
        "schemaVersion": schema_version,
        "dataset": dataset,
        "generatedAt": "2026-12-27T15:29:28+05:30",
        "asOfWeek": as_of,
        "benchmark": {"id": "nifty-500"},
        "weeklyDates": ["2026-12-18", as_of],
        "counts": {"indicesIncluded": 4, "stocksIncluded": 0},
        "indices": {},
    }


def make_shared_dataset(root: Path, *, index_rows: dict[str, list[list[object]]] | None = None, manifest: dict[str, object] | None = None) -> Path:
    _write_json(root / "manifest.json", manifest or _manifest())
    rows_by_id = index_rows or {
        "nifty-50": [["2026-12-18", 100.0, None, None], ["2026-12-25", 110.5, None, None]],
        "nifty-500": [["2026-12-18", 200.0, None, None], ["2026-12-25", 220.0, None, None]],
        "nifty-midcap-150": [["2026-12-18", 300.0, None, None], ["2026-12-25", 330.0, None, None]],
        "nifty-smallcap-250": [["2026-12-18", 400.0, None, None], ["2026-12-25", 440.0, None, None]],
    }
    for index_id, rows in rows_by_id.items():
        _write_json(root / "indices" / f"{index_id}.json", _index_record(index_id, rows))
    return root


def test_load_shared_index_dataset_returns_only_approved_benchmarks_in_deterministic_order(tmp_path: Path) -> None:
    root = make_shared_dataset(tmp_path / "shared")
    # Add an extra index that must be ignored.
    _write_json(root / "indices" / "nifty-bank.json", _index_record("nifty-bank", [["2026-12-25", 999.0, None, None]]))

    dataset = load_shared_index_dataset(root)

    assert [s.definition.id for s in dataset.benchmarks] == list(APPROVED_BENCHMARK_IDS)
    assert [s.definition.name for s in dataset.benchmarks] == [
        "NIFTY 50",
        "NIFTY 500",
        "NIFTY MIDCAP 150",
        "NIFTY SMALLCAP 250",
    ]
    assert len(dataset.benchmarks[0].observations) == 2
    assert dataset.benchmarks[0].observations[0].date.isoformat() == "2026-12-18"
    assert str(dataset.benchmarks[0].observations[1].value) == "110.5"


def test_load_shared_index_dataset_rejects_missing_required_index(tmp_path: Path) -> None:
    root = make_shared_dataset(tmp_path / "shared")
    (root / "indices" / "nifty-midcap-150.json").unlink()

    with pytest.raises(SharedIndexInputError, match="missing required index records"):
        load_shared_index_dataset(root)


def test_load_shared_index_dataset_rejects_invalid_manifest_schema(tmp_path: Path) -> None:
    root = make_shared_dataset(tmp_path / "shared", manifest=_manifest(schema_version=999))

    with pytest.raises(SharedIndexInputError, match="schemaVersion"):
        load_shared_index_dataset(root)


def test_load_shared_index_dataset_rejects_wrong_dataset_name(tmp_path: Path) -> None:
    root = make_shared_dataset(tmp_path / "shared", manifest=_manifest(dataset="something-else"))

    with pytest.raises(SharedIndexInputError, match="manifest.dataset"):
        load_shared_index_dataset(root)


def test_load_shared_index_dataset_rejects_malformed_observation(tmp_path: Path) -> None:
    rows = {
        "nifty-50": [["2026-12-18", 100.0, None, None]],
        "nifty-500": [["2026-12-18", "bad", None, None]],
        "nifty-midcap-150": [["2026-12-18", 300.0, None, None]],
        "nifty-smallcap-250": [["2026-12-18", 400.0, None, None]],
    }
    root = make_shared_dataset(tmp_path / "shared", index_rows=rows)

    with pytest.raises(SharedIndexInputError, match="must be a number"):
        load_shared_index_dataset(root)


def test_load_shared_index_dataset_rejects_empty_series(tmp_path: Path) -> None:
    rows = {
        "nifty-50": [],
        "nifty-500": [["2026-12-18", 200.0, None, None]],
        "nifty-midcap-150": [["2026-12-18", 300.0, None, None]],
        "nifty-smallcap-250": [["2026-12-18", 400.0, None, None]],
    }
    root = make_shared_dataset(tmp_path / "shared", index_rows=rows)

    with pytest.raises(SharedIndexInputError, match="non-empty"):
        load_shared_index_dataset(root)


def test_load_shared_index_dataset_rejects_non_ascending_dates(tmp_path: Path) -> None:
    rows = {
        "nifty-50": [["2026-12-25", 110.0, None, None], ["2026-12-18", 100.0, None, None]],
        "nifty-500": [["2026-12-18", 200.0, None, None]],
        "nifty-midcap-150": [["2026-12-18", 300.0, None, None]],
        "nifty-smallcap-250": [["2026-12-18", 400.0, None, None]],
    }
    root = make_shared_dataset(tmp_path / "shared", index_rows=rows)

    with pytest.raises(SharedIndexInputError, match="strictly ascending"):
        load_shared_index_dataset(root)


def test_load_shared_index_dataset_rejects_missing_directory(tmp_path: Path) -> None:
    with pytest.raises(SharedIndexInputError, match="does not exist"):
        load_shared_index_dataset(tmp_path / "missing")


def test_load_shared_index_dataset_accepts_schema_v2_week_start_date_column(tmp_path: Path) -> None:
    manifest = _manifest(schema_version=2)
    rows = {
        "nifty-50": [["2026-12-18", "2026-12-14", 100.0, None, None], ["2026-12-25", "2026-12-21", 110.5, None, None]],
        "nifty-500": [["2026-12-18", "2026-12-14", 200.0, None, None], ["2026-12-25", "2026-12-21", 220.0, None, None]],
        "nifty-midcap-150": [["2026-12-18", "2026-12-14", 300.0, None, None], ["2026-12-25", "2026-12-21", 330.0, None, None]],
        "nifty-smallcap-250": [["2026-12-18", "2026-12-14", 400.0, None, None], ["2026-12-25", "2026-12-21", 440.0, None, None]],
    }
    root = tmp_path / "shared"
    _write_json(root / "manifest.json", manifest)
    for index_id, index_rows in rows.items():
        _write_json(
            root / "indices" / f"{index_id}.json",
            {
                "schemaVersion": 2,
                "entity": {"indexId": index_id, "name": index_id.upper()},
                "weekly": {
                    "columns": ["date", "weekStartDate", "price", "ema50", "momentumScore"],
                    "rows": index_rows,
                },
            },
        )

    dataset = load_shared_index_dataset(root)

    assert dataset.manifest["schemaVersion"] == 2
    assert [s.definition.id for s in dataset.benchmarks] == list(APPROVED_BENCHMARK_IDS)
    assert str(dataset.benchmarks[0].observations[1].value) == "110.5"
