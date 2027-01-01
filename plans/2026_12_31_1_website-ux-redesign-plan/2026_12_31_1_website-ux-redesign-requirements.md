# Context
- The current website (https://chiragjraval.github.io/, represented by this repository) is not uniform in terms of themes because its purpose was not clear when it started.
- The site is now intended to be geared toward a personal profile page plus many of the tools I develop, acting as a portfolio.
- The current site wastes a lot of space in padding; the redesign should move toward a more compact and uniform design.
- Most of the tools will be around financial concepts, so the design aesthetics should lean toward a trading terminal and analytics dashboard style.

# Requirements
1. Create an initial static single-page HTML mock-up that represents the current site as a baseline. The mock-up should be self-contained and easy to open locally so it can be used as shared visual context.
2. Iterate on the HTML mock-up with the user until it clearly captures the expected UX direction before implementing site-wide changes.
3. The approved mock-up must reflect the redesign goals:
   - Uniform visual theme across the site.
   - Compact layout with reduced wasted padding/spacing while keeping readability.
   - Portfolio-oriented structure focused on the personal profile and developed tools.
   - Aesthetic direction aligned with financial tools: trading terminal / analytics dashboard style.
4. Use the approved mock-up as the reference for the execution plan and actual website redesign implementation.
5. Where the mock-up uses text labels/placeholders but the actual website already uses icons (or established icon controls), keep the existing icons in the implementation; prefer icons where they are more user-friendly. Treat the mock-up as layout/UX-direction reference, not a literal text-over-icon replacement spec.

## UX Requirements (captured during mock-up iteration)
### Site shell / top bar
- Remove the "Menu" text from the sidebar expand/collapse button; keep the icon-only control (with accessible label).
- Remove "Chirag Raval" from the top bar title; show only the current page name.

### NHB Residex page
- Reduce padding around components; segregate components using separating lines instead of padded card containers, maximizing space usage.
- Remove the "Point / range" instruction/toolbar section (report/instructional information only).
- Remove the selected-values summary line (`Bengaluru, Karnataka · NIFTY 50 · From 2013-06`) as it wastes space.
- Make components take up all available space. Define percentage-wise space allocation for rows and columns.
- No vertical scrollbar at page level; individual components may use internal scrollbars when needed.
- Space allocation (desktop mockup): columns 38% (left: controls + return analysis) / 62% (right: charts). Left rows: controls auto-sized to content; return analysis starts immediately after controls and takes all remaining height. Right rows: chart heading auto-sized; chart area takes remaining height. Chart area rows 33.33% / 33.33% / 33.34% for Rebased, Relative, Raw panes.
- All filter dropdowns/fields in the left controls section take full width (single-column layout).
- Filter labels use the same formatting as section headings (e.g., "Return analysis" / "Housing versus index").
- Align "Housing versus index" section padding with other section headers.
- Add extra spacing after the last controls dropdown ("Index to Compare").

### Financial Data Lab page
- Apply the same compact/line-separated aesthetics as NHB.
- Use Option 1: tool registry / watchlist-style table (Category, Tool, Description, Status, open affordance).

### Home page
- Use the same compact/terminal-dashboard design language, but with a profile/entry-page composition (not a plain table-only page).
- Composition: compact profile strip + primary workspace/entry registry rows + small focus block.

### Long-Term Breakout Screener page
- Apply the same compact/line-separated aesthetics as NHB (reduced padding, separators instead of card containers, maximize space).
- LTB filter panel should be collapsible to free up space.
- Main left navigation should be collapsible.
- Collapse interactions must work in the mockup to evaluate available space.
- Hiding/showing the LTB Views/Filters panel must not introduce a page-level vertical scrollbar (collapsed rail must not remain in layout).
- Remove the "Showing X stocks..." weekly summary text.
- Move "Earlier weeks" dropdown immediately after the last weekly selection pill.
- Company details section uses 3 tabs:
  - Tab 1 (Price): price chart, volume chart, momentum chart, and chart style/date-range controls.
  - Tab 2 (Fundamentals): fundamentals chart and separate durability score chart with entire available data.
  - Tab 3 (Past breakouts): past breakouts table/data.
- Price tab: remove labels above selection controls (controls are implicit). Chart heights auto-adjust to available detail-panel space: Price 60%, Volume 20%, Momentum 20%.
- Fundamentals tab: chart heights auto-adjust to available detail-panel space: Sales/Profit (fundamentals) chart 80%, Durability score chart 20%.
- Remove the company title section and the 4 stat pills from the details section; move the info icon next to the company name in the watchlist.
- Watchlist (left) and details (right) use defined widths and take remaining available height (20% watchlist / 80% details on Weekly Breakouts, Stocks, Indices, and Breakout Analysis matching view); remove unnecessary padding in detail/tabs area.
- Align Stocks, Indices, and Breakout Analysis views with the same Weekly Breakouts aesthetics.
- Breakout Analysis uses 2 tabs: Summary and Matching Breakouts, with common filters placed above both tabs. Summary chart rows occupy available height equally (50% / 50%).

# MUST: Guidance for preparing Execution Plan
1. As this would be a long running work, prepare a plan which executes in small phases and has checklist and exit gate for each phase.
2. The checklist should have these pre-steps.
   - Capture relevant test/build evidence at the start of the phase.
   - Create a document for given phase in the plan folder to capture granular details about the plan execution.
3. The checklist should have these post-steps.
   - Capture relevant test/build evidence at the end of the phase and ensure those are updated in the phase related document.
   - Ensure plan related documents are not commited in the repo.
   - git commit and push all the changes related to that phase.
   - Update applicable phase checklist in the plan document.
