# Phase 3 — Capability Matrix & Shortlist

## Date / repo state
- Date: 2026-12-28 (phase executed; system date rolled to 2026-12-29 during session)
- Repo state at phase start: clean (`git status --short` empty), `main@0a4c6f7b8`.
- No source code changes made.

## Starting test/build evidence
- `apps/long-term-breakout-screener`: `npm test` → PASS (58 pass, 0 fail).
- `apps/nhb-residex-comparison`: `npm test` → PASS (11 pass, 0 fail).
- `apps/common-screener-components`: `npm test` → PASS (31 pass, 0 fail).

## Candidates carried forward (license gate passed)
1. **Apache ECharts 6.0.0** (`echarts`, Apache-2.0) + **echarts-for-react** (MIT wrapper)
2. **TradingView Lightweight Charts 5.1.0** (`lightweight-charts`, Apache-2.0, NOTICE attribution requirement)
3. **KLineChart 10.x** (`klinecharts`, Apache-2.0, NOTICE includes TradingView attribution)
4. **Visx** (`@visx/*`, MIT) — low-level React/SVG primitives fallback
5. **Recharts 3.5.1** (MIT, already in NHB) — baseline/reference

## Evidence legend
- **Documented** — official docs/API/source clearly support it.
- **Demonstrated** — verified by local smoke/code-level check in this investigation.
- **Workaround/Custom** — possible but requires custom implementation.
- **Unsupported** — not supported by library as needed.
- **Unknown** — not confirmed by authoritative evidence in this pass.

## Requirement matrix

| Requirement (current/future) | ECharts 6.0.0 | Lightweight Charts 5.1.0 | KLineChart 10.x | Visx (primitives) | Recharts 3.5.1 (baseline) |
|---|---|---|---|---|---|
| **Free to use (mandatory)** | **Pass (Documented)** Apache-2.0. https://raw.githubusercontent.com/apache/echarts/master/LICENSE | **Pass (Documented)** Apache-2.0 + NOTICE attribution requirement. https://raw.githubusercontent.com/tradingview/lightweight-charts/master/LICENSE https://tradingview.github.io/lightweight-charts/docs#license-and-attribution | **Pass (Documented)** Apache-2.0 + NOTICE (includes TV attribution). https://raw.githubusercontent.com/klinecharts/KLineChart/main/LICENSE | **Pass (Documented)** MIT. https://raw.githubusercontent.com/airbnb/visx/master/LICENSE | **Pass (Documented)** MIT. https://raw.githubusercontent.com/recharts/recharts/main/LICENSE |
| **React 18 compatible** | **Documented/Workaround** No official React core binding required; works imperatively; `echarts-for-react` wrapper (MIT) commonly used. React 18 SPA compatible. | **Workaround** No official React wrapper (docs). Imperative API (`createChart`) usable via `useRef`/`useEffect`. https://tradingview.github.io/lightweight-charts/docs | **Workaround** Framework-agnostic JS/TS; no official React wrapper. | **Documented** React-first (`@visx/*`). | **Documented** React components; already used in NHB. |
| **Simple candles** | **Documented** Candlestick series built-in. https://echarts.apache.org/en/feature.html (candlestick series) | **Documented/Demonstrated** `CandlestickSeries` supported. https://tradingview.github.io/lightweight-charts/docs/series-types ; smoke: `hasCandlestickSeries=true` | **Documented** Core k-line/candlestick chart. https://klinecharts.com / changelog/features | **Custom** Build from primitives. | **Unsupported/Custom** No native candlestick series; would require custom. |
| **Volume candles (width/thickness varies by volume)** | **Workaround/Custom (plausible)** No native "volume candle width" option documented; feasible via `custom` series rendering (draw candle bodies/wicks with variable width) or custom candlestick-like series. Needs PoC for parity. Evidence: custom series support https://echarts.apache.org/en/feature.html | **Unknown/Custom (hard)** Candlestick series has no documented per-bar variable body width by volume; custom series plugin could render custom bars (`customSeriesDefaultOptions` exists, smoke). Would require significant custom plugin work and careful hit-testing/scale behavior. | **Unknown/Custom** No authoritative evidence of per-candle volume-width mode; likely custom. | **Custom** Fully custom (high effort). | **Unsupported** |
| **Line/area charts for price** | **Documented** Line/area supported. | **Documented/Demonstrated** `LineSeries`, `AreaSeries`, `BaselineSeries` (smoke/docs). | **Documented** Line/area/indicator lines supported. | **Documented/Custom** primitives available. | **Documented** already used. |
| **Volume at bottom of same price chart (bar chart)** | **Documented** Multi-grid/axis or separate series in same chart; candlestick + bar volume common pattern. | **Documented/Demonstrated** `HistogramSeries` + panes supported. https://tradingview.github.io/lightweight-charts/docs/panes | **Documented** Volume pane/sub-indicator panes supported (financial chart design). | **Custom** layout manually. | **Workaround** possible as separate chart/pane, not financial-native. |
| **Render precomputed indicator series (Supertrend, EMA H/L/C)** | **Documented** Arbitrary line series over same x-axis; custom rendering possible. | **Documented** Add multiple line series / custom series; data is consumer-provided. | **Documented** Supports indicators (built-in and custom); can render custom indicator values. | **Custom** manual. | **Documented** line series possible. |
| **Zoom in/out desktop (mouse wheel)** | **Documented** `dataZoom` inside supports mouse wheel zoom. (ECharts dataZoom docs/feature common; feature page mentions interactive dataZoom). | **Documented (likely)/Needs confirmation** Built-in chart interaction supports scroll/zoom; time-scale has visible-logical-range controls and mouse interaction is standard in library. Docs: https://tradingview.github.io/lightweight-charts/docs/time-scale (range/scroll APIs). Exact wheel default behavior not explicitly quoted in fetched page; marked **Documented (common)** with caution. | **Documented** Zoom/scroll supported (changelog mentions zoomAnchor/setZoomAnchor, drag/zoom). https://klinecharts.com/en-US/guide/changelog | **Custom** build with zoom behavior. | **Workaround** no built-in wheel zoom; would need custom. |
| **Zoom in/out mobile (pinch or double-touch)** | **Documented** `dataZoom` inside supports touch/pinch on mobile (ECharts mobile optimization). https://echarts.apache.org/en/feature.html (mobile optimization mentions zooming/panning on small screens) | **Documented (likely)** Touch support generally present for trading charts; mobile usage common. Not explicitly detailed in fetched pages; verify in PoC/docs if selected. | **Documented** "mobile support" stated; touch gesture fixes in changelog. https://github.com/klinecharts/KLineChart (README summary) / changelog. | **Custom** | **Unsupported/Custom** |
| **Custom line segments for breakouts/patterns/arrows/labels** | **Documented/Workaround** `markLine`, `markPoint`, `graphic` for annotations; `custom` series for arbitrary shapes. Very flexible. | **Workaround/Documented primitives** Markers (`createSeriesMarkers` exists), price/line primitives and plugins can draw custom shapes; no built-in full drawing toolbar. Requires custom primitive/plugin code. https://tradingview.github.io/lightweight-charts/docs/plugins/intro | **Documented** Built-in overlays/drawing tools (e.g. brush/overlays in v10 changelog) and custom overlay support. https://klinecharts.com/en-US/guide/changelog | **Custom** SVG primitives straightforward. | **Custom** SVG overlay manually; not native. |
| **Stacked bar chart (Sales/Revenue TTM, Net Profit TTM)** | **Documented** Stacked bar series is a standard ECharts capability (`stack` on series). | **Workaround** Histogram series exists but stacked multi-series histogram layout needs verification; not as straightforward as ECharts stacked bars. | **Unknown/Workaround** Focused on financial panes; general stacked bar may require custom renderer. | **Custom** | **Documented** stacked bars supported in Recharts. |
| **Line charts for Fundamentals and Momentum Score** | **Documented** | **Documented** | **Documented** | **Custom** | **Documented** |
| **Sync hover across multiple chart components + tooltips on all charts** | **Documented** `echarts.connect` and/or linked axis/dispatchAction; shared tooltip axisPointer patterns. Demonstrated API exists (`echarts.connect` present in smoke). | **Workaround** Multiple charts can be synchronized manually by subscribing to crosshair/time-range events; no single built-in "connect charts" call documented in fetched pages. Feasible but custom. | **Unknown/Workaround** No clear authoritative evidence for syncing separate chart instances' hover tooltips. | **Custom** (React state/context) | **Workaround** Recharts `syncId` exists for some charts (used in unused NHB components) but limited/custom for this design. |
| **Future: more candlestick types extensible** | **Documented/Custom** Custom series allows new renderers; candlestick can be customized. | **Documented/Custom** Custom series plugins supported (`customSeriesDefaultOptions`, plugin docs). | **Workaround/Unknown** Has styles/overlays but custom candle type extensibility less explicit than ECharts/LC custom series. | **Custom** full control. | **Poor** |
| **Future: strategy drawings (VCP etc.) extensible** | **Good (Documented/Custom)** graphics/markLine/custom series allow arbitrary drawings. | **Good (Custom primitives/plugins)** primitives/plugins can implement drawings, but dev effort higher. | **Good (Documented)** overlay system exists; custom overlays possible. | **Good but manual** | **Poor** |
| **Accessibility** | **Documented (partial)** Canvas/SVG modes; ARIA/decal options exist in ECharts ecosystem; needs care. | **Workaround** Canvas-based; accessibility limited vs SVG/semantic; docs focus on canvas. | **Unknown** Canvas-based. | **Better potential** SVG/React semantics possible. | **Partial** SVG but tooltip/accessibility custom. |
| **Performance (large time series)** | **Documented** optimized for large datasets; canvas mode. | **Documented** high-performance canvas financial chart, lightweight. | **Documented** canvas, performance-focused. | **Depends** SVG can degrade with many nodes; Canvas possible via visx xychart/canvas hybrids limited. | **Moderate** SVG DOM nodes; fine for small/medium. |
| **Integration effort for this repo** | **Medium** New dep(s) + adapter layer; can replace both custom SVG and Recharts patterns with one system. React 18/Vite compatible. | **Medium-High** Great for LTB price chart but fundamentals/stacked/sync across separate components require extra composition; attribution requirement. | **Medium-High** Good for stock chart but less natural for NHB/general charts and cross-chart sync. | **High** rebuild most chart logic manually. | **Low for NHB, High for LTB** already present but insufficient for financial/interaction needs. |
| **Documentation / ecosystem** | **Strong** Apache project, large docs/examples. | **Strong** official docs/examples/plugins. | **Moderate** docs exist, smaller ecosystem. | **Strong** but low-level. | **Strong** general charts. |

## Scoring summary (practical)

| Dimension | ECharts | Lightweight Charts | KLineChart | Visx | Recharts |
|---|---:|---:|---:|---:|---:|
| License fit | 5 | 4 (attribution) | 4 (NOTICE attribution) | 5 | 5 |
| LTB financial fit | 4 | 4 | 4 | 2 | 1 |
| NHB/general chart fit | 5 | 2 | 2 | 4 | 4 |
| Required interactions (zoom/pan/touch) | 5 | 4 (verify touch details) | 4 | 2 | 1 |
| Custom drawings/extensibility | 5 | 4 | 4 | 5 | 2 |
| Sync across multiple chart components | 5 | 3 | 2 | 3 | 3 |
| Implementation effort/risk | 4 | 3 | 3 | 1 | 3 |
| **Overall fit for BOTH apps** | **4.7** | **3.4** | **3.3** | **2.9** | **2.4** |

*Scores are qualitative engineering judgments (1-5), not measurements.*

## Shortlist decision

**Shortlisted for Phase 4 PoC/validation:**
1. **Apache ECharts (+ echarts-for-react)** — best overall coverage for both apps and mandatory interaction/sync/stacked/custom requirements.
2. **TradingView Lightweight Charts** — best financial-native option for LTB price pane; evaluate as specialized option or hybrid.

**Not shortlisted (kept as fallback/reference):**
- KLineChart: viable license and financial features, but weaker fit for multi-chart sync/general fundamentals and React composition compared to ECharts; also NOTICE complexity.
- Visx: fallback only if library constraints unacceptable; too much custom work for required interactions.
- Recharts: baseline only; insufficient for LTB required financial interactions.

## Unresolved questions to validate in Phase 4
1. ECharts: can variable-volume candle width be implemented cleanly with `custom` series while keeping candlestick semantics (tooltip, axis, dataZoom)?
2. ECharts: can we sync hover/crosshair + tooltips across multiple chart components (separate React components/grids) in the same way LTB expects?
3. Lightweight Charts: can variable-width candles be approximated/implemented via custom series plugin without breaking built-in behaviors?
4. Lightweight Charts: confirm wheel zoom and pinch/double-touch behavior in actual browser (environment limitation may remain).
5. Both: recommended composition for LTB (single lib vs hybrid).

## End-of-phase evidence / closeout
- `git status --short` after phase: clean.
- No code changes made.
- Plan docs remain gitignored/untracked.

## Exit gate
**PASS** — Matrix covers all current/future requirements with evidence/statuses and sources. Shortlist justified (ECharts, Lightweight Charts). Unresolved items identified for Phase 4.