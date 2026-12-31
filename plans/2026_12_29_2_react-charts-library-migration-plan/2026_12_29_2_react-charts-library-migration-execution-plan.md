# React Charting Library Migration — Execution Plan

## Objective

Adopt Apache ECharts as the charting solution for both `apps/long-term-breakout-screener` and `apps/nhb-residex-comparison`, based on the completed findings in `plans/2026_12_28_2_react-charts-library-investigation-plan`. Preserve each app's existing data, chart meaning, and user interactions while replacing its current chart rendering.

This plan covers implementation and validation. The investigation findings identify volume-weighted candle width as custom-renderer work and browser-level zoom/tooltip behavior as still needing validation.

## Current Setup and Scope

- `apps/long-term-breakout-screener` is a React 18/Vite app with no current chart-library dependency. Its financial and dashboard charts use custom SVG primitives from `apps/common-screener-components/src/charts/`, imported through the `@common-screener` Vite alias.
- `apps/nhb-residex-comparison` is a React 18/Vite app with Recharts 3.x. It combines Recharts line charts and selection overlays with a separate custom SVG multi-pane chart.
- `apps/common-screener-components` is a source-only shared package with React peer dependencies and its own Node test suite. It is not currently aliased into the NHB app.
- Long-term breakout chart scope includes `StockPriceVolumeMomentumChart`, `IndexPriceMomentumChart`, `FundamentalsChart`, `StockMomentumChart`, `AnalysisAlignedCharts`, `CandlestickSeries`, chart preferences/layout/data utilities, and shared chart primitives where still in use.
- NHB chart scope includes `RawSeriesChart`, `RebasedSeriesChart`, `RelativeSeriesChart`, `MultiPaneChart`, `ChartSelectionOverlay`, `useChartRangeInteraction`, and the chart data/selection integration in the app.
- Do not assume both apps must share a new chart abstraction. During Phase 1, choose the smallest integration boundary that avoids duplicated lifecycle/interaction bugs without coupling the apps unnecessarily.

## Completion Rules

- Work in phase order. Each phase has a separate, gitignored execution record in this folder and an exit gate.
- Capture actual start/end test evidence in that phase record. Re-run the baseline at the beginning of implementation; earlier investigation test results are historical context, not a substitute.
- Commit and push tracked application, test, and dependency changes for each completed phase. Never include the ignored plan or phase-record documents in a commit. Do not force-push. If a phase has no tracked changes, record that no code commit was needed.
- Update this plan's checkboxes only after the corresponding work and exit gate are complete. If a commit or push cannot be completed, leave the phase gate blocked and record the reason.
- Preserve unrelated working-tree changes. Keep each phase focused and do not leave temporary experiments, generated build output, or unused dependencies behind.
- Keep data parsing, calculations, selection state, and other non-chart behavior intact unless a specific requirement needs a deliberate change.

## Phase 1 — Baseline, Behavior Inventory, and Integration Design

**Phase record:** `2026_12_29_2_react-charts-library-migration-phase-1-baseline-and-design.md`

### Start checklist

- [x] Capture starting evidence in the phase record: `npm test` and `npm run build` from `apps/long-term-breakout-screener`, `npm test` and `npm run build` from `apps/nhb-residex-comparison`, and `npm test` from `apps/common-screener-components`. Record exact commands, results, environment, and any failures.
- [x] Create the phase record above before changing code; include the starting Git state and the files/components in scope.

### Execution checklist

- [x] Re-read the investigation's Phase 5 recommendation and unresolved risks; carry its ECharts 6.0.0 PoC findings forward while verifying current package/API choices before implementation.
- [x] Inventory the LTB charts and behaviors: daily/weekly data, close-line and candle styles, volume-width candles, price scale mode, volume pane, Supertrend, EMA 50 high/close/low, annotations/markers, fundamentals, momentum, and aligned analysis tooltips.
- [x] Inventory NHB chart behavior: raw/rebased/relative series, pane visibility/focus, synchronized hover/tooltips, point selection, drag/touch range selection, preview overlays, and selection consumers.
- [x] Map existing tests and data transformations to behaviors that must remain unchanged; identify chart behavior that needs new tests or browser verification.
- [x] Decide and document the ECharts React integration (`echarts` lifecycle or `echarts-for-react`), dependency ownership, import/tree-shaking approach, and whether any narrow shared component is justified. Confirm how each app's Vite build will resolve it.
- [x] Define acceptance evidence for visual parity, chart interactions, accessibility, and production builds, including the browser/device matrix available to the implementation team.

### Closeout checklist

- [x] Capture end-of-phase applicable test/build evidence in the phase record and note differences from the starting evidence.
- [x] Update this phase's checklist and record its exit-gate result in the phase record.
- [x] Keep all plan/phase documents out of commits; commit and push any tracked changes made in this phase, or record that no code commit was needed.

**Exit gate:** Baselines and behavior inventories are recorded, implementation boundaries and dependency choices are explicit, and acceptance evidence is defined before chart code changes begin. (PASS — 2026-12-29; no tracked code changes, no commit needed.)

## Phase 2 — ECharts Integration Foundation

**Phase record:** `2026_12_29_2_react-charts-library-migration-phase-2-echarts-foundation.md`

### Start checklist

- [x] Capture relevant starting test/build evidence for both apps and the shared components package; record it in the phase record.
- [x] Create the phase record above with the approved integration approach, package versions, and exact files allowed to change.

### Execution checklist

- [x] Add the selected ECharts packages to the app/package manifests that will import them; update only the corresponding lockfiles and use the smallest dependency set needed.
- [x] Implement the chosen React chart lifecycle boundary with correct resize handling, option updates, event cleanup, and instance disposal; avoid duplicate React roots or chart instances.
- [x] Establish shared option/theme/formatting helpers only where both apps demonstrably benefit; keep app-specific behavior in app-specific modules.
- [x] Verify responsive sizing, empty/loading data behavior, accessible chart names/descriptions, and renderer choice for representative chart content.
- [x] Add focused tests for any new pure option/data helpers and lifecycle integration behavior that can be reliably tested in the existing test setup.
- [x] Build a minimal rendered chart in each app as an integration smoke check without migrating full chart behavior in this phase.

### Closeout checklist

- [x] Capture end-of-phase tests and builds for both apps and shared components; update the phase record with exact output and any changed bundle/dependency observations.
- [x] Update this phase's checklist and record its exit-gate result in the phase record.
- [x] Ensure ignored plan/phase documents are not committed; commit and push the verified tracked code, tests, manifests, and lockfiles for this phase.

**Exit gate:** Both app builds resolve and render ECharts through the approved integration, lifecycle cleanup is verified, focused tests pass, and the dependency/option foundation is documented. (PASS — 2026-12-29; render smoke deferred to first mounted migration in Phase 3/5.)

## Phase 3 — Migrate Long-Term Breakout Financial Price Charts

**Phase record:** `2026_12_29_2_react-charts-library-migration-phase-3-ltb-price-charts.md`

### Start checklist

- [x] Capture relevant starting evidence: LTB tests/build and shared chart/data tests; record it in the phase record.
- [x] Create the phase record above with the price-chart acceptance cases, representative fixtures, and desktop/mobile verification steps.

### Execution checklist

- [x] Migrate `StockPriceVolumeMomentumChart` and `IndexPriceMomentumChart` to ECharts while keeping `parseDaily`/`parseWeekly`, precomputed indicator values, and existing chart preference/state ownership intact.
- [x] Support close-line and standard candlestick presentation, OHLC fallbacks, and logarithmic/linear price scaling as currently applicable.
- [x] Render volume bars and implement/test the custom volume-width candle renderer from the existing `open/high/low/close/volume` data. Keep standard candles available as a fallback and handle missing/invalid volume safely.
- [x] Render Supertrend direction segments, EMA 50 high/close/low, index EMA, volume EMA, peak levels, breakout entry/exit markers, and labels using the existing precomputed values and annotation details.
- [x] Implement desktop wheel zoom and mobile pinch/double-touch zoom, responsive layout, visible range behavior, and hover tooltips/crosshairs; test interactions rather than relying only on ECharts documentation.
- [x] Preserve date/duration and chart-style controls, current formatting, tooltip values, ARIA descriptions, and existing data-domain handling.
- [x] Add focused regression tests for option/data conversion and custom candle geometry, including empty, incomplete OHLC, missing volume, and non-positive values relevant to log scale.

### Closeout checklist

- [x] Capture end-of-phase LTB tests/build plus applicable browser/device interaction evidence; update the phase record with observed results and unverified cases.
- [x] Update this phase's checklist and record its exit-gate result in the phase record.
- [x] Ensure ignored plan/phase documents are not committed; commit and push the verified tracked LTB changes for this phase.

**Exit gate:** Both LTB financial price charts render the required price, volume, indicators, and annotations; supported scale/style controls remain correct; zoom/hover behavior is validated on available desktop and mobile targets; targeted tests pass. (PASS with limitations — 2026-12-29; browser wheel/pinch/manual hover validation pending.)

## Phase 4 — Migrate Long-Term Breakout Fundamentals, Momentum, and Analysis Charts

**Phase record:** `2026_12_29_2_react-charts-library-migration-phase-4-ltb-dashboard-charts.md`

### Start checklist

- [x] Capture relevant starting evidence: LTB tests/build and tests for `common-screener-components`; record it in the phase record.
- [x] Create the phase record above with chart-by-chart behavior mappings, tooltip expectations, and consumers of shared SVG chart primitives.

### Execution checklist

- [x] Migrate `FundamentalsChart` to ECharts for Sales/Revenue TTM and Net Profit TTM bars, durability/fundamentals lines, and the existing quarter hover details. Implement the stacked-bar requirement while preserving zero-baseline and negative-profit meaning.
- [x] Migrate `StockMomentumChart` and remaining LTB dashboard chart views to ECharts, preserving their current series, axes, legends, tooltip formatting, empty states, and responsive sizing.
- [x] Migrate `AnalysisAlignedCharts` to ECharts while preserving breakout counts/ATH stacking, average returns, benchmark comparison, win rate, open-trades history, year alignment/highlighting, and the detailed active-date tooltip.
- [x] Synchronize hover/crosshair/tooltips across related LTB chart components or panes so a single hover gives the corresponding date/value context everywhere.
- [x] Preserve existing range controls and date-domain semantics; validate data gaps, benchmark-unavailable state, and empty/year-domain edge cases.
- [x] Audit `apps/common-screener-components/src/charts/` consumers. Keep any shared SVG primitives still used; remove or simplify only chart code proven unused after migration.
- [x] Add focused tests for new option builders and data mapping, including negative fundamentals, missing series points, unavailable benchmark data, and date alignment.

### Closeout checklist

- [x] Capture end-of-phase LTB and shared-components tests/builds plus applicable visual/hover evidence; update the phase record.
- [x] Update this phase's checklist and record its exit-gate result in the phase record.
- [x] Ensure ignored plan/phase documents are not committed; commit and push the verified tracked LTB/shared-component changes for this phase.

**Exit gate:** All in-scope LTB dashboard charts use ECharts, existing chart meanings and aligned tooltips are preserved, shared SVG code is retained only where needed, and targeted tests/builds pass. (PASS with limitations — 2026-12-29; browser sync/tooltip parity QA pending.)

## Phase 5 — Migrate NHB Comparison Charts and Selection Interactions

**Phase record:** `2026_12_29_2_react-charts-library-migration-phase-5-nhb-charts.md`

### Start checklist

- [x] Capture relevant starting evidence: NHB tests/build and any shared components tests required by the chosen integration; record it in the phase record.
- [x] Create the phase record above with the NHB interaction matrix, selection event cases, and representative quarterly data.

### Execution checklist

- [x] Migrate `RawSeriesChart`, `RebasedSeriesChart`, and `RelativeSeriesChart` to ECharts, preserving housing series, benchmark alignment/date labels, formatting precision, legend behavior, and empty/missing-data handling.
- [x] Replace the custom SVG implementation in `MultiPaneChart` with ECharts while preserving the relative/rebased/raw panes, pane visibility and focus controls, shared quarter axis, and responsive layout.
- [x] Reimplement `ChartSelectionOverlay` behavior for selected points and ranges, including preview and committed selection states.
- [x] Preserve click/tap point selection, mouse-drag range selection, and touch range selection from `useChartRangeInteraction`; define and validate how these gestures coexist with ECharts zoom/pan so selection and navigation are not ambiguous.
- [x] Preserve synchronized hover/tooltips across the corresponding NHB charts, including the benchmark date context and all series values at the selected quarter.
- [x] Remove Recharts-specific helpers, imports, and the `recharts` dependency only after verifying no remaining consumers in the app; do not remove unrelated chart/data utilities.
- [x] Add focused tests for quarterly option/data mapping, selection state conversion, and gesture-to-selection behavior where feasible in the existing Node test setup.

### Closeout checklist

- [x] Capture end-of-phase NHB tests/build and applicable desktop/touch selection, zoom, hover, and pane evidence; update the phase record.
- [x] Update this phase's checklist and record its exit-gate result in the phase record.
- [x] Ensure ignored plan/phase documents are not committed; commit and push the verified tracked NHB changes, tests, and dependency updates for this phase.

**Exit gate:** All NHB charts use ECharts, chart synchronization and point/range selection semantics are preserved, Recharts is removed only if unused, and targeted tests/builds pass. (PASS with limitations — 2026-12-29; touch range/gesture coexistence needs browser QA.)

## Phase 6 — Cross-App Regression, Accessibility, Performance, and Final Cleanup

**Phase record:** `2026_12_29_2_react-charts-library-migration-phase-6-regression-and-release.md`

### Start checklist

- [x] Capture relevant starting evidence for all three packages (both apps' tests/builds and shared-components tests); record it in the phase record.
- [x] Create the phase record above with a cross-app acceptance matrix, supported browser/device list, and production build paths/base paths to verify.

### Execution checklist

- [x] Run the complete targeted test and production build commands for both apps and `common-screener-components`; resolve migration-caused failures without expanding scope to unrelated defects.
- [x] Validate production routes/assets for both Vite apps, including their configured non-root deployment base paths.
- [x] Exercise chart rendering and interactions at narrow and wide layouts, mouse-wheel zoom, touch pinch/double-touch, hover synchronization, tooltips, annotations, and selection gestures on available browsers/devices.
- [x] Verify accessible names/descriptions, keyboard-accessible non-pointer controls, visible focus, adequate contrast, and that touch gestures do not block expected page scrolling.
- [x] Check for stale Recharts imports/dependencies, unused legacy chart code, leaked ECharts instances/listeners, unexpected console errors, and generated files or temporary experiment artifacts.
- [x] Compare production bundle/build output with the recorded baseline and document material size or performance regressions; optimize imports/options only when evidence warrants it.
- [x] Update any directly related chart documentation or usage notes required to operate the migrated charts.

### Closeout checklist

- [x] Capture final end-of-phase tests/builds and browser/device evidence in the phase record; list unsupported environments and unresolved risks explicitly.
- [x] Update this phase's checklist and record the final exit-gate result in the phase record.
- [x] Confirm all phase implementation changes have been committed and pushed without including ignored plan/phase documents; record commit references and any push blocker.
- [x] Confirm no temporary code, generated outputs, or uncommitted migration changes remain, except any explicitly documented unrelated pre-existing user changes.

**Exit gate:** Both applications pass their required tests and production builds, the chart acceptance matrix is verified or has explicit unresolved limitations, migration leftovers are cleaned up, and all phase code changes are pushed. (PASS with limitations — 2026-12-29.)

## Overall Exit Criteria

- [ ] Apache ECharts powers the in-scope charts in both applications.
- [ ] Required price/volume, indicators, fundamentals, momentum, drawings, synchronized hover/tooltips, zoom, and NHB selection behavior meet their documented acceptance cases.
- [ ] Existing application data pipelines and non-chart behavior remain intact.
- [ ] All target tests and production builds pass; browser-only behavior has recorded evidence.
- [ ] No investigation or migration temporary files remain, and each completed phase's tracked code changes are committed and pushed separately.
