# Chirag Raval - Financial Data Lab

A personal website and a collection of focused financial analytics tools. Java
pipelines produce static JSON consumed by independently built React/Vite
frontends and published to GitHub Pages through scoped workflows. The planned
canonical host is `https://chiragjraval.github.io/`; the repository rename and
live route cutover are gated on local validation and user approval.

## Tech and layout

- **Java 25 / Maven:** shared screener library at
  `pipelines/common-screener-components`; executable pipelines at
  `pipelines/long-term-breakout-screener` and `pipelines/nhb-residex`; generated
  data under `data/long-term-breakout-screener/{test,prod}` and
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
- **Workflows:** `.github/workflows/long-term-breakout-screener.yml` tests,
  builds, collects, and publishes the new app/data; `.github/workflows/nhb-site.yml`
  builds and publishes the static site and NHB app;
  `.github/workflows/nhb-residex.yml` publishes NHB production data; and
  `.github/workflows/deploy.yml` performs serialized, path-scoped Pages
  overlays.

Target routes after the approved cutover:

- `/` - personal home
- `/financial-data-lab/` - Financial Data Lab
- `/financial-data-lab/long-term-breakout-screener/` - Long-Term Breakout Screener
- `/financial-data-lab/nhb-residex/` - NHB Residex Comparison
- `/data/long-term-breakout-screener/prod/` - LTB production JSON
- `/data/nhb-residex/prod/` - NHB Residex and NIFTY JSON

## Handy commands

Run Java commands from the repository root. The default mode is fixture/test
mode and performs no live network requests.

```powershell
# Fixture-only tests for all Maven modules
mvn test

# Targeted LTB Java fixture tests
mvn -B -pl pipelines/common-screener-components,pipelines/long-term-breakout-screener -am test

# Local synthetic LTB test output, then live TEST smoke collection
mvn -B -pl pipelines/long-term-breakout-screener -am install -DskipTests
mvn -B -pl pipelines/long-term-breakout-screener exec:java "-Dexec.args=--fixtures -e TEST"
mvn -B -pl pipelines/long-term-breakout-screener exec:java "-Dexec.args=--live -e TEST --max-pages 1"

# NHB fixture tests and local synthetic output (offline)
mvn -pl pipelines/nhb-residex test
mvn -pl pipelines/nhb-residex exec:java
```

Use the two-step install then `exec:java` commands for the LTB pipeline; the
second command omits `-am` so Maven runs only the intended module. Live source
requests require `--live`; production runs additionally require
`-e PROD --confirm-prod`.

Frontend commands:

```powershell
# Long-Term Breakout Screener (predev copies ignored test data for local dev)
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

The frontend build uses Node.js 24.11.1 and npm. Production builds load data
from `/data/long-term-breakout-screener/prod/` and `/data/nhb-residex/prod/`;
test data is never included in a build or deployment artifact.

## Scheduling and deployment gates

The Long-Term Breakout Screener and NHB Residex data workflows are scheduled
Friday 21:00 IST (`30 15 * * 5` UTC). Scheduled collection and push-triggered
site deployment remain disabled until the repository Actions variable
`PAGES_DEPLOYMENT_ENABLED` is set to the lowercase string `true`; setting the
variable is optional and does not itself trigger a run. Production collection
requires `--live -e PROD --confirm-prod` and workflow validation before
publication. A manual LTB dispatch can use `publish=true` (production data
collection and deployment) or `publish_site=true` (app build and deployment
only); the NHB data workflow requires an explicit `publish=true` dispatch and
`PAGES_DEPLOYMENT_ENABLED=true`. Pipelines write JSON only; publishing is
handled by workflows.

See [architecture](docs/architecture.md), [deployment](docs/deployment.md), and
[adding apps and data](docs/adding-apps-and-data.md). Older restructure records
are kept in [docs/repo-restructure-summary.md](docs/repo-restructure-summary.md)
and [docs/repo-restructure-contracts.md](docs/repo-restructure-contracts.md).
