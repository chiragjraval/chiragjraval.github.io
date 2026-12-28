from __future__ import annotations

import copy
from datetime import datetime, timezone
from pathlib import Path

import pytest

from yfinance_screener_data.config import DEFAULT_SCREENER_FIXTURE_DIR, DEFAULT_YFINANCE_FIXTURE_DIR, PipelineConfig, load_indices_config
from yfinance_screener_data.pipeline import run_pipeline
from yfinance_screener_data.validation import DatasetValidationError, validate_dataset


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


def test_validate_dataset_rejects_missing_manifest_field(tmp_path: Path):
    result = run_pipeline(_fixture_config(tmp_path))
    bad = result.dataset
    bad.manifest = copy.deepcopy(bad.manifest)
    bad.manifest.pop("asOfWeek")
    with pytest.raises(DatasetValidationError):
        validate_dataset(bad)


def test_validate_dataset_rejects_missing_stock_record_reference(tmp_path: Path):
    result = run_pipeline(_fixture_config(tmp_path))
    bad = result.dataset
    bad.stock_records = dict(bad.stock_records)
    bad.stock_records.pop(next(iter(bad.stock_records.keys())))
    with pytest.raises(DatasetValidationError):
        validate_dataset(bad)
