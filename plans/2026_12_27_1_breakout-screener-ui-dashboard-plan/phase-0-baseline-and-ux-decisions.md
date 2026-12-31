# Phase 0 - Baseline, inventory, and UX decisions

Date: 2026-12-27
Status: Complete (user confirmed Section 4 recommendations)

## Scope

- Phase 0 only: baseline evidence, code/data inventory, accessibility notes, and UX decision capture.
- No application behavior or source-code changes.

## Prerequisites / isolation

- Prior phase exit gates: none (Phase 0 is first). Confirmed.
- Git working tree at start: clean (`## main...origin/main`, no local changes).
- Plan docs ignored: confirmed via `git check-ignore -v plans/breakout-screener-ui-dashboard-plan/breakout-screener-ui-dashboard-execution-plan.md` -> `.gitignore:2:/plans/`.
- Phase scope kept isolated to this execution record (local, ignored).

## Baseline evidence (captured before any file changes)

Commands run from `apps/long-term-breakout-screener/`:

1. `npm test`
   - Result: PASS (57/57 tests, 0 fail). Duration ~152ms.
   - Suites cover: breakout/analysis filters, weekly grouping, chart prefs, data source utils, validators/detail client (incl. daily), chart layout/volume-candle layout, stock tooltip model, formatting/OHLC/supertrend helpers.

2. `npm run build`
   - Result: PASS (`vite v7.3.8`, 88 modules transformed).
   - Output: `build/index.html` (0.70 kB gzip 0.39), `build/assets/index-BNSuLVcJ.css` (265.85 kB / gzip 36.78 kB), `build/assets/index-BgvpCoIT.js` (291.75 kB / gzip 89.51 kB). Built in 869ms.

## Current UI/code inventory

### Entry/state (`src/App.jsx`)
- Owns `activeTab` (`this-week` default), `activeDataSourceId` (persisted, toggle only when `ltbShowSourceToggle`), `priceScaleMode` (persisted `fdl.ltb.priceScaleMode`, default log), `sharedFilters` (persisted via `utils/breakoutFilters`), and load `state` (`loading|ready|error`).
- Loads `summary` + `breakouts` in parallel via `createLtbDataClient(activeDataSource.baseUrl)`; aborts on source change/unmount; clears detail cache on source change/unmount.
- Renders `AppHeader` (always) + tabpanel (`ltb-panel-${activeTab}`) with the active tab component. Loading/error states shown below header.
- Passes shared props down: `summary`, `breakouts`, `dataClient`, `priceScaleMode`, `sharedFilters`.

### Header/controls (`components/AppHeader.jsx`, `components/SharedFilterPanel.jsx`)
- Header is a large page heading: eyebrow "Stock Screeners", `h1` "Long-Term Breakout Screener", long intro paragraph, metadata row (as-of/refreshed/benchmark/source badge), mapping-failure warning (role=status), expandable `<details>` "About data sources, adjustments and mapping" (4 items from `LTB_DATA_HELP_ITEMS`), optional data-source segmented control, shared controls slot, then tab bar (`role=tablist`, buttons with `role=tab`, `aria-selected`, `aria-controls`).
- Tabs render only when summary is ready (`TABS`: Weekly Breakouts / Breakout Analysis / Stocks / Indices). Tabs are inside the header block (so they appear after intro/meta/help/controls).
- `SharedFilterPanel`: preset pills + Custom badge, 4 filter cards (Type, Breakout Duration + min-weeks slider, Momentum + slider, Fundamentals + slider), footer with Price scale segmented control (Logarithmic/Linear, `aria-pressed`) and "Reset shared filters" button. Uses `RangePills`/`ThresholdSlider` from common-screener. All controls labeled (ids via `useId`).

### Four-tab flows / selectable entities

1. **Weekly Breakouts (`ThisWeekTab.jsx`)** - week selector (recent 12 pills + earlier-weeks select) drives rows; `buildWeekRows` over shared-filtered breakouts; `WeeklyBreakoutGrid` (ExpandableGrid) with row expansion -> `StockDetailLoader`; data-quality note when present.
2. **Breakout Analysis (`BreakoutAnalysisTab.jsx`)** - local `FilterPanel` combined with shared filters; analysis charts + matching-breakouts ExpandableGrid; benchmark detail loaded separately; row expansion -> `StockDetailLoader`.
3. **Stocks (`StocksTab.jsx`)** - search (name/code) filters summary rows; ExpandableGrid; row expansion -> `StockDetailLoader`.
4. **Indices (`IndicesTab.jsx`)** - index rows (no search control); ExpandableGrid; row expansion -> `IndexDetailLoader`.

### Detail loading/error states
- `StockDetailLoader` / `IndexDetailLoader`: peek cache -> load with abort; states loading/error(retry)/ready. Missing detail file/client surfaced as error.
- `BreakoutAnalysisTab` benchmark load: missing/unavailable handled non-blockingly.
- `App.jsx`: top-level loading/error with retry.

### Charts / synchronization / tooltip behavior
- Stock detail: `SyncedChartGroup` (zoomable, shared active date/crosshair) + one `StockCombinedTooltip` over `StockPriceVolumeMomentumChart` + `FundamentalsChart`. Tooltip shows weekly/daily OHLC, visible indicators, momentum, quarterly fundamentals, breakout matches.
- Index detail: `SyncedChartGroup` + one `IndexTooltip` over `IndexPriceMomentumChart` only (line price + momentum; no fundamentals/volume).
- Stock price pane supports close line or OHLC/volume-candles when OHLC complete; volume + momentum panes. Index chart is line-only. Entry/exit markers at price points; exit label uses `Total/OPEN + signed %` (`formatExitLabel`) positioned near marker (can overlap) — confirms UI-09 issue.
- `StockChartControls`: Duration/Style segmented text buttons + indicator checkboxes (not icon-only). Daily/style disabled when unavailable.
- `SyncedChartGroup` (common-screener): one context-driven active date/pointer/domain and one tooltip renderer anchored to pointer/active ratio; no built-in multi-tooltip support (Phase 6 adaptation needed).

### Current list/detail pattern
- All 4 tabs use full-width `ExpandableGrid` with inline row expansion for details. No persistent left watchlist + right detail workspace.
- `ExpandableGrid`: sortable header buttons, expand/collapse button per row (`aria-expanded`, descriptive `aria-label`), empty-row message.

## Data shape verification (repo test data)

Inspected: `public/ltb-data/test/summary.json` and detail files under `public/ltb-data/test/details/indices|stocks` (yfinance/test index schemas match).

- Summary keys: `schemaVersion, generatedAt, asOfWeek, weeklyDates, benchmark, totalStocks, totalIndices, dataQuality, stocks, indices`.
- Stock summary fields available for watchlist columns (no pipeline change): `companyName/companyCode/screenerCompanyLink`, `marketCap`, `peRatio`, `latestDate`, `latestPrice`, `latestMomentumScore`, `latestFundamentalsScore`, `isLongTermBreakoutThisWeek`, `thisWeekBreakouts[]`, `longTermBreakoutCount`, `openTradeCount`, `dataQualityWarnings`, `detailFile`, ids.
- Index summary fields available: `name/indexId`, `latestDate`, `latestPrice`, `latestMomentumScore`, `isBreakoutThisWeek`, `breakoutCount`, `detailFile`, ids/link.
- Index detail weekly schema (both test datasets): columnar `date,price,ema50,momentumScore` (close-only). **No OHLC index rows in bundled test data.**
- Stock detail weekly schema (sample): `date,price,ema50,volume,volumeEma50,momentumScore` (no OHLC in sampled test file; code supports OHLC when present).
- Implication for UI-07/Phase 4: candlestick mode must be driven by OHLC presence detection; close-only fallback must remain. Because repo test data lacks OHLC index fixtures, Phase 4 should add deterministic fixture coverage (unit/component-level) rather than relying only on bundled data.

## Accessibility / keyboard/focus notes (baseline)

- Positive: semantic tab roles/aria, labeled controls, segmented controls `aria-pressed`, loading status role, mapping warning `role=status` + `aria-live`, ExpandableGrid sort/expand buttons with `aria-expanded`/labels, chart `aria-label`, disabled control reasons exposed.
- Risks to track: tabs lack arrow-key roving behavior; ExpandableGrid is expand-only (no row selection state); UI-10 icon controls need accessible names + focus/hover text; dual tooltips/overlayed charts need keyboard-safe behavior; dense layout must preserve visible focus/contrast.
- Preserve: tab activation, filter inputs/selects/buttons, grid sort/expand buttons, chart zoom controls, retry buttons, links.

## Baseline observations (desktop/narrow; code-based)

Environment note: CLI session (no browser screenshot tool available). Observations are code-based; no live browser screenshots captured.

- **Desktop (expected):** large header (eyebrow + h1 + intro) consumes significant initial viewport before metadata/help/controls/tabs. Shared filter cards stack in header flow; tabs appear after controls (can be below fold). Each tab renders a full-width table with inline expanded detail below selected row.
- **Narrow (expected):** header/filter cards wrap; table/detail charts become dense; tabs remain below intro/controls.
- **Navigation/scroll:** initial view dominated by identity/explanatory copy/filters; detail is inline within table (not a persistent side workspace).

## UX decisions (confirmed by user, 2026-12-27)

User confirmation: "confirm as-is" for Section 4 recommendations.

| Decision | Status | Notes |
|---|---|---|
| D1 Width interpretation (1:2.5:1.5 grid fractions) | Confirmed | 20/50/30 of full dashboard width; detail workspace 80% split 62.5/37.5 internally; CSS grid fractions, no hard-coded viewport %. |
| D2 Compact header + disclosure for verbose copy | Confirmed | Compact identity + freshness/status; verbose methodology/data-source explanation in disclosure/help; actionable mapping/data warnings/errors stay visible. |
| D3 Compact toolbar + “More filters” overflow | Confirmed | Source + price scale + primary filters in one desktop toolbar; overflow to clearly labeled “More filters” disclosure/popover if needed; preserve reset/filter persistence. |
| D4 Watchlist selection + small-screen list/detail behavior | Confirmed | Selectable keyboard-operable list with visible selected row; desktop list beside details. Small-screen default: stacked list/detail with explicit “Back to list”/jump-to-list affordance (or equivalent explicit navigation), no unusably narrow detail panel. |
| D5 Icon controls with accessible names/tooltips/text-accessible path | Confirmed | Icon buttons only where recognizable; accessible names + hover/focus tooltips; selected state visible; every action remains text-accessible. |
| D6 Dual column tooltips with shared date/crosshair | Confirmed | One synchronized active date/crosshair; separate tooltip panels anchored to price/volume and fundamentals/momentum columns; index-only view shows only relevant index tooltip. |
| D7 No fabricated data; explicit missing/unsupported states | Confirmed | No fabricated index OHLC/fundamentals; distinguish missing/unsupported vs loading/error. |

## Changed files

- `plans/breakout-screener-ui-dashboard-plan/phase-0-baseline-and-ux-decisions.md` (local ignored plan record only; no app/source changes)

## Validation

- Baseline `npm test`: PASS (57/57).
- Baseline `npm run build`: PASS.
- No application code changed; no regression risk introduced.

## Exit gate

- [x] Baseline test/build results and representative views are recorded (code-based observations; no browser screenshots in CLI).
- [x] Source data shape and current component boundaries understood well enough to avoid inventing data.
- [x] Width interpretation, small-screen list/detail behavior, filter overflow treatment, and icon-control accessibility treatment are recorded as agreed decisions (user confirmed as-is, 2026-12-27).
- [x] No application behavior has been changed in this phase.

## Closeout

- Plan/phase docs remain local and uncommitted (ignored by `.gitignore` `/plans/`).
- Phase commit/push: N/A (no tracked implementation/config/doc changes; baseline/decision-only phase). No empty commit created.
- Main plan checklist/progress log updated locally (not committed).
