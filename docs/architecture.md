# Architecture

This repository contains a static personal website and independently built
financial analytics apps. The planned canonical host is
`https://chiragjraval.github.io/`; the current project-site deployment remains
in place until the manual rename and cutover are approved.

```text
public/                                Personal home and Financial Data Lab pages
shared/config/site.js                  Site identity, navigation, and route registry
shared/ui/site-shell.js                Framework-neutral navigation shell
shared/theme/tokens.css                Shared colors, typography, and content styles
apps/common-screener-components/       Source-only shared React components and SVG chart primitives
apps/long-term-breakout-screener/      React/Vite long-term breakout screener interface
  |                                    Fetches static JSON; no application backend
data/long-term-breakout-screener/{test,prod}
  ^                                    Weekly summary, stock breakouts, and detail JSON
pipelines/long-term-breakout-screener/ Java 25 / Maven executable collector and analyzer
  |
pipelines/common-screener-components/  Java library shared by screener pipelines
  |                                    HTTP pacing/retry, Screener parsers, indicators, JSON I/O
apps/nhb-residex-comparison/           React/Vite NHB and NIFTY comparison interface
  |                                    Fetches static JSON; no application backend
data/nhb-residex/{test,dev,prod}       City and weekly benchmark JSON
pipelines/nhb-residex/                 Java 25 / Maven collection and normalization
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
  `ChartTooltip`), and reusable grid/filter/stat/status components. It is not
  independently deployed; apps consume it through a Vite source alias.
- **Pipelines and data:** `pipelines/common-screener-components/` is a Maven
  library aggregator module used by screener collectors. It provides HTTP
  pacing and retry, Screener query/chart/attribute extractors, EMA/percentile
  utilities, and JSON mapper/atomic writer helpers.
  `pipelines/long-term-breakout-screener/` is an executable Maven app that
  collects the configured universe and indices (`config/indices.json`),
  computes weekly peaks, 2% breakouts that close above the 50-week EMA, trailing
  50-week EMA exits, returns for all breakout events, ATH classification,
  dual momentum, and sequential TTM fundamental durability, then writes static
  JSON under `data/long-term-breakout-screener/{test,prod}`. Pipelines do not
  commit or publish data. `pipelines/nhb-residex/` independently collects and
  normalizes NHB city and benchmark series.
- **Deployment:** `.github/workflows/nhb-site.yml` builds the static site and
  NHB app, while `.github/workflows/deploy.yml` overlays only selected paths
  onto `gh-pages`. `.github/workflows/long-term-breakout-screener.yml` builds
  and publishes the LTB app and/or production data using `include-ltb-site` and
  `include-ltb-data` scopes. `.github/workflows/nhb-residex.yml` publishes NHB
  production data only.

## Data interface

The Long-Term Breakout Screener reads schema version 3 JSON:

- `summary.json`: dataset metadata (`schemaVersion`, `asOfWeek`, `generatedAt`,
  `benchmark`, and `weeklyDates` covering all calendar weeks), analyzed stocks
  with latest price/momentum/fundamentals/status and this-week/long-term
  counts, and configured indices.
- `breakouts.json`: all stock breakout events (long-term and short-term;
  indices excluded), with `isLongTerm`, `isAth`, `holdWeeks`, and `returnPct`.
  Same-date, same-price breakout events are deduplicated per entity. Events are
  sorted by `breakoutDate` descending,
  `weeksToBreak` descending, then `eventId`, for the Weekly Breakouts and
  Analysis tabs.
- `details/stocks/<screenerCompanyId>.json` and
  `details/indices/<indexId>.json`: columnar weekly price/EMA50/volume/momentum
  and quarterly fundamental series, peaks, and breakout summaries for lazy
  row-expansion charts. Only those weekly columns are produced.

Stock and index detail rows load on demand through the common data client;
the summary and breakouts payloads are validated before rendering. Indices are
shown in their own tab and are excluded from Weekly Breakouts, Analysis, and
return summaries. A shared top-bar Menu control toggles the desktop left
navigation (persisted in local storage) and opens the mobile drawer; the price
chart scale defaults to logarithmic with a persisted linear toggle.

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

- `mvn test` runs fixture-only tests for all Maven modules (`common-screener-components`,
  `long-term-breakout-screener`, and `nhb-residex`) without live network
  requests. The targeted screener test command is
  `mvn -B -pl pipelines/common-screener-components,pipelines/long-term-breakout-screener -am test`.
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
- `mvn -pl pipelines/nhb-residex test` runs fixture-only tests. Running the
  NHB pipeline uses synthetic fixtures by default; `--live` is required for
  source requests, and production additionally requires `--confirm-prod`.
- `apps/nhb-residex-comparison` is independently tested and built; local
  development copies generated test data into its ignored public directory.
- Scheduled data workflows refresh data without rebuilding the frontend;
  `deploy.yml` overlays only explicitly requested paths.
- The Maven root is an aggregator, not the owner of the frontend lifecycle.
