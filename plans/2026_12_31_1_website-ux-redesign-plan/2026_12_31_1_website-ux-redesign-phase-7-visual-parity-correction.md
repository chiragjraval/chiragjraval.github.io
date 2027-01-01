# Phase 7 — Headless UX Parity Audit and Corrections

## Status

- State: Local implementation complete; full acceptance and deployed verification pending
- Audit date: 2027-01-01
- Audit environment: integrated headless browser; local Vite app, local static site, and local mockup
- Desktop viewport used for measured LTB comparison: 1366x768

## Initial browser evidence before the latest deployment

The initial headless pass compared `https://chiragjraval.github.io/` routes with the local `website-ux-redesign-mockup-v1.html`. This was a targeted audit, not a complete acceptance run. Its LTB page-height findings below are historical and were rechecked after a newer deployment in the follow-up section. Capture final screenshots and rerun all measurements during implementation; the exploratory browser session is not a durable screenshot baseline.

| Surface | Initial observation | Acceptance impact |
|---|---|---|
| Home | Deployed page has a separate title/host header and profile key-value panel. Mockup has a profile-led composition, direct profile links, a Financial Data Lab / LinkedIn registry, and compact focus chips. | Composition does not match the approved mockup closely enough to pass visual acceptance. |
| Financial Data Lab | Mockup table order is Category / Tool / Description / Status / Open. Deployed order is Tool / Category / Description / Status / Action; deployed page also adds a separate page header. | Explicit table order and page composition differ. |
| NHB Residex | Deployed controls/return-analysis and three-chart structure appears broadly aligned to the intended 38/62 layout. Live values, chart content, and refresh metadata naturally differ from static mockup placeholders. | Verify geometry, no-scroll behavior, responsive behavior, and interactions; do not compare mutable data text literally. |
| Long-Term Breakout Screener | At 1366x768, deployed document scroll height was 1245px. The mockup document scroll height was 824px at the same viewport. Both violate a 768px no-page-scroll target; deployed content exceeds the viewport by 477px. The deployed page also renders live warning/status and charts not represented by the mockup placeholders. | The implementation fails the desktop scroll requirement, and the mockup must be corrected or explicitly excepted before it can serve as a passing oracle. |

## Why the prior plan did not catch this

- “Browser smoke-check recommended” was recorded alongside checked phase tasks and PASS exit gates. These checked boxes overstated the evidence: unit tests/builds and code review do not measure rendered layout or browser behavior.
- There was no fixed viewport/data-state screenshot comparison or automated assertion for page scroll, proportions, chart fit, responsive overflow, or collapse behavior.
- The mockup was treated as a visual reference but not itself checked against written constraints; the LTB mockup scrolls at the target desktop viewport.
- Static placeholder states did not account for truthful live data/status content that consumes layout space in the deployed LTB page.

## Follow-up comparison after the latest deployment

Checked in headless browser on 2027-01-01 at a 1366x768 viewport, after reloading the deployed routes:

| Surface | Latest observation | Remaining result |
|---|---|---|
| Home | Profile intro/links, Financial Data Lab and LinkedIn registry rows, and focus chips now align with the mockup's main composition. Document fits the viewport. | Earlier composition mismatch appears resolved; confirm at the other required viewport sizes and check link/interactions. |
| Financial Data Lab | The deployed table now orders columns Category / Tool / Description / Status / Open. | Its separate Workspace/title/subtitle header and “Active” statuses differ from the mockup's simpler subtitle/Tools heading and dataset-date statuses. Decide whether these are acceptable content differences or correct them. |
| NHB Residex | Deployed page and document measure 1366x768; all three charts render in the intended desktop layout with live data. | No material visual mismatch found in this pass. Still verify exact 38/62 and equal-pane ratios, selection interactions, and mobile behavior. |
| Long-Term Breakout Screener | The deployed page now measures 1366x768, fixing the previous 477px page-level overflow. | The `ltb-charts-card` measures 648x338px, with 633x338 client area but 813px content height in Price; its own vertical scrollbar hides chart content. The chart images measured 617x512px for combined price/volume and 617x140px for momentum, not three visible 60/20/20 panes. |
| LTB Fundamentals | One quarterly fundamentals chart image measured 617x320px in a 648x337px chart card; durability scores appear as series in its legend. | The mockup requires a separate durability chart and 80/20 height split; this deployed view does not match that structure. |
| Local LTB mockup | The earlier 824px document-height result was not reproducible on a fresh page or after navigating Home -> LTB. At 1366x768 and 1440x900, the document matched the viewport. | No mockup source change was needed for desktop page scrolling. Recheck the deployed reference before release; mobile scrolling remains intentional. |

The deployed LTB filter rail has 876px of content in a 617px visible height; its internal vertical scrolling is expected for filters, but the required chart panes should not be hidden in the chart card's own scroll area. The deployed-page measurements above are historical; the correction below was checked against the local implementation and deterministic test data. No post-deployment smoke check has been run.

## Start evidence

- Initial headless comparison: deployed Home, Financial Data Lab, NHB, and LTB; local mockup Home, Financial Data Lab, NHB, and LTB.
- Initial LTB dimensions at 1366x768: deployed document 1366x1245; mockup document 1366x824.
- Before corrective implementation, the LTB app had 66 passing tests and a successful build, and the common components had 31 passing tests.
- Initial Git state: UX redesign plan folder was untracked; no tracked implementation changes were made for this audit.

## Scope and guardrails

- Reconcile the written requirements, approved mockup, current deployed pages, and repository implementation for Home, Financial Data Lab, NHB, and LTB.
- Correct the mockup where necessary so it is a valid reference at the agreed desktop viewport. Do not silently relax the explicit LTB no-page-scroll requirement.
- Preserve real application data, warning/status messages, chart behavior, routes, and semantics. Match layout and UX direction, not hard-coded dates, sample labels, or placeholder chart content.
- Add repeatable headless-browser acceptance coverage with deterministic local fixtures. Avoid external network/API dependencies in layout assertions.
- Keep planning/phase documents uncommitted; commit only tracked implementation/test changes for the phase.

## Planned test matrix

| Area | Headless acceptance |
|---|---|
| Home and Financial Data Lab | At desktop and mobile sizes, verify approved composition, correct registry column order/affordances, active navigation, working links, accessible names, and no horizontal overflow. |
| NHB desktop | At 1366x768 and 1440x900, verify page document height does not exceed viewport height; assert 38/62 columns and three equal chart panes within a documented tolerance; verify controls, return analysis, chart visibility and selection/clear-selection interaction. |
| LTB desktop | At 1366x768 and 1440x900, verify no page-level vertical/horizontal overflow in expanded and collapsed states; verify rail and filter collapse/restore, 20/80 watchlist/detail, Price 60/20/20, Fundamentals 80/20, and Breakout Analysis 50/50 regions. |
| LTB behavior | Verify week selection and Earlier weeks placement, tabs, filter visibility, detail selection, chart controls, and truthful warning/status rendering with deterministic data. |
| Responsive/accessibility | At 390x844 and a narrow tablet viewport, verify readable content, usable controls, intentional page scrolling, no clipped essential content, keyboard navigation/focus, semantic labels, and sufficient contrast. |
| Regression/release | Run app/common-component tests and builds; capture same-viewport screenshots; inspect console/network failures; after release, repeat page-load, scroll, and critical interaction smoke checks on the deployed site. |

## Implementation and end evidence

The local source changes address the identified layout differences:

- The Financial Data Lab now uses the mockup's compact intro and `Tools` section header while retaining a semantic HTML table, real routes, current `Active` statuses, and the required Category / Tool / Description / Status / Open order.
- LTB Price now renders Price, Volume, and Momentum as separate responsive panes; Fundamentals and durability/score are separate charts. Desktop pane sizing follows the mockup's 60/20/20 and 80/20 proportions. The chart card clips no required chart content and no longer has its own vertical scrollbar.
- The mockup was not changed: fresh desktop runs at 1366x768 and 1440x900, including Home -> LTB navigation, measured document dimensions equal to the viewport. Mobile page scrolling remains intentional.

### Test/build evidence

- `apps/long-term-breakout-screener`: `npm test` PASS (67/67; includes a split price/volume-pane option test).
- `apps/long-term-breakout-screener`: `npm run build` PASS. Existing large-bundle warning remains (923.27 kB minified JS).
- `apps/common-screener-components`: `npm test` PASS (31/31).

### Local headless evidence

All measurements use the local implementation and deterministic local LTB test data; the deployed site was not modified.

| Surface / viewport | Measurement and interaction result |
|---|---|
| Financial Data Lab, 1366x768 | Document 1366x768; compact intro, `Tools` heading/count, semantic table in Category / Tool / Description / Status / Open order, and all four real tool links present. |
| Financial Data Lab, 390x844 | Document width equals client width (390px); no page-level horizontal overflow. |
| LTB Price, 1366x768 | Document 1366x768. The three chart blocks measure 632x228, 632x76, and 632x76 (60/20/20); three accessible chart canvases render. Chart card overflow is hidden and its scroll size equals its client size. |
| LTB Fundamentals, 1366x768 | The separate fundamentals and durability blocks measure 632x382 and 632x96 (80/20); both accessible charts render and the document remains 1366x768. |
| LTB, 1440x900 | Document fits the viewport. Price blocks measure 691x307, 691x102, and 691x102; fundamentals/durability measure 691x488 and 691x122. |
| LTB dashboard split, 1366x768 | Watchlist and detail columns measured 169px and 677px (20/80). |
| LTB collapsed rail, 1366x768 | Document remains 1366x768 and chart area expands; filter collapse/restore and Price, Fundamentals, and Past breakouts tabs were exercised. Daily/Weekly controls were exercised. |
| Local mockup, 1366x768 and 1440x900 | After direct load and Home -> LTB navigation, document dimensions match each viewport; expected chart pane proportions remain present. |
| LTB and mockup, 390x844 | No horizontal document overflow; vertical page scrolling is intentional. Local app document height is 2336px and mockup document height is 1652px in the tested states. |

### Remaining acceptance work

- The deployed site has not been rebuilt or smoke-tested with these changes. The release gate remains open until the corrected release is deployed and its routes/interactions are checked.
- Exact NHB geometry/selection tests, Home checks, Breakout Analysis 50/50 geometry, site-shell navigation collapse/restore, keyboard/focus/contrast checks, warning-heavy LTB data state, and same-viewport screenshot review are not all complete. Do not mark the overall Phase 7 gate passed on the local checks alone.
- The repeatable automated browser suite was not added: no Playwright/Puppeteer browser-test dependency or existing E2E runner is present in package manifests. The local headless checks above were exploratory and are recorded as measured evidence, not an automated regression gate.
- No screenshot files were saved. The recorded browser measurements and accessibility snapshots are local test evidence, not durable visual baselines.

## Exit gate

Not passed. Local LTB geometry and targeted tests/builds pass, but full-page visual/accessibility coverage and the post-deployment smoke check remain outstanding.
