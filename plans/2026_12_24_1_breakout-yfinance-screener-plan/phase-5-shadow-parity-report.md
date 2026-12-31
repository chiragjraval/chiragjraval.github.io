# Phase 5 shadow/parity evidence

Date: 2026-12-25

## Same-cycle local run

- Weekly cycle: `asOfWeek=2026-12-11` (deterministic fixture cycle).
- Java/Screener pipeline: `mvn -B -pl pipelines/long-term-breakout-screener compile exec:java "-Dexec.args=--fixtures --output-dir C:\Users\raval\AppData\Local\Temp\ltb-yfinance-phase5-java-fixture"`.
- Python/yfinance pipeline: `python -m ltb_yfinance --fixtures -e TEST --mapping-file tests/fixtures/pipeline/yfinance-symbol-map.json --overrides-file config/corporate-action-overrides.json --now 2026-12-18T21:00:00 --output-dir C:\Users\raval\AppData\Local\Temp\ltb-yfinance-phase5-python-fixture --no-save-mapping`.
- Parity report: `plans/breakout-yfinance-screener-plan/phase-5-parity-report.json`.

## Contract and value result

- Contract parity: **pass** (`contractParity.passed=true`, zero unexpected differences).
- Only documented schema-v3 additives observed: source/adjustment/generatedBy metadata, `dataQuality.mapping`, stock `dailyFile`, stock detail OHLC columns/selection/override audit metadata, index detail metadata, and daily OHLCV files.
- Universe: old/new stocks `2/2`, indices `4/4`, missing in new `[]`, extra in new `[]`, skipped stocks `[]`.
- Breakout events: old/new `3/3`, common `3`, event differences `0`.
- Stock weekly price rows compared `280`; index weekly rows compared `560`; fixture price difference `0.0`.
- Quarterly values compared `432`; max absolute difference `0.005`, within the `0.01` rounding tolerance (Java 2-decimal output vs Python full precision), differences beyond tolerance `0`.
- Latest momentum max absolute difference `0.002832` (same Java 2-decimal rounding effect); fundamentals difference `0.0`.
- Overrides: active `0`, applied `0`, unmatched applied `[]`, valid `true`. No demerger override is seeded; the Reliance July 2023 draft factor remains intentionally absent because yfinance already adjusts that demerger.
- Mapping summary: total `2`, verified `2`, failed `0`, failure rate `0.0`, retryable `0`; mapping file unresolved count `0`.

## Retry-failed demonstration (fixture smoke)

- `python -m ltb_yfinance.ci run-test-mode ...` produced initial unresolved stock `100` (`failureRate=0.5`, `lastRetryableCount=1`).
- `--retry-failed` resolved stock `100`; final summary `verified=2`, `failed=0`, `failureRate=0.0`, `entries=[]`.
- Untouched daily files remain byte-for-byte covered by the pipeline fixture/retry tests.

## Notes

- Live production shadow comparison will run in `long-term-breakout-screener-yfinance.yml`: live runs restore `/data/long-term-breakout-screener/prod/` from `gh-pages` when present and upload `artifact/reports/parity-report.json`; if the old production dataset is unavailable, `parity-report-unavailable.json` is uploaded instead.
- Remote live price/adjustment differences are expected to be non-zero where yfinance and Screener use different price sources/adjustment conventions; contract parity remains the gate and no minimum mapping failure rate is enforced.
