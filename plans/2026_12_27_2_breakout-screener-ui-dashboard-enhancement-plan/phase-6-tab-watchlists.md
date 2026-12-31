# Phase 6 - Tab filters and compact watchlists

Date: 2026-12-28
Status: Complete

## Scope
- Weekly Breakouts: 12 week pills + dropdown only; compact 2-row watchlist.
- Breakout Analysis: year pills + From/To only; compact 2-row watchlist.
- Stocks: compact 2-row watchlist.
- Indices: compact 2-row watchlist.

## Prerequisites / isolation
- Phase 3 exit gate complete (and later phases compatible).

## Baseline evidence (start)
- `npm test` (apps/long-term-breakout-screener): PASS (58/58).

## Changes made
- `ThisWeekTab.jsx`: simplified filter area to recent 12 week pills + earlier-weeks dropdown only; compact 2-row watchlist (row1: name, market cap, breakout duration, return; row2: momentum/fundamentals at breakout).
- `FilterPanel.jsx`: simplified Breakout Analysis filters to year pills + From/To date range selectors only.
- `BreakoutAnalysisTab.jsx`: compact 2-row watchlist (row1: name, market cap, breakout duration, return; row2: breakout date, momentum/fundamentals at breakout).
- `StocksTab.jsx`: compact 2-row watchlist (row1: name, market cap, total breakouts count; row2: current momentum/fundamentals scores).
- `IndicesTab.jsx`: compact 2-row watchlist (row1: index name, total breakouts count; row2: current momentum/fundamentals scores).
- `App.css`: compact watchlist row styles.

## Validation / evidence (end)
- `npm test`: PASS (58/58).
- `npm run build`: PASS.
- No browser automation smoke in CLI.

## Exit gate
- [x] All four tabs match requested filter/watchlist compact layouts.
- [x] Selection/loading/empty/error behavior preserved (existing state/loader paths unchanged).
- [x] Tests/build pass.
- [x] Plan docs not committed.
- [x] Phase code changes committed and pushed (`6b2d4e984`).
