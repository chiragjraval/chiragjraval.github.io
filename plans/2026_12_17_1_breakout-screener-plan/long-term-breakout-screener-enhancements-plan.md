# Long-Term Breakout Screener — Next Enhancements Plan

Status: Approved for phased implementation  
Scope: Long-Term Breakout Screener app, pipeline, workflow, and LTB docs  
Implementation order: Follow the phases below in order.

## Approved Decisions

1. **Schedule:** Keep the existing Friday 21:00 IST schedule (`30 15 * * 5` UTC). Add an `asOfWeek` freshness warning. Do not change `WeekDates`.
2. **Deduplication:** Keep only one breakout when multiple past peaks break on the same day at the same price. Retain the oldest peak.
3. **CAGR:** Remove both average CAGR and per-trade CAGR.
4. **Shared filters:** Breakout type, duration, momentum score, and fundamentals score are shared across every tab. Defaults are ATH + Long-Term with the duration slider at 50 weeks.
5. **Stocks/Indices lists:** Keep the entity directory lists complete; apply shared filters to expanded detail charts, tooltips, and tables.
6. **Shared controls panel:** Place the shared controls above the tab bar, in a panel that also contains the price-scale selector. Persist selections across tabs and reloads.

---

## Shared Filter Model

### State

```js
{
  athFilter: 'ath',          // 'all' | 'ath' | 'non-ath'
  termFilter: 'long-term',   // 'all' | 'long-term' | 'short-term'
  minWeeks: 50,
  minMomentum: 0,
  minFundamentals: 0,
}
```

- `minMomentum = 0` and `minFundamentals = 0` mean “no score filter”.
- `athFilter = 'all'` and `termFilter = 'all'` mean no restriction in that dimension.
- The type pills are presented as one group: `All`, `ATH`, `Non-ATH`, `Long-Term`, `Short-Term`.

### Logical invariants

The duration slider and term filter must always remain consistent:

| `termFilter` | Required `minWeeks` |
|---|---|
| `all` | `1` (no duration restriction) |
| `long-term` | `>= 50` |
| `short-term` | `1..49` |

Rules:

- **Default:** `athFilter='ath'`, `termFilter='long-term'`, `minWeeks=50`, scores `0`.
- **Selecting `All`:** clears ATH and term restrictions and resets `minWeeks` to `1`. Momentum and fundamentals thresholds remain unchanged.
- **Selecting `ATH` / `Non-ATH`:** updates only `athFilter`; duration and term are unchanged.
- **Selecting `Long-Term`:** if `minWeeks < 50`, set it to `50`.
- **Selecting `Short-Term`:** if `minWeeks >= 50`, set it to `49`.
- **Changing `minWeeks`:**
  - value `< 50` switches `termFilter` to `short-term`;
  - value `>= 50` switches `termFilter` to `long-term`;
  - this applies even when `termFilter` was `all`, so moving the slider exits `All`.
- **`All` cannot coexist with a custom duration.** Once the slider is changed, the term filter becomes Long-Term or Short-Term.
- **Reset shared filters:** returns all five values to the defaults above.

### Matching rules

- Duration: event `weeksToBreak >= minWeeks` when `minWeeks > 1`.
- Momentum: when `minMomentum > 0`, require a finite `momentumScore >= minMomentum`.
- Fundamentals: when `minFundamentals > 0`, require a finite `fundamentalsScore >= minFundamentals`; events without fundamentals (including index events) are excluded.
- ATH: `athFilter='ath'` requires `isAth === true`; `non-ath` requires `isAth !== true`.
- Term: `long-term` requires `isLongTerm === true`; `short-term` requires `isLongTerm !== true`.

---

## Phase 1 — Workflow freshness and documentation

### Goal
Keep the existing Friday 21:00 IST workflow timing and warn when published weekly data is stale.

### Changes
- Keep `.github/workflows/long-term-breakout-screener.yml` at `30 15 * * 5` (Friday 21:00 IST).
- Keep LTB schedule references in:
  - `docs/deployment.md`
  - `docs/adding-apps-and-data.md`
- Add a freshness warning when `asOfWeek` is earlier than the expected Friday cutoff. Keep it non-blocking initially to accommodate market holidays.
- Leave `WeekDates` unchanged.

### Acceptance
- Workflow configuration and docs show Friday 21:00 IST.
- A scheduled/manual refresh reports `asOfWeek` equal to the latest published Friday weekly candle.
- No unrelated NHB schedule changes.

---

## Phase 2 — Pipeline data contract and analysis fixes

### Goal
Correct deduplication, remove all CAGR fields, add index Screener links, and update the JSON contract.

### Changes

#### 2.1 Deduplicate same-day breakouts
- In `PeakBreakoutAnalyzer.analyze`, deduplicate per entity by `breakoutDate` + `entryPrice`.
- Keep the oldest peak using:
  1. largest `weeksToBreak`,
  2. earliest `peakDate`,
  3. lexicographically smallest `eventId`.
- Keep the `peaks` list unchanged; only deduplicate the breakout event list.

#### 2.2 Remove CAGR
- Remove CAGR calculation from `PeakBreakoutAnalyzer`.
- Remove `cagrPct` from:
  - `SummaryBreakoutEvent`
  - `BreakoutEvent`
  - `AnalysisBreakoutEvent`
  - assembler/serialization
  - validator checks
  - Java tests and fixtures
- Bump `schemaVersion` from `2` to `3`.
- Update schema checks in:
  - `.github/workflows/long-term-breakout-screener.yml`
  - `.github/workflows/deploy.yml`
  - Java output/validator tests

#### 2.3 Add index Screener links
- Add `screenerCompanyLink` to `IndexSummary` and `IndexDetailEntity`.
- Populate from `IndexDefinition.refererUrl()`.
- Require non-blank link and matching summary/detail links in `DatasetValidator`.
- Update fixture and validator tests.

### Acceptance
- A stock/index with multiple peaks breaking on the same date/price produces one breakout.
- No `cagrPct` or average CAGR exists in pipeline models, JSON, validators, or tests.
- Every index summary/detail includes a valid Screener link.
- All Java tests pass.

---

## Phase 3 — Shared filter state and shared controls panel

### Goal
Create one shared filter model and panel above the tabs, and remove duplicate local filter state.

### Changes

#### 3.1 Shared filter utilities
- Add/centralize helpers in `src/utils/breakoutFilters.js` for:
  - default shared filters,
  - reading/writing persisted shared filters,
  - normalizing the `All` / ATH / term / duration invariants,
  - applying shared filters to breakout events,
  - resolving term/duration changes in both directions.
- Extend `filterBreakouts` to support `termFilter`, `minWeeks`, `minMomentum`, and `minFundamentals` from the shared state.

#### 3.2 App state and persistence
- Lift shared filter state into `App`.
- Persist it to `localStorage` alongside `priceScaleMode`.
- Keep selections when switching tabs.

#### 3.3 Shared controls panel
- Create a panel above the tab bar containing:
  - Price scale: Logarithmic / Linear
  - Breakout filters: All / ATH / Non-ATH / Long-Term / Short-Term
  - Minimum breakout duration slider
  - Minimum momentum score slider
  - Minimum fundamentals score slider
- Move the existing standalone price-scale control into this panel.
- Provide a shared-filter reset action that restores the approved defaults.

#### 3.4 Remove local duplicates
- Remove local `selectedFilters` from `ThisWeekTab`.
- Remove local ATH, minimum duration, minimum momentum, and minimum fundamentals controls from `FilterPanel`.
- Keep only analysis-specific filters in `FilterPanel`: breakout year and custom date range.
- Ensure `FilterPanel` reset no longer silently conflicts with shared filters.

### Acceptance
- Defaults show ATH + Long-Term + 50 weeks.
- Changing the duration slider updates Long-Term/Short-Term correctly, including from `All`.
- Selecting `All` resets ATH/term/duration consistently.
- Shared values persist across tabs and page reloads.
- Price scale and shared filters co-exist in the panel above tabs.
- Unit tests cover all filter invariants.

---

## Phase 4 — Apply shared filters everywhere

### Goal
Apply the shared filter criteria consistently to all tables, charts, tooltips, and detail views.

### Changes

#### 4.1 Weekly Breakouts
- Filter breakout events before building rows.
- Recompute recent-week counts, earlier-week counts, and `stocksWithBreakoutsInWeek` from filtered events.
- Pass filtered events to the detail panel.

#### 4.2 Breakout Analysis
- Apply shared filters plus local year/date filters.
- Summary cards and matching rows use the combined result.
- Pass the full active filter set to expanded stock details.

#### 4.3 Stocks and Indices
- Keep entity lists complete.
- Pass shared filters to `StockDetailLoader` and `IndexDetailLoader`.
- Filter “Breakouts this week” lists and expanded detail views.

#### 4.4 Charts and detail tables
- Add a `breakouts` prop to both chart components instead of reading `detail.breakouts` directly.
- Use filtered breakouts for chart markers, exit markers, and tooltips.
- Use filtered breakouts for detail tables.
- Where practical, filter broken-peak connector lines to visible breakout events; keep unbroken peaks as context.

### Acceptance
- Every screen shows only events matching the shared filters.
- Weekly counts and tables agree.
- Detail charts and tables match the filters active on the screen that opened them.
- Index events are excluded when `minFundamentals > 0`.

---

## Phase 5 — Screener links across the UI

### Goal
Provide consistent Screener links in every tab for stocks and indices.

### Changes
- Add stock links in:
  - `StocksTab`
  - `BreakoutAnalysisTab`
  - existing `WeeklyBreakoutGrid` and `StockDetailPanel`
- Add index links in:
  - `IndicesTab`
  - `IndexDetailPanel`
- Use the existing `ltb-company-link` styling and safe external-link attributes.

### Acceptance
- Stock names link to Screener from Weekly, Analysis, Stocks, and stock detail views.
- Index names link to Screener from Indices and index detail views.
- Links use the values from summary/detail JSON.

---

## Phase 6 — Verification and rollout

### Automated verification
- Java:
  - `mvn -B -pl pipelines/common-screener-components,pipelines/long-term-breakout-screener -am test`
- Frontend:
  - `npm test`
  - `npm run build`

### Manual verification
- Confirm no duplicate `(breakoutDate, entryPrice)` pairs per entity.
- Confirm no CAGR appears in UI or JSON.
- Confirm schema version 3 is accepted by workflow and deploy checks.
- Confirm default filters: ATH + Long-Term + 50 weeks.
- Exercise all filter transitions:
  - All → slider below 50 → Short-Term
  - All → slider at/above 50 → Long-Term
  - Short-Term → Long-Term and back
  - ATH / Non-ATH combinations
  - Momentum/fundamentals thresholds, including index behavior
- Confirm shared filters remain selected across all tabs and after reload.
- Confirm price scale and filters share the same panel above tabs.
- Confirm stock/index links work in every tab.
- Run a production refresh after the schedule change and verify:
  - `asOfWeek` equals the expected Friday,
  - `schemaVersion` is `3`,
  - summary/detail links are present,
  - deduplication is reflected in counts and tables.
