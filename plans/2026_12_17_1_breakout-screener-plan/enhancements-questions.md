# Long-Term Breakout Screener — Enhancement Round 2 Clarification Questions

Context reviewed:
- User enhancement request (18-Dec-2026) — 10 items (two originally numbered 5)
- `plans/breakout-screener-plan/enhancements-plan.md`
- Backend analyzer/assembler/validator and LTB frontend/shared chart/shell code

For each question, write your answer under **Answer:**. If you are happy with the recommendation, write **use default**.

---

## Q1. Weekly breakout pills and earlier-week dropdown (R2)

For the weekly breakout screen:
- Should the 12 pills be the **latest 12 calendar weekly dates** ending at `asOfWeek` (including weeks with zero breakouts, shown with count 0 / empty state), or only the last 12 weeks that had breakouts?
- Should the earlier-week dropdown list **all earlier weekly dates**, or only earlier weeks that had at least one stock breakout?
- Should the weekly screen remain **stocks only** (indices stay in the Indices tab)?
- Should selected-week results include both long-term and short-term events (with the existing “Long-term only” toggle and new ATH filter applied), or only long-term by default?

**Recommended:** Pills = latest 12 weekly dates ending at `asOfWeek`, including zero-breakout weeks; dropdown = earlier weeks with at least one stock breakout (newest first); stocks only; selected week includes long-term and short-term events, with “Long-term only” still defaulting to on and ATH filter available.

**Answer:** Pills = latest 12 weekly dates ending at `asOfWeek`, including zero-breakout weeks. Dropdown = **all earlier calendar weekly dates** (newest first, including weeks with zero breakouts), not just weeks with breakouts. Stocks only. Selected week includes long-term and short-term events, with “Long-term only” defaulting to on and ATH filter available.

---

## Q2. ATH definition and classification (R7)

How should an event be classified as `ATH`?
- **Option A (recommended):** The broken peak is the prior all-time high — `peakPrice` is the highest weekly close observed before the breakout week (ties allowed), so the breakout close is at least 2% above that prior ATH.
- **Option B:** The breakout entry close exceeds the highest weekly close before the breakout week, even if the broken peak itself was below an older all-time high.

Also:
- Should `ATH` be an **independent boolean badge** that can combine with `Long-term` / `Short-term` (e.g. “Long-term · ATH”), or a third mutually exclusive category?
- Which filter style do you want: `All / ATH / Non-ATH` pills (recommended), or an “ATH only” checkbox?
- Where should ATH appear: weekly grid, breakout analysis table/filter, stock detail past-breakouts table, index detail past-breakouts table, and chart tooltips/badges? (Recommended: all of these wherever breakouts are shown.)

**Recommended:** Option A; independent `ATH` badge combinable with long-term/short-term; `All / ATH / Non-ATH` filter in weekly and analysis views; badges/columns in all breakout tables and chart tooltips.

**Answer:** Use default — Option A (broken peak is prior ATH, evaluated at peak formation so delayed-breakout buffer closes do not clear ATH), independent badge, `All / ATH / Non-ATH` filters in weekly and analysis, badges/columns in all breakout tables and chart tooltips.

---

## Q3. Returns, CAGR scope, short-term analysis, and `breakouts.json` (R4, R5)

- Confirm computing `holdWeeks`, `returnPct` and `cagrPct` for **all breakouts** (short-term and long-term, stocks and indices) using the EMA50 trail, with open trades marked to latest close/asOfWeek. **Recommended: yes.**
- CAGR removal: should CAGR be removed **only from chart exit labels**, or also from **chart tooltips**? Should CAGR remain in tables, summary cards and data? **Recommended:** remove CAGR from chart exit label and chart tooltip; keep CAGR in tables/analysis/data unless you want it removed everywhere.
- Breakout Analysis: should it support viewing short-term breakouts by allowing the minimum-duration slider to go below 50 weeks (e.g. down to 1 week) while keeping the default at 50, or remain long-term-only? **Recommended:** allow min 1 with default 50, so short-term returns can be inspected.
- Should `breakouts.json` include **all stock breakouts** (short-term + long-term) with `isLongTerm`/`isAth` so weekly history and analysis share one dataset? **Recommended: yes.**

**Answer:** Use default — compute `holdWeeks`, `returnPct`, `cagrPct` for all events; remove CAGR from chart exit label and chart tooltip only, keep CAGR in tables/analysis/data; allow Breakout Analysis min duration down to 1 week with default 50; `breakouts.json` includes all stock breakouts with `isLongTerm`/`isAth`.

---

## Q4. Exit rule, 2% threshold and Supertrend cleanup (R3, R9)

- Confirm trail exit = first weekly close **below 50-week EMA** after the breakout week; open trades show hold weeks/return to latest close. **Recommended: yes.**
- Confirm breakout threshold = first weekly close **at or above 2% above the peak** (`close >= peakPrice * 1.02`); closes below that (including touch-and-reverse) leave the peak active and ignored. **Recommended: yes.**
- “Remove Supertrend from all places”: should we also delete the now-unused common `SupertrendCalculator` and `WilderAtrCalculator` (and tests) from `pipelines/common-screener-components`, or keep those generic utilities for future use? **Recommended:** delete them since only LTB uses them.

**Answer:** Use default — EMA50 close-below exit, inclusive 2% threshold, open trades marked to latest close; delete unused common `SupertrendCalculator` and `WilderAtrCalculator` plus tests.

---

## Q5. Desktop navigation collapse and log scale preference (R1, R10)

- Desktop nav collapse: implement **globally in shared `site-shell`** for all Financial Data Lab pages, desktop only, with preference persisted in `localStorage`; hide button in sidebar and a visible “Show navigation” restore button at top-left of content; mobile drawer unchanged? **Recommended: yes, global in shared shell.**
- Log scale: default to logarithmic on every load (or persist last chosen mode with log fallback if no preference)? Header toggle applies globally to stock and index price charts only; other panes remain linear. **Recommended:** default log, persist preference, global header toggle.

**Answer:** Use default — desktop nav collapse global in shared `site-shell` and persisted; logarithmic default with persisted preference and header toggle for stock/index price charts only; other panes remain linear.

---

## Q6. Any additional preferences?

- Tab label/copy: keep “This Week’s Breakouts” or rename to “Weekly Breakouts” now that older weeks can be selected? **Recommended:** rename label to “Weekly Breakouts” (keep tab id `this-week`, default to latest week).
- Should ATH also be shown/counted in summary cards or the Stocks/Indices tabs, or only in breakout views/filters? **Recommended:** breakout views/filters first; optional summary count if easy.

**Answer:** Use default for both — rename tab label to “Weekly Breakouts” (keep tab id `this-week`, default to latest week); show/count ATH in breakout views/filters first, add summary count if easy.

---

## Q7. Peak broken by <2% first, then >2% next week (R9 clarification)

If a close occurs above the peak but within 2%, it is not a breakout. If a later week closes higher and is at least 2% above the same peak, is that peak breakout considered?

**Answer (confirmed):** Yes. The peak remains active through sub-2% closes (and touch-and-reverse moves). The first weekly close `>= peakPrice * 1.02` is the breakout week for that peak. Example: peak 100 → close 101.5 (+1.5%, ignored) → next week close 103 (+3%) = breakout at the later week with entry 103. `weeksToBreak` is measured to that qualifying week. The plan and analyzer tests include this case.

---

## Q8. Fundamentals score — continuous TTM increases (R11)

Current `DurabilityService` scores 100 when the current TTM value is higher than all earlier TTM values, even if earlier quarters dipped. The requested rule: score 100 only when TTM values are increasing continuously (each TTM quarter higher than its immediately preceding TTM quarter).

**Answer (confirmed):** Implement sequential quarter-over-quarter TTM scoring. For each TTM metric, durability = percentage of valid consecutive adjacent TTM pairs up to the current quarter where `ttm[j] > ttm[j-1]` (strictly greater; ties not counted; missing TTM values break the pair). Score is 100 only if every valid consecutive TTM step increased. Composite `fundamentalsScore` remains the average of sales durability and net-profit durability when both exist. Example: TTM `400, 300, 200, 500` now scores `33.33` (1 of 3 steps increased), not `100`. Added as R11 in `enhancements-plan.md`.

---

## Q9. Breakout entry only above 50-week EMA (R12)

Should a breakout be recorded when the breakout-week close is at or below the 50-week EMA?

**Answer (confirmed):** No. Require **both** conditions at the breakout week: `close >= peakPrice * 1.02` and `close > 50-week EMA` (strictly above; EMA50 must be available). If a week meets the 2% threshold but close is at/below EMA50, ignore that week and keep the peak active — the first later week satisfying both conditions is the breakout/entry. Exit trail still begins after entry and exits on the first subsequent weekly close below EMA50. Added as R12 in `enhancements-plan.md` (test cases include at/below/missing EMA50 and later qualifying week).

---

## Q10. ATH identification when 2% buffer delays breakout (R7 clarification)

If a peak is at an all-time high, but later closes above the peak stay within the 2% buffer before the eventual qualifying breakout, should the event still be classified as ATH?

**Answer (confirmed):** Yes. Evaluate ATH at peak formation: `isAth = peakPrice >= max(close[0..peakIndex]) - epsilon` (peak was at the all-time-high level when it formed; ties allowed). Do not compare the peak to closes between peak and breakout, because the 2% buffer (and EMA50 entry filter) can delay the breakout while intervening closes trade above `peakPrice`. Example: peak 100 was ATH; later 101.5 and 102.0 are ignored; breakout at 103 remains `isAth = true`. Non-ATH peaks (an earlier close above `peakPrice`) remain false after delayed breakout. Updated R7 in `enhancements-plan.md`.
