# Architecture

This repository contains a static personal website and independently built
financial analytics apps. The planned canonical host is
`https://chiragjraval.github.io/`; the current project-site deployment remains
in place until the manual rename and cutover are approved.

```text
public/                                      Personal home and Financial Data Lab pages
shared/config/site.js                        Site identity, navigation, and route registry
shared/ui/site-shell.js                      Framework-neutral navigation shell
shared/theme/tokens.css                      Shared colors, typography, and content styles
apps/common-screener-components/             Shared React components and SVG chart primitives
apps/long-term-breakout-screener/            React/Vite app; selects one static JSON source
  reads data/long-term-breakout-screener/prod/          Java/Screener dataset
  reads `/data/long-term-breakout-screener/prod/` canonical strategy dataset (Python/YFinance pipeline)
pipelines/long-term-breakout-screener/       Java/Maven collector and analyzer
pipelines/long-term-breakout-screener/  Python LTB strategy pipeline
(removed; shared pipeline code lives per pipeline)/        Java library shared by Java pipelines
apps/nhb-residex-comparison/                 React/Vite NHB and NIFTY comparison app
data/nhb-residex/{test,dev,prod}/            City and weekly benchmark JSON
pipelines/nhb-residex/                       Java collection and normalization
```

## Responsibilities

- **Personal site:** `public/` provides the home page, the Financial Data Lab
  landing page, and legacy-route transition pages. The Financial Data Lab page
  links to `/financial-data-lab/long-term-breakout-screener/` and
  `/financial-data-lab/nhb-residex/`.
- **Shared shell:** `shared/ui/site-shell.js` provides the accessible,
  responsive left navigation to both static pages and React apps.
  `shared/config/site.js` is the route registry; `shared/theme/tokens.css`
  defines shared colors, typography, compact spacing, and page-card styles.
- **Applications:** `apps/long-term-breakout-screener/` owns its React
  components, custom SVG charts, npm dependencies, and Vite build. Its route is
  `/financial-data-lab/long-term-breakout-screener/`. The NHB comparison app is
  independently built from `apps/nhb-residex-comparison/` and lives at
  `/financial-data-lab/nhb-residex/`.
- **Shared frontend components:** `apps/common-screener-components/` is a
  source-only React library providing the `--fdl-*` theme CSS, data client,
  formatting/scales/path helpers, synced custom SVG chart primitives
  (`SyncedChartGroup`, `ChartFrame`, `Pane`, `Series`, `Crosshair`,
  `ChartTooltip`) with quick range presets and a dual-handle custom range
  slider, and reusable grid/filter/stat/status components. It is not
  independently deployed; apps consume it through a Vite source alias.
- **Pipelines and data:** `(removed; shared pipeline code lives per pipeline)/` is a Maven
  library aggregator module used by screener collectors. It provides HTTP
  pacing and retry, Screener query/chart/attribute extractors, EMA/percentile
  utilities, and JSON mapper/atomic writer helpers.
  `pipelines/long-term-breakout-screener/` is an executable Maven app that
  collects the configured universe and indices (`config/indices.json`),
  computes weekly peaks, 2% breakouts that close above the 50-week EMA, trailing
  50-week EMA exits, returns for all breakout events, ATH classification,
  dual momentum, and sequential TTM fundamental durability, then writes static
  JSON under `data/long-term-breakout-screener/{test,prod}`. Pipelines do not
  commit or publish data.
  `pipelines/long-term-breakout-screener/` is an independent Python
  pipeline that retains Screener for the universe, fundamentals, and indices,
  and uses yfinance for stock daily OHLCV. It selects one exchange's history
  per stock (the candidate with the longer usable history); it does not combine
  NSE and BSE volume. Its daily bars are adjusted before weekly aggregation:
  split corrections apply consistently to OHLC and inversely to volume, while
  configured corporate-action overrides can specify a separate volume factor.
  Screener company-profile requests use a separate, slower pacing/cooldown
  policy to reduce rate limiting.
  It writes the parallel dataset under
  `data/long-term-breakout-screener/yfinance/{test,prod}`. The two LTB pipelines
  do not overwrite each other's data. `pipelines/nhb-residex/` independently
  collects and normalizes NHB city and benchmark series.
- **Deployment:** `.github/workflows/nhb-site.yml` builds the static site and
  NHB app, while `.github/workflows/deploy.yml` overlays only selected paths
  onto `gh-pages`. `.github/workflows/long-term-breakout-screener.yml` builds
  and publishes the LTB app and/or production data using `include-ltb-site` and
  `include-ltb-data` scopes. `.github/workflows/nhb-residex.yml` publishes NHB
  production data only.

## Data interface

The Java/Screener source reads schema version 3 JSON:

- `summary.json`: dataset metadata (`schemaVersion`, `asOfWeek`, `generatedAt`,
  `benchmark`, and `weeklyDates` covering all calendar weeks), analyzed stocks
  with latest price/momentum/fundamentals/status, this-week/long-term counts,
  and configured indices. Stock and index entries include valid
  `screenerCompanyLink` URLs.
- `breakouts.json`: all stock breakout events (long-term and short-term;
  indices excluded), with `weeksToBreak`, `isLongTerm`, `isAth`, `status`,
  exit/hold fields, `returnPct`, `momentumScore`, `fundamentalsScore`, and
  durability metrics; CAGR fields are not published. Same-date, same-price
  breakout events are deduplicated per entity. Events are sorted by
  `breakoutDate` descending, `weeksToBreak` descending, then `eventId`, for the
  Weekly Breakouts and Analysis tabs.
- `details/stocks/<screenerCompanyId>.json` and
  `details/indices/<indexId>.json`: columnar weekly price/EMA50/volume/momentum
  and quarterly fundamental series, peaks, and breakout summaries for lazy
  row-expansion charts in the Java dataset.

The parallel YFinance source publishes schema version 4 documents. The
frontend accepts both schema version 3 and version 4 so a new frontend remains
compatible while the production dataset is rolling out. YFinance adds
source/adjustment metadata, OHLC columns, daily files at
`daily/stocks/<screenerCompanyId>.json`, and additive weekly/daily indicator
columns `ema50High`, `ema50Low`, `supertrend`, and `supertrendDirection`
(`ema50` remains the close EMA compatibility alias). Stock detail and daily
documents include `indicatorMetadata` with EMA period 50, Supertrend ATR
period 10, multiplier 3.0, and direction values `UP`/`DOWN`. Warm-up and
non-finite indicator values are published as `null`. Weekly peaks use weekly
highs, breakouts require a weekly close strictly above the peak high with the
existing 2% buffer and confirmation above weekly Supertrend (or close EMA50
for close-only indices), and open trades exit on the first weekly close below
weekly Supertrend. YFinance uses `auto_adjust=False`; split adjustments are
applied only when supported by Yahoo action metadata or corroborating Screener
weekly prices, and explicit verified overrides are recorded for audit.
Dividend-adjusted `Adj Close` is not used to adjust published OHLC. Its weekly
stock bars use first open, maximum high, minimum low, last close, and summed
volume from the selected exchange series. Indices remain Screener-sourced and
close-only. The frontend source toggle defaults to YFinance (OHLC); the
Screener dataset remains available as the alternate source.

Stock and index detail rows load on demand through the common data client;
the summary and breakouts payloads are validated before rendering. Indices are
shown in their own tab and are excluded from Weekly Breakouts, Analysis, and
return summaries.

## Long-Term Breakout Screener interface

The app has four tabs: Weekly Breakouts, Breakout Analysis, Stocks, and Indices.
A shared controls panel above the tabs persists its state in `localStorage`:

- **Presets:** `All`, `Chirag's Screener` (default: ATH + Long-Term + 50 weeks
  with momentum and fundamentals thresholds at `0`), and `Chirag's Filter` (ATH
  + Long-Term + 50 weeks, momentum `>= 90`, fundamentals `>= 70`). Any
  non-matching custom state is marked `Custom`.
- **Filter groups:** Type (`All`, `ATH`, `Non-ATH`), Breakout Duration (`All`,
  `Long-Term`, `Short-Term` plus a minimum-weeks slider), Momentum and
  Fundamentals (`All`, `Medium >= 70`, `High >= 90` plus custom sliders).
- **Price chart scale:** `Logarithmic` (default) or `Linear`, plus a shared
  filter reset action.

Shared filters apply to Weekly Breakouts, Breakout Analysis, and expanded
stock/index detail charts and tables; Stocks and Indices directory lists remain
complete. Weekly Breakouts provides pills for the latest 12 calendar weeks and
an earlier-weeks dropdown driven by `summary.weeklyDates`. The top-bar Menu
control toggles the desktop left navigation (persisted in local storage) and
opens the mobile drawer.

Expanded stock/index charts provide quick range pills (`1Y`, `3Y`, `5Y`, `10Y`,
`All`) alongside the dual-handle custom slider. The default range is the last 5
years or the full available history when shorter; `Reset range` returns to
`All`. Breakout markers and detail tables follow the shared filters; broken-peak
connectors follow visible breakout events, while unbroken peaks remain as
context.

Expanded YFinance stock charts also provide persisted duration (`Weekly`
default or `Daily`), style (`Simple candles`, `Volume candles` default, or
`Close line`), and indicator visibility controls for Supertrend and the 50
high/close/low EMAs. Supertrend uses green for up-trend segments and red for
down-trend segments; EMA 50 high is orange, EMA 50 close is blue, and EMA 50
low is green. Volume candles retain standard OHLC bodies and wicks while body
width scales monotonically with visible-candle volume. Legacy schema version 3
or close-only documents without OHLC/indicator fields fall back to a close-line
chart with unavailable choices disabled.

Breakout Analysis combines year pills and compact `From`/`To` date inputs in one
row; a custom date range overrides the year pills. A compact totals line
precedes four vertically stacked charts sharing one time axis over the full
selected analysis range:

1. Yearly stacked ATH and Non-ATH breakout counts (ATH bottom, Non-ATH top).
2. Yearly average breakout return versus NIFTY 500 calendar-year return.
3. Yearly win rate.
4. Weekly open trades as a line/area chart.

Open trades count from breakout week through exit week inclusive. NIFTY 500
calendar-year returns are derived on demand from the matching benchmark index
detail (`summary.benchmark.id` matched against `summary.indices`). The
comparison is labeled indicative, omits years without a prior-year benchmark
close, and hides the benchmark line with a notice when the detail is unavailable.

Development uses `apps/long-term-breakout-screener/scripts/prepare-local-data.mjs`
(also run by `npm run predev`) to copy the ignored TEST dataset into
`apps/long-term-breakout-screener/public/ltb-data/test/`. Production builds use
`/data/long-term-breakout-screener/prod/`. Test data is never included in the
frontend build or a deployment artifact.

The NHB app reads `manifest.json`, one selected city series, and one selected
benchmark series. It matches each city quarter to the latest weekly benchmark
date on or before that quarter end. Its relative chart plots the raw NHB
weighted composite price divided by the matched index-point value.

## Build boundaries

- Java/Maven pipeline modules are retired from active builds. Active pipeline
  tests are Python fixture tests (`pipelines/yfinance-screener-data`,
  `pipelines/long-term-breakout-screener`, `pipelines/nhb-residex`).
- New pipeline live runs use two steps because `exec:java` with `-am` executes
  on parent/common modules: first
  `mvn -B -pl pipelines/long-term-breakout-screener -am install -DskipTests`,
  then
  `mvn -B -pl pipelines/long-term-breakout-screener exec:java -Dexec.args="..."`.
  Live source requests require `--live`; production additionally requires
  `-e PROD --confirm-prod`.
- `npm test` / `npm run build` in `apps/long-term-breakout-screener` run the
  frontend independently; `npm test` in `apps/common-screener-components` runs
  pure shared-module tests. Neither test command requires a browser.
- `python -m pytest -q pipelines/nhb-residex/tests` runs fixture-only NHB
  tests. The Python NHB pipeline reads approved index benchmarks from a
  validated shared `yfinance-screener-data` dataset (`--shared-data-dir`) and
  uses NHB fixtures by default; `--live` is required for source requests, and
  production additionally requires `-e PROD --confirm-prod`.
- `apps/nhb-residex-comparison` is independently tested and built; local
  development copies generated test data into its ignored public directory.
- Scheduled data workflows refresh data without rebuilding the frontend;
  `deploy.yml` overlays only explicitly requested paths.
- The Maven root is retained only for historical context; active pipeline/frontend lifecycles are run per project.



