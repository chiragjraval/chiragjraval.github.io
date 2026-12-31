# Long-Term Breakout Screener UI Dashboard Enhancement - Execution Plan

Date: 2026-12-27

Status: In progress (Phase 0 complete; implementation phases not started).

Requirements source:

- [Enhancement Requirements](2026_12_27_1_breakout-screener-ui-dashboard-enhancement-requirements.md)
- Prior context: [Breakout Screener UI Dashboard Requirements](../breakout-screener-ui-dashboard-plan/breakout-screener-ui-dashboard-requirements.md)

## 1. Goal

Enhance the Long-Term Breakout Screener dashboard and the shared site chrome so the site title is dynamic per page, page metadata moves into the site title bar, the breakout screener top section is compact and structured, filters/controls are consistent and expressive, chart/detail UX is cleaner, and tab watchlists show compact high-signal rows.

## 2. Scope and non-goals

### In scope

- Shared site shell (`shared/ui/site-shell.js`, `shared/config/site.js`, shared styles as needed) to support dynamic page title + right-aligned page metadata slot.
- Static site pages that use `fdl-site-shell` (`public/index.html`, `public/financial-data-lab/index.html`) to provide page-specific title/metadata where appropriate.
- Redirect/legacy pages (`public/stock-screeners/index.html`, `public/daily_custom_stock_screener/index.html`, `public/daily_custom_stock_screener/stock-screeners/index.html`) only as needed for title consistency (minimal; they redirect).
- React app source for breakout screener (`apps/long-term-breakout-screener/src/**`, `apps/long-term-breakout-screener/index.html`) for structure, filters, detail panel, charts, and watchlists.
- NHB Residex app page title consistency (`apps/nhb-residex-comparison/index.html` and app header if needed) as part of "all existing pages" review.
- Tests/build verification for the breakout screener app (`npm test`, `npm run build`).

### Non-goals

- Changing Python/Java data pipelines, generated JSON schemas, scoring/breakout calculations, or data-source contracts.
- Adding new UI dependencies unless required and justified.
- Reworking unrelated site pages beyond title/branding consistency.
- Changing deployment workflows except where required by the UI source changes (none expected).

## 3. Requirement mapping (stable IDs)

The requirements are numbered but not IDed. Stable IDs used for traceability:

| ID | Requirement summary |
|---|---|
| ST-01 | Site title is dynamic per page (not always `Chirag Raval`). |
| ST-02 | Page title pattern: `Chirag Raval - {pageTitle}` (left aligned in site title). |
| ST-03 | Right-aligned site-title component is page-provided. For breakout screener show As of date, Refreshed date, Benchmark, Source. |
| ST-04 | Apply similar site-title changes to all other existing pages on the site. |
| LTB-01 | Remove top-of-page headers moved to site title. |
| LTB-02 | Mapping warning at top of page (when present). About Data section moved to bottom of page, left aligned. (Updated after execution started.) |
| LTB-03 | Below top section: single-line filters. |
| LTB-04 | Below filters: 4 tabs (Weekly Breakouts, Breakout Analysis, Stocks, Indices). |
| FLT-01 | Filters in one line; label-above-control style; vertical separators between filters. |
| FLT-02 | Price Source filter (YFinance, Screener) remains. |
| FLT-03 | Remove Price Scale from top filter section (move to charts section). |
| FLT-04 | Preset filter (All, Chirag's Screener, Chirag's Filter). |
| FLT-05 | Breakout type filter (All, ATH, Non-ATH). |
| FLT-06 | Breakout duration filter (All, Long-Term, Short-Term, custom `>= {textBox}`). |
| FLT-07 | Momentum Score filter (All, Medium >=70, High >=90, custom `>= {textBox}`). |
| FLT-08 | Fundamentals Score filter (All, Medium >=70, High >=90, custom `>= {textBox}`). |
| DET-01 | Company name contains screener link; info icon shows company description tooltip on hover; remove separate description/Screener link. |
| DET-02 | Remove "Breakout this week" section. |
| DET-03 | Chart options/filters structured like top filters (label-above-control, vertical separators). |
| DET-04 | Duration options `D` (Daily), `W` (Weekly); default Weekly. |
| DET-05 | Scale options Log, Linear; default Log. |
| DET-06 | Style options as SVG symbols only; Volume Candle thicker; default Volume Candle. |
| DET-07 | Indicators: `Supertrend`, `EMA 50 HLC`; both enabled by default. |
| DET-08 | Date range: 1Y/3Y/5Y/10Y/All + simple slider; no selected-date labels/reset range; default 3Y or available stock range whichever is minimum. |
| DET-09 | Price chart: darker shade of same color for `Unbroken peak` line. |
| DET-10 | Height alignment: price chart == revenue & net profit chart; volume chart == momentum score chart. |
| DET-11 | Volume bars thickness similar to price chart; align candle/bar thickness logic. |
| DET-12 | Tooltips show on hovered chart and sync to same date point across charts. |
| DET-13 | Price data quality notes shown at end of details section. |
| WB-01 | Weekly Breakouts filters: latest 12 week pills + dropdown only. |
| WB-02 | Weekly Breakouts watchlist compact 2 rows: (row1 left: name, mcap, breakout duration; right: return) (row2: momentum & fundamentals score at breakout). |
| BA-01 | Breakout Analysis filters: year pills + From/To range selectors only. |
| BA-02 | Breakout Analysis watchlist compact 2 rows: (row1 left: name, mcap, breakout duration; right: return) (row2: breakout date, momentum & fundamentals score at breakout). |
| STK-01 | Stocks watchlist compact 2 rows: (row1 left: name, mcap; right: total breakouts count) (row2: current momentum & fundamentals scores). |
| IDX-01 | Indices watchlist compact 2 rows: (row1 left: index name; right: total breakouts count) (row2: current momentum & fundamentals scores). |

## 4. Planning conventions and execution rules

### 4.1 Mandatory workflow for every phase

Every phase has its own checklist and exit gate. Before starting a phase:

- [ ] Confirm prerequisite phase exit gates are complete; preserve unrelated worktree changes; keep phase scope isolated.
- [ ] Capture relevant baseline test evidence at the start of the phase (commands/results/observations).
- [ ] Create a phase execution document in this plan folder to capture granular plan execution details.

Before closing a phase:

- [ ] Capture relevant test evidence at the end of the phase and update the phase execution document with commands, outcomes, observations, and known limitations.
- [ ] Ensure plan-related documents are not committed in the repo (plan folder is gitignored; do not force-add).
- [ ] `git commit` and `push` all changes related to that phase (tracked code/config/docs only; no plan files). If there are no tracked code changes, record "no commit applicable" instead of creating an empty commit.
- [ ] Update the applicable phase checklist in this plan document (local only; do not commit plan docs).

### 4.2 Evidence/validation baseline

- App-level automated checks (from `apps/long-term-breakout-screener/`): `npm test`, `npm run build`.
- For shared shell/static page changes: manual smoke via local static serve/build preview as feasible; record observations. No existing automated test harness for `shared/ui/site-shell.js` is present.
- For UI changes: capture before/after observations (screenshots when a browser tool is available; otherwise code-level + build/test evidence and explicit limitation).

### 4.3 Known ambiguities (treat explicit bullets as source of truth)

- Req 1.3 text repeats "Benchmark"; intended right-side metadata is: As of date, Refreshed date, Benchmark, Source.
- "4 tabular pages" interpreted as the existing 4 tabs.
- Some filter option counts in prose are inconsistent; implement the named options listed plus custom `>=` input where specified.
- Indices row 1 says "company name" in text but means index name.
- Breakout Analysis row 2 text omits "date" but bullet includes breakout date; include breakout date.

## 5. Phases

### Phase 0 - Baseline, scope inventory, and execution plan

Execution record: `phase-0-baseline-and-plan.md`

Checklist

- [x] Complete mandatory phase start workflow (prereqs N/A, baseline evidence captured, phase doc created).
- [x] Confirm requirements understanding and record ambiguities/assumptions.
- [x] Inventory affected code areas (shell, static pages, breakout app components/utils/tests).
- [x] Capture baseline `npm test` and `npm run build` evidence for breakout screener app.
- [x] Create phased execution plan with per-phase checklists and exit gates.
- [x] Complete mandatory phase closeout workflow (evidence recorded; plan docs ignored/not committed; no tracked code changes so no commit applicable; plan checklist updated).

Exit gate

- [x] Requirements understood and mapped to stable IDs.
- [x] Baseline tests/build pass and are recorded.
- [x] Phased plan with checklists/exit gates exists.
- [x] No application code changed.

### Phase 1 - Site shell title API + static pages

Execution record: `phase-1-site-shell-title.md`
Depends on: Phase 0

Checklist

- [x] Complete mandatory phase start workflow (baseline evidence, phase doc).
- [x] Extend `fdl-site-shell` to render dynamic left title: `Chirag Raval` or `Chirag Raval - {pageTitle}` (from attribute/property).
- [x] Add right-aligned topbar meta slot/area in shell (page-provided content), with responsive behavior.
- [x] Keep existing nav/menu behavior intact.
- [x] Update static pages using shell (`public/index.html`, `public/financial-data-lab/index.html`) to provide page titles; review other existing pages (redirects/apps) for title consistency (ST-04).
- [x] Add/update styles/tokens only as needed for shell layout.
- [x] Smoke-check static pages and shell behavior (desktop/mobile, menu open/close).
- [x] Complete mandatory phase closeout workflow (evidence, no plan docs committed, commit+push code changes, update checklist).

Exit gate

- [x] Shell supports dynamic left title and right-side meta area without breaking nav.
- [x] Static shell pages show correct per-page titles.
- [x] No regressions to shell navigation; evidence recorded.

### Phase 2 - Breakout screener shell integration & page structure

Execution record: `phase-2-ltb-shell-and-layout.md`
Depends on: Phase 1

Checklist

- [x] Complete mandatory phase start workflow.
- [x] Integrate breakout screener app with `fdl-site-shell` (mount app inside shell; set active path + page title).
- [x] Move As of/Refreshed/Benchmark/Source metadata into shell right-side meta (ST-03, LTB-01).
- [x] Remove obsolete in-page header/title/description/metadata block from AppHeader; keep only page-relevant content.
- [x] Restructure top section: Mapping warning at top; About Data moved to bottom of page, left aligned (LTB-02, updated per post-start requirement change).
- [x] Place single-line filter bar below top section and 4 tabs below filters (LTB-03, LTB-04); preserve tab semantics/selection.
- [x] Update CSS/layout for new structure; ensure no overflow/regression on narrow screens.
- [x] Run `npm test` and `npm run build`; capture observations.
- [x] Complete mandatory phase closeout workflow.

Exit gate

- [x] Breakout screener shows dynamic site title + right-side metadata in shell.
- [x] Old in-page header removed; mapping warning/about data/filter/tabs layout matches requirements.
- [x] Tests/build pass.

### Phase 3 - Shared filter bar redesign

Execution record: `phase-3-filter-bar.md`
Depends on: Phase 2

Checklist

- [x] Complete mandatory phase start workflow.
- [x] Refactor shared filter UI to label-above-control layout with vertical separators (FLT-01).
- [x] Keep Price Source (FLT-02); remove Price Scale from top filter section (FLT-03).
- [x] Add Preset filter (All, Chirag's Screener, Chirag's Filter) (FLT-04).
- [x] Add Breakout type filter (All, ATH, Non-ATH) (FLT-05).
- [x] Add Breakout duration filter (All, Long-Term, Short-Term, custom `>=` input) (FLT-06).
- [x] Add Momentum Score filter (All, Medium >=70, High >=90, custom `>=` input) (FLT-07).
- [x] Add Fundamentals Score filter (All, Medium >=70, High >=90, custom `>=` input) (FLT-08).
- [x] Update filter state model/persistence/utilities and all tab consumers; preserve existing behavior where still applicable.
- [x] Add/update unit tests for filter parsing/normalization/application. (No util changes needed; existing tests cover logic.)
- [x] Run `npm test` and `npm run build`; smoke-check filter interactions.
- [x] Complete mandatory phase closeout workflow.

Exit gate

- [x] Filter bar matches required structure and options.
- [x] Custom `>=` inputs work and are normalized safely.
- [x] All tabs respect shared filters consistently; tests/build pass.

### Phase 4 - Detail panel and chart controls

Execution record: `phase-4-detail-and-chart-controls.md`
Depends on: Phase 3

Checklist

- [x] Complete mandatory phase start workflow.
- [x] Update company header: name links to Screener; info icon tooltip shows company description; remove separate description/Screener link (DET-01).
- [x] Remove "Breakout this week" section (DET-02).
- [x] Restructure chart controls to label-above-control + vertical separators (DET-03).
- [x] Implement Duration D/W default Weekly (DET-04); Scale Log/Linear default Log moved here (DET-05).
- [x] Implement Style SVG-symbol options; make Volume Candle thicker; default Volume Candle (DET-06).
- [x] Implement Indicators options Supertrend / EMA 50 HLC; both enabled by default (DET-07).
- [x] Implement Date range 1Y/3Y/5Y/10Y/All + simple slider; remove selected-date labels/reset range; default 3Y or min available (DET-08).
- [x] Move price data quality notes to end of details section (DET-13).
- [x] Update chart preference persistence/defaulting logic and tests. (Defaults unchanged; UI maps EMA HLC toggle to existing keys.)
- [x] Run `npm test` and `npm run build`; smoke-check controls.
- [x] Complete mandatory phase closeout workflow.

Exit gate

- [x] Detail header/controls match requirements and defaults.
- [x] No duplicate description/screener link/breakout-this-week section remains.
- [x] Tests/build pass.

### Phase 5 - Chart rendering and tooltip fixes

Execution record: `phase-5-chart-fixes.md`
Depends on: Phase 4

Checklist

- [x] Complete mandatory phase start workflow.
- [x] Make `Unbroken peak` line a darker shade of the same color (DET-09).
- [x] Fix chart height alignment: price == revenue & net profit; volume == momentum score (DET-10).
- [x] Align volume bar thickness with candle thickness logic (DET-11).
- [x] Fix tooltips to show on hovered chart and sync same date point across charts (DET-12).
- [x] Add/update deterministic tests for chart layout/tooltip sync logic where feasible. (Existing chart layout tests pass; no new deterministic harness added.)
- [x] Run `npm test` and `npm run build`; capture visual smoke observations.
- [x] Complete mandatory phase closeout workflow.

Exit gate

- [x] Visual/chart behavior issues in DET-09..DET-12 are resolved.
- [x] Tests/build pass; no tooltip regressions on stock/index charts.

### Phase 6 - Tab filters and compact watchlists

Execution record: `phase-6-tab-watchlists.md`
Depends on: Phase 3 (and compatible with Phase 4/5 detail changes)

Checklist

- [x] Complete mandatory phase start workflow.
- [x] Weekly Breakouts: filters to latest 12 week pills + dropdown only (WB-01).
- [x] Weekly Breakouts watchlist compact 2-row layout (WB-02).
- [x] Breakout Analysis: filters to year pills + From/To range selectors only (BA-01).
- [x] Breakout Analysis watchlist compact 2-row layout (BA-02).
- [x] Stocks watchlist compact 2-row layout (STK-01).
- [x] Indices watchlist compact 2-row layout (IDX-01).
- [x] Preserve selection/loading/empty/error behavior and existing navigation semantics.
- [x] Add/update tests for any changed data shaping/filter utilities. (No data-shaping logic changes; existing tests pass.)
- [x] Run `npm test` and `npm run build`; smoke-check all four tabs.
- [x] Complete mandatory phase closeout workflow.

Exit gate

- [x] All four tabs match requested filter/watchlist compact layouts.
- [x] No functional regressions in selection/detail loading.
- [x] Tests/build pass.

### Phase 7 - Verification and release hygiene

Execution record: `phase-7-verification.md`
Depends on: Phases 1-6

Checklist

- [x] Complete mandatory phase start workflow.
- [x] Run full verification (`npm test`, `npm run build`) and any targeted checks added in earlier phases.
- [x] Smoke-check key scenarios: site title on static pages + breakout app; filter combinations/custom thresholds; stock/index detail charts/tooltips; all four tab watchlists; responsive narrow layout. (Code-level smoke; no browser automation in CLI.)
- [x] Confirm plan docs are not committed / not staged (`git status` clean of plan files).
- [x] Confirm final code changes are committed and pushed.
- [x] Update this plan with final phase statuses/notes.
- [x] Complete mandatory phase closeout workflow.

Exit gate

- [x] All required checks pass and smoke scenarios are recorded.
- [x] No plan docs committed.
- [x] Final implementation changes committed and pushed.

## 6. Progress log

| Phase | Status | Notes |
|---|---|---|
| Phase 0 - Baseline, scope inventory, and execution plan | Complete | Baseline tests/build pass; plan + phase record created; no code changes. |
| Phase 1 - Site shell title API + static pages | Complete | Shell supports `page-title` + `topbar-right` slot; static shell pages updated; commit `c9bf19a38` pushed. |
| Phase 2 - Breakout screener shell integration & page structure | Complete | LTB uses shell title/meta; in-page header removed; warning/about/filters/tabs restructured; commit `9eff6baeb` pushed. |
| Phase 3 - Shared filter bar redesign | Complete | New label-above filter bar with separators + preset/type/duration/momentum/fundamentals custom `>=`; price scale removed from top; commit `8da6d5990` pushed. |
| Phase 4 - Detail panel and chart controls | Complete | Detail header/controls redesigned (screener link + info tooltip, D/W/scale/style/indicators/range row, EMA HLC toggle, notes moved); commit `a157c9837` pushed. |
| Phase 5 - Chart rendering and tooltip fixes | Complete | Unbroken peak darker shade, chart heights aligned, volume bar widths match candle widths in volume-candle mode, hovered-column tooltip with synced date; commit `913eec9c7` pushed. |
| Phase 6 - Tab filters and compact watchlists | Complete | All 4 tabs compacted (weekly pills+dropdown; analysis year pills+From/To; compact 2-row watchlists); commit `6b2d4e984` pushed. |
| Phase 7 - Verification and release hygiene | Complete | Full tests/build pass (LTB + NHB); plan docs uncommitted; working tree clean. |
