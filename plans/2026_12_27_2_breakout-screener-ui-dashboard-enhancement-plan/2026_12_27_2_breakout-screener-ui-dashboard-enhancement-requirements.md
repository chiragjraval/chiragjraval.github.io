# Context
The current `/apps/long-term-breakout-screener/` UI page is defined like a dashboard now and the recent change was done as part `/plans/breakout-screener-ui-dashboard-plan/breakout-screener-ui-dashboard-requirements.md`. I now noticed some gaps even after thsoe fixes so I am creating this another plan to make necessary enhancements.

# Requirements

## Site Title Enhancements
1. The site title currently stays as `Chirag Raval` no matter which page is opened. I want it dynamically change and allow each page to provide additional data to it for display.
2. For page title it should have something like `Chirag Raval - {pageTitle}` pattern. For breakout screener, it would look like `Chirag Raval - Long-Term Breakout Screener` which would be left aligned in the site title.
3. It should also have right aligned component to capture other information. It should allow each page to provide what should be rendered in that component. For breakout screener, it should render the component containing As of date, Refreshed date, Benchmark, Benchmark and Source there.
4. Perform similar changes for all the other existing pages of the https://chiragjraval.github.io/ site.

## Long-Term Breakout Screener strucutre
1. Remove all the other headers at the beginning of the page as the same have been moved to site title.
1. At the start of page, it should show Mapping warning section.
1. Below that we should have a single line of filters. I will cover how these filters should be rendered in next section.
1. Below that we should have 4 tabular pages.
1. Move About Data section at the bottom of the page and keep it left aligned.

## Long-Term Breakout Screener Filter section
1. We want to capture all the filters in one line here and I want to follow the approach where label is shown at top and selection options are rendered below it like it is done for breakout type (All, ATH, Non-ATH). Each filter should be separated by a vertical line.
1. The 1st option should be Price Source with the current 2 options of YFinance and Screener as it is.
1. After that remove the Price Scale from this section, we would be move it to charts section.
1. After that add Preset filter with existing 3 options (All, Chirag's Screener, Chirag's Filter). 
1. After that add Breakout type filter with existing 3 options (All, ATH, Non-ATH). 
1. After that add Breakout duration filter with 4 options (All, Long-Term, Short-Term) and a small text-box rendered like >={textBox} to allow custom values. 
1. After that add Momentum Score filter with 4 options (All, Medium >=70, High >=90) and a small text-box rendered like >={textBox} to allow custom values.
1. After that add Fundamentals Score filter with 4 options (All, Medium >=70, High >=90) and a small text-box rendered like >={textBox} to allow custom values.

## Common breakout, index, stock details section with its charts
1. The company name itself should contain screener link. Next to company name add information icon and when someone hovers over it, render a user-friendly company description in tooltip. Remove the separete company description and screener link now.
1. Remove the Breakout this week section showing company breakout details for that week. 
1. The options and filters above charts should be structured like we have structured filters at the top each separted by a vertical line.
1. The 1st should be Duration and Options can be shown just as `D` (Daily) and `W` (Weekly). Weekly is the default option.
1. After that add Scale option with Log and Linear options. Log is the default option.
1. After that add Style. Here, We can show the options as SVG symbol only. We just need to ensure that the candle widths in Volume Candle options are more so that it appears a but thicker. Volume Candle is the default option.
1. After that add options for Indicators. Show just 2 options of `Supertrend` and `EMA 50 HLC`. Both are enabled by default.
1. After that add the date range filter in the same row. We can remove the selected date labels and reset range there. We can show the existing options of 1Y, 3Y, 5Y, 10Y, All and have simple slider next to it. No need to show any values there for now. 3Y or the available stock range whichever is minimum is the default option now.
1. In the price chart, we need to select a darker shade of same color for the `Unbroken peak` line.
1. Ideally, the height of price and revenue & net profit chart should match. Similarly, height of volume and momentum score charts should match. That is not happening right now.
1. The bars in the volume chart should also have thicknesses similar to price chart. Currently, that doesn't seem to be happening. Compare the candle thickness algorithm with volume bar thickness algorithm and make necessary changes.
1. The tooltips should show up on individual chart when we are hovering on any one of them. Also, it should show up on the same date point in individual charts. Currently, the tooltips are not rendered appropriately.
1. Price data quality notes section can show up at the end in the details section.

## Weekly Breakouts Tab - Filter section
1. Just Show pills of latest 12 weeks and a drowdown. Remove everything else.

## Weekly Breakouts Tab - Watchlist section
1. The watchlist section can show minimal information only for each company. However, I would like to show company name, market cap, breakout duration, return of that breakout trade, momentum & fundamentals score at breakout. You can show these in 2 rows.  
1. In the 1st row, I would like to show company name, market cap, breakout duration as left aligned and return of that breakout trade as right aligned.
1. In the 2nd row, I would like to show momentum & fundamentals score at breakout.

## Breakout Analysis Tab - Filter section
1. Just Show pills of all the years and From & To range selectors. Remove everything else.

## Breakout Analysis Tab - Watchlist section
1. The watchlist section can show minimal information only for each company. However, I would like to show company name, market cap, breakout duration, breakout date, return of that breakout trade, momentum & fundamentals score at breakout. You can show these in 2 rows.
1. In the 1st row, I would like to show company name, market cap, breakout duration as left aligned and return of that breakout trade as right aligned.
1. In the 2nd row, I would like to show breakout trade, momentum & fundamentals score at breakout.

## Stocks Tab - Watchlist section
1. The watchlist section can show minimal information only for each company. However, I would like to show company name, market cap, total breakouts count, current momentum & fundamentals scores. You can show these in 2 rows.
1. In the 1st row, I would like to show company name, market cap as left aligned and total breakouts count as right aligned.
1. In the 2nd row, I would like to show current momentum & fundamentals scores.

## Indices Tab - Watchlist section
1. The watchlist section can show minimal information only for each index. However, I would like to show index name, total breakouts count, current momentum & fundamentals scores. You can show these in 2 rows.
1. In the 1st row, I would like to show company name as left aligned and total breakouts count as right aligned.
1. In the 2nd row, I would like to show current momentum & fundamentals scores.

# MUST: Guidance for preparing Execution Plan
1. All plan related documents are gitignored so we don't need to check if you need to commit those.
1. As this would be a long running work, I want you to prepare a plan which executes in small phases and has checklist and exit gate for each phase.
1. The checklist should have these pre-steps.
   - Capture relevant test evidence at the start of the phase.
   - Create a document for given phase in the plan folder to capture granular details about the plan execution.
1. The checklist should have these pre-steps.
   - Capture relevant test evidence at the end of the phase and ensure those are updated in the phase related document.
   - Ensure plan related documents are not commited in the repo.
   - git commit and push all the changes related to that phase.
   - Update applicable phase checklist in the plan document. 