from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path

from yfinance_screener_data.config import DEFAULT_SCREENER_FIXTURE_DIR, PipelineConfig
from yfinance_screener_data.pipeline import run_pipeline


def _fixture_config(tmp_path: Path) -> PipelineConfig:
    repo_root = Path(__file__).resolve().parents[3]
    return PipelineConfig(
        mode="fixtures",
        environment="TEST",
        indices_file=repo_root / "pipelines/long-term-breakout-screener/config/indices.json",
        mapping_file=Path(__file__).resolve().parent / "fixtures/pipeline/yfinance-symbol-map.json",
        overrides_file=repo_root / "pipelines/yfinance-screener-data/config/corporate-action-overrides.json",
        output_dir=tmp_path / "out",
        fixture_dir=DEFAULT_SCREENER_FIXTURE_DIR,
        yfinance_fixture_dir=Path(__file__).resolve().parent / "fixtures/pipeline/yfinance",
        fixed_now=datetime(2026, 12, 27, 9, 59, 28, tzinfo=timezone.utc),
        max_pages=1,
    )


def test_fixture_pipeline_writes_shared_dataset_contract(tmp_path: Path):
    result = run_pipeline(_fixture_config(tmp_path))
    out = result.output_dir
    assert (out / "manifest.json").is_file()
    assert (out / "universe.json").is_file()
    assert (out / "quality.json").is_file()
    assert (out / "stocks").is_dir()
    assert (out / "indices").is_dir()

    manifest = json.loads((out / "manifest.json").read_text(encoding="utf-8"))
    assert manifest["schemaVersion"] == 2
    assert manifest["dataset"] == "yfinance-screener-data"
    assert manifest["source"]["prices"] == "yfinance"
    assert manifest["counts"]["stocksIncluded"] >= 1
    assert manifest["counts"]["indicesIncluded"] >= 1

    # No LTB-only fields in shared stock records
    stock_files = list((out / "stocks").glob("*.json"))
    assert stock_files
    sample = json.loads(stock_files[0].read_text(encoding="utf-8"))
    assert "peaks" not in sample
    assert "breakouts" not in sample
    assert "daily" in sample
    assert "weekly" in sample
    assert "quarterly" in sample
    assert "provenance" in sample
    assert "dataQualityWarnings" in sample
    assert sample["weekly"]["columns"][0] == "date"
    assert sample["weekly"]["columns"][1] == "weekStartDate"
    first_weekly = sample["weekly"]["rows"][0]
    assert first_weekly[1] <= first_weekly[0]  # weekStartDate <= canonical Friday date

    index_files = list((out / "indices").glob("*.json"))
    assert index_files
    index_sample = json.loads(index_files[0].read_text(encoding="utf-8"))
    assert index_sample["weekly"]["columns"][:2] == ["date", "weekStartDate"]

    universe = json.loads((out / "universe.json").read_text(encoding="utf-8"))
    assert isinstance(universe["entities"], list)
    assert any(e["included"] is True for e in universe["entities"])
