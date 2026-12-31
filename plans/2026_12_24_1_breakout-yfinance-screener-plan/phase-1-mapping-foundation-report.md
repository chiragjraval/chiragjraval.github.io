# Phase 1 — Mapping Foundation Report

Date: 2026-12-25

Status: Complete.

## Delivered

- `pipelines/long-term-breakout-screener-yfinance/pyproject.toml`
- `pipelines/long-term-breakout-screener-yfinance/src/ltb_yfinance/mapping.py`
- `pipelines/long-term-breakout-screener-yfinance/src/ltb_yfinance/__init__.py`
- `pipelines/long-term-breakout-screener-yfinance/config/yfinance-symbol-map.json`
- `pipelines/long-term-breakout-screener-yfinance/tests/conftest.py`
- `pipelines/long-term-breakout-screener-yfinance/tests/test_mapping_validation_and_selection.py`
- `pipelines/long-term-breakout-screener-yfinance/tests/test_mapping_status_and_reporting.py`

## Mapping schema and seed

`schemaVersion: 1` with strict top-level and entry fields:

- `stocks`: keyed by Screener company ID (`2726` RELIANCE, `1274695` 360ONE, `834` DISAQ).
- `indices`: all 22 configured indices with `source: "screener"` and yfinance audit metadata.
- Stock entries include `companyCode`, `companyName`, `yfinanceSymbols` (NSE/BSE), `selectedSymbol`, `selectedExchange`, `candidateHistory`, `status`, `lastRunStatus`, `lastCheckedAt`, `lastSuccessAt`, `lastError`, `failureCount`, and optional `notes`.
- Stock statuses: `candidate`, `verified`, `unresolved`, `data_issue`.
- Run statuses: `ok`, `failed`, `not_run`.
- Validator rejects duplicate JSON keys, duplicate symbols within/across entries, invalid timestamps (must be timezone-aware), malformed history, selection invariants, and unknown fields.

Seed results:

- Stocks: 3 total, 3 verified, 0 failed.
  - `2726` → `RELIANCE.NS` (NSE, longer history).
  - `1274695` → `360ONE.NS` (NSE, 2 more valid bars than BSE).
  - `834` → `DISAQ.BO` (BSE, much longer history; Screener code 500068 redirects to DISAQ).
- Indices (audit metadata only; pipeline stays Screener-sourced): 22 total, 13 verified, 9 unresolved.
  - No `^CNXCONSUM` or `^CNXENERGY` substitution.
  - `nifty-consumer-durables` has `yfinanceSymbol: null` with warning.
  - Cement and REITs & Realty notes mention empty Screener index charts.

## Behavior implemented

- Candidate selection order: earliest valid start date → most valid bars → most recent end date → prefer NSE → lexicographic symbol. `DEFAULT_MIN_BARS = 2`.
- Success (`selected`): sets `selectedSymbol`/`selectedExchange`, records `candidateHistory`, sets `status=verified`, `lastRunStatus=ok`, updates `lastCheckedAt`/`lastSuccessAt`, clears `lastError`, resets `failureCount=0`.
- Deterministic failure:
  - mark `unresolved` when all candidates are missing/empty;
  - mark `data_issue` when a candidate has bars/too-short/stale data;
  - clear selection, update `candidateHistory`, set `lastRunStatus=failed`, `lastError`, increment `failureCount`.
- Transient failure (`error_kind="transient"`): preserves `status`, selected symbol/exchange, `candidateHistory`, and `lastSuccessAt`; sets `lastRunStatus=failed`, `lastError` prefixed `transient:`, increments `failureCount`; remains retryable.
- `select_retry_targets`: selects entries with `lastRunStatus == "failed"` or `status in {"unresolved", "data_issue"}`; stocks by default, optional `include_indices=True`.
- `summarize_mapping`: returns `total`, `verified`, `failed`, `failureRate`, `lastRetryableCount`; default stocks only, optional indices.
- `build_unresolved_report` / `write_unresolved_report`: diagnostic JSON report for retryable entries.
- `load_mapping` / `MappingStore.save` with duplicate-key rejection and atomic JSON writes.

## Verification

Ran from `pipelines/long-term-breakout-screener-yfinance`:

```text
python -m pytest -q
19 passed
```

Exit gate met: sample universe maps deterministically; deterministic failures, data issues, and transient errors are distinguishable; offline correction plus retry selection is covered on fixtures.
