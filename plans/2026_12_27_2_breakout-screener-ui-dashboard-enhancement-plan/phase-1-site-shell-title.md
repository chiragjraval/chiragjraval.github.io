# Phase 1 - Site shell title API + static pages

Date: 2026-12-27
Status: Complete

## Scope

- Extend `fdl-site-shell` to support dynamic left title and a right-aligned page-provided meta slot.
- Update static pages using the shell to provide page titles.
- Review other existing pages for title consistency (ST-04).
- No breakout screener React app behavior changes in this phase.

## Prerequisites / isolation

- Phase 0 exit gate complete (plan + baseline recorded).
- Git working tree clean at phase start.
- Scope limited to shared shell + static shell pages.

## Baseline evidence (start of phase)

- `npm test` (`apps/long-term-breakout-screener/`): PASS (58/58, 0 fail, ~178ms).
- `node --check shared/ui/site-shell.js`: PASS.
- `node --check shared/config/site.js`: PASS.

## Changes made

### Shared shell (`shared/ui/site-shell.js`)
- Added dynamic topbar title via `page-title` attribute/property:
  - no `page-title` => `Chirag Raval`
  - with `page-title="X"` => `Chirag Raval - X`
- Added `observedAttributes`/`attributeChangedCallback` so title updates if attribute changes.
- Added right-aligned topbar meta area using named slot `topbar-right`.
- Added `slotchange` handling to hide the right meta container when no content is slotted (avoids empty spacing/wrapping on pages without meta).
- Preserved existing menu/sidebar/nav behavior, active-path selection, collapse persistence, and mobile menu behavior.
- Responsive adjustment: on small screens topbar can wrap; right meta moves to a full-width second row only when slotted content exists.

### Static pages (shell users)
- `public/index.html`: added `page-title="Home"`.
- `public/financial-data-lab/index.html`: added `page-title="Financial Data Lab"`.

### Other existing pages reviewed (ST-04)
- `public/stock-screeners/index.html` (redirect): no shell; kept redirect/title as-is.
- `public/daily_custom_stock_screener/index.html` (redirect): no shell; kept redirect/title as-is.
- `public/daily_custom_stock_screener/stock-screeners/index.html` (redirect): no shell; kept redirect/title as-is.
- `apps/long-term-breakout-screener/index.html`: React app (no shell yet) — to be integrated in Phase 2 per plan.
- `apps/nhb-residex-comparison/index.html`: React app (no shell) — noted for consistency follow-up when app chrome is touched; no functional change this phase.

## Validation / evidence (end of phase)

- `node --check shared/ui/site-shell.js`: PASS.
- `npm run build` (`apps/long-term-breakout-screener/`): PASS (vite build succeeded).
- Smoke check: manual/code-level review of shell markup/CSS/JS paths (no browser automation available in CLI). Confirmed slot is hidden when empty and static pages pass `page-title` attributes.
- Known limitation: no automated browser DOM test for the web component; visual mobile wrap behavior should be confirmed during Phase 2/7 smoke.

## Files changed (tracked)

- `shared/ui/site-shell.js`
- `public/index.html`
- `public/financial-data-lab/index.html`
- `plans/2026_12_27_1_breakout-screener-ui-dashboard-enhancement-plan/2026_12_27_1_breakout-screener-ui-dashboard-enhancement-execution-plan.md` (local ignored plan doc updated; not committed)
- `plans/2026_12_27_1_breakout-screener-ui-dashboard-enhancement-plan/phase-1-site-shell-title.md` (local ignored plan doc; not committed)

## Exit gate

- [x] Shell supports dynamic left title and right-side meta area without breaking nav.
- [x] Static shell pages show correct per-page titles.
- [x] No regressions to shell navigation observed in code review/syntax checks; evidence recorded.
- [x] Plan docs not committed.
- [x] Phase code changes committed and pushed (see commit in git log). 

## Notes

- The topbar meta slot is generic; Phase 2 will use it for breakout screener As of/Refreshed/Benchmark/Source.
- When meta wraps on small screens, the shell topbar grows taller than the fixed `--shell-topbar-height`; sidebar/backdrop offset uses the fixed variable (pre-existing pattern). Acceptable for now; revisit if it becomes visible in Phase 2 smoke.
