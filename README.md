# Chirag Raval - Financial Data Lab

A personal website and a collection of focused financial analytics tools.
Pipelines produce static JSON consumed by independently built React/Vite
frontends and published to GitHub Pages through scoped workflows.

## Tech and layout

- **Python / Java:** Python pipelines at
  `pipelines/yfinance-screener-data` (shared ingestion) and
  `pipelines/long-term-breakout-screener` (strategy); Java pipeline at
  `pipelines/nhb-residex`; generated data under
  `data/yfinance-screener-data/{test,prod}`,
  `data/long-term-breakout-screener/{test,prod}`, and
  `data/nhb-residex/{test,dev,prod}`.
- **React 18 / Vite:** Long-Term Breakout Screener at
  `apps/long-term-breakout-screener` (custom SVG charts) and NHB Residex
  Comparison at `apps/nhb-residex-comparison`. The source-only shared React
  library lives at `apps/common-screener-components` and is consumed through a
  Vite alias.
- **Static site assets:** `public/` contains the personal home page, Financial
  Data Lab landing page, and legacy-route transition pages.
  `shared/ui/site-shell.js`, `shared/config/site.js`, and `shared/theme/` hold
  the shared navigation shell, route registry, and design tokens.
- **Workflows:** `.github/workflows/yfinance-screener-data.yml` collects shared
  yfinance/screener data; `.github/workflows/long-term-breakout-screener.yml`
  builds the LTB strategy output from shared data and publishes it;
  `.github/workflows/nhb-site.yml` builds and publishes the static site and NHB
  app; `.github/workflows/nhb-residex.yml` publishes NHB production data; and
  `.github/workflows/deploy.yml` performs serialized, path-scoped Pages
  overlays.

Target routes:

- `/` - personal home
- `/financial-data-lab/` - Financial Data Lab
- `/financial-data-lab/long-term-breakout-screener/` - Long-Term Breakout Screener
- `/financial-data-lab/nhb-residex/` - NHB Residex Comparison
- `/data/yfinance-screener-data/prod/` - shared yfinance-screener data
- `/data/long-term-breakout-screener/prod/` - LTB production JSON
- `/data/nhb-residex/prod/` - NHB Residex and NIFTY JSON

## Handy commands

Python pipelines (fixture/test mode, no live network):

```powershell
# Shared data pipeline
cd pipelines/yfinance-screener-data
python -m pytest -q
python -m yfinance_screener_data --fixtures -e TEST --output-dir ../../data/yfinance-screener-data/test --now 2026-12-27T15:29:28+05:30

# LTB strategy from shared data
cd ../long-term-breakout-screener
python -m pytest -q
python -m ltb_yfinance --shared-data-dir ../../data/yfinance-screener-data/test --output-dir ../../data/long-term-breakout-screener/test --indices-file config/indices.json --now 2026-12-27T15:29:28+05:30
```

NHB Residex (Python, from repo root):

```powershell
python -m pip install -e "./pipelines/nhb-residex[dev]"
python -m pytest -q pipelines/nhb-residex/tests

# Fixture smoke (requires shared fixture data)
python -m yfinance_screener_data --fixtures -e TEST --output-dir data/yfinance-screener-data/test --now 2026-12-27T15:29:28+05:30
python -m nhb_residex --fixtures -e TEST --shared-data-dir data/yfinance-screener-data/test
```

Frontend:

```powershell
# Long-Term Breakout Screener
Set-Location apps/long-term-breakout-screener
npm ci
npm test
npm run dev
npm run build

# Shared frontend library tests
Set-Location ../common-screener-components
npm test

# NHB Residex Comparison
Set-Location ../nhb-residex-comparison
npm ci
npm test
npm run dev
npm run build
```

The frontend build uses Node.js 24.11.1 and npm. `npm test` is the fast default
(fixture/component tests only); no live network is required. The predev copy
step makes local `npm run dev` use ignored test data. Production builds set
`VITE_BASE_PATH` per app, and Pages is deployed with a `404.html` copy of
`index.html` so SPA routes and lazy chunks work with SPA fallback routing.
Public routes omit the repository prefix because the site is expected to be
served from the user-site root.

