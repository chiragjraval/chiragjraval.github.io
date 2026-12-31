# Context
- Refer findings of execution plan in `@plans/2026_12_28_2_react-charts-library-investigation-plan`,for context.

# Requirements
1. Based on findings of earlier investigation, we would like to go ahead with Apache Echarts for charting solution. You can also echarts-for-react if that makes more sense. 
1. We need to udpate the charting capabilities of both `apps/long-term-breakout-screener` and `apps/nhb-residex-comparison`.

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