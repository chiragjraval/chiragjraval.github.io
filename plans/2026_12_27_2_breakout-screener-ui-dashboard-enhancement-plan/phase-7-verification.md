# Phase 7 - Verification and release hygiene

Date: 2026-12-28
Status: Complete

## Scope
- Full verification, smoke checks, confirm no plan docs committed, final plan/status update.

## Prerequisites / isolation
- Phases 1-6 complete.

## Baseline evidence (start)
- `npm test` (apps/long-term-breakout-screener): PASS (58/58).

## Validation / evidence
- `npm test` (apps/long-term-breakout-screener): PASS (58/58).
- `npm run build` (apps/long-term-breakout-screener): PASS.
- `npm test` (apps/nhb-residex-comparison): PASS (11/11).
- `npm run build` (apps/nhb-residex-comparison): PASS.
- Code-level smoke confirmed key scenarios present:
  - Site shell dynamic title + right meta slot; static pages pass `page-title`.
  - LTB uses shell title/meta; mapping warning top; About data bottom-left.
  - Shared filter bar has required groups/custom >= inputs; scale moved to chart controls.
  - Stock detail: screener link name + info tooltip, no breakout-this-week, chart controls row, range dual-slider, notes at end.
  - Charts: darker unbroken peak, height alignment, volume bar width logic, hovered-column tooltip with synced date.
  - Tabs: weekly (12 pills+dropdown), analysis (year pills+From/To), compact 2-row watchlists for all 4 tabs.
- `git status --short`: clean (no plan docs staged/committed).
- Commit history shows phase commits pushed on `main`.

## Exit gate
- [x] All required checks pass and smoke scenarios are recorded.
- [x] No plan docs committed.
- [x] Final implementation changes committed and pushed.
- [x] No commit/push needed in this phase (no tracked code changes).

## Notes
- No browser automation in CLI; manual visual QA recommended for responsive layout, tooltip feel, and chart alignment on real data.
- Extra scoped fix applied before Phase 3: NHB Residex title/meta shell integration (`0f1714bc7`).
- Post-start requirement change applied: About Data moved to bottom-left (`2a38db7ed`); requirement/plan docs updated locally.
