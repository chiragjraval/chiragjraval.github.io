# Phase 6 - Controlled Rollout Evidence

Date: 2026-12-25

## Implementation

- Frontend adds an expandable **About data sources, adjustments and mapping** help panel documenting:
  - Screener default/reference source and Screener-sourced indices,
  - YFinance (OHLC) source and `auto_adjust=False` Close adjustment behavior,
  - corporate-action override file and no Reliance draft override,
  - mapping failure warnings, offline symbol-map fixes, and `--retry-failed` / `retry_failed` retry flow.
- Both the yfinance workflow and the existing LTB workflow build the shared frontend with both data source URLs and the source toggle enabled by default (`vars.LTB_YFINANCE_SOURCE_TOGGLE_ENABLED || 'true'`).
- Screener remains the default source; YFinance is opt-in and can be hidden for rollback by setting the repository Actions variable `LTB_YFINANCE_SOURCE_TOGGLE_ENABLED=false`.
- `docs/deployment.md` documents controlled rollout, verification, monitoring, retry, and rollback steps.

## Local verification

- Frontend `npm test`: 34 passed.
- Frontend `npm run build` with `VITE_LTB_SHOW_SOURCE_TOGGLE=true`: passed.
- Built bundle contains help text (`About data sources`, `auto_adjust=False`, `--retry-failed`).
- `actionlint` passed for `long-term-breakout-screener-yfinance.yml`, `long-term-breakout-screener.yml`, and `deploy.yml`.
- Remote Actions variables: `PAGES_DEPLOYMENT_ENABLED=true`; `LTB_YFINANCE_SOURCE_TOGGLE_ENABLED` unset, so default enabled applies.

## Git and remote workflow state

- Commit: `8b5c331de` - `Add Phase 6 controlled rollout help and toggle deployment`.
- Pushed to `origin/main` (`95ae6bdaa..8b5c331de`).
- Push workflow `Long-Term Breakout Screener` run `51726066958`: completed successfully; deployed site commit `f9b86d4be` includes the help panel bundle.
- Live publish workflow `Long-Term Breakout Screener (YFinance)` run `51726079488` dispatched with `publish=true`:
  - `Verify yfinance pipeline`: success.
  - `Build screener site`: success.
  - `Collect and validate yfinance data`: in progress at last check; production path `/data/long-term-breakout-screener/yfinance/prod/` not yet present on `origin/gh-pages`.

## Live run failure and fix

- Run `51726079488` collected and validated a live dataset (asOfWeek `2026-12-18`, 1435 stocks, 19 indices, mapping failure rate `0.112963`, 183 retryable, 185 skipped) but failed in the parity step.
- Failure cause: `parity.py` treated weekly row-count and latest-date differences between the old Screener and new yfinance datasets as structural contract errors (718 row-count differences and 2 latest-date differences). Those are expected value/history-depth differences, not schema violations.
- Fix commit: `b0547d70f` - `Fix parity treatment of weekly history differences`; parity now validates row widths/date ordering structurally while reporting weekly history-length and latest-date differences as value diagnostics.
- Tests: Python suite 52 passed.
- Pushed to `origin/main` and dispatched rerun `51742811369` with `publish=true` using commit `b0547d70f`.
- Rerun `51742811369` completed with collection canceled while running `--retry-failed`; mapping-status commit was canceled and deployment was skipped.
- The local symbol map now has 72 additional candidate stock mappings. The project mapping loader validates all 75 stock entries and 22 index entries; the new candidates remain unverified until a normal live collection checks them.
- Run `51726079488` reported 183 retryable mappings and 185 skipped stocks. Although it generated `unresolved-mapping-report.json`, parity failed before the report/data/mapping artifact upload steps; the only retained artifact is `ltb-site`. Logs do not expose the per-company failure list. The local 72 additions therefore cannot yet be confirmed as covering those failures. Screener company-attribute HTTP 429 warnings in the logs are not yfinance mapping failures.

## Pending before Phase 6 exit

1. Review and push the local symbol-map corrections.
2. Run a normal live collection on the parity-fixed commit and retain its mapping report artifact; compare every retryable company ID against `yfinance-symbol-map.json`, adding a candidate symbol or recording why no usable Yahoo history exists.
3. Confirm `origin/gh-pages` has `/data/long-term-breakout-screener/yfinance/prod/summary.json` and related dataset files, and that the parity report and unresolved mapping report artifacts were uploaded.
4. Review any `Update yfinance mapping status [skip ci]` commit and fetch/rebase local `main` if needed.
5. Verify the deployed site defaults to Screener, exposes YFinance (OHLC) opt-in, shows mapping warnings when failure rate > 0, and displays the help panel.
6. Confirm the retry workflow remains usable with `retry_failed=true` after mappings have failed and are corrected offline.
