# Context
The current `/apps/long-term-breakout-screener/` UI page is defined like a webpage and components are mostly stacked vertically and expands horizontally. There are 4 tabs in it but they show up at the very bottom when the page initially renders. There is a lot of text, warning and data sources related disclaimars which don't add much value to day to day use.

# Requirements
I want to convert this page in kind of a trading or stock analyst dashboard where components are arragend in a manner where it is easier for me to navigate through them. As a guidance, I would recommend you to checkout how tradingview or zerodha kite structures their dashboard for better user experience. Here are my thougts on same. **However, I am open to suggestions and want to refine this based on your feedback.** 
1. We don't need a very big page title and description. It gets communicated in below components. Alternatively, we can see if these things can be added in the very title or branding of the website. Each page can have its own custom details there.
2. We also need to compact the space conzumed by Data Source, Price Scale and Filters. Ideally, if we can have everything in one compact line. That would be more helpful.
3. Below that, we can have 4 tabs as we have today.
4. Now, in each of these 4 tabular pages, we have either list of stocks or indices that gets listed in a table below and expanding them shows more details about that stock.
   - I would like to find a way where we can have a watchlist table type of view with important columns on left which can occupy 20% of the space. Expanding or selecting any stock should populate its details on right section which can occupy 80% of the space. 
   - Within remaining 80%, I want to create 2 columns of 50% and 30% width.
   - The 1st 50% column should have price chart and volume chart below it. The volume chart bar should also be colored red or green based on candle color and it should also have width similar to candle based on the selected chart type. The price chart should occupy 80% height in it and remaining height will go to volume chart.
   - The 2nd 30% column should have current stacked bar chart of fundamentals and below it for momentum score. You can align the heights of sales & netprofit chart with price chart and fundamentals score chart with the volume chart.
   - In indices case where we don't have fundamentals, entire 80% width can be used by price and volume charts. Also, the indices where we have OHLC values should use candlestick charts. The indices where we don't have it should fallback to weekly close price based chart that we have today.
   - The hover and sync across chart capabilities should remain as it is. One thing that I would recommend is to show 2 tooltips when we are hovering. Each column of components can show tooltip values available in that column.
   - On charts we show UP and DOWN arrow heads to show entry/exit of breakout trades. Currently they exactly get place at the center of the candle which makes it difficult. Instead, I would recommend you to keep the arrow heads below the candle. The lable showing return can just show percentage value like `50%` or `-30%` in RED or GREEN depending on wether we had profit or lost. The lable should be rendered below arrow head.
   - We also want to simplify the selection of Duration, Candle Type and Indicators on the chart. You can just identify images representing them and use that.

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