# Context
The current system has 2 data pipelines for breakouts. Older one via screnner.in website (Java-stack) and newer one via yfinance (Python-stack). The python stack also relies on screener data points for fundamentals (quarterly results), company attributes and price reconciliation. It mostly uses price (OHLC) & volume data from yfinance source. 
- Fetch daily OHLC & Volume via yfinance. Adjusts the values based on corporate events and also compares with weekly prices received from screener to make the corporate events handling better.
- To keep aligned with older screener pipeline data based breakouts, the yfinance pipeline currently identifies peaks using close price and identifies a breakout when a new close is higher than that.
- It has an algorithm to calculate fundamentals score (what percentage of quarterly TTM results are better than its immediate previous quarter) and a momentum score (stocks recent performance is compared against Nifty 500).
- Based on all these information, breakout trades are identified and captured in the system. It identfies various types of breakouts like ATH (All-Time High) & Non-ATH, Long-Term (>=50 weeks) & Short-Term (<50 weeks), etc.
- The UI currently displays a line chart only for the price as we only have close values. We can only effectively calculate 50 EMA based on close price so it is used for trailing an identified breakout trade.
- The UI currently displays all the information at weekly level only as we only weekly price data available with older screener pipeline.

# Enhancements Requirements
Now that we have OHLC values available at daily level from the yfinance pipeline, we can be more effective in breakout identification. I want to do these enhancements.

## Logic Enhancements Requirements
I still want to primarily use weekly breakouts only so our trade identification should happen at weekly candles only.
- Calculate Supertrend indicator at daily and weekly candles. Calculate 50 EMA for high, low and close prices separately at daily and weekly candles.
- The peak identification logic remains seem but it should now use high value instead of the close value. The peak breakout should be accepeted when close price of the candle is higher than the last peak. Thus, we are comparing close of the current candle with the high of previos peak value.
- Once the breakout is identified and trade is opened, trail on basis of weekly supertrend value. The trade closes when the weekly candle close is below weekly supertrend value.
- Investigate on web around what are some better ways to calculate fundamentals and momemntum score. Compare against our current approach and let me know why it would improve system.

## UI Enhancements Requirements
- I now want to allow folks to select candle duration between daily vs weekly.
- I now want to allow rendering three type of price charts (simple candles, volume candles, current line chart with close price).
- User should also be able to select on chart if it wants to hide certain indicators like supertrend or 50 EMAs for HLC prices.
- Supertrend should be rendered with red/green lines.
- 50 EMAs should be rendered with high = orange, close = blue, low = green color.