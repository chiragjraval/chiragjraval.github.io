# Phase 5 - Controlled production cutover

Status: In progress

## Scope

- Explicit approval received from user to run NHB data collection/publication flow (Phase 5). YFinance shared data already present; do not rerun yfinance collection.
- Validate published shared prod dataset contains approved indices.
- Run NHB collection/publication through protected workflow/manual path.
- Record checkpoint/rollback evidence and smoke-check.

## Prerequisites

- Phase 4 exit gate satisfied.
- User approval: "Go ahead with phase-5" (explicit).

## Evidence

(to be filled)

## Baseline / checkpoint

- gh-pages checkpoint: `82ce671d5cfa0e08c956baae0516deab6ff6a877`
- main at dispatch: `8bff9b22643e95b4571c4dffb48f3eb38d23244c`
- Published shared prod dataset (validated present): `asOfWeek=2026-12-24`, `generatedAt=2026-12-29T07:58:01`, `indicesIncluded=19`; required indices present (`nifty-50/500/midcap-150/smallcap-250`).
- Current published NHB prod (checkpoint): `generatedAt=2026-12-18T19:59:47.984216230Z`, 50 cities, 4 benchmarks (lastDate 2026-12-18).

## Execution

- Dispatched protected workflow `NHB Residex Data` (`nhb-residex.yml`) on `main` with `publish=true`, `test_mode=false`.
- Run: https://github.com/chiragjraval/chiragjraval.github.io/actions/runs/52550664524

## Result

- **FAILED (external NHB availability)**.
- `Verify NHB pipeline (fixture tests)`: PASS.
- `Collect and validate NHB data`: FAIL at `Collect and validate live production NHB data`.
- Error: NHB endpoint returned HTTP 503 for all 5 attempts:
  - `GET https://residex.nhbonline.org.in/ApplicationUtilities/GetState` -> HTTP 503 (5 attempts with backoff), then pipeline exited with error.
- `Deploy NHB data`: did not run.

## Safety outcome

- No NHB production artifact deployed.
- No gh-pages NHB data changed by this failed run.
- Pipeline failed visibly with no partial output.

## Rollback / next step

- No rollback needed (no publish occurred). Checkpoint remains `origin/gh-pages@82ce671d5...`.
- Re-run the same manual workflow dispatch when NHB is available; keep shared-data validation in place.

## Closeout

- Plan docs remain gitignored/untracked; not staged or committed.
- No tracked code changes in this phase. **No commit applicable.**
- Execution plan updated locally (Phase 5 status notes).

## Retry (after Playwright fix)

- Root cause of initial failures: NHB WAF/bot protection returned 503 HTML challenge to non-browser clients (urllib/requests/CI). Confirmed by PoC: Playwright+Edge browser context returned 200 JSON for GetState.
- Fix: switched live NHB transport to Playwright browser context; workflow installs Playwright+Chromium for live runs.
- Fix commit/push: `191711578` `fix(nhb-residex): use playwright browser transport for live NHB collection`
- Local live validation (non-publishing): `--live -e TEST --max-cities 2` succeeded (`cities=2, benchmarks=4, changed=true`).

## Successful production run

- Workflow run: https://github.com/chiragjraval/chiragjraval.github.io/actions/runs/52554556639
- Result: **SUCCESS** (verify PASS, collect+validate PASS, deploy PASS)
- Deployed gh-pages commit: `26c0c29f1` (NHB data path)
- Deployed manifest: `generatedAt=2026-12-29T15:42:33.104788Z`, cities=50, benchmarks=4
- Benchmarks: nifty-50 last=2026-12-24 count=1069; nifty-500 last=2026-12-24 count=1069; nifty-midcap-150 last=2026-12-24 count=1135; nifty-smallcap-250 last=2026-12-24 count=417
- Smoke checks: `https://chiragjraval.github.io/data/nhb-residex/prod/manifest.json` HTTP 200; sample city/benchmark JSON shape valid (Chakan last 2026-09-30, nifty-50 last 2026-12-24 value 25280.4).

## Final closeout

- No unrelated gh-pages paths changed by NHB deploy (scoped include-nhb-data only).
- Plan docs remain gitignored/untracked; not staged or committed.
