from __future__ import annotations

import json
from pathlib import Path

from nhb_residex.pipeline import PipelineOptions, run


def _write_json(path: Path, payload: object) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload), encoding="utf-8")


def _index_record(index_id: str, rows: list[list[object]]) -> dict[str, object]:
    return {
        "schemaVersion": 1,
        "entity": {"indexId": index_id},
        "weekly": {"columns": ["date", "price", "ema50", "momentumScore"], "rows": rows},
    }


def _load_screener_values(sample_screener_file: Path) -> list[list[object]]:
    data = json.loads(sample_screener_file.read_text(encoding="utf-8"))
    datasets = data["datasets"]
    price = next(ds for ds in datasets if ds.get("metric") == "Index Price" or ds.get("label") == "Index Price")
    rows: list[list[object]] = []
    for pair in price["values"]:
        # format [date, value]
        if isinstance(pair[0], str) and len(pair[0]) >= 10 and pair[0][4] == "-":
            d, v = pair[0], pair[1]
        else:
            v, d = pair[0], pair[1]
        rows.append([d, float(str(v).replace(",", "")), None, None])
    return rows


def build_shared_fixture(shared_root: Path, repo_root: Path) -> Path:
    screener_dir = repo_root / "pipelines" / "nhb-residex" / "sample-data" / "screener"
    mapping = {
        "nifty-50": "1272594.json",
        "nifty-500": "1272615.json",
        "nifty-midcap-150": "1275143.json",
        "nifty-smallcap-250": "1275142.json",
    }
    for index_id, file_name in mapping.items():
        rows = _load_screener_values(screener_dir / file_name)
        _write_json(shared_root / "indices" / f"{index_id}.json", _index_record(index_id, rows))
    _write_json(
        shared_root / "manifest.json",
        {
            "schemaVersion": 1,
            "dataset": "yfinance-screener-data",
            "generatedAt": "2026-12-27T15:29:28+05:30",
            "asOfWeek": "2026-01-02",
            "benchmark": {"id": "nifty-500"},
            "weeklyDates": ["2025-12-26", "2026-01-02"],
            "counts": {"indicesIncluded": 4, "stocksIncluded": 0},
        },
    )
    return shared_root


def test_fixture_pipeline_end_to_end_matches_expected_contract(tmp_path: Path) -> None:
    repo_root = Path(__file__).resolve().parents[3]
    shared_root = build_shared_fixture(tmp_path / "shared", repo_root)
    output_dir = tmp_path / "out"

    result = run(
        PipelineOptions(
            environment="TEST",
            fixtures=True,
            max_cities=1,
            shared_data_dir=shared_root,
            output_dir=output_dir,
            fixture_root=repo_root / "pipelines" / "nhb-residex" / "sample-data",
        )
    )

    assert result["cities"] == 1
    assert result["benchmarks"] == 4
    assert result["changed"] is True

    manifest = json.loads((output_dir / "manifest.json").read_text(encoding="utf-8"))
    assert manifest["schemaVersion"] == 1
    assert manifest["cityPriceUnit"] == "INR per sq. ft."
    assert manifest["sources"] == ["NHB Residex", "Screener.in"]
    assert len(manifest["cities"]) == 1
    assert len(manifest["benchmarks"]) == 4
    assert manifest["cities"][0]["cityName"] == "Chakan"
    assert manifest["cities"][0]["file"] == "cities/27-131.json"

    city = json.loads((output_dir / "cities" / "27-131.json").read_text(encoding="utf-8"))
    # Java fixture baseline expectation: 2025-06-30 composite is 5477.
    june_2025 = next(obs for obs in city["observations"] if obs["quarterEnd"] == "2025-06-30")
    assert june_2025["weightedAverageComposite"] == 5477
    assert june_2025["baseYear"] == "2024-25"

    bench_ids = [b["id"] for b in manifest["benchmarks"]]
    assert bench_ids == ["nifty-50", "nifty-500", "nifty-midcap-150", "nifty-smallcap-250"]

    smallcap = json.loads((output_dir / "benchmarks" / "nifty-smallcap-250.json").read_text(encoding="utf-8"))
    assert len(smallcap["observations"]) == 4
    assert smallcap["source"] == "Screener.in"
    assert smallcap["valueUnit"] == "Index points"

    # Ensure manifest file references exist
    for entry in manifest["cities"]:
        assert (output_dir / entry["file"]).is_file()
    for entry in manifest["benchmarks"]:
        assert (output_dir / entry["file"]).is_file()


def test_missing_shared_input_fails_without_writing_partial_output(tmp_path: Path) -> None:
    repo_root = Path(__file__).resolve().parents[3]
    shared_root = build_shared_fixture(tmp_path / "shared", repo_root)
    (shared_root / "indices" / "nifty-50.json").unlink()
    output_dir = tmp_path / "out"

    try:
        run(
            PipelineOptions(
                environment="TEST",
                fixtures=True,
                max_cities=1,
                shared_data_dir=shared_root,
                output_dir=output_dir,
                fixture_root=repo_root / "pipelines" / "nhb-residex" / "sample-data",
            )
        )
        assert False, "expected failure"
    except Exception as exc:
        assert "missing required index records" in str(exc)

    assert not (output_dir / "manifest.json").exists()
    assert not (output_dir / "cities").exists()
