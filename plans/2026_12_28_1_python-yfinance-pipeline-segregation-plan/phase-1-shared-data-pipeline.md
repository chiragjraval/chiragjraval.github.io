# Phase 1 - Modular shared YFinance data pipeline

Date: 2026-12-28
Plan: `2026_12_28_1_python-yfinance-pipeline-segregation-execution-plan.md`
Status: Complete (code committed/pushed)

## Scope

- Create `pipelines/yfinance-screener-data/` as a modular Python package for shared ingestion/prep.
- Produce versioned shared-data artifact (`manifest.json`, `universe.json`, `quality.json`, `stocks/*.json`, `indices/*.json`) per Phase 0 contract.
- Keep existing `pipelines/long-term-breakout-screener-yfinance/` workflow/output working.
- No live collection/publish.

## Phase-start evidence

- Worktree clean at start: `main...origin/main`.
- Existing Python fixture baseline: `91 passed in 4.54s` (`pipelines/long-term-breakout-screener-yfinance`).

## What changed

- Added new pipeline package: `pipelines/yfinance-screener-data/` (`yfinance_screener_data`).
- Modular boundaries (flat modules, narrow responsibilities):
  - `config.py` - config/paths/defaults (defaults to `data/yfinance-screener-data/{env}`)
  - `models.py` - domain models
  - `timeutils.py` - market-week/time helpers
  - `screener_client.py` - Screener source adapter (copied/adapted)
  - `yfinance_client.py` - YFinance source adapter (copied/adapted)
  - `mapping_store.py` - mapping/selection/status store (copied/adapted)
  - `overrides.py` - corporate-action overrides (copied/adapted)
  - `split_adjustments.py` - split adjustment/corroboration (copied/adapted)
  - `indicators.py` - generic EMA/ATR/Supertrend/momentum/durability scoring only (LTB breakout/trade logic removed)
  - `validation.py` - shared schema v1 contract validation
  - `dataset.py` - shared dataset assembly/write/load/retry merge (no peaks/breakouts)
  - `pipeline.py` - orchestration
  - `cli.py` / `__main__.py` - CLI
- Copied config/fixtures needed for fixture runs (mapping, overrides, yfinance CSV fixtures, screener fixtures).
- Added fixture-only tests:
  - `tests/test_shared_indicators.py` (generic indicator boundary; no breakout API)
  - `tests/test_shared_validation.py` (contract rejects malformed/missing data)
  - `tests/test_shared_pipeline_fixture.py` (end-to-end fixture run emits shared dataset contract)

## Evidence (phase end)

- New shared pipeline tests: `6 passed in 0.36s` (`pipelines/yfinance-screener-data`, `python -m pytest -q`).
- Existing yfinance pipeline tests (unchanged): `91 passed in 3.83s`.
- Existing LTB app tests: pass (`npm test`, no regressions observed; duration tail recorded).

## Risks / limitations

- Shared logic is copied/adapted from `ltb_yfinance` (intentional temporary duplication to keep old workflow/output working). Phase 2/3 will consolidate strategy-side duplication.
- Shared pipeline still reads Java indices config from `pipelines/long-term-breakout-screener/config/indices.json` (path coupling to resolve in Phase 3/4).
- Validation covers core schema v1 contract but is not exhaustive for every numeric edge case.
- Retry path implemented but not yet covered by a dedicated fixture retry-failure test (full run fixture and validation covered).
- No workflow for shared pipeline yet (Phase 4). No live collection/publish.

## Exit gate

- [x] Shared pipeline runs from fixture data and emits versioned common-data artifact.
- [x] Generic indicator/score behavior tested independently from LTB breakout behavior.
- [x] Existing YFinance publication code/tests remain intact (91 tests pass).
