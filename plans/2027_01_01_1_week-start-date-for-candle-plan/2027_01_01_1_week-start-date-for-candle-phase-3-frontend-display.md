# Phase 3 - LTB Frontend Display Wiring

## Scope
- Display `weekStartDate` (fallback `date`) for weekly chart labels/tooltips/axis pointers.
- Keep canonical `date` as category key and for lookups/matching/selection.

## Start evidence
- Baseline from Phase 1: `npm test` 67 passed, `npm run build` passed for `apps/long-term-breakout-screener`.
- Phase 2 backend contract emitted `weekStartDate` (schema v2) with canonical Friday `date` preserved.

## Changes
- `apps/long-term-breakout-screener/src/utils/detailData.js`
  - Fixed `parseColumnar()` to preserve `weekStartDate` as string date (bug found during UI validation: it was coerced to number -> null).
- `apps/long-term-breakout-screener/src/utils/stockChartData.js`
  - Added `getRowDisplayDate(row, duration)` (`weekStartDate || date`, daily uses `date`).
- `apps/long-term-breakout-screener/src/utils/stockPriceChartOptions.js`
  - Weekly tooltip/axis label/axis pointer display uses `weekStartDate` (fallback `date`) via canonical-date map; series keys/lookups remain canonical `date`.
- `apps/long-term-breakout-screener/src/components/charts/IndexPriceMomentumChart.jsx`
  - Weekly labels/tooltips/axis pointer display `weekStartDate` fallback; canonical date key unchanged.
- `apps/long-term-breakout-screener/src/components/charts/StockMomentumChart.jsx`
  - Weekly labels/tooltips/axis pointer display `weekStartDate` fallback; daily unchanged; canonical date key unchanged.

## UI validation (headless browser)
- Started Vite dev server (`127.0.0.1:4176`) and validated with Playwright (system Chrome, headless).
- Patched local public test JSON (gitignored) to include `weekStartDate` for validation (predev overwrites public test data on restart; reapplied after restart).
- Confirmed parsed row from `/ltb-data/yfinance/test/details/stocks/100.json` contains `weekStartDate: '2026-02-10'` for canonical `date: '2026-02-13'`.
- Confirmed stock chart tooltips show display date `10-Feb-2026` (weekStartDate) instead of canonical `13-Feb-2026` for price/volume/momentum tooltip panes.
- Fallback behavior preserved by code path (`weekStartDate || date`); old data without field continues to display canonical date.

## End evidence
- `apps/long-term-breakout-screener` `npm test`: **67 passed, 0 failed**.
- `apps/long-term-breakout-screener` `npm run build`: **passed** (existing chunk-size warning only).

## Exit gate
PASS. Weekly charts display first-trading-day `weekStartDate` (with fallback) while canonical Friday `date` remains the internal key/alignment value.