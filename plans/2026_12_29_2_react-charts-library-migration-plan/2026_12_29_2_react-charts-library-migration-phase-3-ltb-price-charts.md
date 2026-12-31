# Phase 3 — Migrate Long-Term Breakout Financial Price Charts

## Status
- Phase: 3
- Date: 2026-12-29
- Starting git state: clean after Phase 2 commit `df8f2ba39`.

## Starting evidence
- LTB: `npm test` PASS (63/0 after Phase 2). `npm run build` PASS.
- common-screener-components: `npm test` PASS (31/0).

## Scope implemented
- Migrated `StockPriceVolumeMomentumChart.jsx` to ECharts (custom option builder + `EChart` wrapper).
- Migrated `IndexPriceMomentumChart.jsx` to ECharts.
- Added `src/utils/stockPriceChartOptions.js` (pure option builder) and focused tests.
- Wired `StockDetailPanel.jsx` to pass range props to price chart.

## Behavior coverage
- Close line / simple candlesticks / volume-width candles (custom series) supported.
- Log/linear price scale supported (log guarded to positive domain).
- Volume bars in same chart (separate grid) + volume EMA line.
- Supertrend direction split lines, EMA50 H/L/C lines.
- Peak reference lines and breakout entry/exit markers with return labels.
- ECharts dataZoom inside enabled (wheel/pinch gesture support from ECharts) + external range controls remain.
- Tooltip/crosshair via ECharts axis trigger.

## Tests/build
- `apps/long-term-breakout-screener`: `npm test` PASS (66 pass, 0 fail).
- `apps/long-term-breakout-screener`: `npm run build` PASS (vite 7.3.8). Bundle larger due ECharts (index ~947 kB / gzip 313 kB) — noted for Phase 6 optimization.

## Limitations / risks
- Browser-level wheel/pinch/double-touch and hover interaction not interactively validated in this CLI session (ECharts dataZoom configured; manual browser QA required).
- Price-chart tooltip is ECharts-formatted (not the old custom React tooltip component) but includes key OHLC/volume/indicator values; full breakout-detail parity should be validated.
- External slider and internal wheel zoom are not bidirectionally synced (wheel zoom works in chart; slider remains source of truth on rerender).
- Index chart uses ECharts built-in tooltip; visual parity should be manually confirmed.

## Exit gate
**PASS with recorded limitations** (code/tests/build pass; browser interaction evidence pending manual validation).
