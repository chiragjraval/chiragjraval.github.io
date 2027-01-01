# Week Start Date for Weekly Candles - Execution Plan

## Objective

Show the correct weekly candle/point date in LTB charts as the **first actual trading day of that week** (holiday-safe), while preserving the existing backend canonical week identity (Friday week stamp) used for grouping, alignment, relative calculations, as-of-week logic, and breakout matching.

## Approved Scope

- **Requirements:** `plans/2027_01_01_1_week-start-date-for-candle-plan/2027_01_01_1_week-start-date-for-candle-requirements.md`
- **Shared yfinance data pipeline (primary):** `pipelines/yfinance-screener-data/src/yfinance_screener_data/`
- **LTB strategy pipeline (compatibility check):** `pipelines/long-term-breakout-screener/src/ltb_yfinance/`
- **LTB frontend charts:** `apps/long-term-breakout-screener/src/`
- **Test data/fixtures:** pipeline tests and `data/long-term-breakout-screener/*` / app fixtures as needed

Out of scope:
- Changing Friday-stamp week grouping/alignment semantics.
- Changing indicator/breakout business logic.
- Frontend calendar-week (Monday) guessing as final behavior.

## Current State (baseline understanding)

- `yfinance_client.aggregate_weekly_bars()` groups daily bars by `week_stamp_friday(bar.date)` and emits `WeeklyBar.date = week_date` (Friday stamp). The first trading day (`bars[0].date`) is available during aggregation but not emitted.
- `dataset.py` aligns stock weekly bars to benchmark weekly dates using Friday-stamp keys and stores weekly rows with canonical `date` columns (`STOCK_WEEKLY_COLUMNS`, `INDEX_WEEKLY_COLUMNS`).
- `timeutils.completed_week_cutoff()` / `asOfWeek` logic is Friday-stamp based.
- LTB frontend charts use `row.date` as x-axis key and for tooltip/lookup/matching. This is correct for identity/matching but currently displays end-of-week.

## Target Contract

- `date` (existing): canonical Friday week stamp / week identity. **Keep for grouping, joins, alignment, asOfWeek, analytics, and UI lookups/matching.**
- `weekStartDate` (new): first actual trading day in that aggregated week. **Use for weekly chart labels/tooltips/axis pointers only.**
- Fallback: if `weekStartDate` is missing, frontend displays `date`.

## Completion Rules

- Work in phase order. Each phase has a separate execution record in this folder and an exit gate.
- Capture actual start/end test/build evidence in the phase record. Re-run relevant baseline checks at phase start.
- Commit and push tracked application, test, and dependency/config/data-contract changes for each completed phase. Never include plan/phase documents in a commit. Do not force-push. If a phase has no tracked code changes, record that no code commit was needed.
- Update this plan's checkboxes only after the corresponding work and exit gate are complete. If commit/push cannot be completed, leave the phase blocked and record reason.
- Preserve unrelated working-tree changes.

## Phase 1 - Contract & Baseline Mapping

**Phase record:** `2027_01_01_1_week-start-date-for-candle-phase-1-contract-and-baseline.md`

### Start checklist

- [x] Capture starting evidence in the phase record: relevant pytest runs for `pipelines/yfinance-screener-data` and `pipelines/long-term-breakout-screener`, and `npm test`/`npm run build` for `apps/long-term-breakout-screener` (or targeted tests). Record exact commands/results.
- [x] Create the phase record above before changing code; include starting Git state and files in scope.

### Execution checklist

- [x] Confirm canonical `date` semantics remain Friday week stamp across grouping/alignment/asOfWeek/matching.
- [x] Confirm `weekStartDate` semantics: first actual trading day present in the aggregated weekly bucket (holiday-safe; not calendar Monday).
- [x] Map all backend touchpoints: `models.py` (WeeklyBar/Index weekly point), `yfinance_client.py` aggregation, `screener_client.py`/index weekly source path, `dataset.py` columns/rows/alignment, `validation.py`, fixtures/tests.
- [x] Map frontend touchpoints: `detailData.js` parsing expectations, `stockChartData.js` helpers, `stockPriceChartOptions.js`, `IndexPriceMomentumChart.jsx`, `StockMomentumChart.jsx`, and any weekly date display surfaces.
- [x] Define migration/compatibility rule (fallback to `date` when `weekStartDate` missing).

### Closeout checklist

- [x] Capture end-of-phase evidence and note differences from start.
- [x] Update this phase checklist and record exit-gate result.
- [x] Ensure plan/phase docs are not committed; commit/push tracked phase changes or record no code commit needed.

**Exit gate:** Contract and touchpoints are explicit; no ambiguity about canonical `date` vs display `weekStartDate`. (PASS — no code commit needed)

## Phase 2 - Backend Data Contract & Aggregation

**Phase record:** `2027_01_01_1_week-start-date-for-candle-phase-2-backend-contract.md`

### Start checklist

- [x] Capture starting pytest evidence for affected pipelines and record in phase record.
- [x] Create the phase record above with schema/field decisions and fixture impact.

### Execution checklist

- [x] Add `week_start_date` / `weekStartDate` to weekly bar model(s) (`WeeklyBar`, index weekly point/model as needed) with validation.
- [x] Update `aggregate_weekly_bars()` to emit first trading day of each bucket (`bars[0].date`) as `weekStartDate` while keeping Friday stamp as `date`.
- [x] Update index weekly aggregation/source path to emit first trading day per week bucket (holiday-safe actual observation date).
- [x] Update `dataset.py` weekly column schemas and row serialization for stocks/indices (`STOCK_WEEKLY_COLUMNS`, `INDEX_WEEKLY_COLUMNS`, row builders) to include `weekStartDate`.
- [x] Keep alignment/asOfWeek/cutoff logic based on canonical `date` (Friday stamp).
- [x] Update validation and schema/version as required.
- [x] Update/add backend tests for aggregation (Mon holiday case), row shape, and validation.

### Closeout checklist

- [x] Capture pytest/build evidence and sample output row showing both `date` (Friday) and `weekStartDate` (first trading day).
- [x] Update this phase checklist and record exit-gate result.
- [x] Ensure plan/phase docs are not committed; commit/push tracked phase changes.

**Exit gate:** Shared data output contains canonical `date` + holiday-safe `weekStartDate`; alignment/as-of-week behavior unchanged; tests pass. (PASS — commit `7d59524d7`, pushed)

## Phase 3 - LTB Frontend Display Wiring

**Phase record:** `2027_01_01_1_week-start-date-for-candle-phase-3-frontend-display.md`

### Start checklist

- [ ] Capture starting `npm test`/`npm run build` evidence for `apps/long-term-breakout-screener` in phase record.
- [ ] Create the phase record above with display/identity rules.

### Execution checklist

- [ ] Add helper(s) to resolve weekly display date: use `weekStartDate` when present, else fallback to `date`.
- [ ] Keep canonical `row.date` as chart/category identity key and for lookups/matching (breakouts, selection, active point, volume/weekly row lookup).
- [ ] Update `stockPriceChartOptions.js` to format tooltips/axis labels/axis-pointer labels using display date (weekly mode only).
- [ ] Update `IndexPriceMomentumChart.jsx` to format weekly tooltip/axis/pointer labels using display date.
- [ ] Update `StockMomentumChart.jsx` to format weekly tooltip/axis/pointer labels using display date (daily unchanged).
- [ ] Confirm no frontend Monday-guess logic is introduced.
- [ ] Update/add frontend tests/fixtures as needed for display fallback and non-regression of identity/matching.

### Closeout checklist

- [ ] Capture end-of-phase tests/builds and manual smoke evidence (weekly chart shows first trading day; daily unaffected).
- [ ] Update this phase checklist and record exit-gate result.
- [ ] Ensure plan/phase docs are not committed; commit/push tracked phase changes.

**Exit gate:** Weekly price/volume/momentum charts display `weekStartDate` (fallback-safe) with no regression to lookups/matching.

## Phase 4 - Fixtures, Compatibility, and Validation

**Phase record:** `2027_01_01_1_week-start-date-for-candle-phase-4-validation.md`

### Start checklist

- [ ] Capture starting evidence for affected pipeline/app checks in phase record.
- [ ] Create the phase record above with fixture/data-sample checklist.

### Execution checklist

- [ ] Update local/test fixtures (`data/long-term-breakout-screener/yfinance/test/*` and any required fixtures) to include `weekStartDate` where schema requires.
- [ ] Verify backward-compat fallback behavior against older rows lacking `weekStartDate` (if supported by contract decision).
- [ ] Run focused regression checks for LTB data loading, chart rendering, breakout marker matching, and detail-panel selection.
- [ ] Confirm no page-level regressions in weekly chart interactions (range, hover sync, zoom, tooltips).

### Closeout checklist

- [ ] Capture final test/build/manual evidence in phase record.
- [ ] Update this phase checklist and record exit-gate result.
- [ ] Ensure plan/phase docs are not committed; commit/push tracked phase changes.

**Exit gate:** End-to-end weekly display uses first trading day when available, canonical date logic remains intact, and tests/builds pass.
