# Phase 2 — Shared Shell and Theme Foundation

## Status
- State: Complete
- Start: 2026-03-13
- End: 2026-03-13

## Starting evidence
- Baseline (Phase 1, same session, no intervening code changes): NHB tests 15/15 pass, build pass; LTB tests 66/66 pass, build pass; common-screener-components tests 31/31 pass.

## Scope
- `shared/ui/site-shell.js`
- `shared/theme/tokens.css`

## Changes made
- Shell menu toggle is now icon-only (removed visible "Menu" text) with accessible `aria-label`/`title` updated by viewport/collapse state.
- Top bar title now shows only the current page name (fallback to site name when no page title).
- Compact shell styling: reduced topbar height/padding, compact icon button, tighter sidebar/nav spacing, reduced content padding.
- Theme base font size slightly compacted (`0.875rem`) for dashboard density; trailing blank lines removed from tokens file.

## Manual verification (expected / to smoke-check in browser)
- Sidebar toggle works on desktop (collapse/expand) and mobile (open/close).
- Top bar shows page name only.
- Active nav highlighting unchanged (route-based).
- NHB/LTB metadata slots still render.

## End evidence
- `apps/nhb-residex-comparison`: `npm run build` PASS (chunk-size warning pre-existing).
- `apps/long-term-breakout-screener`: `npm run build` PASS (chunk-size warning pre-existing).
- No test changes required (shell/theme has no automated tests).

## Exit gate
- PASS (shared shell/theme updated; builds pass). No plan/phase docs committed.
