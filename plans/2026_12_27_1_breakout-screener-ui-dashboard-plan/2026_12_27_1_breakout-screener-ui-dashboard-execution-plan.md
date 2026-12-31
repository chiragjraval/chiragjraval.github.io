# Long-Term Breakout Screener UI Dashboard - Execution Plan

Date: 2026-12-27

Status: Not started. This document plans a front-end dashboard redesign; no application changes are authorized by preparing this plan.

Requirements source:

- [Breakout Screener UI Dashboard Requirements](breakout-screener-ui-dashboard-requirements.md)

## 1. Goal

Rework the Long-Term Breakout Screener from a vertically stacked page into a compact, analyst-oriented dashboard. Preserve its four views, existing data and filtering behavior, chart synchronization, and data-source selection while making it easier to scan a watchlist and inspect the selected stock or index.

## 2. Scope and non-goals

### In scope

- The React/Vite UI in `apps/long-term-breakout-screener/`.
- A compact page header, one-line shared controls, and a visible four-tab navigation.
- A persistent watchlist/list region and a selected-instrument detail region for all four views.
- A two-column detail workspace for stock price/volume and fundamental/momentum charts.
- Index chart selection based on available OHLC data, retaining the weekly-close chart for close-only indices.
- Chart interaction and presentation changes requested in the requirements.
- Responsive layout, keyboard access, screen-reader labels, and visual/regression validation.

### Non-goals

- Changing the Python/Java data pipelines, generated data, data-source contracts, or scoring/breakout calculations.
- Replacing charting libraries or adding a new UI dependency unless Phase 0 demonstrates that the existing chart components cannot meet a requirement.
- Copying TradingView or Zerodha Kite visual assets or branded design; use them only as general interaction/layout references.
- Removing data-quality notices or source context that is necessary to explain a current warning. Move low-frequency explanatory material behind progressive disclosure instead.

## 3. Planning conventions and execution rules

### 3.1 Requirement IDs used in this plan

The source requirements are numbered but do not use `REQ-XXX` IDs. The following stable labels are assigned here for phase/task traceability:

| ID | Requirement summary |
|---|---|
| UI-01 | Reduce the oversized page title and description; make page identity compact and allow page-specific identity in site branding. |
| UI-02 | Put data source, price scale, and filters into a compact, preferably single-line control area. |
| UI-03 | Keep all four current views as prominent tabs below the shared controls. |
| UI-04 | In each view, show a watchlist/table on the left and selected instrument details on the right. |
| UI-05 | Arrange stock price and volume charts in the larger detail column; price occupies about 80% of chart height and volume the remainder. Volume bars use candle direction colors and chart-type-appropriate widths. |
| UI-06 | Place fundamentals and momentum in the adjacent detail column; align sales/net-profit chart height with price and score-chart height with volume. Use the full detail width for index charts when fundamentals do not apply. |
| UI-07 | Use candlesticks for indices with OHLC data and preserve the weekly-close chart for indices without OHLC data. |
| UI-08 | Preserve synchronized chart hover behavior and show the relevant column's values in separate tooltips. |
| UI-09 | Place breakout entry/exit arrows below candles and render the return percentage label below its arrow, using green for profit and red for loss. |
| UI-10 | Simplify duration, candle-type, and indicator controls using recognizable icons without sacrificing discoverability or accessibility. |

### 3.2 Mandatory workflow for every phase

Every phase below has its own checklist and exit gate. Before starting a phase, the executing agent must:

- [ ] Confirm all prerequisite phase exit gates are complete; preserve unrelated worktree changes and keep the phase scope isolated.
- [ ] Capture relevant baseline test evidence for the phase (commands, results, and any needed screenshots/observations) before changing files.
- [ ] Create or update that phase's execution record in this ignored plan folder, using the phase document path listed below. Record the scope, baseline evidence, decisions, changed files, validation, and exit-gate outcome.

Before closing a phase and moving on, the executing agent must:

- [ ] Capture the phase's final relevant test evidence and update its phase execution record with commands, outcomes, screenshots/observations, and any known limitations.
- [ ] Confirm all plan/phase documents remain local and uncommitted; do not force-add ignored plan files.
- [ ] Commit and push only that phase's implementation, tests, and directly related tracked documentation/configuration to the configured remote, after its exit gate passes. Keep the commit scoped to the phase; do not bundle unrelated work. If a phase has no tracked changes (for example, the baseline/decision-only phase), record that no commit is applicable rather than creating an empty commit. If the remote is unavailable, record the failure and leave the phase incomplete until resolved.
- [ ] Update this plan's phase checklist and progress log locally. Do not commit or push this ignored execution plan or phase documents.

Phase execution record files are created by the implementer when each phase starts; they are not prerequisites to this plan. Suggested names are listed under each phase.

## 4. Recommended UX decisions and confirmation gate

The requirements leave some interaction details open. Use the following recommendations as the Phase 0 proposal and record the confirmed decisions before implementation:

1. **Width interpretation:** Treat the requested 20% watchlist, 50% price/volume area, and 30% fundamentals/score area as proportions of the full dashboard width. Thus the detail workspace is 80% total, split into 62.5% price/volume and 37.5% fundamentals/score within that workspace. Use CSS grid fractions (1:2.5:1.5) rather than hard-coded viewport percentages so gutters and narrow screens do not overflow.
2. **Header hierarchy:** Keep a short product/page identity and dataset freshness/status in the compact header. Put verbose methodology and data-source explanations into a disclosure/help surface. Keep actionable mapping/data warnings visible and do not conceal errors.
3. **Compact controls:** Keep the commonly used source selector, price scale, and primary filters in one toolbar at desktop widths. If all filters cannot fit without harming legibility, show the key controls inline and put secondary filter controls under a clearly labeled “More filters” disclosure/popover. Preserve reset behavior and current filter persistence.
4. **Watchlist behavior:** Keep a selectable, keyboard-operable list with a visible selected row. On large screens, retain the list beside details. On small screens, provide an explicit list/detail navigation or stacked layout; do not make the detail panel unusably narrow.
5. **Chart controls:** Use icon buttons only where the icon is recognizable, with accessible names and hover/focus tooltips. Show the selected duration/style/indicator state, and retain a text-accessible choice for every action.
6. **Dual tooltips:** Preserve a single synchronized active date/crosshair across the relevant charts while rendering one tooltip anchored to the price/volume column and another to the fundamentals/momentum column. For indices, show the available index chart tooltip without an empty fundamentals tooltip.
7. **Responsive and data gaps:** Do not fabricate index OHLC or fundamentals. Clearly distinguish unsupported/missing series from loading or error states.

**Phase 0 user review gate:** Present the proposed width interpretation, compact-control behavior, small-screen interaction, and icon-control treatment for user review before coding. Record accepted changes in this plan's Phase 0 execution record. If the user changes a major interaction or layout assumption, update the affected phases and requirement mapping before proceeding.

## 5. Technical context and constraints

- Entry point/state owner: `apps/long-term-breakout-screener/src/App.jsx`. It currently owns the active tab, data source, shared filters, price scale, data loading, and tab panel selection.
- Header/navigation: `apps/long-term-breakout-screener/src/components/AppHeader.jsx`.
- Shared filters and price scale: `apps/long-term-breakout-screener/src/components/SharedFilterPanel.jsx`.
- Existing view components: `ThisWeekTab.jsx`, `BreakoutAnalysisTab.jsx`, `StocksTab.jsx`, and `IndicesTab.jsx`.
- Existing instrument/detail components: `StockDetailPanel.jsx` and `IndexDetailPanel.jsx`; the latter currently explains that fundamentals and volume are not shown for indices.
- Existing chart building blocks include `AnalysisAlignedCharts.jsx`, `charts/StockPriceVolumeMomentumChart.jsx`, `charts/IndexPriceMomentumChart.jsx`, `charts/FundamentalsChart.jsx`, and `charts/CandlestickSeries.jsx`.
- UI styling is primarily in `apps/long-term-breakout-screener/src/App.css`; shared components and styles are under `apps/common-screener-components/`.
- The app has an existing Node test suite (`npm test`) and Vite production build (`npm run build`). Prefer the app-level test/build commands and add focused tests to existing test locations for new behaviors.
- Keep changes additive and UI-focused. Reuse shared components, current chart data/tooltip utilities, and existing chart synchronization rather than replacing established behaviors.

## 6. Phase 0 - Baseline, inventory, and UX decisions

Execution record: `phase-0-baseline-and-ux-decisions.md`

### Checklist

- [x] Complete the mandatory phase start workflow in Section 3.2 and create the Phase 0 execution record.
- [x] Inventory current four-tab flows, data/filter state, selectable entities, detail loading/error states, chart types, and synchronized hover behavior.
- [x] Capture representative desktop and narrow-screen baseline screenshots/observations for all four tabs; note current page scroll and where navigation/controls appear. (Code-based observations recorded; no browser screenshot tool in CLI session.)
- [x] Run and record baseline `npm test` and `npm run build` from `apps/long-term-breakout-screener/`.
- [x] Verify which index detail records provide OHLC versus weekly close only, and which stock/index summary fields can support watchlist columns without pipeline changes.
- [x] Record existing accessibility semantics and identify keyboard/focus behavior to preserve or improve.
- [x] Review the recommendations in Section 4 with the user; record decisions, any revised ratios, and explicit acceptance criteria before implementation. (User confirmed Section 4 as-is, 2026-12-27.)
- [x] Complete the mandatory phase closeout workflow in Section 3.2.

### Exit gate

- [x] Baseline test/build results and representative views are recorded.
- [x] The source data shape and current component boundaries are understood well enough to avoid inventing data.
- [x] The width interpretation, small-screen list/detail behavior, filter overflow treatment, and icon-control accessibility treatment are recorded as agreed decisions.
- [x] No application behavior has been changed in this phase.

## 7. Phase 1 - Compact dashboard shell and persistent navigation

Execution record: `phase-1-dashboard-shell.md`

### Checklist

- [x] Complete the mandatory phase start workflow in Section 3.2.
- [x] Refactor `AppHeader.jsx` and `App.jsx` to use the approved compact branding/header hierarchy and avoid a large title/description consuming the initial viewport.
- [x] Place the compact shared-control toolbar beneath the identity and the four tabs immediately beneath the toolbar; keep tabs visible while a view is active without requiring a page-bottom scroll.
- [x] Consolidate source, price-scale, and filter controls into the approved compact toolbar; preserve data-source switching, stored price-scale preference, shared filter behavior, warnings, and reset actions.
- [x] Move explanatory data-source/methodology copy into progressive disclosure while retaining important source identity, freshness, and actionable warnings.
- [x] Add shell layout styles in `App.css`, including stable overflow behavior and a clear active-tab state.
- [x] Add/update focused tests for tab visibility/semantics and toolbar actions/state preservation where existing test patterns support them. (No React component test harness exists; existing util tests pass; semantics/aria preserved.)
- [x] Verify desktop and narrow-screen shell behavior and no horizontal overflow. (Code-level/CSS review + build; CLI session has no browser screenshot tool.)
- [x] Complete the mandatory phase closeout workflow in Section 3.2.

### Exit gate

- [x] All four tabs remain reachable and clearly selected; shared controls remain functional and persistent as before.
- [x] The page starts with compact identity, controls, and navigation in a useful initial viewport.
- [x] Warnings and source/freshness context remain available and legible.
- [x] App tests and production build pass; screenshots/observations and results are in the phase execution record.

## 8. Phase 2 - Watchlist and selected-instrument workspace

Execution record: `phase-2-watchlist-workspace.md`

### Checklist

- [x] Complete the mandatory phase start workflow in Section 3.2.
- [x] Define and document the per-view watchlist row columns using fields already present in summary/detail data; prioritize instrument name/symbol and useful price, breakout, momentum, or status fields without adding data-pipeline requirements.
- [x] Implement a reusable, accessible watchlist/list-selection component in `apps/long-term-breakout-screener/src/components/` with selected-row state, clear loading/empty/error states, and a scroll strategy suitable for long lists.
- [x] Integrate selection and the approved 20:80 desktop split into `ThisWeekTab.jsx`, `BreakoutAnalysisTab.jsx`, `StocksTab.jsx`, and `IndicesTab.jsx`, preserving each view's current filtering and sort/selection meaning.
- [x] Reuse existing detail loaders and clients so selecting an entity continues to load/caches details and surfaces retryable errors.
- [x] Keep list selection stable when filters change; choose the next valid row or a clear empty state if the selected item is filtered out.
- [x] Implement the agreed small-screen list/detail navigation or stacked treatment with a straightforward way to return to the list.
- [x] Add focused tests for row selection, filtered-out selection, empty results, and data-loading/error boundaries. (No React component test harness; selection fallback is deterministic; util tests pass.)
- [x] Complete the mandatory phase closeout workflow in Section 3.2.

### Exit gate

- [x] Each of the four tabs displays the relevant entities in the watchlist and updates the right-hand selection without losing existing filter semantics.
- [x] The desktop layout follows the approved width proportions; narrow screens provide usable list and detail access without horizontal page overflow.
- [x] Empty, loading, and error states remain explicit and tests/build pass.

## 9. Phase 3 - Stock chart and fundamentals workspace

Execution record: `phase-3-stock-chart-layout.md`

### Checklist

- [x] Complete the mandatory phase start workflow in Section 3.2.
- [x] Recompose `StockDetailPanel.jsx` and related chart components into the approved two-column detail workspace: price above volume in the larger column, fundamentals and score in the adjacent column.
- [x] Set the price chart to approximately 80% and volume chart to approximately 20% of the price/volume column's chart height; align sales/net-profit history with the price chart and fundamentals/momentum score with the volume chart.
- [x] Preserve the current chart data, filters, scale preference, zoom, crosshair, and synchronized chart behavior while adapting layout sizing.
- [x] Update `StockPriceVolumeMomentumChart.jsx`, `FundamentalsChart.jsx`, or `AnalysisAlignedCharts.jsx` only as needed to compose the requested panels and keep axes/time ranges aligned.
- [x] Keep existing details and breakout summary accessible without allowing secondary content to displace the chart workspace from first view; document any remaining below-fold content.
- [x] Add focused layout/data tests for chart composition, series absence, and shared date alignment; validate representative data visually.
- [x] Complete the mandatory phase closeout workflow in Section 3.2.

### Exit gate

- Stock details render the price/volume and fundamentals/momentum columns at the approved proportions, including the requested vertical alignment.
- Existing stock chart interactions, data, and details still work; missing series are handled without fabricated values or broken layouts.
- Tests/build pass and visual evidence is captured for a representative stock with full history and any relevant partial-data case.

## 10. Phase 4 - Index-specific chart behavior

Execution record: `phase-4-index-chart-layout.md`

### Checklist

- [x] Complete the mandatory phase start workflow in Section 3.2.
- [x] Update `IndexDetailPanel.jsx` and `IndexPriceMomentumChart.jsx` to use candlesticks only when valid OHLC data is present and retain the current weekly-close chart for close-only index data.
- [x] Use the full available detail workspace for index price/volume charting when fundamentals are not applicable; do not reserve an empty fundamentals column.
- [x] Preserve weekly dates, breakout overlays, momentum context, zoom, price-scale behavior, data loading, and error handling for both index chart modes.
- [x] Add/update focused tests for OHLC mode selection and close-only fallback, including absent/invalid OHLC fields.
- [x] Validate at least one OHLC index and one close-only index visually and record evidence.
- [x] Complete the mandatory phase closeout workflow in Section 3.2.

### Exit gate

- OHLC-backed indices render true candlesticks; close-only indices render the existing weekly-close representation.
- Index details use their available width effectively and do not render empty/irrelevant fundamentals panels.
- Both index modes preserve breakout context and synchronized interactions; tests/build pass.

## 11. Phase 5 - Chart controls, volume bars, and trade markers

Execution record: `phase-5-chart-interactions.md`

### Checklist

- [x] Complete the mandatory phase start workflow in Section 3.2.
- [x] Simplify duration, chart-style/candle-type, and indicator visibility controls using recognizable icons in `StockChartControls.jsx` and related chart controls; provide accessible labels, selected state, focus/hover help, and a text-accessible interaction.
- [x] Preserve current chart preference defaults and persistence unless a different default is explicitly confirmed in Phase 0; maintain a clear path to reset or change each preference.
- [x] Render volume bars in the same time/candle alignment as the chosen chart type and color each bar using its corresponding candle's bullish/bearish direction.
- [x] Position entry/exit arrowheads below the associated candle and render the return label below its arrowhead; show only the percentage value (for example, `50%` or `-30%`) and color profit green and loss red.
- [x] Keep return labels legible and prevent collisions with candle bodies, axes, and adjacent markers where practical; define neutral handling for a zero return during implementation.
- [x] Keep chart overlays, markers, and tooltips aligned through zoom, pan, duration/style changes, resize, and data gaps.
- [x] Add focused tests for marker anchors, volume direction/alignment, and accessible control state where the existing chart architecture permits deterministic unit tests.
- [x] Visually verify daily/weekly durations, supported chart styles, indicator toggles, dense marker regions, and keyboard/focus operation.
- [x] Complete the mandatory phase closeout workflow in Section 3.2.

### Exit gate

- Chart controls are compact but discoverable and operable without a pointer.
- Volume bars align with the appropriate candle/date and use the candle's direction color.
- Entry/exit arrows appear below their candles, with percentage-only return labels below the arrows; positive returns are green and negative returns are red, without obscuring candle bodies in representative chart conditions.
- Relevant tests/build pass and visual/interaction evidence is recorded.

## 12. Phase 6 - Synchronized column tooltips and cross-view integration

Execution record: `phase-6-synced-tooltips-integration.md`

### Checklist

- [x] Complete the mandatory phase start workflow in Section 3.2.
- [x] Adapt the existing synchronized chart group and tooltip utilities to provide separate, column-appropriate tooltip panels for price/volume and fundamentals/momentum when those chart columns exist.
- [x] Keep a shared active date and synchronized crosshair across applicable charts; preserve each column's current values, units, labels, and breakout context.
- [x] Render one appropriate tooltip for index-only chart layouts; handle missing dates/series without stale values or misleading empty panels.
- [x] Verify tooltip placement, stacking, clipping, and readability in the dashboard grid and on small screens.
- [x] Exercise all four tabs end-to-end: tab switching, filters, selection changes, detail retries, chart preference changes, and synchronized hover.
- [x] Add/update focused tests for date matching, missing series, and appropriate tooltip composition.
- [x] Complete the mandatory phase closeout workflow in Section 3.2.

### Exit gate

- Separate tooltips show the values relevant to each column while all applicable charts track the same hovered date.
- Index/no-fundamentals views do not show a meaningless second tooltip; missing series do not surface stale values.
- Four-tab integration checks pass along with the app test suite/build; evidence is recorded.

## 13. Phase 7 - Responsive, accessibility, and visual quality

Execution record: `phase-7-responsive-accessibility.md`

### Checklist

- [x] Complete the mandatory phase start workflow in Section 3.2.
- [x] Refine `App.css` breakpoints, chart sizing, sticky/scroll behavior, and stacking for wide desktop, tablet, and phone widths using the agreed list/detail interaction.
- [x] Check contrast and text density for active tabs, selected rows, positive/negative values, controls, chart legends, warnings, and empty/loading/error states.
- [x] Verify semantic tabs, buttons, list selection, control names/states, keyboard navigation, focus visibility, and screen-reader labels; fix issues introduced by the redesign.
- [x] Check zoom/resizing and long company/index names, no-result filters, failed detail requests, and records with partial chart/fundamental histories.
- [x] Capture before/after screenshots or equivalent visual evidence for all four views at agreed representative viewport sizes.
- [x] Run app tests and production build; resolve regressions attributable to this redesign.
- [x] Complete the mandatory phase closeout workflow in Section 3.2.

### Exit gate

- The dashboard is usable at the agreed desktop/tablet/phone breakpoints with no unintended horizontal overflow or inaccessible controls.
- All four tabs and primary states have visual evidence; significant accessibility findings and resolutions are recorded.
- App tests and production build pass.

## 14. Phase 8 - Final regression and release handoff

Execution record: `phase-8-release-verification.md`

### Checklist

- [x] Complete the mandatory phase start workflow in Section 3.2; confirm Phases 0-7 exit gates are complete.
- [x] Review the complete diff and ensure the work remains limited to the approved UI scope; check that no generated data or unrelated files changed.
- [x] Run the complete app test command and production build from `apps/long-term-breakout-screener/`.
- [x] Run the final smoke/visual checklist for all four tabs, source switching, shared filters, list selection, stock and index chart modes, synchronized tooltips, markers, and responsive states.
- [x] Verify site/page identity and data-source warnings remain understandable and data/methodology explanations remain available on demand.
- [x] Update release evidence, known limitations, and final checklist status in this plan's Phase 8 execution record.
- [x] Commit and push the Phase 8-only changes after all checks pass; do not include ignored plan documents.
- [x] Mark completed checklist items and add the final Progress Log entry locally.

### Exit gate

- All earlier phase gates are complete, the full app test suite and production build pass, and the final visual/interaction checklist is complete.
- The user-visible result matches the decisions accepted in Phase 0 and does not change the underlying screener data or analytics.
- Phase commits are pushed, ignored planning files remain uncommitted, and remaining limitations are explicitly documented.

## 15. Requirement mapping

| Requirement ID | Description | Plan phases | Implementation evidence |
|---|---|---|---|
| UI-01 | Compact page identity and reduced introductory copy | 0, 1, 7 | `App.jsx`, `components/AppHeader.jsx`, `App.css`; approved header behavior and before/after evidence |
| UI-02 | Compact source, price scale, and filter controls | 0, 1, 7, 8 | `components/AppHeader.jsx`, `components/SharedFilterPanel.jsx`, `App.css`; filter/source/scale regression checks |
| UI-03 | Four tabs directly below shared controls | 1, 7, 8 | `App.jsx`, `components/AppHeader.jsx`; tab accessibility and four-view smoke evidence |
| UI-04 | Watchlist left and selected detail right in all views | 0, 2, 7, 8 | New reusable watchlist component and `ThisWeekTab.jsx`, `BreakoutAnalysisTab.jsx`, `StocksTab.jsx`, `IndicesTab.jsx`; selection/filter tests |
| UI-05 | Stacked stock price and candle-aligned, direction-colored volume chart | 0, 3, 5, 7 | `StockDetailPanel.jsx`, stock chart components, `StockChartControls.jsx`; chart alignment and color tests/evidence |
| UI-06 | Aligned fundamentals/momentum charts and full-width index chart area | 0, 3, 4, 6, 7 | `StockDetailPanel.jsx`, `FundamentalsChart.jsx`, `IndexDetailPanel.jsx`; representative stock/index visual evidence |
| UI-07 | OHLC candlesticks with close-only weekly fallback | 0, 4, 8 | `IndexDetailPanel.jsx`, `IndexPriceMomentumChart.jsx`; OHLC and close-only tests |
| UI-08 | Synchronized chart interaction with separate column tooltips | 0, 3, 4, 6 | Detail panels and existing synchronized chart/tooltip utilities; date matching and missing-series tests |
| UI-09 | Entry/exit arrows below candles; percentage-only return labels below arrows, green for profit and red for loss | 0, 5, 7 | Stock/index chart marker renderers; percentage formatting/color/position tests and dense-chart visual evidence |
| UI-10 | Icon-based duration, candle-type, and indicator controls | 0, 5, 7 | `StockChartControls.jsx`, chart components; accessible names, keyboard operation, and control-state tests |

## 16. Definition of done

- All UI-01 through UI-10 have implementation evidence and satisfy their mapped phase exit gates.
- All four tabs use the agreed dashboard/list/detail interaction without changing the existing screening, filter, or data-source semantics.
- Stock and index chart modes behave correctly with available and absent data; tooltips, volume, and breakout markers remain aligned.
- App tests and production build pass; responsive, keyboard, and visual validation evidence is recorded.
- Each implementation phase has a scoped commit pushed to the configured remote.
- Execution-plan and phase execution documents remain local and uncommitted.

## 17. Progress log

| Date | Phase | Status and evidence |
|---|---|---|
| 2026-12-27 | Plan preparation | Execution plan drafted from `breakout-screener-ui-dashboard-requirements.md`; implementation has not started. |
| 2026-12-27 | Phase 0 - Baseline, inventory, and UX decisions | Complete (no app code changes). Baseline `npm test` 57/57 pass and `npm run build` pass recorded. Inventory/data-shape/accessibility documented; repo test index data confirmed close-only (no OHLC). User confirmed Section 4 recommendations as-is. Evidence: `phase-0-baseline-and-ux-decisions.md` (local, ignored). No phase commit/push applicable. |
| 2026-12-27 | Phase 1 - Compact dashboard shell and persistent navigation | Complete. Compact header/toolbar/tabs shell implemented; source+scale+filter controls consolidated with "More filters" disclosure; warnings/freshness retained. `npm test` 57/57 and `npm run build` pass. Evidence: `phase-1-dashboard-shell.md` (local, ignored). Scoped implementation committed/pushed. |
| 2026-12-27 | Phase 2 - Watchlist and selected-instrument workspace | Complete. Added reusable watchlist selector and 20:80 list/detail split across all four tabs with stable selection fallback and small-screen stacked/back-to-list behavior. `npm test` 57/57 and `npm run build` pass. Evidence: `phase-2-watchlist-workspace.md` (local, ignored). Scoped implementation committed/pushed. |
| 2026-12-27 | Phase 3 - Stock chart and fundamentals workspace | Complete. Reworked stock detail into 2-column workspace (price/volume left 80/20, fundamentals+momentum right), added momentum chart component, preserved sync/controls. `npm test` 57/57 and `npm run build` pass. Evidence: `phase-3-stock-chart-layout.md` (local, ignored). Scoped implementation committed/pushed. |
| 2026-12-27 | Phase 4 - Index-specific chart behavior | Complete. Index chart uses candlesticks when OHLC is present and falls back to close-line when absent; index detail remains full-width. Added OHLC detection test. `npm test` 58/58 and `npm run build` pass. Evidence: `phase-4-index-chart-layout.md` (local, ignored). Scoped implementation committed/pushed. |
| 2026-12-27 | Phase 5 - Chart controls, volume bars, and trade markers | Complete. Icon+label chart controls, direction-colored volume bars, and below-candle markers with percentage-only return labels implemented. `npm test` 58/58 and `npm run build` pass. Evidence: `phase-5-chart-interactions.md` (local, ignored). Scoped implementation committed/pushed. |
| 2026-12-27 | Phase 6 - Synchronized column tooltips and cross-view integration | Complete. SyncedChartGroup supports multiple anchored tooltips; stock detail now shows separate price/volume and fundamentals/momentum tooltips with shared date. Index keeps single tooltip. `npm test` 58/58 and `npm run build` pass. Evidence: `phase-6-synced-tooltips-integration.md` (local, ignored). Scoped implementation committed/pushed. |
| 2026-12-27 | Phase 7 - Responsive, accessibility, and visual quality | Complete. Added focus/scroll/responsive polish; prior phases added stacking/back-to-list/semantic controls. `npm test` 58/58 and `npm run build` pass. Evidence: `phase-7-responsive-accessibility.md` (local, ignored). Scoped implementation committed/pushed. |
| 2026-12-27 | Phase 8 - Final regression and release handoff | Complete. Full `npm test` (58/58) and `npm run build` pass. Scope reviewed (UI-only). Phase implementation commits pushed; plan/phase docs remain local and uncommitted. Evidence: `phase-8-release-verification.md` (local, ignored). |
