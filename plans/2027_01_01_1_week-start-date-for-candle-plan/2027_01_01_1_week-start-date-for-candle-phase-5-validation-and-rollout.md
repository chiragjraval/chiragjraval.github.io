# Phase 5 - Validation, Deploy Readiness, and Rollout Notes

## Scope
- End-to-end validation, deploy readiness, and rollout verification.

## Local/CI-readiness evidence
- Backend: yfinance-screener-data pytest 6 passed; fixture-mode pipeline output confirmed schema v2 weekly rows include `date` + `weekStartDate` for stocks and indices.
- LTB pipeline: pytest 92 passed; shared schema v1/v2 accepted.
- LTB app: npm test 67 passed; npm run build passed.
- Headless UI: weekly chart tooltips displayed `weekStartDate` (fallback path works by code).
- Deploy workflow updated to validate shared yfinance-screener-data schemaVersion 2.

## Deploy/rollout (pending external execution)
- Run `yfinance-screener-data` workflow (PROD) to publish shared data with `weekStartDate`.
- Run/deploy LTB site as normal.
- Post-deploy smoke: confirm published weekly rows contain `weekStartDate` and LTB weekly charts show first trading day (holiday-safe) with unchanged alignment/matching.

## Exit gate
PARTIAL (local readiness PASS; post-deploy smoke pending workflow/deploy run).
