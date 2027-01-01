# Phase 4 — NHB Residex App Layout Redesign

## Status
- State: Complete (code + build/tests pass; manual browser smoke-check recommended)
- Start: 2026-03-13
- End: 2026-03-13

## Starting evidence
- Phase 1 baseline: NHB tests 15/15 pass, build pass.

## Scope
- `apps/nhb-residex-comparison/src/App.jsx`
- `apps/nhb-residex-comparison/src/App.css`
- `shared/ui/site-shell.js` (small follow-up: allow slotted page content to fill shell content height)

## Changes made
- Removed Point/range instruction toolbar and selected-values summary line.
- Controls made single-column/full-width; compact line-separated styling.
- Layout changed to 38% (left: controls + return analysis) / 62% (right: charts).
- Left column: controls auto-sized; return analysis fills remaining height with internal scroll.
- Right column: heading auto-sized; chart area fills remaining height; panes 33.33/33.33/33.34.
- Desktop no-page-scroll intent via full-height shell/content/app layout (`overflow:hidden`/`min-height:0` chain).
- Kept data loading, selection, return calculations, chart behavior/props intact.

## End evidence
- `apps/nhb-residex-comparison`: `npm test` PASS (15/15).
- `apps/nhb-residex-comparison`: `npm run build` PASS (chunk-size warning pre-existing).

## Exit gate
- PASS for automated checks; manual desktop/mobile smoke-check recommended.
