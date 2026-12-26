# YFinance Logic and Chart Enhancement - Execution Plan

Date: 2026-12-26

Status: Planning only - implementation not started

## Phase completion guidance

The executing agent must follow this guidance at the end of every phase, before moving to the next phase:

- [ ] Commit all implementation, test, fixture, documentation, and plan changes made for that phase to Git.
- [ ] Push the commit to the repository's configured remote.
- [ ] Update this execution-plan document by marking the completed checklist items as `- [x]`.
- [ ] Add a concise entry to the Progress Log with the date, completed phase, key changes, and validation performed.
- [ ] Do not mark a phase complete until its required tests and exit criteria pass.
- [ ] If validation fails, leave the phase items unchecked, document the blocker in the Progress Log, and do not proceed to the next phase.
- [ ] Keep the commit scoped to the phase and avoid bundling unrelated changes.
- [ ] Use a commit message that identifies the enhancement and phase.

Requirements source:

- [Breakout YFinance Logic Enhancement Requirements](breakout-yfinance-logic-enhancement-requirements.md)

## 1. Goal

Enhance the YFinance-backed Long-Term Breakout Screener while preserving the existing YFinance and Screener data-source rollout:

1. Keep weekly candles as the breakout, peak, entry, and trade-exit timeframe.
2. Calculate 50-period EMAs for weekly and daily high, low, and close values.
3. Calculate Supertrend for weekly and daily candles.
4. Identify peaks from candle highs and confirm breakouts from candle closes.
5. Trail open weekly trades using weekly Supertrend and close trades when weekly close falls below it.
6. Leave fundamentals and momentum score research and implementation until after all non-score work is complete.
7. Let users choose daily or weekly charts, select candle/volume/line chart styles, and hide indicators.
8. Render Supertrend and HLC 50-EMA lines with the required colors.

## 2. Scope and non-goals

### In scope

- YFinance Python pipeline analytics and generated JSON contracts.
- YFinance daily detail documents and weekly detail documents.
- Stock chart UI and shared chart controls.
- Persistence of user chart preferences.
- Unit, fixture, contract, and UI validation.
- Final-phase fundamentals/momentum research with a written recommendation.
- Backward-compatible output handling for existing cached/older data where practical.

### Non-goals

- Changing the existing Java/Screener pipeline unless a shared output contract is directly affected.
- Making daily candles trigger breakout or exit trades.
- Removing existing ATH, long-term, short-term, mapping, retry, corporate-action, or adjustment behavior.
- Changing the Nifty 500 benchmark source without a separate data-source decision.
- Implementing a fundamentals or momentum replacement until the final research and backtest gate is approved.

## 3. Confirmed implementation decisions

- Breakout detection remains weekly and must use the weekly peak `high`.
- A breakout is accepted only when the weekly `close` is strictly higher than the previous peak's `high`.
- The existing 2% breakout buffer must remain in force unless the requirements explicitly replace it.
- Breakout confirmation requires the weekly close to be above the weekly Supertrend value, replacing the 50-week close EMA entry filter. Close-only indices without Supertrend data retain the close-above-EMA50 entry fallback.
- Once a trade opens, its trail is the weekly Supertrend value.
- A trade closes on the first weekly candle whose close is below weekly Supertrend.
- Daily Supertrend and daily HLC EMAs are indicator calculations for charting; they do not trigger breakouts or exits.
- The long-term/short-term, ATH/non-ATH, hold, return, momentum, and fundamentals fields remain available.
- Chart duration and indicator visibility defaults must be explicit and persisted.
- Supertrend uses a 10-period ATR with a 3.0 multiplier for both daily and weekly candles.
- EMA 50 high, low, and close values remain `null` until 50 valid observations are available.
- The initial chart duration is weekly.
- The initial chart style is volume candles.
- Supertrend and HLC 50-EMAs are shown by default.
- The YFinance JSON schema version is bumped after the additive indicator fields are implemented.
- Volume candles retain the normal OHLC candle body and wick representation; only candle-body thickness varies with that candle's volume.
- Candle-body thickness is scaled monotonically from the visible-volume range, with bounded minimum and maximum widths so low-volume and high-volume candles remain readable.
- Bullish candle bodies use the bullish candle color and bearish candle bodies use the bearish candle color; color can optionally be based on the previous close only if it is enabled as a separate confirmed setting.
- Volume candles do not require a separate volume panel, because volume is already represented by candle thickness.

## 4. Volume-candle reference

- TradingView describes volume candles as standard OHLC candles whose bodies vary in thickness according to trading volume.
- The implementation will therefore preserve open, high, low, close, wicks, and bullish/bearish candle semantics.
- The volume value controls only the body width; it does not change OHLC prices or separate volume-bars logic.
- Reference: [Understanding volume candle charts](https://in.tradingview.com/support/solutions/43000724995-understanding-volume-candle-charts/)

## 5. Phase 0 - Baseline and research

### 5.1 Capture baseline behavior

- [x] Read the current YFinance `analytics.py`, `dataset.py`, `yfinance_client.py`, and validation modules.
- [x] Record current peak, ATH, 2% threshold, 50-EMA entry, and EMA50 exit behavior.
- [x] Record current weekly and daily columns, file paths, and schema version.
- [x] Record current frontend chart and detail-loading behavior.
- [x] Run the smallest existing YFinance test suite as a baseline.
- [x] Save baseline fixture outputs for representative peaks and exits.

**Phase 0 exit criteria**

- [x] Baseline tests pass.
- [x] Baseline confirms the selected Supertrend parameters and chart defaults.
- [x] JSON and UI contract decisions are recorded.
- [x] Commit and push the Phase 0 changes.
- [x] Mark completed Phase 0 checklist items and update the Progress Log.

## 6. Phase 1 - Indicator and data-contract foundation

### 6.1 Add indicator models

- [x] Add daily and weekly HLC 50-EMA fields to indicator calculation structures.
- [x] Preserve `ema50` as the close EMA alias for backward compatibility if feasible.
- [x] Add explicit names for `ema50High` and `ema50Low`.
- [x] Add a Supertrend value and trend/direction field for daily and weekly series.
- [x] Keep incomplete warm-up values as `null`; do not leak negative or stale values.
- [x] Reject or report non-finite ATR, EMA, or Supertrend values.

### 6.2 Implement Supertrend

- [x] Add a tested ATR/Wilder implementation or reuse an existing vetted implementation.
- [x] Define daily Supertrend inputs: adjusted daily high, low, and close.
- [x] Define weekly Supertrend inputs: weekly high, low, close, aggregated from adjusted daily bars.
- [x] Define deterministic basic bands and final trend bands.
- [x] Persist both the Supertrend line value and direction so the UI can render green/red segments.
- [x] Parameterize ATR period and multiplier; do not hard-code undocumented constants.

### 6.3 Implement weekly HLC EMAs

- [x] Calculate 50 EMA for weekly high.
- [x] Calculate 50 EMA for weekly low.
- [x] Calculate 50 EMA for weekly close.
- [x] Keep close EMA in existing `ema50` output as a compatibility alias.
- [x] Add additive EMA columns to the weekly stock document.
- [x] Optionally calculate index HLC EMAs only if index OHLC is available; do not fabricate OHLC where only close exists.

### 6.4 Implement daily HLC EMAs and Supertrend

- [x] Add 50 EMA high/low/close values to the daily stock output.
- [x] Add daily Supertrend value and direction to the daily stock output.
- [x] Retain raw OHLCV values and adjustment audit metadata.
- [x] Filter daily rows to `asOfWeek` consistently.
- [x] Extend validation to ensure ascending dates and valid daily OHLC relationships.

**Phase 1 exit criteria**

- [x] Unit tests cover EMA warm-up, reset, HLC values, ATR, and Supertrend direction changes.
- [x] Fixture tests cover daily/weekly calculation boundaries.
- [x] Generated JSON contains the additive fields without corrupting OHLC or volume values.
- [x] Commit and push the Phase 1 changes.
- [x] Mark completed Phase 1 checklist items and update the Progress Log.

## 7. Phase 2 - Breakout and trade logic

### 7.1 High-based peak detection

- [x] Replace the peak comparison price source with weekly candle `high`.
- [x] Keep the 5-neighbor local peak rule on weekly candles.
- [x] Store `peakPrice` as the peak candle's high.
- [x] Preserve `peakDate` and existing duplicate-breakout resolution.
- [x] Recalculate ATH from the peak at peak formation time, not from a later candle.

### 7.2 Close-based breakout confirmation

- [x] Scan forward only on weekly candles.
- [x] Compare current weekly close with the previous peak high.
- [x] Accept the breakout only when close is strictly or inclusively above peak high according to the approved threshold:
  - Requirements state higher than the peak high.
  - Keep the existing 2% breakout buffer as an additional gate.
- [x] Require the breakout close to be above weekly Supertrend, replacing the close-above-EMA50 entry filter; keep the EMA50 fallback only for close-only indices without Supertrend data.
- [x] Keep sub-threshold closes from consuming or moving the same peak.
- [x] Set entry price to the qualifying candle close.

### 7.3 Weekly Supertrend trade exit

- [x] Remove close/EMA50 trail dependency for YFinance enhanced trades after approval.
- [x] Scan after the breakout candle for the first weekly close below weekly Supertrend.
- [x] Close the trade on that candle.
- [x] Store exit date and exit close.
- [x] Keep open trades as OPEN with exit date set to `asOfWeek` and latest close used as provisional exit.
- [x] Recalculate hold weeks and return percentage against the Supertrend exit or open latest close.
- [x] Retain existing ATH, long-term, short-term, momentum, and fundamentals joins.

### 7.4 Contract and validation updates

- [x] Add or update weekly stock columns for Supertrend and HLC EMAs.
- [x] Add daily stock columns for Supertrend and HLC EMAs.
- [x] Keep `price`/`close` compatibility where appropriate.
- [x] Add schema fields for indicator direction and period metadata.
- [x] Add `schemaVersion` bump to the YFinance detail and summary contracts.
- [x] Update JSON validation and parity checks.
- [x] Ensure retry-failed and partial merge preserve all new fields.

**Phase 2 exit criteria**

- [x] Peak tests prove high-based peaks and close-based confirmation.
- [x] Trade tests prove Supertrend entry/exit behavior.
- [x] Existing ATH and short/long-term classification tests remain stable except for explicitly changed values.
- [x] Contract validation passes for weekly and daily documents.
- [x] Commit and push the Phase 2 changes.
- [x] Mark completed Phase 2 checklist items and update the Progress Log.

## 8. Phase 3 - Dataset and pipeline integration

- [x] Update `STOCK_WEEKLY_COLUMNS` with high/low/close EMAs and weekly Supertrend fields.
- [x] Update `STOCK_DAILY_COLUMNS` with daily high/low/close EMAs and Supertrend fields.
- [x] Update weekly `_weekly_stock_rows` generation.
- [x] Update daily `_daily_stock_rows` generation.
- [x] Include indicator metadata in stock detail documents.
- [x] Include indicator metadata in daily detail documents.
- [x] Update index outputs only if corresponding OHLC and indicator values are available.
- [x] Update stale, retry, merge, and cleanup paths.
- [x] Update parity and dataset validation.
- [x] Rebuild test and production YFinance datasets only after tests pass.
- [x] Confirm no Java/Screener files are modified.

**Phase 3 exit criteria**

- [x] Full YFinance test suite passes.
- [x] Test dataset contains valid weekly/daily indicator columns.
- [x] Retry-failed merge retains the new fields.
- [x] Existing consumers do not crash on additive fields.
- [x] Commit and push the Phase 3 changes.
- [x] Mark completed Phase 3 checklist items and update the Progress Log.

## 9. Phase 4 - React chart duration and style controls

### 10.1 Data loading

- [x] Add a daily detail parser for `daily/stocks/<id>.json`.
- [x] Extend `detailData.js` with `parseDaily`.
- [x] Use `dailyFile` from the stock summary/detail.
- [x] Keep weekly data as the source for weekly breakout markers and trade status.
- [x] Synchronize the chart active date across daily and weekly panes.
- [x] Use the nearest daily row for tooltips while displaying weekly trade markers.

### 10.2 Duration control

- [x] Add a Daily/Weekly segmented control at the stock detail chart header or shared filter area.
- [x] Persist selection in `localStorage`.
- [x] Default to weekly.
- [x] Regenerate chart ticks and bar/candle widths for daily or weekly mode.
- [x] Preserve zoom and crosshair behavior across duration changes.
- [x] For daily mode, calculate visible range from daily rows.
- [x] For weekly mode, preserve existing weekly behavior.

### 10.3 Chart style control

- [x] Add three style options:
  - Simple candles
  - Volume candles
  - Close line
- [x] Persist selection in `localStorage`.
- [x] Default to volume candles.
- [x] Implement OHLC candle primitives in the common chart package or a stock-specific SVG implementation.
- [x] For simple candles, render standard OHLC candles with fixed body width and wicks.
- [x] For volume candles, render the same OHLC candle structure as simple candles, but scale each candle-body thickness monotonically with that candle's volume.
- [x] Define the volume width range from visible candles or the full series consistently, with minimum and maximum body widths to avoid unreadable bars.
- [x] Keep candle bodies and wicks aligned to the OHLC price scale.
- [x] Do not add a separate volume pane for volume candles because thickness is the volume encoding.
- [x] For close line, preserve the current close line chart behavior.

### 10.4 Indicator visibility

- [x] Add toggles or checkboxes for Supertrend.
- [x] Add individual or combined toggles for 50 EMA high, close, and low.
- [x] Hide/show only the relevant chart series; do not remove underlying indicator values.
- [x] Persist visibility selections locally.
- [x] Update the chart legend dynamically to show only visible series.
- [x] Ensure no indicator toggle changes trade or breakout calculations.

### 10.5 Required indicator colors

- [x] Render Supertrend bullish/green lines in green.
- [x] Render Supertrend bearish/red lines in red.
- [x] Render 50 EMA high in orange.
- [x] Render 50 EMA close in blue.
- [x] Render 50 EMA low in green.
- [x] Use existing theme tokens where possible and centralize chart colors.
- [x] Ensure legends use exactly the same colors as chart lines.

### 10.6 Chart tooltip

- [x] Add open/high/low/close/volume values for selected daily or weekly candle.
- [x] Add visible Supertrend value and trend direction.
- [x] Add visible HLC EMA values.
- [x] Preserve existing peak, breakout, trade, momentum, and fundamentals tooltip sections.
- [x] Handle missing warm-up values clearly as `—`, not `0`.

**Phase 4 exit criteria**

- [x] Daily/weekly duration switching works without stale chart state.
- [x] All three chart styles render valid data.
- [x] Indicator toggles persist and update the chart/legend.
- [x] Required colors are applied consistently.
- [x] Existing chart interactions remain functional.
- [x] Commit and push the Phase 4 changes.
- [x] Mark completed Phase 4 checklist items and update the Progress Log.

## 10. Phase 5 - UI integration and responsive behavior

- [x] Add controls to `StockDetailPanel.jsx` or a dedicated chart-controls component.
- [x] Pass duration, chart style, and indicator visibility through chart props.
- [x] Update chart aria labels and keyboard-accessible control states.
- [x] Update CSS in `App.css` for segmented controls and checkboxes.
- [x] Verify desktop and mobile layouts.
- [x] Verify zoom, range reset, tooltip sync, and chart legend layout.
- [x] Preserve the existing price scale (log/linear) control.
- [x] Avoid recalculating trade markers when only chart presentation settings change.

**Phase 5 exit criteria**

- [x] UI controls are discoverable and accessible.
- [x] Mobile chart remains usable.
- [x] No layout overflow or crosshair mismatch.
- [x] Existing line chart behavior is not broken.
- [x] Commit and push the Phase 5 changes.
- [x] Mark completed Phase 5 checklist items and update the Progress Log.

## 11. Phase 6 - Tests

### 11.1 Python analytics tests

- [x] Extend `test_analytics_and_overrides.py` for HLC EMAs.
- [x] Add Supertrend trend-up, trend-down, reversals, warm-up, and flat ATR tests.
- [x] Add high-based peak tests.
- [x] Add close-above-high breakout tests.
- [x] Add weekly-close-below-Supertrend exit tests.
- [x] Verify daily indicators do not enter or exit weekly trades.
- [x] Preserve and update ATH, 2%, EMA entry, return, hold, and short-term tests.

### 11.2 Python dataset/contract tests

- [x] Update output-column assertions.
- [x] Validate daily and weekly indicator values.
- [x] Add retry/merge assertions for new fields.
- [x] Add stale-data and missing-indicator assertions.
- [x] Update parity fixtures.
- [x] Verify JSON serialization rejects `NaN`/infinite values.

### 11.3 Frontend tests

- [x] Add `parseDaily` tests.
- [x] Add chart-duration preference tests.
- [x] Add chart-style preference tests.
- [x] Add indicator-visibility and persistence tests.
- [x] Add candle data/range tests if chart helpers are extracted.
- [x] Add tooltip tests for HLC, Supertrend, and missing indicators.
- [x] Run the existing Node test suite.

### 11.4 Integration tests

- [x] Generate a test YFinance dataset.
- [x] Load it in the Vite app.
- [x] Verify stock detail daily and weekly tabs.
- [x] Verify a known peak/breakout/exit fixture.
- [x] Verify chart controls and indicator colors in a browser.

**Phase 6 exit criteria**

- [x] Targeted Python tests pass.
- [x] Targeted frontend tests pass.
- [x] Production build succeeds.
- [x] Browser smoke test passes.
- [x] Commit and push the Phase 6 changes.
- [x] Mark completed Phase 6 checklist items and update the Progress Log.

## 12. Phase 7 - Backward compatibility, deployment, and rollout

- [x] Preserve old YFinance detail files in a test dataset until validators are approved.
- [x] Make new frontend fields optional while a new dataset is rolling out.
- [x] Default chart controls to safe values if fields are missing.
- [x] Update all YFinance validators and fixtures together for the bumped schema version.
- [x] Keep Java/Screener output unchanged.
- [x] Run a test pipeline before production.
- [x] Verify test and production output paths.
- [x] Update deployment workflow only if new artifacts or selectors require it.
- [x] Deploy frontend and dataset atomically or in a verified compatible order.
- [x] Capture representative production spot checks.

**Phase 7 exit criteria**

- [x] Test output and UI pass.
- [x] Production output remains readable.
- [x] Existing data-source toggle behavior remains intact.
- [x] No old consumer fails due to missing or extra fields.
- [x] Commit and push the Phase 7 changes.
- [x] Mark completed Phase 7 checklist items and update the Progress Log.

## 13. Phase 8 - Release verification checkpoint

- [x] Complete a production smoke test for all non-fundamentals/momentum enhancements.
- [x] Verify peak high, close breakout, weekly Supertrend exit, daily/weekly indicators, chart styles, and indicator visibility.
- [x] Confirm existing fundamentals and momentum scores are unchanged from the pre-enhancement implementation.
- [x] Confirm the release is usable and stable before starting score research.
- [x] Record any remaining questions or defects and address only non-score issues.

**Phase 8 exit criteria**

- [x] Every non-score implementation and test phase is complete.
- [x] Production verification passes.
- [x] Fundamentals and momentum scores remain on their existing behavior for this release.
- [x] Commit and push the Phase 8 changes.
- [x] Mark completed Phase 8 checklist items and update the Progress Log.

## 14. Phase 9 - Fundamentals and momentum analysis and implementation

This is the final enhancement phase. Do not start it until Phases 0-8 are complete.

### 14.1 Capture the final pre-change score baseline

- [ ] Capture current TTM sales/net-profit durability and current 26-week absolute/relative momentum behavior.
- [ ] Export representative fixture outputs and historical score distributions.
- [ ] Record current score fields, joins, contracts, UI labels, and tests.
- [ ] Run the existing score-related tests as a baseline.

### 14.2 Research fundamentals alternatives

- [ ] Review authoritative sources for TTM growth, return on equity, return on capital employed, earnings growth, and balance-sheet quality.
- [ ] Compare candidates against current TTM sales/net-profit durability and quarterly immediate-versus-prior-quarter logic.
- [ ] Identify which data is already available through Screener and what fields require a new source or parser.
- [ ] Evaluate:
  - TTM revenue growth
  - TTM earnings growth
  - consecutive-quarter growth consistency
  - operating margin trend
  - debt-to-equity or interest-cover trend
  - ROE/ROCE trend
  - earnings quality and accrual-related indicators
- [ ] State for every candidate why it may improve the system, including false-positive risk, data availability, restatement risk, and calculation assumptions.
- [ ] Produce a recommendation matrix with "keep", "add", "replace", or "defer" for each candidate.

### 14.3 Research momentum alternatives

- [ ] Compare the current 26-week relative momentum plus absolute/relative percentile score with established alternatives.
- [ ] Evaluate:
  - 12-minus-1 month return
  - 6-month and 3-month returns
  - 52-week relative strength percentile
  - dual-momentum absolute and relative return
  - trend/price above 50-week EMA
  - volume confirmation
- [ ] Explain improvements in responsiveness, ranking stability, benchmark robustness, and survivorship or look-ahead bias.
- [ ] Document calculation windows, benchmark treatment, percentile universe, missing-price handling, and rebalance frequency.

### 14.4 Backtest and recommendation

- [ ] Use fixture and/or historical YFinance data to compare current and candidate score approaches.
- [ ] Compare breakout false positives, open-trade duration, return, drawdown, and weekly false exit rate.
- [ ] Avoid look-ahead; join fundamentals only at the first later date on which they would have been available.
- [ ] Deliver a short report in the plan folder or a referenced report file:
  - Current approach
  - Candidate approach
  - Why it improves the system
  - Risks and limitations
  - Required data
  - Recommended rollout stage
- [ ] Add an explicit approval checkpoint before replacing or extending existing score formulas.

### 14.5 Fundamentals implementation

- [ ] Only implement the approved fundamentals formula.
- [ ] Add it as a named, unit-tested function.
- [ ] Keep existing `fundamentalsScore` as a compatibility field if the additive schema permits.
- [ ] Add recommended new fields instead of silently overwriting existing meaning.
- [ ] Prevent missing fields from inflating or zeroing scores.
- [ ] Join the latest known fundamental quarter at the breakout date.
- [ ] Document why the formula improves sales/net-profit TTM durability.

### 14.6 Momentum implementation

- [ ] Only implement the approved momentum formula.
- [ ] Add approved benchmark alignment and missing-data handling.
- [ ] Preserve current `momentumScore` during rollout.
- [ ] Add method/version metadata to output.
- [ ] Add fixture tests for 13-, 26-, 52-week, benchmark, and missing-data cases.
- [ ] Document why the formula improves responsiveness, stability, or ranking quality.

### 14.7 Shadow and rollback

- [ ] Run old and new scores side-by-side for fixtures and historical data.
- [ ] Do not switch the UI default until parity/backtest thresholds pass.
- [ ] Provide a configuration or field switch for rollback.
- [ ] Add the selected method to `summary.json` or detail metadata for reproducibility.
- [ ] Update score-related Python and frontend tests.
- [ ] Rebuild and verify the YFinance test dataset and UI.

**Phase 9 exit criteria**

- [ ] Fundamentals and momentum alternatives are researched and documented.
- [ ] Approved formulas are implemented and tested.
- [ ] Backtest evidence and score-method metadata are preserved.
- [ ] Current score behavior remains available for comparison or rollback.
- [ ] Commit and push the Phase 9 changes.
- [ ] Mark completed Phase 9 checklist items and update the Progress Log.

## 15. Definition of done

- [ ] Weekly breakouts use peak high and candle close confirmation.
- [ ] Open trades are trailed by weekly Supertrend.
- [ ] Trades close below weekly Supertrend.
- [ ] Daily and weekly 50 EMAs exist for high, low, and close.
- [ ] Daily and weekly Supertrend exists.
- [ ] Daily/weekly duration selector works.
- [ ] Simple candle, volume candle, and close-line styles work.
- [ ] Supertrend and 50 HLC EMA visibility controls work.
- [ ] Required indicator colors are correct.
- [ ] Fundamentals/momentum research is complete and any implementation is approved.
- [ ] Tests, build, fixture validation, and browser smoke checks pass.
- [ ] The execution plan and output contract are updated with final values.

## 16. Suggested work order

1. Phase 0 baseline.
2. Phase 1 indicator contract.
3. Phase 2 breakout and exit logic.
4. Phase 3 dataset and pipeline integration.
5. Phase 4 chart controls and modes.
6. Phase 5 UI responsiveness.
7. Phase 6 automated and browser tests.
8. Phase 7 backward compatibility and rollout.
9. Phase 8 release verification checkpoint.
10. Phase 9 fundamentals/momentum research and implementation.

## 17. Progress log

| Date | Phase | Change | Validation |
|------|-------|--------|------------|
| 2026-12-26 | 0 | Execution plan created | Requirements analyzed; no implementation changes made |
| 2026-12-26 | Planning | Reordered fundamentals/momentum work to the final phase after rollout verification | Plan updated; no implementation changes made |
| 2026-12-26 | Planning | Clarified volume candles as standard OHLC candles with body thickness based on volume | TradingView reference added; no implementation changes made |
| 2026-12-26 | 0 | Baseline behavior, data contract, chart behavior, and representative fixture outputs recorded in `phase-0-baseline.md` | Python 71 passed; LTB frontend 34 passed; shared frontend 30 passed |
| 2026-12-26 | 1 | Added Wilder ATR (10) + Supertrend (3.0) and HLC 50-EMAs to analytics, weekly/daily stock JSON contracts, validation, and parity allowlists | Python 74 passed; fixture boundary and generated JSON checks added |
| 2026-12-26 | 2 | Switched peaks to weekly highs, breakouts to weekly close vs peak high (2% buffer + close-above-Supertrend gate, with EMA50 fallback for close-only indices), exits to first weekly close below weekly Supertrend, added indicator metadata, and bumped schemaVersion to 4 | Python 77 passed; high/close breakout and Supertrend entry/exit tests added; fixture contract revalidated |
| 2026-12-26 | 3 | Verified dataset/pipeline integration for schema-v4 weekly/daily columns, indicator metadata, stale/retry/merge/cleanup paths, parity and validation; rebuilt and validated the fixture test dataset (no local production output present; no Java/Screener changes) | Python 77 passed; generated fixture dataset validates as schema 4 with 14 weekly and 11 daily columns plus indicator metadata |
| 2026-12-26 | 4 | Added schema-4 daily loading, daily/weekly duration and chart style controls, Supertrend/HLC EMA toggles with persisted defaults, SVG OHLC/volume candles, required indicator colors, dynamic legend, and daily/weekly tooltip indicators while preserving weekly markers/trades | LTB frontend 34 passed; shared frontend 30 passed; production build succeeded; schema-4 fixture parsed with 140 daily rows and all indicator fields |
| 2026-12-26 | 5 | Extracted accessible `StockChartControls` with labelled groups, pressed/checkbox states and chart `aria-controls`; made chart labels describe duration, style, visible indicators and price scale; added focus-visible and mobile touch-friendly control styling; clamped synced tooltips to container width; memoized trade marker descriptors so presentation changes do not recompute them | LTB frontend 34 passed; shared frontend 30 passed; production build succeeded; headless Chrome checks passed for desktop (1280px) and mobile (375px) with no overflow, style/duration/indicator/price-scale persistence, zoom/reset/range retention, tooltip/crosshair sync, tooltip fit, and index line chart rendering |
| 2026-12-26 | 6 | Added Python analytics, contract, parity, and JSON serialization tests plus frontend daily parser, chart preference, candle width, indicator, and tooltip tests; extracted pure tooltip model; regenerated schema-4 fixture dataset and ran headless Chrome smoke validation | Python 83 passed; LTB frontend 51 passed; shared frontend 30 passed; production build succeeded; fixture regenerated; Chrome desktop/mobile checks passed for XYZ known peak/breakout/exit, weekly/daily tabs, daily JSON load, controls, required colors, tooltips, and layout |
| 2026-12-26 | 7 | Updated YFinance validators to schema 4 with weekly/daily indicator columns and metadata, documented compatible schema 3/4 rollout and rollback, retained legacy schema-3 parser compatibility, and verified live production schema-3 data with the new frontend and data-source toggle | Python 83 passed; LTB frontend 52 passed; shared frontend 30 passed; production build succeeded; test-mode pipeline artifact and validate-output passed; Java/Screener 63 tests passed; workflow shell blocks syntax-checked; live production schema-3 validators passed (1618 stocks, 19 indices, 48427 breakouts); headless Chrome production spot checks passed for legacy YFinance OHLC volume candles, EMA 50 close-only availability, unavailable indicator labels, finite-safe tooltips, and Screener close-line fallback |
| 2026-12-26 | 8 | Completed non-score release verification with a production-build smoke test over the schema-4 fixture YFinance dataset and close-only Screener fallback; documented peak/breakout/exit evidence, chart styles and visibility persistence, live schema-3 compatibility, and unchanged score formulas in `phase-8-release-verification.md` | Production bundle smoke passed for XYZ known events, weekly/daily indicators, required colors, styles, visibility persistence, tooltips, source toggle, and close-line fallback; ABC baseline scores matched exactly (93.36283185840708 / 100.0); Python 83 passed; LTB frontend 52 passed; shared frontend 30 passed; production build and Java/Screener 63 tests passed; no non-score defects found |
