# Phase 6 - Production Cutover and Legacy Retirement

## Status
- [x] Completed (with evidence)

## Notes
- Shared prod run (fixed): https://github.com/chiragjraval/chiragjraval.github.io/actions/runs/52433139923 (success; verify+collect+deploy).
- Duplicate run cancelled: https://github.com/chiragjraval/chiragjraval.github.io/actions/runs/52519452809 (manually cancelled after confirming 52433139923 succeeded).
- Strategy prod run (workflow_run from shared-data success): https://github.com/chiragjraval/chiragjraval.github.io/actions/runs/52461630320 (success; verify+build_data+deploy; site skipped).
- Rollback checkpoint (gh-pages before cutover): `2152847eafc9ef03420485b1c45a9f0a6bbc7855` (backup at `%TEMP%\opencode\ltb-ghpages-backup-2152847`).
- Published shared artifact (`origin/gh-pages:data/yfinance-screener-data/prod/`): schema v1, asOfWeek `2026-12-24`, generatedAt `2026-12-29T07:58:01`, 1623 entities, 1599 included, 1599 stock files, 5 index files, mapping verified=1620 failed=3 failureRate=0.001848.
- Published canonical LTB artifact (`origin/gh-pages:data/long-term-breakout-screener/prod/`): schema v4, asOfWeek `2026-12-24`, generatedAt `2026-12-29T13:28:01`, generatedBy `ltb-yfinance`, priceSource `yfinance`, 1599 stocks, 1599 detail files, 43335 breakouts, mapping failureRate=0.001848.
- "Remove superseded Java prod data" satisfied by replacement: canonical path `data/long-term-breakout-screener/prod/` was overwritten by verified Python schema v4 output (no separate Java folder remained).
- Legacy yfinance dataset path (`data/long-term-breakout-screener/yfinance/prod/`) retained.
- Incidental fix during cutover: artifact layout mismatch in shared/LTB workflows fixed in `89d6e0546` (plus defensive deploy fallback); per-company progress logs added in `0a4c6f7b8`.

## Exit gate evidence
- [x] Shared live production data collected and published (run 52433139923).
- [x] Shared production artifact complete/valid (manifest/universe/quality/stocks/indices present; counts consistent).
- [x] Dependent LTB strategy published from shared data (run 52461630320).
- [x] Canonical LTB dataset valid (schema v4, expected counts/files).
- [x] Superseded Java prod data no longer served at canonical path (replaced by verified Python output).
- [ ] Browser smoke-check of deployed app UI (not performed from this CLI session; data contracts/paths verified).
