# Phase 4 — Migrate Long-Term Breakout Fundamentals, Momentum, and Analysis Charts

## Status
- Phase: 4
- Date: 2026-12-29
- Starting git state: clean after Phase 3 commit `e7d39dd00`.

## Starting evidence
- LTB: `npm test` PASS (66/0), `npm run build` PASS.
- common-screener-components: `npm test` PASS (31/0).

## Scope implemented
- Migrated `FundamentalsChart.jsx` to ECharts (stacked revenue/net-profit bars + durability/score lines, dual axis, tooltip).
- Migrated `StockMomentumChart.jsx` to ECharts.
- Migrated `AnalysisAlignedCharts.jsx` to ECharts (stacked ATH/non-ATH counts, avg return vs benchmark, win rate, open trades; multi-grid synced axis pointer).
- Refactored `StockDetailPanel.jsx` to remove old SyncedChartGroup/custom SVG tooltip wiring; charts now use ECharts tooltips and shared ECharts group.

## Tests/build
- LTB `npm test`: PASS (66 pass, 0 fail).
- LTB `npm run build`: PASS (vite 7.3.8).
- common-screener-components `npm test`: PASS (31/0).

## Limitations / risks
- Cross-chart sync uses ECharts `connect` group; different axis/data shapes may limit perfect tooltip parity vs old custom SyncedChartGroup.
- Analysis chart simplified: open-trades shown as yearly aggregated values; selected-year highlighting and prior detailed custom tooltip not fully reproduced.
- Browser-level hover sync/tooltip parity not manually validated in this CLI session.

## Exit gate
**PASS with limitations** (migrated charts compile/tests pass; some visual/interaction parity requires browser QA).
