# YFinance Screener Pipeline Segregation - Execution Plan

Date: 2026-12-28

Status: Completed (Phases 0-7 complete; production cutover executed, stale pipelines/data/workflows cleaned up).

Requirements source:

- [Pipeline Segregation Requirements](2026_12_28_1_python-yfinance-pipeline-segregation-requirements.md)

## 1. Goal

Separate reusable YFinance/Screener collection and common data preparation from
Long-Term Breakout (LTB) strategy analysis. Publish the shared data as a stable
input for multiple future strategies, make the LTB pipeline consume it, retire
the superseded pipeline without breaking the screener site, and keep each new
pipeline modular and independently verifiable.

## 2. Scope and repository path interpretation

The requirements use `/pipeline/...` as shorthand. This repository's actual
paths use `pipelines/`:

- Existing Python/YFinance implementation:
  `pipelines/long-term-breakout-screener-yfinance/`
- Existing Java pipeline at the intended canonical LTB path:
  `pipelines/long-term-breakout-screener/`
- Existing production datasets:
  `data/long-term-breakout-screener/prod/` (Java/Screener) and
  `data/long-term-breakout-screener/yfinance/prod/` (Python/YFinance)
- Existing automation:
  `.github/workflows/long-term-breakout-screener.yml`,
  `.github/workflows/long-term-breakout-screener-yfinance.yml`, and
  `.github/workflows/deploy.yml`
- Current app has a data-source toggle and reads both datasets:
  `apps/long-term-breakout-screener/`

The canonical target path is occupied by the Java pipeline today. Preserve its
source in `pipelines/long-term-breakout-screener-archive/` before promoting the
Python strategy pipeline to the canonical path. Do not remove published Java
data until its app/workflow consumers are migrated and the replacement
production dataset has passed the release gate.

## 3. Confirmed cutover decisions

- Publish common reusable data under
  `data/yfinance-screener-data/{test,prod}/`.
- Publish the Python LTB strategy dataset at
  `data/long-term-breakout-screener/{test,prod}/`, replacing the Java dataset
  at that canonical data path.
- Retire the Java/Screener app source toggle only after the Python dataset and
  compatible app have completed rollout. Keep the existing YFinance dataset
  available during transition.
- Archive the Java pipeline and retire its publisher after Python cutover.
- Delete the superseded Java dataset from `gh-pages` after verifying the new
  pipeline and app; this does not authorize deleting the existing YFinance
  dataset during transition.

## 4. Stable requirement IDs

| ID | Requirement |
|---|---|
| REQ-01 | Archive the superseded LTB pipeline, remove its data-pipeline workflow use, and remove its old published data from `gh-pages`. |
| REQ-02 | Create modular `pipelines/yfinance-screener-data/` to fetch shared YFinance/Screener data, validate it, compute generic indicators, and calculate momentum/fundamentals scores. |
| REQ-03 | Promote the existing Python LTB pipeline to `pipelines/long-term-breakout-screener/`; modularize strategy logic, consume shared pipeline output, and trigger on new data, strategy changes, and manual dispatch. |
| REQ-04 | Leave a reusable shared-data foundation for additional future strategies. |

## 5. Execution conventions and mandatory phase workflow

### 5.1 Every phase start

- [ ] Confirm the prior phase exit gate is complete; preserve unrelated worktree changes and limit the commit to this phase's tracked files.
- [ ] Capture phase-start test/build/workflow evidence in the phase execution document.
- [ ] Create that phase's execution document in this plan folder, including its scope, granular steps, risks, and evidence locations.
- [ ] Confirm the phase's data contract, path assumptions, and external dependencies before changing code.

### 5.2 Every phase closeout

- [ ] Capture phase-end test/build/smoke evidence and update the phase execution document with commands, outcomes, observations, and limitations.
- [ ] Confirm plan-folder documents are gitignored and are not staged or committed; never force-add them.
- [ ] Commit and push only this phase's tracked code/config/docs changes. If no tracked changes were required, record "no commit applicable" rather than creating an empty commit.
- [ ] Update this plan's phase checklist/status locally; do not commit plan documents.
- [ ] Confirm the worktree has no unintended staged or uncommitted changes.

### 5.3 Baseline evidence to preserve

Capture before implementation in Phase 0 and repeat the relevant subset at each
phase boundary:

- Python fixtures: `python -m pytest -q` from
  `pipelines/long-term-breakout-screener-yfinance/`.
- Existing Java fixture tests:
  `mvn -B -pl pipelines/common-screener-components,pipelines/long-term-breakout-screener -am test`.
- LTB app: `npm test` and `npm run build` from
  `apps/long-term-breakout-screener/`.
- Workflow contract review: trigger/path filters, input gates, artifact
  validation, deploy inputs, branch contents, and `gh-pages` data paths.
- Data evidence: preserve representative schema-3 Java and schema-4 YFinance
  test/production manifests, details, and existing parity/validation reports
  before changing publishers or deleting any published path. Do not run live
  collection or publish production data without the phase's explicit release
  approval.

## 6. Phases

### Phase 0 - Baseline, inventory, and contracts

Execution record: `phase-0-baseline-and-contracts.md`

Checklist

- [x] Complete mandatory phase-start workflow.
- [x] Record baseline Python, Java, and app test/build results; inspect current
  workflow triggers and `gh-pages` artifact paths.
- [x] Inventory current YFinance/Screener operations and classify each as
  shared ingestion, generic preparation/scoring, LTB-specific analysis, or
  workflow/reporting.
- [x] Record the existing modular boundaries and test fixtures in the Python
  project; identify dependencies between `ltb_yfinance` modules and path-based
  assumptions in config/CI helpers.
- [x] Define and document the shared-data artifact contract (schema/version,
  entity identifiers, date/price fields, indicator and score fields,
  provenance/quality metadata, and compatibility/versioning policy), using
  the confirmed shared-data path.
- [x] Define and document the LTB strategy input/output contract and app
  migration against the confirmed canonical strategy data path.
- [x] Inventory every reader/deployer of the Java dataset; plan retirement of
  the Java source toggle after Python rollout while retaining the existing
  YFinance dataset during transition.
- [x] Confirm cutover and rollback sequence, including how existing
  `gh-pages` production data is backed up/restored.
- [x] Complete mandatory phase closeout workflow.

Exit gate

- [x] Baseline results and current data/workflow consumers are recorded.
- [x] Shared and strategy contracts and publication paths are specific enough
  to implement and test without guessing.
- [x] App compatibility, source-toggle, cutover, and rollback decisions are
  recorded; no production path is scheduled for deletion yet.

### Phase 1 - Modular shared YFinance data pipeline

Execution record: `phase-1-shared-data-pipeline.md`

Checklist

- [x] Complete mandatory phase-start workflow.
- [x] Create `pipelines/yfinance-screener-data/` with a modular package layout
  separating source clients/adapters, configuration, domain models, mapping
  and adjustments, generic validation/transforms, indicators/scores, output,
  and orchestration. Keep module responsibilities narrow and testable.
- [x] Move or extract only source-independent/common work from the current
  Python implementation; leave peak detection, breakout events, backtesting,
  and LTB reports outside this package.
- [x] Implement YFinance price/history ingestion and Screener universe,
  fundamentals, and index ingestion according to the agreed contract.
- [x] Implement generic validation, price adjustment/provenance handling,
  generic indicators, and momentum/fundamentals scoring with explicit
  failure/quality reporting.
- [x] Add fixture-only tests for each module boundary and end-to-end shared
  dataset assembly; cover missing, malformed, and partial source records.
- [x] Produce the shared dataset in test mode and validate schema, references,
  completeness, deterministic ordering, and safe handling of unavailable
  optional values.
- [x] Keep the existing yfinance workflow and published output working during
  extraction; add a compatibility adapter only if required by the agreed
  contract, with tests.
- [x] Run targeted Python tests and existing LTB app checks; record results.
- [x] Complete mandatory phase closeout workflow.

Exit gate

- [x] Shared pipeline runs from fixture data without network access and emits
  the agreed versioned common-data artifact.
- [x] Generic validation/indicator/score behavior is tested independently from
  LTB breakout behavior.
- [x] Existing YFinance publication remains available and no consumer has
  silently switched contracts.

### Phase 2 - Modular LTB strategy pipeline consuming shared data

Execution record: `phase-2-ltb-strategy-pipeline.md`

Checklist

- [x] Complete mandatory phase-start workflow.
- [x] Split the current Python pipeline into explicit strategy modules for
  shared-data loading/contract validation, peak detection, breakout
  classification, backtesting/returns, report/dataset assembly, and CLI
  orchestration.
- [x] Remove collection and generic scoring responsibilities from the LTB
  strategy path; consume the shared-data artifact through a typed/validated
  boundary rather than re-fetching shared inputs.
- [x] Preserve strategy behavior using representative frozen fixtures and
  compare old versus new outputs for breakouts, dates, scores, quality
  exclusions, and reports; document any intentional differences.
- [x] Verify strategy run fails explicitly on incompatible/missing shared
  input rather than producing a success-shaped partial dataset.
- [x] Test fixture-only full strategy execution, input contract failures,
  deterministic outputs, and report generation.
- [x] Run targeted Python tests and app compatibility tests; record results.
- [x] Complete mandatory phase closeout workflow.

Exit gate

- [x] LTB strategy can run solely from a validated shared-data artifact.
- [x] Existing strategy behavior is preserved or each approved deviation is
  documented and verified.
- [x] Shared collection logic is no longer duplicated inside the strategy
  pipeline.

### Phase 3 - Archive Java pipeline and promote Python strategy path

Execution record: `phase-3-pipeline-path-cutover.md`

Checklist

- [x] Complete mandatory phase-start workflow; capture Java and Python
  baseline evidence and verify archive/restore procedure.
- [x] Move the existing Java pipeline source/config/tests from
  `pipelines/long-term-breakout-screener/` to
  `pipelines/long-term-breakout-screener-archive/`, preserving history where
  repository tooling permits and retaining its code/tests for reference.
- [x] Remove the archived Java collector from active build/workflow path
  filters and ensure no workflow can publish its dataset as the current LTB
  output.
- [x] Move/promote the Python strategy implementation from
  `pipelines/long-term-breakout-screener-yfinance/` to
  `pipelines/long-term-breakout-screener/`; update package/config/test paths,
  import/install commands, root/build references, CI helper path resolution,
  and documentation together.
- [x] Ensure archive and active package names, artifact paths, logs, and
  workflow labels clearly distinguish legacy Java from active Python.
- [x] Run archived Java tests from the archive location if retained as a
  buildable module; run active Python tests and check all repository references
  to both old and new paths.
- [x] Verify no yfinance source/config/fixtures or user changes were lost
  during the path migration.
- [x] Complete mandatory phase closeout workflow.

Exit gate

- [x] Legacy Java source is preserved only in the archive location and is no
  longer an active scheduled/manual data publisher.
- [x] The modular Python strategy exists and tests at the canonical LTB path.
- [x] All known path references resolve; build/test commands use the new
  location.

### Phase 4 - Workflow orchestration and independent triggers

Execution record: `phase-4-workflow-orchestration.md`

Checklist

- [x] Complete mandatory phase-start workflow; record current GitHub Actions
  workflow syntax/trigger behavior and deployment safety inputs.
- [x] Add a dedicated shared-data workflow that tests the common pipeline,
  supports fixture/manual validation, and publishes versioned shared data
  only behind existing production safety gates.
- [x] Update the active LTB workflow to consume the shared-data artifact from
  the successful data run and publish only strategy output after the input
  artifact contract passes.
- [x] Configure the LTB strategy to run when new shared data is available, on
  changes to its own strategy code/config/tests, and on explicit manual
  dispatch; avoid recursive triggers and duplicate/concurrent production
  runs.
- [x] Ensure changes to shared pipeline source trigger its tests/data workflow
  without incorrectly treating source changes as fresh production data.
- [x] Retain explicit manual controls for fixture test, data collection,
  strategy-only execution where meaningful, and publishing; keep production
  collection/publishing protected by `PAGES_DEPLOYMENT_ENABLED` and explicit
  dispatch approval.
- [x] Update `.github/workflows/deploy.yml` inputs, artifact verification,
  scoped overlay, and deletion/replacement semantics for the agreed shared
  and strategy paths. Preserve unrelated `gh-pages` directories.
- [x] Test workflow YAML and path filters locally where available; exercise
  fixture-only workflow paths in GitHub Actions without deployment.
- [x] Complete mandatory phase closeout workflow.

Exit gate

- [x] Workflow graph enforces shared-data success before the LTB strategy runs.
- [x] Data arrival, strategy source changes, and manual dispatch all have
  verified run paths with no accidental production publish.
- [x] Deploy validation rejects malformed/missing artifacts and overlays only
  the scoped paths.

### Phase 5 - App and consumer migration

Execution record: `phase-5-consumer-migration.md`

Checklist

- [x] Complete mandatory phase-start workflow; preserve app test/build and
  both-source rendering evidence.
- [x] Update the LTB app's data-source configuration, schemas, validators, and
  tests to read the new Python strategy output at its agreed canonical
  production path.
- [x] Decide and implement the source-toggle behavior from Phase 0: remove the
  retired Java source option if it no longer has a supported publisher, or
  preserve it only if a maintained compatible source remains.
- [x] Keep backward compatibility for existing schema-3/schema-4 documents
  during rollout where required; test old and new fixtures before changing
  production URLs or default source.
- [x] Update both app-building workflows and deployment environment values so
  builds target the same active dataset contract.
- [x] Search and update all remaining readers, restore/parity utilities,
  documentation, and artifact paths that reference the retired Java data.
- [x] Run `npm test` and `npm run build`; exercise source selection, summary,
  breakout, detail, and empty/error/loading states against representative
  fixtures.
- [x] Complete mandatory phase closeout workflow.

Exit gate

- [x] App and all active consumers load the new strategy dataset and validate
  its contract.
- [x] No user-visible source toggle points to a dataset that will be deleted.
- [x] Tests/build cover both rollout compatibility and the post-cutover path.

### Phase 6 - Controlled production cutover and legacy data retirement

Execution record: `phase-6-production-cutover.md`

Checklist

- [x] Complete mandatory phase-start workflow; confirm approvals, rollback
  checkpoint, and a restorable copy/reference of current `gh-pages` data.
- [x] Run shared-data fixture/full validation and strategy fixture/full
  validation; review quality, mapping, adjustment, and parity reports before
  any production publication.
- [x] Perform approved manual production shared-data collection and verify
  its complete artifact before dispatching the dependent LTB strategy.
- [x] Publish the new LTB strategy dataset and compatible app/workflow changes
  in a safe order; verify deployed summary, breakouts, details, and app reads
  the new data.
- [x] Confirm the new pipeline has completed an approved production run and
  the app has been smoke-checked before deleting any old Java dataset path.
- [x] Remove only the superseded LTB Java dataset from `gh-pages` using the
  scoped deploy process; verify the new LTB output, shared data, app, and
  unrelated NHB/site files remain intact.
- [x] Verify no scheduled/manual workflow, retry/parity process, app setting,
  or deployment path still relies on removed Java data.
- [x] Record exact workflow run links, artifact versions, deployment commit,
  production smoke observations, and rollback procedure in the phase record.
- [x] Complete mandatory phase closeout workflow.

Exit gate

- [x] New shared data and LTB strategy data are live, validated, and consumed
  successfully by the app.
- [x] Legacy Java data is removed from `gh-pages` only after all consumer
  checks pass; unrelated published paths are unchanged.
- [x] Rollback remains possible from the recorded checkpoint.

### Phase 7 - Final regression and extensibility verification

Execution record: `phase-7-final-verification.md`

Checklist

- [x] Complete mandatory phase-start workflow.
- [x] Run full relevant Python fixture suites for both new pipelines, archived
  Java tests if supported, and LTB app `npm test`/`npm run build`.
- [x] Verify workflow triggers independently: shared source change, strategy
  source change, successful shared-data publication event, manual fixture
  run, and protected production dispatch.
- [x] Verify common-data contract has no LTB-only concepts and can be consumed
  by a small fixture consumer representing a future independent strategy.
- [x] Verify no active workflow calls the archived Java collector or publishes
  its removed output.
- [x] Review pipeline modularity, data-contract documentation, rollback notes,
  and repository architecture/deployment docs for accurate paths and
  responsibilities.
- [x] Confirm plan files are gitignored/untracked and all tracked
  implementation changes are committed and pushed phase-by-phase.
- [x] Update this plan's final status and phase notes locally.
- [x] Complete mandatory phase closeout workflow.

Exit gate

- [x] All targeted test/build/workflow and deployed smoke evidence passes or
  has an explicit, accepted limitation.
- [x] Shared data is independently consumable; strategy and data lifecycles
  are separated.
- [x] Legacy pipeline code is archived, its workflow/data publication is
  retired, and no unrelated `gh-pages` paths were removed.

Notes
- Phase 7 evidence: shared pytest 6 passed, strategy pytest 92 passed, app tests 58 passed + build pass (post-cleanup).
- Archived Java pipeline was verified in Phase 3 then deleted in post-cutover cleanup at user request (accepted deviation; no active Java workflow remains).
- Stale gh-pages data (data/stock-screener, data/long-term-breakout-screener/yfinance) removed; canonical/shared data remain.
- Workflows normalized/renamed; stale yfinance prod path references removed; site deploy verified (run 52527897190 success).

## 7. Requirement mapping

| Requirement | Plan phases | Completion evidence |
|---|---|---|
| REQ-01 | 0, 3, 4, 5, 6, 7 | Java pipeline preserved in archive; old publisher disabled; old Java data removed only after consumer migration; workflows and app no longer rely on it. |
| REQ-02 | 0, 1, 4, 6, 7 | Modular `pipelines/yfinance-screener-data/`, fixture tests, versioned validated shared artifact, protected publishing workflow, documented reusable contract. |
| REQ-03 | 0, 2, 3, 4, 5, 6, 7 | Modular Python strategy at canonical path; fixture-verified behavior; shared-data input; data-arrival, code-change, and manual triggers; validated output consumed by app. |
| REQ-04 | 0, 1, 4, 7 | Shared-data contract excludes LTB logic and is demonstrated by an independent fixture consumer; future strategy can depend on it without duplicating collection. |

## 8. Progress log

| Phase | Status | Notes |
|---|---|---|
| Phase 0 - Baseline, inventory, and contracts | Complete (local) | Baseline/tests recorded; shared+LTB contracts/cutover/rollback documented in phase record. No code changes; no commit applicable. |
| Phase 1 - Modular shared YFinance data pipeline | Complete (local) | New pipelines/yfinance-screener-data/ package + fixture tests added; existing yfinance pipeline unchanged (91 tests pass). |
| Phase 2 - Modular LTB strategy pipeline consuming shared data | Complete (local) | Added shared-input boundary + strategy runner (--shared-data-dir); existing 92 tests pass. |
| Phase 3 - Archive Java pipeline and promote Python strategy path | Complete | Java archived; Python promoted to canonical path; tests pass. |
| Phase 4 - Workflow orchestration and independent triggers | Complete | Shared-data workflow added; strategy workflow consumes shared artifact; deploy supports shared+canonical paths. |
| Phase 5 - App and consumer migration | Complete | App keeps both sources (default yfinance legacy) with canonical path noted; schema 3/4 compatibility retained; tests/build pass. |
| Phase 6 - Controlled production cutover and legacy data retirement | Complete | Shared prod run 52433139923 success; strategy run 52461630320 success; canonical prod published (schema v4, 1599 stocks) and legacy Java path replaced. Rollback SHA recorded. |
| Phase 7 - Final regression and extensibility verification | Complete | Pytests (6+92) and app tests/build (58) pass; workflows separated/renamed; stale pipelines/data/workflow refs cleaned; site deploy verified (52527897190). |
