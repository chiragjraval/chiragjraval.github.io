# Long-Term Breakout Screener — Low-Level Design & Execution Plan

> **Status:** Approved for implementation  
> **Source requirements:** `plans/breakout-screener-plan/requirements.md`  
> **Resolved decisions:** `plans/breakout-screener-plan/breakout-screener-questions.md`  
> **Use this document as the resumable checkpoint:** tick checklist items (`- [x]`) and update the Progress Log as work proceeds.

---

## 1. Resolved Decisions (from Q&A)

| # | Topic | Decision |
|---|-------|----------|
| 1 | Old stock-screener | Refactor reusable parts into new common modules. Keep old `pipelines/stock-screener`, `apps/stock-screener`, `data/stock-screener` and disabled workflow as reference until the new implementation is complete and verified; remove them in the final cleanup phase. |
| 2 | New app | `apps/long-term-breakout-screener/`, route `/financial-data-lab/long-term-breakout-screener/`, title **Long-Term Breakout Screener**, card on Financial Data Lab landing page. |
| 3 | Supertrend | Close-only Supertrend(10, 3): `TR_t = |close_t - close_(t-1)|`, Wilder ATR(10), multiplier 3, standard band-flipping logic. |
| 4 | Momentum | **Dual momentum**: compare the instrument's own momentum history (absolute momentum) and its momentum against NIFTY 500 (relative momentum). Detailed formula in §6.4. |
| 5 | Breakout/trade rules | Peaks use 5 weeks left/right; breakout is first close strictly above a peak; peak consumed after first break; `weeksToBreak = breakoutIndex - peakIndex`; long-term means `weeksToBreak >= 50`; entry = breakout week close; exit = first later weekly close below Supertrend; open trades marked to latest close; CAGR uses calendar days / 365.25; multiple peaks may break in the same week and remain separate events. Weekly tab shows one row per stock with all events aggregated in expanded view. |
| 6 | Fundamentals | TTM = rolling 4-quarter sum for Sales, Gross Profit, Operating Profit, Net Profit. Durability = % of earlier TTM quarters with strictly lower value; store prior-quarter count. `fundamentalsScore` = average of Sales TTM durability and Net Profit TTM durability. Breakout joins latest quarter with quarter-end date `<= breakoutDate`. |
| 7 | This Week tab | Show all peak breakouts from the latest week, highlight long-term ones, provide a "Long-term only" toggle (default on is acceptable, must be visible and switchable). |
| 8 | Indices | Indices live in their own **Indices** tab; index details are shown on row expansion (price/momentum charts, peaks/breakouts, no fundamentals/volume). Indices are excluded from This Week and Breakout Analysis tabs and from all return summaries. Index list is user-editable JSON. |
| 9 | Schedule & deployment | **Friday 21:00 IST** (`30 15 * * 5` UTC) for both NHB Residex data workflow and new LTB workflow. NHB-style safety gates (`--live`, `--confirm-prod`, `PAGES_DEPLOYMENT_ENABLED=true`). Dedicated LTB workflow + scoped `deploy.yml` inputs. |
| 10 | Frontend sharing | `apps/common-screener-components/` source-only React library imported by LTB app via Vite alias. Charts use custom SVG primitives consistent with the NHB app (no Recharts in the new app). |
| 11 | Price chart annotations | Draw a horizontal peak-continuation line from the peak date until it is broken/entry identified. Highlight entry marker, exit marker, and place a label above the exit showing total return % and CAGR %. |

---

## 2. Target Architecture

### 2.1 Repository layout (final state after cleanup)

```text
pipelines/
  common-screener-components/            NEW Java library (jar)
    pom.xml
    src/main/java/com/chirag/screener/common/...
    src/test/java/com/chirag/screener/common/...
    src/test/resources/fixtures/...
  long-term-breakout-screener/           NEW Java pipeline (exec app)
    pom.xml
    config/indices.json                  user-editable index list
    src/main/java/com/chirag/longtermbreakout/...
    src/test/java/com/chirag/longtermbreakout/...
    src/test/resources/fixtures/...
  nhb-residex/                           unchanged (workflow time changed only)
  stock-screener/                        OLD — removed in Phase 8

apps/
  common-screener-components/            NEW source-only React library (not deployed alone)
    package.json                         (type: module; node --test; no build required)
    src/...
    src/**/*.test.js
  long-term-breakout-screener/           NEW Vite/React app
    index.html
    package.json / package-lock.json
    vite.config.js
    scripts/prepare-local-data.mjs
    src/...
    build/                               ignored build output
  nhb-residex-comparison/                unchanged
  stock-screener/                        OLD — removed in Phase 8

data/
  long-term-breakout-screener/
    test/                                local/test output (gitignored)
    prod/                                production output (published to gh-pages)
      summary.json
      breakouts.json
      details/
        stocks/<screenerCompanyId>.json
        indices/<indexId>.json
  nhb-residex/                           unchanged
  stock-screener/                        OLD — removed in Phase 8

public/financial-data-lab/index.html     add Long-Term Breakout Screener card
shared/config/site.js                    optional navigation entry if desired
.github/workflows/
  long-term-breakout-screener.yml        NEW
  nhb-site.yml                           unchanged build scope (publishes landing page)
  nhb-residex.yml                        cron changed to Friday 21:00 IST
  deploy.yml                             new scoped inputs for LTB site + data
  stock-screener.yml.disabled            OLD — removed in Phase 8
```

### 2.2 Maven module graph

Root `pom.xml` during development:

```xml
<modules>
  <module>pipelines/common-screener-components</module>
  <module>pipelines/long-term-breakout-screener</module>
  <module>pipelines/stock-screener</module>   <!-- retained temporarily for reference -->
  <module>pipelines/nhb-residex</module>
</modules>
```

- `common-screener-components` is a plain jar with no Spring/exec plugins.
- `long-term-breakout-screener` depends on `common-screener-components` (`1.0-SNAPSHOT`) plus Jackson, OkHttp, JSoup, SLF4J, Commons CLI, JUnit 5.
- Final cleanup removes `pipelines/stock-screener` from `<modules>` and deletes the old module.
- Group ID stays `com.chirag.stockscreener`; version stays `1.0-SNAPSHOT` (avoid unrelated coordinate churn).

### 2.3 Frontend sharing mechanics

- `apps/common-screener-components/package.json` declares `"type": "module"` and has no build output. It is a source library.
- LTB `vite.config.js` defines:
  - `resolve.alias['@common-screener'] = resolve(appRoot, '../common-screener-components/src')`
  - `server.fs.allow = [appRoot, repositoryRoot]`
- LTB imports shared components like `import { ExpandableGrid, SyncedChartGroup } from '@common-screener/components'` (or direct file imports; pick one and keep consistent).
- `apps/common-screener-components` has its own `package.json` only for running `node --test`; it does not need `npm ci` in deployment unless tests are run from that directory.
- Keep `react`/`react-dom` peer-style: the LTB app installs them; test files must not import JSX without a runtime. Prefer pure `.js` utility tests on Node; component tests can be skipped if no test runner/JSX transform is configured.

### 2.4 Routes & data URLs

- App route: `/financial-data-lab/long-term-breakout-screener/`
- Vite base path env: `VITE_BASE_PATH=/financial-data-lab/long-term-breakout-screener/`
- Data base URL env: `VITE_LTB_DATA_BASE_URL=/data/long-term-breakout-screener/prod/`
- Dev default: `${import.meta.env.BASE_URL}ltb-data/test/` (copied from `data/long-term-breakout-screener/test` by `prepare-local-data.mjs` into ignored public folder).
- Prod default: `/data/long-term-breakout-screener/prod/`
- Summary carries `detailFile` relative paths so the client never needs to build filenames from symbols containing `&`.

---

## 3. External Data Sources

### 3.1 Screener universe query

- URL: `https://www.screener.in/screens/4162096/all-companies/` (all companies > 1000 Cr market cap).
- Pagination: `?page=N` (or `&page=N`), same logic as existing `QueryResultsExtractor`.
- Parse `table tbody tr`, company link `/company/<code>/`, `data-row-company-id`, total pages from existing extractor logic.
- Company page fetch (`https://www.screener.in/company/<code>/`) extracts `Market Cap`, `P/E`, description (reuse/refactor existing attribute extractors).
- Rate limiting: sequential requests with a configurable delay between requests (default ~250–350 ms, override via CLI). Retry 429/5xx with exponential backoff and jitter. Never parallelize aggressively against Screener.
- A failed request must be recorded in data-quality metadata; do not abort the whole run unless the universe query itself fails or returns zero entities. A stock with failed price fetch is skipped from analysis; a stock with failed quarterly fetch still gets technical analysis with null fundamentals scores.

### 3.2 Weekly price API

```text
https://www.screener.in/api/company/{id}/chart/?q=Price-DMA50-DMA200-Volume&days=10000&consolidated=true
```

- Response has `meta.is_weekly` (must be `true` for this request) and `datasets[]` with `metric` and `values`.
- Metrics expected: `Price`, `DMA50`, `DMA200`, `Volume`.
- Price/volume values may be strings/numbers. Volume rows are triples: `["YYYY-MM-DD", 103742287, {"delivery": 49}]`; ignore third element, parse numeric volume safely.
- Dates are ISO local dates; sort ascending; reject duplicate conflicting dates.
- Weekly cadence check: dates must be ascending and at least 5 days apart (same guard as NHB index client) when more than one point.
- Store both raw close and computed indicators; DMA50/DMA200 from API are not required by the new UI but can be ignored after validation.

### 3.3 Quarterly fundamentals API

```text
https://www.screener.in/api/company/{id}/chart/?q=GPM-OPM-NPM-Quarter+Sales&days=10000&consolidated=true
```

- Metrics expected: `GPM`, `OPM`, `NPM`, `Quarter Sales` (case-insensitive matching; sample data in old pipeline `sample-data/ScreenerQuarterlyResultsApi.json`).
- Values: dates are quarter-end dates (`YYYY-03-31`, `YYYY-06-30`, `YYYY-09-30`, `YYYY-12-31`). Percentages may be numeric strings; quarter sales numeric.
- Nulls are allowed; a quarter missing any required absolute-value input is excluded from TTM computation for affected parameters.

### 3.4 Index price API & config file

- Config file: `pipelines/long-term-breakout-screener/config/indices.json`

```json
{
  "momentumBenchmarkId": "nifty-500",
  "indices": [
    {
      "id": "nifty-50",
      "name": "NIFTY 50",
      "screenerCompanyId": "1272594",
      "companyPageSlug": "NIFTY"
    },
    {
      "id": "nifty-500",
      "name": "NIFTY 500",
      "screenerCompanyId": "1272615",
      "companyPageSlug": "CNX500"
    }
  ]
}
```

- `momentumBenchmarkId` must reference an entry in `indices`; pipeline fails fast if missing.
- Index API query: `q=Index Price-Index DMA50-Index DMA200&days=10000&consolidated=true` (reuse parsing approach from NHB `ScreenerIndexClient`, handle either `metric` or `label`).
- Referer: `https://www.screener.in/company/{companyPageSlug}/`.
- Indices have price only: no volume, EMA-volume, fundamentals, or quarterly data. Indicators computed: EMA50 price, close-only Supertrend, dual momentum, peaks/breakouts.
- Index detail IDs are the file `id`; detail path `details/indices/{id}.json`.

---

## 4. Backend Design

### 4.1 `pipelines/common-screener-components`

Package root: `com.chirag.screener.common`

| Package | Classes / responsibilities |
|---------|----------------------------|
| `http` | `HttpClientUtil` (refactor from old module): retry/backoff/jitter, configurable pacing delay between calls, user-agent, JSON/HTML fetch, thread-safe. |
| `context` | `PipelineEnvironment` (`TEST`, `DEV`, `PROD` with output dirs), `PipelineExecutionContext` (CLI args, query URL, output dir, delay, max pages/entities). |
| `model` | `ScreenerEntityRef` (`screenerCompanyId`, `companyCode`, `companyName`, `companyLink`), `CompanyAttributes` (marketCap, peRatio, description), `WeeklyPricePoint` (`date`, `price`, `volume`), `QuarterlyResult` (`date`, `sales`, `gpm`, `opm`, `npm`, absolute values), `IndexDefinition`, `IndexWeeklyPoint`. |
| `extractor.query` | `QueryResultsExtractor`, `CompanyMetadataExtractor`, `TotalResultsMetadataExtractor` (moved/refactored from old module). Generic enough for any screener query URL. |
| `extractor.company` | `CompanyAttributesExtractor`, `CompanyNumericAttributeExtractor`, `CompanyDescriptionExtractor` (moved from old module). |
| `client` | `ScreenerChartParser` (weekly stock response), `ScreenerQuarterlyParser`, `ScreenerIndexChartParser`; validate shape, weekly cadence, duplicate/conflicting dates; return immutable sorted lists. |
| `analytics` | `EmaCalculator`, `WilderAtrCalculator` (close-only TR), `SupertrendCalculator`, `PercentileCalculator` helpers. Pure functions, no I/O. |
| `json` | `ScreenerObjectMapperFactory` (2-decimal number formatting, no scientific notation, ISO dates, no timestamps; configurable compact/pretty output), `JsonFileWriter` atomic write helper (write temp file then move). |
| `util` | date/week helpers (`WeekDates`: latest completed Friday cutoff, week difference), small formatting helpers. |

Rules:
- No dependency on old `stock-screener` module.
- All parsers accept raw JSON strings and throw a typed `ScreenerParseException` with context; callers log and skip entity.
- All analytics operate on ordered lists; return `null` for unavailable values (never `NaN`/`Infinity` in JSON).

### 4.2 `pipelines/long-term-breakout-screener`

Package root: `com.chirag.longtermbreakout`

| Package | Classes / responsibilities |
|---------|----------------------------|
| root | `LongTermBreakoutApplication` — CLI entry point, orchestrates pipeline, logs counts and duration. |
| `config` | `LtbConfig` constants: EMA period 50, Supertrend ATR 10, multiplier 3, peak neighbor window 5, long-term min weeks 50, momentum windows 13/26/52, benchmark id; CLI options (`-e/--environment`, `--live`, `--confirm-prod`, `--query-link`, `--indices-file`, `--max-pages`, `--max-entities`, `--request-delay-ms`, `--output-dir`). |
| `model` | Output DTOs/records: `SummaryDocument`, `EntitySummary`, `BreakoutEvent`, `Peak`, `WeeklySeries` (columnar), `QuarterlySeries` (columnar), `StockDetailDocument`, `IndexDetailDocument`, `BreakoutsDocument`, `DataQuality`. |
| `service` | `UniverseCollector` (query pages → entities), `StockDataCollector` (attributes + weekly + quarterly), `IndexDataCollector` (config → index series, always includes benchmark), `IndicatorService` (EMA, Supertrend, momentum across universe), `DurabilityService` (TTM + durability), `PeakBreakoutAnalyzer` (peaks, breakouts, trailing, returns), `DatasetAssembler` (summaries/detail/flat list), `DatasetValidator`. |
| `output` | `LtbJsonOutputService` writes `summary.json`, `breakouts.json`, and detail files atomically; removes stale detail files not in current run (clean details dir before write after validation). |
| `fixture` (test only) | Fixture-backed transport or `--fixture-dir` test mode for end-to-end fixture pipeline tests. |

CLI safety gates (mirror NHB):
- `--live` is required for any Screener network request. Without it, application logs instructions and exits non-zero (or runs fixtures only via explicit test mode).
- `-e PROD` additionally requires `--confirm-prod`.
- Output directory defaults: TEST → `data/long-term-breakout-screener/test`, PROD → `data/long-term-breakout-screener/prod`.
- Maven `mvn test` runs only fixture/unit tests; it must not hit the network.
- Running live locally (install first because `exec:java` must target only the app module): `mvn -B -pl pipelines/long-term-breakout-screener -am install -DskipTests` then `mvn -B -pl pipelines/long-term-breakout-screener exec:java -Dexec.args="--live -e TEST --max-pages 1"`.

### 4.3 Pipeline execution order

1. Parse CLI, validate gates, load `indices.json`, validate `momentumBenchmarkId` exists.
2. Fetch and parse benchmark index (NIFTY 500) series first; use its last completed weekly date as the canonical `asOfWeek` calendar for the run.
3. If live: fetch Screener query pages (bounded by max pages/entities), build stock entity list. Sort by `screenerCompanyId` for deterministic output.
4. Fetch index series for every config entry (skip refetching benchmark if already fetched).
5. For each stock:
   a. Fetch company attributes page (market cap, P/E, description). Failure → null fields, log warning.
   b. Fetch weekly price API; parse and drop points after the completed-week cutoff (see §6.1). Failure/empty → mark skipped in data quality, continue.
   c. Fetch quarterly API; parse. Failure/empty → empty quarterly list, continue with technical analysis.
6. Compute indicators for all instruments:
   - Drop the canonical incomplete trailing week from all series (same cutoff as benchmark's `asOfWeek`). Align each series to its own dates `<= asOfWeek`.
   - EMA50 price, EMA50 volume (stocks only), close-only Supertrend for each series.
   - Dual momentum for each instrument using its own history + benchmark series (aligned by date or nearest prior benchmark week).
7. Compute TTM + durability per stock quarterly series.
8. For each stock and each index:
   - Detect peaks (full-history).
   - For each peak find first breakout week; build event; trail trade from breakout week; compute returns/CAGR (only for `weeksToBreak >= 50`; non-long-term events store null returns).
   - Attach momentum values at breakout week and, for stocks, latest fundamentals quarter `<= breakoutDate`.
9. Assemble documents:
   - `summary.json`: metadata, benchmark info, entities (stocks), indices metadata + this-week breakout flags, data quality.
   - `breakouts.json`: long-term stock breakout events only (flat list for analysis tab).
   - metric detail files for each stock with price history/quarterlies/peaks/breakouts; index detail files.
10. `DatasetValidator` validates invariants and serializability; reject NaN, missing required fields, wrong schema version. Only after validation write files; remove stale detail files.
11. Log summary counts (entities fetched, skipped, weekly breakouts, long-term breakouts, closed/open).

---

## 5. Data Contracts (JSON)

All files include `"schemaVersion": 1`. Numbers rounded to at most 2 decimals (volume may be large integer; keep integer or 2-decimal formatting without scientific notation). Nullable fields are `null`, never omitted/NaN. Dates are `YYYY-MM-DD`. Timestamps ISO local date-time without timezone (consistent with existing JSON).

### 5.1 `summary.json`

```json
{
  "schemaVersion": 1,
  "generatedAt": "2026-12-18T21:14:05",
  "asOfWeek": "2026-12-18",
  "benchmark": { "id": "nifty-500", "name": "NIFTY 500", "screenerCompanyId": "1272615" },
  "totalStocks": 1850,
  "totalIndices": 5,
  "dataQuality": {
    "skippedStocks": [{ "screenerCompanyId": "1234", "companyCode": "ABC", "reason": "weekly price fetch failed" }],
    "stocksWithMissingFundamentals": 12
  },
  "stocks": [
    {
      "id": "stock:2726",
      "type": "stock",
      "screenerCompanyId": "2726",
      "companyCode": "XYZ",
      "companyName": "XYZ Ltd",
      "screenerCompanyLink": "https://www.screener.in/company/XYZ/",
      "detailFile": "details/stocks/2726.json",
      "marketCap": 12345.67,
      "peRatio": 28.5,
      "latestDate": "2026-12-18",
      "latestPrice": 1244.0,
      "latestMomentumScore": 78.4,
      "latestFundamentalsScore": 72.5,
      "isLongTermBreakoutThisWeek": true,
      "thisWeekBreakouts": [
        {
          "eventId": "stock:2726:2024-06-14:2026-12-18",
          "peakDate": "2024-06-14",
          "peakPrice": 1100.0,
          "breakoutDate": "2026-12-18",
          "entryPrice": 1244.0,
          "weeksToBreak": 131,
          "isLongTerm": true,
          "status": "OPEN",
          "returnPct": 13.09,
          "cagrPct": 5.2,
          "momentumScore": 78.4,
          "fundamentalsScore": 72.5
        }
      ],
      "longTermBreakoutCount": 3,
      "openTradeCount": 1
    }
  ],
  "indices": [
    {
      "id": "index:nifty-50",
      "type": "index",
      "indexId": "nifty-50",
      "name": "NIFTY 50",
      "screenerCompanyId": "1272594",
      "detailFile": "details/indices/nifty-50.json",
      "latestDate": "2026-12-18",
      "latestPrice": 26328.55,
      "latestMomentumScore": 64.2,
      "isBreakoutThisWeek": true,
      "breakoutCount": 4
    }
  ]
}
```

Notes:
- `stocks` contains all successfully analyzed stocks (>1000 Cr universe), so the UI can filter for this-week breakouts and display metadata. `thisWeekBreakouts` only includes events whose `breakoutDate == asOfWeek`.
- Index entries have no fundamentals/volume fields.

### 5.2 `breakouts.json`

```json
{
  "schemaVersion": 1,
  "generatedAt": "2026-12-18T21:14:05",
  "asOfWeek": "2026-12-18",
  "breakouts": [
    {
      "eventId": "stock:2726:2024-06-14:2026-11-20",
      "screenerCompanyId": "2726",
      "companyCode": "XYZ",
      "companyName": "XYZ Ltd",
      "marketCap": 12345.67,
      "peakDate": "2024-06-14",
      "peakPrice": 1100.0,
      "breakoutDate": "2026-11-20",
      "breakoutYear": 2026,
      "entryPrice": 1150.0,
      "weeksToBreak": 127,
      "status": "CLOSED",
      "exitDate": "2026-12-11",
      "exitPrice": 1210.0,
      "holdWeeks": 3,
      "returnPct": 5.22,
      "cagrPct": 98.4,
      "momentumScore": 80.1,
      "fundamentalsScore": 72.5,
      "fundamentalsQuarter": "2026-09-30",
      "salesDurability": 75.0,
      "netProfitDurability": 70.0
    }
  ]
}
```

- Contains only **stock long-term breakouts** (`weeksToBreak >= 50`, non-null return metrics). Indices excluded.
- Used by Breakout Analysis tab for year/date/duration/fundamental/momentum filtering and averages.

### 5.3 Stock detail `details/stocks/<screenerCompanyId>.json`

```json
{
  "schemaVersion": 1,
  "generatedAt": "2026-12-18T21:14:05",
  "entity": {
    "id": "stock:2726",
    "type": "stock",
    "screenerCompanyId": "2726",
    "companyCode": "XYZ",
    "companyName": "XYZ Ltd",
    "screenerCompanyLink": "https://www.screener.in/company/XYZ/",
    "marketCap": 12345.67,
    "peRatio": 28.5,
    "description": "..."
  },
  "asOfWeek": "2026-12-18",
  "weekly": {
    "columns": ["date", "price", "ema50", "volume", "volumeEma50", "supertrend", "trend", "momentumScore"],
    "rows": [
      ["2005-04-01", 64.14, null, 62148612, null, null, 0, null],
      ["2005-04-08", 63.26, null, 240423926, null, null, 0, null]
    ]
  },
  "quarterly": {
    "columns": [
      "date", "sales", "gpm", "opm", "npm",
      "grossProfit", "operatingProfit", "netProfit",
      "salesTtm", "grossProfitTtm", "operatingProfitTtm", "netProfitTtm",
      "salesDurability", "grossProfitDurability", "operatingProfitDurability", "netProfitDurability",
      "fundamentalsScore", "priorQuarterCount"
    ],
    "rows": []
  },
  "peaks": [
    { "peakDate": "2024-06-14", "peakPrice": 1100.0, "status": "BROKEN", "breakoutDate": "2026-11-20" },
    { "peakDate": "2025-01-10", "peakPrice": 1400.0, "status": "UNBROKEN", "breakoutDate": null }
  ],
  "breakouts": [
    {
      "eventId": "stock:2726:2024-06-14:2026-11-20",
      "peakDate": "2024-06-14",
      "peakPrice": 1100.0,
      "breakoutDate": "2026-11-20",
      "entryPrice": 1150.0,
      "weeksToBreak": 127,
      "isLongTerm": true,
      "status": "CLOSED",
      "exitDate": "2026-12-11",
      "exitPrice": 1210.0,
      "holdWeeks": 3,
      "returnPct": 5.22,
      "cagrPct": 98.4,
      "momentumScore": 80.1,
      "fundamentalsScore": 72.5,
      "fundamentalsQuarter": "2026-09-30"
    }
  ]
}
```

- `trend` values: `1` = uptrend (price above/buying Supertrend), `-1` = downtrend, `0` = undefined (before ATR warm-up).
- Non-long-term breakouts (`weeksToBreak < 50`) are included in detail `breakouts` with `isLongTerm: false` and `returnPct/cagrPct/exit*` null, so the chart/expanded history can show them; labels/returns only for long-term events.
- `peaks` includes all detected peaks classified `BROKEN` or `UNBROKEN` for chart continuation lines.

### 5.4 Index detail `details/indices/<indexId>.json`

```json
{
  "schemaVersion": 1,
  "generatedAt": "2026-12-18T21:14:05",
  "entity": {
    "id": "index:nifty-50",
    "type": "index",
    "indexId": "nifty-50",
    "name": "NIFTY 50",
    "screenerCompanyId": "1272594"
  },
  "asOfWeek": "2026-12-18",
  "weekly": {
    "columns": ["date", "price", "ema50", "supertrend", "trend", "momentumScore"],
    "rows": []
  },
  "peaks": [],
  "breakouts": []
}
```

---

## 6. Algorithms & Formulas

### 6.1 Weekly cutoff and alignment

- `asOfWeek` = latest date present in the benchmark NIFTY 500 weekly response that is part of a completed week.
- Completed-week cutoff rule: take the most recent Friday whose 15:30 IST time has passed at run time; drop any point with date after that Friday. (Scheduled run is Friday 21:00 IST, so the current Friday point is kept; a manual midweek run drops the partial current-week point.)
- All instruments are truncated to dates `<= asOfWeek`.
- Benchmark alignment for relative momentum: for each instrument week `t`, use benchmark's return over the same calendar window ending at benchmark observation on/before `t` (exact date match preferred; otherwise nearest prior benchmark week).

### 6.2 EMA(50)

- For series `x[0..n-1]`:
  - Warm-up: values `0..48` are `null`.
  - Seed at index 49: `ema[49] = (sum x[0..49]) / 50`.
  - For `i >= 50`: `k = 2 / (50 + 1) = 2/51`; `ema[i] = x[i]*k + ema[i-1]*(1-k)`.
- Applied independently to price (`ema50`) and volume (`volumeEma50`, stocks only). If volume null/zero, still compute using numeric values; guard zero denominators on display only.

### 6.3 Close-only Supertrend(10, 3)

- `TR[0] = 0`; for `i >= 1`: `TR[i] = |close[i] - close[i-1]|`.
- Wilder ATR(10):
  - `atr[i] = null` for `i < 10` (ATR needs 10 true-range observations `TR[1..10]`).
  - Seed at index `10`: `atr[10] = average(TR[1..10])`.
  - For `i > 10`: `atr[i] = (atr[i-1] * 9 + TR[i]) / 10`.
  - The first Supertrend value is therefore available at index `10`; before that `supertrend = null`, `trend = 0`.
- Bands:
  - `basicUpper[i] = close[i] + 3*atr[i]`, `basicLower[i] = close[i] - 3*atr[i]` (both null while ATR null).
  - Seed at index 10: `finalUpper[10] = basicUpper[10]`, `finalLower[10] = basicLower[10]`.
  - For `i > 10`:
    - `finalUpper[i] = (basicUpper[i] < finalUpper[i-1] || close[i-1] > finalUpper[i-1]) ? basicUpper[i] : finalUpper[i-1]`
    - `finalLower[i] = (basicLower[i] > finalLower[i-1] || close[i-1] < finalLower[i-1]) ? basicLower[i] : finalLower[i-1]`
- Trend/line:
  - Initialize at index `10`: `trend[10] = close[10] >= ((finalUpper[10] + finalLower[10]) / 2) ? 1 : -1`; `supertrend[10] = trend[10] == 1 ? finalLower[10] : finalUpper[10]`.
  - For `i > 10`, starting from previous `trend`:
    - If previous trend = 1: if `close[i] < finalLower[i]` → flip to `trend[i] = -1`, `supertrend[i] = finalUpper[i]`; else `trend[i] = 1`, `supertrend[i] = finalLower[i]`.
    - If previous trend = -1: if `close[i] > finalUpper[i]` → flip to `trend[i] = 1`, `supertrend[i] = finalLower[i]`; else `trend[i] = -1`, `supertrend[i] = finalUpper[i]`.
- Store `supertrend` value and `trend` for each week; pre-warm-up values null/0. Unit tests must cover an uptrend→downtrend flip and verify line switches sides.

### 6.4 Dual momentum score

All values are computed weekly and stored at each weekly row; breakouts capture the breakout week's values.

Manual returns:
- `roc(n, i) = close[i] / close[i-n] - 1` (null if `i-n < 0` or close<=0).
- `benchRoc(n, t) = benchmarkClose[t] / benchmarkClose[t-n] - 1` at aligned benchmark date `t`.

Absolute momentum score (stock/own history):
- Use 26-week ROC series `roc26[26..i]` available up to week `i`.
- `absoluteMomentumScore[i] = 100 * count(roc26[j] < roc26[i] for all valid j < i) / count(valid j < i)`; null if no earlier valid observation. (Strictly lower; if equal values, they do not count as lower; `<=` is not used.)

Relative momentum vs NIFTY 500:
- `relativeReturn26w[i] = (1 + roc26[i]) / (1 + benchRoc26[i]) - 1` where `benchRoc26` is computed over the same 26-week window ending on/before week `i`. Null if either component null or denominator <= 0.
- `relativeMomentumScore[i] = 100 * count(prior valid relativeReturn26w[j] < current) / count(prior valid relativeReturn26w[j])`; null if no prior valid observation. For the benchmark itself, relative return is 0 each week; define its `relativeMomentumScore = 50` when valid to avoid degenerate all-equal history; `absoluteMomentumScore` still computed normally.

Combined:
- `momentumScore[i] = (absoluteMomentumScore[i] + relativeMomentumScore[i]) / 2` when both available; null if either missing.
- Also store raw helper values in computation records (not necessarily all in detail columns): `roc13w`, `roc26w`, `roc52w`, `benchRoc26w`, `relativeReturn26w`, `absoluteMomentumScore`, `relativeMomentumScore`.
- Indices use the same dual momentum logic against NIFTY 500 (for NIFTY 500 itself use the special-case rule above).
- UI filter "momentum score" uses this 0–100 `momentumScore`.

### 6.5 Peak detection

For weekly close series `c[0..n-1]`:
- For each `i` from `5` to `n-6` inclusive:
  - Peak if `c[i] > c[i-k]` for all `k in 1..5` AND `c[i] > c[i+k]` for all `k in 1..5` (strict greater; equality disqualifies).
- Store peak `{index i, date, price c[i], status}`.
- Peak confirmation implicitly uses 5 future weeks; earliest possible breakout is `i+6`.

### 6.6 Breakout detection & trade trailing

For each peak `p`:
- Scan `j` from `p+1` to `n-1`; first `j` with `c[j] > peakPrice`:
  - Breakout event: `breakoutIndex=j`, `breakoutDate`, `entryPrice=c[j]`, `weeksToBreak=j-p`, `peakConsumed=true`.
  - Stop scanning for this peak after first break; peak is `BROKEN`.
- If no `j`: peak status `UNBROKEN`, no event.
- Return calculation eligibility: `isLongTerm = weeksToBreak >= 50`.
- Trade trailing for event at index `b`:
  - Find first `j > b` with `supertrend[j] != null` and `c[j] < supertrend[j]`:
    - Closed: `exitDate=date[j]`, `exitPrice=c[j]`, `exitReason=SUPERTREND_BREAK`, `holdWeeks=j-b`.
  - If none: Open: `exitDate=asOfWeek`, `exitPrice=latest close`, `status=OPEN`, `holdWeeks = latestIndex - b`.
  - Use status `CLOSED` when exit week exists, else `OPEN`.
- Returns only when `isLongTerm`:
  - `returnPct = (exitPrice / entryPrice - 1) * 100`.
  - `days = ChronoUnit.DAYS.between(breakoutDate, exitDate)`; `years = days / 365.25`; if `years > 0` and `exitPrice/entryPrice > 0`: `cagrPct = (Math.pow(exitPrice / entryPrice, 1 / years) - 1) * 100`; if days == 0 → cagr null (avoid divide by zero).
  - For non-long-term events: `returnPct=null`, `cagrPct=null`, exit fields may be null.
- Same-week multiple peaks for a stock: independent events. Weekly tab row aggregation picks all events; primary display can choose longest `weeksToBreak` (or earliest peak) and list all in expanded view.

### 6.7 TTM and durability

Quarterly rows sorted ascending by date. For each row `i`:
- Absolute values:
  - `grossProfit = sales * gpm / 100`
  - `operatingProfit = sales * opm / 100`
  - `netProfit = sales * npm / 100`
- TTM at row `i` requires rows `i-3..i` all present and non-null for the parameter:
  - `salesTtm = sum(sales[i-3..i])`
  - same for `grossProfitTtm`, `operatingProfitTtm`, `netProfitTtm` (all four component absolute values non-null).
  - Before 4 quarters, TTM fields null.
- Durability for parameter P at row `i` where `ttmP[i] != null`:
  - `prior = all ttmP[j] != null with j < i` (these are TTM quarters, starting from row 3).
  - `priorQuarterCount = prior.size()`.
  - If `priorQuarterCount == 0`: durability null.
  - Else `durability = 100 * count(v in prior where v < ttmP[i]) / priorQuarterCount` (strictly lower).
- `fundamentalsScore = average(salesDurability, netProfitDurability)` when both non-null; else null (average of the two if both; if one missing treat composite null to avoid misleading scores; or average available? Decision: require both non-null for composite).
- Breakout join: latest quarterly row with `date <= breakoutDate`; attach `fundamentalsScore`, `fundamentalsQuarter`, individual durability fields and TTM values if needed.

---

## 7. Frontend Design

### 7.1 `apps/common-screener-components`

Directory (suggested):

```text
src/
  index.js                          barrel exports
  data/createDataClient.js          fetch JSON with abort/error/format validation
  components/
    ExpandableGrid.jsx              generic sortable/expandable grid (columns config, renderExpanded)
    FilterPills.jsx                 multi-select year/type pills
    RangePills.jsx / DateRangeInputs.jsx
    ThresholdSlider.jsx
    StatCard.jsx
    StatusBadge.jsx
    EmptyState.jsx / LoadingState.jsx / ErrorState.jsx
  charts/
    SyncedChartGroup.jsx            shared hover date + pointer context
    ChartFrame.jsx                  SVG container + margins + responsive width
    Pane.jsx                        axes/grid/labels
    Series.jsx                      line/path/bar/segment primitives
    Crosshair.jsx
    ChartTooltip.jsx                portal/absolute positioned combined tooltip
    scales.js                       linear scale, nice ticks, date→x time scale, nearest-index binary search
    paths.js                        segment builder (breaks on nulls), area/bar helpers
    colors.js                       theme color tokens (mirrors CSS vars)
    format.js                       number/date/quarter/percent formatters (en-IN)
    useContainerWidth.js
    useChartPointer.js              hover/touch/drag interactions adapted from NHB patterns
  styles/
    common-screener.css             theme-aligned grid, tabs, charts, tooltip, pills, slider, badges
```

Requirements:
- All colors/spacing use `--fdl-*` tokens from `shared/theme/tokens.css`; no Bootstrap dark table styling in LTB.
- Chart implementation is custom SVG (same approach as `apps/nhb-residex-comparison/src/components/MultiPaneChart.jsx`), not Recharts.
- `SyncedChartGroup` exposes active date state and shared x scale configuration; child charts render crosshair at the active date/x and one combined tooltip.
- Pointer supports mouse hover, touch tap/drag, and leaves chart without errors; tooltip is responsive and scrollable for long content.
- Hover snapping: activeX maps to date; price chart snaps to nearest weekly observation; fundamentals chart selects the latest quarter date `<= activeDate` (or nearest quarter) while sharing the same vertical guide x position.

### 7.2 `apps/long-term-breakout-screener`

Structure:

```text
src/
  main.jsx                          imports bootstrap, tokens.css, site-shell; mounts <fdl-site-shell active-path="...">
  App.jsx                           loads summary.json + breakouts.json; owns tabs and shared state
  config/data.js                    VITE_LTB_DATA_BASE_URL resolution
  utils/
    breakoutFilters.js              filtering & aggregation pure functions (+ tests)
    detailClient.js                 load detail file by detailFile path (+ abort cache)
    formatting.js
  components/
    AppHeader.jsx                   title, refreshed/asOfWeek, benchmark, tab bar
    ThisWeekTab.jsx                 default tab
    WeeklyBreakoutGrid.jsx          grid rows from summary stocks with thisWeekBreakouts
    BreakoutAnalysisTab.jsx         filters + summary cards (+ optional matching table)
    FilterPanel.jsx                 year pills, custom range, sliders
    ResultsSummary.jsx              count, avg return, avg CAGR, win rate, open/closed
    IndicesTab.jsx                  index grid/list with expandable detail
    StockDetailPanel.jsx            past breakouts table + charts
    IndexDetailPanel.jsx            price/momentum charts
    charts/
      StockPriceVolumeMomentumChart.jsx
      FundamentalsChart.jsx
      IndexPriceMomentumChart.jsx
  App.css                           LTB-specific layout only
```

#### Tab 1 — This Week's Breakouts (default)
- Data: `summary.stocks` filtered to `thisWeekBreakouts.length > 0`.
- Controls:
  - "Long-term only" toggle (default ON; turning off shows all breakouts this week). Long-term badge on rows regardless.
  - Optional company name search and sorting.
- Grid columns (suggested): expand, Company (link to Screener), Market Cap, Peak Date, Peak Price, Breakout Price, Weeks to Break, Long-term badge, Momentum Score, Fundamentals Score, Status (Open/Closed), Return %, CAGR %.
- One row per stock even if multiple peaks broke in the same week; show primary event (longest `weeksToBreak`, then earliest peak date) in columns; all events listed in expanded detail.
- Expand row loads `summaryStock.detailFile` lazily via data client; renders `StockDetailPanel`.
- `StockDetailPanel`:
  - Summary of all past breakouts (table: peak date/price, breakout date, weeks to break, long-term flag, momentum score, fundamentals score, entry/exit, status, return %, CAGR %).
  - `StockPriceVolumeMomentumChart`:
    - Pane 1 (price, largest): price line, 50W EMA line, Supertrend line color-coded by `trend` (green uptrend, red downtrend), peak continuation horizontal line from peak date/price until breakout date (dashed amber) for broken peaks; unbroken peaks can extend to latest date in muted style; entry marker (▲) at breakout date/entry price; exit marker (▼) at exit date/exit price; label above exit: `Total +X.XX% · CAGR Y.YY%` (for open trades show status/open label and return/CAGR to latest; non-long-term events no return label).
    - Pane 2: volume bars + 50W volume EMA line.
    - Pane 3: momentum score line/area (0–100 scale, with optional reference line at 50).
  - `FundamentalsChart` (below):
    - Revenue TTM and Net Profit TTM (bars/columns or lines on left monetary axis; choose grouped bars for revenue/net profit with readable scaling, units Cr/₹ as data units from Screener, format as Indian number).
    - Durability lines on right 0–100 axis: Sales TTM durability and Net Profit TTM durability, plus maybe composite fundamentals score dashed. Requirement explicitly revenue TTM + net profit TTM with durability lines; include sales and net-profit durability lines.
  - Synced interaction:
    - Both charts share same date domain (first weekly date → asOfWeek) and identical plot width/margins so x positions align by date.
    - Hovering either chart sets `activeDate`; both charts draw a vertical crosshair at the same date position (fundamentals guide at active date, highlighting latest quarter point `<= activeDate`).
    - One combined tooltip shows: date/week, price, EMA50, Supertrend value + trend, volume + volume EMA, momentum score; fundamentals block for latest quarter on/before date: quarter, sales TTM, net profit TTM, durability scores, plus breakout info if active date matches an entry/exit or falls inside trade; for index detail omit volume/fundamentals blocks.
- Mobile: grid horizontally scrollable; expanded panel stacks charts full width; tooltip fits viewport.

#### Tab 2 — Breakout Analysis
- Data: `breakouts.json` (stocks only, long-term only).
- Filter panel:
  - Year pills: one pill per distinct `breakoutYear`, multi-select; `All` pill resets. Selecting multiple years includes events in any selected year.
  - Custom date range: start date and end date inputs; switching to custom range overrides/disables year pills (clear indication); clearing returns to pills. Inclusive bounds on `breakoutDate`.
  - Minimum duration slider/number input (weeks): default 50, min 50, max max(weeksToBreak) in data (or 0 if all; keep default 50).
  - Minimum fundamentals score slider/number: 0–100 default 0; events with null fundamentals excluded when min > 0, otherwise included.
  - Minimum momentum score slider/number: 0–100 default 0; null momentum excluded when min > 0.
  - Reset filters button.
- Summary cards (reactive `useMemo` over filtered breakouts):
  - Matching breakouts count (and unique companies count optional)
  - Average return % (arithmetic mean of non-null `returnPct`)
  - Average CAGR % (arithmetic mean of non-null `cagrPct`)
  - Win rate % (`returnPct > 0 / count`) optional but useful; open/closed counts
  - Handle empty set with `—`/0 states.
- Optional table below cards listing matching events, sortable by return/CAGR/date; nice-to-have but not required; keep pure utility tests for filters/averages.
- No indices included.

#### Tab 3 — Indices
- Data: `summary.indices`; expandable rows/list; on expand lazy-load detail and show `IndexPriceMomentumChart` (price + EMA50 + Supertrend + momentum pane, peak lines and breakout markers) and past breakout summary table. No fundamentals chart/score/volume.
- Indices never contribute to Tab 1/Tab 2 counts or averages.

### 7.3 Landing page & shell

- Add card in `public/financial-data-lab/index.html` linking `/financial-data-lab/long-term-breakout-screener/` with eyebrow/title/description matching NHB card style.
- Optional: add nav entry in `shared/config/site.js` only if desired; card is mandatory.
- LTB `main.jsx` imports `bootstrap/dist/css/bootstrap.min.css`, `../../../shared/theme/tokens.css`, `../../../shared/ui/site-shell.js`, and wraps `<App />` in `<fdl-site-shell active-path="/financial-data-lab/long-term-breakout-screener/">`.
- `index.html` title/description for LTB.

---

## 8. Workflows & Deployment

### 8.1 New `.github/workflows/long-term-breakout-screener.yml`

Follow NHB/old stock workflow conventions, but dedicated scope.

Triggers:
- `schedule: - cron: '30 15 * * 5'` (Friday 21:00 IST)
- `workflow_dispatch` inputs:
  - `publish` (boolean, default false): run production scrape and allow deploy
  - `publish_site` (boolean, default false): build and deploy app only (no data scrape)
- `push` to `main` paths: workflow, `deploy.yml`, `apps/common-screener-components/**`, `apps/long-term-breakout-screener/**`, `pipelines/common-screener-components/**`, `pipelines/long-term-breakout-screener/**`, `pom.xml`, `public/**`, `shared/**` (narrow as needed; `dorny/paths-filter` optional or simple job conditions).

Jobs:
1. `verify-pipeline` (push or dispatch when pipeline changes):
   - checkout, setup Java 25 temurin + maven cache
   - `mvn -B -pl pipelines/common-screener-components,pipelines/long-term-breakout-screener -am test` (fixture only; no network)
2. `build-site` (push site paths or dispatch):
   - checkout, setup Node 24.11.1, cache npm with `apps/long-term-breakout-screener/package-lock.json`
   - working dir app: `npm ci`, `npm test` (if script configured and tests exist), `npm run build` with env `VITE_BASE_PATH=/financial-data-lab/long-term-breakout-screener/`, `VITE_LTB_DATA_BASE_URL=/data/long-term-breakout-screener/prod/`
   - artifact `ltb-site` containing `financial-data-lab/long-term-breakout-screener/` (copy `build/` to `artifact/site/financial-data-lab/long-term-breakout-screener/`)
   - assert `index.html` exists.
3. `build-data` (schedule with `vars.PAGES_DEPLOYMENT_ENABLED == 'true'`, or dispatch `publish == true`, or push? only data changes optional):
   - checkout, setup Java 25
   - run production pipeline: `mvn -B -pl pipelines/long-term-breakout-screener -am install -DskipTests` then `mvn -B -pl pipelines/long-term-breakout-screener exec:java -Dexec.args="--live -e PROD --confirm-prod"` (working directory root; config file path default resolves from repo root)
   - validate files with `test -f` and `jq`:
     - `summary.json`: `.schemaVersion == 1` and `.asOfWeek` non-empty and `.stocks | type == "array" and length > 0`
     - `breakouts.json`: `.schemaVersion == 1` and `.breakouts | type == "array"`
     - at least one detail file exists? optional; check directory non-empty.
   - artifact `ltb-data-prod` containing `data/long-term-breakout-screener/prod/`
4. `deploy`:
   - conditions mirror old/NHB: only `main`, schedule requires `PAGES_DEPLOYMENT_ENABLED == 'true'` + data success; dispatch requires appropriate inputs + successes; push site requires deployment variable enabled.
   - permissions `contents: write` only on reusable deploy job.
   - calls `./.github/workflows/deploy.yml` with `include-site: false`, `include-data: false`, `include-nhb-data: false`, `include-nhb-site: false`, `include-ltb-site: ...`, `include-ltb-data: ...`.

### 8.2 `.github/workflows/deploy.yml` changes

Add optional boolean inputs:
- `include-ltb-site` (replace only LTB app directory)
- `include-ltb-data` (replace only LTB prod data)

Steps:
- download artifact `ltb-site` → `incoming/ltb-site` when include-ltb-site
- download artifact `ltb-data-prod` → `incoming/ltb-data` when include-ltb-data
- validation:
  - `incoming/ltb-site/financial-data-lab/long-term-breakout-screener/index.html`
  - `incoming/ltb-data/data/long-term-breakout-screener/prod/summary.json` with `jq -e '.schemaVersion == 1 and (.stocks | type == "array" and length > 0)'`
  - `incoming/ltb-data/data/long-term-breakout-screener/prod/breakouts.json` with `jq -e '.schemaVersion == 1 and (.breakouts | type == "array")'`
- apply:
  - site: `rm -rf gh-pages/financial-data-lab/long-term-breakout-screener` then `mkdir -p ...` and copy `incoming/ltb-site/financial-data-lab/long-term-breakout-screener` there. **Do not touch NHB, shared, root landing page, old stock screener, or other data.**
  - data: `rm -rf gh-pages/data/long-term-breakout-screener/prod`, `mkdir -p gh-pages/data/long-term-breakout-screener`, copy `incoming/ltb-data/data/long-term-breakout-screener/prod` there.
- Commit/push same as existing.

### 8.3 Existing workflow changes

- `.github/workflows/nhb-residex.yml`: change cron from `0 1 * * 6` to `30 15 * * 5` (Friday 21:00 IST) per decision to shift both.
- `.github/workflows/nhb-site.yml`: no build-scope change required; it already publishes `public/` including updated Financial Data Lab landing page. `deploy.yml` `include-nhb-site` must not delete `financial-data-lab/long-term-breakout-screener` (verify existing script only deletes `nhb-residex` and old redirects; it does not remove LTB dir). If a full site artifact ever includes LTB, keep separate.
- On first rollout order: deploy LTB app (build-site/dispatch publish_site) and then run NHB Site workflow to publish landing card (or deploy landing page via NHB workflow); verify route.
- Update docs: `docs/architecture.md`, `docs/deployment.md`, `docs/adding-apps-and-data.md` with new modules, route, data path, workflow schedule/gates. Remove old stock-screener references during final cleanup.
- `.gitignore`: ensure `data/long-term-breakout-screener/test/`, `apps/long-term-breakout-screener/public/ltb-data/` (or local copied public dir) are ignored; do not ignore prod if data is published via artifact (existing prod data may be committed or produced in workflow; follow existing convention).

---

## 9. Testing & Verification Plan

### 9.1 Java tests

`pipelines/common-screener-components`:
- Query HTML fixture parsing (companies, IDs, page URL building/pagination).
- Weekly stock API fixture parse: Price/DMA/Volume including volume triple with delivery object and numeric strings; reject non-weekly/conflicting dates.
- Quarterly API fixture parse: GPM/OPM/NPM/Quarter Sales; null handling.
- Index API fixture parse (`Index Price`, label fallback), referer/query URL builder.
- EMA50: warm-up nulls, seed average, recursive values.
- Supertrend close-only: ATR warm-up, values/flip scenarios; monotonic up/down series.
- JSON mapper formatting (2 decimals, no scientific notation, nulls).
- Date/week cutoff helper.

`pipelines/long-term-breakout-screener`:
- Peak detection: strictness, equal neighbors disqualify, boundary (<5 left/right) excluded, multiple peaks.
- Breakout detection: first break only, consumption, weeksToBreak, unbroken peaks.
- Trailing exit: first close below Supertrend after entry, open trade marked to latest, gaps.
- Returns/CAGR: long-term only, closed/open, zero-day guard, negative returns.
- Durability: TTM rolling sums, prior count, strict-lower percentage, composite score, quarter join no-lookahead.
- Dual momentum: absolute percentile, relative vs benchmark, null windows, benchmark special case.
- Fixture end-to-end pipeline: fixture transport with small universe + benchmark + indices; writes temp output; assert summary/breakouts/detail contracts and counts; CLI gate tests (`--live` missing, PROD missing `--confirm-prod`).
- Dataset validator tests.

### 9.2 Frontend tests (`node --test`)

- `utils/breakoutFilters.test.js`: year multi-select, custom range override, duration/fundamentals/momentum min filters, null score handling, averages/CAGR/win-rate, empty set.
- Chart utilities tests: linear scale/ticks, date scale mapping, nearest weekly point/quarter snapping, path segmentation on nulls, peak-line segment endpoints.
- Data client validation tests if pure.
- Run `npm test` in LTB app; optionally `node --test` in common components.

### 9.3 Manual acceptance checks

- [ ] Build new app locally with test data (`npm run predev`, `npm run dev`), route loads within shell and tokens/CSS match NHB.
- [ ] Tab 1: weekly breakout rows render; long-term toggle works; expand loads detail; past breakouts table renders.
- [ ] Price chart shows price, 50W EMA, color-coded Supertrend, volume + volume EMA, momentum pane; peak horizontal line stops at entry; entry/exit markers and exit return/CAGR label visible.
- [ ] Fundamentals chart shows revenue TTM, net profit TTM, durability lines; hover in either chart moves synced crosshair and combined tooltip shows both chart summaries.
- [ ] Tab 2: year multi-select pills, custom date range, sliders update cards live; averages match computed expectations on fixture/sample data; indices absent.
- [ ] Tab 3: indices list; expand shows index price/momentum chart; no fundamentals; indices absent from Tab 1/2.
- [ ] Mobile/narrow viewport: tables scroll, charts resize, tooltip readable, touch hover works.
- [ ] Workflows: `mvn test` fixture-only; local live test mode with `--max-pages 1` writes `data/long-term-breakout-screener/test`; workflow YAML validates (`actionlint` if available); deploy paths are scoped and preserve NHB/existing files.
- [ ] Production run validation/spot-check: summary/breakouts/detail sample JSON matches contract; missing fundamentals handled; request pacing/retry logs sane.

---

## 10. Execution Plan & Checklist

> Future agents: work top-to-bottom. Tick items as completed and add notes/commit hashes in the Progress Log. Do not delete old stock-screener until Phase 8 acceptance is met.

### Phase 0 — Baseline & scaffolding
- [x] Create work branch; confirm `mvn test` baseline for existing modules and `npm run build` baseline for NHB/old app (record results).
- [x] Add `pipelines/common-screener-components/pom.xml` and `pipelines/long-term-breakout-screener/pom.xml`; register in root `pom.xml` (keep old modules).
- [x] Create app scaffolds `apps/common-screener-components/package.json` and `apps/long-term-breakout-screener/` (`index.html`, `main.jsx`, `vite.config.js`, `package.json`, `prepare-local-data.mjs`, config data URL).
- [x] Add `.gitignore` entries for test outputs/local public data.

### Phase 1 — Common Java module
- [x] Move/refactor HTTP client with pacing + retry; add unit tests.
- [x] Move/refactor query extractors + models + company attributes extractors; tests with fixtures.
- [x] Add chart parsers for weekly stock, quarterly, index responses; tests covering volume triple, weekly cadence, nulls.
- [x] Add analytics utilities EMA50, close-only Supertrend (with documented exact ATR seed), percentile helper, week-date cutoff; tests.
- [x] Add JSON mapper/writer + atomic file write helper; tests.

### Phase 2 — LTB data acquisition & CLI
- [x] Create `config/indices.json` with benchmark + initial indices (at least NIFTY 50/500, existing NHB indices as starting set); document edit format.
- [x] Implement `LtbConfig`, CLI/gates (`--live`, `--confirm-prod`, env, max pages/entities, delay, indices file, output dir).
- [x] Implement `UniverseCollector`, `StockDataCollector`, `IndexDataCollector` with failure isolation and data-quality tracking.
- [x] Add fixture transport/test fixtures and unit tests for collectors.

### Phase 3 — LTB analytics, assembly & contracts
- [x] Implement TTM/durability service + tests.
- [x] Implement dual momentum service (absolute own-history + relative vs NIFTY 500) + tests including benchmark special case.
- [x] Implement peak detection, breakout events, trailing exits, returns/CAGR + tests covering rules in §6.
- [x] Implement dataset models/DTOs and assembler; add validation (`DatasetValidator`) and JSON output service; fixture end-to-end test asserting summary/breakouts/detail schemas and counts.
- [x] Produce a real TEST-mode small run locally (`--live -e TEST --max-pages 1`) and inspect output JSON contracts/size; adjust serialization if needed.

### Phase 4 — Common frontend components
- [x] Implement common theme CSS, data client, formatting/scale/path utilities + Node tests.
- [x] Implement `SyncedChartGroup`, `ChartFrame`, `Pane`, `Series`, `Crosshair`, `ChartTooltip`, pointer/touch hook adapted from NHB patterns; tests for pure geometry utilities.
- [x] Implement reusable `ExpandableGrid`, `FilterPills`, date range inputs, `ThresholdSlider`, `StatCard`, badges, loading/error states.
- [x] Export barrel API and document usage comments.

### Phase 5 — LTB frontend app
- [x] Implement `App` shell/header/tabs with summary + breakouts loading/error states and data freshness/benchmark display.
- [x] Implement Tab 1 weekly grid, filters/sort, row expansion lazy detail loading, past breakouts table.
- [x] Implement stock price/volume/momentum SVG chart with EMA50, trend-colored Supertrend, peak continuation lines, entry/exit markers and exit return/CAGR label.
- [x] Implement fundamentals chart (revenue TTM, net profit TTM, durability lines) and synced hover/crosshair with combined tooltip across both charts.
- [x] Implement Tab 2 analysis filters (multi-year pills, custom period, duration/fundamentals/momentum thresholds) and reactive averages/CAGR cards + tests for filter utilities.
- [x] Implement Tab 3 indices list + expandable index price/momentum chart (no fundamentals); ensure excluded from Tabs 1–2.
- [x] Theme alignment with NHB/tokens, responsive/mobile tooltip and table behavior; manual acceptance checks §9.3.

### Phase 6 — Landing page, site config & docs
- [x] Add Financial Data Lab card linking new route; optional site nav entry.
- [x] Update `docs/architecture.md`, `docs/deployment.md`, `docs/adding-apps-and-data.md` with new modules/route/data/workflow/schedule.
- [x] Ensure `apps/long-term-breakout-screener/scripts/prepare-local-data.mjs` copies test dataset into ignored public folder and dev URL works.

### Phase 7 — CI/CD & workflows
- [x] Create `.github/workflows/long-term-breakout-screener.yml` (verify-pipeline, build-site, build-data with gates + jq validation, deploy call).
- [x] Update `.github/workflows/deploy.yml` with scoped `include-ltb-site` / `include-ltb-data` inputs, downloads, validations, and copy/replace logic.
- [x] Change `.github/workflows/nhb-residex.yml` cron to `30 15 * * 5`.
- [x] Verify `nhb-site.yml` does not clobber LTB app/data; rollout order documented.
- [x] Validate workflow syntax (actionlint or YAML parse) and dry-review all `gh-pages` rm/cp paths.

### Phase 8 — Cutover, cleanup & final verification
- [x] Run full verification: `mvn test` (new + remaining modules), frontend tests/build, fixture pipeline, manual live TEST run, production-like local validation.
- [ ] Deploy LTB app and landing page to Pages when approved; verify live route, assets, data files, and no regression to NHB.
- [ ] Enable/verify scheduled workflow behavior and `PAGES_DEPLOYMENT_ENABLED` expectations.
- [x] Remove old `pipelines/stock-screener` from root pom and delete module; delete `apps/stock-screener` and old `data/stock-screener`; remove `.github/workflows/stock-screener.yml.disabled`; remove old route/assets references from docs/deploy script if safe.
- [x] Update README/docs to final module list and schedules; final `git status`/diff review.

---

## 11. Progress Log

Future agents: append entries `YYYY-MM-DD | Phase/Item | Status/notes/commit`.

| Date | Phase / Item | Notes / Commit |
|------|--------------|----------------|
| 2026-12-17 | LLD authored | Decisions captured from Q&A; ready for implementation |
| 2026-12-17 | Phase 0 — baseline | Branch `feature/long-term-breakout-screener` created from `fcb25b0dd`. Baselines passed: old `apps/stock-screener` `npm run build`; NHB `npm test` (11 passed) and `npm run build`; `mvn -B -pl pipelines/nhb-residex test`; `mvn -B -pl pipelines/stock-screener test` (live test scrape ran successfully). |
| 2026-12-17 | Phase 0 — scaffolding | Added Maven POMs for `common-screener-components` and `long-term-breakout-screener-pipeline`, registered in root `pom.xml`; created `apps/common-screener-components` and `apps/long-term-breakout-screener` scaffolds with Vite alias/base config, data URL config, and local-data prep script; updated `.gitignore`. Verified `mvn -B -pl pipelines/common-screener-components,pipelines/long-term-breakout-screener -am test` build success, LTB `npm install` + `npm run build` success, both frontend `npm test` zero-test pass (tests added in later phases). Committed as `524614307`; `.vscode/settings.json` is untracked/unrelated and left untouched. |
| 2026-12-17 | Phase 1 — common Java module | Implemented `com.chirag.screener.common`: `HttpClientUtil` (pacing, retry/backoff/jitter, MockWebServer tests), `PipelineEnvironment`/`PipelineExecutionContext`, models (`ScreenerEntityRef`, `IndexDefinition`, `WeeklyPricePoint`, `IndexWeeklyPoint`, `QuarterlyResult`, `CompanyAttributes`), query/company extractors with HTML fixtures, chart parsers (weekly stock, quarterly, index) with cadence/conflict/null tests, analytics (`EmaCalculator`, `WilderAtrCalculator`, `SupertrendCalculator`, `PercentileCalculator`, `WeekDates`), JSON `ScreenerObjectMapperFactory` + atomic `JsonFileWriter`. Verified `mvn -B -pl pipelines/common-screener-components,pipelines/long-term-breakout-screener -am test`: 37 tests, 0 failures. Committed as `fcce4273e`. |
| 2026-12-18 | Phase 2 — LTB data acquisition & CLI | Added `config/indices.json` (NIFTY 50/500, MIDCAP 150, SMALLCAP 250; benchmark `nifty-500`) and `config/README.md`; implemented `LtbConfig` constants/CLI gates and `IndicesConfigLoader`; added `HttpTransport` interface in common; implemented `FixtureHttpTransport`, `DataQuality`, `StockData`, `IndexData`, `UniverseCollector` (numeric ID sort, max pages/entities), `StockDataCollector` (attributes/weekly/quarterly failure isolation), `IndexDataCollector` (mandatory benchmark, skippable non-benchmark failures), and CLI-orchestrated `LongTermBreakoutApplication`; added 12 fixture files and unit tests for CLI/config/transport/collectors/application. Verified `mvn -B -pl pipelines/common-screener-components,pipelines/long-term-breakout-screener -am test`: 69 tests (37 common + 32 LTB), 0 failures. Committed as `d2b63878f`. |
| 2026-12-18 | Phase 3 — LTB analytics, assembly & contracts | Implemented `DurabilityService` (TTM/durability/composite/no-lookahead join), `IndicatorService` (EMA50 price/volume, close-only Supertrend, dual momentum vs NIFTY 500 with benchmark special case), `PeakBreakoutAnalyzer` (strict peaks, first-break consumption, trailing exits, long-term returns/CAGR), output DTOs, `DatasetAssembler`, `DatasetValidator`, `LtbJsonOutputService` (atomic writes + stale detail cleanup), and CLI integration with injectable clock. Expanded fixtures to 140 weeks / 12 quarters covering long-term closed/open + non-long-term events. Verified fixture end-to-end schemas/counts and 38 common + 54 LTB tests pass. Live TEST smoke (`--live -e TEST --max-pages 1`): 23 stocks analyzed, 2 skipped for sub-weekly consecutive dates, 4 this-week breakouts, 226 long-term events, 29 files (~3.36 MB), validator passed. Fixed stock chart parser to accept live responses without `meta.is_weekly` when cadence is verifiable. Note: local/workflow run must use `mvn -B -pl pipelines/long-term-breakout-screener -am install -DskipTests` then `mvn -B -pl pipelines/long-term-breakout-screener exec:java ...` because `exec:java` on `-am` runs on parent/common. Committed as `daad0a88a`. |
| 2026-12-18 | Phase 4 — Common frontend components | Implemented `apps/common-screener-components/src`: theme-aligned `common-screener.css` using `--fdl-*` tokens, `createDataClient` with URL joining/abort/error/validation/detail cache, pure `scales`/`paths`/`format`/`colors`/`tooltipPosition`/`pointerUtils`/`filterHelpers`, custom SVG `SyncedChartGroup`/`ChartFrame`/`Pane`/`Series`/`Crosshair`/`ChartTooltip` with mouse+touch pointer hook, and reusable `ExpandableGrid`/`FilterPills`/`RangePills`/`DateRangeInputs`/`ThresholdSlider`/`StatCard`/`StatusBadge`/loading/error/empty states; exported barrel API with usage comments. Verified 22 Node tests pass, all 28 JS/JSX files parse via esbuild, and SSR smoke renders grid/filter/chart primitives without runtime errors. Committed as `96f768769`. |
| 2026-12-18 | Phase 5 - LTB frontend app | Implemented app shell/header/tabs, summary/breakouts loading+error+retry, theme-aligned App.css and shared CSS; Tab 1 weekly grid with long-term toggle, company search, sortable columns, lazy detail loading and past-breakout tables; custom SVG stock price/volume/momentum chart (EMA50, Supertrend trend runs, peak continuation lines to first break, entry/exit markers, exit return/CAGR labels) and fundamentals chart (TTM bars + durability/composite lines) in one SyncedChartGroup with combined tooltip; Tab 2 analysis filters (year pills, custom date range validation, duration/fundamentals/momentum sliders, reactive averages/CAGR cards); Tab 3 indices list and expandable price/momentum chart excluding return/CAGR columns, labels and fundamentals/volume tooltips; added pure utilities/tests for filters, detail validation/client cache, detail parsing/trend runs/breakout matches, chart layout, formatting. Common updates: triangle markers, disabled pills, sticky full-width expanded-row content/cqw sizing, guarded pointer capture. Verified Node tests (22 common + 13 LTB), Vite build (78 modules), SSR render smoke, and Chrome CDP desktop/mobile checks against live TEST data (no console/runtime errors; combined stock tooltip; analysis 226 -> year 2026 9 -> All 226; indices 53 past rows, 1 chart, no return/CAGR/fundamentals/volume; 390px viewport scrollWidth=390, chart resizes to 326px, touch tooltip fits viewport). Committed as 90ec5c3d9. |
| 2026-12-18 | Phase 6 - Landing page, site config & docs | Added Financial Data Lab landing card linking `/financial-data-lab/long-term-breakout-screener/`, added Long-Term Breakout Screener entry to `shared/config/site.js`, and rewrote `docs/architecture.md`, `docs/deployment.md`, `docs/adding-apps-and-data.md` for the new modules, route, data paths, workflows, Friday 21:00 IST schedule, gates, and two-step live command. Confirmed `prepare-local-data.mjs` copies the ignored dataset into the ignored app public folder for dev. Committed as `b3e5133fc`. |
| 2026-12-18 | Phase 7 - CI/CD & workflows | Created `.github/workflows/long-term-breakout-screener.yml` with Friday `30 15 * * 5` cron, push paths, dispatch `publish`/`publish_site` inputs, `verify_pipeline`/`build_site`/`build_data`/`deploy` jobs, fixture tests, Node build, live PROD `--confirm-prod` collection + `jq` validation, and `contents: write` only on deploy. Added `include-ltb-site`/`include-ltb-data` download, validation, and copy/replace paths to `deploy.yml`; updated callers; changed `nhb-residex.yml` cron to `30 15 * * 5`; verified `nhb-site.yml` preserves the LTB app/data paths and documented rollout order. Validated all workflow YAML with `js-yaml`, reviewed all `gh-pages` rm/cp paths, verified production-base Vite build embeds the LTB route/data URL, and later removed obsolete `include-site`/`include-data` branches in Phase 8. Committed as `f92dfb95d`. |
| 2026-12-18 | Phase 8 - Cleanup & final verification | Full verification passed: root `mvn -B test` fixture-only 114 tests (38 common + 54 LTB + 22 NHB); common `npm test` 22; LTB `npm test` 13 + build; NHB `npm test` 11 + build; LTB fixture pipeline and live TEST pipeline (`--live -e TEST --max-pages 1`: 23 stocks, 4 indices, 226 long-term breakouts, 29 files) passed with validator; production-like Vite build and JSON/artifact path checks passed; all workflow YAML parsed. Removed legacy `pipelines/stock-screener`, `apps/stock-screener`, `data/stock-screener`, `.github/workflows/stock-screener.yml.disabled`, root pom module, legacy `.gitignore` entries, and obsolete `include-site`/`include-data` deploy logic/inputs; updated legacy redirect pages to the new LTB route; rewrote README, cleaned architecture/deployment/adding-apps docs, and marked older restructure docs historical (pre-existing `.github/modernize` plans remain historical records). Also fixed mobile expanded-row width and guarded pointer capture, verified via touch-emulated browser smoke. Committed as `63fcdd5db`. Pending owner/GitHub approval and remote access: deploy LTB app/landing page to Pages and verify live routes/data/no NHB regression; enable/verify scheduled workflow behavior and `PAGES_DEPLOYMENT_ENABLED` expectations. |
