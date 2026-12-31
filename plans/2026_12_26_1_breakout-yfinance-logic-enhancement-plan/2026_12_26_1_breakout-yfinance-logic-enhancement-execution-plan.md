# YFinance Logic and Chart Enhancement - Execution Plan

Date: 2026-12-26

Status: Phases 0-12 complete; Phase 13 (review of momentum/fundamentals reports and implementation decision) is pending. No score implementation is authorized by these phases.

## Phase completion guidance

The executing agent must follow this guidance at the end of every phase, before moving to the next phase:

- [ ] For implementation phases, commit and push implementation, test, fixture, documentation, and repository-configuration changes to the configured remote; follow the review-only exception below for Phases 11-13.
- [ ] Update this execution-plan document by marking the completed checklist items as `- [x]`.
- [ ] Add a concise entry to the Progress Log with the date, completed phase, key changes, and validation performed.
- [ ] Do not mark a phase complete until its required tests and exit criteria pass.
- [ ] If validation fails, leave the phase items unchecked, document the blocker in the Progress Log, and do not proceed to the next phase.
- [ ] Keep the commit scoped to the phase and avoid bundling unrelated changes.
- [ ] Use a commit message that identifies the enhancement and phase.
- [ ] Starting with Phase 9, plan files are intentionally untracked/ignored: update this plan locally, but do not force-add plan files to commits. Commit and push the implementation and repository configuration changes; the phase's removal of tracked plan files from the index is committed as a deletion while retaining local copies.
- [ ] Before starting any later phase (including Phases 10-13), confirm the relevant earlier phase exit criteria are complete, keep the work scoped to that phase, preserve unrelated working-tree changes, and update the local plan only; after implementation phases, commit/push only implementation and repository changes and mark the checklist and Progress Log locally.
- [ ] Phases 11-13 are review-only: do not modify application, pipeline, test, or configuration code; do not commit or push analysis scripts, scratch data, or reports. Temporary scripts may be used for calculations, must remain local/uncommitted, and should be removed after use when no longer needed.
- [ ] The only persistent deliverables from Phases 11-13 are the fundamentals and momentum findings reports, saved locally under this ignored plan folder for user review, plus local updates to this execution plan. Do not publish, deploy, or copy reports elsewhere.
- [ ] Do not begin score implementation in Phase 13. After the user reviews both reports and confirms the desired changes, update this plan with a concrete implementation phase and its source, data, test, backtest, and rollout criteria; wait for explicit implementation authorization before coding.

Requirements source:

- [Breakout YFinance Logic Enhancement Requirements](breakout-yfinance-logic-enhancement-requirements.md)

## 1. Goal

Enhance the YFinance-backed Long-Term Breakout Screener while preserving the existing YFinance and Screener data-source rollout:

1. Keep weekly candles as the breakout, peak, entry, and trade-exit timeframe.
2. Calculate 50-period EMAs for weekly and daily high, low, and close values.
3. Calculate Supertrend for weekly and daily candles.
4. Identify peaks from candle highs and confirm breakouts from candle closes.
5. Trail open weekly trades using weekly Supertrend and close trades when weekly close falls below it.
6. After all non-score work is complete, analyze fundamentals and momentum separately, produce local reports, and wait for user confirmation before planning any score implementation.
7. Let users choose daily or weekly charts, select candle/volume/line chart styles, and hide indicators.
8. Render Supertrend and HLC 50-EMA lines with the required colors.

## 2. Scope and non-goals

### In scope

- YFinance Python pipeline analytics and generated JSON contracts.
- YFinance daily detail documents and weekly detail documents.
- Stock chart UI and shared chart controls.
- Persistence of user chart preferences.
- Unit, fixture, contract, and UI validation.
- Separate fundamentals and momentum analysis reports, followed by a user-confirmed implementation decision and plan refinement.
- Backward-compatible output handling for existing cached/older data where practical.

### Non-goals

- Changing the existing Java/Screener pipeline unless a shared output contract is directly affected.
- Making daily candles trigger breakout or exit trades.
- Removing existing ATH, long-term, short-term, mapping, retry, corporate-action, or adjustment behavior.
- Changing the Nifty 500 benchmark source without a separate data-source decision.
- Implementing a fundamentals or momentum replacement during score analysis/review phases.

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
- Volume-candle horizontal layout is cumulative rather than fixed time-indexed: each visible candle width is based on its share of total visible volume, clamped to bounded minimum and maximum widths, re-normalized to fit the available plot width, and placed flush with a fixed gap using a running X cursor.
- Raw proportional widths are `volume / totalVisibleVolume * availableBarSpace`; clamped widths are re-normalized so the final candle widths plus fixed gaps fit the exact visible inner plot width.
- Volume-candle layout is recalculated from the visible slice on zoom, pan, duration changes, and container resize; simple-candle and close-line styles keep their standard time-aligned layout.
- Wicks, bodies, x-axis labels, crosshair, tooltips, trade markers, and indicator overlays in volume-candle mode must align to each rendered candle's computed `centerX`.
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
- [x] Handle missing warm-up values clearly as `â€”`, not `0`.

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

## 14. Phase 9 - Indicator error resilience and volume-candle correction

Workflow run `51987754010` failed with:

```text
summary.stock[372] detail.weekly.supertrend must be finite and positive
```

The reported indicator value may be null when a calculation is invalid or unavailable. A single stock's indicator error must be recorded as a data-quality issue and must not fail the full pipeline job.

### 14.1 Ignore the plans folder in Git

- [x] Update `.gitignore` with a root-anchored `/plans/` rule so all current and future files and subfolders under `plans/` are ignored.
- [x] Before untracking the directory, inspect repository status and preserve all existing local plan files and unrelated working-tree changes.
- [x] Remove every currently tracked file under `plans/` from the Git index while retaining its working-tree copy; commit the index removals together with the `.gitignore` change.
- [x] Verify `plans/` and its contents remain present locally, are ignored by Git, and no plan file is force-added to the commit.
- [x] From this point onward, update the execution plan and its Progress Log locally only; continue committing and pushing other Phase 9 and Phase 10 changes.

### 14.2 Reproduce and audit calculated attributes

- [x] Inspect workflow run `51987754010` and identify the stock represented by `summary.stock[372]`, the weekly input row, and the Supertrend calculation result.
- [x] Add a deterministic fixture reproducing the invalid/non-finite/non-positive Supertrend result.
- [x] Audit every newly introduced daily and weekly calculated attribute, including Supertrend values/directions and 50 EMA high/low/close, for non-finite, non-positive, overflow, invalid-input, and warm-up cases.
- [x] Define allowed nullability and numeric invariants per field so indicators are not treated as universally required when inputs or calculations cannot produce a valid value.
- [x] Keep source OHLCV validation strict; do not convert invalid source prices or volumes into apparently valid indicator values.

### 14.3 Isolate indicator calculation failures per company

- [x] Validate each calculated value before serializing it; convert an invalid derived indicator value to `null` rather than emitting `NaN`, infinity, zero, or a negative price-derived value.
- [x] Catch and isolate expected indicator-calculation/validation errors at the individual stock boundary; do not add a broad catch that hides pipeline, filesystem, or programming errors.
- [x] Continue processing other stocks and indexes after an individual stock's derived indicator failure.
- [x] Add a stock data-quality warning naming the indicator, timeframe, affected date(s), and reason, while avoiding repetitive warnings for each invalid cell when a concise summary is clearer.
- [x] Preserve valid indicator values on other rows for that stock where safe; do not discard the entire history because one row is invalid.
- [x] Ensure a null weekly Supertrend cannot qualify a breakout entry; for an already-open trade, a null trail value does not trigger an exit. Continue checking subsequent weekly candles for a valid Supertrend; keep the trade open through `asOfWeek` if no valid exit occurs.
- [x] Ensure daily null indicators do not block display of valid OHLC candles or unrelated weekly calculations.
- [x] Ensure indicator renderers, legends, tooltips, and scale-domain calculations safely omit null/invalid values and show an unavailable marker where applicable.

### 14.4 Make contracts and job validation null-safe

- [x] Update validators so newly introduced derived-indicator fields may be `null`; require every non-null value to be finite and satisfy the field-specific invariant (for example, positive price-like EMA/Supertrend values).
- [x] Keep strict validation for dates, row alignment, column counts, OHLCV invariants, schema metadata, and required non-indicator fields.
- [x] Ensure generated JSON uses standards-compliant `null`, never `NaN` or infinity.
- [x] Ensure summary/detail validation reports stock-specific data-quality issues without escalating an indicator-null condition to a dataset-wide error.
- [x] Verify retry/merge, test-mode output, and production output preserve null indicators and their data-quality warnings.

### 14.5 Correct volume-candle horizontal width encoding

- [x] Correct the volume-candle renderer so volume changes each candle's horizontal body width (the x-axis thickness), not its height or OHLC coordinates.
- [x] Keep a low-volume candle at least as visible as the simple-candle baseline; do not make low-volume candle bodies thinner than the fixed-width simple-candle style.
- [x] Make body width monotonic with candle volume: higher volume must produce an equal or wider body, and materially higher volume must be visibly wider.
- [x] Bound widths to preserve chart readability and prevent extreme-volume candles from obscuring adjacent time periods; allow intentional overlap when a high-volume candle reaches the configured width cap.
- [x] Keep candle centers anchored at their time positions; do not shift dates or distort the price scale to accommodate width.
- [x] Preserve OHLC body height, wick, bullish/bearish color, overlays, crosshair, and click/tooltip behavior.
- [x] Apply identical volume-to-width semantics in daily and weekly modes, using the active timeframe's candle volumes.
- [x] Define and test the normalization/windowing behavior so widths remain stable and understandable across zoom, pan, and duration changes.

### 14.6 Regression and workflow verification

- [x] Add backend tests for null, `NaN`, positive/negative infinity, zero/negative price-like indicators, calculation exceptions, and partial-row indicator failures.
- [x] Add a pipeline fixture proving one stock with invalid indicators yields nulls and data-quality warnings while valid stocks still complete output assembly.
- [x] Add validation tests proving null indicators are accepted, invalid non-null indicators are rejected or normalized at the entity boundary, and non-finite JSON is never written.
- [x] Add frontend tests for null indicator rendering, tooltip fallback, and safe chart-domain calculation.
- [x] Add volume-candle width tests proving widths increase with volume, low-volume width is not thinner than the simple-candle baseline, and maximum width is bounded.
- [x] Run the YFinance test pipeline and verify the full workflow succeeds with the previously failing stock or a faithful fixture.
- [x] Confirm failures unrelated to expected per-stock indicator calculation remain visible and fail the run rather than being silently swallowed.

**Phase 9 exit criteria**

- [x] The `plans/` folder and all tracked contents are ignored/untracked in Git while their local working-tree copies are preserved.
- [x] The `supertrend must be finite and positive` workflow failure is handled without failing the overall job for a single stock.
- [x] Similar invalid derived values across all newly introduced indicators are safely handled and reported through data quality.
- [x] The UI renders null indicator data without exceptions or misleading zero values.
- [x] Volume candles use visibly volume-scaled horizontal body thickness with readable bounds in daily and weekly views.
- [x] Targeted backend/frontend tests, production build, and the YFinance workflow pass.
- [x] Commit and push the Phase 9 changes.
- [x] Mark completed Phase 9 checklist items and update the Progress Log.

## 15. Phase 10 - Volume-candle proportional cumulative layout correction

This phase corrects volume-candle rendering to match the required volume-share and cumulative-X layout math. It runs before the deferred fundamentals/momentum phase (Phase 11) and supersedes the Phase 9 fixed-time-position volume-width behavior for the `volumeCandles` style only. Simple candles and close-line charts retain their standard time-aligned layout.

### 15.1 Pre-change audit and local-plan guardrails

- [x] Confirm `plans/` is present locally, remains ignored/untracked by Git, and is not force-added to any commit.
- [x] Audit the current chart implementation (`stockChartData.js`, `chartLayout.js`, `CandlestickSeries.jsx`, `StockPriceVolumeMomentumChart.jsx`, `ChartFrame.jsx`, shared scales/crosshair/tooltip helpers, and related tests) and document each gap against the required algorithm.
- [x] Record the pre-change layout audit and capture post-change ABC/XYZ volume-candle metrics/screenshots for comparison.
- [x] Add failing tests that reproduce the current issues before implementation: widths not based on total visible volume share, no cumulative X cursor, no clamp-and-renormalize fit to exact innerWidth, and potential axis/tooltip/overlay misalignment.
- [x] Confirm Phase 11 fundamentals/momentum work remains deferred and no score behavior is changed in this phase.

### 15.2 Implement volume-proportional width allocation

- [x] For `volumeCandles`, compute raw widths from the visible data slice only:
  - Keep the requested fixed gap when feasible and reduce it uniformly for dense views (total gaps capped at 35% of the plot width) so bars stay positive and never overflow.
  - `availableBarSpace = max(0, innerPlotWidth - totalGapSpace)`
  - `totalVisibleVolume = sum(visible volumes)` with safe handling for zero, missing, or invalid volumes
  - `rawWidth = (volume / totalVisibleVolume) * availableBarSpace`
- [x] Clamp every raw width to configured `minCandleWidth`/`maxCandleWidth` bounds (with dense-view adaptation of the minimum bound) so extreme volume spikes cannot collapse surrounding candles to 0px or create unreadable bars.
- [x] Re-normalize the clamped width array by `scaleFactor = availableBarSpace / clampedSum` so final widths plus fixed gaps fit the exact visible inner plot width without overflowing the SVG viewport.
- [x] Handle edge cases safely: empty data, a single visible candle, all-zero/missing volume, very small plot widths, extreme spikes, and counts where min/max bounds must adapt to remain feasible.
- [x] Keep width bounds/gap behavior explicit and shared in one pure layout helper rather than duplicating rendering math in components.
- [x] Preserve deterministic monotonic behavior where volume is higher, while ensuring the re-normalized final widths remain readable and fit the plot.

### 15.3 Implement cumulative horizontal placement and visible-slice layout

- [x] Replace fixed timestamp-centered placement in `volumeCandles` mode with a running `currentX` cursor starting at the plot's left edge: `x = currentX`, `centerX = x + width / 2`, then `currentX += width + gap`.
- [x] Render each volume-candle body at `x`/`width` and its high-low wick at `centerX`; do not overlap adjacent candles—use the fixed gap between them.
- [x] Recompute the volume-candle layout strictly from the currently visible slice whenever zoom, pan, range preset, duration, theme/style change, or container resize changes the visible data or plot width, so candles dynamically expand/contract to fill the viewport.
- [x] Keep vertical mapping standard: inverted Y with `maxPrice` near the top and `minPrice` near the bottom; preserve open/high/low/close body and wick geometry, bullish/bearish colors, and minimum visible doji body height.
- [x] Apply the same layout and width semantics to daily and weekly modes using the active timeframe's visible volumes.
- [x] Leave simple-candle and close-line styles on their existing uniform time-axis layout.

### 15.4 Align axes, interactions, markers, and overlays

- [x] Position volume-candle x-axis tick labels from the rendered candles' `centerX` values rather than assuming uniform timestamp spacing.
- [x] Route crosshair positioning, hover/tooltip nearest-candle lookup, click/trade marker placement, and synced chart interactions through the computed `centerX` mapping in volume-candle mode.
- [x] Align Supertrend segments, HLC 50-EMA overlays, breakout/peak/exit markers, and any other price-pane overlay X coordinates with the same cumulative center mapping in volume-candle mode.
- [x] Verify range controls, zoom/pan/reset, date ticks, legend/aria labels, and tooltip date/OHLCV values remain correct and consistent across daily/weekly duration switches and responsive resize.
- [x] Preserve existing behaviors from Phases 0-9: OHLCV/indicator contracts, null-safe indicators, data-quality warnings, retry/test-mode behavior, phase-9 style preferences, and price scale behavior.

### 15.5 Tests, visual verification, and workflow closure

- [x] Add pure layout-helper tests for volume-share allocation, min/max clamping, re-normalization to exact innerWidth, fixed gap math, cumulative positions/centers, extreme spikes, zero/missing volumes, single-candle data, and narrow containers.
- [x] Add tests proving volume-candle layout recalculates from the visible slice on zoom/pan and matches in daily and weekly modes, while simple-candle/close-line layouts remain unchanged.
- [x] Add layout/date-tick/pointer helper tests plus headless Chrome integration verification for candle centers, fixed gaps, crosshair alignment, tooltip display, and overlay X mapping in volume-candle mode.
- [x] Refresh the local YFinance test dataset copy and visually verified volume candles at desktop and mobile widths: variable body widths reflect volume share, candles sit flush with fixed gaps, the series fills the plot width, and no bodies overlap or overflow.
- [x] Run Python pipeline tests when pipeline files are touched (none were touched in this phase), LTB and shared frontend tests, production build, local dataset validation, and applicable browser smoke checks.
- [x] Update this execution plan locally only, then commit and push only the scoped implementation/test/repository changes (excluding `plans/`), mark all completed Phase 10 checklist items as `- [x]`, and add a concise Progress Log entry with date, key changes, and validation performed.

**Phase 10 exit criteria**

- [x] Volume-candle widths use visible-volume share, are clamped to bounded min/max, and are re-normalized so final bodies plus fixed gaps fit the exact inner plot width.
- [x] Volume candles are positioned cumulatively with a running X cursor and fixed gap; their wicks/bodies render at the computed `centerX`.
- [x] Zoom, pan, range, duration, and resize operations recalculate the layout from the visible slice and keep candles readable with no overlap or SVG overflow.
- [x] X-axis labels, crosshair, tooltips, trade markers, and indicator overlays align with cumulative candle centers in volume-candle mode.
- [x] Daily and weekly volume-candle modes both behave consistently, while simple candles and close-line charts keep their standard time-aligned rendering.
- [x] Automated tests, production build, local dataset validation, and visual smoke checks pass with no regression to Phases 0-9.
- [x] Local plan/Progress Log updated; scoped Phase 10 implementation commit pushed; `plans/` remains ignored/untracked locally.

## 16. Phase 11 - Fundamentals score analysis

This phase investigates fundamentals scoring only. It produces a local report for review and makes no application or pipeline changes.

### 16.1 Baseline and current data inventory

- [x] Capture the current TTM sales/net-profit durability formula, quarterly inputs, output fields, and date/as-of join behavior.
- [x] Record current fundamentals score distributions using existing local/test data where available; do not fetch or persist unnecessary personal or production data.
- [x] Inventory fundamentals attributes already available from the current Screener collection/parsers and existing generated data.
- [x] Use temporary local scripts only if required for deterministic comparisons; do not commit/push scripts or derived scratch data, and clean them up after analysis.

### 16.2 Evaluate candidate fundamentals parameters

- [x] Research candidate fundamentals measures, including TTM revenue growth, TTM earnings growth, consecutive-quarter consistency, operating-margin trend, debt/equity or interest coverage, ROE/ROCE, and earnings-quality indicators.
- [x] Compare each candidate to the current TTM sales/net-profit durability formula and explain its potential benefit, drawbacks, assumptions, and false-positive risks.
- [x] For every candidate parameter, explicitly determine whether the existing Screener or other current pipeline sources already provide the required raw attributes.
- [x] If an attribute is not available from an existing source, identify reliable candidate providers and assess authority, historical depth, update cadence, coverage, restatements, API/access reliability, cost, and integration effort.
- [x] Do not recommend adding a parameter without specifying a feasible and sufficiently reliable data source or explicitly marking it as unavailable/deferred.
- [x] Check point-in-time availability and avoid look-ahead when joining financial data to breakout dates.

### 16.3 Fundamentals report

- [x] Create `fundamentals-score-analysis-report.md` in this local plan folder only.
- [x] Include the baseline, candidate-by-candidate comparison, potential score formulas, required attributes, current-source availability, alternative source assessment where needed, risks, and a reasoned recommendation.
- [x] Label recommendations as keep/add/replace/defer and distinguish evidence from assumptions.
- [x] Include citations/URLs for researched definitions and source-provider claims.
- [x] Do not implement the proposed score or alter production code/configuration/data.
- [x] Update this plan and Progress Log locally; do not commit or push the report or temporary analysis assets.

**Phase 11 exit criteria**

- [x] `fundamentals-score-analysis-report.md` exists in the local plan folder and is ready for user review.
- [x] Every proposed new parameter has an existing-source check and, where needed, a reliability assessment of candidate sources.
- [x] No application/pipeline code changes, commits, or pushes were made for this analysis phase.
- [x] Local plan checklist and Progress Log are updated.

## 17. Phase 12 - Momentum score analysis

This phase investigates momentum scoring only. It produces a separate local report for review and makes no application or pipeline changes.

### 17.1 Baseline and current data inventory

- [x] Capture the current 26-week absolute and relative momentum calculations, benchmark alignment, percentile comparisons, missing-data behavior, and output fields.
- [x] Record current momentum score distributions using existing local/test data where available.
- [x] Inventory price, volume, benchmark, and universe attributes already available from the current YFinance/Screener pipeline and generated datasets.
- [x] Use temporary local scripts only if required for deterministic comparisons; do not commit/push scripts or derived scratch data, and clean them up after analysis.

### 17.2 Evaluate candidate momentum parameters

- [x] Compare the current approach with appropriate candidates, including 12-minus-1 month return, 3-/6-/12-month return, 52-week relative-strength ranking, absolute-plus-relative momentum, trend filters, and volume confirmation.
- [x] Explain each candidate's potential improvement, responsiveness, ranking stability, benchmark sensitivity, survivorship/look-ahead risks, and limitations.
- [x] For every candidate parameter, explicitly verify whether the existing YFinance/Screener sources already provide required raw attributes.
- [x] If an attribute is unavailable, identify reliable candidate sources and assess authority, historical depth, update cadence, universe coverage, survivorship bias, API/access reliability, cost, and integration effort.
- [x] Specify benchmark, lookback, rebalance/observation timing, percentile universe, and missing-price rules for any recommended candidate.
- [x] Do not recommend adding a parameter without specifying a feasible and sufficiently reliable data source or explicitly marking it as unavailable/deferred.

### 17.3 Momentum report

- [x] Create `momentum-score-analysis-report.md` in this local plan folder only.
- [x] Include the baseline, candidate comparison, potential formulas, required attributes, current-source availability, alternative source assessment where needed, risks, and a reasoned recommendation.
- [x] Label recommendations as keep/add/replace/defer and distinguish evidence from assumptions.
- [x] Include citations/URLs for researched methods and source-provider claims.
- [x] Do not implement the proposed score or alter production code/configuration/data.
- [x] Update this plan and Progress Log locally; do not commit or push the report or temporary analysis assets.

**Phase 12 exit criteria**

- [x] `momentum-score-analysis-report.md` exists in the local plan folder and is ready for user review.
- [x] Every proposed new parameter has an existing-source check and, where needed, a reliability assessment of candidate sources.
- [x] No application/pipeline code changes, commits, or pushes were made for this analysis phase.
- [x] Local plan checklist and Progress Log are updated.

## 18. Phase 13 - Score implementation decision and plan refinement

This phase reviews both analysis reports with the user. It is decision/planning only; do not implement score changes in this phase.

### 18.1 Review findings and resolve choices

- [ ] Present the fundamentals and momentum reports separately, making trade-offs, unknowns, and source limitations clear.
- [ ] Ask the user to confirm which current methods to keep, which parameters to add/replace, and which recommendations to defer.
- [ ] For each approved parameter, confirm its source, availability, point-in-time policy, and fallback behavior; defer parameters whose data-source reliability is unresolved.
- [ ] Record explicit decisions for formula weights/windows, benchmark treatment, missing data, score scale, and compatibility requirements as applicable.

### 18.2 Refine the downstream implementation plan

- [ ] Update this local execution plan to reflect only the user-approved fundamentals and momentum changes.
- [ ] Add a concrete subsequent implementation phase (or separate phases when dependencies require it) with approved formulas, source integration, schema/UI changes, tests, point-in-time/backtest criteria, rollout, and rollback.
- [ ] Keep rejected/deferred ideas and their reasons in the local reports; do not leave unapproved implementation tasks in the active implementation checklist.
- [ ] If the user does not approve any change or a decision remains unresolved, record that outcome and leave score implementation out of scope.
- [ ] Do not write or modify application, pipeline, test, or configuration code in this phase.
- [ ] Keep both reports and plan updates local under the ignored plan folder; do not commit or push them.
- [ ] Wait for explicit user authorization before starting any downstream implementation phase.

**Phase 13 exit criteria**

- [ ] The user has reviewed both local reports and confirmed an implementation decision, or explicitly deferred/no-op decisions are recorded.
- [ ] The execution plan contains only user-approved future implementation work, or explicitly records that no implementation is authorized.
- [ ] Source availability and point-in-time data requirements are specified for every approved score parameter.
- [ ] No score implementation code changes, commits, or pushes were made.
- [ ] Plan and Progress Log are updated locally for review.

## 19. Definition of done

- [ ] Weekly breakouts use peak high and candle close confirmation.
- [ ] Open trades are trailed by weekly Supertrend.
- [ ] Trades close below weekly Supertrend.
- [ ] Daily and weekly 50 EMAs exist for high, low, and close.
- [ ] Daily and weekly Supertrend exists.
- [ ] Daily/weekly duration selector works.
- [ ] Simple candle, volume candle, and close-line styles work.
- [ ] Supertrend and 50 HLC EMA visibility controls work.
- [ ] Required indicator colors are correct.
- [ ] Invalid derived indicators are null-safe, isolated to the affected entity, and surfaced through data quality without failing the full job.
- [ ] Volume-candle rendering uses visible-volume share, clamped and re-normalized widths, cumulative X placement with fixed gaps, exact plot-width fit, and aligned axes/tooltips/overlays in daily and weekly views.
- [ ] Fundamentals and momentum reports are complete, local to the plan folder, and reviewed with the user.
- [ ] Only user-approved score changes appear in the downstream implementation plan.
- [ ] Tests, build, fixture validation, and browser smoke checks pass.
- [ ] The execution plan and output contract are updated with final values.

## 20. Suggested work order

1. Phase 0 baseline.
2. Phase 1 indicator contract.
3. Phase 2 breakout and exit logic.
4. Phase 3 dataset and pipeline integration.
5. Phase 4 chart controls and modes.
6. Phase 5 UI responsiveness.
7. Phase 6 automated and browser tests.
8. Phase 7 backward compatibility and rollout.
9. Phase 8 release verification checkpoint.
10. Phase 9 indicator error resilience and volume-candle correction.
11. Phase 10 volume-candle proportional cumulative layout correction.
12. Phase 11 fundamentals score analysis and local report.
13. Phase 12 momentum score analysis and local report.
14. Phase 13 user decision and local plan refinement; await authorization before implementation.

## 21. Progress log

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
| 2026-12-27 | Planning | Added Phase 9 for per-stock null-safe indicator handling, data-quality reporting, workflow regression coverage, and volume-candle horizontal-width correction; moved score work to Phase 10 | Plan-only update; no code changes |
| 2026-12-27 | Planning | Added full `plans/` ignore/untracking as the first Phase 9 step; clarified that future plan progress stays local and is not force-added | User selected full untracking while preserving local plan files; plan-only update |
| 2026-12-27 | 9 | Untracked local `plans/` with root-anchored ignore; made derived weekly/daily indicators null-safe with per-entity validation and concise grouped data-quality warnings; isolated expected indicator-calculation failures per stock while preserving valid rows/other entities; blocked stock breakout entries on null weekly Supertrend and kept open trades through null trail candles; made frontend indicator rendering, legend availability, tooltips, and price domains null/invalid-safe; corrected volume-candle horizontal widths to scale monotonically from the full active timeframe, never thinner than simple candles, with bounded spacing-based caps | Python 90 passed; LTB frontend 53 passed; shared frontend 30 passed; production build succeeded; test-mode full/retry smoke passed; deterministic non-positive Supertrend and invalid/NaN/infinity fixture tests passed with schema validation and strict JSON |
| 2026-12-27 | Planning | Added Phase 10 for volume-candle proportional cumulative layout correction (visible-volume share, clamp/re-normalize to exact inner plot width, running X cursor with fixed gap, visible-slice recalculation, and centerX alignment for axes/tooltips/markers/overlays); renumbered fundamentals/momentum to Phase 11 and updated decisions, definition of done, work order, and local-plan guardrails | Plan-only update; `plans/` remains local/ignored; no implementation changes made |
| 2026-12-27 | 10 | Implemented pure visible-slice volume-candle layout helper (volume-share widths, bounded clamp with dense-view adaptation, exact innerWidth re-normalization, cumulative X cursor, adaptive fixed gap) and wired custom centerX mapping through ChartFrame, pointer lookup, crosshair, tooltip anchor, axis ticks, candles, markers, volume/momentum panes, and indicator overlays; preserved standard time layout for simple candles/close line and removed obsolete max-volume width logic | LTB frontend 57 passed; shared frontend 31 passed; production build succeeded; local YFinance ABC/XYZ dataset layout validation passed (140 candles, exact plot-width fit, consistent gaps, varied widths); headless Chrome desktop ABC/XYZ and mobile ABC checks passed for candle fit/no overlap, centerX wick alignment, crosshair alignment, and tooltip display; Python tests not run because Python is unavailable in this shell and no pipeline files were touched; commit `21473269e` pushed; `plans/` remains local/ignored |
| 2026-12-27 | Planning | Split former score Phase 11 into fundamentals analysis/report (Phase 11), momentum analysis/report (Phase 12), and user-confirmed implementation decision/plan refinement (Phase 13); required source availability and reliability checks for every proposed parameter and made all three phases local-only with no committed code or reports | Plan-only update; no code changes |
| 2026-12-27 | 11 | Created local `fundamentals-score-analysis-report.md`: documented current TTM sales/net-profit durability formula and quarter-end join (history-long cumulative denominator, direction-only, unused operating/gross durability, look-ahead risk), inventory of Screener/yfinance attributes, local fixture distributions (both stocks 100.0), candidate-by-candidate keep/add/replace/defer evaluation, source/provider assessments with citations, and proposed bounded-window/PIT options for Phase 13 decision | Review-only; no app/pipeline/test/config changes or commits/pushes; baseline formula and fixtures inspected; deterministic local sensitivity checks run and temporary scripts removed; Screener terms, yfinance statement docs, NBER profitability/fundamental-momentum papers, Sloan accruals, Piotroski/Altman and SEBI Reg 33 filing-deadline references reviewed |
| 2026-12-27 | 12 | Created local `momentum-score-analysis-report.md`: documented 26-week expanding self-history absolute/relative percentile formula, benchmark alignment, missing-data rules, output fields and local fixture distributions (ABC 98.67, XYZ 84.96; 2 synthetic stocks only), inventoried existing YFinance/Screener price/volume/benchmark/universe attributes, evaluated 12-1, 3/6/12-month, 52-week relative strength, absolute-plus-relative, trend and volume candidates, assessed PIT/benchmark/source gaps with citations, and proposed 12-1 options/guardrails for Phase 13 decision | Review-only; no app/pipeline/test/config changes or commits/pushes; all stored fixture momentum scores reproduced with zero mismatches; benchmark sensitivity across four local index fixtures and deterministic synthetic-panel responsiveness/stability checks run; temporary scripts removed; NSE, Screener, yfinance and momentum/volume/trend literature references reviewed |
