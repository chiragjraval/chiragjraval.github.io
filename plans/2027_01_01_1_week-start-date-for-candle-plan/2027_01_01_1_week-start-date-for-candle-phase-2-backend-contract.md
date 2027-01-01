# Phase 2 - Backend Data Contract & Aggregation

## Scope
- Add `weekStartDate` (first actual trading day in weekly bucket) to shared weekly data contract.
- Keep canonical `date` as Friday week stamp for grouping/alignment/asOfWeek/matching.

## Start evidence
- Baseline from Phase 1: yfinance-screener-data 6 passed, LTB pipeline 92 passed.
- Confirmed failing impact points before fixes: validation hardcoded index price column, LTB shared_input schemaVersion gate, LTB strategy_from_shared hardcoded index row indices.

## Changes
- `pipelines/yfinance-screener-data/src/yfinance_screener_data/models.py`
  - Added `week_start_date: date | None = None` to `WeeklyBar` and `IndexWeeklyPoint` with validation (must be date, <= canonical `date`).
- `pipelines/yfinance-screener-data/src/yfinance_screener_data/yfinance_client.py`
  - `aggregate_weekly_bars()`: emits `week_start_date=bars[0].date` (first actual trading day in bucket), keeps `date=week_date` (Friday stamp).
- `pipelines/yfinance-screener-data/src/yfinance_screener_data/screener_client.py`
  - Index weekly points now carry `week_start_date` (observation date; best available from weekly source).
- `pipelines/yfinance-screener-data/src/yfinance_screener_data/dataset.py`
  - Bumped `SCHEMA_VERSION` to 2.
  - Added `weekStartDate` to `STOCK_WEEKLY_COLUMNS` and `INDEX_WEEKLY_COLUMNS`.
  - `_weekly_rows()` emits `weekStartDate` from bar (fallback canonical date).
  - `_index_weekly_rows()` emits `weekStartDate` from point (fallback canonical date).
- `pipelines/yfinance-screener-data/src/yfinance_screener_data/validation.py`
  - Validates `weekStartDate` exists (via columns), is ISO date, and <= canonical date for stock/index weekly rows.
  - Index price validation updated to new column index (`price` now at index 2).
- `pipelines/yfinance-screener-data/tests/test_shared_pipeline_fixture.py`
  - Updated for schema v2 and asserts `weekStartDate` column/presence.
- `pipelines/long-term-breakout-screener/src/ltb_yfinance/shared_input.py`
  - Accepts shared schema versions `{1, 2}`.
- `pipelines/long-term-breakout-screener/src/ltb_yfinance/models.py`
  - Added `week_start_date` to `WeeklyBar` and `IndexWeeklyPoint` for compatibility.
- `pipelines/long-term-breakout-screener/src/ltb_yfinance/strategy_from_shared.py`
  - Index weekly parsing now column-name based (supports `weekStartDate` and old layout).
  - Stock weekly parsing passes `weekStartDate` when present.
- `.github/workflows/deploy.yml`
  - Shared screener manifest/universe/quality validation expects schemaVersion 2.

## End evidence
- `pipelines/yfinance-screener-data` pytest: **6 passed**.
- `pipelines/long-term-breakout-screener` pytest: **92 passed** (after fixes; 1 failing test during integration fixed by shared_input/strategy_from_shared updates).

## Exit gate
PASS. Contract emitted by backend (`date` canonical Friday stamp + `weekStartDate` first trading day) with validation and workflow updated. No plan docs committed.