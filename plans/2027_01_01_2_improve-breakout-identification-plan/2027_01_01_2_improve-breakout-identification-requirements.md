# Context
- This plan covers improving breakout identification in the Long-Term Breakout (LTB) screener.
- Current breakout identification is driven by the existing Python pipeline (`pipelines/yfinance-screener-data` / `pipelines/long-term-breakout-screener`) and surfaced in the LTB frontend (`apps/long-term-breakout-screener`).

## Current Logic
- In the current system entire breakout logic is based on weekly candles only.
- The current system identifies the peak as high of a weekly candle where it is higher that few weeks before and after it. I think that number is 5 weeks.
- If that peak is was the highest value at that time, it gets classified as ATH else it get marked as Non-ATH.
- A breakout is considered when a weekly candle closes above that peak value. The breakout trade entry happens at the close of the next weekly candle.
- The breakout trade remains open until a candle doesn't close below supertrend. The exit price is the close price of that candle.

## Observed Problems
- The entry and exits should happen at the open price of next week once the criteria is met by close of previous week.
- The entry doesn't check the strength of candle or volume at that point of time. The entry also doens't check about follow-up post breakout. Thus, it results in many false breakouts that result in loss.

# Requirements
We want to improve the entry and exit price logic to calculate profit/loss more accurately. We also want to determine strong breakouts to improve the returns and avoid losses via false breakouts.
1. Always make entry and exit at the open of next weekly candle after the criteria is met.
2. Let's focus on the Entry logic.
   - A strong candle is where the body of the candle (close-open) is >=80% of the candle range and it is positive. 
   - A strong volume is where the weekly volume is atleast twice of last 50 week volume average. We already have this calculated in the system.
   - Let's call the candle which closes above the peak as Breakout Candle.
   - A follow-up candle happens in 2 ways. 
      - In the 1st case, a candle that closes above the high of breakout candle until the trade is open is considered follow-up candle.
      - In the 2nd case, price might pullback to broken peak value and then shows a Strong positive body candle after touching the peak value.
   - In the new system, we would enter the breakout trade at the open price of next week candle. However, similar to ATH and Non-ATH, we will capture additional tags for the breakout trade.
      - Breakout candle "Strong" vs "Non-Strong". Here identify the actual body size of the breakout candle in percentage terms so we can adjust the 80% threshold easily in future.
      - Breakout candle volumn "Strong" vs "Non-Strong". Here identify the actual volume of the breakout candle in percentage terms of the previous 50 week EMA volume so we can adjust the twice volume threshold easily in future.
      - If Follow-up candle occurs, "Strong" vs "Non-Strong" for same. Here identify the actual body size of the follow-up candle in percentage terms so we can adjust the 80% threshold easily in future.
      - If Follow-up candle occurs, "Strong" vs "Non-Strong" for its volume. Here identify the actual volume of the follow-up candle in percentage terms of the previous 50 week EMA volume so we can adjust the twice volume threshold easily in future.
3. Let's focus on the Exit logic.
   - Exit should happen at the open price of next week after the price closes below supertrend.

# MUST: Guidance for preparing Execution Plan
1. As this would be a long running work, prepare a plan which executes in small phases and has checklist and exit gate for each phase.
2. The checklist should have these pre-steps.
   - Capture relevant test/build evidence at the start of the phase.
   - Create a document for given phase in the plan folder to capture granular details about the plan execution.
3. The checklist should have these post-steps.
   - Capture relevant test/build evidence at the end of the phase and ensure those are updated in the phase related document.
   - git commit and push all the changes related to that phase. Also, include the updated plan documents in the commit.
   - Update applicable phase checklist in the plan document.
