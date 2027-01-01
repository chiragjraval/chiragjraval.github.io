# Phase 2 — Execution Timing Refactor (Next-Week Open)

## Status
- State: Complete
- Start: 2026-03-14
- End: 2026-03-14

## Objective
Change breakout entry/exit execution to use the next weekly candle open after the signal condition is met.

## Starting evidence
- Git state: `57ee5c41b docs: mark phase 1 breakout plan checklist complete` (clean before Phase 2 code changes)
- `pipelines/long-term-breakout-screener` — `.venv\Scripts\python.exe -m pytest -q` (PASS, start baseline)
  - `92 passed in 4.37s`
- `apps/long-term-breakout-screener` — `npm test` (PASS, start baseline)
  - `67 tests, 67 pass, 0 fail`

## Scope / files changed
- `pipelines/long-term-breakout-screener/src/ltb_yfinance/analytics.py`
- `pipelines/long-term-breakout-screener/src/ltb_yfinance/dataset.py`
- `pipelines/long-term-breakout-screener/src/ltb_yfinance/parity.py` (entryDate contract key)
- `pipelines/long-term-breakout-screener/tests/test_analytics_and_overrides.py`
- `pipelines/long-term-breakout-screener/tests/test_pipeline_fixture_and_retry.py`

## Work log
- Added `open` to `IndicatorRow` and plumbed optional `opens` through `compute_indicator_series`; dataset now passes weekly bar opens.
- Refactored `analyze_breakouts`:
  - entry executes at `breakout_index + 1` open (`entryDate` = next-week date, `entryPrice` = next-week open)
  - exit signal remains close-below-Supertrend; exit executes at `exit_signal_index + 1` open when available
  - if entry cannot execute (no next bar / invalid open), event is skipped
  - if exit signal exists but next open unavailable, trade remains OPEN/pending (current mark-to-market fallback retained; finalize in Phase 4)
  - open trades with no exit signal keep as-of/latest-close mark-to-market (compatibility)
- Added `entryDate` to breakout event model/serialization; made exit fields nullable-safe in serialization.
- Updated parity required breakout keys to include `entryDate`.
- Updated analytics/override tests for next-week-open semantics and added boundary tests:
  - no entry when breakout signal is on last bar
  - exit signal on last bar keeps trade OPEN/pending execution
- Updated fixture/retry/parity-affected pipeline tests for next-week-open contract (last-bar breakouts no longer executable).

## Decisions / risks
- `entryDate` added (signal date remains `breakoutDate`).
- Open trades with no exit signal still use as-of/latest-close mark-to-market; executed exits use next-week open as required.
- Pending-exit (exit signal on last bar, no next open) currently falls back to OPEN mark-to-market; explicit contract decision remains for Phase 4.
- Fixture expectations changed because some fixture breakouts occurred on the last bar and are no longer executable.

## End evidence
- `pipelines/long-term-breakout-screener` — `.venv\Scripts\python.exe -m pytest -q` (PASS)
  - `94 passed in 3.72s`
- Targeted analytics suite: `18 passed` (`test_analytics_and_overrides.py`).
- No frontend code changes in this phase.

## Exit gate
- Result: PASS
- Notes: Next-week-open entry/exit timing implemented and covered by pipeline tests, including no-next-bar entry and exit-signal-on-last-bar boundary cases. Pending-exit representation remains an explicit Phase 4 contract decision.