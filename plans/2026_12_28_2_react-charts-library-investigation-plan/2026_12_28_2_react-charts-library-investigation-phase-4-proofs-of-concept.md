# Phase 4 — Bounded Hands-on Proofs of Concept

## Date / repo state
- Date: 2026-12-28 (execution), system clock rolled to 2026-12-29 during session.
- Repo: `C:\Users\raval\source\repos\chiragjraval.github.io`, `main@0a4c6f7b8`.
- Pre-existing user changes at start: **none** (`git status --short` empty).
- Cleanup boundary: only temporary files created under `C:\Users\raval\AppData\Local\Temp\opencode\chart-poc-2026-12-28\` (outside repo). No repo files modified.

## Starting test/build evidence
- `apps/long-term-breakout-screener`: `npm test` → PASS (58 pass, 0 fail) (captured in Phase 3 start; no code changes since).
- `apps/nhb-residex-comparison`: `npm test` → PASS (11 pass, 0 fail).
- `apps/common-screener-components`: `npm test` → PASS (31 pass, 0 fail).

## Shortlisted candidates / exact capabilities to prove
Shortlist: **ECharts 6.0.0** and **TradingView Lightweight Charts 5.1.0**.

Capabilities to prove (bounded):
1. Package/API availability for key primitives (candles, histogram/volume, line, custom series, markers, connect/sync APIs).
2. Feasibility pattern for **variable-volume candle width** (LTB requirement) in ECharts custom series.
3. Feasibility pattern for **cross-chart sync** (ECharts connect / Lightweight Charts manual subscription).
4. React integration pattern (documented/code-level; no production app change).

## PoC setup (temporary, outside repo)
Created temp workspace: `C:\Users\raval\AppData\Local\Temp\opencode\chart-poc-2026-12-28\`

Commands:
- `npm init -y`
- `npm pkg set type=module`
- `npm install lightweight-charts@5.1.0 echarts@6.0.0`

Install result: success (added 5 packages; audited 6 packages). Versions confirmed by smoke test.

## PoC 1 — API smoke (node)

### Script
`smoke.mjs` imported `lightweight-charts` and `echarts` and checked key exports.

### Result (observed)
```json
{
  "lightweightCharts": {
    "version": "5.1.0",
    "hasCreateChart": true,
    "hasCandlestickSeries": true,
    "hasHistogramSeries": true,
    "hasLineSeries": true,
    "hasAreaSeries": true,
    "hasBaselineSeries": true,
    "hasCustomSeries": true,
    "sampleKeys": ["AreaSeries","BarSeries","BaselineSeries","CandlestickSeries","CrosshairMode","HistogramSeries","LineSeries","LineStyle","createChart","createChartEx","createSeriesMarkers","customSeriesDefaultOptions"]
  },
  "echarts": {
    "version": "6.0.0",
    "hasInit": true,
    "hasConnect": true,
    "hasUse": true
  }
}
```

**Conclusion:** both libraries expose the expected core APIs for this investigation (LC: chart/candles/histogram/line/markers/custom series; ECharts: init/connect/use).

## PoC 2 — ECharts variable-volume candle width pattern (code-level)

### Artifact
`poc-echarts-volume-candle.mjs` defined a `custom` series `renderItem` that computes candle body width from volume (`width = f(volume/maxVol)`) and draws wick+body.

### Execution
`node --input-type=module -e "import {volumeCandleCustomSeries,syncNote} ..."`

### Result
```json
{"type":"custom","hasRenderItem":true,"dims":["date","open","close","low","high","volume"],"syncNote":"Use echarts.connect(groupId) or shared axisPointer/dataZoom across chart instances."}
```

**Conclusion:** ECharts custom series can represent volume-weighted candle width. This is feasible but **custom work** (must also handle tooltip, dataZoom, hit-testing, progressive rendering, and visual parity). Native candlestick series does not expose volume-width.

## PoC 3 — Lightweight Charts composition/sync pattern (code-level)

### Artifact
`poc-lightweight-patterns.mjs` imported LC APIs and documented composition notes.

### Execution
`node --input-type=module -e "import {apiShape,syncNote,volumeWidthNote} ..."`

### Result
```json
{"apiShape":{"createChart":"function","CandlestickSeries":"object","HistogramSeries":"object","LineSeries":"object","createSeriesMarkers":"function"},"syncNote":"No built-in connect(); sync via subscribeCrosshairMove + setCrosshairPosition / subscribeVisibleLogicalRangeChange.","volumeWidthNote":"No native per-candle volume-width; would need custom series plugin implementing ICustomSeriesPaneView."}
```

**Conclusion:** LC supports the right financial primitives (candles, histogram volume, line indicators, markers). Variable-volume candle width is not native; possible only via custom series plugin. Cross-chart sync is manual (event subscription/propagation), feasible but custom.

## PoC 4 — Integration pattern assessment (documented)

### ECharts in React
- Pattern: `useRef` for DOM node + `echarts.init` in `useEffect`, `setOption` on data changes, `dispose` on cleanup; or use `echarts-for-react` (`<ReactECharts option={...} />`).
- Fits Vite/React 18 SPA. Supports multiple chart instances; sync via `echarts.connect(groupId)` or shared `axisPointer`/`dispatchAction`.

### Lightweight Charts in React
- Pattern: `useRef` + `createChart(container, options)` in `useEffect`, `addSeries` once, `setData/update` on changes, `remove()` cleanup.
- No official React wrapper; straightforward imperative wrapper component.

## Environment limitations (unverified hands-on)
- No browser/UI automation in this CLI session: **mouse-wheel zoom, pinch/double-touch zoom, and visual tooltip-sync behavior were not interactively demonstrated**. 
- Evidence for zoom/touch relied on official docs/feature claims:
  - ECharts: dataZoom/inside + mobile optimization (https://echarts.apache.org/en/feature.html)
  - Lightweight Charts: time scale interaction APIs (https://tradingview.github.io/lightweight-charts/docs/time-scale), panes/series docs.
  - KLineChart: mobile support/zoom anchor in changelog (https://klinecharts.com/en-US/guide/changelog).
- These interactions remain **documented but not browser-validated** here.

## Cleanup
- Temporary PoC workspace created outside repo: `C:\Users\raval\AppData\Local\Temp\opencode\chart-poc-2026-12-28\`.
- Cleanup action: removed the directory with PowerShell `Remove-Item -Recurse -Force`.
- Cleanup verification: `Test-Path` returned `False` (directory no longer exists). No repo files were created/modified.

## End-of-phase evidence / closeout
- `git status --short`: clean (no repo changes).
- No application/config/source dependency changes in repo.
- Temporary PoC workspace removed and verified.

## Exit gate
**PASS (with noted limitations)** — Critical unknowns narrowed by smoke/API/code-pattern PoCs: both ECharts and LC are feasible; volume-width candles require custom work in both (ECharts custom series is the clearer path); LC sync is manual; ECharts has built-in connect/axis sync primitives. Browser-level wheel/pinch/synced-tooltip UX remains unverified due environment limits. Temporary workspace removed.