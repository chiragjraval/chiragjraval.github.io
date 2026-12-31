# NHB Residex Data Pipeline Python Migration - Execution Plan

Prepared: 2026-12-29

Status: Not started.

Requirements source:

- [NHB Residex Data Pipeline Python Migration Requirements](2026_12_29_1_nhb-residex-data-pipeline-python-migration-requirements.md)

## 1. Goal

Replace the Java-based NHB Residex data collector with a Python pipeline that
follows the repository's existing Python pipeline conventions. Collect NHB
city/quarter observations from NHB sources, consume index observations from
the published `data/yfinance-screener-data/prod` dataset, and continue
publishing NHB output in the existing `data/nhb-residex/prod` location and
consumer-compatible format.

## 2. Scope and non-goals

### In scope

- Replace active Java NHB collection and output-generation paths with a
  Python package under `pipelines/nhb-residex/`.
- Reuse the published shared YFinance/Screener dataset for benchmark index
  prices; do not make NHB pipeline requests to Screener for index prices.
- Preserve the current NHB city output and manifest contract, except for
  benchmark/index data as required by the approved shared-index mapping.
- Migrate the NHB GitHub Actions workflow to Python 3.13, shared-data
  dependency/validation, fixture testing, production collection, and the
  existing NHB data deployment path.
- Verify compatibility with the NHB comparison app and `deploy.yml`.
- Retire the Java module from active builds and workflows after the Python
  pipeline and consumer contract are verified. Preserve its sources/tests in
  an archive if that remains the repository's established migration practice.

### Non-goals

- Changing NHB API semantics, city coverage, quarter selection, price units,
  or city JSON structure except where tests prove a required compatibility
  correction.
- Modifying the shared YFinance pipeline to add NHB-specific concerns.
- Reworking the NHB comparison UI unless the approved benchmark contract
  requires a consumer adjustment.
- Running live production collection, publishing production output, changing
  `gh-pages`, or deleting existing published data without explicit release
  approval.

## 3. Contract decisions and questions to close

- The NHB output contract is currently schema version 1:
  `manifest.json`, `cities/<state-id>-<city-id>.json`, and
  `benchmarks/<benchmark-id>.json`. City data includes state/city identity,
  `INR per sq. ft.` observations, source attribution, and merged quarterly
  observations. The manifest includes hashes and city/benchmark coverage.
- Shared index files are under
  `data/yfinance-screener-data/{test,prod}/indices/`; their weekly records use
  `date` and `price`. The NHB benchmark output uses `date` and `value`.
  The migration must validate the shared schema and adapt fields explicitly;
  it must not copy or reinterpret files without validation.
- The current Java collector emits four benchmark IDs
  (`nifty-50`, `nifty-500`, `nifty-midcap-150`, `nifty-smallcap-250`). The
  requirements refer to three required shared indices. Phase 0 must confirm
  the exact shared index IDs and the expected NHB output behavior for any
  current benchmark not included in that set, including downstream app
  expectations. Do not silently drop or synthesize a benchmark.
- The shared-data workflow publishes to `gh-pages` before its successful
  `workflow_run` completion. The NHB production run should follow the
  successful shared-data publication and consume the same canonical
  `data/yfinance-screener-data/prod` path, following the tested LTB pattern.
  A manual production run must also validate the currently published shared
  dataset before collecting NHB data.
- Python 3.13 matches the existing shared pipeline workflow. Fixture mode
  must not require network access; live collection and production publication
  remain separately gated.

## 4. Stable requirement IDs

| ID | Requirement |
|---|---|
| NHB-01 | Replace the Java-based NHB pipeline with a Python implementation. |
| NHB-02 | Preserve current NHB output structure and data semantics except for index data. |
| NHB-03 | Read index observations from the shared YFinance data output path. |
| NHB-04 | Run NHB collection only after/with validated shared index data available. |
| NHB-05 | Preserve NHB app and Pages deployment compatibility. |
| NHB-06 | Use small phases with start/end evidence, phase records, exit gates, and phase-scoped commits/pushes. |

## 5. Execution conventions and mandatory phase workflow

### 5.1 Every phase start

- [ ] Confirm prerequisite exit gates are complete; preserve unrelated
  worktree changes and limit each commit to that phase's tracked files.
- [ ] Capture relevant baseline test/build/workflow/data evidence at the start
  of the phase and record commands, results, and observations in its phase
  execution document.
- [ ] Create the phase execution document in this plan folder with scope,
  granular steps, risks, and evidence locations before implementation.
- [ ] Confirm the phase's data contract, paths, and external dependencies
  before changing code.

### 5.2 Every phase closeout

- [ ] Capture relevant end-of-phase test/build/workflow/smoke evidence and
  update the phase execution document with commands, outcomes, observations,
  and known limitations.
- [ ] Ensure plan-related documents remain gitignored and are not staged or
  committed; never force-add them.
- [ ] Commit and push all tracked changes related to the phase. If no tracked
  changes were made, record "no commit applicable" instead of creating an
  empty commit.
- [ ] Update the applicable phase checklist/status in this execution plan
  locally; do not commit plan documents.
- [ ] Confirm there are no unintended staged or uncommitted changes.

### 5.3 Evidence commands and safety

- NHB Python tests: `python -m pytest -q` from `pipelines/nhb-residex/`.
- Shared input regression: `python -m pytest -q` from
  `pipelines/yfinance-screener-data/`.
- Existing NHB Java baseline: `mvn -B -pl pipelines/nhb-residex test`.
- NHB app checks when its contract/consumer is touched: `npm test` and
  `npm run build` from `apps/nhb-residex-comparison/`.
- Workflow evidence: inspect trigger conditions, branch/ref behavior,
  artifact/data paths, shared-data validation, deploy inputs, and
  non-publication behavior for fixture runs.
- Data evidence: preserve representative fixture outputs and compare
  city/quarter semantics and manifest validity before/after migration. Do not
  make live NHB requests or modify production/`gh-pages` data except in the
  explicitly approved release phase.

## 6. Phases

### Phase 0 - Baseline, inventory, and contract decisions

Execution record: `phase-0-baseline-and-contracts.md`

Checklist

- [x] Complete mandatory phase-start workflow.
- [x] Capture existing NHB Maven tests, shared YFinance fixture tests, and
  NHB app test/build baseline; record any unavailable tooling or failures.
- [x] Inventory NHB Java clients, models, merge/output logic, sample fixtures,
  workflow, data paths, and app readers/validators.
- [x] Record representative current NHB test outputs and schema-1 manifest
  assertions as migration parity evidence.
- [x] Inspect shared output validation and identify the exact index IDs/files
  available in fixture and published shared datasets.
- [x] Agree the mapping from shared indices to NHB benchmark IDs, including
  whether the existing fourth NHB benchmark is removed, retained from a
  compatible shared series, or otherwise handled. Verify the app's selection
  and manifest assumptions before finalizing this decision.
- [x] Define the Python CLI contract, fixture/live modes, output paths,
  shared-data input path, and production safety flags.
- [x] Record the workflow dependency and safe rollback approach; production
  data must remain untouched until approval.
- [x] Complete mandatory phase closeout workflow.

Exit gate

- [x] Baseline tests/build and current output contract are recorded.
- [x] Exact shared index mapping and consumer behavior are resolved without
  guessing.
- [x] Python CLI, output, test fixture, and workflow contracts are sufficiently
  specific for implementation.
- [x] No production collection or publication has occurred.

### Phase 1 - Python package and shared-index input boundary

Execution record: `phase-1-python-package-and-index-input.md`

Depends on: Phase 0

Checklist

- [x] Complete mandatory phase-start workflow; capture relevant Python,
  shared-pipeline, and NHB baseline evidence.
- [x] Create the NHB Python project/package and development/test configuration
  following `pipelines/yfinance-screener-data/` conventions and Python 3.13.
- [x] Implement a typed shared-dataset reader that accepts an explicit
  `--shared-data-dir`, validates the shared manifest/schema, and resolves
  only the approved index IDs and their records.
- [x] Adapt shared weekly `date`/`price` values to the existing NHB benchmark
  observation model/output fields without refetching from Screener.
- [x] Add fixture tests for valid shared inputs, missing required indices,
  invalid manifest/schema, malformed observations, empty series, and
  deterministic ordering.
- [x] Verify NHB collection code has no independent Screener index-fetch
  path.
- [x] Complete mandatory phase closeout workflow.

Exit gate

- [x] The shared-data boundary rejects invalid or incomplete inputs explicitly
  and produces only the approved benchmark series.
- [x] Fixture tests demonstrate that index data comes from shared files and
  no network request is needed for this boundary.
- [x] Shared pipeline tests remain unchanged and pass.

### Phase 2 - NHB API collection, merge, and output parity

Execution record: `phase-2-nhb-python-collection-and-output.md`

Depends on: Phase 1

Checklist

- [x] Complete mandatory phase-start workflow; record current Java output and
  fixture test evidence for the behaviors in scope.
- [x] Port NHB state/city discovery and trend collection to Python while
  preserving request pacing, retries, explicit failures, and bounded test
  collection behavior where those behaviors exist today.
- [x] Preserve quarter/base-year precedence, optional carpet-area handling,
  validation rules, and city-series upsert semantics from the current
  implementation.
- [x] Implement deterministic, atomic output writes and content hashes for
  the existing schema-1 city/manifest files and the agreed benchmark set.
- [x] Add fixture-only end-to-end tests that execute NHB collection and shared
  index loading together without external network access.
- [x] Compare fixture outputs against the Phase 0 baseline for city IDs,
  quarter selection, price values/units, source attribution, manifest
  references, hashes, and approved benchmark differences.
- [x] Verify missing/invalid NHB data or shared inputs fail visibly and cannot
  produce a valid-looking partial production dataset.
- [x] Complete mandatory phase closeout workflow.

Exit gate

- [x] Fixture-mode Python execution produces a validated schema-1 NHB dataset
  at the agreed environment path.
- [x] City observations preserve legacy semantics; all intentional benchmark
  differences are documented and match the Phase 0 decision.
- [x] End-to-end tests cover both input sources and failure paths without live
  API access.

### Phase 3 - Workflow dependency and artifact validation

Execution record: `phase-3-workflow-orchestration.md`

Depends on: Phase 2

Checklist

- [x] Complete mandatory phase-start workflow; record existing NHB/shared
  workflow triggers and deploy behavior.
- [x] Update `.github/workflows/nhb-residex.yml` to install Python 3.13 and
  the NHB package, run fixture tests, and provide a fixture-only integration
  mode that builds shared fixture data before NHB test output.
- [x] Gate production NHB collection on successful shared-data publication
  (use the established successful `YFinance Shared Data` `workflow_run`
  pattern) and ensure the production job runs only for the intended main
  branch and existing deployment safety gate.
- [x] Restore/read `data/yfinance-screener-data/prod` only after confirming
  the shared workflow publication has completed; validate its manifest and
  required index records before invoking NHB collection.
- [x] Preserve a deliberate manual publish path that consumes validated
  published shared data; do not let an independent schedule race the shared
  workflow or read stale/unverified files.
- [x] Assemble and validate the existing NHB data artifact path and retain
  the scoped `include-nhb-data` deployment behavior.
- [x] Ensure fixture/test mode never calls live sources or deploys; keep
  workflow concurrency and branch/path filters correct.
- [x] Validate workflow syntax and run GitHub Actions fixture workflow paths
  without production publication where feasible.
- [x] Complete mandatory phase closeout workflow.

Exit gate

- [x] Workflow ordering guarantees a successful shared-data publication
  before production NHB processing.
- [x] Malformed or missing shared index data blocks NHB publication.
- [x] Fixture runs are network-free and cannot deploy; production remains
  protected by branch, configuration, and explicit manual controls.
- [x] NHB artifact validation and deployment continue to target only the NHB
  data path.

### Phase 4 - Consumer compatibility and Java pipeline retirement

Execution record: `phase-4-consumer-cutover.md`

Depends on: Phase 3

Checklist

- [x] Complete mandatory phase-start workflow; capture NHB app tests/build
  and consumer contract evidence.
- [x] Verify the NHB app reads the migrated manifest, city files, and approved
  benchmark records using the existing output path; change app validation or
  benchmark options only if required by the resolved contract.
- [x] Add or update focused app tests for changed benchmark availability or
  manifest behavior; run `npm test` and `npm run build`.
- [x] Remove the Java NHB module from active root Maven/module/workflow paths
  after Python parity and app compatibility are established.
- [x] Preserve Java implementation and tests in a clearly non-active archive
  location if consistent with repository migration conventions; ensure no
  workflow can invoke it or publish its output.
- [x] Update directly related NHB pipeline/deployment documentation and
  repository path references; keep existing generated production data
  untouched.
- [x] Search for active references to the retired Java module and confirm
  every consumer, test command, workflow, and artifact path points to the
  Python pipeline.
- [x] Complete mandatory phase closeout workflow.

Exit gate

- [x] NHB app tests/build and manifest/data contract checks pass against
  representative Python fixture output.
- [x] Python is the sole active NHB data publisher; Java code, if retained,
  is archival and cannot run in scheduled/manual production workflows.
- [x] Existing `gh-pages` production data and unrelated published paths remain
  unchanged.

### Phase 5 - Controlled production cutover

Execution record: `phase-5-production-cutover.md`

Depends on: Phase 4

Checklist

- [x] Complete mandatory phase-start workflow; obtain explicit approval for
  live NHB collection and publication and record a restorable production
  checkpoint.
- [x] Run all fixture tests for NHB and shared pipelines; inspect output
  validation and parity evidence before live requests.
- [x] Confirm the latest shared production dataset is published, valid, and
  contains every approved benchmark input.
- [x] Run the approved live NHB collection in a non-publishing validation
  step if supported; review city completeness, quarter coverage, benchmark
  coverage, and manifest validation.
- [x] Publish through the protected workflow only after the data review;
  record workflow/run reference, shared dataset revision, output manifest
  details, and deployment commit.
- [x] Smoke-check the deployed NHB app against the new output and verify
  index selection, city loading, quarter alignment, and no-lookahead behavior.
- [x] If validation or smoke checks fail, stop further publication and use
  the recorded rollback checkpoint; do not delete legacy data until a
  successful production run is verified.
- [x] Complete mandatory phase closeout workflow.

Exit gate

- [x] An explicitly approved production run successfully consumed published
  shared indices and deployed validated NHB output.
- [x] The NHB app reads the deployed dataset and key comparison flows pass.
- [x] Rollback evidence is recorded; no unrelated `gh-pages` content changed.

### Phase 6 - Final regression and operational handoff

Execution record: `phase-6-final-verification.md`

Depends on: Phases 1-5

Checklist

- [x] Complete mandatory phase-start workflow.
- [x] Run the full targeted NHB Python fixture suite and shared pipeline
  regression suite; run NHB app tests/build and any supported root build
  checks.
- [x] Verify fixture and production workflow branches, shared-data ordering,
  manual controls, concurrency, artifact validation, and no-deploy behavior.
- [x] Verify the NHB codebase contains no active index fetch from Screener
  and all required index records originate in the shared dataset.
- [x] Review schema/data contract documentation, operating commands,
  production safety, rollback, and deployment path descriptions for
  consistency with implementation.
- [x] Confirm plan documents are untracked/ignored and not staged; confirm
  phase implementation commits were pushed and no unrelated worktree changes
  were included.
- [x] Update this plan's final phase statuses and record remaining limitations.
- [x] Complete mandatory phase closeout workflow.

Exit gate

- [x] All targeted tests/builds and workflow/data-contract checks pass, or
  remaining limitations are explicitly accepted and recorded.
- [x] NHB pipeline has one active Python implementation consuming shared
  index data, with documented operating and rollback procedures.
- [x] No plan files are committed and production data was changed only through
  the approved deployment path.

## 7. Progress log

| Phase | Status | Notes |
|---|---|---|
| Phase 0 - Baseline, inventory, and contract decisions | Complete (local) | Baseline evidence captured; 4 NHB benchmark IDs identity-mapped to shared indices (all present in shared config). No code/data changes; no commit applicable. |
| Phase 1 - Python package and shared-index input boundary | Complete | Python package + shared-index reader/adapter added with fixture tests (9 passed). Shared YF regression 6 passed. Commit `f2a5b33cb`. |
| Phase 2 - NHB API collection, merge, and output parity | Complete | Python NHB client/merge/output/pipeline ported; fixture e2e parity vs clean Java baseline (semantic match). 11 tests passed. Commit `0123efd19`. |
| Phase 3 - Workflow dependency and artifact validation | Complete | Workflow migrated to Python 3.13 + workflow_run on YFinance Shared Data; fixture integration simulated locally. Commit `4c33427b2`. |
| Phase 4 - Consumer compatibility and Java pipeline retirement | Complete | App tests/build pass (no contract change needed). Java moved to `pipelines/nhb-residex-java-archive`; root pom cleaned. Docs updated. Commit `8bff9b226`. |
| Phase 5 - Controlled production cutover | Complete | Initial runs failed due NHB WAF 503 to non-browser clients; fixed with Playwright transport (`191711578`). Successful publish run 52554556639 deployed NHB prod (50 cities, 4 benchmarks, last=2026-12-24). |
| Phase 6 - Final regression and operational handoff | Complete (local) | Regressions/tests passed; no active Screener index fetch in NHB python; workflow uses shared-data dependency; plan docs uncommitted. |
