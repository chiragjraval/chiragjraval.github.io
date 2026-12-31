# Phase 4 - Detail panel and chart controls

Date: 2026-12-28
Status: Complete (with noted caveats)

## Scope
- Detail header: screener link on company name, info tooltip for description, remove breakout-this-week and separate links.
- Chart controls redesign (label-above + separators), defaults/behavior changes, move price scale here.
- Move price data quality notes to end of details.

## Prerequisites / isolation
- Phase 3 exit gate complete.

## Baseline evidence (start)
- `npm test` (apps/long-term-breakout-screener): PASS (58/58).

## Changes made
- `src/components/StockDetailPanel.jsx`:
  - Company name is now the Screener link (when available); added info icon with hover/focus tooltip for company description; removed separate description and "View on Screener.in" link.
  - Removed "Breakouts this week" section.
  - Moved price data quality notes to bottom of detail panel.
  - Wired new chart controls props (scale + range), added controlled range state (default 3Y or min available range).
  - Mapped "EMA 50 HLC" toggle to ema50High/ema50Close/ema50Low visibility keys together.
  - Hid SyncedChartGroup built-in range controls for stock chart and used compact external range control.
- `src/components/StockChartControls.jsx`: rebuilt controls row with label-above groups + vertical separators.
  - Duration: `D` / `W` (default Weekly).
  - Scale: Log / Linear (default Log), moved here.
  - Style: SVG-symbol options only; Volume Candle icon made thicker; default Volume Candle.
  - Indicators: `Supertrend` and `EMA 50 HLC` (both default on).
  - Range: 1Y/3Y/5Y/10Y/All + simple slider; no selected-date labels/reset.
- `src/components/IndexDetailPanel.jsx`: index name links to Screener; removed separate description/link block.
- `src/components/*Tab.jsx`, `src/App.jsx`: threaded `onPriceScaleChange` to detail loaders.
- `apps/common-screener-components/src/charts/SyncedChartGroup.jsx`: added controlled-range and `showRangeControls`/`compactRangeControls` props (backward compatible defaults).
- `src/App.css`: styles for chart control row, info tooltip, range slider, company link.

## Validation / evidence (end)
- `npm test`: PASS (58/58).
- `npm run build`: PASS.

## Exit gate
- [x] Detail header/controls match requirements for stock detail (main case).
- [x] No duplicate description/screener link/breakout-this-week section remains in stock/index detail headers.
- [x] Tests/build pass.
- [x] Plan docs not committed.
- [x] Phase code changes committed and pushed (`a157c9837`).

## Notes / caveats
- Index panel still uses SyncedChartGroup's built-in range UI (defaults to 3Y) rather than the new compact in-row range control; stock panel uses the new compact control. Can be unified in Phase 5/7 if needed.
- Actual volume bar thickness / chart height alignment / tooltip sync fixes are Phase 5.
- No browser automation smoke in CLI.
