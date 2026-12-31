# Phase 3 - Workflow dependency and artifact validation

Status: In progress

## Scope

- Replace Java/Maven NHB workflow with Python 3.13 workflow.
- Add fixture tests + fixture integration smoke (build shared fixture data, then run NHB pipeline against it).
- Gate production on successful `YFinance Shared Data` workflow_run (main) and protected manual publish.
- Validate shared prod manifest/index inputs before NHB collection; restore from gh-pages published data.
- Keep artifact/deploy scoped to NHB data only.

## Prerequisites

- Phase 2 exit gate satisfied.
- No unrelated worktree changes.

## Baseline evidence (start)

- Existing `nhb-residex.yml` used Java 25 + Maven, own schedule, no shared-data dependency, asserted 4 benchmarks.
- `yfinance-screener-data.yml` publishes shared prod data on gh-pages; LTB uses `workflow_run` on it.
- NHB Python tests: 11 passed before workflow changes.

## Design decisions

- Use `workflow_run` trigger for `YFinance Shared Data` (completed) with job-level success+main guard (LTB pattern).
- Keep `workflow_dispatch` with `publish` and `test_mode` inputs. Remove independent NHB schedule to avoid racing shared workflow / stale reads (production follows shared publication).
- Manual publish restores shared prod data from `gh-pages`, validates manifest + required index IDs/records, then runs NHB live collection.
- Fixture mode installs yfinance+nhb packages, builds shared fixture data with yfinance pipeline, runs NHB fixture pipeline consuming that shared fixture, validates output, uploads test artifact; no deploy.
- Production deploy keeps `include-nhb-data: true` only.

## Evidence

(to be filled)

## End evidence

- YAML syntax check: `python -c "import yaml, pathlib; yaml.safe_load(...)"` => `ok`.
- Local workflow fixture simulation (no network, temp workspace):
  1. `python -m yfinance_screener_data --fixtures -e TEST --output-dir <ws>/data/yfinance-screener-data/test --now 2026-12-27T15:29:28+05:30`
     - Result: `stocksIncluded=2, indicesIncluded=4, skippedStocks=0` (indices: nifty-50/500/midcap-150/smallcap-250)
  2. `python -m nhb_residex --fixtures -e TEST --shared-data-dir <ws>/data/yfinance-screener-data/test --output-dir <ws>/data/nhb-residex/test --fixture-root <repo>/pipelines/nhb-residex/sample-data`
     - Result: `cities=1, benchmarks=4, changed=true`
- NHB Python tests before commit: 11 passed.
- Shared YFinance regression: 6 passed (unchanged).

## Observations / limitations

- Removed independent NHB schedule to avoid racing shared workflow/stale reads; production follows successful shared-data publication (`workflow_run`) or protected manual publish.
- Manual publish validates/restores published shared prod data from gh-pages before NHB live collection.
- GitHub Actions remote execution not run here; YAML parsed and fixture steps simulated locally.
- No production publish performed.

## Exit-gate assessment

- Workflow ordering gates production NHB on successful shared-data publication; manual publish validates shared prod data first.
- Missing/invalid shared index inputs blocked by validator/CLI.
- Fixture mode is network-free (fixture flags) and no deploy job runs for test_mode.
- NHB artifact/deploy scoped to NHB data only (`include-nhb-data: true`).

## Closeout

- Plan docs remain gitignored/untracked; not staged or committed.
- Tracked phase changes committed and pushed: 4c33427b2 (ci(nhb-residex): migrate workflow to python shared-data pipeline).
- Execution plan updated locally (Phase 3 checklist/status).
- Confirmed no unintended staged/uncommitted changes after push.

