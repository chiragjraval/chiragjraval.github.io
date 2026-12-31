# YFinance Parallel Pipeline — Execution Plan

Date: 2026-12-24

Status: Updated 2026-12-26. Phases 0–6 are complete: the YFinance dataset is published, the source toggle is deployed, and YFinance is now first/default in the UI (`2026bc948`, pushed). Phase 7 implementation is complete except for representative post-change production validation of collection timing and profile-page rate limiting; profile-only pacing and cooldown changes (`977feb932`) are pushed, but their production effect has not yet been verified. Phase 8 Screener/YFinance corroboration and scale correction is implemented (`ff56652b0`); production run `51936720634` and user spot checks confirmed the expected price adjustments, including ALGOQUANT. Phase 9 remains follow-up.

Related references:

- [Phase 0 spike report](phase-0-spike-report.md)
- [Phase 1 mapping foundation report](phase-1-mapping-foundation-report.md)
- [YFinance/other sources analysis](../breakout-trendlyne-screener-plan/other_ohlcv_sources_analysis.md)
- [Trendlyne viability analysis](../breakout-trendlyne-screener-plan/trendlyne_ohlcv_viability_analysis.md)
- [Long-Term Breakout architecture](../../docs/architecture.md)
- [Deployment workflow notes](../../docs/deployment.md)

## 1. Goal

Add a second, parallel data pipeline for the Long-Term Breakout Screener that:

1. Uses **yfinance** for daily OHLCV price/volume data.
2. Continues using **Screener.in** for the universe and fundamentals.
3. Produces the same output contract as the current Java pipeline:

   ```text
   summary.json
   breakouts.json
   details/stocks/<screenerCompanyId>.json
   details/indices/<indexId>.json
   ```

   plus additive weekly OHLC columns (`open`, `high`, `low`, `close`, `volume`).

4. Runs alongside the existing Java pipeline without modifying or replacing its output.
5. Lets the existing React frontend switch between the old and new datasets with a persisted UI toggle.
6. Maintains a static Screener ID → yfinance symbol mapping file, with failed/unresolved entries written back for offline correction.

## 2. Scope and initial constraints

- Do **not** remove or change the current Java pipeline as part of this rollout.
- The default frontend source remains the existing Screener dataset until the new pipeline is explicitly enabled and proven.
- Fundamentals remain Screener-only; yfinance supplies stock price/volume data only.
- Indices remain Screener-sourced in the initial pipeline (confirmed by Phase 0: 9/22 configured indices lack a correct usable yfinance daily history, and 20/22 are available from Screener).
- First release should preserve the **existing analytics logic** (EMA50, momentum, peaks, breakouts, exits, fundamentals durability) so the new pipeline is comparable to the old one. Additional indicators using OHLC (Supertrend, etc.) come after rollout.
- Target **exact contract/schema compatibility** first. Price-derived values will differ where yfinance and Screener use different adjustment conventions; differences are expected and should be documented, not treated as a release blocker.
- Add a **corporate-action/demerger override layer** so known Indian demergers and other events not handled by yfinance can be corrected explicitly.
- Mapping failures are non-fatal for the parallel pipeline: update mapping metadata, expose failure rate in the UI, and support targeted retry of only failed entries after offline correction.

## 3. Current baseline

- Java pipeline: `pipelines/long-term-breakout-screener/`
  - Entry point: `LongTermBreakoutApplication`
  - Uses Screener for universe, weekly price, attributes, quarterly fundamentals, and indices.
  - Writes under `data/long-term-breakout-screener/{test,prod}`.
  - Production schedule: Friday 21:00 IST (`30 15 * * 5` UTC).
- Existing detail weekly columns:
  - Stocks: `date`, `price`, `ema50`, `volume`, `volumeEma50`, `momentumScore`
  - Indices: `date`, `price`, `ema50`, `momentumScore`
- Frontend:
  - `apps/long-term-breakout-screener/src/config/data.js` currently exposes one base URL.
  - `App.jsx` creates one data client and loads `summary.json` + `breakouts.json`.
  - Detail charts consume `detailData.js`, which accepts arbitrary numeric columns from `weekly.columns`.
- Config pattern already exists in `pipelines/long-term-breakout-screener/config/indices.json`, which can be mirrored for the symbol mapping file.
- Deployment uses scoped overlays in `.github/workflows/deploy.yml`, currently for the old LTB data path only.

## 4. Target architecture

```text
Screener.in (universe + fundamentals + indices)
                  \
                   +--> Python yfinance pipeline --> data/long-term-breakout-screener/yfinance/prod/
                  /                                      \
yfinance (daily OHLCV)                                    +--> mapping status updates
                                                           config/yfinance-symbol-map.json

Existing Java pipeline --> data/long-term-breakout-screener/prod/   (unchanged)

React app
  Data source toggle:
    Screener (current) --> /data/long-term-breakout-screener/prod/
    YFinance (OHLC)    --> /data/long-term-breakout-screener/yfinance/prod/
```

Proposed new paths (names can be adjusted before implementation):

```text
pipelines/long-term-breakout-screener-yfinance/
  pyproject.toml
  config/yfinance-symbol-map.json
  config/corporate-action-overrides.json
  src/ltb_yfinance/
  tests/

data/long-term-breakout-screener/yfinance/test/
data/long-term-breakout-screener/yfinance/prod/
```

### 4.1 Output contract

Keep schema version 3 compatibility initially so the existing frontend validator continues to work. Add optional columns without breaking current consumers:

```json
{
  "weekly": {
    "columns": [
      "date", "price", "open", "high", "low", "close",
      "ema50", "volume", "volumeEma50", "momentumScore"
    ]
  }
}
```

- Keep `price` as the compatibility alias for `close` during rollout.
- Keep existing required fields and sorting/ordering behavior.
- Add optional source metadata in generated documents (for example `priceSource: "yfinance"`, `adjustmentMode`, `generatedBy`) so the frontend and diagnostics can distinguish datasets.
- Extend `summary.json.dataQuality` for the yfinance dataset with mapping statistics, for example:

  ```json
  {
    "mapping": {
      "total": 500,
      "verified": 485,
      "failed": 15,
      "failureRate": 0.03,
      "lastRetryableCount": 15
    }
  }
  ```

  This drives the UI failure-rate reminder and should not be present in or change the old Java output.
- Do not change `breakouts.json` event semantics in phase 1.

### 4.2 Daily-to-weekly aggregation

Define one tested weekly-normalization rule set:

- Weekly bar: first open, maximum high, minimum low, last close, summed volume.
- Week stamp: Friday date for ordinary weeks; for a completed holiday-shortened week, use the final actual trading date so the bar is not later than `asOfWeek`.
- Cutoff: latest completed market week as of run time, equivalent to `WeekDates.completedWeekCutoff` in Java. A week with no Friday session is complete after its final scheduled trading session.
- Sort ascending, deduplicate dates, reject invalid OHLC relationships.
- Apply adjustments at daily level before weekly aggregation so a split/bonus inside a week does not corrupt weekly high/low.
- Adjustment policy: fetch raw OHLC with `auto_adjust=False`, but do not assume its `Close` is split-adjusted throughout the full history. Request and retain Yahoo split-action metadata; apply split-only backward factors to pre-ex-date OHLCV only when the returned history has not already incorporated the event. `Adj Close` can help flag inconsistencies, but must not be used directly to adjust OHLC because it includes dividend adjustments. Keep explicit overrides for verified actions that Yahoo omits or does not handle correctly, and prevent double-adjustment.
- Phase 0 comparisons remain useful for their sampled periods but do not establish adjustment completeness for all symbols or all history. Re-audit mapped companies and known corporate actions. Filter/validate incomplete daily rows before weekly aggregation.

### 4.3 Corporate-action and demerger overrides

Add a second static config file, for example:

`pipelines/long-term-breakout-screener-yfinance/config/corporate-action-overrides.json`

Purpose: allow explicit manual/vendor-sourced adjustments for demergers and any other events that yfinance does not adjust correctly, while keeping the override history auditable.

Example shape:

```json
{
  "schemaVersion": 1,
  "overrides": [
    {
      "screenerCompanyId": "2726",
      "companyCode": "RELIANCE",
      "type": "DEMERGER",
      "exDate": "2023-07-20",
      "priceFactor": 0.91,
      "volumeFactor": 1.0,
      "source": "Screener price reconciliation / official event value",
      "confidence": "medium",
      "notes": "Pre-ex-date bars multiplied by factor; verify baseline against yfinance adjusted prices"
    }
  ]
}
```

Phase 0 state: `pipelines/long-term-breakout-screener-yfinance/config/corporate-action-overrides.json` has been created with `schemaVersion: 1` and `overrides: []`. No active overrides are seeded: yfinance already adjusts the tested Reliance July 2023 demerger, and seeding the draft 0.91 factor would double-adjust and create roughly a 9% error.

Rules:

- Apply override factors to daily bars with date strictly before `exDate`, compounding if multiple events apply.
- Apply overrides to Open/High/Low/Close consistently; volume only when explicitly specified.
- Record applied override IDs and final factors in the detail file metadata or a sidecar report for auditability.
- Prefer official exchange/company/vendor factors; store source and confidence on each override.
- Keep override events keyed by Screener company ID and event ex-date so reruns are idempotent.
- Validate overrides against known price discontinuity expectations and ensure no double adjustment when yfinance has already applied part of an event.

### 4.4 Python pipeline responsibilities

Suggested modules:

- Config/CLI parsing matching existing safety flags (`--live`, `-e TEST|PROD`, `--confirm-prod`, `--query-link`, `--indices-file`, `--mapping-file`, `--overrides-file`, `--output-dir`, `--max-pages`, `--max-entities`, `--request-delay-ms`).
- `--retry-failed` / `--only-failed` mode: process only mapping entries whose last run failed (or whose mapping is unresolved/corrected), update their mapping status, and merge successfully resolved entries into the existing dataset without re-fetching already-successful stocks. Include a check-only variant if merge validation is still in progress.
- Screener universe, fundamentals, and index chart client/parsers (same endpoints/contracts as Java; indices stay on Screener for initial rollout).
- yfinance stock daily OHLCV client with retry/backoff, pacing, per-symbol failure isolation, optional cache, and NSE+BSE dual-fetch/selection logic (choose the candidate with longer valid history).
- Symbol mapping loader, validator, status updater, failure-rate summary, and unresolved-report writer.
- Corporate-action override loader/applier and audit metadata.
- Daily normalization, adjustment baseline verification, and weekly aggregation.
- Indicator and breakout/durability/analysis calculations ported to Python with fixture tests against the Java fixtures.
- Dataset assembler, atomic writer, stale-detail cleanup, and schema/data validator.

#### Retry-failed behavior

- Mapping entries track `lastRunStatus` (`ok`, `failed`, `not_run`), `lastError`, `lastCheckedAt`, and `lastSuccessAt`.
- Normal mode processes all currently verified/candidate entries and records failures without aborting the full run.
- After offline correction, `--retry-failed` selects entries whose `lastRunStatus` is `failed` or whose mapping status is unresolved. It fetches only those entries, validates them, and:
  - updates mapping file statuses (`verified`/`failed`),
  - recomputes those entities' fundamentals/price/detail/breakouts,
  - merges updated stock entries/details/breakout events into the existing output dataset,
  - recomputes summary counts and `dataQuality.mapping` failure rate,
  - leaves all untouched entries and the old Java pipeline output intact.
- If a failed index/benchmark is the target, retry can refresh that index and the dependent benchmark references; otherwise full-index recomputation is deferred to the next scheduled run. This edge case should be explicit in implementation/tests.

Recommended tools: Python 3.13, `yfinance`, `pandas`, `numpy`, `pytest`, and a pinned dependency file. Keep the Python environment isolated and reproducible in CI.

## 5. Screener ID → yfinance mapping

Create a versioned static mapping file, for example:

`pipelines/long-term-breakout-screener-yfinance/config/yfinance-symbol-map.json`

Example shape:

```json
{
  "schemaVersion": 1,
  "stocks": {
    "500068": {
      "companyCode": "500068",
      "companyName": "Disa India Ltd",
      "yfinanceSymbols": {
        "NSE": "DISAQ.NS",
        "BSE": "DISAQ.BO"
      },
      "selectedSymbol": "DISAQ.BO",
      "selectedExchange": "BSE",
      "candidateHistory": {
        "NSE": { "start": "2026-04-21", "bars": 120 },
        "BSE": { "start": "2000-11-03", "bars": 6200 }
      },
      "status": "verified",
      "lastRunStatus": "ok",
      "lastCheckedAt": "2026-12-24T00:00:00+05:30",
      "lastSuccessAt": "2026-12-24T00:00:00+05:30",
      "lastError": null,
      "notes": "Fetch both; BSE history is longer"
    },
    "360ONE": {
      "companyCode": "360ONE",
      "companyName": "360 ONE WAM Ltd",
      "yfinanceSymbols": {
        "NSE": "360ONE.NS",
        "BSE": "360ONE.BO"
      },
      "selectedSymbol": null,
      "selectedExchange": null,
      "status": "candidate",
      "lastRunStatus": "not_run",
      "lastCheckedAt": null,
      "lastSuccessAt": null,
      "lastError": null,
      "notes": "Fetch both NSE/BSE and choose longer history"
    }
  },
  "indices": {
    "nifty-50": {
      "yfinanceSymbol": "^NSEI",
      "status": "candidate"
    }
  }
}
```

Rules:

- Key stock entries by the **Screener company ID** used throughout the dataset, while storing company code/name for auditability.
- Stock mapping entries store **both NSE and BSE candidate symbols** under `yfinanceSymbols`; indices use a single `yfinanceSymbol` (or equivalent index symbol field).
- The pipeline fetches/validates **both exchange histories** when both symbols are configured, then selects and uses the one with the **longer usable history** (earliest valid bar / more valid daily bars). If one exchange fails, is empty, or has too-short history, use the other; only mark the mapping failed when no candidate yields usable history.
- Tie-break when both histories are equal/nearly equal: use more valid bars, then recent coverage, then prefer NSE, then deterministic lexicographic symbol order. Record the selected symbol and exchange plus candidate history summaries in the mapping metadata.
- Initial bootstrap can generate candidate symbols (for example `companyCode.NS` and `companyCode.BO`) and run them in test mode.
- Only `verified` entries are treated as production-ready. `candidate` may be used in controlled test runs.
- Track per-entry run state: `lastRunStatus` (`ok`, `failed`, `not_run`), `lastCheckedAt`, `lastSuccessAt`, `lastError`, and optional failure count.
- On deterministic fetch/validation failure for **all candidates** (symbols not found, empty/too-short history, stale data), update the same mapping file with:
  - `status: "unresolved"` or `"data_issue"`
  - `lastRunStatus: "failed"`
  - `lastCheckedAt`
  - `lastError`
- Do **not** auto-guess or overwrite a confirmed symbol list on transient network/rate-limit errors; retry first.
- **Silent commits:** the scheduled/manual workflow auto-commits mapping failure/status updates to the repository without opening a PR. Commit only allowed mapping metadata fields (statuses, timestamps, error text, failure counts, selected symbol/exchange, candidate history summaries), never candidate symbol guesses. Use bot identity, `contents: write` only in the mapping-commit job, and avoid workflow trigger loops (do not include the mapping file in the workflow's own `push` path filters, or use commit-message skip guards).
- Mapping failures are non-fatal for the workflow: the pipeline still publishes the valid subset dataset and reports `dataQuality.mapping.failureRate` in `summary.json`.
- The offline resolution flow: user edits `yfinanceSymbols` (and `status`/notes if needed); because `lastRunStatus` remains `failed`, the next `--retry-failed` run picks it up automatically and fetches both candidates again. Normal scheduled runs also retry failed entries unless configured otherwise.
- UI displays the latest failure rate from the new dataset's `summary.json.dataQuality.mapping` as a reminder banner/badge; clicking/tooltip can show failed count and last update, with a note to fix mapping entries offline.

### 5.1 Symbol-mapping bootstrap notes

Initial known samples from prior investigation:

- `500068` → fetch `DISAQ.NS` and `DISAQ.BO`; `DISAQ.BO` has much longer history and should be selected
- `360ONE` → fetch `360ONE.NS` and `360ONE.BO`, compare history lengths
- `RELIANCE` → fetch `RELIANCE.NS` and `RELIANCE.BO`, compare history lengths

Indices need their own mapping entries and must be checked for history depth and adjustment behavior across all configured `indices.json` entries.

Phase 0 index verification result: 13/22 configured indices have a matching Yahoo daily symbol (`^NSEI`, `^CRSLDX`, `NIFTYMIDCAP150.NS`, `NIFTYSMLCAP250.NS`, `^NSEBANK`, `^CNXPSUBANK`, `NIFTY_FIN_SERVICE.NS`, `^CNXPHARMA`, `^CNXFMCG`, `^CNXAUTO`, `^CNXMETAL`, `^CNXIT`, `^CNXREALTY`). Nine lack usable/accurate history (private bank, financial services 25/50, healthcare, consumer durables, chemicals, cement, oil & gas, media, REITs & Realty). `^CNXCONSUM` is NIFTY CONSUMPTION, not Consumer Durables; `^CNXENERGY` is NIFTY ENERGY, not Oil & Gas. Screener index charts cover 20/22 (cement and REITs & Realty currently return empty and are non-fatal/skipped as in Java). Therefore initial pipeline indices are sourced from Screener rather than yfinance; verified yfinance index symbols remain audit/future-use metadata.

## 6. Frontend dual-source toggle

### 6.1 Config and data client

- Replace the single base URL in `src/config/data.js` with a source registry:

  ```js
  export const ltbDataSources = {
    screener: { id: 'screener', label: 'Screener', baseUrl: ... },
    yfinance: { id: 'yfinance', label: 'YFinance (OHLC)', baseUrl: ... },
  };
  ```

- Support environment overrides for local/CI builds:
  - existing old base URL override
  - new `VITE_LTB_YFINANCE_DATA_BASE_URL`
- Default source: `screener`.
- Persist selection under a new localStorage key, for example `fdl.ltb.dataSource`.

### 6.2 UI behavior

- Add a compact segmented control / pill near the existing price-scale control:
  - `Screener (current)`
  - `YFinance (OHLC)`
- Show the active source in dataset metadata or as a badge so screenshots/diagnostics are unambiguous.
- Show a **mapping failure-rate reminder** (banner, warning badge, or compact notice in the header/results summary) when `summary.dataQuality.mapping.failureRate > 0` for the yfinance source, for example: `YFinance mapping failures: 15 / 500 (3.0%) — offline fix needed`. Tooltip/expanded text can show failed count and last updated timestamp.
- On source change:
  1. abort in-flight summary/breakout requests;
  2. create/replace the data client for the new base URL;
  3. clear detail cache;
  4. reload summary and breakouts;
  5. remount detail containers (key by source) so no old detail panel keeps stale data.
- Preserve tabs, shared filters, and price scale mode across source switches.
- Keep existing charts working with `price` and `volume`; OHLC columns are additive initially.
- Add a feature flag (for example `VITE_LTB_SHOW_SOURCE_TOGGLE`) so the toggle can stay hidden until both datasets exist in the deployed environment.

### 6.3 Tests

- Unit tests for source config and URL resolution.
- Data-client tests verifying source-specific base URLs, cache clearing, and abort behavior.
- Frontend tests for persisted source selection and default fallback to `screener`.
- Frontend tests for mapping failure-rate notice rendering/visibility and zero/absent state.
- Build test with both data base URLs configured.

## 7. Workflow and deployment

### 7.1 New workflow

Add `.github/workflows/long-term-breakout-screener-yfinance.yml`:

- Schedule: start around Friday 21:15 IST (`45 15 * * 5` UTC) so it runs in the same maintenance window without touching the old pipeline. Adjust after observing runtime.
- `workflow_dispatch` inputs: publish, publish_site, `retry_failed` (run `--retry-failed` only), and optionally test-only mode.
- Jobs:
  1. **verify_pipeline**: install Python deps, run fixture-only `pytest`; keep existing Java/frontend checks unaffected.
  2. **build_site**: only needed when the frontend toggle changes; configure both data source URLs and run `npm ci`, `npm test`, `npm run build`.
  3. **build_yfinance_data**: run Python pipeline with `--live -e PROD --confirm-prod` (or `--live -e PROD --confirm-prod --retry-failed` when requested); validate `summary.json`, `breakouts.json`, detail files, schema columns, overrides report, and mapping statistics.
  4. **commit_mapping_updates**: auto-commit allowed mapping status/failure metadata changes directly to the working branch/main (silent commit), including even when some mappings failed; do not commit symbol guesses or pipeline artifacts. This job needs `contents: write`; ensure workflow triggers do not loop on the mapping file path.
  5. **deploy**: call `deploy.yml` with a new scoped input `include-ltb-yfinance-data: true`.
- Do not overwrite `data/long-term-breakout-screener/prod` or any existing old artifact.

### 7.2 Deployment changes

Extend `.github/workflows/deploy.yml` with a new input and validated path:

- Input: `include-ltb-yfinance-data`
- Artifact: `ltb-yfinance-data-prod`
- Published path: `/data/long-term-breakout-screener/yfinance/prod/`
- Validation: schema version, `asOfWeek`, stock/breakouts structure, detail directory non-empty, and OHLC column presence.
- Replacement is scoped only to the new path; existing old data path and NHB paths remain untouched.

### 7.3 Mapping update in CI

Confirmed approach: **silent commits** from the workflow.

1. Pipeline updates mapping statuses/failure metadata in `config/yfinance-symbol-map.json` and may write a failure report artifact.
2. Workflow verifies that only allowed mapping-status fields changed (never symbol guesses or unrelated files).
3. A dedicated mapping-commit job commits the status updates directly (for example with `[skip ci]`/bot message) using `contents: write`.
4. Mapping failures do not fail the data workflow; the valid subset dataset still deploys and UI displays the failure rate.
5. Offline user corrects `yfinanceSymbol` entries and runs `--retry-failed` (locally or via workflow_dispatch `retry_failed=true`); the mapping update commit records success/failure.

Guardrails:

- Ensure the yfinance workflow does not trigger itself on pushes to the mapping file.
- Handle non-fast-forward push by pulling/rebase-retrying once before failing.
- Keep a failure report/artifact for diagnostics even after statuses are committed.
- Never auto-commit a guessed replacement symbol; only pipeline-observed status/error metadata.

## 8. Validation and parity strategy

Separate two kinds of validation:

1. **Contract parity**
   - Same file names and structure.
   - Same schema version and required fields.
   - Same detail file naming and entity metadata.
   - Stable sorting and stale-file cleanup.
   - All OHLC values valid and weekly rows ascending.

2. **Value parity**
   - Compare new vs old datasets for the same run date and universe:
     - universe stock count and IDs,
     - quarterly fundamentals values,
     - close price/EMA/momentum differences,
     - breakout event counts and event IDs,
     - skipped stocks and missing mappings.
   - Publish a machine-readable parity report artifact.
   - Categorize differences as expected (source/adjustment differences, missing yfinance coverage) vs unexpected (parser/porting bugs).

Confirmed: the requirement is **schema/contract parity**, not bit-identical values. yfinance is a different price source from Screener, so price-derived values and breakout events will differ. The target is exact contract parity plus a documented parity/diagnostics report; value differences are expected and are not a blocker. Corporate-action/demerger overrides exist to improve price analysis quality where known events cause avoidable drift, not to force exact parity with Screener.

## 9. Phased checklist

### Phase 0 — Decisions and spike

- [x] Confirm Python pipeline independently fetches Screener universe/fundamentals (confirmed).
- [x] Confirm output path and frontend toggle labels (confirmed data path; labels can be finalized in UI).
- [x] Confirm CI mapping-update mechanism: silent commits with failure metadata (confirmed).
- [x] Spike yfinance for `RELIANCE`, `360ONE`, and `500068`/DISA using both NSE and BSE symbols; compare history length/selection and adjusted daily data against Screener.
- [x] Verify yfinance symbols and history depth for all configured indices.
- [x] Design corporate-action/demerger override file format and seed known verified overrides (for example Reliance July 2023). Result: zero active overrides; Reliance already adjusted by yfinance, so 0.91 is intentionally not seeded.
- [x] Capture sample fixtures for Python tests.

**Exit gate:** decisions recorded; sample data proves yfinance can supply usable history and weekly bars; override format and initial sample overrides are ready. Phase 0 complete on 2026-12-25 — see [Phase 0 spike report](phase-0-spike-report.md).

### Phase 1 — Mapping foundation

- [x] Add `config/yfinance-symbol-map.json` schema and validator (`yfinanceSymbols` for NSE/BSE, selection/history metadata, `status`, `lastRunStatus`, failure metadata).
- [x] Seed verified/candidate stock and index mappings for known samples.
- [x] Add mapping status updater, failure-rate summary output, and unresolved report.
- [x] Add `--retry-failed` selection logic over failed/unresolved entries.
- [x] Add unit tests for invalid/duplicate entries, status transitions, offline resolution, retry selection, and NSE/BSE longer-history selection/tie-break rules.

**Exit gate:** sample universe maps deterministically; failures and transient errors are distinguishable; retry selection works on fixtures. Phase 1 complete on 2026-12-25 — 19 tests passing; see [Phase 1 mapping foundation report](phase-1-mapping-foundation-report.md).

### Phase 2 — Python pipeline core

- [x] Scaffold `pipelines/long-term-breakout-screener-yfinance/`.
- [x] Add `config/corporate-action-overrides.json` loader/applier and audit metadata.
- [x] Implement Screener universe, fundamentals, and index chart clients/parsers.
- [x] Implement yfinance stock client with retry, pacing, per-symbol isolation, caching, and NSE+BSE dual-fetch + longer-history selection.
- [x] Implement daily normalization, adjustment baseline verification, override application, and weekly aggregation (use one selected exchange series per company; never mix NSE/BSE bars).
- [x] Port indicators, peaks, breakout, exit, momentum, and durability logic from Java.
- [x] Implement dataset assembly, atomic writer, stale cleanup, validators, and `dataQuality.mapping` stats.
- [x] Implement `--retry-failed` merge behavior for resolved entries (including tests for unchanged entries/details/breakouts).
- [x] Add fixture tests comparing Python calculations against Java fixtures and override math.
- [x] Generate output with existing columns plus OHLC columns and source metadata; persist adjusted daily OHLCV separately with override audit and validation.

**Exit gate:** fixture-only run produces schema-valid output; local sample run works end-to-end; retry-failed mode updates only targeted entries. Phase 2 complete on 2026-12-25 — committed as `f5d9bae3b` with daily persistence in `532bcb9be`; 44 Python tests passing.

### Phase 3 — Frontend toggle

- [x] Add source registry and environment variables in `src/config/data.js`.
- [x] Update `App.jsx` for source state, persisted selection, dynamic data client, and cache reset.
- [x] Add source UI control and active-source metadata/badge.
- [x] Add mapping failure-rate reminder banner/badge when yfinance `dataQuality.mapping.failureRate > 0`.
- [x] Ensure detail panels reload correctly on source change.
- [x] Keep existing chart behavior unchanged using `price` and `volume`.
- [x] Add/update frontend tests (including failure-rate display) and build with both source URLs.

**Exit gate:** app loads either dataset from local static paths without stale detail data, default remains old source, and mapping failure rate is visible when present. Phase 3 complete — committed as `7a7a57390`; 33 frontend tests passing and production build passed with both source URLs.

### Phase 4 — Workflow and deployment

- [x] Add new yfinance workflow with fixture tests, production validation, silent mapping update commit, `retry_failed` dispatch option, and scoped deploy.
- [x] Extend `deploy.yml` for new data path and validation.
- [x] Verify old workflow/deployment paths are untouched and mapping commits do not create workflow loops.
- [x] Run a manual test-mode workflow and confirm artifacts, mapping commit, and retry-failed flow. Phase 4 complete — committed as `6d0960a47`; Python fixture suite 47 passed, workflow YAML/actionlint and shell/jq checks passed, and local test-mode smoke (fixture full -> retry-failed) produced test data artifacts, validation/mapping reports, dry-run mapping diff validation, initial failure rate 0.5 -> final 0.0. Remote GitHub Actions manual test-mode dispatch remains to be confirmed after push.

**Exit gate:** new data can publish to its own path; mapping failures are auto-committed and visible in UI; old data deployment remains unchanged.

### Phase 5 — Shadow/parity run

- [x] Run both pipelines on the same weekly cycle. Local fixture cycle `asOfWeek=2026-12-11`: Java Maven fixture output and Python yfinance fixture output both generated.
- [x] Produce parity/diagnostics report comparing contract and key values. Added `ltb_yfinance.parity` CLI/report and live workflow parity artifact step; local report saved at `plans/breakout-yfinance-screener-plan/phase-5-parity-report.json`.
- [x] Review unresolved mapping failures and offline-resolve a sample set via `--retry-failed`. Local test-mode smoke initial failure rate `0.5` (stock `100` retryable) resolved stock `100` to final failure rate `0.0`; daily untouched-file behavior covered by fixture tests.
- [x] Review price/adjustment differences and validate seeded demerger overrides. Fixture contract report passed with zero price difference, quarterly max abs difference `0.005` within `0.01` rounding tolerance, active overrides `0`, applied overrides `0`, valid `true`; no Reliance draft override seeded.
- [x] Confirm no structural (schema/contract) differences remain. Contract parity passed with only documented schema-v3 additives observed; 51 Python tests passed, workflow actionlint passed. Phase 5 complete — committed as `3055b5d6e`; remote live shadow run will emit/upload `parity-report.json` or `parity-report-unavailable.json`.

**Exit gate:** contract parity confirmed; mapping failure rate and value differences documented; retry-failed flow demonstrated. No minimum failure-rate threshold is required.

### Phase 6 — Controlled rollout

- [x] Publish the new dataset path and deploy the frontend with the source toggle enabled. The toggle was deployed via push workflow run `51726066958`; YFinance data was published in production run `51936720634`.
- [x] Keep the old source as the initial default and verify toggle opt-in works. This was confirmed during controlled rollout; YFinance is now first/default following the later user-approved transition (`2026bc948`, pushed).
- [x] Show mapping failure-rate reminder in UI and monitor workflow/mapping commits. Mapping warning is rendered for positive failure rate; workflow updates and mapping-status commits are documented and audited.
- [x] Document data source, adjustment, demerger override, and failure-retry behavior in app/UI help text. Added expandable help panel and tests; deployment runbook updated.
- [x] Consider making the new source default after stability checks. Decision implemented: YFinance is now first/default in the UI (`2026bc948`, pushed).

**Exit gate:** the new source is published, the source toggle and failure warning are available, and the initial controlled rollout completed. The later YFinance-default transition is recorded above.

### Phase 7 — Production data correctness and collection throughput

- [x] Correct weekly bucketing for completed holiday-shortened weeks: align Friday-stamped bars with the final benchmark trading date and retain the week when Friday is a market holiday.
- [x] Fetch and cache Yahoo split-action metadata for the selected exchange symbol; retain `Adj Close` as diagnostic metadata, not as the published price series.
- [x] Implement conservative per-symbol split-event auditing and cumulative split/bonus corrections only where Yahoo reports an action and a matching price-scale boundary indicates the history is mixed; adjust OHLC and volume and persist event, factor, symbol, observed ratios, and affected date range.
- [x] Keep explicit corporate-action overrides authoritative for verified Yahoo omissions/mishandling and prevent automatic double-adjustment for matching override dates; report unavailable or ambiguous action evidence.
- [x] Add regression coverage using the MOTILALOFS 4:1 pattern without ticker-specific logic; cover pre-/on-/post-event bars, multiple splits, override-based no-double-adjustment, and dividend-only actions.
- [x] Add a holiday-week regression using daily observations through Thursday; verify the weekly row and analysis include Thursday while ordinary Friday weeks remain unchanged.
- [x] Parallelize post-fetch company collection with a bounded worker pool so Screener fundamentals requests are concurrent.
- [x] Make shared Screener request-start pacing thread-safe, retain bounded retries/backoff, and isolate per-company mapping updates, warnings, and progress results.
- [ ] Run a representative workflow after profile-only throttling and compare collection timings and rate-limit outcomes; confirm output ordering/contracts and per-company statuses. The prior production run `51936720634` logged 543 profile-attribute 429s and no quarterly/API 429s. Profile-page requests were subsequently given separate 2-second pacing and cooldown (`977feb932`); post-change production validation remains pending.
- [x] Prefix pipeline progress/checkpoint logs with timezone-aware timestamps and report elapsed time at major stage start/completion.

**Exit gate:** holiday-shortened weekly data is retained; split adjustments are audited and applied once with traceable evidence; unresolved corporate-action anomalies are surfaced; bounded collection concurrency improves runtime without worsening request failures; focused tests and a shadow production run pass.

### Phase 8 — Screener corroboration for missing corporate-action adjustments

- [x] Reuse the existing Screener weekly stock-price endpoint/parser for YFinance histories flagged by unexplained price-scale discontinuities or mismatches with Yahoo action metadata; avoid extra calls for clean histories.
- [x] Align common completed weeks and compare relative YFinance/Screener close levels across multiple consecutive weeks, preventing ordinary provider differences or a single volatile week from triggering a correction.
- [x] Use conservative acceptance and rejection criteria: infer a historical scale factor only for a persistent, clear level change supported by overlapping weekly data; otherwise retain prices and emit an actionable data-quality warning.
- [x] Implement cross-source detection, correction/audit metadata, and focused regressions together. Apply confirmed factors only to YFinance OHLCV bars before the boundary, preserve override precedence, and prevent double-adjustment.
- [x] Add fixture coverage for Yahoo-missing/incorrect actions with corroborating Screener steps (including a combined split/bonus factor), ordinary cross-source differences, insufficient or misaligned overlap, ambiguous/non-persistent changes, and override no-double-adjustment behavior.
- [x] Run focused tests and pipeline validation, then compare ALGOQUANT and non-anomalous histories. The production run and user spot checks confirmed the expected price adjustment; the YFinance suite passed (71 tests). Profile-page 429 validation remains tracked separately in Phase 7.

**Exit gate:** Screener corroboration resolves only clear persistent scale mismatches, leaves ambiguous histories unchanged with warnings, preserves override behavior and output contracts, and passes focused regressions plus shadow review. Complete; post-throttle profile-page rate-limit validation remains tracked in Phase 7.

### Phase 9 — Follow-up (after initial rollout)

- [ ] Add OHLC-based indicators (Supertrend, ATR, high/low breakout filters) in Python and frontend.
- [ ] Expand detail charts to show OHLC/volume behaviors where useful.
- [ ] Evaluate whether any Java-side analytics remain the source of truth or are fully superseded.

## 10. Rollout and rollback strategy

| Stage | Old pipeline | New pipeline | Frontend toggle | Exit criteria |
|---|---|---|---|---|
| 0 — Local/fixtures | Unchanged | Fixture/test only | Hidden/old only | Python, override, retry, and frontend tests pass |
| 1 — Shadow run | Scheduled production | Scheduled to test/private path | Hidden/old only | Schema valid; mapping report and parity report reviewed |
| 2 — Staged data | Default | Production path published | Hidden or feature-flagged | New data deployed without touching old path; silent mapping commit works |
| 3 — Opt-in toggle | Default | Production path live | Visible, default `Screener` | Toggle works; old analysis unaffected; failure-rate reminder visible |
| 4 — Stabilized | Default | Production path live | Visible | Workflow steady; failure rate shown; retry-failed flow usable; optional future default switch |

Rollback actions:

- New pipeline failure: old pipeline and old dataset remain unaffected; workflow fails without deploying new artifact.
- Bad new dataset/schema: revert/hide new path deploy; old path stays live.
- Frontend toggle issue: disable feature flag or revert frontend; default remains old source.
- Bad mapping status update: revert mapping commit; offline corrections remain versioned.
- Bad override causing distorted prices: remove/disable that override entry and rerun; old source remains available.
- If yfinance reliability degrades: keep new source opt-in only or defer rollout; no migration deadline exists.

Rollback triggers:

- New pipeline run fails or times out on schedule.
- Schema validation fails or detail files are missing.
- Structural parity failures (missing/extra entities, malformed columns).
- User-visible frontend regression in the default old source.
- Mapping failure rate is **not** a rollback trigger; it is surfaced in UI and handled via offline correction plus `--retry-failed`.

## 11. Risks and mitigations

- **yfinance is unofficial and rate-limited:** add pacing, retry/backoff, caching, per-symbol isolation, and keep old pipeline untouched.
- **Adjustment conventions differ from Screener:** store adjustment mode in metadata; reconcile sample stocks; maintain explicit demerger/corporate-action override file and audit applied factors.
- **Mapping coverage / failures:** static verified mapping file plus automatic silent failure-status commits; no auto-guess symbols; UI failure-rate reminder; `--retry-failed` for offline-corrected entries.
- **Python/Java analytics drift:** port from Java with shared fixture expectations and contract/parity checks on every shadow run.
- **Index coverage (mitigated in Phase 0):** yfinance lacks usable daily history for 9/22 configured indices and has two wrong-name temptations (`^CNXCONSUM`, `^CNXENERGY`). Initial pipeline keeps indices on Screener (20/22 available; cement and REITs & Realty currently empty and non-fatal/skipped as in Java), preserving benchmark parity and avoiding mixed index sources.
- **Frontend stale data on toggle:** recreate data client, clear detail cache, abort requests, remount detail panels by source.
- **Silent mapping commits:** restrict commits to allowed status/failure-metadata fields, use bot identity, avoid workflow trigger loops, and handle push conflicts safely.
- **Retry-failed merge risk:** ensure incremental merge updates only targeted entities/details/breakout events and preserves untouched data; cover with fixture tests.
- **Deployment scope:** add a distinct deploy input/path and assert old LTB path untouched.

## 12. Confirmed decisions and remaining implementation choices

Confirmed:

1. Python pipeline independently fetches Screener universe/fundamentals and yfinance prices.
2. Output must match schema/contract; price-derived value differences are expected and accepted.
3. Use Yahoo split-action data for event-aware split/bonus adjustments; add explicit corporate-action/demerger overrides for verified events Yahoo omits or mishandles, with audit metadata and double-adjustment checks.
4. Mapping failure statuses are silently committed; failure rate is shown in UI; pipeline supports retry of only failed entries.
5. New data path is `data/long-term-breakout-screener/yfinance/prod/`.
6. No minimum failure-rate threshold blocks rollout; failures are visible reminders to fix offline.
7. For stocks, fetch both NSE and BSE yfinance histories and select whichever has the longer usable history.
8. Use `auto_adjust=False` raw OHLC as the input baseline; do not assume historical `Close` is globally split-adjusted. Collect split events, apply split-only factors only where needed, and do not use dividend-adjusted `Adj Close` directly for published OHLC. Keep `price` as the close alias and record adjustment/action provenance in metadata.
9. Keep all indices on Screener for the initial pipeline because yfinance daily index coverage is incomplete; do not substitute `^CNXCONSUM` or `^CNXENERGY`.
10. Seed `corporate-action-overrides.json` with zero active overrides; Reliance July 2023 is already adjusted by yfinance and must not receive the draft 0.91 factor.

Remaining small implementation choices (do not require product-level sign-off):

- Exact UI placement/label text for the data source toggle and failure-rate reminder.
- Exact CLI flag name for retry mode (`--retry-failed` proposed) and whether a check-only variant is also exposed.
- Exact mapping status enum names and silent-commit branch/retry mechanics in GitHub Actions.
- Whether failed Screener index/benchmark entries trigger partial recomputation in retry mode or are deferred to the next full run (must be documented and tested).
