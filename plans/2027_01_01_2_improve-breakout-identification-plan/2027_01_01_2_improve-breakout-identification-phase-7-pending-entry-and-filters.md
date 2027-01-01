# Phase 7 — Pending-Entry Visibility and Quality Filters (In Progress)

## Status
- State: In progress (Option 2 follow-up model partially implemented)
- Start: 2026-03-14
- End: TBD

## Objective
Show pending-entry breakout signals, add breakout/follow-up quality filters, and implement Option 2 follow-up precedence.

## Starting evidence
- Git state: `ec5d5bcf7 docs: add phase 7 plan for pending-entry visibility and quality filters`
- `pipelines/long-term-breakout-screener` — `.venv\Scripts\python.exe -m pytest -q` (PASS)
  - `99 passed in 3.96s`
- `apps/long-term-breakout-screener` — `npm test` (PASS)
  - `67 pass`

## Scope / files changed so far
- `pipelines/long-term-breakout-screener/src/ltb_yfinance/analytics.py`
- `pipelines/long-term-breakout-screener/src/ltb_yfinance/dataset.py`
- `pipelines/long-term-breakout-screener/src/ltb_yfinance/parity.py`
- `pipelines/long-term-breakout-screener/src/ltb_yfinance/validation.py`
- `pipelines/long-term-breakout-screener/tests/test_analytics_and_overrides.py`

## Work log
- Confirmed Option 2: record both Case 1 and Case 2 separately if both occur.
- Added `followUpCase1*` and `followUpCase2*` fields to analytics model, dataset serialization, and parity required keys.
- Kept primary `followUp*` fields for backward compatibility (prefers Case 1, else Case 2).
- Added analytics test proving both case1 and case2 are recorded.
- Added null-safety/validation support for pending-entry-shaped fields (preparatory; pending-entry emission not yet enabled).

## Remaining work
- Emit pending-entry signals for last-bar breakouts (status PENDING_ENTRY) without breaking trade metrics; update fixture/retry/frontend expectations.
- Add frontend display for pending-entry signals in Weekly Breakouts/detail views.
- Add breakout/follow-up quality filters in relevant LTB views.
- Update frontend to show case1/case2 details separately where useful.
- Full tests/builds.

## Decisions / risks
- Pending-entry emission was prototyped but reverted in this phase because it rippled through 24 fixture/validation tests; needs a coordinated contract+fixture update.
- Primary `followUpType` remains case1 when both exist.

## End evidence
- Interim: `pipelines/long-term-breakout-screener` pytest `100 passed`.

## Exit gate
- Result: PENDING