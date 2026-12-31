# Phase 2 - Watchlist and selected-instrument workspace

Date: 2026-12-27
Status: Complete

## Scope

- Reusable watchlist/list-selection component.
- 20:80 dashboard split (watchlist left, detail right) across all four tabs.
- Stable selection behavior when filters change; explicit empty states; small-screen back-to-list affordance.

## Prerequisites / isolation

- Phase 1 exit gate complete.
- Baseline `npm test` captured before changes: PASS (57/57).

## Per-view watchlist columns (from existing summary/detail data)

- Weekly Breakouts: company name/code, breakout entry price, weeks-to-break, momentum score (from week row primary event). Detail: selected stock detail loader.
- Breakout Analysis: company name/code, breakout date, weeks-to-break, return %, status. Aggregate charts/filter panel remain above split; detail: selected breakout's stock detail loader.
- Stocks: company name/code, latest price, momentum score, breakout-this-week dot indicator.
- Indices: index name, latest price, momentum score, breakout-this-week dot indicator.

## Implementation notes

- Added `components/WatchlistPanel.jsx`: accessible selectable list (`role=listbox`/`option`, button rows, visible selected state, empty state, scrollable list).
- Refactored `ThisWeekTab.jsx`, `BreakoutAnalysisTab.jsx`, `StocksTab.jsx`, `IndicesTab.jsx` to use watchlist+detail split; preserved existing filters/sort meaning and data loaders.
- Selection stability: derived selected id keeps picked id when still present, otherwise falls back to first visible row (or empty state).
- Small screens: split stacks to one column; list height constrained; "Back to list" anchor shown.
- CSS: added `.ltb-dashboard-split` (1:4), watchlist styles, empty/back-to-list styles, responsive breakpoint at 1100px.

## Changed files (tracked)

- `apps/long-term-breakout-screener/src/App.css`
- `apps/long-term-breakout-screener/src/components/WatchlistPanel.jsx` (new)
- `apps/long-term-breakout-screener/src/components/ThisWeekTab.jsx`
- `apps/long-term-breakout-screener/src/components/BreakoutAnalysisTab.jsx`
- `apps/long-term-breakout-screener/src/components/StocksTab.jsx`
- `apps/long-term-breakout-screener/src/components/IndicesTab.jsx`

## Validation

- `npm test` (apps/long-term-breakout-screener): PASS (57/57).
- `npm run build` (apps/long-term-breakout-screener): PASS.

## Notes / limitations

- No React component test harness exists; selection fallback is deterministic in component logic. Existing util tests pass.
- `WeeklyBreakoutGrid.jsx` is now unused but left untouched (out of scope cleanup).
- CLI session: no browser screenshot; manual visual smoke recommended.

## Exit gate

- [x] Each of the four tabs displays the relevant entities in the watchlist and updates the right-hand selection without losing existing filter semantics.
- [x] Desktop layout follows approved width proportions (20:80 / 1:4); narrow screens provide usable list and detail access without horizontal page overflow (stacked + back-to-list).
- [x] Empty, loading, and error states remain explicit (watchlist empty states, detail loader loading/error retry preserved) and tests/build pass.

## Closeout

- Plan/phase docs local only (ignored).
- Scoped implementation committed and pushed.
- Main plan checklist/progress log updated locally.
