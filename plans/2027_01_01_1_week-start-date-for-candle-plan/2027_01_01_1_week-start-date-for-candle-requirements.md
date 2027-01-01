# Context
- In LTB price charts and related volume/momentum charts, the date shown for a weekly candle/point currently corresponds to the end-of-week date stored in weekly data (Friday week stamp).
- The desired display date for a weekly candle is the first trading day of that week (the actual trading day the week's candle starts), matching public chart behavior.
- The first trading day cannot be derived safely on the frontend as "Monday" because Monday (or other start-of-week calendar days) can be a trading holiday; in that case the first trading day may be Tuesday or later.
- The backend/data pipeline currently groups weekly bars by Friday week stamp (`week_stamp_friday`) and uses that date as the canonical weekly identity for aggregation, alignment, cutoff/as-of-week logic, and cross-instrument joins.

# Requirements
1. Preserve the existing backend canonical week identity as the Friday week stamp (`date`) for grouping, alignment, relative/momentum joins, cutoff/as-of-week logic, and breakout/analytics matching.
2. Add a separate backend-emitted weekly field for display: `weekStartDate` (name can be finalized during implementation, but semantics must be explicit) representing the first actual trading day in that aggregated week (holiday-safe).
3. Populate `weekStartDate` from actual aggregated bar data (e.g. first trading day's date in the weekly bucket), not from calendar-week assumptions.
4. Extend the shared yfinance-screener data contract/schema to include `weekStartDate` for weekly rows where applicable (stocks and indices/benchmarks used by charts), with schema/version/validation updates as needed.
5. Keep existing `date`-based behavior intact for data identity and calculations. Frontend chart matching/selection/lookups must continue to use canonical `date`.
6. Update LTB frontend weekly chart rendering (price, volume, momentum/index charts) to display `weekStartDate` for weekly mode labels/tooltips/axis pointers, with fallback to `date` when `weekStartDate` is absent (backward compatibility during rollout).
7. Do not implement a frontend Monday/week-start guess as the final solution.
8. Add/update tests/fixtures for backend schema/output and frontend formatting/rendering behavior affected by the new field.

# Non-goals
- Changing weekly aggregation boundaries from the current Friday-stamp week logic.
- Changing breakout/momentum/indicator calculation semantics except plumbing required to carry the display field.
- Reworking unrelated chart visuals or data pipeline behavior.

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
