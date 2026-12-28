from __future__ import annotations

import json
import sys
from datetime import datetime, timezone
from pathlib import Path

from ltb_yfinance.strategy_from_shared import run_strategy_from_shared_data


def test_strategy_runs_from_shared_data_artifact(tmp_path: Path):
    repo = Path(__file__).resolve().parents[3]
    shared_src = repo / "pipelines" / "yfinance-screener-data" / "src"
    sys.path.insert(0, str(shared_src))
    try:
        from yfinance_screener_data.config import DEFAULT_SCREENER_FIXTURE_DIR, PipelineConfig as SharedConfig
        from yfinance_screener_data.pipeline import run_pipeline as run_shared
    finally:
        # keep path for imports during test
        pass

    shared_out = tmp_path / "shared"
    shared_cfg = SharedConfig(
        mode="fixtures",
        environment="TEST",
        indices_file=repo / "pipelines/long-term-breakout-screener/config/indices.json",
        mapping_file=repo / "pipelines/yfinance-screener-data/tests/fixtures/pipeline/yfinance-symbol-map.json",
        overrides_file=repo / "pipelines/yfinance-screener-data/config/corporate-action-overrides.json",
        output_dir=shared_out,
        fixture_dir=DEFAULT_SCREENER_FIXTURE_DIR,
        yfinance_fixture_dir=repo / "pipelines/yfinance-screener-data/tests/fixtures/pipeline/yfinance",
        fixed_now=datetime(2026, 12, 27, 9, 59, 28, tzinfo=timezone.utc),
        max_pages=1,
    )
    shared_result = run_shared(shared_cfg)
    assert (shared_out / "manifest.json").is_file()

    out = tmp_path / "ltb"
    result = run_strategy_from_shared_data(
        shared_out,
        out,
        indices_file=repo / "pipelines/long-term-breakout-screener/config/indices.json",
        fixed_now=datetime(2026, 12, 27, 9, 59, 28, tzinfo=timezone.utc),
    )

    summary = json.loads((out / "summary.json").read_text(encoding="utf-8"))
    breakouts = json.loads((out / "breakouts.json").read_text(encoding="utf-8"))
    assert summary["schemaVersion"] == 4
    assert "breakouts" in breakouts
    assert summary["totalStocks"] >= 1
    assert (out / "details" / "stocks").is_dir()
    assert (out / "daily" / "stocks").is_dir()
