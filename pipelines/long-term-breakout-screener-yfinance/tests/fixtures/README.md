# YFinance pipeline test fixtures

Captured on 2026-12-25 for Phase 0 of the yfinance pipeline.

## yfinance daily fixtures

All files were produced with `yfinance` 1.9.0, `pandas` 3.1.2, `interval="1d"`, and
`auto_adjust=False`. Columns: `Date, Open, High, Low, Close, Adj Close, Volume,
Dividends, Stock Splits`.

- `yfinance/RELIANCE.NS_daily_2023-07-10_2023-07-28.csv`
  - Around the Reliance/Jio Financial demerger ex-date (2023-07-20).
  - Demonstrates that Yahoo's split/demerger-adjusted `Close` already aligns with
    Screener before the demerger; no override should be applied.
- `yfinance/360ONE.NS_daily_2023-02-17_2023-03-10.csv`
  - Around the 360 ONE 2:1 split (2023-03-02).
  - Useful for testing split-adjusted OHLC and for checking that `auto_adjust=False`
    keeps `Close` split-adjusted but not dividend-adjusted.
- `yfinance/DISAQ.BO_daily_2026-07-01_2026-12-24.csv`
  - Recent BSE history, including the 2026-08-05 dividend.
  - Includes the 2026-12-24 Yahoo row whose OHLC is `NaN` while volume is non-zero.
    Normalization tests must drop/repair invalid rows like this before weekly
    aggregation.
- `yfinance/NSEI_daily_2026-12-01_2026-12-23.csv`
  - Small daily index sample for `^NSEI`; verifies index OHLCV shape.
  - Index source decision still keeps Screener as the initial pipeline index source.
- `pipeline/yfinance/ABC.NS.csv` and `pipeline/yfinance/XYZ.NS.csv`
  - Deterministic synthetic 140-week fixture series for the local ABC (`100`) and
    XYZ (`2726`) pipeline companies.
  - Bars carry varied open/high/low/close values, mixed bullish/bearish
    candles, visible wicks, and non-monotonic volume with low-volume stretches
    and high-volume event spikes (up to ~1.2M-1.5M) so chart styling and
    volume-candle widths can be visually verified.
  - Key breakout/peak/exit dates and prices used by the pipeline contract tests
    are intentionally preserved, including XYZ's 2025 long-term trade and
    ABC/XYZ December 2026 breakouts.

## Screener weekly chart fixtures

Raw Screener chart API responses (`Price-DMA50-DMA200-Volume` datasets) copied
without modification from the live endpoint:

- `screener/RELIANCE-2726-weekly-chart.json`
  - `https://www.screener.in/api/company/2726/chart/?q=Price-DMA50-DMA200-Volume&days=10000&consolidated=true`
- `screener/360ONE-1274695-weekly-chart.json`
  - `https://www.screener.in/api/company/1274695/chart/?q=Price-DMA50-DMA200-Volume&days=10000&consolidated=true`
- `screener/DISAQ-834-weekly-chart.json`
  - `https://www.screener.in/api/company/834/chart/?q=Price-DMA50-DMA200-Volume&days=10000&consolidated=true`
  - Screener code `500068` redirects to the `DISAQ` page with company ID `834`.

These fixtures support later parser, adjustment, weekly-aggregation, and
override tests in the Python pipeline.
