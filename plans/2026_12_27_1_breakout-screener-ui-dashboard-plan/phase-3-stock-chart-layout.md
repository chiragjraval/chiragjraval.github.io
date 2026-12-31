# Phase 3 - Stock chart and fundamentals workspace

Date: 2026-12-27
Status: Complete

## Scope

- Recompose stock detail charts into a 2-column workspace inside the detail panel.
- Left (larger): price + volume (price ~80%, volume ~20%).
- Right: fundamentals (top) + momentum score (bottom), aligned with left chart heights.
- Preserve synced hover/zoom/data/controls.

## Baseline evidence (before changes)

- `npm test` (apps/long-term-breakout-screener): PASS (57/57).

## Implementation notes

- `StockPriceVolumeMomentumChart.jsx`: removed momentum pane and converted to 2-pane price/volume chart with 80/20 split; moved x-axis to volume pane; updated aria label/height.
- Added `charts/StockMomentumChart.jsx`: separate momentum score chart (0-100) for right-column bottom, synced via same SyncedChartGroup.
- `StockDetailPanel.jsx`: reorganized charts into `ltb-stock-chart-workspace` (2 columns: main price/volume, side fundamentals+momentum). Kept controls, legend, synced tooltip, data-quality notes, and breakout summary table.
- `FundamentalsChart.jsx`: adjusted height for alignment with price pane.
- `App.css`: added 2-column chart workspace styles (stacks on <=1100px).

## Changed files (tracked)

- `apps/long-term-breakout-screener/src/App.css`
- `apps/long-term-breakout-screener/src/components/StockDetailPanel.jsx`
- `apps/long-term-breakout-screener/src/components/charts/StockPriceVolumeMomentumChart.jsx`
- `apps/long-term-breakout-screener/src/components/charts/FundamentalsChart.jsx`
- `apps/long-term-breakout-screener/src/components/charts/StockMomentumChart.jsx` (new)

## Validation

- `npm test` (apps/long-term-breakout-screener): PASS (57/57).
- `npm run build` (apps/long-term-breakout-screener): PASS.

## Notes / limitations

- Tooltip remains a single combined tooltip (Phase 6 will split into column-specific tooltips).
- Height alignment is proportional (frame sizing) rather than pixel-perfect shared pane math across separate chart frames; visually aligned at default sizes.
- CLI session only; no browser screenshot.

## Exit gate

- [x] Stock details render price/volume and fundamentals/momentum columns at approved proportions/alignment.
- [x] Existing stock chart interactions/data/details still work; missing series handled by existing chart logic.
- [x] Tests/build pass.

## Closeout

- Plan/phase docs local only (ignored).
- Scoped implementation committed and pushed.
- Main plan checklist/progress log updated locally.
