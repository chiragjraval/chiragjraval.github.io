# Phase 2 — Candidates and Free-to-Use Verification

## Date / repo state
- Date: 2026-12-28
- Repo state at phase start: clean working tree (`git status --short` empty), branch `main` @ `0a4c6f7b8`.
- No source code changes made during this phase.

## Starting test/build evidence
- `apps/long-term-breakout-screener`: `npm test` → PASS (58 pass, 0 fail).
- `apps/nhb-residex-comparison`: `npm test` → PASS (11 pass, 0 fail).
- `apps/common-screener-components`: `npm test` → PASS (31 pass, 0 fail).
- Build baseline already captured in Phase 1 (both apps built successfully with Vite 7); no source changes since.

## Candidate search method / sources checked
- Web search (2026-12-28) for React financial chart libraries, candlestick/volume/zoom/pinch/drawing capabilities, and license status.
- Authoritative license sources checked directly:
  - TradingView Lightweight Charts LICENSE/NOTICE (GitHub raw): https://raw.githubusercontent.com/tradingview/lightweight-charts/master/LICENSE , https://raw.githubusercontent.com/tradingview/lightweight-charts/master/NOTICE
  - KLineChart LICENSE/NOTICE (GitHub raw): https://raw.githubusercontent.com/klinecharts/KLineChart/main/LICENSE , https://raw.githubusercontent.com/klinecharts/KLineChart/main/NOTICE
  - Apache ECharts LICENSE (GitHub raw): https://raw.githubusercontent.com/apache/echarts/master/LICENSE
  - echarts-for-react LICENSE (GitHub raw): https://raw.githubusercontent.com/hustcc/echarts-for-react/master/LICENSE
  - Recharts LICENSE (GitHub raw): https://raw.githubusercontent.com/recharts/recharts/main/LICENSE
  - Visx LICENSE (GitHub raw): https://raw.githubusercontent.com/airbnb/visx/master/LICENSE
  - react-financial-charts LICENSE (GitHub raw): https://raw.githubusercontent.com/react-financial/react-financial-charts/main/LICENSE
- Official docs checked for capability/license context:
  - Lightweight Charts docs: https://tradingview.github.io/lightweight-charts/docs , /docs/series-types , /docs/panes , /docs/time-scale , /docs/plugins/intro
  - ECharts feature page: https://echarts.apache.org/en/feature.html
  - SciChart JS getting started/licensing page (exclusion evidence): https://www.scichart.com/getting-started/scichart-javascript/
  - KLineChart docs/changelog: https://klinecharts.com/en-US/guide/changelog
- Maintenance/activity signals sampled from GitHub/docs/web results (stars/releases/last activity) as of 2026-12-28.

## License gate (mandatory)

| Candidate | License (authoritative) | Free to use? | Restrictions / notes | Gate |
|---|---|---|---|---|
| TradingView Lightweight Charts (`lightweight-charts`) | Apache-2.0. LICENSE: https://raw.githubusercontent.com/tradingview/lightweight-charts/master/LICENSE (Copyright 2023 TradingView, Inc.). NOTICE: https://raw.githubusercontent.com/tradingview/lightweight-charts/master/NOTICE | Yes (open source) | Apache-2.0 allows commercial use/modification/distribution subject to license terms (retain license/NOTICE, state changes, trademark limits). Official docs also state attribution requirement: "specify TradingView as the product creator" and include NOTICE/link on public page/app (https://tradingview.github.io/lightweight-charts/docs#license-and-attribution). Attribution obligation must be followed. | **PASS** |
| Apache ECharts (`echarts`) | Apache-2.0. LICENSE: https://raw.githubusercontent.com/apache/echarts/master/LICENSE (includes BSD-3 d3 subcomponent notices in LICENSE text) | Yes | Apache-2.0; standard NOTICE/license retention obligations. No paid tier for core. | **PASS** |
| `echarts-for-react` wrapper | MIT. LICENSE: https://raw.githubusercontent.com/hustcc/echarts-for-react/master/LICENSE | Yes | MIT notice retention. Wrapper only; ECharts license still applies. | **PASS (wrapper)** |
| KLineChart (`klinecharts`) | Apache-2.0. LICENSE: https://raw.githubusercontent.com/klinecharts/KLineChart/main/LICENSE. NOTICE: https://raw.githubusercontent.com/klinecharts/KLineChart/main/NOTICE (includes KLineChart and TradingView Lightweight Charts attribution) | Yes | Apache-2.0 + NOTICE preservation. NOTICE indicates attribution to TradingView Lightweight Charts as well; keep NOTICE when distributing as required by Apache-2.0. | **PASS** |
| Recharts (`recharts`) | MIT. LICENSE: https://raw.githubusercontent.com/recharts/recharts/main/LICENSE | Yes | MIT notice retention. | **PASS** |
| Visx (`@visx/*`) | MIT. LICENSE: https://raw.githubusercontent.com/airbnb/visx/master/LICENSE | Yes | MIT notice retention. Low-level primitives; more implementation work. | **PASS** |
| react-financial-charts (`react-financial-charts`) | MIT. LICENSE: https://raw.githubusercontent.com/react-financial/react-financial-charts/main/LICENSE | Yes | MIT, but maintenance risk (see below). | **PASS (license) / RISK (maintenance)** |
| SciChart JS (`scichart`) | Proprietary/commercial + free community edition terms. Evidence: https://www.scichart.com/getting-started/scichart-javascript/ ("FREE community edition ... Unlimited non-commercial use ... Watermarked charts ... Upgrade to a paid plan...") | **No for intended production use** | Watermarked, non-commercial community terms; paid plan needed for production/no-watermark/support. Fails "free to use" gate for this project. | **FAIL (excluded)** |
| Highcharts / Highstock (`highcharts`) | Commercial for commercial use (free only for non-commercial/personal per vendor; common license model). Evidence: web results + vendor model; not Apache/MIT. | **No (commercial restriction)** | Paid commercial license required for commercial use. | **FAIL (excluded)** |
| AG Charts (`ag-charts-*`) | Dual license: Community (MIT) + Enterprise for advanced features. Financial charts/advanced features indicated as Enterprise in market sources (e.g. https://adminlte.io/blog/react-chart-libraries, LinkedIn comparison). | **Partially / Unresolved for required financial features** | Would need feature-by-feature license confirmation; financial chart features likely Enterprise-paid. Not safe to recommend as "free" for required capabilities without deeper license verification. | **UNRESOLVED → excluded from recommendation** |

## Candidate shortlist for capability evaluation (Phase 3)

### A. TradingView Lightweight Charts (primary financial candidate)
- Version checked (npm registry / smoke): `5.1.0` (2026-12-28 smoke install). Repo/docs active (TradingView maintained).
- React compatibility: no official React wrapper; works as imperative JS lib in React via ref/effect. Community wrappers exist.
- Platform: HTML5 canvas, browser-focused.
- Initial fit: strong for candles, volume histogram, line/area/baseline, panes, markers/primitives/plugins, zoom/pan/touch interactions, time-scale handling. Gaps to verify: variable-width candles by volume, custom drawing tools/arrows/labels, cross-chart sync, stacked bars/fundamentals.

### B. Apache ECharts + echarts-for-react (primary general-purpose/composable candidate)
- Versions checked (smoke): `echarts@6.0.0`, `echarts-for-react` license verified (wrapper). ECharts actively maintained (Apache project).
- React compatibility: `echarts-for-react` provides React component; direct imperative use also easy.
- Platform: Canvas/SVG, browser + SSR options.
- Initial fit: candlestick built-in, custom series for bespoke rendering (possible variable-width candles), dataZoom (inside/wheel/pinch/slider), markLine/markPoint/graphic for annotations, stacked bars/line combos, multi-axis, `echarts.connect` / axis linkage for sync. Potentially covers both LTB and NHB with one ecosystem.

### C. KLineChart (financial-focused alternative)
- Version signals: latest v10 line (web sources show v10.0.4/v10.0.3 in 2026; repo active). License Apache-2.0.
- React compatibility: no official React wrapper; framework-agnostic JS/TS.
- Platform: canvas, mobile support.
- Initial fit: candlestick, indicators (built-in/custom), overlays/drawing tools (docs/changelog mention overlays/brush), panes, zoom/scroll/mobile gestures. Gaps to verify: variable-width candles by volume, stacked fundamental bars, cross-chart synced hover with separate chart components, React integration effort.

### D. Visx (low-level primitives fallback)
- License MIT. React-first primitives.
- Initial fit: can build anything custom (SVG/React), but zoom/pinch/sync/candles/drawings would be largely custom implementation. Useful fallback/combination option; high implementation effort.

### E. Recharts (existing NHB dependency) — baseline only
- Version in repo: `^3.5.1` (NHB). License MIT.
- Initial fit: good for simple line/area/bar charts (NHB use case) but lacks native financial candlestick/volume-candle-width/annotation primitives and built-in wheel/pinch zoom for this use case. Keep as baseline/reference; unlikely to satisfy LTB financial requirements without heavy custom work.

## Excluded / not advanced
- **SciChart JS** — excluded (free community is non-commercial/watermarked; paid for production). 
- **Highcharts/Highstock** — excluded (commercial license for commercial use).
- **AG Charts Enterprise features** — excluded from recommendation due to unresolved/likely paid licensing for financial features.
- **TradingView Advanced Charts / Trading Platform** — proprietary/paid; not free (TradingView comparison page confirms). Only Lightweight Charts is open-source/free.
- **react-financial-charts** — license pass (MIT) but maintenance risk (inactive upstream per market sources; forks exist). Not shortlisted over stronger candidates; may be revisited only if others fail.
- **Chart.js/Plotly/Nivo/Victory** — free licenses generally, but lower fit for combined TradingView-like financial + custom drawing + variable candle width + shared financial interaction model compared to shortlisted candidates; would add custom-work risk. (Not fully matrixed to keep investigation bounded; can be reconsidered if shortlist fails.)

## Phase 2 closeout
- No code changes made.
- Plan docs remain gitignored/untracked (confirmed by `.gitignore /plans/` and git status).
- End evidence: `git status --short` = clean.

## Exit gate
**PASS** — Candidate set documented with authoritative license evidence. Advanced candidates (Lightweight Charts, ECharts/ecosystem, KLineChart, Visx, Recharts baseline) satisfy free-to-use gate or are clearly marked. SciChart/Highcharts/AG Enterprise/TV Advanced excluded.
