# Phase 5 — Migrate NHB Comparison Charts and Selection Interactions

## Status
- Phase: 5
- Date: 2026-12-29
- Starting git state: clean after Phase 4 commit `afcd87084` (plus one uncommitted leftover group-prop fix in LTB price chart to be included).

## Starting evidence
- NHB: `npm test` PASS (15/0), `npm run build` PASS.
- common-screener-components: `npm test` PASS (31/0).

## Scope implemented
- Migrated `MultiPaneChart.jsx` to ECharts (3 grids/panes, synced hover tooltip, point click selection, range selection mark area, pane visibility/focus controls).
- Migrated `RawSeriesChart.jsx`, `RebasedSeriesChart.jsx`, `RelativeSeriesChart.jsx` to ECharts.
- Added basic mouse drag range selection on MultiPaneChart container (convertFromPixel).
- Removed unused Recharts-specific helpers: `ChartSelectionOverlay.jsx`, `useChartRangeInteraction.js`.
- Removed `recharts` dependency from NHB package.json/lockfile.

## Tests/build
- NHB `npm test`: PASS (15 pass, 0 fail).
- NHB `npm run build`: PASS (vite 7.3.8). Bundle larger due ECharts (index ~831 kB / gzip 279 kB).

## Limitations / risks
- Touch two-finger range selection not fully reimplemented (mouse drag + click selection implemented; touch behavior needs manual validation).
- Zoom/pan vs selection gesture coexistence is partially handled (dataZoom inside enabled; drag selects range) and needs browser validation.
- MultiPaneChart visuals/tooltip formatting simplified vs original custom SVG.
- Recharts removed; no remaining consumers confirmed.

## Exit gate
**PASS with limitations** (NHB charts use ECharts, tests/build pass, recharts removed; touch/drag interaction QA pending).
