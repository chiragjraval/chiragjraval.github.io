# Phase 4 — Dataset Schema, Serialization, and Contract Propagation

## Status
- State: Complete
- Start: 2026-03-14
- End: 2026-03-14

## Objective
Propagate the new breakout timing/two-entry contract through dataset serialization, fixtures, and validation.

## Starting evidence
- Git state: `ada6191ff docs: record phase 3 breakout plan commit` (clean)
- `pipelines/long-term-breakout-screener` — `.venv\Scripts\python.exe -m pytest -q` (PASS)
  - `99 passed in 3.90s`

## Scope / files changed
- `pipelines/long-term-breakout-screener/src/ltb_yfinance/dataset.py`
- `pipelines/long-term-breakout-screener/src/ltb_yfinance/parity.py`
- `pipelines/long-term-breakout-screener/tests/` (fixture/parity/retry assertions updated in Phases 2-3)

## Work log
- Confirmed serialization now carries `entryDate` and breakout/follow-up quality fields in detail/summary/flat breakout payloads (implemented during Phases 2-3 to keep contract consistent).
- Confirmed parity required breakout keys include `entryDate` and all new quality-tag/percentage fields.
- Confirmed validation module does not hardcode-break on new breakout fields (no entryDate/quality-field-specific rejections).
- Fixture/parity/retry tests updated to the new next-week-open contract and pass.
- Index and stock breakout paths both use `analyze_breakouts` and shared serialization helpers.

## Decisions / risks
- Contract additions are additive fields (`entryDate`, breakout/follow-up quality fields). Existing consumers that ignore unknown fields remain safe; consumers that require strict schemas must be updated (frontend handled in Phase 5).
- Pending-exit representation (exit signal on last bar, no next open) currently remains OPEN with as-of mark-to-market fields; documented for Phase 5/6.
- Schema version was not bumped (fields are additive within existing schema v4); revisit if downstream requires explicit version bump.

## End evidence
- `pipelines/long-term-breakout-screener` — `.venv\Scripts\python.exe -m pytest -q` (PASS)
  - `99 passed in 3.90s`

## Exit gate
- Result: PASS
- Notes: Dataset contract includes next-week-open timing + quality tags and is covered by passing pipeline/parity/fixture tests. Frontend adaptation remains (Phase 5).