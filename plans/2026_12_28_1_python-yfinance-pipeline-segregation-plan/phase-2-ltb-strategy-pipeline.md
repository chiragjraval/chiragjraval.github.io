# Phase 2 - Modular LTB strategy pipeline consuming shared data

Date: 2026-12-28
Plan: `2026_12_28_1_python-yfinance-pipeline-segregation-execution-plan.md`
Status: Complete (code committed/pushed)

## Scope

- Add explicit shared-data input boundary and strategy runner that consumes shared yfinance-screener-data artifact.
- Preserve existing strategy analytics/output behavior by reusing existing analytics/dataset modules.
- Keep existing workflow-compatible pipeline mode intact until Phase 4 switches orchestration.

## Phase-start evidence

- Worktree clean at start.
- Baseline: shared pipeline 6 passed; existing yfinance pipeline 91 passed.

## What changed

- Added `ltb_yfinance/shared_input.py`: loads/validates shared schema v1 artifact (manifest/universe/quality/stocks/indices), fails explicitly on missing/invalid/incompatible input.
- Added `ltb_yfinance/strategy_from_shared.py`: converts shared records to strategy inputs and runs existing LTB assembly/validation/output path (no re-fetch).
- Added CLI support: `python -m ltb_yfinance --shared-data-dir <path> --output-dir <path> [--indices-file ...] [--now ...]`.
- Added `tests/test_strategy_from_shared.py` (fixture shared artifact -> strategy output, asserts schema 4 summary/breakouts/details/daily produced).

## Evidence (phase end)

- New test: `1 passed` (`tests/test_strategy_from_shared.py`).
- Full existing suite: `92 passed in 3.90s`.

## Risks / limitations

- Old monolithic collection path still exists in `ltb_yfinance` for workflow compatibility until Phase 4/3 fully switches; the new strategy-only path is available and tested.
- Strategy still uses existing `dataset.py`/`analytics.py` internals (not fully decomposed into many small modules) but the key shared-input boundary is explicit and tested.
- No live collection/publish.

## Exit gate

- [x] LTB strategy can run solely from a validated shared-data artifact.
- [x] Existing strategy behavior preserved (existing tests pass; strategy output assembled by same analytics/dataset code).
- [x] Shared collection is not required on the shared-data strategy path.
