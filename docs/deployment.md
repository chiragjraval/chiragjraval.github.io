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
| Legacy stock screeners (until Phase 8 cleanup) | `/financial-data-lab/stock-screeners/` |
| Long-Term Breakout production data | `/data/long-term-breakout-screener/prod/` |
| NHB and NIFTY production data | `/data/nhb-residex/prod/` |
| Legacy stock screener production data (until Phase 8 cleanup) | `/data/stock-screener/prod/` |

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
  assets, and legacy redirects. It does not rebuild the stock-screener app or
  overwrite existing `gh-pages` app/data directories. In particular,
  `include-nhb-site` replaces only the static site and NHB app paths and does
  not remove `/financial-data-lab/long-term-breakout-screener/`.
- [`deploy.yml`](../.github/workflows/deploy.yml) downloads the requested
  artifacts and overlays only the selected `gh-pages` paths. It preserves
  unrelated content and serializes branch updates. New optional inputs
  `include-ltb-site` and `include-ltb-data` replace only
  `/financial-data-lab/long-term-breakout-screener/` and
  `/data/long-term-breakout-screener/prod/` respectively.

[`long-term-breakout-screener.yml`](../.github/workflows/long-term-breakout-screener.yml)
is the dedicated workflow for the new app and dataset:

- It validates the Java library/pipeline with fixture-only tests
  (`mvn -B -pl pipelines/common-screener-components,pipelines/long-term-breakout-screener -am test`),
  builds the app with Node 24 (`npm ci`, `npm test`, `npm run build` for base
  `/financial-data-lab/long-term-breakout-screener/`), and runs production
  collection only when scheduled with `PAGES_DEPLOYMENT_ENABLED=true` or
  manually dispatched with `publish=true`.
- The production collection uses
  `--live -e PROD --confirm-prod` and validates `summary.json` and
  `breakouts.json` with `jq` before uploading artifacts.
- Its deploy job receives `contents: write` only there, calls `deploy.yml`
  with the LTB-specific inputs, and never deletes NHB, shared landing, legacy
  stock screener, or unrelated data paths.
- Manual dispatch supports `publish` (production data scrape and publication)
  and `publish_site` (build and deploy the app only). Push-triggered site
  deployment requires `PAGES_DEPLOYMENT_ENABLED=true`.

[`stock-screener.yml`](../.github/workflows/stock-screener.yml.disabled) is
retained for reference but is currently disabled (renamed with a `.disabled`
suffix so GitHub Actions does not run it). Its scheduled data refresh and
site/data publishing behavior applies only if it is re-enabled. The legacy
stock screener app and pipeline remain until Phase 8 cleanup.

[`nhb-residex.yml`](../.github/workflows/nhb-residex.yml) collects and
publishes all-city NHB production data. It runs on a Friday 21:00 IST schedule
(`30 15 * * 5` UTC) and on manual dispatch with `publish=true`. It requires
`PAGES_DEPLOYMENT_ENABLED=true`, `--live -e PROD --confirm-prod`, and
`jq` validation of the manifest before publication. The Long-Term Breakout
Screener workflow uses the same Friday 21:00 IST schedule (`30 15 * * 5` UTC)
and live/confirm-prod safety gates; scheduled collection and push-triggered
site deployment require `PAGES_DEPLOYMENT_ENABLED=true`. The NHB workflow
builds no frontend and overlays only `/data/nhb-residex/prod/`.

Only the reusable deployment job receives `contents: write`.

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
a substitute. The old project-site routes receive static transition pages where
possible; direct links to its former data paths are not duplicated.
