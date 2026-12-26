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
  dispatched with `publish=true`.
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
  `python -m ltb_yfinance.parity`. The report distinguishes documented
  schema-v3 additives (OHLC columns, daily files, source/adjustment metadata,
  and mapping/override audit metadata) from unexpected structural differences,
  reports universe/price/fundamental/breakout/mapping/override diagnostics, and
  treats weekly row-count/latest-date differences as value diagnostics rather
  than contract failures. It exits non-zero only for unexpected contract
  differences. If the old production
  dataset is unavailable, the workflow uploads
  `artifact/reports/parity-report-unavailable.json` instead of failing.
- The app build accepts `VITE_LTB_YFINANCE_DATA_BASE_URL` and the repository
  Actions variable `LTB_YFINANCE_SOURCE_TOGGLE_ENABLED` (default `true` during
  the controlled rollout). YFinance is the default source and appears before
  Screener in the source toggle; existing saved source selections are preserved.
  Setting the variable to `false` hides the source toggle but does not change
  the default source. Both the yfinance workflow and the existing LTB workflow
  build the shared app with both data-source URLs and this toggle flag.
- The yfinance workflow is scheduled Friday 21:15 IST (`45 15 * * 5` UTC),
  separately from the Java LTB workflow's Friday 21:00 IST schedule.

### YFinance controlled rollout

1. Push the frontend/workflow changes. The existing LTB workflow's push
   deployment builds and publishes the shared screener app with the source
   toggle enabled.
2. Dispatch `long-term-breakout-screener-yfinance.yml` with `publish=true` to
   collect and publish `/data/long-term-breakout-screener/yfinance/prod/` and
   deploy the site. Confirm validation succeeds, the mapping status commit is
   only metadata, and `artifact/reports/parity-report.json` is uploaded.
3. Verify the site defaults to **YFinance (OHLC)** and loads the new path;
   switch to **Screener** to confirm the original dataset still works. A
   positive mapping failure rate should show the warning banner. Confirm the
   **About data sources, adjustments and mapping** panel explains source,
   adjustment, demerger override, and retry behavior.
4. Monitor scheduled runs and `Update yfinance mapping status [skip ci]`
   commits. After offline mapping fixes, dispatch `retry_failed=true` to rerun
   only failed/unresolved entries and merge them into the existing dataset.
5. Rollback: set the repository Actions variable
   `LTB_YFINANCE_SOURCE_TOGGLE_ENABLED=false` to hide the toggle, or revert the
   frontend workflow changes. The Java Screener production data path remains
   available and is not modified by yfinance publication; hiding the toggle
   alone does not switch the default away from YFinance.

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
