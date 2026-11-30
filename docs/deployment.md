# Deployment

The target is a GitHub Pages user site at
`https://chiragjraval.github.io/`. Its routes after the approved repository
rename and cutover are:

| Content | Published path |
|---|---|
| Personal home | `/` |
| Financial Data Lab | `/financial-data-lab/` |
| Stock Screeners | `/financial-data-lab/stock-screeners/` |
| NHB Residex Comparison | `/financial-data-lab/nhb-residex/` |
| Production data | `/data/stock-screener/prod/` |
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

- The workflow publishes the home page, Financial Data Lab landing page, NHB
  Residex app, shared assets, and legacy redirects. It does not rebuild the
  stock-screener app or overwrite its existing `gh-pages` content.
- [`deploy.yml`](../.github/workflows/deploy.yml) downloads the requested
  artifacts and overlays only the selected `gh-pages` paths. It preserves
  unrelated content and serializes branch updates.

[`stock-screener.yml`](../.github/workflows/stock-screener.yml.disabled) is
retained for reference but is currently disabled (renamed with a `.disabled`
suffix so GitHub Actions does not run it). Its scheduled data refresh and
site/data publishing behavior applies only if it is re-enabled.

[`nhb-residex.yml`](../.github/workflows/nhb-residex.yml) is manual-only. It
collects and publishes all-city production data only when dispatched from
`main` with `publish=true` and `PAGES_DEPLOYMENT_ENABLED=true`. NHB collection
is not scheduled until its refresh behavior and request limits are confirmed.
The workflow builds no frontend and overlays only `/data/nhb-residex/prod/`.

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
4. Dispatch the **NHB Site** workflow from `main` to publish the static site
   and NHB app without running a production scrape. Verify the home page,
   Financial Data Lab landing page, and NHB comparison route.
5. If automatic push-triggered publishing is desired, set the Actions variable
   `PAGES_DEPLOYMENT_ENABLED=true`. This enables push-triggered NHB site
   publishing; it does not itself trigger a run or schedule data collection.

If GitHub settings or a workflow run cannot be verified locally, verify them
in GitHub before enabling the variable. Do not run a local production scrape as
a substitute. The old project-site routes receive static transition pages where
possible; direct links to its former data paths are not duplicated.
