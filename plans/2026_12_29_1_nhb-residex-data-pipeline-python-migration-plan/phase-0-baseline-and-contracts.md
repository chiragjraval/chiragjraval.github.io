# Phase 0 - Baseline, inventory, and contract decisions

Status: Completed (local execution record; plan docs are gitignored)

## Scope

- Capture baseline evidence for NHB Java pipeline, shared YFinance pipeline, and NHB app.
- Inventory current NHB Java implementation, fixtures, workflow, data contract, and app consumer.
- Inspect shared YFinance dataset contract and available index IDs.
- Resolve the shared-index-to-NHB-benchmark mapping and record CLI/workflow/output contract decisions for the Python migration.

## Prerequisite / safety checks

- Prerequisite phases: none (Phase 0 is first).
- Git working tree at phase start: clean (`git status --short` produced no output).
- Plan docs are gitignored (`.gitignore` contains `/plans/`; `git check-ignore -v plans/.../phase-0-baseline-and-contracts.md` confirmed).
- No production collection/publication performed. No `gh-pages`/published data changes.

## Baseline evidence (start)

### NHB Java tests (existing pipeline)

Command:

```powershell
cd pipelines/nhb-residex
mvn -B -pl . test
```

Result: **PASS** (`BUILD SUCCESS`, 2026-12-29T19:58:41+05:30)

- `com.chirag.nhbresidex.client.NhbResidexClientTest`: 6 tests, 0 failures
- `com.chirag.nhbresidex.client.ScreenerIndexClientTest`: 5 tests, 0 failures
- `com.chirag.nhbresidex.FixturePipelineTest`: 1 test, 0 failures
- `com.chirag.nhbresidex.service.CitySeriesMergerTest`: 6 tests, 0 failures
- `com.chirag.nhbresidex.service.JsonOutputServiceTest`: 1 test, 0 failures
- `com.chirag.nhbresidex.util.OkHttpTransportTest`: 3 tests, 0 failures
- Total: **22 tests, 0 failures, 0 errors, 0 skipped**

Observed warnings (expected by tests): skipped NHB rows without carpet-area prices / ignored zero carpet-area values; OkHttp retry warnings for 429 test.

### Shared YFinance fixture tests

Environment note: `python`/`py` on PATH resolved to Windows Store stub; real Python available at `C:\Users\raval\AppData\Local\Programs\Python\Python313\python.exe` (Python 3.13.17). Existing `.venv` folders under pipelines were empty/broken. Used a temp venv for baseline evidence.

Commands:

```powershell
$py = "C:\Users\raval\AppData\Local\Programs\Python\Python313\python.exe"
$tmp = "C:\Users\raval\AppData\Local\Temp\opencode\nhb-phase0-yf-venv"
& $py -m venv $tmp
& "$tmp\Scripts\python.exe" -m pip install -q -e "pipelines/yfinance-screener-data[dev]"
& "$tmp\Scripts\python.exe" -m pytest -q pipelines/yfinance-screener-data/tests
```

Result: **PASS** (`6 passed in 0.49s`).

### NHB app tests/build

Commands:

```powershell
cd apps/nhb-residex-comparison
npm test
npm run build
```

Results:

- `npm test`: **PASS** (11 tests, 11 pass, 0 fail). Covers alignment, no-lookahead benchmark usage, invalid/zero-price rejection, partial series handling, point/range/full-period returns, rebased/raw return equivalence.
- `npm run build`: **PASS** (Vite production build succeeded; `build/index.html`, `build/assets/index-*.css`, `build/assets/index-*.js`).

## Inventory (current state)

### NHB Java pipeline (`pipelines/nhb-residex/`)

- Entry/config: `com.chirag.nhbresidex.NhbResidexApplication` (`-e/--environment TEST|DEV|PROD`, `--fixtures|--live`, `--max-cities N`, `--confirm-prod`, `-h/--help`).
  - Default mode is fixtures + TEST + maxCities=1.
  - PROD requires `--live` and `--confirm-prod`; fixture data cannot be written as PROD.
  - Output dir: `data/nhb-residex/<env-lower>/`.
- NHB source client: `client/NhbResidexClient.java`
  - Fetches states (`/ApplicationUtilities/GetState`) then cities per state (`/ApplicationUtilities/GetCity?State=...`), then trend rows for 3 base-year endpoints (`/DashboardBY2024/...`, `/DashboardBY2018/...`, `/DashboardBY2013/...`) with form params (`reporttype=CITY`, `lookup=HFC`, `pricemtdid=2`, `cityid`, etc.; includes `chkbefore1718=1` for old endpoints).
  - Parses quarter-end dates, validates quarter-end month/day, enforces numeric/positive rules, skips rows with no carpet-area prices, ignores zero area-price values with warning, rejects unexpected price method / invalid shapes.
  - Merges observations via `CitySeriesMerger.merge`; fails on empty city/overall results.
- Benchmark client: `client/ScreenerIndexClient.java`
  - Hardcoded 4 benchmarks: `nifty-50` (1272594), `nifty-500` (1272615), `nifty-midcap-150` (1275143), `nifty-smallcap-250` (1275142).
  - Fetches Screener chart (`q=Index Price-Index DMA50-Index DMA200`, `days=10000`), validates weekly cadence/shape/positive values, sorts/dedupes by date.
- Merge/output: `service/CitySeriesMerger.java`, `service/JsonOutputService.java`
  - Base-year precedence: `2012-13` < `2017-18` < `2024-25`; higher-priority row wins; coalesces missing values from fallback; rejects conflicting same-base-year duplicates.
  - Upsert merges existing file observations with incoming by quarter.
  - Writes schema v1 atomically; stable JSON (JavaTimeModule, no timestamps-as-arrays, indented). Computes SHA-256 per file. Manifest omits `generatedAt` for semantic comparison; preserves existing `generatedAt` when semantic content unchanged.
  - Benchmark files include `id,name,valueUnit="Index points",source="Screener.in",observations[{date,value}]`.
  - City files include `city{stateId,stateName,cityId,cityName},valueUnit="INR per sq. ft.",source="NHB Residex",observations[...]`.
  - Manifest includes `schemaVersion=1, cityPriceUnit, cities[], benchmarks[], sources=["NHB Residex","Screener.in"], generatedAt`.
  - Removes stale JSON files not in current output set.
- Fixtures/tests: `src/test/resources` (NHB states/cities/trends for 2013/2018/2024, Screener nifty-50); `sample-data/nhb` and `sample-data/screener` used by fixture transport/app-style fixture pipeline.
- Existing test/fixture evidence: `FixturePipelineTest` asserts 1 city, 4 benchmarks, specific Bengaluru 2025-06-30 composite `5477`, manifest counts 1/4, and `nifty-smallcap-250` has 4 observations.

### Current data contract (observed)

- Published/prod data exists in `data/nhb-residex/prod` (manifest + 4 benchmark files + many city files). This is existing production data and must remain untouched until approved cutover.
- Manifest shape (prod): schema v1, `cityPriceUnit="INR per sq. ft."`, city entries include `stateId/stateName/cityId/cityName/file/sha256`, benchmark entries include `id/name/valueUnit/firstDate/lastDate/observationCount/file/sha256`, `sources=["NHB Residex","Screener.in"]`, `generatedAt`.
- Benchmark file shape (prod): `id,name,valueUnit="Index points",source="Screener.in",observations[{date:"YYYY-MM-DD", value:number}]`.
- Current 4 benchmark IDs in prod + code + workflow: `nifty-50`, `nifty-500`, `nifty-midcap-150`, `nifty-smallcap-250`.

### NHB app consumer (`apps/nhb-residex-comparison/`)

- `src/utils/dataClient.js` loads `manifest.json` and validates only: `schemaVersion === 1`, `cities` array, `benchmarks` array. Loads city/benchmark by manifest `file` path.
- `src/App.jsx` is generic over manifest-provided cities/benchmarks (no hardcoded benchmark IDs). Picks default city (Bengaluru/Karnataka if present) and first benchmark; renders selected benchmark name and uses benchmark observations.
- `src/utils/alignSeries.js` / `returns.js` tests confirm no-lookahead benchmark alignment and return semantics; app build passes.

### Workflow / deployment

- `.github/workflows/nhb-residex.yml` (current): schedule/manual dispatch (`publish` boolean), production-only gate (`main` + `vars.PAGES_DEPLOYMENT_ENABLED == 'true'` + schedule or publish), JDK 25/Maven, runs `mvn ... exec:java --live -e PROD --confirm-prod`, asserts manifest schema/counts including **4 benchmarks**, uploads `nhb-residex-data-prod` artifact, then calls `deploy.yml` with `include-nhb-data: true`.
- `.github/workflows/yfinance-screener-data.yml`: Python 3.13 fixture tests + fixture smoke + live prod collection/validation; publishes shared data (prod) and deploys shared-data path.
- `.github/workflows/long-term-breakout-screener.yml`: uses `workflow_run` on `YFinance Shared Data` (completed, success, main) for production path; also has fixture/manual/schedule controls. This is the reference dependency pattern.
- `deploy.yml` supports selective data includes (`include-nhb-data` etc.); NHB app/site and NHB data path remain separate concerns.

### Shared YFinance data contract (inspected)

- Canonical indices config: `pipelines/long-term-breakout-screener/config/indices.json` (default for yfinance pipeline).
- Shared index record schema (`yfinance_screener_data.validation`): index record has `schemaVersion`, `entity.indexId`, `weekly` with columns `['date','price']`, strictly ascending dates, positive numeric prices.
- Shared dataset manifest requires `schemaVersion==1`, `dataset=='yfinance-screener-data'`, `asOfWeek`, `generatedAt`, `benchmark`, `weeklyDates` etc.; LTB shared loader validates manifest/universe/quality and record presence.
- Shared weekly index values are `[date, price]` (different field name than NHB `value`) — explicit adaptation required.

## Contract decisions (Phase 0 resolution)

1. **Shared index mapping (resolved): keep existing 4 NHB benchmarks, identity-mapped by index ID.**
   - Shared indices config contains all 4 current NHB IDs with matching names/company IDs/slugs: `nifty-50`/1272594, `nifty-500`/1272615, `nifty-midcap-150`/1275143, `nifty-smallcap-250`/1275142.
   - The requirements text mentions "3 indices" but current NHB contract/workflow/app/prod data use 4 and all 4 exist in shared data. Dropping one would break the existing contract/workflow assertion (`length == 4`) without evidence of consumer intent. No synthesis needed.
   - Decision: NHB Python pipeline reads exactly these 4 IDs from shared dataset and emits the same 4 NHB benchmark IDs/files/manifest entries. Any future benchmark-set change requires explicit contract update + app/workflow/test changes.

2. **Benchmark record adaptation (resolved):** shared index weekly row `[date, price]` -> NHB observation `{date, value}`; preserve date/value semantics, positive-value validation, ascending order, dedupe/conflict rules as appropriate.

3. **Benchmark source attribution (resolved, to implement in Phase 2):** benchmark source should reflect shared YFinance/Screener-derived dataset provenance (not a live Screener fetch by NHB). Keep value unit `Index points`. Exact source string will be made explicit in code/tests and documented; manifest `sources` must remain internally consistent.

4. **NHB city/schema contract:** preserve schema v1, city file shape, city price unit, merge/base-year precedence, quarter validation, manifest hashing/semantic-generatedAt behavior, atomic writes, stale-file cleanup.

5. **CLI contract (for Python migration, to implement):** mirror existing semantics where practical: `-e/--environment TEST|DEV|PROD`, `--fixtures/--live` (or equivalent explicit mode), `--max-cities`, `--confirm-prod`; add explicit `--shared-data-dir` (required for collection runs) and `--output-dir`/default env path consistent with repo conventions. PROD requires explicit confirmation and must not run from fixture/shared-test mismatched inputs. Fixture mode must not make network requests.

6. **Workflow dependency (for Phase 3):** use `workflow_run` on `YFinance Shared Data` completed+success+main for production path (LTB pattern), plus protected manual publish path that validates already-published shared prod dataset. Fixture/test mode builds/uses fixture shared data only; no deploy.

7. **Rollback:** keep existing prod data untouched; no Phase 0 code/data changes. Future cutover must record restorable checkpoint before publish.

## Risks / notes

- Requirements mention "3 indices" but code/data/workflow/app currently use 4; resolved by evidence in favor of existing 4-ID contract.
- Shared dataset in worktree is not present (only prod NHB data exists locally); live shared-data reads must target published/validated path in workflow/prod, and fixture tests must use generated fixture shared data.
- Python env on this machine has Windows Store stubs; use real Python 3.13 install / temp venv for local runs.
- Existing `pipelines/nhb-residex/target/` is present (build output) and currently unignored by git status only insofar as not tracked? (git status clean). Avoid committing build outputs.

## Exit-gate assessment

- Baseline tests/build recorded: PASS (NHB Maven 22 tests, shared YF 6 tests, NHB app 11 tests + build).
- Current output contract recorded (manifest/city/benchmark shapes, 4 benchmark IDs, schema v1).
- Shared index mapping resolved with evidence (all 4 present in shared config; identity mapping; no silent drop/synthesis).
- Python CLI/output/test/workflow contracts are specific enough for Phase 1 implementation.
- No production collection or publication occurred.

## Closeout

- End evidence: no code changes made in Phase 0; baseline evidence captured above. Working tree remained clean.
- Plan docs remain gitignored/untracked; not staged or committed.
- Tracked phase changes: none. **No commit applicable.**
- Execution plan updated locally (Phase 0 checklist/status).
- Confirmed no unintended staged/uncommitted changes (git status --short empty).

