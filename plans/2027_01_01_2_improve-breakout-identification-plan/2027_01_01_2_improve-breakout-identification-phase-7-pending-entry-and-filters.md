# Phase 7 — Pending-Entry Visibility and Quality Filters

## Status
- State: Completed
- Start: 2026-03-14
- End: 2026-03-14

## Objective
Show pending-entry breakout signals, add breakout/follow-up quality filters, and implement Option 2 follow-up precedence.

## Starting evidence
- Git state: `585182455 feat(ltb): record both follow-up case1/case2 (phase 7 WIP)` (pushed to `origin/main`)
- `pipelines/long-term-breakout-screener` — `.venv\Scripts\python.exe -m pytest -q` (PASS)
  - `100 passed in 3.80s`
- `apps/long-term-breakout-screener` — `npm test` (PASS)
  - `67 pass` / `0 fail` (`duration_ms 580.2526`)

## Scope / files changed
- `pipelines/long-term-breakout-screener/src/ltb_yfinance/analytics.py`
- `pipelines/long-term-breakout-screener/src/ltb_yfinance/validation.py`
- `pipelines/long-term-breakout-screener/tests/test_analytics_and_overrides.py`
- `pipelines/long-term-breakout-screener/tests/test_pipeline_fixture_and_retry.py`
- `apps/common-screener-components/src/components/StatusBadge.jsx`
- `apps/common-screener-components/src/components/badgeTone.js`
- `apps/long-term-breakout-screener/src/components/StockDetailPanel.jsx`
- `apps/long-term-breakout-screener/src/components/IndexDetailPanel.jsx`
- `apps/long-term-breakout-screener/src/components/SharedFilterPanel.jsx`
- `apps/long-term-breakout-screener/src/utils/breakoutFilters.js`
- `apps/long-term-breakout-screener/src/utils/breakoutFilters.test.js`
- plan docs in this folder

## Work log
- Confirmed Option 2: record both Case 1 and Case 2 separately if both occur (case1/case2 fields already in model/serialization/parity from WIP commit).
- Implemented pending-entry visibility end-to-end:
  - `analyze_breakouts` emits `PENDING_ENTRY` when breakout signal is on last bar (no next-week open). Entry/exit execution fields are null; signal remains visible.
  - Validation accepts `PENDING_ENTRY` with null entry/exit fields.
  - Fixture/contract tests updated for the new visible pending-signal semantics.
- Frontend:
  - `StatusBadge` renders `PENDING_ENTRY` as "Pending entry" (warning tone).
  - Stock/index detail breakout tables show separate `Case 1 (close>BO high)` and `Case 2 (pullback to peak)` columns.
  - Added shared quality filters (B/O candle, B/O volume, F/U candle, F/U volume: All/Strong/Non-strong) in `breakoutFilters.js` + `SharedFilterPanel`.
- Kept primary `followUp*` fields for backward compatibility (prefers Case 1, else Case 2).

## Decisions / risks
- Pending-entry signals are included in breakout lists/counts (visible) but are not counted as OPEN executed trades (`openTradeCount` still counts only OPEN). `analysisMetrics` open-trade series ignores them because status is not OPEN.
- Follow-up quality filter matches case1/case2 when present (Option 2); falls back to primary follow-up for legacy rows.
- Exit-at-next-open after supertrend-close-signal on last bar remains OPEN/pending (existing known limitation; not changed).

## End evidence
- `pipelines/long-term-breakout-screener` — `.venv\Scripts\python.exe -m pytest -q` (PASS)
  - `100 passed in 4.33s`
- `apps/long-term-breakout-screener` — `npm test` (PASS)
  - `fail 0`, `todo 0`
- `apps/long-term-breakout-screener` — `npm run build` (PASS)
  - `✓ built in 2.73s` (chunk-size warning pre-existing)

## Exit gate
- Result: PASS
