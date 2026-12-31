# Phase 4 - Consumer compatibility and Java pipeline retirement

Status: In progress

## Scope

- Verify NHB app compatibility against Python-produced fixture output.
- Retire Java NHB module from active build/workflow paths; preserve code in non-active archive if consistent.
- Update active references/docs.

## Prerequisites

- Phase 3 exit gate satisfied.
- No unrelated worktree changes.

## Baseline evidence (start)

- NHB app tests: 11 passed (Phase 0). Build passes.
- Python fixture output is semantically identical to Java baseline for city/benchmark payloads.
- Root pom currently references missing modules (`common-screener-components`, `long-term-breakout-screener-archive`) causing Maven reactor failure; NHB module is a separate module under `pipelines/nhb-residex` (not in root pom module list based on earlier root pom read? to confirm).

## Evidence

(to be filled)
## End evidence

- NHB app: `npm test` PASS (11/11), `npm run build` PASS.
- NHB Python tests: 11 passed. Shared regression previously green (no shared code changed).
- Java NHB code archived to `pipelines/nhb-residex-java-archive/` (non-active). `pipelines/nhb-residex/` retains Python pipeline + sample-data.
- Root `pom.xml` removed stale/missing Java module references (including retired NHB module).
- Active reference scan: remaining Java-path mentions only in historical `.github/modernize/nhb-residex-data/nhb-residex-data-fetcher-plan.md`; no active workflow/build/test command references.
- Docs updated: `README.md`, `docs/architecture.md`, `data/nhb-residex/README.md`.

## Observations / limitations

- Frontend `apps/common-screener-components` references in docs/code are unrelated to retired Java pipeline module of same name.
- Historical modernize plan left unchanged (not active).
- No production data changed.

## Exit-gate assessment

- NHB app tests/build pass against existing contract; Python output is semantically compatible.
- Python is sole active NHB publisher; Java is archived and not referenced by workflows.
- No gh-pages/production data changes.

## Closeout

- Plan docs remain gitignored/untracked; not staged or committed.
- Tracked phase changes committed and pushed: `8bff9b226` (`refactor(nhb-residex): retire java module and update active docs`).
- Execution plan updated locally (Phase 4 checklist/status).
- Confirmed no unintended staged/uncommitted changes after push.
