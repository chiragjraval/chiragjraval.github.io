# Phase 3 - Archive Java pipeline and promote Python strategy path

Date: 2026-12-28
Status: Complete (code committed/pushed)

## Phase-start evidence
- Prior exit gate (Phase 2) passed: 92 python tests in promoted pipeline, shared pipeline tests passing.
- Worktree clean before phase.

## What changed
- Moved Java pipeline from `pipelines/long-term-breakout-screener/` to `pipelines/long-term-breakout-screener-archive/` (git mv).
- Promoted Python pipeline from `pipelines/long-term-breakout-screener-yfinance/` to `pipelines/long-term-breakout-screener/` (git mv).
- Copied `config/indices.json` into canonical Python pipeline; kept archive copy.
- Updated promoted Python config/path refs (pipeline root, archive fixture dir, canonical output root) and fixed test fixture path.
- Updated shared-data config fixture path to archive.
- Updated root `pom.xml` to reference archive module.
- Replaced Java workflow with manual-only archived verification workflow (no schedule/publish).
- Updated yfinance workflow path filters/working dirs to canonical pipeline path.

## Evidence (end)
- Promoted Python pipeline: `92 passed`.
- Shared data pipeline: `6 passed`.
- Archived Java tests: `mvn -B -pl pipelines/common-screener-components,pipelines/long-term-breakout-screener-archive -am test` BUILD SUCCESS (63 tests).

## Risks/limitations
- Existing yfinance workflow still publishes to legacy `data/long-term-breakout-screener/yfinance/prod` until Phase 4.
- Some doc references to old yfinance path remain (docs updated later).

## Exit gate
- [x] Java source preserved in archive and not an active scheduled/manual publisher.
- [x] Python strategy exists/tests at canonical path.
- [x] Known path refs/build commands updated for moved pipelines.
