# Deployment

The target is a GitHub Pages user site at
`https://chiragjraval.github.io/`. Its routes after the approved repository
rename and cutover are:

| Content | Published path |
|---|---|
| Personal home | `/` |
| Financial Data Lab | `/financial-data-lab/` |
| Long-Term Breakout Screener | `/financial-data-lab/long-term-breakout-screener/` |
| NHB Residex Comparison | `/financial-data-lab/nhb-residex/` |
| Long-Term Breakout production data | `/data/long-term-breakout-screener/prod/` |
| Long-Term Breakout yfinance production data | `/data/long-term-breakout-screener/yfinance/prod/` |
| NHB and NIFTY production data | `/data/nhb-residex/prod/` |

Until cutover, the live site remains at
`https://chiragjraval.github.io/daily_custom_stock_screener/`. The repository
rename and first publication are manual, approval-gated actions; do not infer
that a source change has moved the live site.

## Workflows

[`nhb-site.yml`](../.github/workflows/nhb-site.yml) builds the static site and
the NHB Residex app. It runs on pushes to `main` that change `public/`,
`shared/`, or `apps/nhb-residex-comparison/`, and supports manual dispatch.
Push-triggered deployment requires `PAGES_DEPLOYMENT_ENABLED=true`; a manual
dispatch deploys without that gate.

- The workflow publishes the home page, Financial Data Lab landing page
  (including the Long-Term Breakout Screener card), NHB Residex app, shared
  assets, and legacy redirect pages. It does not rebuild the LTB app or
  overwrite existing `gh-pages` app/data directories. In particular,
  `include-nhb-site` replaces only the static site and NHB app paths (plus
  transition redirect pages) and does not remove
  `/financial-data-lab/long-term-breakout-screener/`.
- [`deploy.yml`](../.github/workflows/deploy.yml) downloads the requested
  artifacts and overlays only the selected `gh-pages` paths. It preserves
  unrelated content and serializes branch updates. Scoped inputs
  `include-ltb-site`, `include-ltb-data`, and `include-ltb-yfinance-data`
  replace only `/financial-data-lab/long-term-breakout-screener/`,
  `/data/long-term-breakout-screener/prod/`, and
  `/data/long-term-breakout-screener/yfinance/prod/` respectively.

[`long-term-breakout-screener.yml`](../.github/workflows/long-term-breakout-screener.yml)
is the dedicated workflow for the app and dataset:

- It validates the Java library/pipeline with fixture-only tests
  (`mvn -B -pl pipelines/common-screener-components,pipelines/long-term-breakout-screener -am test`),
  builds the app with Node 24 (`npm ci`, `npm test`, `npm run build` for base
  `/financial-data-lab/long-term-breakout-screener/`), and runs production
  collection only when scheduled with `PAGES_DEPLOYMENT_ENABLED=true` or
  manually dispatched with `publish=true`.
- The production collection uses
  `--live -e PROD --confirm-prod`, validates schema version 3
  `summary.json` and `breakouts.json` with `jq`, and checks that detail JSON
  files exist before uploading artifacts.
- Its deploy job receives `contents: write` only there, calls `deploy.yml`
  with the LTB-specific inputs, and never deletes NHB, shared landing, or
  unrelated data paths.
- Manual dispatch supports `publish` (production data scrape and deployment)
  and `publish_site` (build and deploy the app only). Push-triggered site
  deployment and scheduled collection require `PAGES_DEPLOYMENT_ENABLED=true`.
- The workflow is scheduled Friday 21:00 IST (`30 15 * * 5` UTC) and uses the
  same live/confirm-prod safety gates as the other data workflows.

[`long-term-breakout-screener-yfinance.yml`](../.github/workflows/long-term-breakout-screener-yfinance.yml)
is the parallel yfinance-backed workflow. It leaves the Java LTB workflow and
existing `/data/long-term-breakout-screener/prod/` path untouched:

- It validates the Python pipeline with fixture-only `pytest`, builds the app
  with both Screener and YFinance data-source URLs, and publishes only the new
  `/data/long-term-breakout-screener/yfinance/prod/` dataset when scheduled
  (`45 15 * * 5` UTC) with `PAGES_DEPLOYMENT_ENABLED=true` or manually
  dispatched with `publish=true`. Both the workflow artifact check and
  `deploy.yml` require schema version 4 `summary.json`/`breakouts.json`,
  schema version 4 stock details with the additive Supertrend/HLC EMA columns
  and `indicatorMetadata`, and schema version 4 daily documents with the full
  11-column contract before replacing production data. The Java/Screener
  workflow and its schema version 3 validation remain unchanged.
- Manual dispatch supports `publish`, `publish_site`, `retry_failed` (restores
  the published production dataset from `gh-pages` and runs
  `--live -e PROD --confirm-prod --retry-failed`), and `test_mode` (fixture
  full + retry-failed smoke with uploaded test artifacts and no deployment).
- After a live run, the workflow uploads validation/unresolved-mapping reports
  and silently commits only allowed mapping status/failure metadata changes
  with the message `Update yfinance mapping status [skip ci]`. The mapping file
  is excluded from the workflow's push paths, and the commit never includes
  symbol guesses or unrelated files.
- Live runs also restore the existing `/data/long-term-breakout-screener/prod/`
  Java dataset from `gh-pages` when available and write
  `artifact/reports/parity-report.json` using
  `python -m ltb_yfinance.parity`. The report accepts legacy schema version 3
  or 4 production documents as the old baseline and requires the new dataset to
  use schema version 4. It distinguishes documented additive fields (OHLC
  columns, daily files, Supertrend and HLC EMA columns, indicator metadata,
  source/adjustment metadata, and mapping/override audit metadata) from
  unexpected structural differences, reports
  universe/price/fundamental/breakout/mapping/override diagnostics, and treats
  weekly row-count/latest-date differences as value diagnostics rather than
  contract failures. It exits non-zero only for unexpected contract
  differences. If the old production dataset is unavailable, the workflow
  uploads `artifact/reports/parity-report-unavailable.json` instead of failing.
- The app build accepts `VITE_LTB_YFINANCE_DATA_BASE_URL` and the repository
  Actions variable `LTB_YFINANCE_SOURCE_TOGGLE_ENABLED` (default `true` during
  the controlled rollout). YFinance is the default source and appears before
  Screener in the source toggle; existing saved source selections are preserved.
  Setting the variable to `false` hides the source toggle but does not change
  the default source. Both the yfinance workflow and the existing LTB workflow
  build the shared app with both data-source URLs and this toggle flag.
- The yfinance workflow is scheduled Friday 21:15 IST (`45 15 * * 5` UTC),
  separately from the Java LTB workflow's Friday 21:00 IST schedule.

### YFinance schema version 4 controlled rollout

The frontend accepts schema versions 3 and 4, so the compatible rollout order
is frontend first, then dataset verification, then data publication. Old
schema version 3 YFinance detail and daily documents remain readable during the
rollout window; missing OHLC/indicator fields fall back to close-line rendering
with unavailable indicator choices disabled. Existing production data remains
untouched until validation succeeds.

1. Preserve representative schema version 3 production/test detail and daily
   documents until the new validators are approved, and keep the compatibility
   fixture coverage for old documents. Confirm the new frontend tests pass with
   both schema versions.
2. Push the frontend/workflow changes. The new app build (which reads both
   schema 3 and schema 4) and the updated workflow validators are published
   before any schema version 4 dataset replaces production. The Java/Screener
   dataset and workflow remain on schema version 3.
3. Dispatch `long-term-breakout-screener-yfinance.yml` with `test_mode=true`
   to run the fixture full + retry-failed pipeline smoke and upload the test
   artifact/report set without deployment. Confirm the schema version 4
   artifact checks and parity tests pass.
4. Dispatch `long-term-breakout-screener-yfinance.yml` with `publish=true` to
   collect and publish `/data/long-term-breakout-screener/yfinance/prod/` and
   deploy the site. When the site build and dataset both succeed, `deploy.yml`
   applies `include-ltb-site` and `include-ltb-yfinance-data` in one `gh-pages`
   commit; if the compatible frontend was already published, the data update
   remains readable. Confirm schema version 4 validation succeeds, the mapping
   status commit is only metadata, and `artifact/reports/parity-report.json` is
   uploaded.
5. Spot-check production: verify the site defaults to **YFinance (OHLC)**,
   weekly peaks/breakouts/returns, daily/weekly Supertrend and HLC EMAs, chart
   duration/style/indicator controls and required colors, and tooltips. Switch
   to **Screener** to confirm the original close-only schema version 3 dataset
   still works and the source toggle preserves saved selections. A positive
   mapping failure rate should show the warning banner, and the **About data
   sources, adjustments and mapping** panel should explain source, adjustment,
   demerger override, and retry behavior.
6. Monitor scheduled runs and `Update yfinance mapping status [skip ci]`
   commits. After offline mapping fixes, dispatch `retry_failed=true` to rerun
   only failed/unresolved entries and merge them into the existing schema
   version 4 dataset.
7. Rollback: because the previous frontend only accepts schema version 3,
   restore the prior frontend and YFinance dataset together (or restore the
   prior `gh-pages` commit) if a rollback is required. The Java Screener
   production data path remains available and is not modified by YFinance
   publication; hiding the source toggle alone does not roll back the schema or
   switch the default away from YFinance.

[`nhb-residex.yml`](../.github/workflows/nhb-residex.yml) collects and
publishes all-city NHB production data. It runs on the Friday 21:00 IST
schedule (`30 15 * * 5` UTC) and on manual dispatch with `publish=true`. It
requires `PAGES_DEPLOYMENT_ENABLED=true`, `--live -e PROD --confirm-prod`, and
`jq` validation of the manifest before publication. The NHB workflow builds no
frontend and overlays only `/data/nhb-residex/prod/`.

## First user-site rollout checklist

Do not rename the repository or publish the new routes until local parity
checks are complete and the repository owner approves the cutover.

1. Confirm the repository name `chiragjraval.github.io` is available and
   rename this repository in **Settings → General → Repository name**.
2. Confirm GitHub Pages publishes from the `gh-pages` branch at its root.
   Confirm Actions can write repository contents and branch protection permits
   the publisher.
3. Update the local `origin` URL after the rename if needed.
4. Dispatch the Long-Term Breakout Screener workflow with `publish_site=true`
   (and production data publication when approved) to deploy the app and
   data under their scoped paths. Then dispatch the **NHB Site** workflow (or
   publish the landing page via the NHB site path) to publish the updated
   Financial Data Lab page with the new card. Verify the home page, landing
   page, `/financial-data-lab/long-term-breakout-screener/`, and NHB route.
5. If automatic push-triggered publishing or scheduled data collection is
   desired, set the Actions variable `PAGES_DEPLOYMENT_ENABLED=true`. This
   enables push-triggered site publishing and scheduled data workflows; it
   does not itself trigger a run or schedule data collection.

If GitHub settings or a workflow run cannot be verified locally, verify them
in GitHub before enabling the variable. Do not run a local production scrape as
a substitute. Legacy `/stock-screeners/` and
`/daily_custom_stock_screener/stock-screeners/` URLs redirect to the new LTB
route; direct links to former stock-screener data paths are not duplicated.
