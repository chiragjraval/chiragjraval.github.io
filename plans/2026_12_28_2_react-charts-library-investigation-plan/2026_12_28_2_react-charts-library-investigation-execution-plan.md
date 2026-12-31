# React Charting Library Investigation — Execution Plan

## Objective

Identify a free-to-use, React-compatible charting library (or combination of libraries) that can improve the dashboards in `/apps/long-term-breakout-screener/` and `/apps/nhb-residex-comparison/`. Compare candidates against the required chart types, interactions, extensibility, integration effort, and licensing constraints. Deliver an evidence-backed recommendation without leaving code changes in the repository.

This is an investigation, not an implementation. Temporary local code changes are permitted only to test candidate capabilities; capture useful samples or evidence in phase documents, then remove the temporary changes.

## Working Rules

- Execute phases in order. A phase is complete only when its exit gate passes.
- Keep detailed observations, references, test results, and decisions in that phase's document in this folder.
- Do not commit any plan-related documents. They are gitignored; verify they remain ignored and untracked during closeout.
- Do not leave application or configuration changes from experiments. Preserve pre-existing user changes; clean up only changes created for this investigation.
- Treat "free to use" as a mandatory gate. Verify the current license and any commercial-use, attribution, distribution, or feature restrictions from authoritative sources; do not infer license terms from marketing pages.

## Phase 1 — Establish Scope and Baseline

**Phase document:** `2026_12_28_2_react-charts-library-investigation-phase-1-baseline.md`

### Start checklist

- [x] Capture relevant starting test/build evidence for both target apps (available test, lint, and build commands and their results); record unavailable commands or environmental blockers rather than guessing.
- [x] Create the phase document above and record the date, repository state, commands, results, and investigation scope.

### Investigation checklist

- [x] Inspect both target apps to understand their existing chart implementations, data shapes, React setup, and current interaction behavior.
- [x] Inventory the dashboard chart use cases and map them to the requirements in the requirements document.
- [x] Record relevant constraints that affect candidate evaluation, such as framework versions, rendering environment, accessibility needs, and expected data volume.
- [x] Define a consistent candidate comparison method and evidence format for later phases.

### Closeout checklist

- [x] Capture relevant end-of-phase test/build evidence and update the phase document with commands, results, and any differences from the starting evidence.
- [x] Confirm phase notes and the execution plan are ignored and untracked; do not commit plan-related documents.
- [x] Confirm no investigation code changes were made in this phase; record any unexpected repository changes without reverting them.

**Exit gate:** Both app contexts and applicable baseline evidence are documented, and the evaluation scope is traceable to the requirements.

## Phase 2 — Discover Candidates and Verify Free-to-Use Status

**Phase document:** `2026_12_28_2_react-charts-library-investigation-phase-2-candidates.md`

### Start checklist

- [x] Capture relevant starting test/build evidence for both target apps and record it in the phase document.
- [x] Create the phase document above and record the date, candidate-search method, and sources to be checked.

### Investigation checklist

- [x] Identify React-compatible chart libraries that plausibly cover the required financial and general-purpose chart types.
- [x] For each candidate, verify React compatibility, supported platforms, maintenance/activity signals, and authoritative license terms.
- [x] Exclude candidates that fail the free-to-use requirement or have a licensing restriction incompatible with the intended use; document the source and reason.
- [x] Record candidate versions, license names and links, relevant restrictions, and any unresolved licensing questions.
- [x] Keep an initial candidate set broad enough to compare financial-chart-focused and general-purpose options; do not select a winner based only on feature claims.

### Closeout checklist

- [x] Capture relevant end-of-phase test/build evidence and update the phase document with results and any differences.
- [x] Confirm phase notes and the execution plan are ignored and untracked; do not commit plan-related documents.
- [x] Confirm no investigation code changes were made in this phase; record any unexpected repository changes without reverting them.

**Exit gate:** There is a documented candidate set with authoritative license evidence, and every candidate advanced to comparison satisfies the free-to-use gate or is explicitly marked unresolved and excluded from recommendation.

## Phase 3 — Compare Capability Fit and Shortlist

**Phase document:** `2026_12_28_2_react-charts-library-investigation-phase-3-capability-matrix.md`

### Start checklist

- [x] Capture relevant starting test/build evidence for both target apps and record it in the phase document.
- [x] Create the phase document above and include the candidates and license findings carried forward from Phase 2.

### Investigation checklist

- [x] Build a requirement-by-requirement matrix distinguishing documented support, demonstrated support, workaround/custom implementation, unsupported behavior, and unknowns.
- [x] Evaluate candlesticks, volume-weighted candle width, price line/area charts, and volume bars in the same chart area.
- [x] Evaluate rendering precomputed indicator series, including Supertrend and EMA high/low/close values.
- [x] Evaluate zoom and navigation on desktop (including mouse wheel) and mobile (pinch and/or double-touch).
- [x] Evaluate custom segments and drawing primitives needed for breakouts, candlestick patterns, arrows, and labels.
- [x] Evaluate stacked fundamental bars, fundamental and Momentum Score lines, and synchronized hover/tooltips across chart components.
- [x] Assess extension points for additional candle types and strategy-specific drawings, plus React integration, responsiveness, accessibility, performance considerations, documentation, and implementation complexity.
- [x] Cite the evidence source for each material finding and shortlist candidates only where remaining unknowns can be tested in a bounded proof of concept.

### Closeout checklist

- [x] Capture relevant end-of-phase test/build evidence and update the phase document with results and any differences.
- [x] Confirm phase notes and the execution plan are ignored and untracked; do not commit plan-related documents.
- [x] Confirm no investigation code changes were made in this phase; record any unexpected repository changes without reverting them.

**Exit gate:** The matrix covers every current and future capability in the requirements, sources are recorded, and the shortlist is justified with unresolved questions stated.

## Phase 4 — Run Bounded Hands-on Proofs of Concept

**Phase document:** `2026_12_28_2_react-charts-library-investigation-phase-4-proofs-of-concept.md`

### Start checklist

- [x] Capture relevant starting test/build evidence for both target apps and record it in the phase document.
- [x] Create the phase document above, stating the shortlisted candidates, the exact capabilities to prove, and the cleanup boundary for temporary files or edits.
- [x] Record the repository state and identify pre-existing changes so cleanup will not disturb user work.

### Investigation checklist

- [x] Create only the smallest temporary local examples needed to verify capabilities that documentation or the comparison matrix could not establish.
- [x] Use representative sample data, including candles, volume, precomputed indicators, custom annotations, stacked fundamentals, and synchronized chart cursors as applicable.
- [x] Exercise desktop and mobile interactions on the available environment; document device/browser limitations where direct validation is not possible.
- [x] Record reproducible steps, library/version details, observations, screenshots or code snippets when useful, and any workaround or limitation in the phase document.
- [x] Avoid changing production app behavior or adding permanent dependencies as part of the investigation.

### Closeout checklist

- [x] Capture relevant end-of-phase test/build evidence and update the phase document with results and any differences.
- [x] Remove only temporary changes created for the proofs of concept and verify the working tree has no remaining investigation code changes.
- [x] Confirm phase notes and the execution plan are ignored and untracked; do not commit plan-related documents.
- [x] Record cleanup verification and any environmental limitation in the phase document.

**Exit gate:** Each shortlisted candidate's critical unknowns have evidence or are clearly reported as unverified, temporary code is cleaned up, and no investigation code changes remain.

## Phase 5 — Synthesize Findings and Recommend

**Phase document:** `2026_12_28_2_react-charts-library-investigation-phase-5-recommendation.md`

### Start checklist

- [x] Capture relevant starting test/build evidence for both target apps and record it in the phase document.
- [x] Create the phase document above and gather the completed candidate, capability, and proof-of-concept evidence.

### Investigation checklist

- [x] Compare candidates against mandatory requirements first; clearly distinguish pass, fail, and unverified findings.
- [x] Summarize license suitability, feature coverage, interaction quality, extensibility, integration effort, and material risks for each viable option.
- [x] Recommend a preferred library or combination, explain the trade-offs, and identify any requirements that need custom work or further validation.
- [x] Provide source links and version/date context for findings likely to change, especially licensing and support claims.
- [x] State the recommended next step separately from this investigation; do not implement it in this phase.

### Closeout checklist

- [x] Capture relevant end-of-phase test/build evidence and update the phase document with results and any differences.
- [x] Confirm the final report and all phase documents are ignored and untracked; do not commit plan-related documents.
- [x] Confirm no temporary code or dependency changes remain and record the final working-tree verification.
- [x] Update this plan's checklist items and record the final outcome and any unresolved risks in the phase document.

**Exit gate:** The recommendation is evidence-backed, addresses every current and future requirement, states license findings and unresolved risks, and the repository is left without investigation code changes.

## Final outcome (2026-12-29)

- Status: **Completed (Phases 1-5)**.
- Recommendation: **Apache ECharts (`echarts`, Apache-2.0) as primary charting library** for both apps; optional `echarts-for-react` wrapper. Lightweight Charts is the strongest financial-specialized alternative but less suitable as the single-library solution for both apps.
- Key evidence: phase docs in this folder (`phase-1`..`phase-5`), authoritative LICENSE/NOTICE links, official docs, and a temporary local PoC (npm smoke + code-pattern checks for `echarts@6.0.0` and `lightweight-charts@5.1.0`) which was removed after verification.
- Unresolved risks: browser-level wheel/pinch/double-touch and synced-tooltip UX not interactively validated in this CLI session; volume-weighted candle width requires custom renderer work; LC attribution/NOTICE obligations apply if LC is selected.
- Repo impact: no application/source/config/dependency changes; no plan docs committed (gitignored).
