# Phase 1 — Baseline / Scope

## Date / repo state
- Date: 2026-12-28 (local environment)
- Repo: `C:\Users\raval\source\repos\chiragjraval.github.io`
- Branch: `main`
- HEAD: `0a4c6f7b8 phase-6: add per-company progress logs to shared yfinance pipeline`
- Starting working tree: clean (`git status --short` = no output)
- Plan docs gitignored: confirmed (`.gitignore` contains `/plans/`); `git check-ignore -v plans/.../execution-plan.md` matches.

## Starting test/build evidence (both target apps + shared package)

### Commands run (starting)
1. `apps/long-term-breakout-screener`: `npm test`
2. `apps/nhb-residex-comparison`: `npm test`
3. `apps/common-screener-components`: `npm test` (shared chart/component dependency used by LTB app)
4. `apps/long-term-breakout-screener`: `npm run build`
5. `apps/nhb-residex-comparison`: `npm run build`

### Results
- LTB tests: PASS (`node --test`) — 58 tests, 0 fail, 0 skipped. Duration ~205ms.
- NHB tests: PASS (`node --test`) — 11 tests, 0 fail, 0 skipped. Duration ~123ms.
- common-screener-components tests: PASS (`node --test`) — 31 tests, 0 fail, 0 skipped. Duration ~175ms.
- LTB build: PASS (`vite build`, vite v7.3.8) — 89 modules transformed; `build/assets/index-BxUFaYh9.js` 296.94 kB (gzip 91.48 kB), CSS 279.23 kB.
- NHB build: PASS (`vite build`, vite v7.3.8) — 39 modules transformed; `build/assets/index-KJXsdr1R.js` 188.27 kB (gzip 59.67 kB), CSS 246.97 kB.
- Lint: no lint script configured in either target app or common-screener-components (scripts are `dev/build/preview/test`; common has only `test`).

### Notes
- `build/` outputs are gitignored in both apps (`git check-ignore` matched `.gitignore:33:build/`). Build commands refreshed local build artifacts but did not create tracked source changes.
- Node modules already present in both apps.

## Investigation scope (Phase 1)

Target apps:
- `apps/long-term-breakout-screener/` (React 18 + Vite 7, custom SVG charts via shared `common-screener-components`)
- `apps/nhb-residex-comparison/` (React 18 + Vite 7, `recharts` dependency present; main comparison chart is custom SVG `MultiPaneChart`; unused/legacy recharts chart components also exist)

Out of scope: production implementation, dependency upgrades, committing plan docs.

## App baseline / current chart implementation

### 1) `apps/long-term-breakout-screener`

**Stack / setup**
- React `^18.3.1`, react-dom `^18.3.1`, Vite `^7.2.4`, Bootstrap `^5.3.8`. No charting library dependency.
- Uses source-only shared package `apps/common-screener-components` (aliased as `@common-screener` in imports) for chart primitives/utilities.

**Current chart architecture**
- Shared primitives (`common-screener-components/src/charts`): `ChartFrame` (SVG container + plot sizing + clipping + active crosshair), `Pane`, `LineSeries`, `AreaSeries`, `BarSeries`, `PointMarker`, `Segment`, `Crosshair`, `ChartTooltip`, `SyncedChartGroup`, `useChartPointer`, `useContainerWidth`, scales (`linearScale`, `logScale`, date scales), paths, `dateRange` helpers.
- App-specific charts (`src/components/charts`):
  - `StockPriceVolumeMomentumChart.jsx`: main stock chart (price pane + volume pane in one SVG frame). Supports `closeLine`, `simpleCandles`, `volumeCandles` styles; log/linear price scale; daily/weekly duration; indicator toggles (Supertrend, EMA50 high/close/low); renders peak/breakout reference segments, breakout entry/exit markers with labels, volume bars, weekly volume EMA line, OHLC candles, and supertrend direction segments.
  - `CandlestickSeries.jsx`: custom SVG candlestick renderer (wick + body) from OHLC rows.
  - `FundamentalsChart.jsx`: quarterly revenue/net-profit TTM bars + durability/score lines on dual axes (left money axis, right % axis) in one frame.
  - `StockMomentumChart.jsx`: momentum score area+line chart (0-100) in separate frame.
  - `IndexPriceMomentumChart.jsx`: index price/momentum chart (not fully inspected line-by-line in Phase 1, but same architecture).
  - `AnalysisAlignedCharts.jsx`: 4-pane aligned yearly/weekly analysis chart (stacked-style ATH/non-ATH bars by composition, average return vs benchmark line, win-rate line, open-trades area/line) inside `SyncedChartGroup`.

**Data shapes (observed)**
- Weekly/detail rows: date + OHLC/close/price, volume, volumeEma50, supertrend, ema50/ema50High/ema50Low, momentumScore, etc. (parsed via `parseWeekly`/`parseDaily`).
- Breakouts: breakoutDate/entryPrice/exitDate/exitPrice/returnPct/isLongTerm/eventId.
- Peaks: peakDate/peakPrice/status/breakoutDate.
- Quarterly fundamentals: date, salesTtm, netProfitTtm, salesDurability, netProfitDurability, fundamentalsScore.

**Current interaction behavior**
- Hover/crosshair: pointer-move/touch via `useChartPointer`; nearest-date snapping; `ChartFrame` shows vertical crosshair.
- Tooltip sync across charts: `SyncedChartGroup` owns `activeDate` + pointer position and renders tooltip(s); multiple charts under one group sync by date.
- Zoom/range: `SyncedChartGroup` provides slider-based start/end index range + preset buttons (`1Y/3Y/5Y/10Y/All` depending config) and reset; LTB also has custom `StockChartControls` with its own range presets/dual slider controlling chart domain.
- No mouse-wheel zoom. No pinch zoom. No drag-pan. SVG uses `touchAction: 'pan-y'`.
- Responsive sizing: `useContainerWidth` + ResizeObserver; chart heights/margins adapt by width; tick density adapts.

**Notable implementation details/gaps relevant to requirements**
- Volume-weighted candle width is implemented via custom x mapping (`createVolumeCandleXScale`) and per-row widths passed to `CandlestickSeries`.
- Volume is rendered in same chart frame as price (separate pane split) and bar width follows candle width in volume-candle mode.
- Custom drawings supported by composing SVG primitives manually (segments, markers, labels) — flexible but bespoke.
- Fundamentals chart currently draws revenue and net-profit bars from the same baseline (`baselineY`) as separate `BarSeries` calls (overlay), not true stacked bars; visually may overlap depending on values.
- Tooltip content is custom-built per chart group (not a built-in chart-library tooltip).

### 2) `apps/nhb-residex-comparison`

**Stack / setup**
- React `^18.3.1`, react-dom `^18.3.1`, Vite `^7.2.4`, Bootstrap `^5.3.8`, **`recharts` `^3.5.1`**.
- Also has `common-screener-components`-style utilities? (No direct dependency declared; app has local components/utils.)

**Current chart architecture**
- Main chart used by `App.jsx`: `components/MultiPaneChart.jsx` (custom SVG, not Recharts). Renders 3 aligned panes in one SVG: rebased, relative, raw. Supports series visibility (pane toggles), pane maximize/restore, hover tooltip, point selection, drag range selection (mouse), and 2-touch range selection (touch). Uses shared x-axis domain over aligned quarter-end data.
- Recharts-based components exist but are not used by `App.jsx`: `RawSeriesChart.jsx`, `RebasedSeriesChart.jsx`, `RelativeSeriesChart.jsx` plus `useChartRangeInteraction.js` (Recharts hook/bridge), `ChartSelectionOverlay.jsx`, `ChartFrame.jsx`, `chartOptions.js`. These implement Recharts `LineChart` with `syncId` and custom mouse/touch range selection bridge.
- Data alignment/returns logic in `utils/alignSeries.js`, `utils/returns.js`.

**Data shapes (observed)**
- Aligned rows keyed by quarter end (`quarterEnd`) with per-series fields: `price_<id>`, `rebased_<id>`, `ratio_<id>`, plus benchmarkValue/benchmarkRebased/benchmarkDate.
- Selection model: point or range (`startIndex/endIndex`).

**Current interaction behavior**
- Main MultiPaneChart: hover nearest quarter by pointer x; touch anchor tooltip positioning; click/tap selects point; mouse drag selects range; two-touch selects range. Tooltip shows all series values across panes (single unified tooltip). Cross-pane hover is inherent (single SVG / shared x).
- No mouse-wheel zoom. No pinch zoom for scale (two-touch is used for range selection, not zoom). No pan.
- Recharts components (unused) use `syncId="nhb-residex-date"` and custom interaction hook for range selection; no wheel/pinch zoom.

**Notable implementation details/gaps relevant to requirements**
- Very custom interaction model (range selection tied to return analysis) — replacement library must support custom interaction hooks or be composable.
- Unified tooltip across multiple panes is currently easy because it's one SVG; requirement states "sync hover across multiple chart components..." which is stricter when charts are separate components.
- Recharts is already a dependency but current production path is custom SVG; this matters for migration/integration evaluation.

## Requirement-to-baseline mapping (scope trace)

| Requirement | LTB baseline | NHB baseline | Evaluation implication |
|---|---|---|---|
| Simple candles | Custom SVG candles supported | N/A | Must support standard candlesticks |
| Volume candles (thickness/width varies by volume) | Supported via custom x-scale/widths | N/A | Must support variable-width candles or custom rendering hook |
| Line/area price chart | Close line + area used (momentum) | Line charts (custom + recharts components exist) | Basic |
| Volume at bottom of same price chart as bar chart | Supported (split panes in one frame) | N/A | Need shared x-axis / multi-pane or composite layout |
| Render precomputed indicator series (Supertrend, EMA50 H/L/C) | Supported (line segments/lines) | N/A | Must plot arbitrary precomputed series/segments |
| Zoom in/out desktop mouse wheel + mobile pinch/double-touch | **Not supported** (slider/preset range only) | **Not supported** (drag range selection; no zoom) | Key gap / mandatory capability to validate |
| Custom line segments / drawings (breakouts, candlestick patterns, arrows, labels) | Supported via custom SVG primitives | Selection overlays only | Must support annotations/custom primitives or overlay layer |
| Stacked bar chart for fundamentals (Sales/Revenue TTM, Net Profit TTM) | Bars exist but currently overlayed (separate series, same baseline) | N/A | Must support true stacked bars |
| Line charts for Fundamentals and Momentum Score | Supported | Line charts supported | Basic |
| Sync hover across multiple chart components and show tooltips on all charts | Supported via `SyncedChartGroup` (shared activeDate) for separate chart frames | Single multi-pane SVG gives unified hover/tooltip; unused recharts components use syncId | Must support cross-chart sync + coordinated tooltips |
| Future: more candlestick types | Custom renderer currently; extensibility depends on library | N/A | Evaluate extension/custom series API |
| Future: different strategy drawings (VCP etc.) | Manual SVG primitives today | Manual SVG today | Evaluate annotation/drawing primitives |

## Constraints affecting candidate evaluation
- **Framework/runtime:** React 18.3.1, Vite 7, ESM (`type":"module"`), browser-rendered SPAs; no SSR requirement observed.
- **Current rendering model:** custom SVG (LTB/shared) and mixed custom SVG + Recharts dependency (NHB). Migration cost matters.
- **Data volume/shape:** time-series price candles/weekly-daily rows, quarterly fundamentals, yearly aggregates; precomputed indicators; annotation events (breakouts/peaks). Needs to handle typical equity history (multi-year daily/weekly) smoothly.
- **Interaction gaps to close:** true mouse-wheel zoom and mobile pinch/double-touch zoom (current apps use sliders/range selection instead).
- **Composability needs:** multiple synchronized panes/components (price+volume+momentum+fundamentals), custom markers/labels/segments, variable candle width.
- **Accessibility/responsiveness:** current charts use SVG `role="img"`, aria labels, responsive widths; candidate should not regress keyboard/screen-reader/basic semantics and must handle responsive containers.
- **Licensing gate (mandatory):** only candidates with verified free-to-use license compatible with intended use advance. Must record authoritative source/license link and restrictions (commercial use, attribution, source redistribution, paid-feature gates).
- **No code/dependency changes allowed to remain** from investigation.

## Candidate comparison method / evidence format (for Phases 2-5)

### Comparison dimensions (score/record per candidate)
1. **License/free-to-use (gate):** SPDX/license name, source URL (repo LICENSE / official license page), commercial-use allowed? attribution/notice requirements? copyleft/redistribution constraints? paid-tier feature gating? Status: Pass / Fail / Unresolved.
2. **React compatibility & integration:** official React wrapper or idiomatic React usage, React 18 support, SSR constraints (note only), bundle/dep footprint, docs quality.
3. **Financial chart coverage:** candlesticks, OHLC bars, volume bars, line/area, multi-pane/composite, variable candle width/custom bar width.
4. **Indicator/custom series:** arbitrary line/area/segment series from precomputed data; multi-series layering; custom renderers.
5. **Interaction:** mouse-wheel zoom, pinch zoom, double-tap/double-click zoom, pan/drag, crosshair/tooltip sync across multiple charts, touch behavior.
6. **Annotations/drawings/extensibility:** labels/markers/arrows/segments/shapes, custom drawing API, plugin/primitive extensibility for future candlestick types and VCP drawings.
7. **Fundamental/general chart coverage:** stacked bars, grouped bars, dual axis, line+bar combos.
8. **Quality/non-functional:** maintenance/activity, TS/types, accessibility support, performance notes (large datasets), responsiveness, documentation/examples.
9. **Fit for this repo:** migration effort from custom SVG/Recharts, ability to coexist, risk.

### Evidence format (to use in phase docs)
For each material claim capture:
- `Claim`
- `Status`: `Documented` / `Demonstrated` / `Workaround` / `Unsupported` / `Unknown`
- `Evidence`: URL(s) / local test / code sample reference
- `Notes`: version/date, constraints, caveats

Phase 2 will use a candidate table (name, version checked, license, source, React support, initial fit, gate result).
Phase 3 will use a requirement matrix with one row per requirement/capability and columns per candidate.
Phase 4 will record PoC steps, environment, observed result, and cleanup verification.

## End-of-phase evidence / closeout

### End commands/results
- `git status --short` after baseline inspection/builds: clean (no output).
- No source code changes made during Phase 1 (inspection/read-only commands + builds only; build output is gitignored).

### Checklist status
- [x] Captured relevant starting test/build evidence for both target apps (and shared component package) and recorded unavailable command (lint) as not configured.
- [x] Created phase document and recorded date, repo state, commands, results, and investigation scope.
- [x] Inspected both target apps' chart implementations, data shapes, React setup, and interaction behavior.
- [x] Inventoried chart use cases and mapped to requirements.
- [x] Recorded relevant constraints affecting evaluation.
- [x] Defined consistent candidate comparison method and evidence format.
- [x] Captured end-of-phase evidence (`git status` clean).
- [x] Confirmed plan docs are gitignored/untracked; not committed.
- [x] Confirmed no investigation code changes made in this phase.

## Exit gate
**PASS** — Both app contexts and applicable baseline evidence are documented, and evaluation scope is traceable to requirements. No blocking questions.
