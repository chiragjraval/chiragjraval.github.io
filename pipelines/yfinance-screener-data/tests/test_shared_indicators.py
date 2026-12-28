from __future__ import annotations

import json
from pathlib import Path

from yfinance_screener_data.indicators import (
    compute_durability,
    compute_hlc_indicators,
    compute_indicator_series,
    indicator_metadata,
)
from yfinance_screener_data.models import QuarterlyResult


def test_indicator_metadata_has_expected_contract():
    meta = indicator_metadata()
    assert meta["emaPeriod"] == 50
    assert meta["supertrendAtrPeriod"] == 10
    assert meta["supertrendMultiplier"] == 3.0
    assert meta["supertrendDirectionValues"] == ["UP", "DOWN"]


def test_generic_indicators_do_not_expose_breakout_api():
    import yfinance_screener_data.indicators as mod
    assert not hasattr(mod, "analyze_breakouts")
    assert not hasattr(mod, "DetectedPeak")
    assert not hasattr(mod, "AnalyzedBreakout")


def test_compute_durability_scores_fundamentals():
    rows = [
        QuarterlyResult.from_metrics(__import__("datetime").date(2024, 3, 31), 100, 20, 10, 5),
        QuarterlyResult.from_metrics(__import__("datetime").date(2024, 6, 30), 110, 21, 11, 6),
        QuarterlyResult.from_metrics(__import__("datetime").date(2024, 9, 30), 120, 22, 12, 7),
        QuarterlyResult.from_metrics(__import__("datetime").date(2024, 12, 31), 130, 23, 13, 8),
        QuarterlyResult.from_metrics(__import__("datetime").date(2025, 3, 31), 140, 24, 14, 9),
    ]
    out = compute_durability(rows)
    assert len(out) == 5
    assert out[-1].fundamentals_score is not None
    assert out[-1].sales_ttm is not None
