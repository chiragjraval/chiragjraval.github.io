# Adding apps and data

Keep application assets, generated data, and pipeline code in separate paths. Avoid a shared build or deployment step that replaces unrelated site content.

## Add an application

1. Create `apps/<app-id>/` with an independently buildable frontend and an app-scoped build output.
2. Add the route to `shared/config/site.js` and keep navigation labels and paths in that shared configuration. Add a card on `public/financial-data-lab/index.html` for user-facing tools.
3. Use the `fdl-site-shell` Web Component from `shared/ui/site-shell.js`, import `shared/theme/tokens.css`, and import `@common-screener/styles/common-screener.css` for the common site and screener experience.
4. Reuse `apps/common-screener-components/` (source-only React components, custom SVG chart primitives, data client, and pure utilities) through a Vite source alias when the app needs grids, filters, stats, or synced charts. It is not independently built or deployed.
5. Add a dedicated `.github/workflows/<app-id>.yml` (or narrow path filters in an existing workflow) to test, build, and upload an app artifact under its own path. Keep `deploy.yml` scopes explicit and replace only that app's published directory; do not clear the Pages root or another app's content.
6. Support local development by copying the ignored TEST dataset into the app's ignored public folder via a `prepare-local-data` script (run by `npm run predev`), and document the production data URL.

Current app routes are `/financial-data-lab/long-term-breakout-screener/`
and `/financial-data-lab/nhb-residex/`. The public user-site root is not
available until the repository rename and approved Pages cutover.

## Add a pipeline and dataset

1. Put pipeline sources under `pipelines/<pipeline-id>/`; add a Maven module to the root `pom.xml` only when the pipeline uses Maven. Put shared Java collectors, parsers, indicators, and JSON helpers in a library module such as `(removed; shared pipeline code lives per pipeline)/` and depend on it from executable pipelines.
2. Write generated datasets under `data/<dataset-id>/{test,prod}`. Define and document the summary/breakouts/detail JSON contract consumed by the corresponding app. The Long-Term Breakout Screener writes schema version 3 `summary.json`, `breakouts.json`, and lazy-loaded `details/stocks/<screenerCompanyId>.json` / `details/indices/<indexId>.json`; index config is editable at `pipelines/long-term-breakout-screener/config/indices.json`. Its parallel yfinance pipeline publishes schema version 4 additive documents (OHLC, daily files, Supertrend/HLC EMA indicators, and `indicatorMetadata`), while the frontend accepts both schema versions 3 and 4 during rollout. Analysis charts derive benchmark calendar-year returns from the matching index detail already present in the dataset, so no separate benchmark endpoint is required.
3. Keep local/test outputs ignored and out of published artifacts. Make production mode explicit; pipelines should write outputs, not perform Git operations or deployment.
4. Require live-network and production safety gates for executable collectors (`--live`, `-e PROD`, `--confirm-prod`, and workflow `PAGES_DEPLOYMENT_ENABLED=true` for scheduled/automatic publication). For Maven executable modules, install first and then run `exec:java` without `-am` so the goal runs only on the intended module.
5. Add focused fixture tests and path-aware workflow jobs. Name artifacts by pipeline/dataset and deploy them to an exact path via an explicit `deploy.yml` input.
6. Extend the serialized publisher for the new scope while preserving existing apps and datasets. Do not grant write permissions to build or scrape jobs.

The Long-Term Breakout Screener and NHB Residex implementations are examples
of this separation: a Java pipeline writes static JSON, a React/Vite app reads
it, and a scoped workflow publishes only the app and production data paths.
The Long-Term Breakout Screener runs Friday 21:00 IST (`30 15 * * 5` UTC).
The parallel YFinance LTB workflow runs Friday 21:15 IST (`45 15 * * 5` UTC);
it publishes to its own `data/long-term-breakout-screener/yfinance/` path and
does not replace the Java pipeline's dataset. It uses one selected exchange
history per stock, not summed NSE+BSE volumes, and applies split adjustments to
OHLCV before weekly aggregation.
The NHB Residex workflow runs Friday 21:00 IST (`30 15 * * 5` UTC).

