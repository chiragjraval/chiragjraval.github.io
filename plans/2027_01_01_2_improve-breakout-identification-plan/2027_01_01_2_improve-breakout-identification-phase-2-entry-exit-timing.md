# Phase 2 — Execution Timing Refactor (Next-Week Open)

## Status
- State: In progress (core timing refactor implemented; fixture/parity tests still need contract updates)
- Start: 2026-03-14
- End: TBD

## Objective
Change breakout entry/exit execution to use the next weekly candle open after the signal condition is met.

## Starting evidence
- Git state: `57ee5c41b docs: mark phase 1 breakout plan checklist complete` (clean before Phase 2 code changes)
- `pipelines/long-term-breakout-screener` — `.venv\Scripts\python.exe -m pytest -q` (PASS, start baseline)
  - `92 passed in 4.37s`
- `apps/long-term-breakout-screener` — `npm test` (PASS, start baseline)
  - `67 tests, 67 pass, 0 fail`

## Scope / files changed so far
- `pipelines/long-term-breakout-screener/src/ltb_yfinance/analytics.py`
- `pipelines/long-term-breakout-screener/src/ltb_yfinance/dataset.py`
- `pipelines/long-term-breakout-screener/tests/test_analytics_and_overrides.py`
- `pipelines/long-term-breakout-screener/tests/test_pipeline_fixture_and_retry.py` (partial assertion updates)

## Work log
- Added `open` to `IndicatorRow` and plumbed optional `opens` through `compute_indicator_series`; dataset now passes weekly bar opens.
- Refactored `analyze_breakouts`:
  - entry executes at `breakout_index + 1` open (`entryDate` = next-week date, `entryPrice` = next-week open)
  - exit signal remains close-below-Supertrend; exit executes at `exit_signal_index + 1` open when available
  - if entry cannot execute (no next bar / invalid open), event is skipped
  - if exit signal exists but next open unavailable, trade remains OPEN/pending (currently keeps as-of mark-to-market exitDate/exitPrice for compatibility; to be finalized)
  - open trades with no exit signal keep as-of/latest-close mark-to-market (existing display compatibility)
- Added `entryDate` to breakout event model/serialization; made exit fields nullable-safe in serialization.
- Updated analytics/override tests for next-week-open semantics (5 tests rewritten).
- Partially updated fixture contract test expectations for skipped last-bar non-executable breakouts.

## Decisions / risks
- Entry-date field added (`entryDate`) in addition to existing `breakoutDate` (signal date) for clarity.
- Open trades (no exit signal) still use as-of/latest-close mark-to-market to avoid frontend/metric regression; executed exits use next-week open as required.
- Pending-exit case (exit signal on last bar, no next open) currently falls back to OPEN mark-to-market; needs explicit product/contract decision in Phase 4.
- Fixture/parity tests still fail because they encode old close-based timing and old fixture values; they must be updated/regenerated as part of completing Phase 2/Phase 4 contract work.

## End evidence (interim)
- `pipelines/long-term-breakout-screener` — `.venv\Scripts\python.exe -m pytest -q` (FAIL, interim)
  - `9 failed, 83 passed in 3.94s`
  - Passing includes all 16 `test_analytics_and_overrides.py` tests.
  - Remaining failures: `tests/test_parity.py` (5) and `tests/test_pipeline_fixture_and_retry.py` (4) due contract/timing expectation updates still pending.
- `apps/long-term-breakout-screener` tests not rerun after pipeline-only code changes (no frontend changes in this phase so far).

## Exit gate
- Result: PENDING
- Notes: Core next-week-open timing is implemented in analytics; analytics unit tests pass. Phase cannot close until fixture/parity/contract tests are updated for the new timing and boundary cases are fully covered.