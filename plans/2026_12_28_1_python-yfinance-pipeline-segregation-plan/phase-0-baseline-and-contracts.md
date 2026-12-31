# Phase 0 - Baseline, inventory, and contracts

Date: 2026-12-28
Plan: `2026_12_28_1_python-yfinance-pipeline-segregation-execution-plan.md`
Status: Complete (local execution record; plan docs remain gitignored/uncommitted)

## 1. Scope

- Capture baseline test/build/workflow/data evidence for the current Python YFinance pipeline, Java LTB pipeline, and LTB app.
- Inventory current Python pipeline operations and classify shared vs LTB-specific responsibilities.
- Record existing Python module boundaries, tests/fixtures, and path/config assumptions.
- Define the shared-data artifact contract (new `data/yfinance-screener-data/{test,prod}/`).
- Define the LTB strategy input/output contract and app migration contract (canonical `data/long-term-breakout-screener/{test,prod}/`).
- Inventory Java-dataset consumers/deployers and record source-toggle/cutover/rollback decisions.
- No code/config/runtime behavior changes in this phase.

## 2. Phase-start workflow

- [x] Prior phase exit gate: N/A (Phase 0 is first phase).
- [x] Worktree preserved: started on clean `main...origin/main` (`git status --short --branch` showed no local changes).
- [x] Phase-start baseline evidence captured (see Section 5).
- [x] Phase execution document created (this file).
- [x] Data contract/path/dependency assumptions confirmed before any code change (no code changed).

## 3. Granular steps executed

1. Read plan + requirements.
2. Confirmed clean worktree and gitignored plan folder (`.gitignore` rule `/plans/`).
3. Inventoried repo paths: pipelines (`common-screener-components`, `long-term-breakout-screener` Java, `long-term-breakout-screener-yfinance` Python), app (`apps/long-term-breakout-screener`), data (`data/long-term-breakout-screener/{test,yfinance/test}`), workflows (Java LTB, YFinance LTB, deploy, NHB).
4. Ran baseline Python fixture tests.
5. Ran baseline Java fixture tests.
6. Ran baseline LTB app tests and production build.
7. Inspected workflow triggers/path filters/artifact/deploy contracts.
8. Inspected Python package modules, config, tests, fixtures, and app data-source/validation code.
9. Defined shared-data and LTB strategy contracts, consumer inventory, cutover/rollback.

## 4. Risks / notes

- Local shell wrapper returned exit code 1 for some PowerShell `... | Select-Object -Last N` commands even when command output showed success (`BUILD SUCCESS`, `91 passed`, `58 pass / 0 fail`, Vite `built`). Evidence is the captured command output below; no test/build failure was indicated.
- Java pipeline `target/` and Python `.venv/`, `__pycache__`, and `.egg-info` exist locally but are untracked/ignored; do not stage/commit.
- Local checked-in Java test fixture `data/long-term-breakout-screener/test/summary.json` shows `schemaVersion: 2`, while deploy workflow validates production Java artifacts as schema 3 and app accepts schema 3/4. Treat schema 3 as the production Java contract; confirm fixture-version intent during Phase 3/5 path/app migration (no change now).
- No live network collection, no production publish, no `gh-pages` mutation performed.

## 5. Baseline evidence (phase start)

### 5.1 Python fixture tests (pass)

Command:
```powershell
cd pipelines/long-term-breakout-screener-yfinance
.\.venv\Scripts\python.exe -m pytest -q
```

Result:
- `91 passed in 4.12s`

### 5.2 Java fixture tests (pass)

Command:
```powershell
mvn -B -pl pipelines/common-screener-components,pipelines/long-term-breakout-screener -am test
```

Result (tail):
- `common-screener-components ... Tests run: 63/0/0/0` (module summary shown in reactor)
- `long-term-breakout-screener-pipeline ... Tests run: 63, Failures: 0, Errors: 0, Skipped: 0`
- Reactor: `BUILD SUCCESS` (`common-screener-components` SUCCESS, `long-term-breakout-screener-pipeline` SUCCESS)

### 5.3 LTB app tests (pass)

Command:
```powershell
cd apps/long-term-breakout-screener
npm test
```

Result:
- `tests 58 / suites 0 / pass 58 / fail 0 / cancelled 0 / skipped 0`

### 5.4 LTB app build (pass)

Command:
```powershell
cd apps/long-term-breakout-screener
npm run build
```

Result:
- `vite v7.3.8 building client environment for production...`
- `✓ 89 modules transformed.`
- `✓ built in 714ms`

### 5.5 Workflow / deployment contract inspection

Files inspected:
- `.github/workflows/long-term-breakout-screener-yfinance.yml`
- `.github/workflows/long-term-breakout-screener.yml`
- `.github/workflows/deploy.yml`

Observed current behavior (evidence for Phase 3/4/5 changes):
- YFinance workflow: schedule `45 15 * * 5`; manual inputs `publish`, `publish_site`, `retry_failed`, `test_mode`; push path filters include its own workflow, deploy workflow, common app, LTB app, yfinance src/tests/pyproject/corporate-action-overrides, shared. Runs fixture pytest, builds site, collects/validates yfinance prod data (or test-mode smoke), validates mapping diff/report, restores old Java prod from gh-pages for parity when available, uploads data/mapping/reports artifacts, commits mapping status updates, deploys via reusable deploy.
- YFinance workflow publishes/deploys to `data/long-term-breakout-screener/yfinance/prod` (artifact root `artifact/data/long-term-breakout-screener/yfinance`), uses `PAGES_DEPLOYMENT_ENABLED` + `github.ref == refs/heads/main` + explicit inputs for production.
- Java workflow: schedule `30 15 * * 5`; manual inputs `publish`, `publish_site`; push path filters include Java pipeline/components/pom plus app/shared. It verifies Java tests, builds site, collects Java prod data (`schemaVersion==3` checks), deploys `data/long-term-breakout-screener/prod`.
- Both workflows build the same app and pass both URLs/toggle: `VITE_LTB_DATA_BASE_URL=/data/long-term-breakout-screener/prod/`, `VITE_LTB_YFINANCE_DATA_BASE_URL=/data/long-term-breakout-screener/yfinance/prod/`, `VITE_LTB_SHOW_SOURCE_TOGGLE=${{ vars.LTB_YFINANCE_SOURCE_TOGGLE_ENABLED || 'true' }}`.
- Deploy workflow (`workflow_call`) supports scoped replacement only for selected inputs (`include-nhb-data`, `include-nhb-site`, `include-ltb-data`, `include-ltb-yfinance-data`, `include-ltb-site`), validates artifact shape before copy, deletes/replaces only selected target paths, preserves unrelated gh-pages paths, commits/pushes only when diff exists.
- Current gh-pages publish paths: NHB data/site, LTB site, Java LTB data at `data/long-term-breakout-screener/prod`, YFinance LTB data at `data/long-term-breakout-screener/yfinance/prod`.

### 5.6 Data artifact evidence (local)

- Java/Screener local test dataset: `data/long-term-breakout-screener/test/` contains `summary.json`, `breakouts.json`, `details/indices/*.json`, `details/stocks/*.json`. Observed `summary.schemaVersion=2` in this local fixture (see risk note).
- YFinance local test dataset: `data/long-term-breakout-screener/yfinance/test/` contains `summary.json`, `breakouts.json`, `details/indices/*.json`, `details/stocks/*.json`, `daily/stocks/*.json`. Observed `summary.schemaVersion=4`, includes `priceSource/indexPriceSource/adjustmentMode/generatedBy` and `dataQuality.mapping`.
- No production `data/long-term-breakout-screener/prod` or `data/long-term-breakout-screener/yfinance/prod` directories are checked into this worktree; production data currently lives on `gh-pages` and is restored by workflows when needed.

## 6. Python pipeline inventory (current)

Package: `pipelines/long-term-breakout-screener-yfinance/src/ltb_yfinance/` (CLI: `python -m ltb_yfinance`).

| Module | Primary responsibility | Classification | Notes |
|---|---|---|---|
| `config.py` | Paths/defaults, indices config loading, runtime config | Shared foundation / cross-cutting | Hard-codes repo layout (`REPO_ROOT`, Java indices file path, default yfinance output root `data/long-term-breakout-screener/yfinance`). |
| `models.py` | Domain models (entity refs, bars, quarterly/index models, data quality) | Shared foundation | Reusable across shared-data and strategy; currently also carries Screener link normalization used by collection. |
| `screener.py` | Screener transport/client/parsing (universe, company attributes, quarterly, index/stock weekly charts) | Shared ingestion (Screener) | Used by shared collection; index chart fetch also needed by current LTB output assembly. |
| `yfinance_client.py` | yfinance provider/client, normalization, retries/backoff, caching, weekly aggregation | Shared ingestion (YFinance) | Pure price-history source concern. |
| `mapping.py` | Symbol mapping store/validation/status transitions, retry target selection, unresolved reporting | Shared ingestion/support | Mapping is shared-data operational state; status update commit is workflow concern. |
| `overrides.py` | Corporate-action override loading/validation/apply to daily bars | Shared generic preparation | Generic price-adjustment provenance. |
| `split_adjustments.py` | Yahoo split adjustment detection/application and Screener weekly corroboration | Shared generic preparation | Generic price-history correction/provenance. |
| `validation.py` | Schema v4 dataset contract validation | Strategy-output validation today / split needed | Currently validates full LTB dataset (summary/breakouts/details/daily) including breakout-specific fields. |
| `analytics.py` | EMA/ATR/Supertrend, momentum/fundamentals scoring, durability, peak/breakout/trade analysis | Mixed (generic indicators + LTB-specific analysis) | Generic: EMA/ATR/Supertrend/momentum/durability/TTM. LTB-specific: peak detection, breakout confirmation, trade exit/status/returns, event IDs. |
| `dataset.py` | Assembles summary/breakouts/details/daily, JSON atomic write, retry merge, load | Mixed (generic IO + LTB-specific assembly) | Owns schema v4 LTB output shape, breakout rendering/sorting, stock/index/benchmark assembly. |
| `pipeline.py` | End-to-end orchestration for full run + retry-failed merge | Mixed/orchestration | Combines Screener universe/index collection, yfinance fetch, mapping updates, overrides/split adjustments, fundamentals, analytics, dataset write. |
| `cli.py` | CLI args/help and command dispatch | Cross-cutting | Tied to current one-pipeline behavior (`--retry-failed`, output defaults). |
| `ci.py` | Mapping diff/report/validation report helpers, test-mode smoke runner | Workflow/reporting | Used by GitHub Actions; path assumptions include fixture/prod mapping locations. |
| `parity.py` | Java-vs-yfinance parity report | Workflow/reporting/diagnostic | Comparison/reporting, not shared ingestion or strategy signal. |
| `timeutils.py` | IST market-week cutoff/formatting | Shared generic utility | Used by collection/assembly timestamps and weekly cutoff logic. |

### 6.1 Classification summary (REQ-02/03 boundary)

- **Shared ingestion:** Screener universe/company attributes/quarterlies/index charts (`screener.py`), yfinance daily history (`yfinance_client.py`), symbol mapping lifecycle (`mapping.py`), run/config wiring for those sources.
- **Generic preparation/scoring:** bar normalization/weekly aggregation (`yfinance_client.py`), split/corporate-action adjustments (`split_adjustments.py`, `overrides.py`), EMA/ATR/Supertrend, ROC/momentum scoring, TTM/durability/fundamentals scoring (`analytics.py`), market-week/time helpers (`timeutils.py`), data-quality/provenance structures.
- **LTB-specific analysis:** peak detection, breakout confirmation/threshold, long-term classification, trade exit/hold/return, breakout event identity and breakout lists (`analytics.py`, `dataset.py`).
- **Workflow/reporting/orchestration:** CLI, full/retry orchestration, dataset file layout/write/retry merge, CI helpers, parity report, GitHub workflows/deploy.

## 7. Existing modular boundaries, tests, and path assumptions

### 7.1 Current module boundary reality

- Modules are file-separated but not separated by lifecycle: `pipeline.py` is a god-orchestrator that imports almost every other module and mixes source collection, generic prep, strategy analytics, and output writing.
- `dataset.py` mixes reusable JSON/write/merge utilities with LTB-specific document schema and breakout/peak rendering.
- `analytics.py` mixes reusable indicator/scoring primitives with strategy-specific breakout/trade analysis in one module.
- `validation.py` validates only the current full LTB schema v4 output, not a future shared-data contract.
- `config.py` hard-codes existing repo paths: Java indices config (`pipelines/long-term-breakout-screener/config/indices.json`), default mapping/overrides under yfinance pipeline, fixture mapping under yfinance tests, default output root under `data/long-term-breakout-screener/yfinance`.

### 7.2 Tests / fixtures (baseline)

- Pytest suite: `91 passed` (fixture-only). Test files:
  - `tests/test_analytics_and_overrides.py`
  - `tests/test_ci_helpers.py`
  - `tests/test_mapping_status_and_reporting.py`
  - `tests/test_mapping_validation_and_selection.py`
  - `tests/test_parity.py`
  - `tests/test_pipeline_fixture_and_retry.py`
  - `tests/test_screener_and_yfinance.py`
- Fixtures:
  - `tests/fixtures/pipeline/yfinance-symbol-map.json`, `tests/fixtures/pipeline/yfinance/*.csv` (end-to-end pipeline fixtures)
  - `tests/fixtures/screener/*.json` (Screener chart payloads)
  - `tests/fixtures/yfinance/*.csv` (client normalization/adjustment cases)
  - `tests/conftest.py`
- External fixture dependency: pipeline tests also use Java Screener fixture dir (`pipelines/long-term-breakout-screener/src/test/resources/fixtures`) via config default for Screener fixtures.

### 7.3 Path/config/CI assumptions to update in later phases

- Python package/module name is `ltb_yfinance` and workflow commands use `python -m ltb_yfinance...`.
- YFinance workflow path filters and working dirs are pinned to `pipelines/long-term-breakout-screener-yfinance/**`.
- Mapping files live at `pipelines/long-term-breakout-screener-yfinance/config/yfinance-symbol-map.json` and fixture mapping at `.../tests/fixtures/pipeline/yfinance-symbol-map.json`.
- Output defaults to `data/long-term-breakout-screener/yfinance/{env}`.
- Java indices config is read from `pipelines/long-term-breakout-screener/config/indices.json` (path coupling across pipelines).
- Parity/reporting compares against Java prod dataset at `data/long-term-breakout-screener/prod` from gh-pages.
- App/build workflows assume both datasets coexist and are selectable by source toggle.

## 8. Consumer/deployer inventory (Java dataset + yfinance dataset)

| Consumer/deployer | Current reference | Impact |
|---|---|---|
| `.github/workflows/long-term-breakout-screener.yml` | Builds/tests Java pipeline, publishes `data/long-term-breakout-screener/prod` (schema 3), builds app with both URLs | Must be retired/replaced by promoted Python strategy workflow; must stop publishing Java dataset. |
| `.github/workflows/long-term-breakout-screener-yfinance.yml` | Publishes yfinance dataset to `.../yfinance/prod`, restores old Java prod for parity, builds app with toggle | Must split into shared-data + strategy workflows; parity reference must be updated/retired safely. |
| `.github/workflows/deploy.yml` | Scoped deploy supports `include-ltb-data` (Java prod path) and `include-ltb-yfinance-data` | Must add/rename scoped inputs for shared data + canonical strategy data; remove Java data path only after cutover. |
| `apps/long-term-breakout-screener/src/utils/dataSource.js` | Default source `yfinance`; alternate `screener` -> `/data/long-term-breakout-screener/prod/`; yfinance -> `/data/long-term-breakout-screener/yfinance/prod/`; toggle/help text mentions both | Must switch canonical strategy to `/data/long-term-breakout-screener/prod/` (new Python output) and retire Screener source option after rollout. |
| `apps/long-term-breakout-screener/src/config/data.js` | Exposes both source base URLs and toggle | Update env/defaults during migration. |
| `apps/long-term-breakout-screener/src/utils/detailClient.js` | Accepts schema 3/4; loads summary/breakouts/details/daily | Keep schema compatibility during rollout; final contract can tighten after old source removal (decision in Phase 5). |
| `apps/long-term-breakout-screener/src/utils/detailData.js` + chart/components/tests | Consume columnar detail/daily/quarterly/breakout shape | Strategy output contract must remain app-compatible. |
| `pipelines/long-term-breakout-screener/*` (Java source) | Canonical path currently occupied by Java implementation | Move to `pipelines/long-term-breakout-screener-archive/` in Phase 3. |
| `pipelines/long-term-breakout-screener-yfinance/src/ltb_yfinance/config.py` | Reads Java indices config from canonical Java pipeline path | Update when archiving/promoting paths. |
| `pipelines/long-term-breakout-screener-yfinance/src/ltb_yfinance/parity.py` + workflow parity step | Reads old Java prod dataset | Retire/update after Java cutover; keep as historical diagnostic only if explicitly needed. |
| Local test fixtures/data (`data/long-term-breakout-screener/test`, `data/long-term-breakout-screener/yfinance/test`) | Used by app/manual checks/tests | Preserve/adjust fixture paths to match new contracts without breaking compatibility tests. |

No other active app/workflow/code reference to `data/long-term-breakout-screener/prod` was found outside the LTB workflows/app and yfinance parity/config comments; recheck with grep at Phase 5 closeout.

## 9. Proposed contracts (Phase 0 decision record)

These contracts are the implementation target for Phases 1-5. They are specific enough to code/test against; any intentional deviation must be recorded in the relevant phase doc.

### 9.1 Shared data artifact contract (`pipelines/yfinance-screener-data` output)

**Published paths**
- Test: `data/yfinance-screener-data/test/`
- Prod: `data/yfinance-screener-data/prod/`

**Top-level files (versioned dataset)**
- `manifest.json` (required): dataset identity/provenance.
- `universe.json` (required): normalized entity list and mapping/selection status used for run.
- `stocks/<screenerCompanyId>.json` (required per included stock): normalized per-stock shared record.
- `indices/<indexId>.json` (required per configured index): normalized index series.
- `quality.json` (required): data-quality/mapping/coverage summary.
- Optional diagnostics (non-contract, may be emitted): unresolved mapping report, fetch warnings report.

**`manifest.json` (required fields)**
- `schemaVersion` (int, initial `1` for shared dataset).
- `dataset` = `"yfinance-screener-data"`.
- `generatedAt` (ISO timestamp), `asOfWeek` (ISO date, completed market week).
- `generatedBy` (string, e.g. `yfinance-screener-data`), `source` object: `prices="yfinance"`, `fundamentals="screener"`, `indices="screener"`.
- `adjustmentMode` (explicit string; carry forward current yfinance adjustment semantics).
- `indicatorMetadata` (EMA/Supertrend params + direction values).
- `counts` (entities scanned/included/skipped/indices).
- `files`/layout version hints as needed (non-breaking additions allowed).

**Entity identity (canonical)**
- Primary key: `screenerCompanyId` (string digits).
- Stable aliases: `companyCode`, `companyName`, `screenerCompanyLink`.
- YFinance selection: `selectedExchange` (`NSE`/`BSE`), `selectedSymbol` (e.g. `ABC.NS`), plus candidate status/errors in universe/quality records.
- Index identity: `indexId` (slug, e.g. `nifty-500`) and configured Screener index metadata.

**Per-stock shared record (minimum contract)**
- `schemaVersion`, `generatedAt`, `asOfWeek`.
- `entity`: identifiers + company metadata (`marketCap`, `peRatio`, `description` where available) + source selection fields.
- `daily`: columnar OHLCV adjusted bars (`date,open,high,low,close,volume`) with deterministic ascending dates.
- `weekly`: columnar weekly bars derived from daily (`date,open,high,low,close,volume` at minimum).
- `quarterly`: columnar fundamentals inputs/normalized values needed by strategies (raw quarter metrics + TTM/durability/fundamentals-score components currently computed in `analytics.compute_durability`).
- `indicators`: generic indicator values aligned to weekly/daily series as defined by metadata (EMA50 family, Supertrend, momentum score components/scores; no breakout/trade fields).
- `provenance`: `appliedSplitAdjustments`, `appliedOverrides`, symbol selection reason/quality flags.
- `dataQualityWarnings`: explicit warnings (stale/missing/partial/corroboration issues).

**Per-index record (minimum contract)**
- `schemaVersion`, `generatedAt`, `asOfWeek`, `entity` (`indexId`, name, screener ids/link).
- `weekly`: columnar index weekly series (`date,price` plus generic indicators such as EMA/momentum score if computed by shared pipeline).
- `provenance/dataQualityWarnings`.

**Quality/validation rules**
- No LTB-only fields: no peaks, breakouts, entry/exit, hold, return, long-term flags, event IDs.
- Deterministic ordering: entities by numeric `screenerCompanyId` then code; rows ascending by date; stable JSON formatting.
- Explicit nullability: missing optional numeric values are `null` (never NaN/Infinity); required identifiers/dates/prices must be present.
- Date/price validity: ISO dates, strictly/chronologically valid series per contract, positive OHLC where required, volume non-negative.
- Mapping/coverage status is explicit (`verified/candidate/unresolved/failed` style as carried forward) with failure/retryability counts.
- Validation fails the run when required files/fields/identity references are missing or malformed; partial source failures are recorded as quality outcomes only where allowed by contract.

**Versioning/compatibility policy**
- Additive, backward-compatible fields/columns may be added in same major schema only when optional and documented.
- Breaking shape/meaning changes require schemaVersion bump + consumer migration + fixture updates.
- Strategies must pin/validate supported shared schemaVersion(s) before processing.

### 9.2 LTB strategy input/output contract

**Input (from shared-data pipeline)**
- Strategy reads a validated shared-data artifact by path (local dir or downloaded artifact) containing manifest/universe/stock/index/quality records.
- Required input fields: canonical entity identity, selected symbol metadata, daily+weekly OHLCV series, quarterly fundamentals/TTM-durability inputs, generic indicators/scores needed by strategy, provenance/warnings, as-of week and benchmark/index series.
- Strategy must fail explicitly on missing files, unsupported schemaVersion, missing required entities/series, or incompatible column/field contract.

**Strategy responsibilities (LTB-only)**
- Peak detection, breakout confirmation/classification, trade simulation/exit/hold/return metrics, long-term/ATH flags, event IDs.
- LTB summary/breakout/detail document assembly and LTB-specific quality semantics.

**Output (canonical app-facing dataset)**
- Published paths: `data/long-term-breakout-screener/{test,prod}/`.
- Files/layout remain app-compatible:
  - `summary.json`
  - `breakouts.json`
  - `details/indices/<indexId>.json`
  - `details/stocks/<screenerCompanyId>.json`
  - `daily/stocks/<screenerCompanyId>.json` (required for schema 4 yfinance-style detail experience)
- Schema target: `schemaVersion: 4` (app already supports 3/4). Keep required fields currently validated by app and workflow:
  - summary: `asOfWeek`, `weeklyDates[]`, `stocks[]`, `indices[]`, `dataQuality`, source/provenance fields.
  - breakouts: `breakouts[]` plus metadata.
  - detail: `entity`, weekly columns/rows with date/price (+ OHLC/indicator columns as currently emitted), optional quarterly.
  - daily: date/open/high/low/close columns (+ indicators as currently emitted).
- `generatedBy` should identify the promoted Python LTB strategy (value finalized in implementation; avoid ambiguous "ltb-yfinance" once split). Workflow validation must be updated in lockstep.

**Consumer compatibility**
- During migration, app keeps support for schema 3/4 and existing yfinance dataset URL until cutover completes.
- Post-cutover canonical default source is the new Python LTB dataset at `/data/long-term-breakout-screener/prod/`.
- Retired Java source toggle removed only after canonical Python dataset is live and smoke-checked.

## 10. Cutover and rollback (Phase 0 decision record)

### 10.1 Cutover sequence

1. Phase 1-2: build shared-data and strategy pipelines with fixture tests; keep existing yfinance workflow/output and Java pipeline untouched.
2. Phase 3: archive Java source to `pipelines/long-term-breakout-screener-archive/`; promote Python strategy to canonical `pipelines/long-term-breakout-screener/`; update refs/builds.
3. Phase 4: add shared-data workflow; make strategy workflow consume shared artifact and publish canonical LTB output; keep production publish protected (`PAGES_DEPLOYMENT_ENABLED`, explicit dispatch) and no accidental prod deploy.
4. Phase 5: migrate app/workflows to canonical strategy dataset; retain existing yfinance dataset during transition; remove Java toggle only when new canonical dataset is verified.
5. Phase 6: manual approved shared-data prod run -> strategy prod run -> deploy app+data in safe order -> smoke check app/summary/breakouts/details -> only then remove superseded Java `data/long-term-breakout-screener/prod` from gh-pages via scoped deploy.

### 10.2 Rollback / backup

- Before any production publish/delete (Phase 6), capture a restorable backup of current gh-pages LTB paths (`data/long-term-breakout-screener/prod` and `data/long-term-breakout-screener/yfinance/prod`) by recording commit SHA and exporting artifacts (`git archive` or artifact download).
- Rollback data by redeploying previous known-good artifact set through scoped deploy workflow inputs (no broad gh-pages wipe).
- Rollback code/workflow by reverting the specific phase commit(s) on `main` (phase-per-commit discipline).
- Do not delete old Java published data until new canonical dataset and app smoke checks pass; keep yfinance dataset available as fallback through migration window.

## 11. Phase-end workflow checklist

- [x] Phase-end evidence captured (same as baseline for this no-code phase; no new tests/builds required beyond baseline).
- [x] Plan docs remain gitignored/untracked (confirmed via `git check-ignore`).
- [ ] No tracked code/config/doc changes in this phase; "no commit applicable".
- [x] Phase 0 checklist/status updated locally in plan document.
- [x] Worktree remains clean except intentional user-owned local changes (none observed at start; recheck before handoff).

## 12. Exit gate assessment

- [x] Baseline results and current data/workflow consumers are recorded.
- [x] Shared and strategy contracts/publication paths are specific enough to implement and test.
- [x] App compatibility, source-toggle, cutover, and rollback decisions are recorded.
- [x] No production path scheduled for deletion in this phase.

**Exit gate: PASS (Phase 0).**
