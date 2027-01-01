# Phase 3 — Breakout Quality Tags and Follow-up Detection

## Status
- State: Complete
- Start: 2026-03-14
- End: 2026-03-14

## Objective
Implement breakout/follow-up quality metrics and tags (candle strength and volume strength with percentages) while preserving a single trade entry per breakout.

## Starting evidence
- Git state: `22f59865f docs: record phase 2 breakout plan completion commits` (clean after Phase 2 closeout)
- `pipelines/long-term-breakout-screener` — `.venv\Scripts\python.exe -m pytest -q` (PASS, start baseline)
  - `94 passed in 3.72s`
- No frontend changes expected in this phase.

## Scope / files changed
- `pipelines/long-term-breakout-screener/src/ltb_yfinance/analytics.py`
- `pipelines/long-term-breakout-screener/src/ltb_yfinance/dataset.py`
- `pipelines/long-term-breakout-screener/src/ltb_yfinance/parity.py`
- `pipelines/long-term-breakout-screener/tests/test_analytics_and_overrides.py`

## Work log
- Added helpers: `_body_pct`, `_candle_strength`, `_volume_pct`, `_volume_strength`.
- Extended `AnalyzedBreakout` with breakout/follow-up quality fields (body %, candle strength, volume %, volume strength, follow-up date/type/metrics).
- Computed breakout-candle quality tags at signal candle.
- Implemented follow-up detection (first qualifying candle after breakout while trade is open / before exit signal execution window ends):
  - Case 1: `close > breakout_candle.high`.
  - Case 2: `low <= peak_price + THRESHOLD_EPSILON` and same candle is strong positive body (`close > open`, body% >= 80).
  - If case 1 and case 2 both match same candle, case 1 is recorded.
- Serialized new fields in detail/summary/flat breakout payloads.
- Updated parity required breakout keys for the new fields.
- Added analytics tests for strong/non-strong body & volume, percentage calculations, follow-up case 1, follow-up case 2, and no-follow-up.

## Decisions / risks
- Used `volumeEma50` as the 50-week volume average source (per Phase 1 decision).
- Strong candle: `close > open` and body/range >= 80%; body% = `(close-open)/(high-low)*100`; range<=0 => null pct / Non-Strong.
- Strong volume: `volume / volumeEma50 >= 200%`; missing/invalid EMA => null pct / Non-Strong.
- Case 2 implemented as a deterministic "touch + strong positive body on same candle" rule; if product expects "touch then later strong candle", refine in follow-up.
- Follow-up is descriptive only; single trade entry/exit model preserved.

## End evidence
- `pipelines/long-term-breakout-screener` — `.venv\Scripts\python.exe -m pytest -q` (PASS)
  - `99 passed in 3.90s`
- Analytics suite: `23 passed`.

## Exit gate
- Result: PASS
- Notes: Breakout/follow-up quality tags and percentages computed and serialized with single-entry trade model preserved. Case 2 uses documented deterministic interpretation.