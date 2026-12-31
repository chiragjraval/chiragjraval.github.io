# Phase 1 - Compact dashboard shell and persistent navigation

Date: 2026-12-27
Status: Complete

## Scope

- Compact page identity/header hierarchy.
- Consolidated shared controls into a compact toolbar (source, price scale, presets, primary filter pills) with detailed sliders behind a "More filters" disclosure.
- Tabs placed immediately below toolbar with clear active state.
- Shell layout/CSS updates for compact spacing and overflow safety.
- No data/filter semantics changed.

## Prerequisites / isolation

- Phase 0 exit gate complete (user confirmed Section 4 decisions). Confirmed.
- Git worktree was clean before Phase 1 code changes.
- Baseline evidence captured before changes.

## Baseline evidence (before changes)

Commands run from `apps/long-term-breakout-screener/`:

- `npm test` -> PASS (57/57).
- (Build also validated after changes; baseline behavior unchanged since Phase 0.)

## Implementation notes

- `AppHeader.jsx`: replaced large hero header with compact identity row (eyebrow + smaller h1 + short subtitle) and compact metadata (as-of/refreshed/benchmark/source + "About data" disclosure). Mapping warning remains visible. Tabs remain directly after controls.
- `SharedFilterPanel.jsx`: refactored into compact toolbar. Always-visible controls: data source toggle (when enabled), price scale (Log/Linear), presets, Type/Duration/Momentum/Fundamentals group pills, More filters toggle, Reset. Detailed min-duration/momentum/fundamentals sliders moved into "More filters" disclosure (`aria-expanded`/`aria-controls`). Preserved existing callbacks/state semantics.
- `App.jsx`: passed data-source props into `SharedFilterPanel`; kept tab/state/data loading behavior unchanged.
- `App.css`: added compact shell styles (`ltb-heading-compact`, toolbar rows/labels/actions, compact more-filters panel, active-tab emphasis, responsive wrapping). Kept flex-wrap/min-width guards to avoid horizontal overflow.

## Changed files (tracked)

- `apps/long-term-breakout-screener/src/App.jsx`
- `apps/long-term-breakout-screener/src/App.css`
- `apps/long-term-breakout-screener/src/components/AppHeader.jsx`
- `apps/long-term-breakout-screener/src/components/SharedFilterPanel.jsx`

## Validation

- `npm test` (apps/long-term-breakout-screener): PASS (57/57).
- `npm run build` (apps/long-term-breakout-screener): PASS.
  - `build/index.html` 0.70 kB (gzip 0.40 kB)
  - `build/assets/index-ClvrWNCS.css` 268.32 kB (gzip 37.14 kB)
  - `build/assets/index-qYK_5yFv.js` 292.81 kB (gzip 89.67 kB)

## Observations / limitations

- No React component test harness exists in this app (tests are node util tests). Tab/toolbar semantics were preserved by keeping existing roles/aria attributes and callbacks; no new component tests added.
- Visual verification was code-level + successful production build in CLI session (no browser screenshot tool). Manual desktop/narrow visual check is still recommended during later phases/final smoke.
- "About data" full methodology remains available via disclosure; mapping warnings remain visible.

## Exit gate

- [x] All four tabs remain reachable and clearly selected; shared controls remain functional and persistent as before.
- [x] The page starts with compact identity, controls, and navigation in a useful initial viewport (hero intro removed; compact header/toolbar/tabs).
- [x] Warnings and source/freshness context remain available and legible.
- [x] App tests and production build pass; results recorded.

## Closeout

- Plan/phase docs remain local and uncommitted (ignored).
- Phase implementation committed and pushed (see git commit on branch).
- Main plan checklist/progress log updated locally.
