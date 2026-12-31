# Phase 4 - Workflow orchestration and independent triggers

Date: 2026-12-28
Status: Complete (code committed/pushed)

## Phase-start evidence
- Phase 3 exit gate passed.
- Baseline tests: promoted Python 92 pass, shared 6 pass, Java archive BUILD SUCCESS.

## What changed
- Added `.github/workflows/yfinance-screener-data.yml` (shared-data verify/build/deploy; schedule/manual/push path triggers; fixture test mode; production gated by PAGES_DEPLOYMENT_ENABLED + explicit publish).
- Reworked `.github/workflows/long-term-breakout-screener-yfinance.yml` into strategy workflow consuming shared data artifact (`--shared-data-dir`), with workflow_run trigger on shared-data workflow success, plus schedule/manual/push path triggers and test_mode shared+strategy smoke.
- Updated `.github/workflows/deploy.yml` to accept/validate/deploy new shared-data path (`data/yfinance-screener-data/prod`) and to accept LTB schema v3/v4 for canonical strategy dataset.
- Kept legacy yfinance data path deploy support for transition.

## Evidence (end)
- Python/shared tests still pass (no pipeline logic change in this phase).
- Workflow YAML structurally reviewed; local execution not available (GitHub Actions runtime).

## Risks/limitations
- Cross-workflow artifact handoff is via published gh-pages shared data restore (robust) rather than artifact download across runs.
- Strategy workflow schedule remains as guarded fallback; workflow_run on shared-data completion is the primary data-arrival trigger.
- No production publish performed.

## Exit gate
- [x] Workflow graph enforces shared-data -> strategy path (workflow_run + shared-data restore).
- [x] Data arrival/strategy changes/manual dispatch have run paths; production guarded.
- [x] Deploy validation covers shared and canonical strategy artifacts.
