# Phase 5 — Synthesis & Recommendation

## Date / repo state
- Date: 2026-12-29 (system clock) / investigation executed 2026-12-28–29.
- Repo: `C:\Users\raval\source\repos\chiragjraval.github.io`, `main@0a4c6f7b8`.
- Starting working tree for phase: clean.
- No implementation changes made.

## Starting test/build evidence
- `apps/long-term-breakout-screener`: `npm test` → PASS (58 pass, 0 fail).
- `apps/nhb-residex-comparison`: `npm test` → PASS (11 pass, 0 fail).
- `apps/common-screener-components`: `npm test` → PASS (31 pass, 0 fail).

## Evidence sources (key)
- Phase 1 baseline: `...phase-1-baseline.md`
- Phase 2 candidates/licenses: `...phase-2-candidates.md`
- Phase 3 matrix: `...phase-3-capability-matrix.md`
- Phase 4 PoC: `...phase-4-proofs-of-concept.md`
- Authoritative licenses:
  - ECharts Apache-2.0: https://raw.githubusercontent.com/apache/echarts/master/LICENSE
  - Lightweight Charts Apache-2.0: https://raw.githubusercontent.com/tradingview/lightweight-charts/master/LICENSE
  - Lightweight Charts NOTICE (attribution): https://raw.githubusercontent.com/tradingview/lightweight-charts/master/NOTICE
  - KLineChart Apache-2.0 + NOTICE: https://raw.githubusercontent.com/klinecharts/KLineChart/main/LICENSE , https://raw.githubusercontent.com/klinecharts/KLineChart/main/NOTICE
  - echarts-for-react MIT: https://raw.githubusercontent.com/hustcc/echarts-for-react/master/LICENSE
  - Recharts MIT: https://raw.githubusercontent.com/recharts/recharts/main/LICENSE
  - Visx MIT: https://raw.githubusercontent.com/airbnb/visx/master/LICENSE
- Official docs:
  - Lightweight Charts: https://tradingview.github.io/lightweight-charts/docs , /series-types, /panes, /time-scale, /plugins/intro
  - ECharts features: https://echarts.apache.org/en/feature.html
  - KLineChart changelog: https://klinecharts.com/en-US/guide/changelog
  - SciChart licensing (exclusion): https://www.scichart.com/getting-started/scichart-javascript/
- Local PoC (temp, cleaned): npm smoke + code-pattern checks for `lightweight-charts@5.1.0` and `echarts@6.0.0`.

## Requirement verdict (mandatory requirements first)

Legend: **Pass** = supported with acceptable effort; **Pass (custom)** = feasible but needs custom work; **Fail** = does not meet; **Unverified** = documented but not browser-validated in this session.

| Requirement | ECharts | Lightweight Charts | KLineChart | Recharts (baseline) |
|---|---|---|---|---|
| Free to use (mandatory) | **Pass** (Apache-2.0) | **Pass** (Apache-2.0, but NOTICE/TradingView attribution required on public page/app) | **Pass** (Apache-2.0, NOTICE includes TradingView attribution) | **Pass** (MIT) |
| Simple candles | **Pass** | **Pass** | **Pass** | **Fail** |
| Volume candles (width/thickness varies by volume) | **Pass (custom)** via `custom` series (PoC pattern) | **Pass (custom, higher risk)** via custom series plugin; no native support | **Unknown/Custom** | **Fail** |
| Line/area price chart | **Pass** | **Pass** | **Pass** | **Pass** |
| Volume at bottom of same price chart (bar chart) | **Pass** (multi-grid/series) | **Pass** (Histogram + panes) | **Pass** | **Workaround** |
| Precomputed indicator series (Supertrend, EMA H/L/C) | **Pass** | **Pass** | **Pass** | **Pass** (lines) |
| Zoom in/out desktop mouse wheel | **Pass (documented, unverified in browser)** dataZoom inside | **Pass (documented, unverified)** built-in interaction | **Pass (documented)** | **Fail/Custom** |
| Zoom in/out mobile pinch/double-touch | **Pass (documented, unverified)** mobile/touch dataZoom | **Pass (documented, unverified)** touch support expected; verify | **Pass (documented)** mobile support | **Fail/Custom** |
| Custom line segments / breakouts / patterns / arrows / labels | **Pass** markLine/markPoint/graphic/custom series | **Pass (custom)** markers/primitives/plugins | **Pass** overlay system | **Custom** |
| Stacked bar chart (Sales/Revenue TTM, Net Profit TTM) | **Pass** native stacked bars | **Workaround/Unverified** | **Unknown** | **Pass** |
| Fundamental & Momentum Score lines | **Pass** | **Pass** | **Pass** | **Pass** |
| Sync hover across multiple chart components + tooltips on all | **Pass** `connect` / axisPointer / dispatchAction (API demonstrated) | **Pass (custom)** manual event sync | **Unknown/Custom** | **Limited workaround** |
| Future: more candlestick types (extensible) | **Pass** custom series | **Pass** custom series plugins | **Partial** | **Poor** |
| Future: strategy drawings (VCP etc.) extensible | **Pass** graphics/custom series | **Pass** primitives/plugins | **Pass** overlays/custom | **Poor** |

## Candidate summaries

### 1) Apache ECharts (+ echarts-for-react) — RECOMMENDED
- **License:** Apache-2.0 (free, commercial use allowed). Wrapper MIT. No paid feature gate for required capabilities.
- **Coverage:** Best single-library coverage across both apps: candlestick, line/area, bar (incl. stacked), custom series, annotations (markLine/markPoint/graphic), multi-grid/multi-chart composition, tooltip axisPointer, `connect` sync, dataZoom (wheel/pinch/slider).
- **Strengths:** One ecosystem for LTB + NHB; handles stacked fundamentals and cross-component sync naturally; strong extensibility for VCP/custom drawings and custom candle renderers; React 18/Vite compatible.
- **Risks / custom work:** Volume-width candles require custom series (or custom candlestick renderer) — feasible (PoC) but non-trivial; need to implement/validate tooltip, hover, dataZoom, and performance for custom series. Financial-native defaults less turnkey than LC.
- **Integration effort:** Medium. Replace custom SVG chart primitives in LTB and Recharts/custom SVG in NHB with ECharts option builders/components.

### 2) TradingView Lightweight Charts — STRONG ALTERNATIVE (financial-specialized)
- **License:** Apache-2.0, free; but docs require TradingView attribution/NOTICE/link on public page/app.
- **Coverage:** Excellent for price/volume/indicator financial pane UX. Markers/primitives/plugins/panes supported.
- **Strengths:** Financial-native interactions/perf; small bundle; good fit for LTB price chart.
- **Risks / gaps:** Variable candle width not native (custom plugin). Cross-chart sync is manual. Stacked fundamental bars and general dashboard charts less natural. Attribution obligation. Hybrid with another lib complicates sync.
- **Integration effort:** Medium-high for full LTB+NHB parity.

### 3) KLineChart — VIABLE BUT NOT PREFERRED
- **License:** Apache-2.0 with NOTICE including TradingView attribution.
- **Coverage:** Good financial charting/overlays/indicators/mobile.
- **Gaps:** Multi-chart synced tooltips across separate components unclear; stacked general charts less natural; React integration manual.
- **Integration effort:** Medium-high.

### 4) Visx — FALLBACK ONLY
- Free (MIT), very flexible, but high implementation cost for zoom/pinch/sync/financial behaviors.

### 5) Recharts (current NHB dep) — KEEP AS BASELINE, NOT FOR LTB
- Free (MIT), already used, but insufficient for financial candles/volume-width/wheel-pinch/custom drawings.

## Recommendation (evidence-backed)

**Recommend: Apache ECharts (`echarts`) as the primary charting library for both target apps.** Use `echarts-for-react` only if it simplifies React lifecycle; direct `useEffect`+`echarts.init/setOption/dispose` is also acceptable.

### Why
1. **License gate passes cleanly:** Apache-2.0, free for commercial use, no paid feature tier for required features (LICENSE verified).
2. **Best fit across both apps:** covers LTB financial charts and NHB general comparison charts in one library.
3. **Mandatory interactions:** built-in dataZoom (wheel/pinch/slider/inside) and mobile optimization are documented.
4. **Sync requirement:** `echarts.connect` and axisPointer/dispatchAction support cross-chart synchronization (API presence demonstrated).
5. **Extensibility:** custom series/graphics/mark* support custom candle rendering (including volume-width), breakout segments, labels/arrows, and future VCP drawings.
6. **Stacked fundamentals:** native stacked bars.

### Implementation notes (for next step, not done now)
- **Volume-width candles (LTB):** implement a custom ECharts series (or custom candlestick) where body width is derived from volume; keep a standard candlestick fallback for comparison. Reuse existing data shape (`open/high/low/close/volume`).
- **LTB layout:** one ECharts option with multiple grids (price+volume, momentum, fundamentals) or coordinated chart instances connected via `connect`; ensure shared tooltip axisPointer.
- **NHB:** migrate from Recharts/custom SVG to ECharts line charts with dataZoom and connected tooltips; keep existing return-selection semantics (custom selection overlay/event handling).
- **Accessibility/responsiveness:** use SVG renderer where appropriate for smaller charts, canvas for dense financial charts; add aria labels/descriptions.
- **Performance:** use dataset/typed arrays/progressive options if daily history grows.

### Trade-offs / risks
- Volume-weighted candle width is custom code (maintenance owned by us).
- Browser-level wheel/pinch and final tooltip-sync UX were not interactively validated in this CLI environment; validate during implementation PoC.
- ECharts option API is verbose; establish shared option builders.

### Alternatives if constraints change
- If the team prefers financial-native behavior and accepts attribution + manual sync/custom volume-width work, **Lightweight Charts** is the best LTB-only financial engine.
- If LTB and NHB are intentionally split, a **hybrid (Lightweight Charts for LTB price pane + ECharts for fundamentals/NHB)** is possible, but cross-library hover sync should be avoided or treated as custom.

## Final closeout

### End-of-phase test/build evidence
- LTB `npm test`: PASS (58/0).
- NHB `npm test`: PASS (11/0).
- common-screener-components `npm test`: PASS (31/0).
- No source code/build config changes made during investigation.

### Plan doc / git status
- Plan docs are under `plans/` which is gitignored (`.gitignore: /plans/`). `git check-ignore` confirms.
- `git status --short`: clean (no tracked/untracked source changes).

### Cleanup verification
- Temporary PoC workspace `C:\Users\raval\AppData\Local\Temp\opencode\chart-poc-2026-12-28\` was removed; `Test-Path` returned `False`.
- No temporary code or dependency changes remain in the repo.

### Unresolved risks
1. Browser-interaction validation (mouse wheel, pinch/double-touch, mobile tooltip behavior) not executed in a real browser here.
2. Variable-volume candle width requires custom renderer (ECharts custom series or LC custom plugin).
3. Lightweight Charts attribution requirement must be honored if LC is chosen.
4. Exact visual parity with existing custom annotations/labels will require implementation effort.

## Exit gate
**PASS** — Recommendation is evidence-backed, covers every current/future requirement, states license findings and unresolved risks, and repository is left without investigation code changes.