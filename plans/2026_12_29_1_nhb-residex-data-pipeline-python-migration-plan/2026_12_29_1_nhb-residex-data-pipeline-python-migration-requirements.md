# Context
- The current `/pipelines/nhb-residex/` was based on Java based componets and was fetching data from 2 sources. 1) NHB Residex APIs & 2) Screener APIs to rertrieve index prices for 4 indices to compare againts.
- In a recent migration, we moved the other `/pipeline/long-term-breakout-screener/` to python based stack and removed some of the common components referred by nhb residex pipelines. It's build workflows are now failing.
- We need to move NHB Residex pipeline also to similar python stack.

# Requirements
1. The common `/pipeline/yfinance-screener-data` pipeline already fetches data for the required 3 indices. The `/pipeline/long-term-breakout-screener/` depends on it and triggers after that. We want to build similar model for `/pipelines/nhb-residex/` as well.
1. Once shared yfinance data is available, the NHB Residex pipeline should fetch the required data points from NHB Residex APIs. The python based implementation should follow the same data strucutre as of today except for indices data.
1. It should reuse the index data from the data path in which `/pipeline/yfinance-screener-data` publishes it.
1. This would allow us to reuse the common data pipeline.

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