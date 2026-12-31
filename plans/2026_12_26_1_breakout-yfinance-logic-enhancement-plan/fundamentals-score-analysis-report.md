# Fundamentals Score Analysis Report (Phase 11)

Date: 2026-12-27
Scope: Review-only fundamentals score analysis for the YFinance Long-Term Breakout Screener.
Status: Local analysis report for user review. No application, pipeline, test, or configuration code was changed.

## 1. Executive summary

- The current fundamentals score is a **0–100 average of two cumulative TTM direction scores**:
  `fundamentalsScore = (salesDurability + netProfitDurability) / 2`.
  Each durability value is the percentage of quarter-over-quarter increases across **all** non-null TTM observations in the available history, not a fixed trailing window.
- The formula is fully supported by the existing Screener quarterly inputs (`Quarter Sales`, `GPM`, `OPM`, `NPM`) and is directionally consistent with the fundamental-momentum and profitability evidence, but it has four material weaknesses:
  1. **Path/history dependence:** the cumulative denominator makes old history dominate recent performance.
  2. **No magnitude or sign handling:** a 0.1% increase counts the same as a 100% increase; loss narrowing is treated like profit growth.
  3. **Point-in-time weakness:** quarterly rows are joined by quarter-end date, not the actual filing/announcement date, and historical data is the current snapshot.
  4. **Narrow quality coverage:** operating-profit durability and gross-profit durability are computed but unused; margins, balance-sheet risk, cash conversion, and returns on capital are not scored.
- Local test data contains only synthetic monotonic fixtures: **all non-null fundamentals scores are 100.0** for both stocks, so the local dataset cannot demonstrate discrimination between good and weak businesses.
- Recommendation summary for the Phase 13 decision:
  - **KEEP:** sales and net-profit TTM direction analysis, 0–100 scale, existing event outputs, and existing PE/market-cap context outside the score.
  - **REPLACE (recommended when implementation is approved):** unbounded cumulative denominator with a bounded trailing window (e.g., last 8 TTM pairs) plus minimum-history, sign, and magnitude guards; add a point-in-time availability policy.
  - **ADD (existing-source, after approval):** operating-profit/margin durability using the already available `opm`/`operatingProfitTtm` fields, with missing-sector fallback.
  - **DEFER:** ROE/ROCE, debt/equity, interest coverage, accruals/cash conversion, Piotroski F-score, Altman Z-score, and analyst revisions until reliable point-in-time data sources are validated.
- No score implementation is authorized by this report.

## 2. Baseline: current fundamentals score

Code references: `pipelines/long-term-breakout-screener-yfinance/src/ltb_yfinance/analytics.py` (lines 717–816 and 934–943), `models.py` (lines 75–140), `screener.py` (lines 209–257 and 403–426), `dataset.py` (lines 576–599 and 807–855); Java equivalent in `pipelines/long-term-breakout-screener/src/main/java/com/chirag/longtermbreakout/service/DurabilityService.java` and `DatasetAssembler.java`.

### 2.1 Inputs and formula

Screener quarterly data is fetched from:

`/api/company/<id>/chart/?q=GPM-OPM-NPM-Quarter+Sales&days=10000&consolidated=true`

The parser keeps four metrics per quarter:

| Raw input | Meaning | Derived field |
|---|---|---|
| `Quarter Sales` | Quarterly sales (₹ Cr in Screener display; raw number in API) | `sales` |
| `GPM` | Gross profit margin % | `grossProfit = sales × GPM / 100` |
| `OPM` | Operating profit margin % | `operatingProfit = sales × OPM / 100` |
| `NPM` | Net profit margin % | `netProfit = sales × NPM / 100` |

Derived values:

- TTM value = sum of the latest four quarterly values; `null` unless all four are non-null (`_ttm`, lines 723–737).
- For each of `sales_ttm`, `gross_profit_ttm`, `operating_profit_ttm`, `net_profit_ttm`:
  - Walk the full sorted quarterly history.
  - Count sequential pairs where both TTM values are non-null.
  - `durability = 100 × increasing_pair_count / valid_pair_count` (lines 760–774, and Java `DurabilityService.compute`, lines 56–77).
- `fundamentalsScore = (salesDurability + netProfitDurability) / 2` when both are non-null; otherwise `null` (lines 782–784).
- `priorQuarterCount` is the count of prior non-null TTM observations for the first available series in priority order sales → gross profit → operating profit → net profit (lines 785–793).
- The first possible score appears on the **fifth quarterly observation** (four quarters to form the first TTM plus one prior TTM pair). In the fixtures there are 12 quarters and 8 non-null scores (`quarterly.rows`).

### 2.2 Outputs and event join

- Quarterly output columns (`dataset.py` lines 76–92): `date, sales, gpm, opm, npm, grossProfit, operatingProfit, netProfit, salesTtm, grossProfitTtm, operatingProfitTtm, netProfitTtm, salesDurability, grossProfitDurability, operatingProfitDurability, netProfitDurability, fundamentalsScore, priorQuarterCount`.
- The detail document stores the full `quarterly` table; `summary.json` stores `latestFundamentalsScore`; breakouts store `fundamentalsScore` and `fundamentalsQuarter`.
- Event join (`analytics.py` lines 934–943; Java `findLatestOnOrBefore`): select the latest quarterly row whose **quarter-end date** is on or before the breakout date (i.e., `date <= breakout_date`). No filing date or publication lag is stored or applied.
- Note: `AnalyzedBreakout` has `sales_durability` and `net_profit_durability` fields, but `_detail_breakout_dict`/`_summary_breakout_dict` serialize only `fundamentalsScore` and `fundamentalsQuarter` (plus existing event fields); durability is only exposed in the `quarterly` table.

### 2.3 Current score distributions (local/test data only)

Source: `data/long-term-breakout-screener/yfinance/test/details/stocks/100.json` (ABC) and `2726.json` (XYZ), schema 4, `asOfWeek = 2026-12-11`; the schema-3 Screener test fixture carries the same quarterly figures. No production data was fetched or persisted.

| Stock | Quarters | Non-null score rows | Score range | Latest score | Breakout joins |
|---|---:|---:|---|---:|---|
| ABC (100) | 12 (2023-12-31 … 2026-09-30) | 8 | 100.0–100.0 | 100.0 | 2026-12-11 → score 100.0, quarter 2026-09-30 |
| XYZ (2726) | 12 (2023-12-31 … 2026-09-30) | 8 | 100.0–100.0 | 100.0 | 2025-08-15 → 100.0 / 2025-06-30; 2026-12-11 → 100.0 / 2026-09-30 |

Both fixtures are synthetic monotonic series: every quarter's sales, margins, TTM sales, and TTM net profit increase. Distribution summary for the 16 non-null score rows across both stocks: min = median = mean = max = 100.0 (zero dispersion). This validates serialization and join behavior but **cannot** validate ranking or predictive power.

### 2.4 Baseline weaknesses and decision-useful evidence from fixtures

1. **History-length bias (path dependence).** Because the denominator is every valid TTM pair since inception, a long history of early growth masks a recent deterioration; a newly listed company gets a much more responsive score.
   - Deterministic synthetic illustration using the current formula (not a market claim):
     - 4 growth quarters then 4 declining quarters → final score **50.0**.
     - 12 growth quarters then the same 4 declining quarters → **83.3**.
     - 24 growth quarters then the same 4 declining quarters → **87.5**.
     - 40 growth quarters then the same 4 declining quarters → **92.5**.
   - Another synthetic 12-quarter series (growth then four declining quarters) ended at **75.0**, while an all-growing 12-quarter series ends at **100.0**.
2. **Direction-only scoring.** A 0.01% increase and a 100% increase both contribute one "up" pair. Equal TTM values count as not increasing. The score cannot distinguish broad-based growth from a marginal, rounding-driven increase.
3. **No sign or near-zero handling.** `netProfitTtm` can be negative or near zero. Direction checks still work arithmetically, but loss-narrowing is conflated with profitable growth, and percentage magnitudes would be unstable if added without guards.
4. **Margin rounding.** `netProfit`, `operatingProfit`, and `grossProfit` are derived from Screener's rounded margin percentages (`sales × margin%`), so small directional flips can be driven by margin rounding rather than reported absolute profit. Absolute profit line items are not in the current quarterly contract.
5. **Point-in-time (look-ahead) risk.** Quarter-end date is not filing date. SEBI LODR Regulation 33 requires quarterly results within 45 days of quarter-end (Q1–Q3) and annual audited results within 60 days (Q4). A breakout occurring between quarter-end and the actual filing date would join a quarter that was not yet public; in this repository the 2025-08-15 breakout joins the 2025-06-30 quarter (46 days later, near the 45-day deadline) and 2026-12-11 joins 2026-09-30 (72 days later). Additionally, the Screener endpoint returns one current/restated history; there is no as-of-vintage snapshot.
6. **Unused computed fields.** `operatingProfitDurability` and `grossProfitDurability` are computed for every quarter but excluded from the score.
7. **Consolidated-only basis.** The quarterly URL hardcodes `consolidated=true`; the contract does not record whether a company supplied consolidated or standalone-equivalent data, or whether its basis changed over time.

## 3. Current data inventory (what is already available)

### 3.1 From Screener (current YFinance pipeline)

| Attribute | Source in pipeline | Status |
|---|---|---|
| Company code/name/link, Screener company id | Screener query result (`ScreenerEntityRef`) | Available |
| Market cap, Stock P/E, description | Company page HTML parsed by `parse_company_attributes` (`screener.py` lines 403–426) | Available |
| Quarterly sales, GPM, OPM, NPM | Quarterly chart JSON (`parse_quarterly_response`) | Available |
| Quarterly gross/operating/net profit, TTM values, durability values, `fundamentalsScore`, `priorQuarterCount` | Derived in analytics/dataset | Available |
| PE/market cap are in detail/summary/breakouts; fundamentals rating appears in UI | Contract/UI | Available |

### 3.2 From YFinance (current pipeline)

- Daily OHLCV, adjusted close, splits, dividends, exchange mapping, corporate-action adjustments, daily/weekly HEMA/Supertrend indicators, weekly prices, benchmark/index close series.
- News/earnings/fundamental statement calls are **not currently used** by the pipeline.

### 3.3 Attributes not currently available

- Balance sheet: borrowings/debt, equity, reserves, total assets, current assets/liabilities, cash, receivables, inventory.
- Cash flow: operating cash flow, capex, free cash flow, investing/financing cash flow.
- Income detail: interest/finance cost, depreciation, PBT, tax, EPS, share count, EBITDA, other income.
- Ratio/quality attributes: ROCE, ROE, debtor/inventory/payable days, current ratio, interest coverage, debt/equity, dividend yield, book value.
- Filing/announcement dates, statement basis (consolidated/standalone), restatement/vintage metadata, sector/industry classification (currently only free-text description).

## 4. Candidate fundamentals parameters: evaluation

Legend for recommendations: **KEEP**, **ADD**, **REPLACE**, **DEFER**. Evidence means supported by a cited study/definition or direct code/data inspection; assumptions are explicitly marked.

| Candidate | Potential benefit / evidence | Drawbacks, assumptions, false-positive risks | Existing-source availability | Recommendation |
|---|---|---|---|---|
| Current TTM sales durability + net-profit durability (direction share) | Simple, reproducible, already implemented; directional fundamental momentum has academic support (profits/earnings trends carry information beyond price momentum) | History-length bias, direction-only, no magnitude/sign guards, no balance-sheet or cash check | **Available** from Screener quarterly sales/NPM | **KEEP** as core signal, **REPLACE** cumulative denominator with bounded trailing window in a future implementation |
| TTM revenue growth magnitude (YoY/sequential) | Captures size of growth, not just direction; easy to explain; smooths seasonality via TTM | High base rates, cyclical peaks, acquisitions/divestitures, FX/one-offs, sector differences; negative/near-zero base issues if using percentages | **Available** (`salesTtm`; quarterly `sales`) | **ADD** as magnitude context/gate, not standalone replacement; needs guards |
| TTM earnings/net-profit growth magnitude | Connects accounting performance to value creation; complements sales | Earnings are noisier than sales; margin/one-off/tax effects; negative earnings make percentages meaningless; accounting changes | **Available** (`netProfitTtm`, `npm`) | **ADD** with sign/near-zero guards; retain direction durability as separate component |
| Consecutive-quarter consistency | Rewards persistent improvement over one-off quarters; matches current 100/0 style | Overlaps with durability; quarter seasonality and lumpy sectors; fixed window choice is a design assumption unless validated | **Available** (all TTM series) | **KEEP** within a revised bounded-window implementation; avoid double-counting with growth magnitude |
| Operating-margin / operating-profit trend | Profitability quality; operating profit durability is already computed; margin expansion can reveal operating leverage | Sector/mix effects; financials (banks/NBFCs) do not map to manufacturing OPM; margin can be managed via cost cuts; consolidated classification changes | **Available** (`opm`, `operatingProfitTtm`, `operatingProfitDurability`) | **ADD** modestly after sector/missing-data handling; otherwise keep as diagnostic |
| Gross-margin trend/durability | Gross profitability/quality evidence (gross profits-to-assets premium); `grossProfitDurability` already computed | Less meaningful for financials/services; raw-material pass-through and mix; still derived from rounded GPM | **Available** (`gpm`, `grossProfitTtm`, `grossProfitDurability`) | **DEFER** as scoring input; keep as computed diagnostic |
| Debt/equity, interest coverage, balance-sheet leverage | Captures solvency and false-positive risk (high growth funded by leverage); Piotroski/Almanac-style leverage flags; distress models use leverage/coverage | Sector-specific norms (financials, utilities); debt seasonality; off-balance-sheet/leases; requires absolute debt and interest figures | **Not currently available** in pipeline; visible on Screener company page; possible via yfinance statements; authoritative via BSE/NSE filings | **DEFER** until PIT source and financial-sector rules are validated |
| ROE / ROCE / ROA | Measures profitability per unit of capital; widely used quality/return-on-capital factor; supports separating genuine business quality from leverage | Book-value/accounting distortions, negative equity, sector differences, one-off profits; must be PIT and consistently consolidated | **Not currently available**; Screener company page shows ROCE/ROE; derivable from statements; not in current quarterly API | **DEFER** until source validated; then **ADD** as quality overlay after approval |
| Cash conversion / accruals (CFO/PAT, Sloan accrual ratio, CFO > net income) | Earnings quality: Sloan (1996) documents accrual anomaly; cash-backed profits are more persistent than accrual-driven profits; Piotroski includes CFO/ROA and accrual checks | Statement timing/classification differences; negative CFO from growth working capital; banks' CFO patterns; needs cash flow and balance sheet data; restatements | **Not currently available** in pipeline; Screener company page has Cash Flows table; yfinance `quarterly_cashflow`/`quarterly_balance_sheet` exist; authoritative filings needed for PIT | **DEFER** — highest-value future addition after PIT source validation |
| Piotroski F-score (9 binary signals) | Well-known composite combining profitability, leverage/liquidity, and operating efficiency; easy to explain as 0–9 | Requires annual/balance-sheet/cash-flow data; one-year comparison is cyclical/sector-sensitive; averaging/aggregating in a 0–100 score needs normalization | **Not currently available** (components missing) | **DEFER** as a future composite once components are sourced and PIT-tested |
| Altman Z-score / distress model | Long-standing bankruptcy-risk benchmark using working capital, retained earnings, EBIT/assets, sales/assets, leverage/market equity | Designed for manufacturers; not reliable for financials; coefficients calibrated on US data; needs many balance-sheet/P&L items; bankruptcy is rare and event-dated | **Not currently available** | **DEFER**; do not include without independent validation for Indian sectors |
| Analyst earnings revisions / surprise | Fundamental momentum literature argues earnings momentum subsumes price momentum; revisions can be timely | Requires analyst estimates/surprise data with publication timestamps; coverage bias toward large caps; cost; not in current pipeline | **Not available** | **DEFER**; out of scope without a new paid data source |
| Valuation (PE, market cap; not strictly a quality metric) | PE/market cap already in contract; could be a risk filter or valuation context | Cyclical/negative earnings make PE unstable; value traps; not a durability measure | **Available** (`peRatio`, `marketCap`) | **KEEP OUTSIDE SCORE** as display/context unless user explicitly wants a valuation overlay |

### 4.1 Evidence vs assumptions

- **Evidence:**
  - Gross profits-to-assets profitability has predictive power for cross-sectional returns and subsumes many earnings-related anomalies (Novy-Marx, NBER Working Paper 15940).
  - Earnings/fundamental momentum explains much of price-momentum performance (Novy-Marx, NBER Working Paper 20984).
  - Accruals and cash-flow components of earnings carry information about future earnings; high accruals are associated with lower future returns (Sloan, 1996).
  - Piotroski F-score combines profitability, leverage/liquidity, and efficiency signals; definitions and sector/cyclicality caveats are documented (Piotroski 2000/2002 summary; Wikipedia overview).
  - Altman Z-score is a multi-ratio distress model; its limitations for financials and non-manufacturers are documented (Wikipedia overview; Altman 1968/2000).
  - Current code and local fixtures exactly match the baseline formula and output behavior described above.
  - Screener LODR deadlines justify a conservative lag until filing dates are available.
- **Assumptions (not validated for Nifty 500 / Indian data in this phase):**
  - A trailing 8 TTM-pair window is a reasonable responsiveness/stability trade-off.
  - Weightings such as 40/35/25 are design starting points requiring backtests.
  - Operating-margin trend should receive modest weight and needs sector-aware missing handling.
  - The cited US academic results may not transfer uniformly to Indian mid/small caps or to breakout-selected samples.
  - Screener company-page fields are parseable consistently, but robustness review is needed before reliance.

## 5. Candidate formula options (for discussion only; not implemented)

All options preserve a 0–100 scale and use the existing event join semantics once a point-in-time policy is chosen. These are proposals, not claims of validated performance.

### 5.1 Option A — Minimal refinement using only current data (recommended baseline)

Fix the denominator and guards while keeping the current two-component core:

- For each of sales and net profit:
  - Compute TTM series as today.
  - Use only the **trailing up to 8 valid TTM pairs** (i.e., about two years of TTM observations) from the most recent valid TTM value; `durability8 = 100 × up_pairs / valid_pairs` over that window.
  - Require at least **4 valid TTM pairs** for a component; otherwise component is `null` (or score uses the available component with weight renormalization, subject to policy).
  - Guard signs/zeros: if TTM sales or TTM net profit is non-positive/near-zero, do not apply a naive percentage-growth rule; use sign-aware rules (e.g., loss-making → positive transition may receive a bounded flag or explicit excluded status, not an unbounded % score).
- `fundamentalsScore = (salesDurability8 + netProfitDurability8) / 2` when both are valid, preserving compatibility with existing 0–100 range and fields.
- Add point-in-time join:
  - Preferred: store actual filing/announcement date and join on `filing_date <= breakout_date`.
  - Until available: use `available_date = quarter_end + 45 days` for Q1–Q3 and `quarter_end + 60 days` for Q4 (SEBI LODR Reg 33 context) as a conservative lag policy; record the policy version.
- Keep output fields; add `scoreVersion`/`scoreWindow`/`availableDate` metadata when implementation is authorized.

### 5.2 Option B — Add operating profitability/margin durability (still existing data)

Extend Option A with the already computed operating-profit dimension:

- Components:
  - `salesDurability8` (e.g., 40% weight)
  - `netProfitDurability8` (e.g., 35% weight)
  - `operatingProfitDurability8` or TTM operating-margin trend (e.g., 25% weight)
- Missing-data policy: if operating data is not meaningful for a sector (e.g., banks/NBFCs) or is missing, renormalize the two available weights (e.g., sales/net 50/50) or flag the disclosure, rather than dropping the score.
- Add operating-margin delta as an explanatory/diagnostic field; do not count both absolute operating-profit growth and margin delta in the composite without backtest justification.
- Optional gross-profit/margin input: keep out of the score initially because of financials/services comparability and rounded GPM; show as diagnostic only.

### 5.3 Option C — Expanded quality/risk composite (deferred; requires new data)

Only after sources are validated and PIT metadata exists:

- Add a quality/balance-sheet overlay such as ROE/ROCE, debt/equity, interest coverage, and cash conversion/accrual quality.
- Build on evidence-aligned approaches (e.g., Piotroski-style binary checks, accrual ratio, return-on-capital metric) rather than ad hoc unbounded ratios.
- Define sector exclusions/adaptations (especially financials for ROCE/OPM/Altman Z) and missing-data handling before assigning weights.
- Normalize each component to a defined 0–100 or binary scale and validate with rank/decile/backtest studies on Nifty 500 before replacing the current score.

### 5.4 Minimum guardrails for any score version

1. **Point-in-time:** only data public on or before the breakout date; never join quarter-end date directly without filing lag.
2. **History comparability:** fixed trailing window or explicit maturity adjustment; no unbounded all-history denominator.
3. **Zero/negative profits and margin rounding:** explicit sign rules; prefer absolute reported profit line items over `sales × rounded margin%` where possible.
4. **No look-ahead in backtests:** snapshot the score as of each historical breakout date, not recomputed from today's restated data.
5. **Missing data transparency:** null-safe outputs, quality warnings (existing Phase 9 conventions), and no fabricated zero values.
6. **Versioned outputs:** score formula/version and quarter availability metadata in JSON so historical comparisons remain interpretable.

## 6. Source and provider assessment for unavailable attributes

| Provider/source | Authority & coverage | Historical depth / cadence | Restatements & PIT | Access, reliability, cost | Integration effort | Assessment |
|---|---|---|---|---|---|---|
| **Current Screener quarterly chart API** (`GPM-OPM-NPM-Quarter Sales`) | Already in production; data credited to CMOTS on Screener pages; consolidated query | `days=10000`; fixture shows 12 quarters; actual depth per company not verified here | No filing date; returns current/restated series; consolidated-only parameter | Already integrated | Low for fields already parsed; no new call for Option A/B existing fields | Keep for current fields; PIT gap remains |
| **Screener company page HTML** (already fetched for attributes) | Public company page shows Balance Sheet, Cash Flow, P&L, Ratios (ROCE, ROE, debtor days, etc.), shareholding; data provider CMOTS as credited on page | Annual/quarterly tables; page updated on filings; cadence not formally defined | Page shows current view; no historical as-of snapshots or filing dates in extracted tables | Same HTML request already made; parsing more fields is feasible but HTML structure can change; rate limiting needed | Medium (extend parser + validation + fixtures) | Best low-effort candidate for ROCE/ROE/debtor days/cash-flow fields, but PIT concerns must be addressed first |
| **yfinance financial statements** (`quarterly_income_stmt`, `quarterly_balance_sheet`, `quarterly_cashflow`, etc.) | Community library over Yahoo Finance; docs list statement APIs | Yahoo coverage for Indian tickers is typically shorter/incomplete; community reports note missing line items and occasional statement alignment issues | No guaranteed filing timestamps; restatements/missing fields; not authoritative for Indian filings | Already installed; free; Yahoo endpoint changes/rate limits; secondary/community reliability warnings | Medium (fetch, validate, map fields, handle nulls/NaN and coverage) | Useful for prototyping or coverage checks; not recommended as sole production source for balance-sheet/cash-flow scoring without validation |
| **BSE/NSE/SEBI filings & XBRL/annual reports** | Primary regulatory disclosures; authoritative; filing/announcement timestamps available | Full filing history and as-reported values; latest quarter annual/audited results | Best PIT foundation if timestamped and archived; restatements can be tracked separately | Public filings; XBRL formats vary; parsing/attachment extraction effort; rate-limit handling required | High (fetching, XBRL/PDF parsing, entity mapping, storage, validation) | Recommended direction if quality/risk factors become a production feature requiring defensible PIT data |
| **Commercial/fundamental data APIs** (not evaluated in depth here) | Varies by vendor; possible convenience and normalized statements | Vendor-dependent | Vendor-dependent; must contractually provide filing dates/vintages | Cost and redistribution limits unknown; requires procurement/security review | Medium-high | Defer until scope justifies paid data; evaluate only with explicit user approval |

### 6.1 Source-specific notes

- **Screener company-page data:** The project already consumes Screener endpoints; expanding parsing of company-page fundamentals should be reviewed for source reliability and data accuracy before implementation.
- **Screener data basis:** the company page has consolidated/standalone toggles; the YFinance pipeline requests `consolidated=true`. The current model does not record the basis or handle missing consolidated data explicitly; any new fields must carry basis metadata.
- **yfinance reliability:** yfinance's own docs expose quarterly statement APIs, but it is a community wrapper around Yahoo Finance; there are community reports of missing/occasionally misaligned statement items. Treat yfinance fundamentals as a secondary/prototyping source, not an authoritative filing source.
- **Point-in-time:** an authoritative filing date is required for defensible historical backtests. Where only quarter-end dates are available, a documented availability lag (45/60-day SEBI rule as a conservative proxy) is the minimum interim policy; this reduces but does not eliminate look-ahead from early filers or restatements.

## 7. Recommendation for Phase 13 decision

1. **KEEP** the current two-component TTM direction methodology as the core baseline; it is transparent, uses existing data, and is directionally aligned with fundamental-momentum/profitability evidence.
2. **APPROVE FOR FUTURE IMPLEMENTATION (pending Phase 13 confirmation):** a bounded trailing-window version of the same score (Option A) with minimum-history, sign/zero, and magnitude guards, plus an explicit point-in-time availability policy. This requires no new data source.
3. **ADD AFTER APPROVAL (existing source):** operating-profit/margin durability as a modest third component (Option B), only after a sector/missing-data policy is defined. For financials/services where OPM is not meaningful, fall back to sales/net-profit components rather than failing or fabricating values.
4. **DEFER** all balance-sheet, cash-flow, ROE/ROCE, debt/coverage, accrual, Piotroski, Altman, and analyst-revision factors until:
   - a reliable source with filing dates and statement-basis metadata is selected (likely BSE/NSE/SEBI filings; Screener page and yfinance statements as possible interim candidates), and
   - point-in-time backtests on Indian/Nifty 500 data demonstrate incremental value over Option A/B.
5. **KEEP PE/market cap outside the score** as context unless the user explicitly requests a separately labeled valuation overlay.
6. **VALIDATION REQUIREMENTS before any score change ships:** unit tests for sign/zero/missing/lag/window behavior, fixture/schema updates, parity/contract checks, and out-of-sample/PIT backtests comparing score deciles and breakout outcomes across Nifty 500. Current local fixtures are insufficient for performance validation.

### Open questions for the user (Phase 13)

- Should the score remain limited to sales and net-profit durability, or add operating-margin durability using existing OPM data?
- What trailing window and minimum-history rule should be used (e.g., 8 TTM pairs, minimum 4 valid pairs) if replacing the cumulative denominator?
- Is the conservative 45/60-day filing lag acceptable as an interim PIT policy, or must implementation wait for actual filing dates?
- Are balance-sheet/cash-flow factors a future priority worth obtaining/authoritative-source integration effort, or should they remain deferred?

## 8. References

- Current repository code and local fixtures:
  - `pipelines/long-term-breakout-screener-yfinance/src/ltb_yfinance/analytics.py`, `models.py`, `screener.py`, `dataset.py`
  - `pipelines/long-term-breakout-screener/src/main/java/com/chirag/longtermbreakout/service/DurabilityService.java`, `service/DatasetAssembler.java`
  - `data/long-term-breakout-screener/yfinance/test/details/stocks/100.json`, `2726.json`
- Screener.in company page example (fields, Ratios/Cash Flow/Balance Sheet, data provider credit): https://www.screener.in/company/RELIANCE/consolidated/
- Screener.in About Us: https://www.screener.in/guides/about-us/
- yfinance financial statement API documentation: https://ranaroussi.github.io/yfinance/reference/yfinance.financials.html
- Novy-Marx, R. (2010), "The Other Side of Value: Good Growth and the Gross Profitability Premium," NBER Working Paper 15940: https://www.nber.org/papers/w15940
- Novy-Marx, R. (2015), "Fundamentally, Momentum is Fundamental Momentum," NBER Working Paper 20984: https://www.nber.org/papers/w20984
- Sloan, R. G. (1996), "Do Stock Prices Fully Reflect Information in Accruals and Cash Flows about Future Earnings?" The Accounting Review 71(3): https://www.jstor.org/stable/248290
- Piotroski F-score definition and limitations: https://en.wikipedia.org/wiki/Piotroski_F-score
- Altman Z-score definition and limitations: https://en.wikipedia.org/wiki/Altman_Z-score
- NSE FAQ on submission of financial results under Regulation 33 of SEBI LODR (45/60-day filing deadlines): https://nsearchives.nseindia.com/web/mediaattachment/2025-11/FAQs_on_submission_of_financial_results_as_per_Regulation_33_of_SEBI_LODR_Regulations_2015_20251117171024.pdf
- Community yfinance issue example on financial statement alignment: https://github.com/ranaroussi/yfinance/issues/2584
- Community/third-party notes on Indian financial statement coverage for yfinance (secondary; secondary reliability signal only): https://dalalos.in/compare/yfinance-india-alternative

## 9. Validation performed

- Audited current fundamentals formula, quarterly parser, contract columns, event join, and Java parity implementation.
- Computed baseline score distributions from local YFinance/Screener test fixtures only.
- Ran deterministic local comparison scripts illustrating history-window sensitivity (all temporary scripts removed after analysis; no code or data changes committed).
- Reviewed candidate definitions and provider documentation via public web sources listed above.

## 10. Scope compliance

- No application, pipeline, test, or configuration code changes were made.
- No commits or pushes were made for this review-only phase.
- This report and the local execution-plan/Progress Log updates remain local under the ignored `plans/` folder.
