# Phase 4 - Fixture, Test-Data, and Migration Safety

## Scope
- Compatibility for old/new weekly row shapes and representative fixture/data handling.

## Evidence
- Frontend fallback implemented: `weekStartDate || date` for display; canonical `date` remains key.
- `parseColumnar()` preserves `weekStartDate` as string.
- LTB pipeline shared input accepts schema v1/v2 and parses index weekly rows by column name.
- Shared yfinance-screener-data fixture pipeline test updated for schema v2 and asserts `weekStartDate`.
- Gitignored local test fixtures under `data/long-term-breakout-screener/*test*` were patched locally for validation; a weekday-offset bug in the local patch script was corrected (Tuesday -> Monday). These fixtures are gitignored.

## Exit gate
PASS (compatibility/fallback proven). Committed source fixtures not required/changed; deployed data will carry `weekStartDate` from backend.
