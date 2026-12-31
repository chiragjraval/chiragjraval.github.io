# Phase 6 — Cross-App Regression, Accessibility, Performance, and Final Cleanup

## Status
- Phase: 6
- Date: 2026-12-29
- Starting git state: clean after Phase 5 commit `47b6b9171`.

## Starting evidence
- LTB: `npm test` PASS (66/0), `npm run build` PASS.
- NHB: `npm test` PASS (15/0), `npm run build` PASS.
- common-screener-components: `npm test` PASS (31/0).

## Regression/cleanup actions
- Ran all targeted tests and production builds for both apps and common-screener-components.
- Confirmed no `recharts` imports remain in app source.
- Removed unused legacy chart files:
  - `apps/long-term-breakout-screener/src/components/charts/CandlestickSeries.jsx` (unused after ECharts migration)
  - `apps/nhb-residex-comparison/src/components/ChartFrame.jsx` (unused after ECharts migration)
- Fixed leftover migration mismatch: `IndexDetailPanel.jsx` still wrapped ECharts index chart in old `SyncedChartGroup`; removed stale SVG/SyncedChartGroup tooltip wiring.

## Final evidence
- LTB: `npm test` PASS (66 pass, 0 fail). `npm run build` PASS (vite 7.3.8).
- NHB: `npm test` PASS (15 pass, 0 fail). `npm run build` PASS (vite 7.3.8).
- common-screener-components: `npm test` PASS (31 pass, 0 fail).
- `git status --short`: clean after commit.

## Bundle/performance notes
- LTB bundle increased (index ~947 kB, gzip ~313 kB) due ECharts inclusion.
- NHB bundle increased (index ~831 kB, gzip ~279 kB) due ECharts inclusion.
- ECharts is imported via `echarts/core` with selective chart/component registration (`echartsBase.js`). Further optimization (lazy-loading chart modules/routes, tighter component registration) is possible but not applied in this migration.

## Browser/device validation (not fully automatable in CLI)
- Not interactively validated in this session: desktop wheel zoom feel, mobile pinch/double-touch, drag range selection on touch devices, cross-chart hover sync visual parity, tooltip content parity in browser.
- ECharts dataZoom (`inside`) configured for wheel/pinch; NHB drag selection implemented via mouse events; needs manual browser QA.

## Unresolved risks
- Some tooltip content/visual parity differs from old custom SVG tooltips (ECharts tooltips used).
- NHB touch two-finger range selection not fully reimplemented as original custom behavior.
- Analysis open-trades chart is simplified (yearly aggregated) and lacks prior custom highlight/tooltip detail.
- External range slider and internal ECharts wheel-zoom are not bidirectionally synced in LTB price chart.

## Exit gate
**PASS with documented limitations** (tests/builds pass, recharts removed, unused migration leftovers cleaned, code pushed). Browser interaction/visual parity QA remains required.
