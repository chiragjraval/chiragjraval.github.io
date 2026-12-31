# Context
- The current `/pipeline/long-term-breakout-screener-yfinance/` is a python based pipeline and it takes care of fetching data via yfinance APIs and Screener APIs. The pipeline also takes care of validating data, computing indicators on top of it which are generic operations. In addition, it also computes momentum and fundamentals score for the companies. Post that once data is ready, it applies the breakout screener logic where it tries to identify peaks in stock price history and identify breakouts of those peak to idneitfy trading opportunities. It applies same logic on past data for backtesting the strategy and prepare some reports around it.
- The UI for these data points is captured in `/apps/long-term-breakout-screener/` which is React-based component. 
- This entire execution happens as part of one single pipeline. Thus, we need to refetch the data when there is some change in strategy evaluation logic.
- The old `/pipeline/long-term-breakout-screener/` pipeline is outdated now.

# Requirements
As the data fetch operation is generic and received data will be common across many strategies, I want to segregate these pipelines.
1. I want to archive old `/pipeline/long-term-breakout-screener/` pipeline in a separate folder `/pipeline/long-term-breakout-screener-archive/` and mark all remove all the relevant data pipelines from the github workflows.
   - Also, remove the older data for that pipeline from `gh-pages` branch.
1. I want to define one new central pipeline `/pipeline/yfinance-screener-data` which fetches all the common stock data points via yfinance APIs and Screener APIs. This should ensure data points are ready for all the strategies.
   - It should also take care of validating data, computing indicators on top of it which are generic operations. 
   - In addition, it also computes momentum and fundamentals score for the companies.
   - MUST: The existing pipeline source code has many python files that are not modularized. Ensure to come-up with a more modular structure for the source code.
1. I want to then rename `/pipeline/long-term-breakout-screener-yfinance/` into `/pipeline/long-term-breakout-screener/`.
   - This pipeline should depend on `/pipeline/yfinance-screener-data` and should get triggered whenever new data points are available.
   - In addition, it should also be triggered when source/logic is changed for that specific pipeline or allow us to trigger it on demand.
   - This pipeline should take care of strategy specific logic  where it tries to identify peaks in stock price history and identify breakouts of those peak to idneitfy trading opportunities. It applies same logic on past data for backtesting the strategy and prepare some reports around it.
   - MUST: The existing pipeline source code has many python files that are not modularized. Ensure to come-up with a more modular structure for the source code.
1. This would allow us to build more strategies in future which can depend on the common data pipeline.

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