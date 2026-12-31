# Long-Term Breakout Screener — Enhancement Round 2 Plan & Checklist

> **Status:** Approved defaults — ready for implementation (clarifications resolved 18-Dec-2026)  
> **Requested:** 18-Dec-2026  
> **Baseline:** `main` at `bf305189f` (after `a0e443c0f`; includes the separately committed NHB import cleanup)  
> **Clarifications:** `plans/breakout-screener-plan/enhancements-questions.md`  
> **Use this document as the resumable checkpoint:** tick checklist items (`- [x]`) and update the Progress Log as work proceeds.

---

## 1. Scope

This round covers twelve items: the ten requested enhancements, the fundamentals-score correction clarified on 18-Dec-2026, and the EMA50 breakout-entry filter clarified on 18-Dec-2026. The original request numbered two items as “5”; this plan labels them **R5 (chart return label)** and **R6 (chart range slider)** so each item has a unique reference.

| Ref | Requested enhancement | Primary workstreams |
|-----|-----------------------|---------------------|
| R1 | Allow hiding the left navigation in desktop mode | Shared `site-shell` |
| R2 | Weekly screen: pills for last 12 weeks + dropdown for earlier weeks | Backend summary metadata / `breakouts.json`; weekly tab UI |
| R3 | Stop calculating Supertrend; trail exits using 50-week EMA; remove Supertrend everywhere | Backend analytics/contracts; charts/UI; tests/docs; common-module cleanup |
| R4 | Calculate returns for short-term breakouts as well | Backend analyzer/contracts; tables/charts/summary |
| R5 | On charts, show only total return in the label; remove CAGR | Chart label/tooltip; keep or remove CAGR elsewhere per answer |
| R6 | Move chart date-range slider to the top of the chart panel | Shared `SyncedChartGroup` + styles |
| R7 | Identify previous all-time-high breakouts as `ATH`, with filters | Backend flag; badges/columns/filters across UI |
| R8 | Show how long each trade remained open in breakout tables | Backend `holdWeeks` for all events; table columns |
| R9 | Breakout only when previous peak is broken by at least 2%; otherwise peak continues | Backend peak/breakout algorithm; tests/data |
| R10 | Make price charts logarithmic by default; page-top option for linear | Shared chart scale helpers; LTB header state; stock/index charts |
| R11 | Fundamentals score: 100 only when TTM values increase continuously quarter-over-quarter | Backend `DurabilityService`; tests; docs |
| R12 | Breakout entry only when price is above 50-week EMA at breakout; otherwise skip it | Backend `PeakBreakoutAnalyzer`; tests; docs |

**Out of scope:** Live collector/index availability gaps, GitHub Pages deployment, scheduled workflow enablement, and unrelated NHB changes. The pre-existing one-line NHB import cleanup was committed separately as `bf305189f` before starting this plan work.

---

## 2. Resolved Defaults (confirmed 18-Dec-2026)

| Topic | Decision | Question |
|-------|----------|----------|
| Desktop nav collapse | Implement globally in shared `shared/ui/site-shell.js`, desktop only (`>760px`), persisted in `localStorage`; mobile drawer unchanged; hide button in sidebar + visible restore button in content. | Q5 |
| Weekly pills | Latest 12 weekly dates ending at `asOfWeek`; pills show date + count and remain present for zero-breakout weeks (disabled or empty state). | Q1 |
| Weekly dropdown | All earlier calendar weekly dates, newest first (including zero-breakout weeks). | Q1 |
| Weekly screen scope | Stocks only, consistent with current weekly tab; indices stay in the Indices tab. | Q1 |
| Weekly event scope | Selected week’s breakouts include long-term and short-term events; existing “Long-term only” toggle remains (default on), plus ATH filter; search applies to selected week. | Q1 |
| Weekly tab label | Rename tab label to “Weekly Breakouts” while keeping tab id `this-week`; default to latest week. | Q6 |
| ATH definition | `isAth` when the broken peak was the prior all-time high **at the time the peak formed**: `peakPrice` equals the highest weekly close seen up to and including the peak week (ties allowed). Evaluate ATH against closes up to the **peak week**, not the delayed breakout week, so intervening closes above the peak that stay within the 2% buffer (or are skipped by the EMA50 entry filter) do not erase ATH classification. | Q2, Q10 |
| ATH classification | Independent boolean badge (`ATH`) combinable with `Long-term` / `Short-term`; filters `All / ATH / Non-ATH` in weekly and analysis views; badges in tables/tooltips; show/count ATH in breakout views/filters first, add summary count if easy. | Q2, Q6 |
| Exit rule | First weekly close **below** 50-week EMA after the breakout week. Open trades are marked to the latest weekly close with status `OPEN`. | Q4 |
| 2% breakout threshold | First weekly close `>= peakPrice * 1.02` (inclusive, with small floating-point tolerance). Closes below/at the threshold leave the peak active and are ignored; a close above the peak but under 2% does **not** consume the peak, so a later close at least 2% above the same peak is a valid breakout at that later week. `weeksToBreak` is measured to the qualifying week. | Q4, Q7 |
| Breakout entry EMA filter | At the breakout week, also require weekly close **strictly above** 50-week EMA (`close > ema50`). If close is `>= peakPrice * 1.02` but `<= ema50` (or EMA50 is unavailable), ignore that week and keep the peak active; the breakout/entry is the first week satisfying both conditions. Exit trail still begins after entry and uses the first subsequent weekly close below EMA50. | Q9 |
| Fundamentals score | Durability for each TTM metric = percentage of valid **consecutive quarter-over-quarter** comparisons where the current TTM is strictly higher than the immediately preceding TTM. Score 100 only when every valid consecutive TTM step increases; a quarter that is merely higher than all earlier TTM values after a dip does **not** score 100. Composite remains average of sales and net-profit durability. | Q8 |
| Supertrend removal | Remove from LTB config, indicator rows/series, weekly columns, analyzer, validator, UI, charts, tests and docs. Delete now-unused common `SupertrendCalculator` and `WilderAtrCalculator` plus tests. | Q4 |
| Returns | Compute `holdWeeks`, `returnPct` and `cagrPct` for all stock and index breakouts (short-term and long-term), using the EMA50 trail. | Q3 |
| `breakouts.json` | Include all stock breakouts (short-term + long-term) with `isLongTerm` and `isAth`, so weekly history and analysis can share one dataset. | Q3 |
| CAGR removal | Remove CAGR from chart exit labels and chart tooltips only; keep CAGR in tables/analysis/data. | Q3 |
| Breakout Analysis short-term | Default minimum duration remains 50 weeks, but allow lowering the slider to 1 week so short-term events can be inspected. | Q3 |
| Price chart scale | Logarithmic by default for stock and index price panes only; page-top header toggle switches globally between `Logarithmic` and `Linear`; persist preference with log fallback. Other panes remain linear. | Q5 |
| Chart range slider | Move existing `SyncedChartGroup` range control above chart children; preserve sync, reset, tooltip and accessibility behavior. | — |
| Schema version | Bump LTB output schema from `1` to `2` because columns/fields change; frontend validators require `2`; regenerate local/public data after pipeline update. | — |

---

## 3. Detailed Technical Plan

### 3.1 Backend analytics and contracts

#### `LtbConfig`
- Add breakout threshold constant, e.g. `BREAKOUT_MIN_PCT = 2.0` or `BREAKOUT_THRESHOLD_RATIO = 0.02`.
- Remove `SUPERTREND_ATR_PERIOD` and `SUPERTREND_MULTIPLIER`.
- Keep `EMA_PERIOD = 50`, `PEAK_NEIGHBOR_WEEKS = 5`, `LONG_TERM_MIN_WEEKS = 50`, momentum constants.

#### Indicator models and `IndicatorService`
- Remove `supertrend` and `trend` from `IndicatorRow` / `IndicatorSeries` and all constructors/tests.
- `IndicatorService` continues computing `ema50`, volume EMA, and momentum; delete `SupertrendCalculator` import/usage.
- Weekly detail columns become:
  - Stock: `date, price, ema50, volume, volumeEma50, momentumScore`
  - Index: `date, price, ema50, momentumScore`

#### `PeakBreakoutAnalyzer`
- Keep strict 5-week local peak detection on weekly closes (`price` strictly greater than each of the 5 neighbors on both sides).
- **R9 — 2% breakout rule + R12 — EMA50 entry filter:** scan forward from the peak for the first week where **both** conditions hold: `close >= peakPrice * (1 + 0.02)` (small epsilon, e.g. `close - peakPrice * 1.02 >= -1e-9`) **and** `ema50 != null && close > ema50` (strictly above 50-week EMA). If no week qualifies, peak remains `UNBROKEN`. Touch-and-reverse, sub-2% closes, and 2%-qualified closes that are at/below EMA50 are ignored; the peak remains active and a later qualifying week is the breakout. Entry price = that week's close; entry week is always above EMA50 by construction.
- **Peak-continuation clarification (confirmed):** if peak = 100, a later close of 101.5 (+1.5%) is ignored and the peak stays active; if the next week closes at 103 (+3%) and is above EMA50, that later week **is** the breakout for the same peak (entry = 103, `weeksToBreak` measured to that later week). The same applies after any number of sub-2% closes, reversals, or below-EMA50 closes before the first qualifying close.
- `weeksToBreak = breakoutIndex - peakIndex`, `entryPrice = close at breakoutIndex`.
- **R7 — ATH classification:** add `boolean isAth` to `AnalyzedBreakout`. Confirmed definition:
  - Compute `priorAthAtPeak = max(close[0 .. peakIndex])` (includes the peak week itself).
  - `isAth = peakPrice >= priorAthAtPeak - 1e-9` (i.e. the peak was at the all-time-high level when it formed; ties allowed).
  - **Important:** do **not** compute ATH as `peakPrice == max(close[0 .. breakoutIndex - 1])`. With the 2% buffer (and EMA50 entry filter), the breakout can be delayed by weeks that close above `peakPrice` but below `peakPrice * 1.02`; those intervening closes must not clear the peak's ATH classification. ATH is a property of the peak at formation, independent of the delayed breakout week.
  - Example: prior closes all `<= 100`, peak `100`, later closes `101.5` (+1.5%, ignored) and `102.0` (within 2%, ignored), breakout at `103` (+3%) → `isAth = true`. A local peak at `100` when an earlier close was `200` remains `isAth = false` even after a delayed breakout.
  - ATH is computed from the peak-formation window and carried into every breakout contract; a later breakout date from the 2% buffer/EMA50 filter does not change it.
- **R3 — EMA50 trail exit:** scan weeks after `breakoutIndex`; first week with `ema50 != null && price < ema50` is the exit. Because entry requires `close > ema50`, the entry week itself is never an immediate below-EMA exit; exit scan still starts strictly after `breakoutIndex`. Do not use Supertrend anywhere.
  - Closed: `status = "CLOSED"`, `exitDate`/`exitPrice` from exit week, `holdWeeks = exitIndex - breakoutIndex`.
  - Open: `status = "OPEN"`, retain existing convention `exitDate = asOfWeek`, `exitPrice = latest close`, `holdWeeks = latestIndex - breakoutIndex`.
- **R4 — returns for all events:** remove the `if (isLongTerm)` gate. For every breakout (stock and index, short-term and long-term), populate `holdWeeks`, `returnPct` from `exitPrice / entryPrice`, and `cagrPct` using days between breakout and exit/provisional exit date (null only when mathematically undefined, e.g. zero days). Keep `isLongTerm = weeksToBreak >= 50`.
- Keep `eventId = entityIdPrefix + ":" + peakDate + ":" + breakoutDate` and existing durability/momentum joins.

#### `DurabilityService` — fundamentals score correction (R11)
- Current bug: durability is computed as `100 * count(prior TTM values < current TTM) / priorCount`, so a TTM series that dips and then exceeds all earlier values still scores 100.
- New rule: for each TTM metric (sales, gross profit, operating profit, net profit), evaluate **consecutive** TTM quarters only:
  - For each adjacent pair `(j-1, j)` where both TTM values are non-null, count it as an increase only when `ttm[j] > ttm[j-1]` (strictly greater; ties are not increases).
  - At row `i`, `durability = 100 * increasingPairCount(up to i) / validPairCount(up to i)`; null when no valid adjacent pair exists yet.
  - Score `100` therefore requires every valid consecutive TTM step up to the current quarter to be strictly higher; a series such as `400, 300, 200, 500` scores `33.33` (1 of 3 steps increased), not `100`.
- Keep `priorQuarterCount` as the number of valid prior TTM observations (existing informational field) unless validation/docs need a note; it is not the new denominator.
- Keep `fundamentalsScore = average(salesDurability, netProfitDurability)` when both are non-null, else null.
- Apply the same rule to all four durability metrics so charts and detail columns are consistent; update `DurabilityServiceTest`:
  - strictly increasing TTM series scores 100;
  - current-highest-after-dip series scores less than 100;
  - equal consecutive TTM values do not count as increases;
  - missing TTM values break the adjacent pair (no comparison across a null gap);
  - composite still requires both sales and net-profit durability.
- No new JSON fields are needed; values change and schema v2 data must be regenerated.

#### Models / JSON contracts (schema v2)
- `BreakoutEvent`: add `boolean isAth`; keep `holdWeeks`, `returnPct`, `cagrPct` populated for all events.
- `AnalysisBreakoutEvent`: add `boolean isLongTerm` (currently implied by weeks) and `boolean isAth`; all return/hold/exit fields populated for all rows.
- `SummaryBreakoutEvent`: add `boolean isAth`, `LocalDate exitDate`, `Double exitPrice`, `Integer holdWeeks`; keep `returnPct`, `cagrPct` populated for all events (remove any long-term-only assumptions).
- `SummaryDocument`: add `List<LocalDate> weeklyDates` (ascending weekly dates available from benchmark/index data) to drive the last-12-week pills and earlier-week dropdown without client-side calendar guessing. Keep existing `asOfWeek`, `stocks`, `indices`, data-quality, benchmark fields.
- `BreakoutsDocument`: update documentation; contains all stock breakouts (short-term + long-term), sorted as before; schema version `2`.
- `StockDetailDocument` / `IndexDetailDocument`: schema version `2`, weekly columns without Supertrend, breakouts include `isAth` and returns/hold for all events.
- `DatasetAssembler`:
  - Use updated analyzer output in summary `thisWeekBreakouts` and flat `breakouts.json` (all stock events, not only long-term).
  - Keep `thisWeekBreakouts` filtered to `breakoutDate == asOfWeek` for existing summary consumers; populate new fields.
  - Populate `weeklyDates` from the benchmark weekly series (or collected weekly dates), aligned to `asOfWeek`.
  - Build weekly series without Supertrend columns.
- `DatasetValidator`: require schema version `2`; remove Supertrend/trend column validation; validate `isAth`, all-event return/hold/CAGR rules, `isLongTerm` consistency, `weeklyDates` presence/order, and `breakouts.json` including short-term events.

#### Common Java cleanup (confirmed)
- Remove `pipelines/common-screener-components/src/main/java/com/chirag/screener/common/analytics/SupertrendCalculator.java` and its test.
- `WilderAtrCalculator` is only referenced by `SupertrendCalculator`; remove it and its test too if deleting unused analytics code.

#### Backend tests
- Update `PeakBreakoutAnalyzerTest` for:
  - below-2% touch/reversal ignored and peak continues;
  - close above peak but within 2% followed by a later close >2% above the same peak triggers the breakout at the later week (explicit 100 → 101.5 → 103 example);
  - close >=2% above peak but at/below EMA50 is ignored and peak continues; later close >=2% above peak and >EMA50 triggers breakout;
  - missing EMA50 at candidate week is ignored; entry exactly equal to EMA50 is not valid;
  - exactly 2% and above-2% qualifying breakout above EMA50;
  - ATH vs non-ATH peak cases (including later close exceeding an older non-ATH peak);
  - ATH peak whose breakout is delayed by sub-2% closes above peak (e.g. peak 100 → 101.5 → 102.0 → breakout 103) remains `isAth = true`; same with EMA50-delayed candidate weeks;
  - ATH classification is evaluated at peak formation, so a non-ATH peak below an older high stays false after delayed breakout;
  - EMA50 exit and open trade marked to latest close;
  - short-term events having exit/hold/return/CAGR;
  - no Supertrend dependency.
- Update `IndicatorServiceTest`, `DurabilityServiceTest` (new sequential-TTM rules), `DatasetValidatorTest`, `FixturePipelineEndToEndTest`, `LtbConfigTest`, `LtbJsonOutputServiceTest`, and fixture expectations/JSON as needed.
- Update common tests if `SupertrendCalculator`/`WilderAtrCalculator` are removed.

### 3.2 Weekly breakout history (R2)

**Data flow**
- `App.jsx` already loads `summary` and `breakouts` together; pass `state.breakouts.breakouts` to `ThisWeekTab`.
- `summary.weeklyDates` supplies the weekly axis. Last 12 entries are the pills; all earlier entries feed the dropdown (newest first, including weeks with zero breakouts, per Q1).
- Group all stock breakout rows by `breakoutDate`; join to summary stocks by id/code (`buildStockLookup` / `findStockForBreakout`) to obtain `detailFile`, company link and summary metrics.

**UI behavior**
- Default selected week = `summary.asOfWeek` (latest week).
- Render a pill row for the latest 12 weeks with short date labels and breakout counts; active pill reflects selected week.
- Render a dropdown labeled “Earlier weeks” for **all earlier calendar weekly dates** (newest first, including zero-breakout weeks); selecting it updates selected week and clears/overrides pill selection visually.
- Keep `Long-term only` toggle, add `ATH` filter (`All / ATH / Non-ATH`), and keep company search; all apply to the selected week.
- Result line/empty state references selected week; zero-breakout weeks show a clear empty message.
- Expandable row passes selected week’s events to `StockDetailLoader` (`thisWeekEvents={row.allEvents}`); detail panel still shows full history.
- Consider updating tab label/copy from “This Week’s Breakouts” to “Weekly Breakouts” while keeping tab id `this-week` and defaulting to latest week.

**Frontend helpers (`breakoutFilters.js`)**
- Add helpers: `getRecentWeeks(weeklyDates, count = 12)`, `getEarlierWeeks(...)`, `groupBreakoutsByWeek(breakouts)`, `buildWeekRows(stocks, breakouts, { week, longTermOnly, athFilter, search })`.
- Replace/retain `buildThisWeekRows` as a thin wrapper or update tests; update `breakoutFilters.test.js` with week grouping, ATH filter, pill/dropdown ordering and search cases.

**Grid (`WeeklyBreakoutGrid.jsx`)**
- Remove `!event.isLongTerm` gating in `ReturnValue`; show returns/CAGR for all events.
- Add `Hold` column (e.g. `12w`, open/closed context).
- Add ATH badge/column (independent of long-term/short-term badge).
- Keep expandable detail loader; pass `priceScaleMode` through to detail chart.

### 3.3 Breakout Analysis, detail tables, ATH and hold weeks (R4, R7, R8)

- `BreakoutAnalysisTab.jsx`:
  - Consumes all stock breakouts from `breakouts.json`.
  - Add Hold weeks column and ATH badge/column.
  - Remove long-term-only gates for return/CAGR/hold cells.
  - Pass `priceScaleMode` to detail panels.
- `FilterPanel.jsx` / `breakoutFilters.js`:
  - Add ATH filter to `createDefaultFilters` and `filterBreakouts` (recommended `athFilter: 'all' | 'ath' | 'non-ath'`).
  - Change minimum-duration slider min from `50` to `1` while keeping default `50`; update helper text/ARIA labels.
  - Update `summarizeBreakouts` if ATH count/stat card is added; ensure averages include short-term returns when shown.
- `ResultsSummary.jsx`: optionally add ATH count stat if layout allows; keep average return/CAGR/win-rate behavior consistent with filtered rows.
- `StockDetailPanel.jsx`:
  - Remove Supertrend tooltip row, legend entries, trend runs, and unused `formatTrend` import.
  - Add EMA50 trail wording/legend; tooltip can show EMA50 value instead of Supertrend.
  - Past-breakouts table: add Hold weeks column, ATH badge, returns/CAGR for all events (remove long-term-only gates).
  - Show ATH badge/indicator in breakout summary/header where useful.
  - Pass `priceScaleMode` to `StockPriceVolumeMomentumChart`.
- `IndexDetailPanel.jsx`:
  - Same Supertrend removal and EMA50 tooltip treatment.
  - Add Hold weeks and ATH badge/column to past breakouts table; returns available for all events.
  - Pass `priceScaleMode` to `IndexPriceMomentumChart`.
- `formatting.js`:
  - `formatExitLabel(event)`: remove `!event.isLongTerm` return; remove CAGR; return `OPEN · Total +x.xx%` / `Total +x.xx%` when `returnPct` finite.
  - Remove `formatTrend` if no longer used.
- `detailData.js`:
  - Remove `buildTrendRuns` and Supertrend references; update tests.
- `detailClient.js`:
  - Update schema validators to `schemaVersion === 2`; ensure detail validation still checks required columns (now without Supertrend/trend).
  - Update `detailClient.test.js`.

### 3.4 Charts: labels, slider placement, log scale (R3, R5, R6, R10)

#### Shared chart primitives
- `apps/common-screener-components/src/charts/SyncedChartGroup.jsx`:
  - Render the existing `fdl-chart-range` block **before** `{children}` (top of chart panel).
  - Keep state/range/reset/tooltip behavior unchanged; adjust classes/CSS spacing for top placement.
- `apps/common-screener-components/src/charts/scales.js`:
  - Add logarithmic scale helpers, e.g. `logScale(domain, range)` and `logTicks(min, max, count)` (or `logarithmicScale` + `niceLogTicks`), exported from `src/index.js`.
  - Transform positive values with `Math.log10`; generate sensible ticks (1/2/5 × 10^n or evenly spaced in log space); fallback safely to linear if domain has non-positive/invalid values.
  - Add tests in `apps/common-screener-components/test/scales.test.js` (positive domains, narrow/large ranges, invalid fallback, tick ordering).
- `apps/common-screener-components/src/styles/common-screener.css`: spacing/border adjustments for top slider if needed.

#### LTB charts
- `StockPriceVolumeMomentumChart.jsx` / `IndexPriceMomentumChart.jsx`:
  - Accept `priceScaleMode` (`'log'` default, `'linear'` optional).
  - Price pane only: use log scale + log ticks when `'log'`; keep volume, momentum, fundamentals panes linear.
  - Compute padded log extent from positive visible price/EMA50/peak/breakout values so padding is visually balanced in log space; guard fallback to linear for non-positive data.
  - Remove Supertrend lines, `trendRuns`, Supertrend legend/tooltip rows, and Supertrend color usage.
  - Keep EMA50 line and broken/unbroken peaks; style/log-scale markers consistently.
  - Exit markers/labels: show for all events with finite return data (or keep long-term emphasis while still showing short-term; confirm visual clutter during verification). Label comes from updated `formatExitLabel` (total return only, no CAGR).
- `App.jsx` / `AppHeader.jsx`:
  - `App` owns `priceScaleMode` state, default `'log'`, read/persist via `localStorage` with guarded access; pass to `AppHeader` and all tabs/loaders/detail panels.
  - `AppHeader` renders page-top control near metadata/tabs: label “Price scale” with `Logarithmic` / `Linear` buttons (`aria-pressed`), visible before tabs on desktop and wrapping cleanly on mobile.
- `StockDetailPanel.jsx` / `IndexDetailPanel.jsx` and grid/tab loaders: thread `priceScaleMode` prop through to chart components (or use a small context if prop drilling becomes noisy; prefer explicit prop to match current code style).

### 3.5 Shared desktop navigation collapse (R1)

- Modify `shared/ui/site-shell.js`:
  - Add desktop collapse state persisted under a stable key (e.g. `fdl.sidebar.collapsed`), with `localStorage` access guarded.
  - Add a desktop-only “Hide navigation” button in the sidebar header/brand row with accessible name and `aria-expanded`/`aria-controls="site-navigation"`.
  - Add a desktop-only “Show navigation” restore button at top-left of `.content` (before `<slot>`), visible only when collapsed; move focus to it when collapsing, and back to hide button when expanding.
  - Toggle `.layout.is-sidebar-collapsed`; CSS collapses grid column to `0` / hides sidebar on desktop with reduced-motion support. Mobile (`max-width: 760px`) keeps existing drawer/menu/backdrop and ignores desktop collapsed class; desktop buttons hidden on mobile.
  - Ensure `Escape`/mobile `closeMenu` behavior remains unchanged.
- Verify on LTB page and at least one other shell page that content expands and persists after reload.

### 3.6 File Map

**Backend / Java**
- `pipelines/long-term-breakout-screener/src/main/java/com/chirag/longtermbreakout/config/LtbConfig.java`
- `.../model/IndicatorRow.java`, `IndicatorSeries.java`
- `.../model/BreakoutEvent.java`, `AnalysisBreakoutEvent.java`, `SummaryBreakoutEvent.java`, `SummaryDocument.java`, `BreakoutsDocument.java`
- `.../service/IndicatorService.java`, `PeakBreakoutAnalyzer.java`, `DurabilityService.java`, `DatasetAssembler.java`, `DatasetValidator.java`
- Tests under `pipelines/long-term-breakout-screener/src/test/java/...` and fixture expectations/resources as needed
- Common cleanup: `pipelines/common-screener-components/src/main/java/com/chirag/screener/common/analytics/SupertrendCalculator.java`, `WilderAtrCalculator.java` + tests

**Frontend — LTB**
- `apps/long-term-breakout-screener/src/App.jsx`
- `.../components/AppHeader.jsx`
- `.../components/ThisWeekTab.jsx`
- `.../components/WeeklyBreakoutGrid.jsx`
- `.../components/BreakoutAnalysisTab.jsx`, `FilterPanel.jsx`, `ResultsSummary.jsx`
- `.../components/StockDetailPanel.jsx`, `IndexDetailPanel.jsx`
- `.../components/charts/StockPriceVolumeMomentumChart.jsx`, `IndexPriceMomentumChart.jsx`
- `.../utils/breakoutFilters.js`, `detailData.js`, `detailClient.js`, `formatting.js`
- `.../App.css`
- Tests: `breakoutFilters.test.js`, `detailClient.test.js`, `detailData.test.js` (plus new formatting tests if useful)

**Shared frontend**
- `apps/common-screener-components/src/charts/SyncedChartGroup.jsx`
- `apps/common-screener-components/src/charts/scales.js`, `src/index.js`
- `apps/common-screener-components/src/styles/common-screener.css`
- `apps/common-screener-components/test/scales.test.js`, `chart-interaction.test.js` (if affected)
- `shared/ui/site-shell.js`

**Docs**
- `docs/architecture.md` (remove Supertrend references, document EMA50 trail, 2% threshold, ATH, schema v2, weekly history, log scale)
- Any README/docs mentioning Supertrend or old schema
- This plan’s Progress Log + resolved answers in `enhancements-questions.md`

---

## 4. Verification & Acceptance Criteria

### Automated checks
- [ ] Root/module Maven tests pass (common + LTB), including new/updated backend tests.
- [ ] `apps/common-screener-components`: `npm test` passes (including log scale tests).
- [ ] `apps/long-term-breakout-screener`: `npm test` passes.
- [ ] `apps/long-term-breakout-screener`: `npm run build` passes.
- [ ] Build/check any app consuming shared `site-shell` if its build pipeline exists.

### Acceptance criteria by requirement
- **R1:** Desktop sidebar can be hidden/shown; content expands; preference persists; mobile drawer still works; keyboard focus/ARIA correct.
- **R2:** Weekly screen shows last-12-week pills and an earlier-week dropdown listing all earlier calendar weekly dates; selecting a week shows that week’s breakouts and empty state when none; filters/search work per selected week.
- **R3:** No Supertrend calculation, field, column, chart, tooltip, legend, test or doc remains in LTB; exit uses first weekly close below EMA50; open trades marked to latest close.
- **R4:** Short-term breakouts show hold weeks, return and CAGR in tables/details; chart exit labels/tooltips show total return only (no CAGR), while tables/analysis/data retain CAGR.
- **R5:** Chart exit labels show only total return (no CAGR); chart tooltips also omit CAGR.
- **R6:** Date-range slider renders above charts, still syncs charts, resets, and drags correctly.
- **R7:** ATH events are flagged with independent `ATH` badge; ATH filter works in weekly and analysis views; detail tables show ATH classification; ATH is evaluated at peak formation so a 2% buffer delay (or EMA50-delayed candidate) does not erase ATH status for a peak that was at the all-time-high level.
- **R8:** Hold weeks column present in weekly grid, analysis table, stock detail past-breakouts table and index detail past-breakouts table; open trades show current weeks open.
- **R9:** Only closes at least 2% above prior peak trigger breakout candidates; sub-2% touches leave peak active and do not create events; a later close >2% above the same peak is recognized as the breakout week; test cases cover touch-and-reverse, close above peak but under 2% followed by qualifying close, and exact threshold.
- **R12:** Breakout is recorded only when breakout-week close is strictly above 50-week EMA; candidates at/below EMA50 or with unavailable EMA50 are skipped and the peak remains active for later qualifying weeks.
- **R10:** Price charts default to log scale; header toggle switches to linear and back; applies to stock and index charts; other panes remain linear; invalid data falls back safely.
- **R11:** Durability/fundamentals score reaches 100 only when every valid consecutive TTM quarter-over-quarter step is strictly increasing; current TTM being higher than all earlier values after a dip does not produce 100; charts/tables/filters reflect corrected scores after data regeneration.

### Manual/browser checks
- [ ] Regenerate local/test dataset with updated pipeline; confirm schema v2 loads without validation errors.
- [ ] Exercise nav collapse on desktop and restore after reload; check mobile viewport.
- [ ] Exercise weekly pills/dropdown across latest, zero-breakout, and older weeks.
- [ ] Verify ATH badges/filters, short-term returns/hold weeks, and chart total-return labels.
- [ ] Drag range slider at top of chart panel and confirm sync/reset/tooltip.
- [ ] Toggle log/linear scale on stock and index charts and verify ticks/markers align.
- [ ] Zero browser console errors; check responsive layout.

---

## 5. Risks & Notes

- **Schema bump:** Existing generated data (`public/ltb-data`, fixtures) must be regenerated/updated or frontend validators will reject it. Coordinate data generation with implementation.
- **Historical results will change:** The 2% threshold, EMA50 exits and all-event returns alter event sets and counts; compare before/after and note expected differences.
- **ATH definition:** Resolved to Option A evaluated at **peak formation** — `peakPrice` is the highest weekly close up to and including the peak week; later sub-2%/EMA-delayed closes above peak do not clear `isAth`.
- **Breakout entry filter:** Requiring `close > EMA50` at entry may reduce the event count and move some breakout dates later; compare before/after counts. Current plan keeps the peak active after below-EMA50 2%-qualified closes (same as sub-2% touches); confirm if a peak should instead be discarded after such a close.
- **Short-term chart clutter:** Showing exit labels for all events may crowd charts; verify and use styling/positioning limits if needed.
- **Durability scores change:** The sequential-TTM rule lowers scores for historical series that had a dip before making a new high; compare before/after values and update fixture expectations. Partial-score assumption is percentage of valid consecutive increases; confirm if a different partial-score weighting is desired.
- **Common cleanup:** Deleting `SupertrendCalculator`/`WilderAtrCalculator` affects common module tests; only LTB currently references them.
- **Unrelated work:** The NHB import cleanup was committed separately (`bf305189f`); keep unrelated changes out of this work.

---

## 6. Phased Checklist

### Phase 0 — Clarifications & baseline
- [x] Record answers to Q1–Q9 in `plans/breakout-screener-plan/enhancements-questions.md`.
- [x] Update Section 2 decisions in this plan to match answers (dropdown lists all earlier calendar weeks; ATH/fundamentals/peak/EMA50-entry clarifications confirmed).
- [x] Commit pre-existing NHB import cleanup separately before plan work (`bf305189f`).
- [x] Confirm `git status` is clean; create working branch if desired.
- [x] Record baseline test/build results.

### Phase 1 — Backend analytics, contracts & validation
- [x] Add 2% breakout threshold constant; remove Supertrend constants from `LtbConfig`.
- [x] Remove Supertrend/trend fields from `IndicatorRow`, `IndicatorSeries`, `IndicatorService`; keep EMA50/volume/momentum.
- [x] Implement 2% breakout scan with peak continuation on sub-threshold touches, including later qualifying close after a sub-2% close above peak, and require breakout-week close strictly above 50-week EMA (skip below-EMA50 candidates and keep peak active).
- [x] Add `isAth` calculation per confirmed definition.
- [x] Replace Supertrend exit with first weekly close below EMA50; populate hold/exit/return/CAGR for all events.
- [x] Fix `DurabilityService` durability/fundamentals score to use consecutive quarter-over-quarter TTM increases so 100 requires continuous TTM growth; keep composite sales/net-profit average.
- [x] Update `BreakoutEvent`, `AnalysisBreakoutEvent`, `SummaryBreakoutEvent`, `SummaryDocument`, `BreakoutsDocument`.
- [x] Update `DatasetAssembler`: all stock breakouts, new fields, weekly dates, columns without Supertrend, schema v2.
- [x] Update `DatasetValidator` for schema v2 and new rules; remove Supertrend checks.
- [x] Remove common `SupertrendCalculator`/`WilderAtrCalculator`; update tests.

### Phase 2 — Backend tests & data
- [x] Update/add `PeakBreakoutAnalyzerTest` cases (2% threshold, peak continuation, 100 → 101.5 → 103 example, EMA50 entry filter for at/below/missing EMA50, ATH including delayed-breakout ATH preservation, EMA50 exit/open, short-term returns).
- [x] Update `DurabilityServiceTest` for strictly increasing TTM = 100, current-high-after-dip < 100, ties/null gaps, composite behavior.
- [x] Update `IndicatorServiceTest`, `DatasetValidatorTest`, `LtbConfigTest`, `LtbJsonOutputServiceTest`, `FixturePipelineEndToEndTest`.
- [x] Update fixtures and regenerate local/public LTB data (schema v2).
- [x] Run Maven tests for common + LTB; fix failures.

### Phase 3 — Shared frontend primitives & shell
- [x] Move `SyncedChartGroup` date-range control above chart children; adjust styles.
- [x] Add `logScale`/`logTicks` helpers and exports; add tests in common scales tests.
- [x] Implement desktop sidebar collapse/restore with persistence and accessibility in `shared/ui/site-shell.js`.
- [x] Run common tests; verify shell behavior in browser.

### Phase 4 — LTB weekly history & shared state
- [x] Add `priceScaleMode` state/persistence in `App.jsx`; pass to header and tabs.
- [x] Add price-scale toggle in `AppHeader.jsx`.
- [x] Update `detailClient.js` validators for schema v2 and updated detail columns.
- [x] Update `breakoutFilters.js` for weekly grouping, pills/dropdown week helpers, ATH filter, optional minWeeks change.
- [x] Update `ThisWeekTab.jsx`: last-12 pills, earlier-week dropdown, selected-week counts/empty state, filters/search, `breakouts` prop.
- [x] Update `WeeklyBreakoutGrid.jsx`: all-event returns, hold weeks column, ATH badge/column, price scale prop.
- [x] Update `breakoutFilters.test.js` and related tests.

### Phase 5 — LTB analysis, details & charts
- [x] Update `FilterPanel.jsx`, `BreakoutAnalysisTab.jsx`, `ResultsSummary.jsx` for ATH filter/badge, hold weeks, short-term returns and confirmed min-duration behavior.
- [x] Update `formatting.js`: total-only exit label (no CAGR), remove unused trend helper.
- [x] Update `StockDetailPanel.jsx` and `IndexDetailPanel.jsx`: remove Supertrend, add EMA50 trail tooltip, ATH badge, hold weeks, all-event returns, price scale prop.
- [x] Update `StockPriceVolumeMomentumChart.jsx` and `IndexPriceMomentumChart.jsx`: remove trend runs/Supertrend; add log/linear price scale; apply total-only labels for all events.
- [x] Update `detailData.js` and `detailData.test.js`.
- [x] Update `App.css` for new controls/columns/badges/log toggle.
- [x] Run LTB frontend tests and production build; fix failures.

### Phase 6 — Verification, docs & wrap-up
- [x] Regenerate data and run full backend/frontend test and build matrix.
- [x] Browser-verify all acceptance criteria (nav, weekly history, ATH/filters, hold weeks, EMA50 entry filter + trail, 2% threshold, chart labels/slider/log scale) with zero console errors.
- [x] Update `docs/architecture.md` and any Supertrend/schema references.
- [x] Update Progress Log below with results/commit hash; leave checklist ticked.
- [x] Review diff for unintended changes; ensure unrelated NHB changes are not included.

---

## 7. Progress Log

| Date | Phase | Notes / results | Commit |
|------|-------|-----------------|--------|
| 2026-12-18 | Plan | Round 2 plan and clarification questions created; awaiting answers before implementation. | — |
| 2026-12-18 | Plan | Clarifications resolved: dropdown lists all earlier calendar weeks; ATH = broken peak is prior ATH with independent badge/filters; CAGR removed from chart label+tooltip only and analysis min duration down to 1; EMA50 exit, 2% threshold, delete common Supertrend/WilderATR; shared shell nav collapse; log default persisted; tab renamed Weekly Breakouts. Ready for implementation. | — |
| 2026-12-18 | Plan | Committed pre-existing NHB import cleanup first. Added clarification: sub-2% close above peak does not consume peak, so later close >=2% above same peak is valid breakout. Added R11 fundamentals score correction: 100 only when consecutive TTM quarters continuously increase; current-high-after-dip no longer scores 100. | `bf305189f` |
| 2026-12-18 | Plan | Added R12: breakout entry requires breakout-week close strictly above 50-week EMA; 2%-qualified weeks at/below EMA50 (or missing EMA50) are ignored and peak remains active. Updated analyzer rules, tests, acceptance criteria and Q9. | — |
| 2026-12-18 | Plan | ATH preservation clarified (Q10): evaluate ATH at peak formation (`peakPrice >= max(close[0..peakIndex])`), not at delayed breakout week, so 2%-buffer/EMA-delayed closes above peak do not erase ATH classification. Updated R7 rules/tests/acceptance criteria. | — |
| 2026-12-18 | 0 | Baseline verified on clean `main`: Maven common+LTB tests passed; common npm tests 24/24; LTB npm tests 15/15 and build passed. Working tree clean; plan files gitignored. | `ed76743b7` |
| 2026-12-18 | 1 | Backend analytics/contracts/validator implemented: 2%+EMA50 entry, EMA50 exit, all-event returns/hold/CAGR, ATH at peak formation, sequential TTM durability, schema v2 fields/weeklyDates, Supertrend/WilderATR removed; `mvn compile` passed. Tests/fixtures updated in Phase 2. | `ccc74bf34` |
| 2026-12-18 | 2 | Backend tests/fixtures/data updated: analyzer 12 cases, durability 6 cases, fixture ABC now 103 (short-term breakout), schema v2 data regenerated in local/public LTB dirs; `mvn -B -pl pipelines/common-screener-components,pipelines/long-term-breakout-screener -am test` passed (61 LTB tests + common). | `607480edb` |
| 2026-12-18 | 3 | Shared frontend primitives/shell: chart range slider moved above children with top border spacing; `logScale`/`logTicks` added, exported and tested (common 27/27); desktop sidebar collapse/restore with `fdl.sidebar.collapsed` persistence, focus restore, aria-expanded/controls and mobile-safe styles; `node --check shared/ui/site-shell.js` passed. Browser verification deferred to Phase 6. | `a264b069e` |
| 2026-12-18 | 4 | LTB weekly history/shared state: tab renamed Weekly Breakouts (id `this-week`), `priceScaleMode` state/persistence (`fdl.ltb.priceScaleMode`, log fallback) + header Log/Linear toggle, schema v2 validators (weeklyDates/required date+price columns), weekly pills/dropdown helpers + ATH filter, all-event returns, Hold and ATH columns, price scale prop threading; LTB tests 18/18 and build passed. | `5a97a6301` |
| 2026-12-18 | 5 | LTB analysis/details/charts/CSS: ATH filter+badge/stat, min-duration slider min 1 (default 50), Hold and Term columns, all-event returns/CAGR in tables, total-only exit labels and chart tooltips (no CAGR), EMA50 trail wording, Supertrend fully removed from LTB and common colors, log/linear price pane scaling with log-space padding and linear fallback, responsive styles for weekly pills/dropdown/price toggle; common tests 27/27, LTB tests 17/17 and production build passed; grep confirms no Supertrend/trend helpers in LTB/common source. | `c7a8d8c98` |
| 2026-12-18 | 6 | Verification/docs/wrap-up: regenerated TEST fixture data (2 stocks, 4 indices, 3 stock breakout events, schema v2); full Maven common+LTB tests passed (61 LTB), common npm 27/27, LTB npm 17/17, LTB production build and `node --check shared/ui/site-shell.js` passed; updated architecture docs for EMA50/2% rules, schema v2/weeklyDates, all-event returns, ATH, sequential durability, nav collapse and log scale. Browser acceptance via headless Chrome CDP passed 20 checks with zero console/runtime errors (nav collapse/persistence/mobile, weekly pills/dropdown/zero weeks, ATH filters, search, hold/returns/CAGR, analysis duration min 1, detail charts/slider/log persistence, total-only labels/tooltips, index detail). Browser testing found and fixed ATH pills allowing multi-select in common `FilterPills` (added optional `singleSelect`, used by weekly and analysis ATH filters). | `82c15280b` |
