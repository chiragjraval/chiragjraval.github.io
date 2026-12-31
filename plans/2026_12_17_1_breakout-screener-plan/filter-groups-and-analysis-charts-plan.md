# Filter Groups, Chart Ranges, and Analysis Charts — Checklist Plan

Status: Draft for review  
Scope: Long-Term Breakout Screener frontend only  
Related app: `apps/long-term-breakout-screener`  
Related shared UI: `apps/common-screener-components`

This document is a checklist-style implementation plan. No code changes are implied until the choices at the end are confirmed.

---

## 1. Goals

1. Replace the single mixed shared-filter pill group with four clearly grouped filter sections:
   - Type
   - Breakout duration
   - Momentum
   - Fundamentals
2. Add top-level filter presets:
   - `All`
   - `Chirag's Screener`
   - `Chirag's Filter`
3. Arrange filter groups side-by-side on desktop and stack cleanly on smaller screens.
4. Add chart range shortcuts (`1Y`, `3Y`, `5Y`, `10Y`, `All`) to company/index expanded chart views while keeping the current dual-handle range slider.
5. Combine the Breakout Analysis year pills and custom date range in one compact row.
6. Replace the four Breakout Analysis summary cards with year-by-year charts.
7. Add an “Open trades by week” chart so parallel position load can be estimated for portfolio construction.

---

## 2. Current State Summary

### Shared filters

- `src/components/SharedFilterPanel.jsx`
  - One mixed pill group: `All`, `ATH`, `Non-ATH`, `Long-Term`, `Short-Term`.
  - Three sliders: duration, momentum, fundamentals.
- `src/utils/breakoutFilters.js`
  - Canonical shared filter state:
    ```js
    {
      athFilter,       // 'all' | 'ath' | 'non-ath'
      termFilter,      // 'all' | 'long-term' | 'short-term'
      minWeeks,
      minMomentum,
      minFundamentals,
    }
    ```
  - Current defaults: ATH + Long-Term + 50 weeks + momentum 90 + fundamentals 60.
  - No named presets yet.

### Detail charts

- `StockDetailPanel.jsx` and `IndexDetailPanel.jsx` use `SyncedChartGroup`.
- `SyncedChartGroup` already provides:
  - Synced chart domain.
  - Dual-handle custom range slider.
  - `Reset range`.
- There are no quick range shortcuts such as `1Y`, `3Y`, `5Y`, `10Y`, `All`.

### Breakout Analysis

- `FilterPanel.jsx` shows year pills and custom date range as separate stacked sections.
- `ResultsSummary.jsx` shows four summary cards:
  - Matching breakouts
  - ATH breakouts
  - Average return
  - Win rate
- No year-by-year charts or weekly open-trade concurrency chart exists.

---

## 3. Recommended High-Level Decisions

| Topic | Recommendation |
|---|---|
| Desktop filter layout | Preset row on top; four group cards in a responsive grid: 4 columns on wide desktop, 2 on tablet, 1 on mobile |
| Preset storage | Store canonical filter values only; derive the active preset by exact match |
| Custom state | Show `Custom` when current filters do not match any named preset |
| Default preset | `Chirag's Screener` |
| `Chirag's Screener` scores | Relax momentum/fundamentals to `0` so it means only ATH + Long-Term |
| `Chirag's Filter` scores | Momentum `>= 90`, Fundamentals `>= 70` |
| Detail chart ranges | Add quick pills inside `SyncedChartGroup`; keep existing dual slider as the custom editor |
| Default detail chart range | Last 5 years, or the full available history when the entity has less than 5 years of data |
| Price-chart peaks | Breakout markers follow shared filters; peak horizontal lines always remain visible |
| Analysis date filter | Keep year pills and put compact date inputs in the same row; do not replace with a slider initially |
| Analysis charts | Four aligned charts using one shared time axis: yearly breakouts/ATH, yearly average return vs NIFTY 500, yearly win rate, and weekly open trades |
| Benchmark line | Load the NIFTY 500 benchmark index detail and compute calendar-year returns from its weekly closes |
| Open-trade definition | Count a trade as open from its breakout week through its exit week, inclusive |
| Tables | Detail tables remain filtered by shared filters; chart range does not filter tables |

---

# Part 1 — Grouped Shared Filters and Presets

## 1.1 Proposed Filter State

Keep the existing canonical state shape to avoid backend changes and unnecessary data migration:

```js
{
  athFilter: 'ath',
  termFilter: 'long-term',
  minWeeks: 50,
  minMomentum: 0,
  minFundamentals: 0,
}
```

These defaults match the `Chirag's Screener` preset. Named presets are actions derived from this state, not a separate stored field.

## 1.2 Preset Definitions

| Preset | Type | Duration | Momentum | Fundamentals |
|---|---|---|---|---|
| `All` | All | All | All (`0`) | All (`0`) |
| `Chirag's Screener` | ATH | Long-Term, 50w minimum | All (`0`) | All (`0`) |
| `Chirag's Filter` | ATH | Long-Term, 50w minimum | High (`>= 90`) | Medium (`>= 70`) |

Rules:

- First load with no persisted filter state uses `Chirag's Screener`.
- `Reset shared filters` returns to `Chirag's Screener`.
- Clicking a preset replaces all five shared filter values at once.
- After any manual change, derive the active preset by exact comparison.
- If no preset matches, display a `Custom` badge/state.
- Persisted filters remain canonical JSON and continue to load through `readSharedFilters`.
- Existing persisted state that does not match a preset becomes `Custom`.

## 1.3 Group Definitions and Transitions

### Type

Options:

- `All`
- `ATH`
- `Non-ATH`

Behavior:

- `All`: `athFilter = 'all'`
- `ATH`: `athFilter = 'ath'`
- `Non-ATH`: `athFilter = 'non-ath'`
- This group does not affect duration, momentum, or fundamentals.

### Breakout Duration

Options:

- `All`
- `Long-Term` (`>= 50` weeks)
- `Short-Term` (`< 50` weeks)
- Custom slider (`1 .. maxWeeks`)

Behavior:

- `All`: `termFilter = 'all'`, `minWeeks = 1`
- `Long-Term`: `termFilter = 'long-term'`, raise `minWeeks` to at least `50`
- `Short-Term`: `termFilter = 'short-term'`, lower `minWeeks` to at most `49`
- Slider movement:
  - `>= 50` selects Long-Term.
  - `< 50` selects Short-Term.
- Active pill:
  - `termFilter = 'all'` → `All`
  - `termFilter = 'long-term'` → `Long-Term`
  - `termFilter = 'short-term'` → `Short-Term`

### Momentum

Options:

- `All` (`0`)
- `Medium` (`>= 70`)
- `High` (`>= 90`)
- Custom slider (`0 .. 100`)

Behavior:

- `All`: `minMomentum = 0`
- `Medium`: `minMomentum = 70`
- `High`: `minMomentum = 90`
- Slider shows the exact threshold.
- Active pill derivation:
  - `0` → All
  - `1..69` → Custom
  - `70..89` → Medium
  - `>= 90` → High

### Fundamentals

Options:

- `All` (`0`)
- `Medium` (`>= 70`)
- `High` (`>= 90`)
- Custom slider (`0 .. 100`)

Behavior:

- Same transitions and active-pill derivation as Momentum.
- Events without fundamentals, including index events, are excluded when threshold is above `0`.

## 1.4 Desktop Mockup — Shared Filter Panel

```text
┌─ Presets ───────────────────────────────────────────────────────────────────────┐
│  (All)   [Chirag's Screener*]   (Chirag's Filter)                              │
├───────────────────────┬─────────────────────────┬────────────────────────┬──────┤
│ TYPE                  │ BREAKOUT DURATION       │ MOMENTUM               │ FUN… │
│                       │                         │                        │      │
│ [All] [ATH] [Non-ATH] │ [All] [Long] [Short]    │ [All] [Med ≥70] [High] │ [All]│
│                       │ 50 weeks                │ 0                      │ 0    │
│                       │ [─────●──────────]      │ [●───────────────]     │ [●───]│
├───────────────────────┴─────────────────────────┴────────────────────────┴──────┤
│ Price scale: [Log] [Linear]                              [Reset shared filters] │
└─────────────────────────────────────────────────────────────────────────────────┘
```

Notes:

- `*` marks the default preset, `Chirag's Screener`: ATH + Long-Term 50 weeks + Momentum `0` + Fundamentals `0`.
- The fourth column is Fundamentals and should use the full label, not `FUN…`; the mockup is width-limited.
- Use four group cards on wide desktop.
- Use two columns on tablet.
- Use one column below roughly `720px`.
- Length labels and slider values must stay visible when pills wrap.

## 1.5 Mobile Mockup

```text
┌─ Presets ──────────────────────────────┐
│ [All] [Chirag's Screener*]             │
│ [Chirag's Filter]                      │
├────────────────────────────────────────┤
│ TYPE                                   │
│ [All] [ATH] [Non-ATH]                  │
├────────────────────────────────────────┤
│ BREAKOUT DURATION                      │
│ [All] [Long-Term] [Short-Term]         │
│ 50 weeks                               │
│ [──────●───────────────]               │
├────────────────────────────────────────┤
│ MOMENTUM                               │
│ [All] [Med ≥70] [High ≥90]             │
│ 0                                      │
│ [●─────────────────────]               │
├────────────────────────────────────────┤
│ FUNDAMENTALS                           │
│ [All] [Med ≥70] [High ≥90]             │
│ 0                                      │
│ [●─────────────────────]               │
└────────────────────────────────────────┘
```

## 1.6 Implementation Checklist

- [ ] Add preset constants and helper functions in `src/utils/breakoutFilters.js`:
  - [ ] `DEFAULT_SHARED_FILTERS` set to `Chirag's Screener`.
  - [ ] `SHARED_FILTER_PRESETS` with the three preset definitions.
  - [ ] `matchSharedFilterPreset(filters)` for exact preset matching.
  - [ ] `applySharedFilterPreset(filters, presetId)`.
  - [ ] `getSharedFilterGroupState(filters)` for active group pills and custom labels.
  - [ ] Helpers for momentum/fundamentals preset transitions.
- [ ] Preserve existing duration invariants and update tests.
- [ ] Refactor `SharedFilterPanel.jsx`:
  - [ ] Add preset row above group cards.
  - [ ] Split controls into Type, Duration, Momentum, Fundamentals cards.
  - [ ] Add group-level `All` / `Medium` / `High` shortcuts.
  - [ ] Keep sliders visible as the custom editor.
  - [ ] Add active preset/custom indicator.
  - [ ] Move price scale and Reset to a compact footer or header row.
- [ ] Add or update CSS in `src/App.css`:
  - [ ] Responsive four-card grid.
  - [ ] Preset row wrapping.
  - [ ] Group heading and helper text styles.
  - [ ] Ensure sliders and long labels do not overflow.
- [ ] Update persistence tests:
  - [ ] Legacy state still normalizes.
  - [ ] Preset exact matching works after reload.
  - [ ] Manual changes switch the panel to `Custom`.
- [ ] Confirm shared filters still apply across Weekly, Analysis, Stocks, and Indices tabs.

---

# Part 2 — Company/Index Expanded Chart Range Controls

## 2.1 Current Behavior

`SyncedChartGroup` currently owns:

- Visible start/end indices.
- Chart date range summary.
- Dual-handle custom slider.
- Reset range.

This component is reused by both stock and index detail panels, so adding quick ranges there gives both views the same behavior.

## 2.2 Proposed Range Control

Add quick range pills:

- `1Y`
- `3Y`
- `5Y`
- `10Y`
- `All`

Keep the current dual-handle slider and `Reset range`.

Mockup:

```text
┌─ Chart range ──────────────────────────────────────────────────────────────────┐
│ [1Y] [3Y] [5Y*] [10Y] [All]  Dec 2022 – Dec 2026         [Custom] [Reset]     │
│                                                                               │
│ ─────────────●════════════════════════════════════════════●───────────────     │
│  Jan 2018                         Jan 2023                        Dec 2026     │
└───────────────────────────────────────────────────────────────────────────────┘
```

`*` indicates the default selection: `5Y` when at least 5 years are available; otherwise the full available history is used.

Expanded company mockup:

```text
┌─ ABC Industries · ABC ────────────────────────────────────────────────────────┐
│ Active filters: ATH · Long-Term 50w · Momentum All · Fundamentals All        │
│                                                                               │
│ Chart range: [1Y] [3Y] [5Y*] [10Y] [All]  5Y  [Reset range]                   │
│ ───────────────●════════════════════════════════════════════●────────────     │
│                                                                               │
│ Price / Volume / Momentum chart (peak lines always visible)                   │
│ Fundamentals chart                                                            │
│ Past breakouts table                                                          │
└───────────────────────────────────────────────────────────────────────────────┘
```

## 2.3 Behavior Details

- Use calendar-year cutoffs based on the latest weekly date, not a fixed point count.
- For `1Y`, find the first weekly date on or after `latestDate - 1 calendar year`.
- Keep at least two data points where possible.
- **Default range on expand:**
  - Use the last 5 years (`5Y`) when the entity has at least 5 years of history.
  - If the entity has less than 5 years of history, use the full available date range.
  - Equivalent rule: default visible range = `min(5 years, full available history)`.
- If the available history is shorter than a requested quick-range span:
  - Recommended: disable that pill with a tooltip such as “Only 7.2 years available.”
  - `All` is always enabled.
- Changing the slider after a quick range sets the range state to `Custom`.
- `Reset range` returns to `All`.
- Breakout markers and peak lines:
  - Breakout entry/exit markers come from the filtered breakout list and may disappear when shared filters exclude them.
  - Peak horizontal lines come from the detail document `peaks` list and must always remain visible, even if the related breakout event is filtered out.
  - Do not remove or filter peaks when building the price chart.
- Range applies to:
  - Price chart.
  - Volume pane.
  - Momentum pane.
  - Fundamentals chart.
  - Chart tooltips and crosshair.
- Range does not apply to:
  - Past breakouts table.
  - Shared filter values.
- A compact “Active filters” line in the detail header is optional but recommended so users remember the global filters while scrolled into an expanded row.

## 2.4 Implementation Checklist

- [ ] Extend `SyncedChartGroup` with quick range preset support:
  - [ ] Add `rangePresets` prop or equivalent.
  - [ ] Add calendar-year index calculation.
  - [ ] Add active preset derivation and `Custom` state.
  - [ ] Add preset buttons above the existing slider.
  - [ ] Default initial range to the last 5 years, or full history if shorter.
  - [ ] Keep `Reset range` behavior aligned with `All`.
- [ ] Add utility helpers in `chartLayout.js` or a date-range utility:
  - [ ] `findRangeStartIndexForYears(dates, years)`.
  - [ ] `deriveRangePreset(dates, startIndex, endIndex)`.
  - [ ] `resolveDefaultChartRange(dates, preferredYears = 5)`.
  - [ ] Tests for leap years, short histories, and exact boundaries.
- [ ] Verify both Stock and Index detail panels inherit the new controls and 5Y/full-history default.
- [ ] Confirm price-chart peaks remain visible regardless of shared-filter breakout exclusions.
- [ ] Confirm chart range changes do not alter breakout filters or detail tables.
- [ ] Add responsive CSS so pills and slider wrap cleanly on mobile.

---

# Part 3 — Breakout Analysis Date Filter Layout

## 3.1 Recommendation

Use the **same-row year pills + compact custom date inputs** approach.

Reasons:

- It preserves the existing exact-date filtering behavior.
- It removes the extra vertical stack and uses desktop width better.
- Year pills remain a fast shortcut.
- Custom date inputs remain available for precise ranges.
- A date slider would be more visual but less precise, and the analysis table benefits from exact dates.

## 3.2 Proposed Mockup

Desktop:

```text
┌─ Breakout date ────────────────────────────────────────────────────────────────┐
│ Years: [All] [2026] [2025] [2024] [2023] [2022]                              │
│        Custom range: [From 2024-01-01] → [To 2026-12-04]  [Clear]            │
└────────────────────────────────────────────────────────────────────────────────┘
```

Preferred single-row variant when enough width is available:

```text
┌─ Breakout date ────────────────────────────────────────────────────────────────┐
│ [All] [2026] [2025] [2024] [2023] …     [From ▾] → [To ▾] [Clear]           │
└────────────────────────────────────────────────────────────────────────────────┘
```

Mobile:

```text
┌─ Breakout date ───────────────────────────┐
│ [All] [2026] [2025] [2024] …              │
│ [From ▾] → [To ▾] [Clear]                │
└───────────────────────────────────────────┘
```

Behavior:

- Custom range remains inclusive on breakout date.
- When custom range is active:
  - Year pills are disabled or visually muted.
  - Show a `Custom range active` badge.
  - Explain that custom range overrides year pills.
- Clearing custom range re-enables year pills.
- Reset analysis filters clears both year pills and custom range.

## 3.3 Slider Alternative

A dual-handle breakout-date slider is possible, but not recommended for the first implementation:

- Pros: fast visual exploration.
- Cons: harder to select exact dates, more complex accessibility, and a second mechanism competing with year pills.
- If chosen later: keep date inputs as the precise fallback and show the slider as a quick-range control.

## 3.4 Implementation Checklist

- [ ] Refactor `FilterPanel.jsx` into one “Breakout date” section with year pills and date inputs in the same row.
- [ ] Keep `DateRangeInputs` and its clear action.
- [ ] Add responsive CSS:
  - [ ] One row above roughly `900px`.
  - [ ] Stacked below that.
  - [ ] Horizontally scroll year pills if necessary.
- [ ] Preserve custom-range override semantics.
- [ ] Keep the analysis reset action.
- [ ] Update tests only if filter state behavior changes; current state shape should remain unchanged.

---

# Part 4 — Breakout Analysis Charts

## 4.1 Confirmed Direction

The user selected multiple aligned charts instead of the four summary cards. All charts must share the same fitted time axis from the earliest to the latest applicable date.

Order of charts:

1. **Yearly breakouts + ATH breakouts** — stacked bar chart.
2. **Yearly average return vs NIFTY 500 return** — two-line chart.
3. **Yearly win rate** — line or bar chart.
4. **Open trades by week** — weekly line/area chart.

Replace `ResultsSummary` with a compact totals line plus the aligned chart block:

```text
Showing 1,248 matching breakouts across 9 years · 137 open · Peak parallel: 28

┌─ Analysis charts (shared time axis) ──────────────────────────────────────────┐
│ 1. Breakouts / ATH                                                            │
│ 2. Avg return vs NIFTY 500                                                    │
│ 3. Win rate                                                                   │
│ 4. Open trades by week                                                        │
│ ────────────────────────────────────────────────────────────────────────────  │
│ 2018   2019   2020   2021   2022   2023   2024   2025   2026                 │
└───────────────────────────────────────────────────────────────────────────────┘
```

## 4.2 Shared Time Axis and Alignment

All four charts should use one common x-domain so years and weeks line up vertically.

Recommended approach:

- Use a single `ChartFrame` with four stacked panes, or four chart frames explicitly sharing the same date domain and x-axis ticks.
- Build the common domain from `summary.weeklyDates` clipped to the applicable analysis-year range.
- Place yearly values at the midpoint of each calendar year (for example `YYYY-07-01`) so annual points and weekly lines share the same continuous date scale.
- Size yearly bars from the date distance between year boundaries, with padding so adjacent years do not touch.
- Show shared x-axis tick labels once at the bottom.
- Use shared crosshair/hover alignment where possible:
  - Hovering a year highlights that year across the three yearly charts.
  - Hovering a week highlights the corresponding week on the open-trades chart.
- Include every applicable year, even when filters reduce a year to zero events.

Implementation options:

- **Preferred:** one `ChartFrame` with four stacked panes and one shared time scale. This guarantees pixel alignment and one x-axis.
- **Fallback:** four `ChartFrame` instances with the same explicit `xDomain` and synchronized tick dates.

## 4.3 Chart 1 — Yearly Breakouts and ATH Breakouts

Type: stacked bar chart by year.

Because ATH is a subset of all breakouts, avoid double-counting by splitting each year into two stacked segments:

- Bottom segment: `ATH breakouts`
- Top segment: `Non-ATH breakouts`
- Total bar height = all matching breakouts for that year.

Mockup:

```text
┌─ Breakouts by year ───────────────────────────────────────────────────────────┐
│ 180 ┤                         ██                                              │
│ 150 ┤                    ██   ██   ██                                         │
│ 120 ┤              ██    ██   ██   ██   ██                                    │
│  90 ┤        ██    ██    ██   ██   ██   ██   ██                               │
│  60 ┤  ██    ██    ██    ██   ██   ██   ██   ██   ██                          │
│   0 └──────────────────────────────────────────────────────────────────────    │
│       2018  2019  2020  2021  2022  2023  2024  2025  2026                    │
│       Legend: ■ ATH (bottom segment)   ■ Non-ATH (top segment)                │
└───────────────────────────────────────────────────────────────────────────────┘
```

Tooltip per year:

- Total breakouts
- ATH breakouts and ATH share
- Non-ATH breakouts
- Open and closed counts

## 4.4 Chart 2 — Yearly Average Return vs NIFTY 500

Type: two-line chart by year.

Lines:

- `Average breakout return` — arithmetic mean of non-null `returnPct` for matching breakouts grouped by breakout year.
- `NIFTY 500 return` — calendar-year return from benchmark weekly closes.

Mockup:

```text
┌─ Average return vs NIFTY 500 ─────────────────────────────────────────────────┐
│ +60% ┤                                                                        │
│ +40% ┤              ●────────●                                                │
│ +20% ┤        ●─────╱────────╲────●────────●                                  │
│   0% ┼────●───╲───╱────────────╲───╱────────╲────                            │
│ -20% ┤         ●─╱              ●─╱            ●                              │
│      └────────────────────────────────────────────────────────────────────    │
│       2018  2019  2020  2021  2022  2023  2024  2025  2026                    │
│       Legend: ── Average breakout return   ── NIFTY 500 return               │
└───────────────────────────────────────────────────────────────────────────────┘
```

Data source for NIFTY 500:

- `summary.benchmark` already identifies the benchmark (`id: nifty-500`, name `NIFTY 500`).
- `summary.indices` contains the matching benchmark index summary with a `detailFile`.
- Load that benchmark index detail through the existing `dataClient.loadDetail` once for the Analysis tab.
- Parse the benchmark weekly series and compute yearly returns from weekly closes.
- No pipeline/schema change is required for the benchmark data.

Yearly benchmark return formula:

```text
return(year) = (last weekly close in year / last weekly close of previous year - 1) * 100
```

Rules:

- For the latest partial year, use the latest available week as the end close (YTD return).
- For the first year in the dataset with no prior-year close:
  - Recommended: omit the benchmark point for that year, or mark it as partial using the first available close.
- If benchmark detail loading fails or the benchmark index is missing, hide the NIFTY 500 line and show a small note instead of failing the page.
- Label the chart clearly: breakout return is grouped by breakout year, while NIFTY 500 is a calendar-year return. This is an indicative comparison, not a matched holding-period benchmark.

Tooltip per year:

- Average breakout return and number of returns used
- NIFTY 500 return
- Difference (`breakout average - benchmark`)

## 4.5 Chart 3 — Yearly Win Rate

Type: line chart with point markers, or slim bars from `0%` to `100%`.

Recommended: line with points because it emphasizes trend across years.

Mockup:

```text
┌─ Win rate by year ────────────────────────────────────────────────────────────┐
│ 100% ┤                                                                        │
│  75% ┤        ●─────●─────●─────●─────●                                        │
│  50% ┤  ●─────╱───────────────────────╲─────●                                  │
│  25% ┤                                                                        │
│   0% └────────────────────────────────────────────────────────────────────    │
│       2018  2019  2020  2021  2022  2023  2024  2025  2026                    │
└───────────────────────────────────────────────────────────────────────────────┘
```

Data:

- Win rate = `returns > 0 / returns with non-null returnPct`, shown as a percentage.
- Years with no return data show a gap, not `0%`.

Tooltip per year:

- Wins / returns count
- Win rate percentage

## 4.6 Chart 4 — Open Trades by Week

Type: line or area chart over weekly dates, sharing the same time axis as the yearly charts.

Mockup:

```text
┌─ Open trades by week ─────────────────────────────────────────────────────────┐
│  30 ┤                       ╭────╮                                             │
│  20 ┤        ╭──────────────╯    ╰────╮        Peak: 28 open (Sep 2025)         │
│  10 ┤────╮───╯                        ╰─────  Current: 11 open                 │
│   0 └──────────────────────────────────────────────────────────────────────    │
│       2018  2019  2020  2021  2022  2023  2024  2025  2026                    │
└───────────────────────────────────────────────────────────────────────────────┘
```

Definition:

- A trade is open at a week when:
  - `breakoutDate <= week`, and
  - `week <= exitDate`.
- This includes both the breakout week and exit week.
- For `OPEN` events, `exitDate` is the latest dataset week.
- Use the filtered events, so the chart reflects the current shared + analysis-local filters.
- Weekly dates come from `summary.weeklyDates`.

Tooltip per week:

- Open trades
- Unique companies
- New entries that week
- Exits that week

## 4.7 Layout and Interaction

- Charts should be stacked vertically in the order above, all aligned to the same x-axis width and left/right plot margins.
- Keep one shared x-axis label strip at the bottom.
- Use consistent plot margins and pane spacing.
- On mobile:
  - Keep charts stacked.
  - Increase chart height slightly if needed for readability.
  - Keep tooltips touch-friendly.
- On desktop:
  - Place the chart block between the Analysis filter panel and the matching-breakouts table.
- Keep the table below all charts.
- Add an empty state when no breakouts match: show charts with zero bars or a clear empty message.
- Keep the compact totals line above the charts.

## 4.8 Data and Utility Plan

Add utilities in a new module such as `src/utils/analysisMetrics.js`:

- [ ] `buildYearlyBreakoutMetrics(events, yearDomain)`.
  - [ ] Total, open, closed.
  - [ ] ATH count and non-ATH count.
  - [ ] ATH share.
  - [ ] Non-null average return.
  - [ ] Win rate and returns count.
  - [ ] Unique companies.
- [ ] `buildBenchmarkYearlyReturns(weeklyRows, yearDomain)`.
  - [ ] Weekly closes by calendar year.
  - [ ] Prior-year-end base close.
  - [ ] Latest-week handling for partial current year.
  - [ ] Missing/partial first-year handling.
- [ ] `buildWeeklyOpenTradeSeries(events, weeklyDates)`.
  - [ ] Open count per week.
  - [ ] New entries per week.
  - [ ] Exits per week.
  - [ ] Unique companies per week.
  - [ ] Peak open count and date.
  - [ ] Current/latest open count.
- [ ] `buildYearDomain(events)` ascending year list.
- [ ] `buildAlignedAnalysisTimeDomain(weeklyDates, yearDomain)` for the shared x-axis.
- [ ] `yearCenterDate(year)` for placing annual points and bars on the date scale.

Edge cases:

- [ ] No matching events.
- [ ] Years with zero events.
- [ ] Missing return values.
- [ ] Open events.
- [ ] Closed events with exit dates.
- [ ] Multiple trades for the same company.
- [ ] Analysis year pills and custom date range.
- [ ] Benchmark detail unavailable or missing prior-year close.

## 4.9 Component Plan

- [ ] Create `AnalysisAlignedCharts.jsx`.
  - [ ] Shared time axis and four stacked panes.
  - [ ] Chart 1 stacked ATH / Non-ATH bars.
  - [ ] Chart 2 average return + benchmark lines.
  - [ ] Chart 3 win-rate line.
  - [ ] Chart 4 weekly open-trades line/area.
  - [ ] Shared legend and tooltip behavior.
- [ ] Add benchmark detail loading in `BreakoutAnalysisTab.jsx` or a small hook:
  - [ ] Find benchmark index summary from `summary.benchmark.id` and `summary.indices`.
  - [ ] Load its detail once using `dataClient`.
  - [ ] Cache/keep loading state separate from analysis table.
  - [ ] Gracefully handle missing benchmark data.
- [ ] Replace `ResultsSummary` usage in `BreakoutAnalysisTab.jsx` with:
  - [ ] Compact totals line.
  - [ ] `AnalysisAlignedCharts`.
- [ ] Remove `ResultsSummary` usage or keep the component unused.
- [ ] Ensure chart recalculates when shared or analysis-local filters change.

## 4.10 Analysis Chart Checklist

- [ ] Replace four summary cards with the compact totals line and four-chart block.
- [ ] Chart 1 uses stacked ATH + Non-ATH bars with total height = all breakouts.
- [ ] Chart 2 plots average breakout return and NIFTY 500 yearly return.
- [ ] Chart 3 plots win rate.
- [ ] Chart 4 plots open trades by week, including entry and exit weeks.
- [ ] All four charts share the same time axis and plot width.
- [ ] Benchmark detail is loaded from existing index detail data.
- [ ] Missing benchmark data degrades gracefully.
- [ ] Charts respect:
  - [ ] Type filter.
  - [ ] Duration filter.
  - [ ] Momentum threshold.
  - [ ] Fundamentals threshold.
  - [ ] Analysis year pills.
  - [ ] Analysis custom date range.
- [ ] Empty states cover no events and missing return data.
- [ ] Responsive and accessible labels on charts and controls.

---

# 5. Suggested Implementation Phases

## Phase A — Filter model and presets

- [ ] Add preset definitions, matching, and application helpers.
- [ ] Set default preset to `Chirag's Screener`.
- [ ] Add group-state helpers for Type, Duration, Momentum, and Fundamentals.
- [ ] Refactor `SharedFilterPanel.jsx`.
- [ ] Add responsive CSS.
- [ ] Update unit tests for presets and filter transitions.

## Phase B — Detail chart range presets

- [ ] Extend `SyncedChartGroup` with `1Y`, `3Y`, `5Y`, `10Y`, `All`.
- [ ] Default the visible range to the last 5 years, or full available history when shorter.
- [ ] Keep the existing slider and `Reset range`.
- [ ] Ensure peak horizontal lines remain visible regardless of filtered breakout markers.
- [ ] Add date-range utility tests.
- [ ] Verify stock and index detail panels.

## Phase C — Analysis date filter row

- [ ] Reflow year pills and custom date inputs into one responsive row.
- [ ] Preserve custom-range override behavior.
- [ ] Add responsive CSS.

## Phase D — Breakout Analysis charts

- [ ] Add yearly metrics utilities and tests:
  - [ ] Yearly breakouts split into ATH and Non-ATH segments.
  - [ ] Yearly average return and win rate.
- [ ] Add benchmark yearly-return utilities and tests.
- [ ] Add weekly open-trade utilities and tests, including entry and exit weeks.
- [ ] Implement `AnalysisAlignedCharts` with four stacked panes sharing one fitted time axis:
  - [ ] Chart 1: stacked ATH + Non-ATH yearly breakouts.
  - [ ] Chart 2: yearly average breakout return vs NIFTY 500 return.
  - [ ] Chart 3: yearly win rate.
  - [ ] Chart 4: weekly open trades.
- [ ] Load NIFTY 500 benchmark detail from existing index data using `summary.benchmark.id` → matching `summary.indices` → `dataClient.loadDetail`.
- [ ] Replace `ResultsSummary` with the compact totals line and `AnalysisAlignedCharts`.
- [ ] Add empty, loading, benchmark-fallback, and responsive states.

## Phase E — Verification and rollout

- [ ] Run frontend tests:
  - [ ] `apps/long-term-breakout-screener`: `npm test`
  - [ ] `apps/common-screener-components`: `npm test`
- [ ] Run production build:
  - [ ] `apps/long-term-breakout-screener`: `npm run build`
- [ ] Manually verify desktop, tablet, and mobile:
  - [ ] Filter groups side-by-side on desktop.
  - [ ] No horizontal overflow.
  - [ ] Default preset is `Chirag's Screener` with Momentum `0` and Fundamentals `0`.
  - [ ] `Chirag's Filter` applies ATH + Long-Term + 50 weeks + Momentum `>=90` + Fundamentals `>=70`.
  - [ ] Presets update all groups and sliders.
  - [ ] Manual changes show `Custom`.
  - [ ] Reload preserves filter values and active preset matching.
  - [ ] Detail charts default to 5Y, or full available range when history is shorter.
  - [ ] Range pills update both detail charts and slider.
  - [ ] Dragging the slider switches range state to `Custom`.
  - [ ] Filtered-out breakout markers disappear, but peak horizontal lines remain visible.
  - [ ] Analysis date inputs and year pills share space cleanly.
  - [ ] All four analysis charts align to the same time axis and plot width.
  - [ ] Chart 1 stacked ATH + Non-ATH total equals all breakouts.
  - [ ] Chart 2 shows average return and NIFTY 500 yearly return; missing benchmark data hides the line gracefully.
  - [ ] Chart 3 shows win rate with gaps for years lacking return data.
  - [ ] Chart 4 open-trade count includes breakout week and exit week.
  - [ ] Analysis charts update with every filter.
- [ ] Confirm no backend or pipeline changes are required.

---

# 6. Confirmed Decisions and Implementation Notes

1. **Default preset on first load/reset**
   - Confirmed: `Chirag's Screener`.

2. **Momentum/fundamentals thresholds for `Chirag's Screener`**
   - Confirmed: Momentum `0` and Fundamentals `0`, so the preset means only ATH + Long-Term + 50 weeks.

3. **Analysis charts layout**
   - Confirmed: four vertically stacked charts aligned on one shared time axis:
     1. Yearly stacked bars for breakouts, using ATH as the bottom segment and Non-ATH as the top segment so total height equals all breakouts.
     2. Yearly average breakout return line plus NIFTY 500 calendar-year return line.
     3. Yearly win-rate line.
     4. Weekly open-trades line/area.
   - NIFTY 500 yearly returns come from the existing benchmark index detail (`summary.benchmark.id` → matching `summary.indices` → `dataClient.loadDetail`); no pipeline or schema change is needed.
   - Comparison caveat: average breakout return is grouped by breakout year, while NIFTY 500 return is calendar-year; label the chart as an indicative comparison.

4. **Analysis date filter**
   - Confirmed: same-row year pills plus compact custom date inputs.

5. **Weekly open-trade inclusivity**
   - Confirmed: include both breakout week and exit week.

6. **Detail chart range**
   - Confirmed: quick pills inside `SyncedChartGroup`; keep the existing slider as the custom control.
   - Default range: last 5 years, or the full available history if shorter.
   - Peak horizontal lines remain visible even when shared filters hide the related breakout markers.

7. **Remaining implementation notes**
   - Benchmark loading should be non-blocking and fail gracefully by hiding the NIFTY 500 line with a small explanatory note.
   - For the first year with no prior-year benchmark close, omit the benchmark point or mark it as partial rather than fabricating a full-year return.
