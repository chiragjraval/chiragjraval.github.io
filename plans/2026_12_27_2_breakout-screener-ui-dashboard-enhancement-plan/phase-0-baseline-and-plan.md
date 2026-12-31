# Phase 0 - Baseline, scope inventory, and execution plan

Date: 2026-12-27
Status: Complete

## Scope

- Understand the enhancement requirements.
- Capture baseline evidence.
- Inventory affected code areas.
- Create the phased execution plan (with per-phase checklists and exit gates) and this phase record.
- No application code changes.

## Prerequisites / isolation

- Prerequisite phases: none (Phase 0 is first).
- Git working tree at phase start: clean (`git status --short` produced no output).
- Plan docs are gitignored: confirmed (`git check-ignore -v ...` matched `.gitignore:2:/plans/`).
- Unrelated worktree changes preserved: none present.

## Baseline evidence (captured at phase start)

Commands run from `apps/long-term-breakout-screener/`:

1. `npm test`
   - Result: PASS
   - Summary: 58 tests, 58 pass, 0 fail, 0 skipped. Duration ~171ms.
   - Coverage observed in existing suites: breakout/analysis filters, chart preferences, data source/client validation, detail/daily parsing, chart layout, formatting/OHLC/supertrend helpers, stock tooltip model.

2. `npm run build`
   - Result: PASS (`vite v7.3.8`, 89 modules transformed)
   - Output: `build/index.html` (0.70 kB gzip 0.40 kB), `build/assets/index-pPUyvSPi.css` (272.14 kB / gzip 37.71 kB), `build/assets/index-mZ83hXYG.js` (295.63 kB / gzip 91.16 kB). Built in 721ms.

## Requirements understanding (summary)

The enhancement targets two layers:

1. **Site-wide title chrome** (`ST-01..ST-04`): replace static `Chirag Raval` topbar branding with dynamic `Chirag Raval - {pageTitle}` and a right-aligned page-provided meta component. Breakout screener meta should show As of date, Refreshed date, Benchmark, Source. Apply consistently across existing pages.
2. **Breakout screener dashboard refinements** (`LTB-*`, `FLT-*`, `DET-*`, `WB-*`, `BA-*`, `STK-*`, `IDX-*`): restructure page header/filters/tabs, redesign filter bar (label-above + separators + new filters/custom thresholds), refine detail/chart controls and chart rendering/tooltip behavior, and compact per-tab filters/watchlists.

## Affected code inventory

### Shared site shell / static pages
- `shared/ui/site-shell.js` - web component (`fdl-site-shell`) rendering topbar brand (`siteConfig.name` hardcoded), menu/sidebar/nav, and content slot. Needs dynamic title + right-side meta slot/area.
- `shared/config/site.js` - site name + navigation config.
- `shared/theme/tokens.css` / `shared/theme/base.css` (referenced by pages) - may need small layout tokens/styles for topbar meta.
- `public/index.html` - uses shell (`active-path="/"`), no page title prop.
- `public/financial-data-lab/index.html` - uses shell (`active-path="/financial-data-lab/"`).
- Redirect pages: `public/stock-screeners/index.html`, `public/daily_custom_stock_screener/index.html`, `public/daily_custom_stock_screener/stock-screeners/index.html` (redirect-only; minimal/no shell).
- App source index pages: `apps/long-term-breakout-screener/index.html`, `apps/nhb-residex-comparison/index.html` (React apps mount into `#root`; currently no shell).

### Breakout screener app (primary)
- `src/App.jsx` - owns data loading, active tab, shared filters, price scale, data source; renders `AppHeader` + tab panel.
- `src/components/AppHeader.jsx` - current in-page title/meta/mapping warning/about-data/tabs/controls container (to be decomposed/moved).
- `src/components/SharedFilterPanel.jsx` - current shared filters + price scale + source toggle (to be redesigned).
- `src/components/FilterPanel.jsx` - Breakout Analysis local filters.
- `src/components/ThisWeekTab.jsx`, `BreakoutAnalysisTab.jsx`, `StocksTab.jsx`, `IndicesTab.jsx` - tab-specific filters/watchlists/detail composition.
- `src/components/WatchlistPanel.jsx`, `WeeklyBreakoutGrid.jsx`, `ResultsSummary.jsx` - watchlist/list rendering.
- `src/components/StockDetailPanel.jsx`, `IndexDetailPanel.jsx` - detail header/content; contains breakout-this-week, company description/link, data quality notes.
- `src/components/StockChartControls.jsx` - chart controls (duration/style/scale/indicators/range) to be restructured.
- `src/components/charts/*` - price/volume/fundamentals/momentum/index charts (height, thickness, unbroken peak color, tooltip sync).
- `src/utils/breakoutFilters.js` (+ tests) - shared filter model/persistence; will need extension for preset/breakout type/duration/momentum/fundamentals/custom thresholds.
- `src/utils/chartPreferences.js` (+ tests) - chart pref defaults/persistence (Duration/Scale/Style/Indicators/Range defaults change).
- `src/utils/chartLayout.js`, `stockChartData.js`, `stockTooltip.js` (+ tests) - layout/thickness/tooltip sync logic likely impacted.
- `src/App.css` - primary styling surface.

### NHB app (title consistency review)
- `apps/nhb-residex-comparison/src/App.jsx` / index.html - separate React app; include in ST-04 consistency pass.

## Decisions / assumptions

- Treat explicit requirement bullets as source of truth where prose has minor typos/inconsistencies (noted in execution plan section 4.3).
- "4 tabular pages" means the existing 4 tabs.
- Site-title right-side meta for breakout screener will be rendered via shell topbar slot; the React app will be mounted inside `fdl-site-shell` so the shell provides consistent site chrome.
- Redirect-only pages keep redirect behavior; title consistency applied where it makes sense (document/title tag) but no shell UI added.
- No new dependencies planned; use existing React/SVG/CSS patterns.
- Chart/tooltip fixes will be validated with existing unit tests plus build and code-level/manual smoke observations (no browser automation in CLI).

## Deliverables created

- `plans/2026_12_27_1_breakout-screener-ui-dashboard-enhancement-plan/2026_12_27_1_breakout-screener-ui-dashboard-enhancement-execution-plan.md`
- `plans/2026_12_27_1_breakout-screener-ui-dashboard-enhancement-plan/phase-0-baseline-and-plan.md`

## Validation / evidence (end of phase)

- Baseline `npm test`: PASS (58/58).
- Baseline `npm run build`: PASS.
- No application code changed.
- Plan docs remain local and gitignored (verified).

## Exit gate

- [x] Requirements understood and mapped to stable IDs.
- [x] Baseline tests/build pass and are recorded.
- [x] Phased plan with checklists/exit gates exists.
- [x] No application code changed.
- [x] Plan docs not committed. No tracked code changes; no git commit/push applicable for this phase.
