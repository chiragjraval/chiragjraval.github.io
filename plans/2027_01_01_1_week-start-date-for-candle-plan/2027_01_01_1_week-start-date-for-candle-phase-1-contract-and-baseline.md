# Phase 1 - Contract & Baseline Mapping

## Scope
- Confirm canonical `date` vs display `weekStartDate` contract.
- Capture baseline test/build evidence.
- Map backend/frontend touchpoints and compatibility rule.

## Start evidence (captured before code changes)

- Git state: `ab0463304` on `main`, clean tracked working tree except untracked plan folder `plans/2027_01_01_1_week-start-date-for-candle-plan/` (plan docs, not for commit).
- `pipelines/yfinance-screener-data` (`python -m pytest -q`, temp venv): **6 passed**.
- `pipelines/long-term-breakout-screener` (`python -m pytest -q`, temp venv): **92 passed**.
- `apps/long-term-breakout-screener` (`npm test`): **67 passed, 0 failed**.
- `apps/long-term-breakout-screener` (`npm run build`): **built successfully** (existing chunk-size warning only).

## Contract (confirmed)

- `date` = canonical Friday week stamp. Used for weekly bucket identity (`week_stamp_friday`), alignment (`dataset.py` benchmark_dates_by_week), cutoff/asOfWeek (`completed_week_cutoff` / `asOfWeek`), indicator/momentum joins, breakout matching, and frontend row identity/lookups. **No semantic change.**
- `weekStartDate` = first actual trading day present in the aggregated weekly bucket (holiday-safe). Source in yfinance aggregation: `bars[0].date` after sorting bucket bars ascending. **Display-only field.**
- Frontend fallback: when `weekStartDate` is missing, display uses `date` (compatibility for old cached/prod data).

## Touchpoints

### Backend (shared yfinance-screener-data)
- `src/yfinance_screener_data/models.py`
  - `WeeklyBar`: add `week_start_date: date` (or equivalent) field + validation.
  - `IndexWeeklyPoint` (and/or index weekly model): add week start display date.
- `src/yfinance_screener_data/yfinance_client.py`
  - `aggregate_weekly_bars()`: keep Friday grouping key; emit `week_start_date=bars[0].date`, keep `date=week_date` (Friday).
- `src/yfinance_screener_data/screener_client.py` / index source path
  - Preserve first actual trading day for each weekly index observation/bucket. Index points currently come from normalized weekly observations; confirm whether source already represents week-start or needs explicit capture.
- `src/yfinance_screener_data/dataset.py`
  - `STOCK_WEEKLY_COLUMNS`: add `weekStartDate`.
  - `_weekly_rows()`: emit `weekStartDate`.
  - `INDEX_WEEKLY_COLUMNS`: add `weekStartDate`.
  - `_index_weekly_rows()`: emit `weekStartDate`.
  - Keep alignment/filtering on canonical `date` (`week_stamp_friday`, `<= as_of_week`).
- `src/yfinance_screener_data/validation.py`
  - Update expected weekly columns/schema checks and version as needed.
- Tests/fixtures under `pipelines/yfinance-screener-data/tests`.

### Backend compatibility (LTB strategy pipeline)
- `pipelines/long-term-breakout-screener/src/ltb_yfinance/*`
  - Verify weekly rows are consumed by column name / tolerant parsing; analytics must continue to use canonical `date`.

### Frontend (LTB app)
- `apps/long-term-breakout-screener/src/utils/detailData.js` (generic columnar parse picks up field automatically).
- `apps/long-term-breakout-screener/src/utils/stockChartData.js` (add display-date helper; do not replace identity date).
- `apps/long-term-breakout-screener/src/utils/stockPriceChartOptions.js` (tooltip/axis/axis-pointer labels use display date; keys/lookups remain `date`).
- `apps/long-term-breakout-screener/src/components/charts/IndexPriceMomentumChart.jsx` (weekly labels).
- `apps/long-term-breakout-screener/src/components/charts/StockMomentumChart.jsx` (weekly labels; daily unchanged).
- Fixtures/tests in app and `data/long-term-breakout-screener/yfinance/test/*` as needed.

## Risks / decisions
- Do **not** replace canonical `date` with first trading day; cross-instrument alignment depends on shared Friday week stamp.
- Index source path needs care: first trading day must come from actual observation data, not calendar assumption.
- Schema bump/validation update required so bad outputs are caught.

## End evidence
- No code changes in Phase 1 (mapping/baseline only).
- Baseline evidence above is the phase evidence.

## Exit gate
PASS (no code commit needed). Contract/touchpoints mapped; baselines green.