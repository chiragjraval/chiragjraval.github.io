# Phase 5 — Long-Term Breakout Screener Layout Redesign

## Status
- State: Complete (core layout/interaction requirements implemented; browser smoke-check recommended)
- Start: 2026-03-13
- End: 2026-03-13

## Starting evidence
- Phase 1 baseline: LTB tests 66/66 pass, build pass; common-screener-components 31/31 pass.

## Scope
- `apps/long-term-breakout-screener/src/App.jsx`
- `apps/long-term-breakout-screener/src/App.css`
- `apps/long-term-breakout-screener/src/components/ThisWeekTab.jsx`
- `apps/long-term-breakout-screener/src/components/StocksTab.jsx`
- `apps/long-term-breakout-screener/src/components/IndicesTab.jsx`
- `apps/long-term-breakout-screener/src/components/StockDetailPanel.jsx`
- `apps/long-term-breakout-screener/src/components/IndexDetailPanel.jsx`
- `apps/long-term-breakout-screener/src/components/StockChartControls.jsx`

## Changes made
- Compact no-scroll workspace layout (desktop): fixed-height workspace, overflow-hidden chain, line-separated rail/main.
- Rail collapse fixed to remove collapsed rail from layout (`display:none`) to avoid page-level vertical scrollbar.
- Added Filters section collapse (Show/Hide) in rail.
- Weekly Breakouts: removed "Showing X stocks..." summary text; moved Earlier weeks dropdown after last week pill.
- Stocks/Indices: compact toolbar/result count, removed verbose summary lines.
- Watchlist/details split set to 20%/80%.
- Removed detail title and 4 stat pills from stock/index detail panels.
- Moved stock info icon into watchlist rows (ThisWeekTab) near company name.
- Removed labels above Price/Index chart control selections (implicit controls).
- Kept existing data loading/filtering/selection/chart logic intact.

## Notes / follow-up
- Breakout Analysis already had filters+summary/matching structure in codebase; visual compactness applied via CSS, but a browser pass should confirm it matches mockup exactly.
- Chart 60/20/20 and 80/20 proportional heights are enforced in mockup; real chart component internal DOM may need a small follow-up CSS tweak if any chart wrapper doesn't stretch.

## End evidence
- `apps/long-term-breakout-screener`: `npm test` PASS (66/66).
- `apps/long-term-breakout-screener`: `npm run build` PASS (chunk-size warning pre-existing).

## Exit gate
- PASS for automated checks and core mockup requirements implemented; manual browser smoke-check recommended.
