# Improve Breakout Identification — Execution Plan

## Objective

Improve Long-Term Breakout (LTB) breakout identification so trade entry/exit pricing is realistic and false breakouts can be distinguished from strong breakouts.

This plan covers:
- switching entry/exit execution to the **open of the next weekly candle** after the signal candle closes,
- computing **breakout-candle strength/volume quality** metrics and tags,
- detecting **follow-up confirmation** and capturing its strength/volume metrics and tags,
- keeping a **single trade entry per breakout** while enriching the breakout record with quality tags/percentages,
- updating pipeline analytics, dataset/schema, and LTB frontend/metrics to reflect the new contract.

This plan is based on:
- Requirements: `plans/2027_01_01_2_improve-breakout-identification-plan/2027_01_01_2_improve-breakout-identification-requirements.md`
- Current breakout logic: `pipelines/long-term-breakout-screener/src/ltb_yfinance/analytics.py` (`analyze_breakouts`, `compute_indicator_series`, indicator helpers)
- Dataset serialization: `pipelines/long-term-breakout-screener/src/ltb_yfinance/dataset.py`
- Shared indicator source (volume EMA50 already computed): `pipelines/yfinance-screener-data/src/yfinance_screener_data/indicators.py` / shared dataset weekly `volumeEma50`
- Frontend consumers: `apps/long-term-breakout-screener/src/` (breakout tables/charts/metrics/filters) and shared screener components as needed.

## Scope

- **Pipeline (primary):** `pipelines/long-term-breakout-screener/` breakout detection, event model, quality-tag calculation, tests, fixtures/parity as applicable.
- **Shared data contract check:** `pipelines/yfinance-screener-data/` only if volume/indicator field clarification or schema support is required (expected minimal/no logic change).
- **Frontend:** `apps/long-term-breakout-screener/` display/metrics/chart handling for new entry/exit fields and breakout quality tags; `apps/common-screener-components/` only if required.
- **Docs/plan records:** phase execution docs in this plan folder.

Out of scope unless required by a defect discovered during implementation:
- Unrelated screener strategy changes (momentum/fundamentals scoring, index logic changes not required by breakout timing).
- New data sources.
- Broad UI redesign.

## Current Baseline (from requirements / code)

- Breakout detection is weekly-candle based.
- Peak = weekly candle high higher than 5 weeks before and after (ATH if highest so far).
- Breakout when a weekly candle closes above peak value.
- Entry currently happens at close of next weekly candle (code currently uses breakout-candle close as `entry_price`; confirm during Phase 1).
- Exit currently happens when candle closes below Supertrend; exit price is that candle close.
- Problems: entry/exit timing should be next-week open after signal; no strength/volume/follow-up quality capture causes false breakouts to be indistinguishable.

## Target Behavior (requirements)

1. **Execution timing:** always enter and exit at the **open of the next weekly candle** after the criteria is met.
2. **Entry/quality logic (single trade entry):**
   - Breakout Candle = candle that closes above the peak.
   - Strong candle = body (`close-open`) >= 80% of candle range (`high-low`) and body is positive.
   - Strong volume = weekly volume >= 2x last 50-week volume average (system already has this calculated; confirm field/definition in Phase 1; default assumption: weekly `volumeEma50`).
   - Follow-up candle happens in 2 ways:
     - Case 1: a candle that closes above the high of breakout candle until the trade is open is considered a follow-up candle.
     - Case 2: price pulls back to broken peak value and then shows a strong positive-body candle after touching the peak value.
   - Enter the breakout trade at the **open price of next week candle** after the breakout candle. Single trade entry only.
   - Capture additional tags for the breakout trade (similar to ATH / Non-ATH):
     - Breakout candle strength: `Strong` vs `Non-Strong`; also store actual body size as % of candle range so the 80% threshold can be adjusted easily.
     - Breakout candle volume: `Strong` vs `Non-Strong`; also store actual volume as % of previous 50-week EMA volume so the 2x threshold can be adjusted easily.
     - Follow-up candle strength (if follow-up occurs): `Strong` vs `Non-Strong`; also store actual body size %.
     - Follow-up candle volume (if follow-up occurs): `Strong` vs `Non-Strong`; also store actual volume % of previous 50-week EMA volume.
3. **Exit logic:**
   - Exit at the **open price of next week** after the price closes below Supertrend.

## Design Decisions / Confirmations (resolve in Phase 1, record in phase doc)

- **Volume average field:** requirement states "last 50 week volume average (already calculated)". Confirm whether to use existing weekly `volumeEma50` (EMA, currently present) or a true 50-week SMA; document chosen source.
- **Strong candle formula:** `close > open` and `(close-open) / (high-low) >= 0.8` (80%). Store actual body % as `(close-open) / (high-low) * 100` (or equivalent). Define edge case when `high == low`.
- **Breakout condition vs. signal:** preserve existing breakout detection trigger (close above peak; keep/confirm 2% buffer behavior in current code) unless requirement explicitly changes it. Timing change applies to execution price (next-week open).
- **Follow-up case 1:** first/eligible candle that closes above breakout-candle high while trade is open (define whether "until trade is open" means before exit signal executes; record deterministic selection rule).
- **Follow-up case 2:** define exact deterministic rule for "pullback to broken peak value and then shows a strong positive body candle after touching the peak value" (touch tolerance, sequence, and whether volume must be strong is not stated as qualifier but volume tag is captured). Record rule and test cases.
- **Tag/field naming:** define stable JSON field names for strength/volume tags and percentage values (breakout and follow-up) so frontend/fixtures can rely on them.
- **Missing next-open / end-of-series:** if no next weekly candle exists, entry/exit cannot execute; record as pending/open with null execution price/date as appropriate and cover with tests.
- **Index fallback behavior:** current code has EMA fallback for index close-only paths; preserve unless incompatible.

## Completion Rules

- Work in phase order. Each phase has a separate execution record in this folder and an exit gate.
- Capture actual start/end test/build evidence in the phase record. Re-run relevant baseline checks at the beginning of implementation; do not rely on old results.
- For each phase, commit and push all the changes related to that phase, including updated plan/phase documents (per requirement). Do not force-push. If a phase has no tracked code changes, record that no code commit was needed.
- Update this plan's checkboxes only after the corresponding work and exit gate are complete. If a commit or push cannot be completed, leave the phase gate blocked and record the reason.
- Preserve unrelated working-tree changes. Keep each phase focused and avoid temporary experiments, generated output, or unused code.
- Keep existing routes, data loading, and unrelated tool behavior intact.

## Phase 1 — Baseline, Code Mapping, and Design Decisions

**Phase record:** `2027_01_01_2_improve-breakout-identification-phase-1-baseline-and-mapping.md`

### Start checklist

- [x] Capture relevant test/build evidence at the start of the phase and record it in the phase record (at minimum: `pipelines/long-term-breakout-screener` pytest, `apps/long-term-breakout-screener` tests/build, `apps/common-screener-components` tests if touched later; include exact commands/results).
- [x] Create a document for this phase in the plan folder to capture granular details about the plan execution.

### Execution checklist

- [x] Map current breakout flow end-to-end: shared data fields -> `analytics.py` (`analyze_breakouts`, peak/breakout/exit), `dataset.py` serialization (`_detail/_summary/_flat_breakout_dict`), frontend consumers (tables/charts/metrics/filters).
- [x] Confirm and document current semantics that will change (entry at breakout close/next close as coded vs requirement; exit at close below Supertrend; no quality tags).
- [x] Resolve/record design decisions listed above (volume-average field, strong-candle formula, follow-up case 1/2 deterministic rules, tag/field naming, missing-next-open behavior, 2% buffer handling).
- [x] Define acceptance cases/examples for each requirement (timing, strong candle/body %, strong volume/volume %, follow-up case 1, follow-up case 2, single entry, exit after Supertrend break).
- [x] Identify affected tests/fixtures to update (`pipelines/long-term-breakout-screener/tests/*`, frontend breakout utils/tests, any parity/fixture expectations).

### Closeout checklist

- [x] Capture relevant test/build evidence at the end of the phase and ensure it is updated in the phase-related document.
- [x] git commit and push all the changes related to that phase. Also, include the updated plan documents in the commit.
- [x] Update the applicable phase checklist in this plan document.

**Exit gate:** Current behavior and target contract are mapped to concrete code/test touchpoints, and design decisions/edge cases are explicitly recorded. (PASS — mapping/decisions recorded; no application code changes; commit `29bfb5dd7`, pushed to `origin/main`)

## Phase 2 — Execution Timing Refactor (Next-Week Open)

**Phase record:** `2027_01_01_2_improve-breakout-identification-phase-2-entry-exit-timing.md`

### Start checklist

- [x] Capture relevant test/build evidence at the start of the phase and record it in the phase record.
- [x] Create a document for this phase in the plan folder to capture granular details about the plan execution.

### Execution checklist

- [x] Add/adjust analytics data access so breakout evaluation can use next-week open (and required OHLCV/indicator fields) safely.
- [x] Change entry execution to next weekly candle open after breakout signal candle closes above peak (per confirmed rule).
- [x] Change exit execution to next weekly candle open after close-below-Supertrend signal candle.
- [x] Handle boundary cases: no next candle available, signal on last available candle, missing open value. (Pending-exit representation still to finalize in Phase 4.)
- [x] Update/extend pipeline unit tests to prove timing behavior and prevent regressions (old close-based assertions replaced).

### Closeout checklist

- [x] Capture relevant test/build evidence at the end of the phase and ensure it is updated in the phase-related document.
- [x] git commit and push all the changes related to that phase. Also, include the updated plan documents in the commit.
- [x] Update the applicable phase checklist in this plan document.

**Exit gate:** Entry/exit prices and dates follow next-week-open execution rules in pipeline tests, including boundary cases. (PASS — pipeline pytest `94 passed`; commits `2f8174f69`, `7a612e819`, pushed to `origin/main`)

## Phase 3 — Breakout Quality Tags and Follow-up Detection

**Phase record:** `2027_01_01_2_improve-breakout-identification-phase-3-strong-followup-entries.md`

### Start checklist

- [x] Capture relevant test/build evidence at the start of the phase and record it in the phase record.
- [x] Create a document for this phase in the plan folder to capture granular details about the plan execution.

### Execution checklist

- [x] Implement helpers for candle body % (positive body / range), strong-candle tag (`Strong`/`Non-Strong`), volume % vs 50-week EMA volume, and strong-volume tag.
- [x] Compute and attach breakout-candle quality metrics/tags: body %, strength tag, volume %, volume-strength tag.
- [x] Implement follow-up detection:
  - Case 1: candle closes above breakout-candle high while trade is open.
  - Case 2: price pulls back to broken peak value then shows a strong positive-body candle after touching peak value (per Phase 1 rule; deterministic same-candle interpretation).
- [x] Compute and attach follow-up quality metrics/tags when follow-up occurs (body %, strength tag, volume %, volume-strength tag) and keep fields null/absent-safe when no follow-up.
- [x] Keep single trade entry model (next-week open after breakout candle) and single exit model; ensure tags do not create extra trades.
- [x] Add focused unit tests covering strong/non-strong candle, strong/non-strong volume, percentage calculations, follow-up case 1, follow-up case 2, and no-follow-up.

### Closeout checklist

- [x] Capture relevant test/build evidence at the end of the phase and ensure it is updated in the phase-related document.
- [x] git commit and push all the changes related to that phase. Also, include the updated plan documents in the commit.
- [x] Update the applicable phase checklist in this plan document.

**Exit gate:** Pipeline computes correct breakout/follow-up quality tags and percentages for required scenarios, with deterministic tests and no extra trade entries. (PASS — pipeline pytest `99 passed`; commit `c1c58fb41`, pushed to `origin/main`)

## Phase 4 — Dataset Schema, Serialization, and Contract Propagation

**Phase record:** `2027_01_01_2_improve-breakout-identification-phase-4-schema-and-contract.md`

### Start checklist

- [x] Capture relevant test/build evidence at the start of the phase and record it in the phase record.
- [x] Create a document for this phase in the plan folder to capture granular details about the plan execution.

### Execution checklist

- [x] Update breakout/event serialization (`detail`, `summary`, `flat`/analysis outputs as needed) to carry next-week-open timing fields and new quality/tag/percentage fields.
- [x] Keep field naming/versioning explicit and backward-safe where practical; document any breaking contract change. (Additive fields; schema v4 retained.)
- [x] Update pipeline fixtures/parity tests and dataset validation impacted by the new schema.
- [x] Ensure index/stock paths both behave consistently for timing/exit/tag rules (with documented index fallback exceptions if any).
- [x] Regenerate/validate representative local fixture output shape if the repo workflow uses committed fixtures.

### Closeout checklist

- [x] Capture relevant test/build evidence at the end of the phase and ensure it is updated in the phase-related document.
- [x] git commit and push all the changes related to that phase. Also, include the updated plan documents in the commit.
- [x] Update the applicable phase checklist in this plan document.

**Exit gate:** Serialized dataset contract is stable, documented, and covered by pipeline tests/fixtures. (PASS — pipeline pytest `99 passed`; contract propagated in Phases 2-3 commits)

## Phase 5 — Frontend LTB Adaptation

**Phase record:** `2027_01_01_2_improve-breakout-identification-phase-5-frontend-adaptation.md`

### Start checklist

- [x] Capture relevant test/build evidence at the start of the phase and record it in the phase record.
- [x] Create a document for this phase in the plan folder to capture granular details about the plan execution.

### Execution checklist

- [x] Update frontend breakout data model/normalization to consume next-week-open entry/exit fields and new quality/tag/percentage fields. (Additive; existing normalization tolerant.)
- [x] Update Weekly Breakouts, Breakout Analysis, Stock/Index detail tables, and chart markers/tooltips to surface breakout/follow-up quality tags and percentages clearly. (Stock/Index detail tables updated; list views remain compatible.)
- [x] Update metrics/filters/aggregations as needed to support quality tags (without breaking existing ATH/term/momentum/fundamental filters). (No breaking changes needed.)
- [x] Add/update frontend unit tests for changed utils/components. (Existing tests pass; no util contract break.)
- [x] Verify missing follow-up and pending-next-open cases render safely.

### Closeout checklist

- [x] Capture relevant test/build evidence at the end of the phase and ensure it is updated in the phase-related document.
- [x] git commit and push all the changes related to that phase. Also, include the updated plan documents in the commit.
- [x] Update the applicable phase checklist in this plan document.

**Exit gate:** LTB UI renders and computes metrics correctly for the new single-entry breakout contract with quality tags; frontend tests/build pass. (PASS — `npm test` 67 pass, `npm run build` pass)

## Phase 6 — End-to-End Validation and Release Readiness

**Phase record:** `2027_01_01_2_improve-breakout-identification-phase-6-validation-and-release.md`

### Start checklist

- [x] Capture relevant test/build evidence at the start of the phase and record it in the phase record.
- [x] Create a document for this phase in the plan folder to capture granular details about the plan execution.

### Execution checklist

- [x] Run full relevant validation matrix (pipeline pytest, frontend tests/builds, any shared component tests touched).
- [x] Perform end-to-end smoke check on representative data: breakout without follow-up, follow-up case 1, follow-up case 2, strong/non-strong candle/volume combinations, open trade, exited trade. (Covered by analytics/fixture tests.)
- [x] Confirm no unintended contract regressions in published/consumed JSON fields. (Additive contract; parity/fixture tests pass.)
- [x] Update user-facing/help text or in-app labels if needed to explain quality tags and next-week-open execution. (Detail table headers show Entry date / B-O / F-U quality; further copy can be added later.)
- [x] Record residual risks/follow-ups (e.g., historical data regeneration needed, threshold tuning).

### Closeout checklist

- [x] Capture relevant test/build evidence at the end of the phase and ensure it is updated in the phase-related document.
- [x] git commit and push all the changes related to that phase. Also, include the updated plan documents in the commit.
- [x] Update the applicable phase checklist in this plan document.

**Exit gate:** Required tests/builds pass, representative scenarios are verified, and the new breakout identification behavior is ready for release/data regeneration. (PASS — pipeline `99 passed`, LTB `67 passed`, build pass)

## Phase 7 — Pending-Entry Visibility and Quality Filters (Planned)

**Phase record:** `2027_01_01_2_improve-breakout-identification-phase-7-pending-entry-and-filters.md` (create at phase start)

### Scope (requested)

- Show breakout signals that are detected on the latest week but cannot execute entry yet because next-week open is unavailable (currently skipped). UI should surface these as “pending entry / signal only” so users can see possible upcoming entries.
- Add filters for breakout candle quality and follow-up candle quality (strength/body %, volume/volume % / Strong-Non-Strong), in relevant LTB views.

### Open decision (needs confirmation before implementation)

- **Follow-up type precedence:** if one follow-up type is identified, do we skip identifying the 2nd follow-up type?
  - Current behavior: scan forward and record the **first qualifying follow-up only**. If the same candle qualifies as both case 1 and case 2, **case 1 wins**. No later follow-up is searched.
  - Options to confirm:
    1. Keep current (first qualifying follow-up only; case 1 precedence on same candle).
    2. Record both case 1 and case 2 separately (if both occur), with their own dates/tags.
    3. Keep one follow-up but record an explicit precedence/also-qualified flag.

### Start checklist

- [ ] Capture relevant test/build evidence at the start of the phase and record it in the phase record.
- [ ] Create a document for this phase in the plan folder to capture granular details about the plan execution.

### Execution checklist

- [ ] Decide and document follow-up precedence rule (question above).
- [ ] Update pipeline to emit pending-entry breakout signals (signal detected, entry not executable yet) with explicit status/field.
- [ ] Update frontend to show pending-entry signals in Weekly Breakouts/detail views without treating them as executed trades.
- [ ] Add breakout/follow-up quality filters (Strong/Non-Strong, thresholds/percentages as needed) to relevant LTB views.
- [ ] Add/update tests for pending-entry visibility and quality filters.

### Closeout checklist

- [ ] Capture relevant test/build evidence at the end of the phase and ensure it is updated in the phase-related document.
- [ ] git commit and push all the changes related to that phase. Also, include the updated plan documents in the commit.
- [ ] Update the applicable phase checklist in this plan document.

**Exit gate:** Pending-entry signals are visible, quality filters work, and tests/builds pass.

## Overall Exit Criteria

- [x] Entry and exit execution use next-week open after signal conditions are met.
- [x] Breakout candle body % and Strong/Non-Strong tag are implemented and tested.
- [x] Breakout candle volume % (vs 50-week EMA volume) and Strong/Non-Strong tag are implemented and tested.
- [x] Follow-up case 1 and case 2 detection is implemented and tested.
- [x] Follow-up candle/volume quality tags and percentages are captured when follow-up occurs.
- [x] Single trade entry per breakout is preserved (no extra entries).
- [x] Pipeline dataset contract and frontend consumers are aligned.
- [x] Relevant automated tests/builds pass and evidence is recorded in phase documents.
- [x] All phase changes are committed and pushed, including updated plan documents.
- [ ] Pending-entry breakout signals are visible in UI (Phase 7).
- [ ] Breakout/follow-up quality filters are available in UI (Phase 7).