# Phase 1 — Baseline, Code Mapping, and Design Decisions

## Status
- State: Complete (mapping/decisions recorded; no application code changes)
- Start: 2026-03-14
- End: 2026-03-14

## Objective
Capture baseline evidence, map the current breakout pipeline/frontend contract, and record design decisions required before implementation.

## Starting Git state
- Branch/HEAD: `c6c4627d3 fix(ltb): preserve selected detail tab when switching companies`
- Working tree before phase work: dirty only with untracked plan folder `plans/2027_01_01_2_improve-breakout-identification-plan/` (plan docs).

## Starting evidence (captured before code changes)

### Tests / builds
- `pipelines/long-term-breakout-screener` — `.venv\Scripts\python.exe -m pytest -q` (PASS)
  - `92 passed in 4.76s`
- `apps/common-screener-components` — `npm test` (PASS)
  - `31 tests, 31 pass, 0 fail`
- `apps/long-term-breakout-screener` — `npm test` (PASS)
  - `67 tests, 67 pass, 0 fail`
- `apps/long-term-breakout-screener` — `npm run build` (PASS)
  - Vite build succeeded; pre-existing chunk-size warning only (non-failing)

### Environment notes
- OS: Windows (PowerShell)
- Node/npm: workspace default
- Python: pipeline venv (`pipelines/long-term-breakout-screener/.venv`)

## Current flow mapping (end-to-end)

### 1) Shared data / indicators
- Weekly bars come from shared yfinance dataset (`strategy_from_shared.py` builds `WeeklyBar`s with OHLCV + `weekStartDate`).
- Shared indicators already compute `volumeEma50` (EMA, period 50) in `pipelines/yfinance-screener-data/src/yfinance_screener_data/indicators.py` (`calculate_ema(..., indicator="volumeEma50", require_positive=False)`).
- LTB weekly series (`compute_indicator_series`) receives highs/lows/closes/volumes and computes EMA50, HLC EMAs, Supertrend, volumeEma50, momentum scores.

### 2) Breakout detection (`pipelines/long-term-breakout-screener/src/ltb_yfinance/analytics.py`)
- Peak detection: weekly candle high (`_peak_high` uses `row.high`, fallback to close) must be greater than highs of 5 weeks before and after (`PEAK_NEIGHBOR_WEEKS = 5`).
- ATH classification: peak is ATH when `peak_price >= prior_ath - THRESHOLD_EPSILON`.
- Breakout signal: first candidate after peak where close clears `peak_price * 1.02` (`BREAKOUT_MIN_PCT = 2.0`) and passes entry filter.
- Entry filter: close > Supertrend (or close > EMA50 fallback for index prefix `index:` when Supertrend unavailable).
- Current execution timing (to change):
  - `entry_price = series.row(breakout_index).price` (breakout signal candle close)
  - exit signal: first candle after breakout where `candidate.supertrend is not None and candidate.price < candidate.supertrend`
  - `exit_price` is that signal candle close; `exit_date` is that candle date; open trade uses `as_of_week` / latest close.
- Event fields today: `event_id`, peak/breakout dates/prices, `entry_price`, weeks-to-break, long-term/ATH, status, exit date/price, hold weeks, return %, momentum/fundamentals snapshots.
- Dedup: unique by `(breakout_date, entry_price)` preferring older peak / longer weeks-to-break.

### 3) Dataset serialization (`pipelines/long-term-breakout-screener/src/ltb_yfinance/dataset.py`)
- `_detail_breakout_dict`, `_summary_breakout_dict`, `_flat_breakout_dict` serialize the current single-entry breakout contract.
- Detail payload includes `weekly.rows` (OHLC, EMA/supertrend, volume, volumeEma50, momentum) and `breakouts` / `peaks`.
- Flat breakouts include `breakoutYear`, entity identifiers, and current trade fields.
- Summary includes this-week breakouts, counts, latest scores.

### 4) Frontend consumers (`apps/long-term-breakout-screener/src/`)
- `utils/analysisMetrics.js`: uses `breakoutDate`, `entryPrice/exitDate/exitPrice/status/returnPct` for yearly metrics and open-trade series.
- `utils/breakoutFilters.js`: filters/grouping by breakout date/year/ATH/term/momentum/fundamentals; assumes one event row per breakout.
- `components/StockDetailPanel.jsx`, `IndexDetailPanel.jsx`, `WeeklyBreakoutGrid.jsx`, `BreakoutAnalysisTab.jsx`: render breakout tables/markers using current single-entry fields.
- `utils/chartLayout.js` / chart option builders: place markers by date/price.

## Semantics that will change

- Entry execution moves from breakout-signal candle close to **open of next weekly candle after breakout candle**.
- Exit execution moves from close-below-Supertrend signal candle close to **open of next weekly candle after exit signal candle**.
- Breakout record gains quality tags/percentages (breakout candle + optional follow-up candle). No second trade entry.
- Event identity/dedup may need review because `entry_price` currently participates in uniqueness and will change meaning/value.

## Design decisions (Phase 1)

1. **Volume average source (confirmed default):** use existing weekly `volumeEma50` as the "last 50 week volume average" referenced by requirements. It is already computed/stored in the system. Record as EMA50-of-volume in implementation/docs; expose volume % as `volume / volumeEma50 * 100`.
   - Strong volume tag: `Strong` when `volumeEma50` is finite/>0 and `volume / volumeEma50 >= 2.0` (>= 200%), else `Non-Strong`.
   - Volume %: null when `volumeEma50` is missing/zero/invalid.

2. **Strong candle formula (deterministic):**
   - `range = high - low`
   - `body = close - open` (positive body only)
   - `bodyPct = (body / range) * 100` when `range > 0`; otherwise `0` (or null) and Non-Strong.
   - Strong candle when `close > open` and `bodyPct >= 80.0`.
   - Store actual `bodyPct` for breakout/follow-up candles (rounded consistently in serialization; keep raw float precision rules consistent with existing code).

3. **Breakout trigger preserved:** keep existing peak/ATH logic and existing close-above-peak breakout trigger (`BREAKOUT_MIN_PCT` 2% buffer + Supertrend/EMA fallback filter) unless implementation reveals a conflict. Requirement changes execution timing and adds quality tags, not the breakout trigger itself.

4. **Next-week-open execution rule:**
   - Breakout signal candle index = `b` (candle that closes above peak and passes filter).
   - Entry executes at index `b + 1` open if it exists. `entryDate = series.row(b+1).date`, `entryPrice = series.row(b+1).open`.
   - Exit signal candle index = `x` (first candle after entry execution where close < Supertrend, per existing signal semantics).
   - Exit executes at index `x + 1` open if it exists. `exitDate = series.row(x+1).date`, `exitPrice = series.row(x+1).open`.
   - If entry cannot execute (no next candle), do not emit an executable trade event (record decision in code/tests; likely skip event or mark non-executable). Prefer skipping non-executable events to avoid bogus prices.
   - If exit cannot execute yet (signal at last candle), keep trade OPEN with `exitDate`/`exitPrice` = null (or as-of fallback only if explicitly chosen) — Phase 2 will finalize and test.

5. **Follow-up case 1 (deterministic):**
   - Search candles after breakout candle (`b+1 ..`) while trade is not exit-executed.
   - First candle with `close > breakout_candle.high` is the case-1 follow-up candidate.
   - Capture its body%/strength and volume%/volume-strength tags.

6. **Follow-up case 2 (deterministic proposal for implementation, confirm with tests):**
   - Search candles after breakout candle (`b+1 ..`) while trade is not exit-executed.
   - Candidate when candle touches/pulls back to broken peak (`low <= peak_price + THRESHOLD_EPSILON` or `<= peak_price` depending on existing epsilon style) and the same candle is a strong positive-body candle (`close > open` and bodyPct >= 80).
   - Capture its body%/strength and volume%/volume-strength tags.
   - If both case 1 and case 2 occur, record the first qualifying follow-up by date/index; store `followUpType` as `case1` or `case2`. (Phase 3 tests will lock precedence.)

7. **Single trade entry:** exactly one entry per breakout event. Tags/percentages are descriptive only.

8. **Proposed contract additions (Phase 4 finalizes names):**
   - `entryDate` (next-week open date used for execution) — add if needed for clarity; keep `breakoutDate` as signal candle date.
   - `breakoutCandleBodyPct`, `breakoutCandleStrength`
   - `breakoutCandleVolumePct`, `breakoutCandleVolumeStrength`
   - `followUpDate`, `followUpType`, `followUpBodyPct`, `followUpStrength`, `followUpVolumePct`, `followUpVolumeStrength`
   - Strength tags serialized as `"Strong"` / `"Non-Strong"` (or boolean + label) — finalize in Phase 4 for frontend friendliness.

## Acceptance cases (to implement as tests)

1. **Timing - entry:** breakout signal on week W closes above peak -> entry date/price = week W+1 open.
2. **Timing - exit:** close below Supertrend on week X -> exit date/price = week X+1 open.
3. **Boundary - no next candle for entry:** signal on last bar => no executable entry/event.
4. **Boundary - no next candle for exit:** exit signal on last bar => trade remains OPEN/pending exit (no executed exit price/date).
5. **Strong candle:** close>open and body/range = 0.8 => Strong, 80%. Below 0.8 => Non-Strong. Negative body => Non-Strong.
6. **Strong volume:** volume = 2x volumeEma50 => Strong, 200%. Below => Non-Strong. Missing EMA => Non-Strong/null pct.
7. **Follow-up case 1:** candle after breakout closes above breakout candle high before exit => follow-up captured with tags/pcts.
8. **Follow-up case 2:** pullback touches broken peak and same candle is strong positive body => follow-up captured with tags/pcts.
9. **No follow-up:** neither case occurs => follow-up fields null/absent-safe.
10. **Single entry preserved:** only one breakout trade/event emitted; no second entry record.

## Affected tests / fixtures

- Pipeline unit tests: `pipelines/long-term-breakout-screener/tests/test_strategy_from_shared.py` (primary), `test_pipeline_fixture.py`, `test_analytics_and_overrides.py` as needed.
- Possible fixture/parity updates: tests/fixtures and parity tests if they assert breakout fields/values.
- Frontend tests: `apps/long-term-breakout-screener/src/utils/analysisMetrics.test.js`, `breakoutFilters.test.js`, `chartLayout.test.js` and any component tests affected by new fields.
- Build checks: `apps/long-term-breakout-screener` build; `apps/common-screener-components` tests.

## End evidence
- No application code changed in this phase (planning/mapping only).
- Starting baseline remains the relevant evidence: pipeline pytest 92 pass, common 31 pass, LTB 67 pass, LTB build pass.

## Exit gate
- Result: PASS
- Notes: Current behavior and target contract mapped; key decisions recorded (volume EMA50 source, strong-candle/volume formulas, next-open timing, follow-up case rules, single-entry contract). Remaining ambiguity (case-2 precedence/touch tolerance, pending-exit representation) is explicitly marked for Phase 2/3 tests.