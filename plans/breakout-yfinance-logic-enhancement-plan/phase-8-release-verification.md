# Phase 8 Release Verification - YFinance Logic and Chart Enhancements

Date: 2026-12-26
Verified code baseline: `5eb2f8e6f` (Phase 7 complete)

## Scope

Release checkpoint for all non-fundamentals/momentum enhancements from Phases 0-7:
weekly high peaks, close-above-peak-high breakouts with the 2% buffer and
Supertrend confirmation (EMA 50 fallback for close-only indices), weekly
Supertrend trade exits, daily and weekly HLC 50-EMAs and Supertrend, schema-4
documents, chart duration/style/indicator controls, required colors, persisted
preferences, tooltips, and schema-3/4 source compatibility. Fundamentals and
momentum scoring were intentionally left unchanged for this release.

## Production-build smoke test

The app was built with the deployment workflow's environment contract
(`VITE_BASE_PATH=/financial-data-lab/long-term-breakout-screener/`,
production YFinance and Screener data base URLs, and source toggle enabled).
A temporary production-like site served the built bundle from the production
route, schema-4 YFinance fixture data from
`/data/long-term-breakout-screener/yfinance/prod/`, and schema-3 close-only
Screener fixture data from `/data/long-term-breakout-screener/prod/`.

Headless Chrome desktop smoke checks passed:

- Default load uses **YFinance (OHLC)**, with the persisted chart defaults of
  weekly duration, volume candles, and all four indicators visible.
- XYZ known events render in the detail panel: peak high `2025-09-19 @ 150`,
  close breakout `2026-12-11 @ 160`, and the weekly Supertrend exit trade
  `2025-10-10 @ 132` (`CLOSED`, hold `8w`, return `+46.67%`). Fixture summary
  and detail verification also confirm XYZ has `openTradeCount = 1`.
- Weekly daily/weekly Supertrend and EMA 50 high/close/low values render in the
  chart, legend, and tooltips with the required colors (`#1b8a5a` Supertrend
  up/EMA 50 low, `#c0392b` Supertrend down, `#d97706` EMA 50 high, `#2563eb`
  EMA 50 close).
- Simple candles use uniform body widths, volume candles vary body widths
  monotonically within bounds, and close line removes candles while retaining
  the price line. Style changes persist in `localStorage`.
- Supertrend and EMA 50 high visibility toggles remove the series/description
  and persist, then restore all four indicators.
- Daily mode loads the schema-4 daily JSON document and renders daily candles,
  indicators, required colors, and daily tooltips; weekly tooltips show week
  labels and Supertrend direction. Tooltips remain finite-safe.
- Switching to **Screener** persists the source, falls back from the saved daily
  preference to weekly close line because the dataset is close-only, disables
  daily/candle styles, marks unavailable indicators, and keeps tabs usable.
- Switching back to YFinance restores the saved daily/volume-candle preferences.

A representative screenshot was captured at
`C:/Users/raval/AppData/Local/Temp/opencode/ltb-phase8-release.png`.
Phase 7 additionally validated the new bundle against the live production
schema-3 dataset and confirmed its OHLC volume-candle rendering, EMA 50
close-only availability, unavailable indicator labels, finite-safe tooltips,
and Screener close-line fallback.

## Fundamentals and momentum score confirmation

- `analytics.py` score calculations for absolute/relative momentum, TTM
  durability, and quarterly joining were not changed in Phases 1-7; the diff
  from the Phase 0 baseline commit adds indicators/breakout logic without
  modifying those score formulas or their input paths.
- The generated schema-4 fixture retains the Phase 0 baseline ABC values
  exactly: momentum score `93.36283185840708` and fundamentals score `100.0`.
  XYZ historical trade scores remain momentum `100.0` and fundamentals `100.0`,
  with latest momentum `87.16814159292035` and fundamentals `100.0`.
- Existing score tests passed: `test_indicator_dual_momentum_and_ema_volume`
  and `test_durability_ttm_scores_and_quarter_join`; the full Python suite
  passed (`83 passed`) along with LTB frontend (`52 passed`), shared frontend
  (`30 passed`), production build, test-mode pipeline validation, and
  Java/Screener regression tests (`63` tests).

## Remaining questions or defects

None in the non-score implementation scope. Publishing the schema-4 production
dataset remains the controlled rollout action documented in
`docs/deployment.md`; the new frontend accepts both schema 3 and schema 4, and
the production-build/schema-4 artifact smoke and live schema-3 compatibility
checks both pass.
