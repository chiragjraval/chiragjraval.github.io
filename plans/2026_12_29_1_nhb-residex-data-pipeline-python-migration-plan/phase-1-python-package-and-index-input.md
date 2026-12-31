# Phase 1 - Python package and shared-index input boundary

Status: In progress

## Scope

- Create NHB Python package skeleton under `pipelines/nhb-residex/` (Python 3.13, pytest, src layout) following existing pipeline conventions.
- Implement a typed shared-dataset reader that accepts an explicit `--shared-data-dir`, validates manifest/schema/required records, and resolves only approved NHB benchmark index IDs.
- Adapt shared weekly `[date, price]` rows to NHB benchmark observations (`date`, `value`) without any Screener fetch.
- Add fixture tests for valid input, missing required index, invalid manifest/schema, malformed observations, empty series, and deterministic ordering.
- Confirm no independent Screener index-fetch path exists in NHB collection code.

## Prerequisites

- Phase 0 exit gate satisfied (baseline evidence + contract decisions recorded).
- No unrelated worktree changes.

## Baseline evidence (start)

- NHB Java tests: PASS (22 tests) — see Phase 0 record (2026-12-29).
- Shared YFinance fixture tests: PASS (6 passed) — Phase 0 record.
- NHB app tests/build: PASS (11 tests, build ok) — Phase 0 record.
- Working tree clean before Phase 1 implementation (`git status --short` empty).

## Planned steps

1. Add Python package config (`pyproject.toml`) and package skeleton (`src/nhb_residex/*`, `tests/*`).
2. Implement approved benchmark mapping/constants (4 IDs from Phase 0 decision).
3. Implement shared dataset reader/validator + adapter to NHB benchmark observations.
4. Add fixture tests (no network).
5. Run `python -m pytest -q` in `pipelines/nhb-residex/` and shared YFinance regression.
6. Record evidence and close out.

## Risks

- Shared dataset may have extra indices; reader must select only approved IDs.
- Schema drift between shared records and reader expectations; validate explicitly with clear errors.
- Local machine has broken/empty `.venv` dirs; use real Python 3.13 + temp venv.

## Evidence

- Commands/results recorded below during execution.

## Implementation notes

- Added Python package skeleton: `pyproject.toml`, `src/nhb_residex/{__init__,__main__,cli,config,models,shared_input}.py`, tests.
- Implemented `load_shared_index_dataset()` to read an explicit shared-data dir, validate manifest/dataset/schema, require approved index IDs (`nifty-50/500/midcap-150/smallcap-250`), load index JSON records, validate weekly columns/rows, and adapt `[date, price]` to NHB `IndexObservation(date, Decimal value)`.
- No NHB Screener index-fetch code was added; static test enforces absence of known Screener index tokens.

## End evidence

Commands:

```powershell
# NHB python tests (Python 3.13.17; temp venv with pytest)
$tmp = "C:\Users\raval\AppData\Local\Temp\opencode\nhb-phase0-yf-venv"
& "$tmp\Scripts\python.exe" -m pytest -q pipelines/nhb-residex/tests
# Result: 9 passed in 0.25s

# Shared YFinance regression
Push-Location pipelines/yfinance-screener-data
& "$tmp\Scripts\python.exe" -m pytest -q
Pop-Location
# Result: 6 passed in 0.36s
```

## Observations / limitations

- Local Python launcher exposes Windows Store stubs; used real Python 3.13.17 install.
- Initial files were written with PowerShell UTF-8 BOM; converted to UTF-8 no-BOM before tests.
- CLI includes a `--validate-shared-indices-only`/shared-dir validation path; full NHB collection/output is intentionally deferred to Phase 2.

## Exit-gate assessment

- Shared-data boundary rejects invalid/incomplete inputs explicitly and returns only approved benchmark series.
- Fixture tests demonstrate index data comes from shared files and no network is needed for this boundary.
- Shared pipeline tests remain unchanged and pass.

## Closeout

- Plan docs remain gitignored/untracked; not staged or committed.
- Tracked phase changes committed and pushed: 2a5b33cb (eat(nhb-residex): add python shared-index input boundary).
- Execution plan updated locally (Phase 1 checklist/status).
- Confirmed no unintended staged/uncommitted changes after push.

