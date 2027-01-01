# Phase 1 — Baseline, Mockup Freeze, and Implementation Mapping

## Status
- State: Complete (mapping/baseline recorded; no application code changes)
- Start: 2026-03-13
- End: 2026-03-13

## Starting Git state
- Branch/HEAD: `b7960dc4d chore: remove legacy stock-screener redirects`
- Working tree before phase: clean except untracked plan folder `plans/2026_12_31_1_website-ux-redesign-plan/` (plan docs; must not be committed).

## Baseline evidence (captured before code changes)

### Tests
- `apps/nhb-residex-comparison` — `npm test` (PASS)
  - 15 tests, 15 pass, 0 fail (duration ~1.48s)
- `apps/long-term-breakout-screener` — `npm test` (PASS)
  - 66 tests, 66 pass, 0 fail (duration ~1.49s)
- `apps/common-screener-components` — `npm test` (PASS)
  - 31 tests, 31 pass, 0 fail (duration ~0.21s)

### Builds
- `apps/nhb-residex-comparison` — `npm run build` (PASS)
  - Vite build succeeded; chunk-size warning only (pre-existing, non-failing)
- `apps/long-term-breakout-screener` — `npm run build` (PASS)
  - Vite build succeeded; chunk-size warning only (pre-existing, non-failing)

### Environment notes
- OS: Windows (PowerShell)
- Node/npm: workspace default (commands executed via npm in app folders)

## Mockup / requirements confirmation
- Approved UX reference: `plans/2026_12_31_1_website-ux-redesign-plan/website-ux-redesign-mockup-v1.html`
- Requirements source: `plans/2026_12_31_1_website-ux-redesign-plan/2026_12_31_1_website-ux-redesign-requirements.md`
- Constraint confirmed: mockup is layout/UX-direction reference; where mockup uses text but real site uses icons (or established icon controls), keep existing icons / prefer icon controls where more user-friendly.

## Implementation target mapping

### Phase 2 — Shared shell and theme foundation
- `shared/ui/site-shell.js`
  - Remove visible "Menu" text from sidebar toggle; keep icon-only control with accessible label/title/aria.
  - Top bar title should show only current page name (no "Chirag Raval" prefixing in title text).
  - Compact top bar/sidebar spacing and line-separated dashboard styling.
  - Preserve collapse behavior, active-link highlighting, metadata slots (`data-topbar-left/right`).
- `shared/theme/tokens.css`
  - Move tokens/base styles toward compact terminal/analytics-dashboard aesthetic (spacing, borders, surfaces, typography, controls) while preserving readability/focus visibility.
- `shared/config/site.js`
  - Verify routes/labels only; no route/path changes.

### Phase 3 — Home and Financial Data Lab static pages
- `public/index.html`
  - Replace padded card/hero composition with compact profile strip + workspace/entry registry rows + focus block (per mockup).
  - Keep existing destinations (FDL, LinkedIn/GitHub) and semantics.
- `public/financial-data-lab/index.html`
  - Replace card grid with compact tool registry/watchlist-style table rows (per mockup).
  - Keep NHB/LTB links/paths unchanged.

### Phase 4 — NHB Residex app layout
- `apps/nhb-residex-comparison/src/App.jsx`
  - Remove Point/range toolbar and selected-values summary line.
  - Rework layout to 38% (controls + return analysis) / 62% (charts) with no page-level vertical scrollbar on desktop.
  - Controls full-width single-column; compact line-separated sections; auto-sized controls row + remaining-height return analysis; chart heading auto + remaining chart area.
  - Keep data loading/selection/calculation/chart behavior intact.
- `apps/nhb-residex-comparison/src/index.css`
  - Replace padded card styling with compact line-separated layout; enforce chart pane distribution (33.33/33.33/33.34) and no-page-scroll desktop layout.
- `apps/nhb-residex-comparison/src/components/*` (only if needed)
  - `ReturnAnalysisPanel.jsx` / chart components styling hooks; avoid behavior changes.

### Phase 5 — LTB app layout
- `apps/long-term-breakout-screener/src/App.jsx`
  - Apply compact workspace layout; preserve/adjust rail+filter collapse; keep existing tab/data behavior.
  - Weekly Breakouts: remove weekly summary text, move Earlier weeks after last week pill, 20/80 watchlist/detail split, detail tabs (Price/Fundamentals/Past breakouts) per mockup.
  - Price tab: no labels above selection controls; charts fill available detail-panel space (60/20/20).
  - Fundamentals: 80/20 chart split.
  - Breakout Analysis: common filters above tabs; Summary/Matching Breakouts tabs; Summary charts 50/50.
  - Stocks/Indices aligned to same aesthetics.
- `apps/long-term-breakout-screener/src/index.css`
  - Main layout/styling changes for no-page-scroll desktop, compact rail, splits, chart/detail proportions.
- `apps/common-screener-components/src/components/*` (only where required for layout parity)
  - `FilterPanel.jsx`, `ChartPanel.jsx`, `ScreenerTable.jsx` styling/class hooks; preserve APIs/behavior.

## Risks / acceptance evidence
- Risks: shell layout regressions across static + React pages; chart resizing/overflow regressions; LTB tab/detail-tab scoping; no-page-scroll constraint causing clipped content on smaller desktop heights.
- Acceptance evidence per surface:
  - Shared shell: menu toggle icon-only but accessible; top bar shows only page name; nav collapse works; active route highlighting works.
  - Home/FDL: layout matches mockup composition; links/paths unchanged; responsive no broken overflow.
  - NHB: 38/62 split, full-width controls, no toolbar/selected-values line, no page-level vertical scrollbar desktop, charts/interactions/data unchanged.
  - LTB: 20/80 split all relevant views, working rail/filter/main tab/detail tab interactions, no page-level vertical scrollbar desktop (including hide/show panel), chart proportions as specified, data/filter/selection behavior unchanged.
- Manual smoke checks required after each phase (desktop + narrow/mobile viewport). Builds/tests required per plan.

## Exit gate
- Baselines captured (all pass). Targets mapped. Risks/acceptance evidence identified. No application code changes made in this phase. No plan/phase docs committed.
