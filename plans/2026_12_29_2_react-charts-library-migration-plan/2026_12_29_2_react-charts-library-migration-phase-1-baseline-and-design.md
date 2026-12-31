# Phase 1 — Baseline, Behavior Inventory, and Integration Design

## Status
- Phase: 1 (Baseline, Behavior Inventory, and Integration Design)
- Date: 2026-12-29
- Branch: `main`
- HEAD: `0a4c6f7b8 phase-6: add per-company progress logs to shared yfinance pipeline`
- Starting git state: clean (`git status --short` = empty)

## Starting evidence (captured before code changes)

Environment:
- Node: `v24.22.1`
- npm: `11.21.1`
- OS: Windows (win32)

Commands/results:
1. `cd apps/long-term-breakout-screener; npm test`
   - PASS (`node --test`): 58 tests, 0 fail, 0 skipped. Duration ~159ms.
2. `cd apps/long-term-breakout-screener; npm run build`
   - PASS (`vite v7.3.8`): 89 modules transformed. `build/assets/index-ChuetVc8.js` 296.82 kB (gzip 91.41 kB), CSS 279.23 kB. Built in 980ms.
3. `cd apps/nhb-residex-comparison; npm test`
   - PASS (`node --test`): 11 tests, 0 fail, 0 skipped. Duration ~94ms.
4. `cd apps/nhb-residex-comparison; npm run build`
   - PASS (`vite v7.3.8`): 39 modules transformed. `build/assets/index-KJXsdr1R.js` 188.27 kB (gzip 59.67 kB), CSS 246.97 kB. Built in 625ms.
5. `cd apps/common-screener-components; npm test`
   - PASS (`node --test`): 31 tests, 0 fail, 0 skipped. Duration ~134ms.

## Investigation findings carried forward (Phase 5)
- Recommendation: Apache ECharts (`echarts`, Apache-2.0) primary; optional `echarts-for-react` not required. Direct `echarts.init/setOption/dispose` is acceptable.
- PoC-confirmed APIs: ECharts 6.0.0 (`init/connect/use`), Lightweight Charts 5.1.0 (reference only).
- Unresolved risks to carry into implementation:
  - Browser-level wheel zoom / mobile pinch-double-touch / synced-tooltip UX not browser-validated in investigation.
  - Volume-weighted candle width requires custom renderer work (ECharts custom series feasible; standard candlestick fallback needed).
  - Visual parity for annotations/labels requires implementation care.

## Scope inventory

### LTB (`apps/long-term-breakout-screener`)
Chart components in scope:
- `src/components/charts/StockPriceVolumeMomentumChart.jsx` (main price+volume+momentum chart)
- `src/components/charts/IndexPriceMomentumChart.jsx` (index price+momentum chart)
- `src/components/charts/FundamentalsChart.jsx` (quarterly fundamentals chart)
- `src/components/charts/StockMomentumChart.jsx` (momentum-only chart)
- `src/components/charts/CandlestickSeries.jsx` (custom SVG candle renderer; will be replaced/removed if unused)
- `src/components/AnalysisAlignedCharts.jsx` (aligned yearly/weekly analysis charts)

Supporting chart/data/control modules in scope:
- `src/components/StockChartControls.jsx` (style/duration/scale/indicator/range controls)
- `src/components/BreakoutAnalysisTab.jsx`, `src/components/StockDetailPanel.jsx` (chart consumers/state owners)
- `src/utils/chartLayout.js`, `src/utils/chartPreferences.js`, `src/utils/stockChartData.js`, `src/utils/analysisMetrics.js`, `src/utils/detailData.js`, `src/utils/formatting.js`

Shared primitives currently used by LTB (via `@common-screener` alias to `apps/common-screener-components/src`):
- `charts/ChartFrame.jsx`, `charts/SyncedChartGroup.jsx`, `charts/useChartPointer.js`, `charts/useContainerWidth.js`, `charts/Pane.jsx`, `charts/Series.jsx`, `charts/Crosshair.jsx`, `charts/ChartTooltip.jsx`, `charts/tooltipPosition.js`, `charts/scales.js`, `charts/dateRange.js`, `charts/format.js`, `charts/colors.js`, `charts/paths.js`, `charts/pointerUtils.js`, `index.js` exports.

### NHB (`apps/nhb-residex-comparison`)
Chart components in scope:
- `src/components/MultiPaneChart.jsx` (active custom SVG 3-pane chart used by App)
- `src/components/RawSeriesChart.jsx`, `RebasedSeriesChart.jsx`, `RelativeSeriesChart.jsx` (Recharts charts; currently unused by App but in plan scope)
- `src/components/ChartSelectionOverlay.jsx` (Recharts overlay)
- `src/components/useChartRangeInteraction.js` (Recharts pointer/drag/touch selection hook)
- `src/components/ChartFrame.jsx` (local chart frame wrapper)
- `src/components/chartOptions.js`

Data/selection integration in scope:
- `src/App.jsx` (selection state, chart toggles, return analysis wiring)
- `src/utils/alignSeries.js`, `src/utils/returns.js`, `src/utils/dataClient.js` (data/selection; keep behavior intact)

## Behavior inventory (must preserve)

### LTB financial price charts (`StockPriceVolumeMomentumChart`, `IndexPriceMomentumChart`)
- Data: weekly parsed rows (`parseWeekly`/`parseDaily`), precomputed indicators/fields (`open/high/low/close/price`, `volume`, `volumeEma50`, `supertrend`, `ema50High/ema50Close/ema50Low`, `ema50` index, `momentumScore`).
- Styles: close line, simple candles, volume-width candles (width varies by volume). Daily/weekly duration (daily only when data+OHLC available).
- Scales: linear/log price scale toggle (log only when valid positive domain). Index chart currently log/linear with positive-domain guard.
- Panes/layout: price pane + volume pane in same chart; momentum in separate synced chart in stock view; index chart includes momentum pane in same frame.
- Indicators/overlays: Supertrend direction segments (bull/bear), EMA50 high/close/low (stock), EMA50 line (index), volume bars + volume EMA50 line, peak reference lines, breakout entry/exit markers + exit % labels.
- Interactions: hover crosshair/tooltip synced via `SyncedChartGroup`; range presets + dual slider (`StockChartControls` / SyncedChartGroup zoomable controls); responsive widths/tick density.
- Tooltip semantics: stock tooltip shows weekly/daily OHLC context, volume, Supertrend, EMA H/L/C, momentum, quarterly fundamentals join (from `StockDetailTooltip`/tooltip model tests).
- Gaps to add: real desktop wheel zoom and mobile pinch/double-touch zoom (currently slider/preset only).

### LTB fundamentals/momentum/analysis charts
- `FundamentalsChart`: quarterly bars for salesTtm and netProfitTtm + lines for salesDurability/netProfitDurability/fundamentalsScore; dual-axis (₹ Cr left, % right); active quarter tooltip. Current bars are overlaid (same baseline) — migration must implement stacked-bar requirement while preserving zero-baseline and negative-profit meaning.
- `StockMomentumChart`: momentum area+line (0-100), active point marker/tooltip.
- `AnalysisAlignedCharts`: synced yearly bars+line charts (breakout count stacked by ATH/non-ATH, avg return vs benchmark, win-rate, open-trades), year alignment, highlight selected year, detailed active-date tooltip. Handles empty/unavailable benchmark states.

### NHB charts
- `RawSeriesChart` / `RebasedSeriesChart` / `RelativeSeriesChart` (Recharts): line series for selected housing series + benchmark, quarter x-axis, tooltip formatting, legend toggles, selection overlay/preview, point/range selection via `useChartRangeInteraction` (mouse click, drag threshold, touch 1-finger tap, 2-finger range). Currently not rendered by `App.jsx` but in scope per plan.
- `MultiPaneChart` (active): 3 panes (relative/rebased/raw), series visibility toggles, maximize/restore pane, shared hover/crosshair tooltip across panes, click/tap point selection, mouse drag range selection, two-touch range selection, active selection highlight/labels, range return label, responsive SVG layout.
- Selection semantics: single quarter point or range (start/end index) feeds return analysis (`calculateSelectionReturns`/`buildReturnSeries`); clear selection control in App.
- Gaps to add: wheel zoom / pinch zoom must coexist clearly with existing selection gestures (no ambiguous interaction).

## Test mapping (must remain unchanged / extend)

Existing tests (baseline):
- LTB: `src/utils/detailData.test.js`, `chartLayout.test.js`, `chartPreferences.test.js`, `stockChartData.test.js`, `stockChartInteraction.test.js`, `analysisMetrics.test.js` (58 tests total) — data parsing/layout/preferences/chart math/tooltip model behavior.
- NHB: `src/utils/alignSeries.test.js`, `src/utils/returns.test.js` (11 tests) — data alignment and return calculations.
- common: `src/charts/format.test.js`, `scales.test.js`, `tooltipPosition.test.js`, `pointerUtils.test.js`, `dateRange.test.js`, `../components/filterModel.test.js`, `../components/statusPresentation.test.js`, `../data/client.test.js` (31 tests) — chart/data utility behavior.

Behavior => test coverage:
- Data parsing/alignment/returns: covered (keep passing).
- Chart option/data mapping: not covered currently (needs new focused tests in later phases).
- Custom volume-width candle geometry: not covered (Phase 3).
- Selection state conversion/gesture mapping (NHB): partially logic-only; needs focused tests where feasible (Phase 5).
- Browser interactions (wheel/pinch/touch drag/sync tooltips): manual/browser evidence required (Phases 3/5/6).

## Integration design decision

### Selected approach
- **Library:** `echarts` core (Apache-2.0), version to be pinned at implementation (verify current 6.x API; PoC used 6.0.0). No `echarts-for-react`.
- **React integration:** small local `EChart` wrapper component per app using `useRef` + `useEffect` for `echarts.init`, `setOption`, `ResizeObserver` resize, event binding/cleanup, and `dispose` on unmount. Avoids duplicate chart instances and React-root conflicts; gives explicit control for sync/selection events.
- **Dependency ownership:** add `echarts` dependency to `apps/long-term-breakout-screener/package.json` and `apps/nhb-residex-comparison/package.json` only (apps that import it). Update each app lockfile. Do not add to common-screener-components package.
- **Import/tree-shaking:** use `echarts/core` + explicit charts/components/renderers/features (`echarts/charts`, `echarts/components`, `echarts/renderers`, `echarts/features` as needed) to keep bundle controlled. Start with Canvas renderer; evaluate SVG renderer only where justified.
- **Shared boundary:** no new shared runtime abstraction required. LTB already uses `@common-screener` alias for existing primitives; NHB does not. Duplicating a tiny EChart lifecycle wrapper per app is acceptable to avoid Vite resolution/alias coupling. Shared pure helpers may be added only where clearly beneficial (decision point during Phase 2/4 when duplication is concrete).
- **Vite resolution:** each app resolves `echarts/*` from its own `node_modules` (normal). LTB keeps existing aliases; NHB keeps current config unless a narrow alias is proven necessary.

### Why this boundary
- Smallest safe boundary with no cross-app build coupling.
- Lifecycle correctness is localized and testable.
- Avoids adding `@common-screener` alias to NHB (which would create new cross-app source coupling) unless later proven necessary.

## Acceptance evidence definition

### Automated (required per phase/final)
- `apps/long-term-breakout-screener`: `npm test`, `npm run build`.
- `apps/nhb-residex-comparison`: `npm test`, `npm run build`.
- `apps/common-screener-components`: `npm test`.
- New focused unit tests for option/data conversion, volume-width geometry, selection/range mapping where feasible.

### Visual/interaction evidence (required where applicable)
- Desktop (Windows browser available in environment: Edge/Chrome expected): chart render, hover tooltip/crosshair, legend/toggle controls, range/zoom controls, wheel zoom, mouse drag selection (NHB), resize responsiveness.
- Mobile/touch: pinch zoom and double-touch/tap-range behaviors require a real touch device/browser. In this CLI environment, verify code paths and event handling where possible; record browser/device validation as performed or explicitly unverified with risk.
- Accessibility: chart container has accessible name/description (`aria-label`/title/desc or equivalent), non-pointer controls remain keyboard accessible, visible focus not regressed.
- Production build: Vite build passes; base paths remain `/financial-data-lab/long-term-breakout-screener/` and `/financial-data-lab/nhb-residex/`.

### Visual parity checks (manual checklist to execute during migration)
- LTB stock chart: close line/candles/volume-width modes; log/linear; volume bars+EMA; supertrend/EMA50 HLC; peak/breakout markers/labels; daily/weekly; momentum pane sync.
- LTB index chart: OHLC/line fallback; EMA50; peaks/breakouts; momentum pane.
- LTB fundamentals: stacked revenue/net-profit TTM bars, durability/fundamentals lines, dual axes, tooltip.
- LTB analysis: stacked ATH/non-ATH counts, avg return vs benchmark, win rate, open-trades, aligned hover/tooltip.
- NHB: raw/rebased/relative values, series toggles, pane visibility/focus, hover sync, point selection, drag range, touch range, return analysis updates.

## Phase 1 closeout

- End-of-phase evidence: no code changes made; starting tests/builds remain valid. Git status still clean except this untracked phase record? (phase record is under gitignored `plans/`).
- Exit gate: **PASS**.
  - Baselines recorded.
  - Behavior inventories recorded.
  - Integration boundary/dependency choices explicit.
  - Acceptance evidence defined.
- Commit/push: no tracked code changes in Phase 1; no code commit needed.
