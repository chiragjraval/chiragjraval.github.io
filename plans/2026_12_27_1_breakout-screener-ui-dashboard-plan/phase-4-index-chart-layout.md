# Phase 4 - Index-specific chart behavior

Date: 2026-12-27
Status: Complete

## Scope

- Index chart OHLC candlestick mode when valid OHLC data exists.
- Preserve weekly close-line fallback for close-only index data.
- Keep full-width index detail chart (no fundamentals column).

## Baseline evidence (before changes)

- `npm test` (apps/long-term-breakout-screener): PASS (57/57).

## Implementation notes

- `IndexPriceMomentumChart.jsx`: detects OHLC via `hasCompleteOhlc(weekly)`; renders `CandlestickSeries` when OHLC present, otherwise existing weekly close `LineSeries`. Includes OHLC values in price domain and uses close/price fallback for active marker.
- `IndexDetailPanel.jsx`: shows legend label "OHLC candles" vs "Price" based on OHLC presence; index layout remains full-width (single chart card, no fundamentals panel).
- `stockChartData.test.js`: added focused test for close-only fallback and valid/invalid OHLC detection.

## Changed files (tracked)

- `apps/long-term-breakout-screener/src/components/charts/IndexPriceMomentumChart.jsx`
- `apps/long-term-breakout-screener/src/components/IndexDetailPanel.jsx`
- `apps/long-term-breakout-screener/src/utils/stockChartData.test.js`

## Validation

- `npm test` (apps/long-term-breakout-screener): PASS (58/58).
- `npm run build` (apps/long-term-breakout-screener): PASS.

## Notes / limitations

- Bundled test datasets contain close-only index rows (no OHLC). OHLC rendering path is covered by detection logic/test and code path; no real OHLC index fixture exists in repo data.
- CLI session: no browser screenshot.

## Exit gate

- [x] OHLC-backed indices render candlesticks; close-only indices render weekly-close line.
- [x] Index details use full width and do not render empty/irrelevant fundamentals panels.
- [x] Both modes preserve breakout context and synchronized interactions (shared chart group/logic); tests/build pass.

## Closeout

- Plan/phase docs local only (ignored).
- Scoped implementation committed and pushed.
- Main plan checklist/progress log updated locally.
