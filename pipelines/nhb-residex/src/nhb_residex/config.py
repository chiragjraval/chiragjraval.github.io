"""Configuration/constants for the NHB Residex pipeline."""

from __future__ import annotations

from .models import BenchmarkDefinition

# Approved NHB benchmarks sourced from shared yfinance-screener-data.
# Identity-mapped by index ID (Phase 0 decision): all 4 existing NHB IDs are
# present in the shared indices config and are required for consumer/workflow
# compatibility. Do not add/drop IDs here without an explicit contract change.
APPROVED_BENCHMARKS: tuple[BenchmarkDefinition, ...] = (
    BenchmarkDefinition(id="nifty-50", name="NIFTY 50"),
    BenchmarkDefinition(id="nifty-500", name="NIFTY 500"),
    BenchmarkDefinition(id="nifty-midcap-150", name="NIFTY MIDCAP 150"),
    BenchmarkDefinition(id="nifty-smallcap-250", name="NIFTY SMALLCAP 250"),
)

APPROVED_BENCHMARK_IDS: tuple[str, ...] = tuple(b.id for b in APPROVED_BENCHMARKS)
BENCHMARKS_BY_ID: dict[str, BenchmarkDefinition] = {b.id: b for b in APPROVED_BENCHMARKS}

SHARED_DATASET_NAME = "yfinance-screener-data"
# v2 added weekStartDate to index weekly rows (date, weekStartDate, price, ema50, momentumScore).
SUPPORTED_SHARED_SCHEMA_VERSIONS = {1, 2}
