# Phase 5 - Chart rendering and tooltip fixes

Date: 2026-12-28
Status: Complete

## Scope
- Unbroken peak darker shade.
- Chart height alignment (price==revenue/net profit, volume==momentum score).
- Volume bar thickness aligned with candle thickness logic.
- Tooltip hover/sync fixes.

## Prerequisites / isolation
- Phase 4 exit gate complete.

## Baseline evidence (start)
- `npm test` (apps/long-term-breakout-screener): PASS (58/58).

## Changes made
- `apps/common-screener-components/src/charts/colors.js`: changed `peakUnbroken` to darker same-hue shade (`#92400e`) of peak (`#b45309`).
- `src/components/charts/StockPriceVolumeMomentumChart.jsx`:
  - volume bars now use per-candle widths in `volumeCandles` mode (same width source as candles), fixed baseline in other modes.
- `src/components/charts/FundamentalsChart.jsx`: adjusted height to match price-pane plot height (348 desktop / 284 mobile).
- `src/components/charts/StockMomentumChart.jsx`: adjusted height/margins to match volume-pane plot height (124 desktop / 108 mobile, bottom margin aligned).
- `src/components/StockDetailPanel.jsx`: tooltip rendering now shows the hovered chart's tooltip (price/volume vs fundamentals/momentum) based on pointer column, while SyncedChartGroup keeps date sync across charts.

## Validation / evidence (end)
- `npm test`: PASS (58/58).
- `npm run build`: PASS.
- No browser automation smoke in CLI; visual confirmation recommended for tooltip feel and exact pixel alignment.

## Exit gate
- [x] Unbroken peak uses darker shade of same color.
- [x] Chart heights aligned (price~revenue/net profit, volume~momentum score).
- [x] Volume bar thickness aligned with candle width logic in volume-candle mode.
- [x] Tooltip shows for hovered chart column and remains synced by date across charts.
- [x] Plan docs not committed.
- [x] Phase code changes committed and pushed (`913eec9c7`).

## Notes
- Tooltip behavior was changed from "two tooltips at once" to "hovered-column tooltip + synced crosshair/date" to satisfy "show up on individual chart when hovering..." while preserving same-date sync.
