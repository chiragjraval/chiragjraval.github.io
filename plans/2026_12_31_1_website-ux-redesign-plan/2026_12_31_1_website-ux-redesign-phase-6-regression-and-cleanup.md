# Phase 6 — Cross-App Regression, Accessibility, and Cleanup

## Status
- State: Complete (automated checks pass; manual browser/device smoke-check recommended)
- Start: 2026-03-13
- End: 2026-03-13

## Final evidence
- `apps/nhb-residex-comparison`: `npm test` PASS (15/15), `npm run build` PASS (earlier in phase 4 and after shared changes).
- `apps/long-term-breakout-screener`: `npm test` PASS (66/66), `npm run build` PASS (phase 5).
- `apps/common-screener-components`: `npm test` PASS (31/31).

## Cross-app checks
- Shared shell: icon-only nav toggle with accessible labels, page-name-only title, active nav unchanged.
- Home/FDL: compact registry layouts, links preserved.
- NHB: 38/62 layout, no toolbar/selected-values line, controls full-width, return analysis fills remaining height.
- LTB: compact no-scroll workspace, rail/filter collapse, 20/80 split, simplified detail header, implicit chart controls.

## Residual/manual checks recommended
- Browser smoke-check desktop/mobile for Home, FDL, NHB, LTB.
- Verify no page-level vertical scrollbar on NHB/LTB desktop at common viewport heights.
- Verify chart interactions (hover/selection/range) and LTB tab/detail tab behavior in browser.
- Verify NHB chart resize after layout change.

## Commits
- `be13ee69b` refactor(shell): compact icon-only shell for redesign
- `41315df57` refactor(pages): redesign home and lab to compact registry layout
- `d68907502` refactor(nhb): apply compact dashboard layout redesign
- `84afed073` refactor(ltb): apply compact workspace redesign

## Exit gate
- PASS for automated checks; manual browser smoke-check still recommended. No plan/phase docs committed.
