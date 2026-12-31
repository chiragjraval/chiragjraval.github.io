# Context
- The current `/apps/long-term-breakout-screener/` and `/apps/nhb-residex-comparison/` apps hold a single page applications. These are built in React and for charting I think they are using an approach for creating SVG images which behave like charts. They can act like charts but are not very interactive or responsive.

# Investigation Requirements
I want to perform an investigation to idenitfy which libraries can be used as an alternative for same. Identify React compatible charting libraries that can have capabilities like TradingView charts or Zerodha kite charts. **MUST:The library should be free to use.**

## Current required capabilities
1. Support simple candles, volume candles (thickness/width vary based on volume), line or area charts for price. We want to have volume at the bottom of same price chart as bar chart.
1. The price chart should be able to render additional indicators series for which pre-computed values will be provided. Supertrend, 50-EMA (high, low, close) are currently used.
1. The price chart should be able to support zoom-in and zoom-out on both desktop mode (mouse wheel role action) and mobile mode (pinch or double-touch).
1. The price chart should also be able to render some custom line segments for which pre-computed details will be provided. These drawing components are used to denote breakouts, candlestick patterns, arrow heads, labels, etc.
1. Support stacked bar chart for fundamentals like Sales/Revenue TTM and Net Profit TTM.
1. Support line charts for Fundamentals and Momentum Score.
1. We should be able to sync hover across multiple chart components and show tooltips on all charts when user hovers over only one of it.

## Future required capabilities
1. In future, we might need to support more candlestick types so idenitfy which libraries are more extensible around same.
1. In future, we might need to support different type of strategies like Volume Contraction Patterns so it should be able to support various drawings for same.

# MUST: Guidance for preparing Execution Plan
1. All plan related documents are gitignored so we don't need to check if you need to commit those.
1. As this would be a long running work, I want you to prepare a plan which executes in small phases and has checklist and exit gate for each phase.
1. The checklist should have these pre-steps.
   - Capture relevant test evidence at the start of the phase.
   - Create a document for given phase in the plan folder to capture granular details about the plan execution.
1. The checklist should have these pre-steps.
   - Capture relevant test evidence at the end of the phase and ensure those are updated in the phase related document.
   - Ensure plan related documents are not commited in the repo.
   - **IMPORTANT: As this is just investigation task, there should not be any code changes. Investigation agent can make temporary code changes to test library capabilities and capture code samples or evidenece in docs. It should then clean-up this temporary changes.** 
   - Update applicable phase checklist in the plan document. 