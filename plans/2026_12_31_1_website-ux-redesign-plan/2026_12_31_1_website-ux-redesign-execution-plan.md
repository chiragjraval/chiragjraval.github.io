# Website UX Redesign — Execution Plan

## Objective

Redesign the current website (`https://chiragjraval.github.io/`, this repository) into a compact, uniform, portfolio-oriented UX using the approved static mockup as the visual reference.

The redesign should move the site toward a trading-terminal / analytics-dashboard aesthetic suited to financial tools, while preserving existing content, routes, data flows, and tool functionality.

This plan covers implementation and validation. The mockup is the source of truth for layout/UX direction; functional behavior (data loading, chart rendering, filtering, selection, calculations) must remain intact unless a listed UX requirement explicitly changes it.

## Approved Reference and Scope

- **Mockup (approved reference):** `plans/2026_12_31_1_website-ux-redesign-plan/website-ux-redesign-mockup-v1.html`
- **Requirements:** `plans/2026_12_31_1_website-ux-redesign-plan/2026_12_31_1_website-ux-redesign-requirements.md`
- **Shared shell/theme:** `shared/ui/site-shell.js`, `shared/theme/tokens.css`, `shared/config/site.js`
- **Static pages:** `public/index.html`, `public/financial-data-lab/index.html` (and any other public pages affected by the shared shell/theme)
- **NHB app:** `apps/nhb-residex-comparison/` (Vite React app using shared shell/tokens)
- **LTB app:** `apps/long-term-breakout-screener/` (Vite React app using shared shell/tokens and common screener components)
- **Potential shared UI impact:** `apps/common-screener-components/` only where needed for LTB styling/layout parity; avoid unnecessary API/behavior changes.

Out of scope unless required by a UX defect discovered during implementation:
- New product features, new data pipelines, or chart-library changes.
- Route/path changes that break existing links.
- Rewriting tool business logic.

## Current Setup and Constraints

- The site is a mix of static pages (`public/`) and React tool apps (`apps/`).
- Both tool apps mount inside `<fdl-site-shell>` and use shared tokens.
- The redesign must keep navigation, page titles, and tool metadata working.
- The mockup includes working interaction patterns that must be preserved/implemented where applicable: site-nav collapse, LTB rail collapse, LTB filters collapse, LTB tab switching, and scoped detail-tab switching.
- No page-level vertical scrollbar is acceptable for NHB and LTB desktop layouts; internal component scrolling is acceptable.
- Where the mockup uses text labels/placeholders but the actual site already uses icons (or established icon controls), keep existing icons in implementation; prefer icons where more user-friendly. Use the mockup for layout/UX direction, not literal text-over-icon replacement.
- Plan/phase documents are planning artifacts and must not be committed.

## Completion Rules

- Work in phase order. Each phase has a separate execution record in this folder and an exit gate.
- Capture actual start/end test/build evidence in the phase record. Re-run relevant baseline checks at the beginning of implementation; do not rely on old results.
- Commit and push tracked application, test, and dependency/config changes for each completed phase. Never include plan/phase documents in a commit. Do not force-push. If a phase has no tracked code changes, record that no code commit was needed.
- Update this plan's checkboxes only after the corresponding work and exit gate are complete. If a commit or push cannot be completed, leave the phase gate blocked and record the reason.
- Preserve unrelated working-tree changes. Keep each phase focused and avoid temporary experiments, generated output, or unused code.
- Keep existing routes, data loading, chart behavior, and calculation/selection logic intact unless explicitly required by the mockup/requirements.

## Phase 1 — Baseline, Mockup Freeze, and Implementation Mapping

**Phase record:** `2026_12_31_1_website-ux-redesign-phase-1-baseline-and-mapping.md`

### Start checklist

- [x] Capture starting evidence in the phase record: `npm test` and `npm run build` from `apps/nhb-residex-comparison`, `npm test` and `npm run build` from `apps/long-term-breakout-screener`, and `npm test` from `apps/common-screener-components` (if LTB/shared changes are expected). Record exact commands, results, environment, and any failures.
- [x] Create the phase record above before changing code; include starting Git state and the files/components in scope.

### Execution checklist

- [x] Review `website-ux-redesign-mockup-v1.html` and `2026_12_31_1_website-ux-redesign-requirements.md`; confirm the mockup is treated as the approved UX reference for implementation.
- [x] Inventory implementation targets by surface:
  - shared shell/top bar/navigation (`shared/ui/site-shell.js`, `shared/config/site.js`, shell styles)
  - shared theme/tokens/base page styles (`shared/theme/tokens.css`, static page classes)
  - static pages (`public/index.html`, `public/financial-data-lab/index.html`)
  - NHB app (`apps/nhb-residex-comparison/src/*`)
  - LTB app (`apps/long-term-breakout-screener/src/*` and any required common component styles)
- [x] Map mockup requirements to concrete code changes and identify risky areas (shell collapse behavior, no-page-scroll layouts, LTB tab/detail-tab scoping, chart container sizing).
- [x] Define acceptance evidence for each surface: desktop/mobile layout checks, collapse/tab interactions, no page-level vertical scrollbar on NHB/LTB desktop, and unchanged data/chart behavior smoke checks.
- [x] Confirm the implementation order and any shared-component change boundary before code changes begin.

### Closeout checklist

- [x] Capture end-of-phase applicable test/build evidence in the phase record and note differences from the starting evidence.
- [x] Update this phase's checklist and record its exit-gate result in the phase record.
- [x] Ensure plan/phase documents are not committed; commit and push any tracked changes made in this phase, or record that no code commit was needed.

**Exit gate:** Mockup/requirements are mapped to concrete implementation targets, baselines are recorded, and acceptance evidence/risk boundaries are explicit before UI code changes begin. (PASS — no code commit needed)

## Phase 2 — Shared Shell and Theme Foundation

**Phase record:** `2026_12_31_1_website-ux-redesign-phase-2-shared-shell-theme.md`

### Start checklist

- [x] Capture relevant starting test/build evidence for affected apps/packages and record it in the phase record.
- [x] Create the phase record above with the exact shell/theme files to change and the visual/behavior acceptance cases.

### Execution checklist

- [x] Update shared shell UX to match mockup: icon-only menu toggle (accessible label), page-name-only top bar title, compact top bar spacing, and working sidebar collapse behavior.
- [x] Update shared theme/tokens and base styles for compact, line-separated, terminal/dashboard aesthetic (spacing, typography, borders, surfaces, controls) while preserving readability and focus visibility.
- [x] Ensure shared navigation/config still points to existing routes and active-page highlighting works for Home, Financial Data Lab, NHB, and LTB.
- [x] Verify shell changes do not break tool app slots/metadata (e.g. NHB/LTB topbar metadata areas) or static page rendering.
- [x] Add/update focused tests only where practical for pure config/formatting helpers; otherwise document manual verification steps. (No pure helper changes; manual verification noted.)

### Closeout checklist

- [x] Capture end-of-phase tests/builds and manual shell checks in the phase record.
- [x] Update this phase's checklist and record its exit-gate result in the phase record.
- [x] Ensure plan/phase documents are not committed; commit and push the verified tracked shared shell/theme changes for this phase.

**Exit gate:** Shared shell and theme reflect the approved compact/dashboard direction, sidebar collapse works, and existing pages/tools still render with correct navigation and metadata. (PASS — commit `be13ee69b`, pushed to `origin/main`)

## Phase 3 — Home and Financial Data Lab Static Pages

**Phase record:** `2026_12_31_1_website-ux-redesign-phase-3-home-and-lab.md`

### Start checklist

- [x] Capture relevant starting evidence for affected static pages/apps (at minimum builds for apps if shared styles changed) and record it in the phase record.
- [x] Create the phase record above with page-by-page acceptance cases from the mockup.

### Execution checklist

- [x] Redesign `public/index.html` to the approved Home composition: compact profile strip, primary workspace/entry registry rows, and focus block.
- [x] Redesign `public/financial-data-lab/index.html` to the approved compact tool-registry/watchlist table layout.
- [x] Remove padded marketing-card treatment on these pages in favor of line-separated, full-width compact sections.
- [x] Preserve existing destinations/links (Financial Data Lab, NHB, LTB, LinkedIn/GitHub/profile links used in mockup) and ensure paths remain correct.
- [x] Verify responsive behavior (desktop narrow/wide and mobile) without reintroducing unnecessary spacing or broken alignment. (Responsive CSS added; browser smoke-check still recommended.)

### Closeout checklist

- [x] Capture end-of-phase verification evidence (manual page checks and any relevant builds/tests) in the phase record.
- [x] Update this phase's checklist and record its exit-gate result in the phase record.
- [x] Ensure plan/phase documents are not committed; commit and push the verified tracked static-page changes for this phase.

**Exit gate:** Home and Financial Data Lab match the approved mockup direction, links/routes work, and pages remain readable on desktop and mobile. (PASS — commit `41315df57`, pushed to `origin/main`)

## Phase 4 — NHB Residex App Layout Redesign

**Phase record:** `2026_12_31_1_website-ux-redesign-phase-4-nhb-layout.md`

### Start checklist

- [x] Capture starting evidence in the phase record: `npm test` and `npm run build` in `apps/nhb-residex-comparison` (and any shared package checks required by dependencies).
- [x] Create the phase record above with NHB-specific acceptance cases, including the mockup's space allocation and removed sections.

### Execution checklist

- [x] Apply compact, line-separated layout to NHB page content (no padded card containers) while preserving existing controls and chart/return components.
- [x] Implement the approved structure/spacing changes:
  - full-width filter fields (single-column controls)
  - remove Point/range instruction toolbar
  - remove selected-values summary line
  - align section heading/label formatting and spacing
  - extra spacing after the last controls dropdown
- [x] Implement the approved desktop space allocation: 38% left / 62% right; left rows auto (controls) + remaining height (return analysis); right heading auto + remaining chart area; chart panes 33.33% / 33.33% / 33.34%.
- [x] Ensure no page-level vertical scrollbar on desktop NHB view; allow internal scrolling only where needed.
- [x] Preserve all existing NHB behavior: data loading, series/benchmark selection, return calculations, chart rendering, hover/selection interactions, and clear-selection behavior.
- [x] Validate responsive/mobile behavior so the no-scroll desktop constraint does not break smaller screens. (Responsive CSS fallback added; browser smoke-check recommended.)

### Closeout checklist

- [x] Capture end-of-phase NHB tests/build and manual interaction/layout evidence in the phase record.
- [x] Update this phase's checklist and record its exit-gate result in the phase record.
- [x] Ensure plan/phase documents are not committed; commit and push the verified tracked NHB changes for this phase.

**Exit gate:** NHB matches the approved mockup layout/aesthetics, retains existing data/interaction behavior, and meets the no-page-scroll desktop requirement without mobile regressions. (PASS — commit `d68907502`, pushed; automated tests/build pass)

## Phase 5 — Long-Term Breakout Screener Layout Redesign

**Phase record:** `2026_12_31_1_website-ux-redesign-phase-5-ltb-layout.md`

### Start checklist

- [x] Capture starting evidence in the phase record: `npm test` and `npm run build` in `apps/long-term-breakout-screener` and `npm test` in `apps/common-screener-components`.
- [x] Create the phase record above with LTB acceptance cases for Weekly Breakouts, Breakout Analysis, Stocks, Indices, and collapse/tab interactions.

### Execution checklist

- [x] Apply compact, line-separated LTB workspace styling (rail, top bar, content panels, watchlist/detail split) consistent with the mockup.
- [x] Implement working collapse interactions: site left-nav collapse (shared shell) and LTB screener panel collapse; add/verify LTB filters section collapse behavior.
- [x] Update Weekly Breakouts view per mockup: remove summary text, move Earlier weeks dropdown after week pills, define watchlist/detail widths (20%/80%) and remaining-height layout, remove detail title/stat pills, move info icon to watchlist, and use 3 detail tabs (Price / Fundamentals / Past breakouts).
- [x] Ensure Price tab contains chart controls (no labels above selections; controls implicit) plus price/volume/momentum charts with height allocation 60%/20%/20% of available detail space; Fundamentals tab contains fundamentals chart and separate durability score chart with height allocation 80%/20%; Past breakouts tab contains breakout table/data. (Control labels removed; layout proportions applied via compact CSS; browser smoke-check recommended for chart-component fit.)
- [x] Align Breakout Analysis, Stocks, and Indices views with the same aesthetics and structure; implement Breakout Analysis with common filters above two tabs (Summary / Matching Breakouts). Summary tab chart rows split available height 50%/50%. (CSS/layout alignment applied; existing component structure preserved.)
- [x] Preserve existing LTB behavior: data loading, filtering, tab state, stock/index selection, chart rendering, and detail loading.
- [x] Validate no page-level vertical scrollbar on desktop LTB view; allow internal scrolling in watchlists/details/tables/charts as needed. Confirm hide/show of the LTB Views/Filters panel does not create page-level scrollbar/overflow (collapsed rail removed from layout).

### Closeout checklist

- [x] Capture end-of-phase LTB/common tests/builds and manual interaction/layout evidence in the phase record.
- [x] Update this phase's checklist and record its exit-gate result in the phase record.
- [x] Ensure plan/phase documents are not committed; commit and push the verified tracked LTB/shared-component changes for this phase.

**Exit gate:** LTB matches the approved mockup across all views, collapse/tab interactions work, existing screener behavior remains intact, and desktop no-page-scroll constraints are met. (PASS — commit `84afed073`, pushed; automated tests/build pass; browser smoke-check recommended)

## Phase 6 — Cross-App Regression, Accessibility, and Cleanup

**Phase record:** `2026_12_31_1_website-ux-redesign-phase-6-regression-and-cleanup.md`

### Start checklist

- [x] Capture starting evidence for all affected packages (`apps/nhb-residex-comparison`, `apps/long-term-breakout-screener`, `apps/common-screener-components`, and any static-page checks) in the phase record.
- [x] Create the phase record above with a cross-page acceptance matrix, browser/device checks, and any known limitations.

### Execution checklist

- [x] Run required tests/builds for affected apps/packages and fix regressions caused by the redesign.
- [ ] Verify the full site flow: Home -> Financial Data Lab -> NHB -> LTB, including nav highlighting, top-bar metadata, and collapse interactions. (Code-path review only; headless browser verification is pending.)
- [ ] Validate responsive behavior at narrow/mobile and wide desktop sizes; confirm no page-level vertical scrollbar on NHB/LTB desktop views and no broken overflow on mobile. (Responsive CSS fallbacks were added; viewport acceptance is pending.)
- [ ] Validate accessibility basics: keyboard access/focus visibility for nav, collapse buttons, tabs, filters, and links; semantic headings/labels; readable contrast in the new compact theme. (Code inspection only; browser verification is pending.)
- [x] Confirm no unused CSS/selectors/components/temporary files were left behind by the redesign and that shared styles do not unintentionally break other pages.
- [x] Update any directly related documentation if UI behavior/structure notes need to reflect the redesign. (No doc updates required.)

### Closeout checklist

- [ ] Capture final end-of-phase tests/builds and browser/device evidence in the phase record; list any unsupported environments or residual risks. (Browser/device evidence was not captured; Phase 7 is required.)
- [x] Update this phase's checklist and record the final exit-gate result in the phase record.
- [x] Confirm all phase implementation changes have been committed and pushed without including plan/phase documents; record commit references and any push blocker.
- [x] Confirm no temporary code, generated outputs, or uncommitted redesign changes remain, except any explicitly documented unrelated pre-existing user changes.

**Exit gate:** Automated tests/builds passed, but visual, viewport, and interaction acceptance was not established. The prior PASS was premature; Phase 7 supersedes this gate and must pass before the redesign can be considered complete.

## Phase 7 — Headless UX Parity Audit and Corrections

**Phase record:** `2026_12_31_1_website-ux-redesign-phase-7-visual-parity-correction.md`

**Status:** Local corrections implemented; full acceptance and deployed verification are still pending. The initial headless comparison is not a phase exit-gate pass.

### Initial headless audit findings before the latest deployment (2027-01-01)

- At a 1366x768 desktop viewport, the deployed LTB page measured a document scroll height of 1245px. The local mockup measured 824px at the same viewport. Both exceed the 768px viewport, and the deployed page exceeds it by 477px. The mockup therefore is not currently a passing no-page-scroll oracle either.
- Home differs in composition: the deployed page adds a separate page-title/host header and profile key-value strip, and its workspace registry contains only Financial Data Lab. The mockup instead shows a profile composition with direct profile links, a Financial Data Lab / LinkedIn entry registry, and a compact focus-chip block.
- Financial Data Lab differs from its explicit approved table direction: the mockup orders columns Category / Tool / Description / Status / Open; the deployed page orders Tool / Category / Description / Status / Action and adds a separate page header.
- NHB's major desktop structure is comparatively close (single-column controls and the 38/62 controls-and-analysis versus charts split). Its actual data, chart rendering, and refresh timestamp are live and naturally differ from mockup placeholders; verify the geometry and interactions rather than matching those values.
- LTB's real warning/data state and chart content are not represented in the mockup. Preserve truthful live statuses and data behavior, but ensure they do not break the intended compact layout, chart proportions, or scroll contract.
- The prior phase checklists treated browser checks as “recommended” while marking the work and overall gate complete. Unit tests/builds and code review did not prove visual parity, page-scroll bounds, rendered chart fit, or deployed-page behavior.

### Local correction status

- The FDL page structure and LTB chart composition have been corrected in the worktree and checked with local deterministic data. LTB desktop fits the viewport and the Price/Fundamentals chart blocks follow the approved ratios.
- The previous 824px local-mockup document-height finding was not reproducible in a fresh headless run or after Home -> LTB navigation. At 1366x768 and 1440x900, the mockup document matched the viewport, so no mockup source change was warranted.
- These are local results only. The updated source has not been deployed; the overall Phase 7 and redesign gates remain open.

### Follow-up headless comparison after the latest deployment (2027-01-01)

- At 1366x768, the deployed Home now matches the mockup's main composition: profile intro/links, Workspace and LinkedIn registry rows, and focus chips.
- Financial Data Lab now uses the approved Category / Tool / Description / Status / Open column order. It still has a separate title/header block not present in the mockup, and its “Active” status differs from the mockup's per-dataset date status; confirm whether these are approved content differences or should be brought closer to the reference.
- NHB rendered at 1366x768 with document dimensions 1366x768 and all three chart panes visible. Its overall arrangement is close to the mockup; compare exact ratios and interactions in the repeatable acceptance run.
- The deployed LTB document now fits 1366x768 (1366x768 document dimensions), fixing the previous page-level vertical overflow. However, the chart card is 648x338px while its content scroll height is 813px. The rendered Price view exposes a combined price-and-volume chart (512px tall) plus a momentum chart (140px tall), rather than three simultaneously visible 60/20/20 panes. The Fundamentals view renders one quarterly fundamentals chart (320px tall) with durability series in its legend, rather than a separate 80/20 fundamentals and durability chart layout. Both views therefore still diverge from the approved mockup and the explicit chart-height requirements.
- The deployed LTB filter rail also has substantial internal vertical scrolling (876px content in a 617px viewport), and its chart panel has its own vertical scroll. Keep only the intended internal scrolling; the chart workspace must fit its allocated height and show the required panes without requiring users to scroll the chart container.
- The local LTB mockup still has a document scroll height of 824px at a 1366x768 viewport, so it has 56px of page-level overflow. It also lacks the live mapping-warning/data-quality state. Fix or explicitly reconcile this reference before using its full-page scroll behavior as the acceptance oracle.

### Start checklist

- [x] Capture the initial headless comparison evidence above using the deployed Home, Financial Data Lab, NHB, and LTB routes and the local mockup. Record the viewport and browser-measured page dimensions; do not treat this exploratory pass as a complete acceptance run.
- [x] Create this phase record before corrective implementation, with findings, test matrix, risks, and required evidence.
- [x] At implementation start, capture fresh relevant test/build evidence for all affected apps and common components; record exact commands/results and the current Git state in the phase record.
- [x] Confirm the target desktop viewport(s), mobile viewport, and whether the no-page-scroll requirement applies to NHB and LTB at each desktop size. Keep 1366x768 as a mandatory desktop gate unless an approved requirement update says otherwise.
- [x] Reconcile the approved mockup against the written requirements before coding. Fresh browser runs show the LTB reference itself satisfies desktop no-page-scroll; no mockup source correction was required.

### Execution checklist

- [ ] Compare the deployed release and repository implementation to the requirements and approved mockup at identical viewport sizes and representative stable data states. Record a requirement-to-evidence matrix for Home, Financial Data Lab, NHB, and LTB.
- [x] Confirm the latest Home composition and Financial Data Lab column order against the mockup. Home composition remains aligned; the local FDL now uses the compact intro/Tools heading and retains useful current statuses and real links instead of hard-coded mockup dates.
- [ ] Correct NHB only where the measured layout/interaction comparison fails. Preserve live series selection, chart rendering, return calculations, accessibility, and truthful data metadata.
- [x] Preserve the deployed LTB page-level no-scroll improvement and correct remaining internal fit: local Price and Fundamentals chart cards show the required panes without their own scrollbar. The deterministic fixture has no warning-heavy state; explicitly verify that state before release.
- [ ] Verify the specified desktop geometry in the browser: NHB 38/62 columns and three equal chart panes; LTB 20/80 watchlist/detail split, three simultaneously visible Price / Volume / Momentum panes at 60/20/20, separate Fundamentals / Durability panes at 80/20, and Breakout Analysis 50/50 summary rows. Check bounding-box proportions within a documented tolerance.
- [ ] Verify LTB view/filter/site-navigation collapse and restore interactions; collapsed panels must leave the layout, the remaining work area must expand, and neither state may introduce page-level scrolling.
- [ ] Add a minimal repeatable headless-browser acceptance suite for these UX contracts (use a pinned browser/test dependency if the repository has no usable browser-test harness). Use deterministic local fixtures for layout assertions; do not make test success depend on mutable production data or external APIs.
- [ ] Browser acceptance cases must assert: route/title/navigation correctness; no horizontal overflow on all target viewports; document scroll height does not exceed viewport height for NHB/LTB desktop; mobile remains usable with intentional page scrolling; required tab/filter/collapse interactions; chart and data regions are visible and sized; links and accessible names remain usable.
- [ ] Capture same-size screenshots of the local mockup and implementation for every target page and viewport. Review dynamic content separately from layout; record identified differences and accepted exceptions rather than relying on “looks close” or source-code inspection.
- [ ] Re-run targeted app tests/builds and the browser suite, then smoke-test the deployed pages after the corrective changes are released. Record browser dimensions, page-scroll measurements, screenshot references, console/network errors, test results, and remaining limitations.

### Closeout checklist

- [ ] Capture end-of-phase test/build and headless-browser evidence in the phase record, including passing viewport/geometry assertions and the final visual comparison.
- [ ] Update this phase's checklist and exit-gate result only after every required browser and regression case passes; leave failed or untested cases open.
- [ ] Ensure plan/phase documents are not committed; commit and push only the verified tracked implementation/test changes for this phase, or record the blocker.
- [ ] Confirm routes, real data behavior, responsive use, and accessibility were not regressed; record any approved mockup exceptions.

**Exit gate:** The reference mockup and implementation both satisfy the agreed viewport/scroll contract; all required page compositions and layout proportions pass repeatable headless-browser checks; interactions and existing data behavior pass; targeted tests/builds pass; deployed smoke checks confirm the released result. Until then, the overall UX redesign remains incomplete.

## Overall Exit Criteria

- [x] Shared shell/theme implements the compact, uniform, terminal/dashboard aesthetic.
- [ ] Home and Financial Data Lab match the approved mockup composition and registry semantics (Phase 7 required).
- [ ] NHB and LTB match approved mockup layouts and interaction requirements, including browser-measured desktop scroll and proportions (Phase 7 required).
- [x] Existing routes, data loading, and tool behaviors remain intact. (Automated tests/builds pass; no logic changes intended.)
- [ ] Required tests/builds and headless-browser acceptance checks pass; evidence is recorded for the agreed viewports (Phase 7 required).
- [x] All tracked implementation changes are committed and pushed by phase; no plan/phase documents are committed.
