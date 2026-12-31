# Momentum Score Analysis Report (Phase 12)

Date: 2026-12-27
Scope: Review-only momentum score analysis for the YFinance Long-Term Breakout Screener.
Status: Local analysis report for user review. No application, pipeline, test, or configuration code was changed.

## 1. Executive summary

- The current momentum score is a **0–100 average of two expanding-history percentile scores**:
  `momentumScore = (absoluteScore + relativeScore) / 2`.
  Both components use a **26-week** price return (`roc26`). The absolute score compares the stock's current 26-week return with **all of its own earlier non-null 26-week returns**. The relative score compares the stock's 26-week return with the **Nifty 500's 26-week return**, then compares that relative return with **all of the stock's own earlier non-null relative returns**.
- The formula is transparent, already implemented, and uses only existing price data. Its important weaknesses are:
  1. **Self-referential expanding percentile, not cross-sectional momentum.** A calm stock can score 95–100 merely because its current 26-week return is its best ever, even while peers are much stronger. In the local fixtures, ABC's latest 6-month return is **4.27%** versus XYZ's **40.55%**, yet ABC scores **98.67** versus XYZ's **84.96**. In **40 of 113** overlapping weeks, ABC had a higher score than XYZ while having a lower 26-week return.
  2. **Unbounded history and small early samples.** The denominator grows with every valid history observation; the first score appears on the 27th weekly bar (with only one prior return, so it is mechanically 0 or 100), and old history keeps influencing the score indefinitely.
  3. **Only a 6-month lookback.** It ignores the commonly used 3-month and 12-month evidence and includes the most recent week without a reversal skip. The 12-minus-1-month convention deliberately skips the latest month.
  4. **High benchmark/index-setting sensitivity.** In the local fixtures, ABC's latest score ranges from **57.08** to **100.00** depending on which of the four locally available indices is used as benchmark; XYZ ranges from **68.58** to **84.96**. The benchmark index itself is given a fixed relative score of 50, which caps its own momentum score at 75 and makes index momentum scores structurally different from stock scores.
  5. **Point-in-time limitations.** The universe comes from a current Screener query and current symbol mapping; historical index constituents and delisted stocks are not reconstructed. Historical cross-sectional comparisons would therefore have survivorship/look-ahead bias unless a point-in-time universe is added.
  6. **Hidden diagnostics.** `roc13`, `roc26`, `roc52`, `benchmark_roc26`, `relative_return`, `absolute_score`, and `relative_score` are computed internally but only `momentumScore` is published in the schema-4 weekly JSON and summary/breakout outputs.
- Local test data contains only **two synthetic stocks** (ABC/100 and XYZ/2726), **140 weekly-spaced observations** each, and four index fixtures. It validates formula reproduction, serialization, benchmark alignment, and sensitivity, but **cannot validate predictive power or ranking quality** on Nifty 500.
- Recommendation summary for the Phase 13 decision:
  - **KEEP:** 0–100 scale, weekly completed-bar observation timing, dual absolute-plus-relative concept, existing published `momentumScore` field for compatibility, and existing raw OHLCV/volume/benchmark data.
  - **REPLACE (recommended when implementation is approved):** 26-week unbounded self-history percentile with a **12-minus-1-month (12-1)** absolute-plus-relative design and explicit fixed-history/PIT-universe, staleness, and missing-data rules. The preferred evidence-aligned implementation ranks both absolute and Nifty-500-relative 12-1 returns cross-sectionally across a point-in-time eligible universe; an interim fixed-window, own-history variant is available from existing data if PIT constituents are not yet integrated.
  - **ADD (existing source):** published momentum diagnostics and an optional 52-week-high/trend/volume confirmation layer as filters or diagnostics, not hard score components until backtested on Indian data.
  - **DEFER:** historical point-in-time cross-sectional ranking until NSE index constituent history is integrated; sector-neutral/industry momentum, volatility-scaled or residual momentum, free-float turnover/liquidity factors, fundamental-momentum overlays, and intraday signals until reliable sources and PIT rules are validated.
- No score implementation is authorized by this report; Phase 13 must confirm the formula, source policy, and compatibility requirements first.

## 2. Baseline: current momentum score

Code references: `pipelines/long-term-breakout-screener-yfinance/src/ltb_yfinance/analytics.py` (`percent_strictly_lower`, `_roc`, `compute_indicator_series`, constants around lines 25–28 and calculation around lines 547–714), `models.py` (`IndicatorRow`), `dataset.py` (serialization lines 43–72, 538–573, 611–679, 1066–1099), `timeutils.py` (`completed_week_cutoff`); Java parity in `pipelines/long-term-breakout-screener/src/main/java/com/chirag/longtermbreakout/service/IndicatorService.java` and `pipelines/common-screener-components/src/main/java/com/chirag/screener/common/analytics/PercentileCalculator.java`.

### 2.1 Inputs and formula

| Item | Current behavior |
|---|---|
| Price input | Weekly close series (`price` / `close`) from YFinance daily OHLCV aggregated by Friday-stamped week; split-adjusted only via the pipeline's action/override policy (`auto_adjust=False`; dividend-adjusted `Adj Close` is not used for published OHLC). |
| Benchmarks | Nifty 500 is configured by `pipelines/long-term-breakout-screener/config/indices.json` (`momentumBenchmarkId = "nifty-500"`). Benchmark weekly closes come from Screener's index chart endpoint. |
| Return windows | `roc13 = close[t]/close[t-13] - 1`, `roc26 = close[t]/close[t-26] - 1`, `roc52 = close[t]/close[t-52] - 1`; only `roc26` is used in the score. A return is `null` if either endpoint is missing/non-positive or fewer than `w` rows exist. |
| Absolute percentile | `absoluteScore = percent_strictly_lower(roc26, priorNonNulRoc26)`, where the percentile is `100 × count(prior < current) / count(valid prior)`. Ties are **not** counted as lower. The first valid `roc26` has no prior history, so its score is `null`. |
| Relative return | Benchmark 26-week return is taken from the latest benchmark date `<=` current stock date. For non-benchmark entities, `relativeReturn = (1 + roc26) / (1 + benchmarkRoc26) - 1` when `1 + benchmarkRoc26 > 0`; otherwise `null`. |
| Relative percentile | `relativeScore = percent_strictly_lower(relativeReturn, priorNonNulRelativeReturns)`; same expanding-history and strict-lower rules. |
| Benchmark entity | If `is_benchmark` is true, `relativeReturn = 0` and `relativeScore = 50` whenever both stock and benchmark `roc26` exist; `momentumScore = (absoluteScore + 50) / 2`. Therefore the benchmark index's own score is bounded to **25–75** by construction, not 0–100 like stocks. |
| Combined score | `momentumScore = (absoluteScore + relativeScore) / 2` only when both components are non-null; otherwise `null`. |

### 2.2 Timing, benchmark alignment, and missing-data behavior

- Observation timing is the latest completed Friday 15:30 IST market close (`completed_week_cutoff`); `asOfWeek` is the last benchmark weekly date on or before that cutoff. Weekly stock bars are aligned to benchmark dates by Friday week-stamp, then filtered to `<= asOfWeek`.
- Benchmark alignment uses the latest benchmark observation at or before the current stock date. It does not require the benchmark date to equal the stock date, and there is no staleness limit or warning if the latest benchmark row is old.
- `compute_indicator_series` rejects a null/non-finite current close; however, `_roc` returns `null` for missing/non-positive prior or current closes, and percentiles skip null/non-finite history values. A stock with fewer than 26 prior weekly rows gets null `roc26`; a gap in weekly rows changes the calendar span of a row-index-based 26-row return. There is no explicit holiday/suspension or missing-price policy beyond these mechanics.
- The first non-null momentum score appears at row index 27 (after one prior 26-week return exists); both local stocks first receive a score on **2024-10-18** with 113 non-null scores out of 140 weekly rows.
- If either component is missing, the combined score is `null`; no partial reweighting is applied.

### 2.3 Output fields

| Layer | Fields |
|---|---|
| Internal `IndicatorRow` | `roc13`, `roc26`, `roc52`, `benchmark_roc26`, `relative_return`, `absolute_score`, `relative_score`, `momentum_score` |
| Published weekly rows | Stock weekly columns (`schemaVersion` 4): `date, price, open, high, low, close, ema50, volume, volumeEma50, momentumScore, ema50High, ema50Low, supertrend, supertrendDirection`. Index weekly columns: `date, price, ema50, momentumScore`. Only `momentumScore` of the momentum family is published. |
| Summary / breakouts / UI | `latestMomentumScore` in stock/index summaries; `momentumScore` on each breakout event (taken from the weekly row at the breakout date); UI displays momentum score in detail panels, charts, tooltips, grid columns, and threshold filters. |
| Legacy Java/Screener contract | Schema 2/3 has the same formula and publishes `momentumScore` in weekly rows plus summary/breakout fields (fewer weekly columns). |

### 2.4 Current score distributions (local/test fixtures only)

Sources: `data/long-term-breakout-screener/yfinance/test/details/stocks/{100,2726}.json` and matching index detail files (`asOfWeek = 2026-12-11`, schema 4). These fixtures are synthetic, weekly-spaced (140 observations from 2024-04-12 to 2026-12-11), not real daily trading histories.

| Entity | Non-null score rows | Min | P10 | P25 | Median | Mean | P75 | P90 | Max | Std. dev. | Latest |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| ABC (100) | 113 / 140 | 0.00 | 12.74 | 31.91 | 53.88 | 54.35 | 78.21 | 91.33 | 100.00 | 28.30 | **98.67** |
| XYZ (2726) | 113 / 140 | 0.00 | 6.35 | 25.00 | 56.36 | 50.96 | 70.31 | 90.26 | 100.00 | 29.69 | **84.96** |
| Combined | 226 | 0.00 | 9.09 | 29.29 | 55.87 | 52.66 | 73.61 | 90.48 | 100.00 | 29.05 | — |

- ABC had score `0` in 4/113 weeks, `100` in 5/113, and `>= 90` in 13/113; XYZ had score `0` in 8/113, `100` in 8/113, and `>= 90` in 12/113. The high incidence of exactly 0/100 is consistent with the expanding-history percentile mechanics and synthetic monotonic/volatile fixture paths, not a market distribution.
- Breakout joins in the YFinance schema-4 fixture: ABC `2026-12-11 → 98.67`; XYZ `2025-08-15 → 89.77`; XYZ `2026-12-11 → 84.96`.
- Legacy Screener fixtures produce different scores from different price histories: ABC latest `93.36` (and `93.36283185840708` in Phase 8); XYZ latest `87.17` and `2025-08-15 → 100.0`. This confirms source/price-history sensitivity in addition to formula sensitivity.
- Latest index scores vs Nifty 500 benchmark: Nifty 500 `43.14`, Nifty 50 `87.17`, Nifty Midcap 150 `34.07`, Nifty Smallcap 250 `88.05`. Nifty 500's own relative score is fixed at 50, so its score is `(absoluteScore + 50)/2`.

### 2.5 Benchmark sensitivity illustration (latest local week)

Recomputing the exact current formula with each locally available index fixture as benchmark:

| Stock | Nifty 50 | Nifty 500 (configured) | Nifty Midcap 150 | Nifty Smallcap 250 | Score range |
|---|---:|---:|---:|---:|---:|
| ABC (100) | 57.08 | **98.67** | 100.00 | 61.50 | 42.92 points |
| XYZ (2726) | 68.58 | **84.96** | 84.96 | 84.07 | 16.37 points |

The large ABC range is driven by relative-return differences (`-25.68%` vs Nifty 50, `-4.86%` vs Nifty 500, `+2.31%` vs Midcap 150, `-2.46%` vs Smallcap 250) being scored against ABC's own history. This is a direct warning that benchmark choice and percentile construction can change rankings materially.

### 2.6 Baseline weaknesses and decision-useful evidence from fixtures

1. **Self-relative vs cross-sectional:** comparing a stock to its own return history does not tell whether it is a market leader. The local ABC/XYZ example and the 40/113 rank-disagreement weeks demonstrate this directly.
2. **History dependence:** an expanding denominator rewards stocks whose latest return happens to be their best over a long history, and penalizes stocks with an unusually strong earlier period. Scores are not comparable across stocks with different listing ages.
3. **Short-lived / arbitrary early scores:** first score uses one prior observation; scores can jump between 0/100 early.
4. **6-month-only horizon:** lacks 12-1-month and shorter-horizon confirmation. The most recent week is included, so short-term reversal/noise can affect the score.
5. **Benchmark concentration/neutralization issue:** relative component is only versus one market-cap-weighted index, and the benchmark's own score is structurally capped. Sector/market-cap differences between the stock and Nifty 500 are not neutralized.
6. **PIT/survivorship:** current Screener query/universe and current symbol mapping are applied across historical rows; delisted or removed constituents are not represented.
7. **Diagnostics hidden and versioning absent:** published JSON has no formula version, benchmark ID/window metadata at row level, raw lookback returns, or score coverage metadata, making historical comparison and debugging harder.
8. **Volume/trend not part of momentum score:** volume and trend context exist in the dataset/UI but do not enter the score; this is a gap if the desired signal is breakout-quality momentum, though adding them requires validation.

## 3. Current data inventory (what is already available)

| Attribute group | Existing source / fields | Availability and notes |
|---|---|---|
| Daily stock OHLCV | YFinance daily history (`period="max"`, `interval="1d"`, `auto_adjust=False`, actions/dividends/splits), normalized and split-adjusted per pipeline policy; published in `daily/stocks/<id>.json` (`date, open, high, low, close, volume, ema50High, ema50Low, ema50, supertrend, supertrendDirection`) | **Available** for mapped stocks; one selected exchange per stock (NSE/BSE not combined); raw OHLC is not dividend-adjusted; `Adj Close` not used for published OHLC. |
| Weekly stock OHLCV/indicators | Aggregated Friday bars plus `ema50`, `ema50High`, `ema50Low`, `volumeEma50`, `supertrend`, `supertrendDirection`, `momentumScore` | **Available** in schema-4 stock detail; local fixture has 140 weekly-spaced rows. |
| Benchmark/index history | Screener index chart closes for every configured index; 4 index fixtures locally; index details have weekly `price`, `ema50`, `momentumScore`; summary has `weeklyDates` and `benchmark` metadata | **Available** from Screener for configured indices; 22 index definitions in config (only 4 local fixtures). Benchmark default `nifty-500`. No index constituent history in the contract. |
| Stock universe | Screener query (`DEFAULT_QUERY_LINK` all-companies screen, paginated) and mapping file (`yfinance-symbol-map.json` / live mapping) | **Available as current universe**; not historical point-in-time constituent membership; symbol mapping can be unresolved/failed and is audited in data quality. |
| Volume/trend indicators | Daily/weekly `volume`, `volumeEma50`, `ema50`, `ema50High`, `ema50Low`, `supertrend`, plus OHLC highs/lows | **Available**; volume is selected-exchange volume only, may have zero/missing days, and has no delivery/free-float/turnover data. |
| Company context | Screener company page `marketCap`, `peRatio`, free-text `description`; company code/name/link | **Available** as current snapshot; no historical market cap/shares/free-float, no structured sector/industry classification. |
| Fundamentals | Quarterly sales/GPM/OPM/NPM and derived TTM/durability/fundamentalsScore | **Available** (Phase 11 report covers limitations); not part of momentum score. |
| Events/filters | Breakouts, peaks, status, returns, open/closed trades; UI momentum threshold filters | **Available**; threshold behavior changes if score distribution changes. |

## 4. Candidate momentum parameters: evaluation

Legend: **KEEP**, **ADD**, **REPLACE**, **DEFER**. Evidence means supported by a cited study/definition or direct code/data inspection; assumptions are explicitly marked.

| Candidate | Potential benefit / evidence | Responsiveness, stability, benchmark sensitivity | Look-ahead / survivorship / limitations | Existing-source check | Recommendation |
|---|---|---|---|---|---|
| **Current 26-week absolute + relative expanding percentile** | Transparent dual signal; uses existing data; mirrors legacy Java contract | First score at row 27; expanding history = high path dependence; self-history percentile can diverge sharply from peer returns; benchmark changes swing local scores by up to 43 points | Uses current universe/mapping for history; no PIT constituents; hidden diagnostics; benchmark entity capped at 75 | **Available** today | **KEEP** as temporary compatibility baseline; **REPLACE** when approved |
| **12-minus-1-month return (12-1)** | Classic cross-sectional momentum formation: 3–12-month past returns predict continuation; skipping latest month avoids short-term reversal/bid-ask/price-pressure effects (Jegadeesh & Titman 1993; Asness et al. 2013) | Medium responsiveness; longer lookback = slower turnover/more stable ranks than 3m, less noisy than 1m; relative version still benchmark-sensitive | Needs ≥12 months plus skip data; long lookback reacts slowly to regime turns; if ranked cross-sectionally requires PIT universe; absolute return can be positive while relative lagging | **Available** from existing daily/weekly closes; 12-1 computable as `close[t-4w]/close[t-56w]-1` on weekly fixtures (56-week history required) | **REPLACE** 26-week lookback with 12-1 when score revision approved; **DEFER** historical cross-sectional rank until PIT universe |
| **3/6/12-month returns** | 3–12-month horizons are supported by classic momentum evidence; multiple horizons capture fast/medium/slow trends and reduce single-window dependence (Jegadeesh & Titman 1993; Moskowitz et al. 2012 time-series momentum 1–12m) | 3m responsive but noisier/higher turnover; 6m middle; 12m smoother/laggier; simulated panel (illustrative only) showed shorter windows faster in short regimes and slower windows more stable | Overlapping horizons correlated; multiple-horizon weighting is an assumption; PIT universe needed for cross-sectional ranks; avoid data mining | **Available** (existing OHLC/closes; `roc13/26/52` already internal) | **ADD** as diagnostics and evaluate a 6m/12-1 blend in Phase 13 backtest; don't replace solely on horizon count |
| **52-week relative-strength ranking** | Nearness to 52-week high / relative strength is a strong documented momentum measure; George & Hwang (2004) find 52-week-high nearness dominates past-return momentum in their US sample | Cross-sectional 52-week rank stable (slower moving); 52-week-high proximity reacts to drawdowns/highs; benchmark-less if pure peer rank, but peer universe matters | Needs PIT universe for backtests; current Screener universe has survivorship/look-ahead; Nifty 500 constituents change (NSE methodology: semi-annual review); high can be distorted by splits (adjusted prices reduce but corporate-action accuracy matters) | Prices/52-week highs **available**; PIT universe/constituent history **not available** | **ADD** 52-week-high proximity as a diagnostic/candidate filter using existing OHLC; **DEFER** historical 52-week relative-strength ranking until PIT universe validated |
| **Absolute-plus-relative momentum (dual momentum)** | Combines own trend/absolute return with relative strength; time-series momentum across asset classes (Moskowitz et al. 2012) and cross-sectional momentum (Jegadeesh & Titman 1993; Asness et al. 2013) support both dimensions | Dual score less dependent on benchmark than relative-only, but current equal-weight 50/50 and self-history percentiles amplify benchmark swings; benchmark-relative component still changes with index choice | Requires clear benchmark, lookback, and normalization; absolute component can be misleading in broad bear markets unless trend/zero floor applied; benchmark itself needs a defined display rule | **Available** (current formula already dual; raw returns and benchmark closes existing) | **KEEP** dual concept; **REPLACE** its inputs/normalization with 12-1 and explicit PIT policy; **ADD** positively aligned absolute trend gate as optional filter after validation |
| **Trend filters (price above 50-week/200-day EMA/SMA, weekly Supertrend, above 52-week high threshold)** | Trend following/moving-average timing has long evidence (Faber 2007; time-series momentum Moskowitz et al. 2012); existing pipeline already computes EMA50 and Supertrend for breakout entry/exit | Smoother, fewer false positives in downtrends; slower to re-enter after reversals; can reduce score dispersion or turn many stocks to zero if used as a hard gate; weekly Supertrend is already a breakout entry filter, so reusing it in the score double-counts | Filters based on current/historical adjusted closes; no major new PIT data issue, but survivorship remains for backtests; threshold/gate choice is a design assumption; regime-dependent lag | **Available** (`ema50`, `supertrend`, daily/weekly OHLC, 52-week high computable) | **ADD** as optional confirmation filter/diagnostic, not hard momentum-score component initially; avoid double-counting breakout Supertrend gate |
| **Volume confirmation (weekly volume > volume EMA/50-week average, or relative volume threshold)** | Trading volume contains information about momentum magnitude/persistence (Lee & Swaminathan 2000), but evidence is nuanced: high-volume winners can reverse faster, and volume is not a simple universal "more is better" confirmation; breakout volume confirmation is widely used practitioner heuristic | Responsive to event weeks but noisy; can cause frequent top-set turnover; thresholds are arbitrary; volume spikes around results/block deals can be one-off; stock volume is single-exchange only | Volume splits/adjustments and missing/zero days; no delivery data or free-float turnover; current universe only; do not treat volume as score without backtest | **Available** (`volume`, `volumeEma50`, daily/weekly volume; ratio computable) | **ADD** as optional filter/diagnostic using existing volume; **DEFER** turnover/liquidity/free-float volume factors and any hard score weight until validated |
| **Sector/industry-neutral or peer-relative momentum** | Avoids sector concentration and benchmark/style mismatch; common institutional practice | More stable peer comparison if sector classification reliable; sector-neutral ranks can diverge from broad market winners | No structured sector/industry in current contract (description only); historical classifications/reclassifications and PIT mapping missing | **Not available** (only free-text description; market cap/PE current snapshot) | **DEFER** until reliable classification source and PIT policy exist |
| **Volatility-scaled / risk-adjusted / residual momentum** | Risk-adjusted momentum can reduce crash/volatility exposure; residual momentum adjusts for market beta | Requires rolling beta/volatility estimation; smoother but laggier; model/estimation choices add complexity | Needs returns only (available) but beta/volatility window, benchmark, and universe choices are assumptions; residual models need robust regression and PIT history; not evaluated in local fixtures | Prices **available** for simple volatility scaling; robust residual/risk model not implemented | **DEFER** as future research after core 12-1/PIT decision |
| **Fundamental momentum / earnings revisions overlay** | Fundamental momentum may complement or explain price momentum (Novy-Marx 2015 cited in Phase 11 report) | Slower, quarterly cadence; revision data higher frequency but coverage/cost-limited | Requires filing dates/PIT statements and revision data; current Screener quarter-end join has look-ahead; out of scope for price momentum | **Not available** in momentum pipeline (fundamentals are separate existing quarterly fields) | **DEFER**; keep separate from momentum score unless Phase 13 explicitly expands scope |

### 4.1 Local fixture candidate snapshot (latest week, vs Nifty 500)

| Metric | ABC (100) | XYZ (2726) | Interpretation |
|---|---:|---:|---|
| 3-month return (`roc13`) | 3.88% | 30.65% | XYZ much stronger recent return |
| 6-month return (`roc26`) | 4.27% | 40.55% | XYZ much stronger; current score ranks ABC higher |
| 12-month return (`roc52`) | 6.44% | 42.16% | XYZ much stronger |
| 12-1-month return (52w skip 4w) | 0.19% | 2.13% | XYZ higher, but both much weaker than 12-month return (last month was strong) |
| 12-1 relative return vs Nifty 500 | -15.23% | -13.59% | Both lag benchmark over 12-1 on this fixture |
| Current 52-week high proximity (close vs 52w high) | 0.00% | -0.54% | Both near highs; ABC at high |
| Price > weekly EMA50 / Supertrend | Yes / Yes | Yes / Yes | Trend confirmation present for both |
| Latest volume / volumeEma50 | 2.68× | 3.26× | Volume expansion present for both (9/13 and 5/13 recent weeks above EMA) |
| Current `momentumScore` | **98.67** | **84.96** | Current score favors ABC despite XYZ's stronger 3/6/12m returns |

These figures are fixture illustrations, not investment conclusions. They show why lookback, normalization, and benchmark choices must be decided explicitly.

### 4.2 Illustrative seeded synthetic panel (not market evidence)

A deterministic seeded simulation (120 synthetic stocks, 260 weeks, 26-week and 52-week drift-regime variants, 13-week forward returns) was used only to compare responsiveness/stability mechanics. It is not Nifty 500 evidence and does not validate any candidate.

- Under both regime variants, **6-month and 3-month returns** adapted faster than 12-month/12-1 when regimes were short (26-week regimes: mean rank IC `0.27` for 3m, `0.21` for 6m, `0.05` for 12-1); under longer 52-week regimes, 6m led (`0.39`), 12-1 was positive (`0.26`), and 12m/12-1 were more stable (4-week rank autocorrelation `0.96` vs `0.79` for 3m).
- **52-week-high proximity** was competitive in the simulation (`0.21`/`0.36`) but had moderate top-set turnover.
- A naive **volume+trend gate** cut IC and raised top-quintile turnover sharply (`~0.55`) because the binary threshold was noisy; a **trend gate** reduced turnover but also reduced IC in this setup. This supports treating trend/volume as optional filters requiring real-data validation rather than automatic score components.
- The **current-method proxy** (self-history percentile) was consistently weaker than simple cross-sectional ranks in the simulation, matching the local ABC/XYZ divergence.

## 5. Evidence vs assumptions

### Evidence

- Jegadeesh and Titman (1993) document significant 3–12-month relative-strength/momentum profits in US equities, with a one-week skip variant, and note reversal over later years.
- George and Hwang (2004) find that a stock's nearness to its 52-week high explains much of momentum profits and dominates past-return measures in their sample.
- Lee and Swaminathan (2000) find past trading volume predicts momentum magnitude and persistence, but also report high-volume winner/loser reversal patterns—evidence for nuance, not a blanket "high volume always confirms" rule.
- Moskowitz, Ooi and Pedersen (2012) document time-series momentum across 1–12-month horizons in 58 liquid futures; Asness, Moskowitz and Pedersen (2013) document momentum premia across eight markets/asset classes.
- Faber (2007) documents simple moving-average trend timing; this supports trend-filter research, not a guarantee for weekly Indian stocks.
- An NSE research paper using 1995–2008 NSE data reports momentum profits at six-month/one-year horizons and contrarian behavior over longer periods (Indian-market context; not a test of this pipeline's weekly breakout subset).
- NSE's Nifty 500 methodology describes semi-annual index review/reconstitution (cut-off dates January 31 and July 31), implying that a current constituent list is not a historical point-in-time universe.
- Direct code/fixture inspection confirms the baseline formula, alignment, missing-data behavior, output fields, and local distributions above.
- yfinance is an unaffiliated open-source wrapper for research/educational use; Screener is used as an existing data source in this project.

### Assumptions (not validated in this phase)

- A weekly **52-week skip-4-week** approximation of 12-1 is acceptable for a weekly pipeline; exact trading-day 12-1 definitions may differ by market calendar.
- Equal-weighting absolute and relative components (50/50) remains reasonable; alternative weights require backtesting.
- A minimum cross-sectional universe (e.g., 20 eligible stocks) and minimum 56 weekly closes are sensible guardrails; these thresholds are design assumptions.
- 52-week-high, trend, and volume filters would add breakout precision, but this is not proven for the repository's Nifty 500 breakout sample; local synthetic fixtures cannot test it.
- Nifty 500 remains the intended benchmark unless the user chooses otherwise in Phase 13; the report's benchmark-sensitivity evidence argues for explicitly documenting that choice rather than silently relying on a default.
- Official NSE index constituent/price history is legally and technically usable for this project's personal/research use, subject to terms review and source integration effort.

## 6. Candidate formula options (for discussion only; not implemented)

All options preserve a 0–100 scale and existing field names where practical. They are proposals for Phase 13, not performance claims.

### 6.1 Option A — Interim existing-data refinement (12-1 + fixed window)

Use only current YFinance/Screener attributes:

- Compute `roc12_1 = close[t-4w] / close[t-56w] - 1` on aligned weekly bars (or date-based monthly equivalent). Require at least 56 valid weekly closes; otherwise `null`.
- Compute Nifty 500 `roc12_1` on the same completed-week calendar and `relativeReturn12_1 = (1 + roc12_1) / (1 + benchmarkRoc12_1) - 1` when denominator > 0.
- Replace unbounded expanding self-history percentiles with a fixed trailing window, e.g. up to 156 weekly observations (about 3 years) with at least 52 valid observations:
  - `absoluteScore = percent_strictly_lower(roc12_1, trailing valid roc12_1 history excluding current week)`;
  - `relativeScore = percent_strictly_lower(relativeReturn12_1, trailing valid relative-return history excluding current week)`;
  - `momentumScore = (absoluteScore + relativeScore) / 2`.
- This improves history-length control and removes the most recent week from the formation period, but remains self-referential and does not solve survivorship; label as interim if chosen.

### 6.2 Option B — Preferred evidence-aligned cross-sectional design (requires PIT universe)

- At each completed-week observation, calculate 12-1 absolute return for every eligible stock in the **point-in-time universe** and 12-1 relative return vs Nifty 500.
- Compute cross-sectional percentile ranks (0–100, midrank for ties) of absolute 12-1 and relative 12-1 across eligible stocks; `momentumScore = (absoluteRank + relativeRank) / 2`.
- Optional Phase 13 backtest variant: blend 6-month relative rank and 12-1 relative rank (e.g., 50/50) to balance responsiveness and reversal avoidance; do not assume weights without testing.
- Require PIT constituent history for historical rows. If the PIT universe is unavailable, compute only forward/live ranks and mark historical values unavailable/null rather than backfilling today's universe.
- Optional confirmation layer (separate fields or configurable filter, not embedded score until validated): price > 50-week EMA / 200-day SMA, near 52-week high, weekly volume > volumeEma50.

### 6.3 Option C — Expanded multi-factor/risk-adjusted design (deferred)

Only after Option B is validated and new sources are approved:

- Risk-adjusted or volatility-scaled 12-1 returns, residual momentum, sector-neutral ranks, turnover/liquidity filters, and/or fundamental-momentum overlays.
- Requires sector classification, historical shares/free-float or delivery data, and PIT evaluation; out of scope for immediate implementation.

### 6.4 Required rules for any recommended candidate

| Design point | Proposed rule |
|---|---|
| **Benchmark** | Nifty 500 (existing default) unless Phase 13 changes it; record benchmark ID/version in metadata. Use total-return or price index consistently; do not silently switch benchmarks. Optional secondary relative diagnostics vs Nifty 50/Midcap/Smallcap may be shown, but one primary benchmark must drive the score. |
| **Lookback** | 12-1: 52-week formation window skipping the latest 4 weeks (56 weeks of weekly history minimum); daily equivalent ~252 trading days skip ~21 days if daily data is used. Keep 3m/6m as diagnostics or validated blend only. |
| **Rebalance / observation** | Weekly, after the completed Friday 15:30 IST close (`completed_week_cutoff`); no intraweek/intraday signal changes; signal applicable from the next trading week. `asOfWeek` = latest completed benchmark week. |
| **Percentile universe** | Option B: all eligible PIT universe stocks at that observation date with ≥56 valid weekly closes, positive finite endpoints, and valid benchmark alignment; minimum cross-section e.g. 20 stocks (design assumption); midrank ties; exclude nulls rather than zero-filling. Option A: fixed trailing own-history window (e.g. up to 156 weekly observations, min 52 valid). |
| **Missing-price rules** | No forward-fill of missing stock prices. If required endpoint close is missing/non-positive or history insufficient → score `null` with data-quality warning; never fabricate 0. Benchmark: latest completed benchmark close on or before stock date; max staleness 7 calendar days and must be same completed week, otherwise relative score `null`. Skip nulls in histories; ties are not counted as strictly lower (or explicitly use midrank consistently). |
| **Corporate actions / returns** | Keep existing split-adjusted raw OHLC policy and action audit; do not use dividend-adjusted `Adj Close` for OHLC. Document that score is price momentum, not total return. |
| **Compatibility & metadata** | Preserve `momentumScore` in existing weekly/summary/breakout fields; add version/window/benchmark/universe-policy/coverage metadata additively. Publish diagnostics (`roc13`, `roc26`, `roc52`, `roc12_1`, `relativeReturn`, `absoluteScore`, `relativeScore`) or a versioned summary so UI/thresholds remain interpretable. |
| **Thresholds/filters** | Re-evaluate existing `momentum >= 90` Chirag's Filter threshold after any formula change; make versioned threshold behavior explicit. |
| **Entity special case** | Define benchmark/index display score explicitly; do not use the stock-score formula with an injected 50 relative score unless intentionally documented and labeled. |

### 6.5 Minimum guardrails before shipping any change

1. **Point-in-time:** historical backtests must use constituents, symbol mappings, and prices as known on each observation date; never backfill today's universe or restated mappings.
2. **Look-ahead:** no use of future highs/closes or same-week closes after the completed cutoff; test for signal timing.
3. **Survivorship:** include delisted/renamed/merged stocks or explicitly disclose that historical cross-sectional results are survivor-biased.
4. **Missing/stale data:** null-safe outputs, data-quality warnings, and no silent benchmark forward-fill beyond the staleness rule.
5. **Versioned evaluation:** walk-forward/out-of-sample tests on Nifty 500 and relevant mid/small-cap segments, with rank IC, top-decile/quintile spreads, turnover, drawdown, and comparison against the current 26-week formula.
6. **Scope discipline:** keep trend/volume/52-week-high overlays as separate filters/diagnostics until they demonstrate incremental value on real data.

## 7. Source and provider assessment for unavailable attributes

| Provider/source | Authority & coverage | Historical depth / cadence | Restatements & PIT | Access, reliability, cost | Integration effort | Assessment |
|---|---|---|---|---|---|---|
| **Current YFinance daily OHLCV** (already in pipeline) | Community wrapper around Yahoo Finance; unaffiliated, research/educational use per docs; NSE/BSE symbols via mapping | `period="max"` daily history; weekly aggregated; current fixtures have 140 weekly-spaced rows; actual live depth varies by ticker | Current/revised Yahoo history; split action metadata plus verified overrides; no PIT vintage or delisting universe; no trading calendar/constituent metadata | Already installed and integrated; Yahoo endpoint changes/rate limits; free | None for fields already used; add return computations/fields | Keep for existing price/volume/return candidates; not sufficient for PIT universe or official benchmark validation |
| **Current Screener indices** (already in pipeline) | Screener index chart endpoint; data provider credited on Screener pages (C-MOTS per site credits); configured indices include Nifty 500 | Weekly point history per configured index; local fixtures 140 rows; live depth per endpoint not verified here | Current endpoint history; no index constituent history or vintage | Already integrated; public site pacing/rate limits | None for index closes; medium for additional indices/metadata | Keep as configured benchmark source; validate against official NSE index data before production factor claims |
| **Official NSE/Nifty Indices index history & constituent methodology** | Primary index provider; methodology for Nifty 500 describes semi-annual review/reconstitution and eligibility; authoritative | Long historical index values and constituent announcements/factsheets; semi-annual reviews plus ad-hoc changes | Best available PIT constituent history if reconstitution notices and effective dates are archived; corporate actions/constituent mappings require care | Public NSE/Nifty Indices documents; free public access but site/API reliability and parsing vary | Medium-high: download/archive constituents and effective dates, entity-map to Screener/YFinance IDs, store versioned universe snapshots, validate against current index membership | Recommended source for PIT universe and benchmark validation before Option B historical ranking is relied upon |
| **NSE/BSE bhavcopy / official historical prices** | Primary exchange data; authoritative prices/volumes/delivery for listed securities | Long daily history; bhavcopy daily; index files; requires handling corporate actions and symbol changes | Good PIT foundation if archived with dates; adjusted-price methodology must be defined; includes suspended/delisted names where available | Public downloads; file formats/access changes; free but integration/ops effort | High: ingestion, normalization, symbol/ISIN mapping, corporate-action and calendar handling | Recommended validation/fallback source if YFinance coverage or PIT reliability is inadequate; not required for Option A existing-data interim |
| **Screener company page / other Screener fields** | Company page exposes fundamentals and ratios; data provider credit CMOTS | Current view; no historical as-of snapshots or filing dates exposed in current parser | Current/restated display; HTML structure/rate-limit risk | Already fetched for company attributes | Medium for extra fields; not a PIT universe or official index source | Do not rely on for PIT constituents |
| **Commercial data vendors** (not evaluated in depth) | Varies; can provide constituents, corporate actions, PIT prices, sector classifications | Vendor-dependent | Must contractually supply PIT/vintage, delisting returns, and action history | Cost/procurement/security review required | Medium-high | Defer unless scope requires a paid PIT factor platform |
| **Sector/industry classification for neutralization** | No structured classification in current contract; possible Screener page/industry or external classification | Current classification typically only; historical reclassification/PIT needed | PIT classification and mapping changes usually unavailable without vendor | Screener HTML; external classifications may have access constraints | Medium | Defer sector-neutral momentum until a PIT classification source is selected |

### 7.1 Source-specific notes

- **Screener data:** The repository already consumes Screener endpoints; expanding reliance should be reviewed for source reliability and data accuracy.
- **yfinance reliability:** yfinance is an unofficial community wrapper and can change or rate-limit. It is reasonable for the existing prototype/research pipeline but not an authoritative PIT or delisting source.
- **PIT and survivorship:** current Screener query plus current mapping applied to all history is survivor-biased. Official NSE reconstitution notices/constituent snapshots (or bhavcopy/ISIN mapping) are needed to build a defensible historical cross-sectional ranking universe. The Nifty 500 methodology's semi-annual review dates are a minimum cadence for universe snapshots, with ad-hoc changes handled separately.
- **Indian evidence caveat:** the NSE research paper and local fixtures are not a substitute for a walk-forward test on the exact Nifty 500/mid/small-cap breakout sample; momentum premia can vary by period, benchmark, market cap, and liquidity.

## 8. Recommendation for Phase 13 decision

1. **KEEP** the current 0–100 scale, weekly completed-bar observation timing, dual absolute-plus-relative concept, and published `momentumScore` compatibility fields. Keep the current implementation unchanged until Phase 13 approves a replacement.
2. **REPLACE (recommended when approved):** the 26-week unbounded self-history percentile design with a **12-1 (52-week skip 4-week) absolute-plus-relative** design. Prefer Option B cross-sectional percentile ranks across a point-in-time eligible universe; use Option A fixed-window (e.g., trailing ≤156 weeks, minimum 52 observations) only as an interim existing-data step if PIT constituents are not yet integrated.
3. **ADD (existing source and after approval):**
   - publish momentum diagnostics (`roc13`, `roc26`, `roc52`, `roc12_1`, `benchmarkRoc26/52`, `relativeReturn`, `absoluteScore`, `relativeScore`, formula/benchmark/coverage metadata) so rankings are explainable;
   - evaluate 52-week-high proximity, trend confirmation (50-week EMA/200-day SMA/price > Supertrend), and weekly volume confirmation (`volume > volumeEma50`) as optional filters/diagnostics in a real-data backtest; do not hard-wire them into the score initially and avoid double-counting the existing Supertrend breakout gate;
   - add explicit guards for minimum history, null endpoints, benchmark staleness, tie handling, and benchmark-entity display.
4. **DEFER:**
   - historical cross-sectional 12-1/52-week-high ranking until NSE/Nifty Indices constituent history and PIT universe snapshots are integrated and tested;
   - sector/industry-neutral momentum, volatility-scaled/residual momentum, turnover/liquidity/free-float factors, and fundamental-momentum overlays until reliable PIT sources are selected and incremental value is demonstrated.
5. **VALIDATION REQUIREMENTS before any formula ships:** unit tests for 12-1 window/skip, missing/stale/benchmark-entity cases, tie/midrank and null handling; fixture/schema parity updates; walk-forward/out-of-sample Nifty 500 (and mid/small-cap) tests comparing current vs candidate on rank IC, top-decile/quintile spreads, turnover, drawdown, and threshold pass rates; explicit look-ahead/survivorship audit.

### Open questions for the user (Phase 13)

- Should the score use 12-1 only, or a 6-month + 12-1 blend? Should 3-month returns be diagnostic only?
- Should the primary cross-sectional design wait for official PIT Nifty 500 constituent history, or should an interim fixed-window own-history 12-1 score ship first?
- Is Nifty 500 the final benchmark (current default), or should another index/benchmark policy be configurable? How should the benchmark index's own displayed score be defined?
- Should trend/52-week-high/volume confirmation be part of the score, optional UI filters, or deferred entirely?
- What minimum history, universe size, staleness limit, and tie-breaking rules should be fixed in the implementation plan?

## 9. References

- Repository code and local fixtures:
  - `pipelines/long-term-breakout-screener-yfinance/src/ltb_yfinance/analytics.py`, `models.py`, `dataset.py`, `screener.py`, `timeutils.py`, `yfinance_client.py`, `config.py`
  - `pipelines/long-term-breakout-screener/config/indices.json`, `config/README.md`
  - `pipelines/long-term-breakout-screener/src/main/java/com/chirag/longtermbreakout/service/IndicatorService.java`, `DatasetAssembler.java`
  - `pipelines/common-screener-components/src/main/java/com/chirag/screener/common/analytics/PercentileCalculator.java`
  - `data/long-term-breakout-screener/yfinance/test/details/stocks/100.json`, `2726.json`; `data/long-term-breakout-screener/yfinance/test/details/indices/*.json`; legacy `data/long-term-breakout-screener/test/...`
- Jegadeesh, N. and Titman, S. (1993), "Returns to Buying Winners and Selling Losers: Implications for Stock Market Efficiency," Journal of Finance 48(1): https://onlinelibrary.wiley.com/doi/10.1111/j.1540-6261.1993.tb04702.x
- George, T. J. and Hwang, C.-Y. (2004), "The 52-Week High and Momentum Investing," Journal of Finance 59(5): https://onlinelibrary.wiley.com/doi/10.1111/j.1540-6261.2004.00695.x
- Lee, C. M. C. and Swaminathan, B. (2000), "Price Momentum and Trading Volume," Journal of Finance 55(5): https://onlinelibrary.wiley.com/doi/10.1111/0022-1082.00280
- Moskowitz, T. J., Ooi, Y. H. and Pedersen, L. H. (2012), "Time Series Momentum," Journal of Financial Economics 104(2): https://www.sciencedirect.com/science/article/pii/S0304405X11002613
- Asness, C. S., Moskowitz, T. J. and Pedersen, L. H. (2013), "Value and Momentum Everywhere," Journal of Finance 68(3): https://onlinelibrary.wiley.com/doi/abs/10.1111/jofi.12021
- Faber, M. T. (2007), "A Quantitative Approach to Tactical Asset Allocation": https://papers.ssrn.com/sol3/papers.cfm?abstract_id=962461
- NSE research paper on momentum in Indian equities (1995–2008 sample): https://nsearchives.nseindia.com/content/research/res_paperfinal223.pdf
- NSE Indices, Nifty 500 index methodology/factsheet (semi-annual review/reconstitution): https://nsearchives.nseindia.com/content/indices/ind_nifty_500.pdf and https://www.nseindia.in/static/products-services/indices-nifty500-index
- NSE Indices, Methodology Document for Equity Indices: https://nsearchives.nseindia.com/content/indices/Method_NIFTY_Equity_Indices.pdf
- Screener.in company page example (fields/data credits): https://www.screener.in/company/RELIANCE/consolidated/
- yfinance documentation: https://ranaroussi.github.io/yfinance/ ; GitHub: https://github.com/ranaroussi/yfinance
- Recent working paper on reproducible Indian factor premia, reporting benchmark sensitivity of momentum premia (not peer-reviewed; cited as directional context only): https://papers.ssrn.com/sol3/papers.cfm?abstract_id=6850938

## 10. Validation performed

- Audited the current Python momentum formula, benchmark alignment, missing-data behavior, output contract, configuration defaults, and Java/Screener parity implementation.
- Reproduced every stored momentum score in the local schema-4 stock and index fixtures with zero mismatches (113 non-null score rows per stock; first score 2024-10-18).
- Computed local distributions for ABC, XYZ, combined stocks, and the four local indices; documented breakout joins and legacy-vs-YFinance price-source score differences.
- Recomputed latest current scores under each locally available benchmark index to demonstrate benchmark sensitivity.
- Computed local candidate metrics (3m/6m/12m/12-1, 12-1 relative, 52-week-high proximity, EMA/Supertrend trend state, volume ratio) from local fixtures only.
- Ran deterministic, seeded synthetic-panel comparisons for responsiveness/stability/turnover, explicitly labeled as non-market illustrative evidence; temporary scripts were kept outside the repository and removed after analysis.
- Reviewed cited method and provider sources via public web search/fetch; no production data was fetched or persisted.

## 11. Scope compliance

- No application, pipeline, test, or configuration code changes were made.
- No commits or pushes were made for this review-only phase.
- No production data was modified or persisted; calculations used existing local fixtures only.
- This report and the local execution-plan/Progress Log updates remain local under the ignored `plans/` folder.
