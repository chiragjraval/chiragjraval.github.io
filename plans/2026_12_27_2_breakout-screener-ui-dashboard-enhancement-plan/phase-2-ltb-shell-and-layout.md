# Phase 2 - Breakout screener shell integration & page structure

Date: 2026-12-27
Status: Complete

## Scope
- Integrate breakout screener with `fdl-site-shell` page title + topbar-right meta.
- Move As of/Refreshed/Benchmark/Source to shell topbar right.
- Remove obsolete in-page header/title/metadata.
- Restructure top section: mapping warning left, About Data right; filters below; tabs below.

## Prerequisites / isolation
- Phase 1 exit gate complete.
- Working tree clean at start.

## Baseline evidence (start)
- `npm test` (apps/long-term-breakout-screener): PASS (58/58, 0 fail, ~158ms).

## Changes made
- `apps/long-term-breakout-screener/src/main.jsx`: set shell `page-title="Long-Term Breakout Screener"` and added `topbar-right` slot host (`#ltb-topbar-meta`).
- `apps/long-term-breakout-screener/src/App.jsx`:
  - Added `TopbarMeta` portal rendering summary metadata (As of, Refreshed, Benchmark, Source) into shell topbar-right slot.
  - Removed `AppHeader` usage and in-page title/eyebrow/description/metadata block.
  - Added top strip with mapping warning (left) and About Data (right).
  - Placed existing shared filter panel below top strip and tabs below filters.
  - Preserved tab semantics (`role=tablist/tab/tabpanel`, aria-selected/controls) and all data/filter state behavior.
- Deleted `apps/long-term-breakout-screener/src/components/AppHeader.jsx` (unused after restructure).
- `apps/long-term-breakout-screener/src/App.css`: added styles for topbar meta, top strip layout, controls block spacing, and responsive stacking.

## Validation / evidence (end)
- `npm test`: PASS (58/58).
- `npm run build`: PASS (vite build succeeded).
- Manual/code-level smoke: verified structure in code (meta portal target exists in main.jsx; mapping warning/about data split; filters then tabs then panel). No browser automation available in CLI.

## Exit gate
- [x] Breakout screener shows dynamic site title + right-side metadata in shell.
- [x] Old in-page header removed; mapping warning/about data/filter/tabs layout matches requirements.
- [x] Tests/build pass.
- [x] Plan docs not committed.
- [x] Phase code changes committed and pushed (`9eff6baeb`).

## Notes
- Filter bar visual redesign (label-above, vertical separators, new filters/custom >= inputs, price scale moved to charts) is intentionally deferred to Phase 3; Phase 2 placed existing controls in the required position.
- About Data keeps existing `<details>` behavior; open-panel positioning may need polish later if it overlaps on narrow widths.
