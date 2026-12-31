# Phase 2 — ECharts Integration Foundation

## Status
- Phase: 2
- Date: 2026-12-29
- Starting git state: clean working tree (`main@0a4c6f7b8`), Phase 1 record/docs only in ignored plans folder.

## Starting evidence
- LTB: `npm test` PASS (58/0), `npm run build` PASS (vite 7.3.8) — baseline captured in Phase 1, no code changes since.
- NHB: `npm test` PASS (11/0), `npm run build` PASS (vite 7.3.8).
- common-screener-components: `npm test` PASS (31/0).

## Approved integration approach
- Used `echarts@^6.1.0` (Apache-2.0, current 6.x at implementation time) with direct ESM tree-shaken imports (`echarts/core`, charts/components/renderers).
- No `echarts-for-react`.
- Per-app local `EChart.jsx` wrapper (React lifecycle: init/setOption/resize/dispose/event cleanup) to avoid NHB<->common alias coupling.
- Dependency ownership: each app owns its own `echarts` dependency.
- Canvas renderer default.

## Files changed (tracked)
- `apps/long-term-breakout-screener/package.json`, `package-lock.json`
- `apps/long-term-breakout-screener/src/components/charts/EChart.jsx` (new)
- `apps/long-term-breakout-screener/src/components/charts/echartsBase.js` (new)
- `apps/long-term-breakout-screener/src/utils/echartsOptions.js` (new)
- `apps/long-term-breakout-screener/src/utils/echartsOptions.test.js` (new)
- `apps/long-term-breakout-screener/src/utils/echartsBase.test.js` (new)
- `apps/nhb-residex-comparison/package.json`, `package-lock.json`
- `apps/nhb-residex-comparison/src/components/EChart.jsx` (new)
- `apps/nhb-residex-comparison/src/components/echartsBase.js` (new)
- `apps/nhb-residex-comparison/src/utils/echartsOptions.js` (new)
- `apps/nhb-residex-comparison/src/utils/echartsOptions.test.js` (new)
- `apps/nhb-residex-comparison/src/utils/echartsBase.test.js` (new)

## End-of-phase evidence
- LTB: `npm test` PASS (63 pass, 0 fail). `npm run build` PASS (vite 7.3.8, 89 modules, built 623ms).
- NHB: `npm test` PASS (15 pass, 0 fail). `npm run build` PASS (vite 7.3.8, 39 modules, built 519ms).
- common-screener-components: `npm test` PASS (31 pass, 0 fail) (unchanged).
- `node --input-type=module -e "import {echarts} from './src/components/charts/echartsBase.js'; console.log(typeof echarts.init)"` => `function`.
- Bundle size unchanged because wrapper not yet imported by rendered app paths (will be proven in Phase 3/5 migrations).

## Notes / exit gate
- Builds resolve with echarts installed; ECharts core API smoke-tested; wrapper lifecycle code added (init/setOption/resize/dispose/event cleanup).
- Browser-render smoke deferred to first actual chart mount in Phase 3 (LTB) / Phase 5 (NHB) to avoid temporary UI experiments.
- Exit gate: **PASS (foundation ready)**.
