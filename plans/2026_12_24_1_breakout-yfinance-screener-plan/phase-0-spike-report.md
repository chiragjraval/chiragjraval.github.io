# Phase 0 Spike Report — YFinance Parallel Pipeline

Date: 2026-12-25

Status: Complete. Phase 0 decisions and artifacts are ready for Phase 1.

## 1. Environment and method

- Python 3.13.17 installed locally.
- Temporary venv with `yfinance==1.9.0`, `pandas==3.1.2`, `numpy==2.5.5`.
- Stock history fetched from both NSE and BSE Yahoo symbols with `period="max"`,
  `interval="1d"`, and both `auto_adjust=False` and `auto_adjust=True`.
- Screener weekly chart data fetched from:

  `https://www.screener.in/api/company/<id>/chart/?q=Price-DMA50-DMA200-Volume&days=10000&consolidated=true`

- Screener company IDs resolved from company pages:
  - `RELIANCE` → `2726` (`/company/RELIANCE/consolidated/`)
  - `360ONE` → `1274695` (`/company/360ONE/consolidated/`)
  - `500068` redirects to `DISAQ` → `834` (`/company/DISAQ/consolidated/`)

Data was current through 2026-12-24; most Yahoo symbols returned a final
2026-12-24 row with `NaN` OHLC and non-zero volume. That row must be filtered or
validated before aggregation.

## 2. Stock sample spike

### 2.1 NSE/BSE history length and selection

Valid rows are those with a non-null `Close` after fetching `auto_adjust=False`.

| Screener ID / code | Symbol | Raw rows | Valid rows | Valid range | Last valid close | Decision |
|---|---|---:|---:|---|---:|---|
| `2726` / RELIANCE | `RELIANCE.NS` | 7772 | 7771 | 1996-01-01..2026-12-23 | 1235.00 | Select NSE |
| `2726` / RELIANCE | `RELIANCE.BO` | 29 | 28 | 2026-11-13..2026-12-23 | 1233.90 | Reject (too short) |
| `360ONE` / 360ONE | `360ONE.NS` | 1797 | 1796 | 2019-09-19..2026-12-23 | 1262.00 | Select NSE |
| `360ONE` / 360ONE | `360ONE.BO` | 1795 | 1794 | 2019-09-19..2026-12-23 | 1258.05 | Reject (2 fewer bars) |
| `834` / DISAQ | `DISAQ.NS` | 170 | 170 | 2026-04-21..2026-12-24 | 11052.00 | Reject (too short) |
| `834` / DISAQ | `DISAQ.BO` | 6508 | 6507 | 2000-11-03..2026-12-23 | 11249.95 | Select BSE |

Findings:

- Explicit NSE/BSE dual-fetch and longer-history selection is required. It
  changes the selected exchange for DISAQ (`DISAQ.BO` is the only long history).
- For 360ONE, NSE and BSE start on the same date; NSE has 2 more valid bars and
  wins the tie-break.
- Never mix NSE and BSE bars for one company. The DISAQ example also shows that
  the most recent week can differ by exchange/source (`DISAQ.NS`/Screener close
  11052.00 versus the last valid BSE close 11249.95 on 2026-12-23, with the BSE
  2026-12-24 partial row dropped).

### 2.2 Adjustment comparison against Screener weekly closes

For each Screener weekly date, the yfinance daily close on the latest trading
day on or before that date was compared with Screener `Price`.

| Sample | Mode | Matched weeks | Missing | Median abs diff | p90 abs diff | Max abs diff |
|---|---|---:|---:|---:|---:|---:|
| RELIANCE | `auto_adjust=False` | 1135 | 0 | 0.613% | 0.615% | 37.381% |
| RELIANCE | `auto_adjust=True` | 1135 | 0 | 5.061% | 11.992% | 47.426% |
| 360ONE | `auto_adjust=False` | 380 | 0 | 0.000% | 0.002% | 2.950% |
| 360ONE | `auto_adjust=True` | 380 | 0 | 5.682% | 18.080% | 19.329% |
| DISAQ | `auto_adjust=False` | 1134 | 0 | 0.000% | 0.072% | 8.802% |
| DISAQ | `auto_adjust=True` | 1134 | 0 | 7.847% | 21.283% | 28.056% |

Notes:

- `auto_adjust=False` matches Screener closely for all three samples.
  `auto_adjust=True` additionally dividend-adjusts history and introduces large
  systematic gaps.
- **Decision:** use `auto_adjust=False` as the baseline. In yfinance 1.9.0,
  `Close` is already split-adjusted (and appears to include Yahoo's demerger
  adjustment) but is not dividend-adjusted. Use `Close`/`Open`/`High`/`Low`,
  not `Adj Close`.
- RELIANCE's early pre-2009 history differs by about 37% due to different
  split/bonus normalisation conventions. From 2024 onward the two sources match
  exactly (0.000%); this historical discrepancy is not a blocker and should be
  documented as expected source behaviour.
- 360ONE max 2.95% and DISAQ max 8.80% differences occur on isolated historical
  dates where Screener weekly stamps or exchange data differ; median/p90 are
  effectively exact.
- DISAQ/360ONE show occasional Screener weekly dates that fall on non-trading
  days (for example Sunday 2019-10-27 or 2026-02-01); weekly aggregation must use
  the pipeline's own Friday/cutoff rule and not expect every Screener date to be
  a trading day.

### 2.3 Corporate actions and demerger findings

- **RELIANCE:** Yahoo actions list splits on 1997-10-27, 2009-11-26, 2017-09-07,
  and 2024-10-28 (all 2:1), and dividends from 2022 onward. The July 2023
  Reliance/Jio Financial demerger is not listed as a split/dividend action, but
  Yahoo's historical `Close` is already demerger-adjusted: pre-2024-bonus Jul 19
  2023 closes are around 0.919× the raw post-bonus price, consistent with an
  implicit demerger adjustment. Against Screener:

  | Week | Screener Price | YF `auto_adjust=False` close | Difference |
  |---|---:|---:|---:|
  | 2023-07-14 | 1257.10 | 1264.83 | +0.615% |
  | 2023-07-21 | 1269.38 | 1269.38 | 0.000% |
  | 2023-07-28 | 1263.93 | 1263.93 | 0.000% |

  **Do not seed the previously proposed `priceFactor: 0.91` override for
  Reliance.** It would double-adjust the already-adjusted yfinance history and
  create an approximately 9% error. No override is needed for this event.
- **360ONE:** Yahoo lists a 2:1 split on 2023-03-02. `auto_adjust=False` matches
  Screener across the split (`2023-02-24`: Screener 444.18 / YF 444.17;
  `2023-03-03`: both 446.80). No override needed.
- **DISAQ:** No splits. Dividends from 2024 onward are not reflected in `Close`
  under `auto_adjust=False`; Screener matches closely. No override needed.

## 3. Index verification

All 22 entries in `pipelines/long-term-breakout-screener/config/indices.json`
were checked with yfinance daily history. 13 have a verified matching Yahoo
daily symbol; 9 are missing, wrong, or only have insufficient/sparse history.

| Index ID | Name | Screener ID | Candidate Yahoo symbol | Yahoo name | Valid daily bars | Valid range | Result |
|---|---|---|---|---:|---|---|---|
| `nifty-50` | NIFTY 50 | `1272594` | `^NSEI` | NIFTY 50 | 4727 | 2007-09-17..2026-12-23 | verified |
| `nifty-500` | NIFTY 500 | `1272615` | `^CRSLDX` | NIFTY 500 | 5224 | 2005-09-26..2026-12-23 | verified |
| `nifty-midcap-150` | NIFTY MIDCAP 150 | `1275143` | `NIFTYMIDCAP150.NS` | NIFTY MIDCAP 150 | 1957 | 2019-01-14..2026-12-23 | verified (shorter history) |
| `nifty-smallcap-250` | NIFTY SMALLCAP 250 | `1275142` | `NIFTYSMLCAP250.NS` | NIFTY SMLCAP 250 | 5352 | 2005-04-01..2026-12-23 | verified |
| `nifty-bank` | NIFTY Bank | `1272670` | `^NSEBANK` | NIFTY BANK | 4742 | 2007-09-17..2026-12-23 | verified |
| `nifty-private-bank` | NIFTY Private Bank | `1274024` | `NIFTY_PVT_BANK.NS` | NIFTY PVT BANK | 1 | 2026-12-24..2026-12-24 | insufficient |
| `nifty-psu-bank` | NIFTY PSU Bank | `1272693` | `^CNXPSUBANK` | NIFTY PSU BANK | 3900 | 2011-01-31..2026-12-23 | verified |
| `nifty-financial-services` | NIFTY Financial Services | `1272803` | `NIFTY_FIN_SERVICE.NS` | NIFTY FIN SERVICE | 3749 | 2011-09-07..2026-12-23 | verified |
| `nifty-financial-services-25-50` | NIFTY Financial Services 25/50 | `1275140` | — | — | 0 | — | missing (no Yahoo symbol) |
| `nifty-pharma` | NIFTY Pharma | `1272672` | `^CNXPHARMA` | NIFTY PHARMA | 3914 | 2011-01-31..2026-12-23 | verified |
| `nifty-healthcare` | NIFTY Healthcare | `1275139` | `NIFTY_HEALTHCARE.NS` | NIFTY HEALTHCARE | 1 | 2026-12-24..2026-12-24 | insufficient |
| `nifty-fmcg` | NIFTY FMCG | `1272711` | `^CNXFMCG` | NIFTY FMCG | 3899 | 2011-01-31..2026-12-23 | verified |
| `nifty-consumer-durables` | NIFTY Consumer Durables | `1275138` | `^CNXCONSUM` | NIFTY CONSUMPTION | 3786 | 2011-07-12..2026-12-23 | wrong index (do not use) |
| `nifty-auto` | NIFTY Auto | `1272796` | `^CNXAUTO` | NIFTY AUTO | 3788 | 2011-07-12..2026-12-23 | verified |
| `nifty-metal` | NIFTY Metal | `1272797` | `^CNXMETAL` | NIFTY METAL | 3788 | 2011-07-12..2026-12-23 | verified |
| `nifty-chemicals` | NIFTY Chemicals | `1285958` | `NIFTY_CHEMICALS.NS` | NIFTY CHEMICALS | 1 | 2026-12-24..2026-12-24 | insufficient |
| `nifty-cement` | NIFTY Cement | `1286007` | `NIFTY_CEMENT.NS` | NIFTY CEMENT | 1 | 2026-12-24..2026-12-24 | insufficient |
| `nifty-oil-and-gas` | NIFTY Oil & Gas | `1275137` | `NIFTY_OIL_AND_GAS.NS` | NIFTY OIL AND GAS | 1 | 2026-12-24..2026-12-24 | insufficient |
| `nifty-it` | NIFTY IT | `1272649` | `^CNXIT` | NIFTY IT | 4742 | 2007-09-17..2026-12-23 | verified |
| `nifty-media` | NIFTY Media | `1272799` | `^CNXMEDIA` | NIFTY MEDIA | 1 | 2026-12-24..2026-12-24 | insufficient (Yahoo only has sparse monthly points) |
| `nifty-realty` | NIFTY Realty | `1272692` | `^CNXREALTY` | NIFTY REALTY | 4035 | 2010-07-19..2026-12-23 | verified |
| `nifty-reits-and-realty` | NIFTY REITs & Realty | `1286006` | `NIFTY_REITS_REALTY.NS` | NIFTY REITS REALTY | 1 | 2026-12-24..2026-12-24 | insufficient |

Additional index findings:

- `^CNXCONSUM` is **NIFTY CONSUMPTION**, not NIFTY Consumer Durables. Its latest
  Yahoo close was 12319.70 versus Screener NIFTY Consumer Durables 37282.80
  (-66.96%). It must not be mapped to `nifty-consumer-durables`.
- `^CNXENERGY` is **NIFTY ENERGY**, not NIFTY Oil & Gas; it must not be used as
  a substitute for `NIFTY_OIL_AND_GAS.NS`.
- Verified symbols were cross-checked by latest values against Screener; the 13
  retained symbols matched within expected one-day movement (about 0.02%–2.44%).
- Screener's own index chart endpoint currently returns weekly data for 20/22
  configured indices. `nifty-cement` (`1286007`) and `nifty-reits-and-realty`
  (`1286006`) returned empty chart datasets on 2026-12-25. Existing Java
  behaviour already treats non-benchmark index failures as non-fatal/skips.
- **Decision / recommendation:** for the initial pipeline, keep **all indices
  sourced from Screener**, as in the Java pipeline, rather than mixing yfinance
  indices for 13 and Screener fallback for 9. This preserves benchmark parity
  (`nifty-500`), covers 20/22 indices, and keeps the yfinance work focused on
  stocks. The verified yfinance index mapping remains documented for potential
  future use.

## 4. Corporate-action override config

Created:

`pipelines/long-term-breakout-screener-yfinance/config/corporate-action-overrides.json`

with schema:

```json
{
  "schemaVersion": 1,
  "overrides": []
}
```

- No active overrides are seeded because the spike found no sample event where
  yfinance requires an additional correction. Reliance July 2023 is explicitly
  **not** seeded because Yahoo already applies a demerger adjustment.
- The loader/applier contract remains as planned: override entries are keyed by
  Screener company ID and ex-date, factors apply to daily bars strictly before
  `exDate`, OHLC are adjusted consistently (volume only when specified), factors
  compound, and applied overrides/factors are recorded for auditability.
- Future events should only be added with a verified official/vendor factor and
  after checking for double adjustment against yfinance's existing history.

## 5. Test fixtures captured

Created under `pipelines/long-term-breakout-screener-yfinance/tests/fixtures/`
with provenance in `tests/fixtures/README.md`:

- `screener/RELIANCE-2726-weekly-chart.json`
- `screener/360ONE-1274695-weekly-chart.json`
- `screener/DISAQ-834-weekly-chart.json`
- `yfinance/RELIANCE.NS_daily_2023-07-10_2023-07-28.csv` (demerger window)
- `yfinance/360ONE.NS_daily_2023-02-17_2023-03-10.csv` (2:1 split window)
- `yfinance/DISAQ.BO_daily_2026-07-01_2026-12-24.csv` (BSE, dividend window,
  intentionally includes the 2026-12-24 NaN OHLC partial row)
- `yfinance/NSEI_daily_2026-12-01_2026-12-23.csv` (small index sample)

All yfinance CSV fixtures use `auto_adjust=False` and include `Date, Open, High,
Low, Close, Adj Close, Volume, Dividends, Stock Splits`.

## 6. Outcomes and Phase 1 notes

- Adjustment baseline changed from the plan's initial `auto_adjust=True` to
  `auto_adjust=False`; `Close` is split/demerger-adjusted but not
  dividend-adjusted.
- Daily normalization must drop/validate incomplete rows (such as the 2026-12-24
  NaN OHLC row) before weekly aggregation.
- NSE/BSE dual-fetch selection is validated: select the candidate with the
  longer valid history; tie-break by valid bar count then NSE; never mix bars.
- Indices will remain on Screener in the initial pipeline; implement a Screener
  index chart client/parser alongside universe/fundamentals instead of a
  yfinance index fetcher.
- Override config exists with zero active overrides; Reliance must not receive
  the draft 0.91 factor.
- Phase 1 mapping foundation can now seed verified sample stock mappings from the
  table above and optionally include the 13 verified/9 unresolved yfinance index
  candidates as audit metadata if desired.
