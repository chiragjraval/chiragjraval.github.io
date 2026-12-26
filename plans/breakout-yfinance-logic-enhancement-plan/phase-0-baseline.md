# Phase 0 Baseline - YFinance Logic and Chart Enhancement

Date: 2026-12-26

## Baseline test results

| Suite | Command | Result |
|-------|---------|--------|
| Python pipeline | `.venv\Scripts\python.exe -m pytest tests -q` in `pipelines/long-term-breakout-screener-yfinance` | 71 passed |
| LTB frontend | `npm test` in `apps/long-term-breakout-screener` | 34 passed |
| Shared frontend library | `npm test` in `apps/common-screener-components` | 30 passed |

## Current YFinance analysis behavior

- Source modules reviewed: `analytics.py`, `dataset.py`, `yfinance_client.py`, `validation.py`.
- Breakout timeframe: weekly only, represented by `IndicatorSeries` rows built from `CollectedStock.weekly_bars`.
- SMA/EMA: `calculate_ema(values, 50)` seeds with the simple average of the first 50 valid values, resets to `None` on null/non-finite input, and returns `None` during warm-up.
- Peak detection: 5-neighbor local peak rule (`PEAK_NEIGHBOR_WEEKS = 5`), currently comparing `series.row(index).price`, which is the weekly close.
- ATH: peak is ATH when `peak_price >= max(price[0..index]) - 1e-9`; evaluated at peak formation using closes.
- Breakout confirmation: scans later weekly rows and accepts the first row where:
  - `close >= peak_close * 1.02 - 1e-9` (2% breakout buffer), and
  - `ema50 is not None and close > ema50`.
- Entry price: breakout candle close. `weeksToBreak = breakout_index - peak_index`; long-term when `>= 50` weeks.
- Trade exit: scans after the breakout candle for the first weekly row with `close < ema50`; otherwise status `OPEN`, exit date `asOfWeek`, exit price latest close.
- Duplicate breakouts: deduplicated by `(breakoutDate, entryPrice)`, preferring the older peak (larger `weeksToBreak`, then earlier `peakDate`, then smaller `eventId`).
- Fundamentals join: latest `QuarterlyDurabilityRow` on or before breakout date. Momentum score is taken from the breakout week row.
- Indices: built from Screener weekly close-only points; no OHLC, no daily indicator document.

## Current persisted data contract

- `SCHEMA_VERSION = 3`.
- Weekly stock columns: `date`, `price`, `open`, `high`, `low`, `close`, `ema50`, `volume`, `volumeEma50`, `momentumScore`.
- Daily stock columns: `date`, `open`, `high`, `low`, `close`, `volume`.
- Weekly index columns: `date`, `price`, `ema50`, `momentumScore`.
- Quarterly columns (`QUARTERLY_COLUMNS`): date, sales/gpm/opm/npm, gross/operating/net profit, their TTM values, durability fields, `fundamentalsScore`, `priorQuarterCount`.
- Output paths under the configured root:
  - `summary.json`, `breakouts.json`
  - `details/stocks/<screenerCompanyId>.json`
  - `details/indices/<indexId>.json`
  - `daily/stocks/<screenerCompanyId>.json`
- Daily rows are filtered to `<= asOfWeek`; weekly bars are aligned to benchmark Friday stamps and filtered to `<= asOfWeek`.
- JSON writes use `allow_nan=False`; validation rejects non-finite numbers.
- Retry flow: `write_retry_dataset` writes only updated stock detail/daily files plus summary/breakouts; `apply_retry_merge` deep-copies existing documents and replaces updated stocks.

## Current frontend chart and detail loading behavior

- `StockDetailLoader` loads only the weekly detail file (`summaryStock.detailFile` / `detailFile`) through `dataClient.loadDetail`; `dailyFile` is not loaded.
- `detailData.js` exposes `parseWeekly`, `parseQuarterly`, `buildChartData`, `buildBreakoutMatches`; columnar rows are converted to objects and numeric strings to nullable numbers.
- `StockDetailPanel` renders one synced chart group using `weeklyDates`, with `StockPriceVolumeMomentumChart` plus `FundamentalsChart`; tooltips are keyed by active date and use weekly rows.
- `StockPriceVolumeMomentumChart` uses three panes (price 56%, volume 22%, momentum 22%) and draws:
  - a close `LineSeries` (`price`),
  - dashed `ema50` line,
  - peak segments,
  - entry/exit markers,
  - volume bars + volume EMA,
  - momentum area/line.
- There is no daily/weekly duration control, no candle-style selector, no indicator visibility control, no Supertrend or HLC EMA rendering.
- `COLORS` in `apps/common-screener-components/src/charts/colors.js` is the centralized palette. Existing `ema50` is `#d97706` (orange); price is `#145da0` (blue); positive is `#1b8a5a` (green); negative is `#c0392b` (red).
- Chart layout helpers: `STOCK_CHART_MARGINS`, `splitPlotHeight`, `buildDateTicks`, `computeBarWidth`, `clampLabelPosition`.

## Representative baseline fixture outputs

From `data/long-term-breakout-screener/yfinance/test` (schema v3, `asOfWeek = 2026-12-11`):

- Stock `100` (ABC), 140 weekly and 140 daily rows:
  - Peak: `2026-10-02 @ 100.0` (close-based), status `BROKEN`, breakout `2026-12-11`.
  - Breakout: entry `103.0`, weeksToBreak `10`, `isLongTerm=false`, `isAth=true`, status `OPEN`, exitDate `2026-12-11`, exitPrice `103.0`, holdWeeks `0`, returnPct `0.0`, momentumScore ~`93.36`, fundamentalsScore `100.0`.
- Stock `2726` (XYZ), 140 weekly and 140 daily rows:
  - Peaks: `2024-06-21 @ 80.0` and `2025-09-19 @ 150.0`, both `BROKEN`.
  - Breakout 1 (long-term): entry `90.0` on `2025-08-15`, weeksToBreak `60`, exit date `2026-12-11`, exit price `160.0`, holdWeeks `69`, returnPct ~`77.78` (still OPEN; EMA50 never crossed below).
  - Breakout 2 (long-term): entry `160.0` on `2026-12-11`, weeksToBreak `64`, OPEN, holdWeeks `0`, returnPct `0.0`.
- Index `nifty-50`: 140 weekly rows, columns `date, price, ema50, momentumScore`.

Unit fixture `test_peak_breakout_buffer_exit_and_fundamental_join`:
- Peak `rows[5]` at `100.0`; breakout at `rows[12]` with close `102.5` (>= 102.0 buffer, above EMA 95.0).
- Exit at `rows[13]` because close `100.0 < EMA 105.0`; holdWeeks `1`; return `(100/102.5 - 1) * 100`; fundamentals quarter joined `2025-01-31`.

## Confirmed enhancement decisions recorded for later phases

- Breakout logic stays weekly; peaks use weekly `high`, breakout confirmed when weekly `close` is strictly higher than peak `high` (existing 2% buffer remains, and the entry filter requires close above weekly Supertrend rather than EMA50; close-only indices without Supertrend retain the EMA50 fallback).
- Open trades trail weekly Supertrend and close on the first weekly close below weekly Supertrend.
- Supertrend parameters: ATR period 10, multiplier 3.0, applied to adjusted daily and aggregated weekly OHLC.
- HLC 50-EMAs: `ema50High`, `ema50Close` (compatibility alias `ema50`), `ema50Low`; null until 50 valid observations.
- Indicator metadata persisted: EMA period 50, Supertrend ATR period 10 and multiplier 3.0; spread metadata included in weekly and daily detail documents.
- Schema version bump planned from `3` to `4` when additive indicator fields land.
- Planned additive weekly stock columns: `ema50High`, `ema50Low`, `supertrend`, `supertrendDirection` (append only; retain `ema50` as close EMA).
- Planned additive daily stock columns: `ema50High`, `ema50Low`, `ema50`, `supertrend`, `supertrendDirection` (append after `volume`).
- Supertrend direction serialized as `UP` / `DOWN` (null during warm-up); line value `supertrend` null during warm-up.
- Indices remain close-only unless OHLC becomes available; do not fabricate OHLC or indicator values.
- Chart defaults: duration weekly, style volume candles, Supertrend + all HLC 50-EMAs visible; preferences persisted in `localStorage`.
- Chart colors: Supertrend up/green, down/red; EMA50 high orange, close blue, low green.
- Volume candles: standard OHLC candle body + wick; body thickness scales monotonically with volume within a bounded min/max thickness; no separate volume pane.
