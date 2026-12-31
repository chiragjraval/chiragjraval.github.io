# Phase 3 - Shared filter bar redesign

Date: 2026-12-28
Status: Complete

## Scope
- Redesign top filter bar to label-above-control layout with vertical separators.
- Keep Price Source; remove Price Scale from top bar.
- Add Preset, Breakout type, Breakout duration, Momentum, Fundamentals filters with custom >= input.
- Update filter utils/tests as needed.

## Prerequisites / isolation
- Phase 2 exit gate complete.

## Baseline evidence (start)
- `npm test` (apps/long-term-breakout-screener): PASS (58/58, 0 fail).

## Changes made
- `src/components/SharedFilterPanel.jsx`:
  - Rebuilt as single-line filter bar with label-above-control groups separated by vertical borders.
  - Groups: Price Source (when toggle enabled), Preset, Breakout type, Breakout duration, Momentum Score, Fundamentals Score.
  - Presets: All / Chirag's Screener / Chirag's Filter.
  - Breakout type: All / ATH / Non-ATH.
  - Breakout duration: All / Long-Term / Short-Term + `>=` numeric input (min weeks).
  - Momentum/Fundamentals: All / Medium >=70 / High >=90 + `>=` numeric input.
  - Removed Price Scale from top bar (planned move to chart controls in Phase 4).
  - Removed "More filters" slider panel and Reset button (presets/custom inputs cover behavior).
- `src/App.jsx`: stopped passing priceScaleMode props to SharedFilterPanel.
- `src/App.css`: added filter bar/group/separator/inline-threshold styles.

## Validation / evidence (end)
- `npm test`: PASS (58/58).
- `npm run build`: PASS.
- No util changes required; existing breakoutFilters tests cover normalization/presets/custom thresholds.

## Exit gate
- [x] Filter bar matches required structure and options.
- [x] Custom >= inputs work via existing normalization/update utils.
- [x] All tabs respect shared filters consistently (state/consumers unchanged).
- [x] Tests/build pass.
- [x] Plan docs not committed.
- [x] Phase code changes committed and pushed (`8da6d5990`).

## Notes
- Price Scale is temporarily absent from top bar until Phase 4 moves it into chart controls (per plan sequencing).
- No browser automation smoke in CLI; verify one-line layout on target desktop width during Phase 7.
