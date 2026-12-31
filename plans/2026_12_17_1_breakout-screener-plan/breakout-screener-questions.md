# Breakout Screener — Open Questions

Context reviewed:
- `plans/breakout-screener-plan/requirements.md`
- `pipelines/stock-screener` and `apps/stock-screener`
- NHB app, shared theme/shell, and deployment workflows

API findings:
- `Price-DMA50-DMA200-Volume&days=10000` returns ~1,134 weekly points from 2005 onward (`meta.is_weekly = true`).
- Volume entries look like `["2026-12-11", 103742287, {"delivery": 49}]`.
- The API returns weekly close/price, not high/low.
- Index API (`1272594`) returns `Index Price`, but no volume/fundamentals.

For each question, write your answer under **Answer:**. If you're happy with the recommendation, write "use default".

---

## 1. Fate of the old stock-screener

Should I remove the old `pipelines/stock-screener`, `apps/stock-screener`, `data/stock-screener`, and the disabled workflow, or keep them untouched/frozen while adding the new modules?

**Recommended:** remove them from the active Maven reactor/build/deploy and delete the old app/pipeline code; keep or remove old data as you prefer.

**Answer:** Ideally, we would like to refactor these. If you remove it, how would you refer the old implementation? Once we are done, we can remove it then.

---

## 2. New app route and title

**Recommended:** app `apps/long-term-breakout-screener/`, route `/financial-data-lab/long-term-breakout-screener/`, title "Long-Term Breakout Screener", with a card on the Financial Data Lab page.

**Answer:** Agreed on this.

---

## 3. Supertrend(10,3) without High/Low

Screener only gives weekly close + volume. I propose a **close-only Supertrend** where True Range = `|close_t - close_(t-1)|`, ATR = Wilder 10-week smoothing, multiplier 3, standard band-flipping logic. This is deterministic and reproducible.

**Recommended:** close-only Supertrend.

**Answer:** Agreed.

---

## 4. Momentum score

**Recommended:** store raw 13-week, 26-week and 52-week returns, and define `momentumScore` (0–100) as the **cross-sectional percentile of 26-week return among all tracked stocks at that week**. For indices, percentile against tracked indices (or against own history). Breakout captures the momentum score of the breakout week.

Alternatives: simple weighted ROC score, or 26-week ROC %.

**Answer:** Instead of comparing against all the stocks of that week, let's compare against NIFTY 500 and the stock itself to gain benefit of Dual Momentum analysis.

---

## 5. Breakout / trade rules

Confirm these interpretations:
- Peak = close strictly greater than the **5 prior and 5 next weeks** (only points with 5 weeks on both sides).
- Breakout = first later week whose close is **strictly above** the peak price. Once broken, that peak is consumed.
- `weeksToBreak = breakout week - peak week`. "At least 50 weeks" means `weeksToBreak >= 50` for return calculation; all breakouts can still be detected/stored.
- Entry = breakout week close. Trail until a weekly close is **below Supertrend**; exit = that week's close. Open trades valued at latest close.
- CAGR = `(exitPrice / entryPrice)^(1 / years) - 1`, years = calendar days / 365.25 (or weeks / 52).
- Multiple peaks breaking in the same week for one stock count as separate breakout events; in the weekly tab show one row per stock and aggregate them in the expanded view.

**Recommended:** all of the above.

**Answer:** Aligned on this. 

---

## 6. Fundamentals durability score

- TTM = rolling sum of last 4 quarters for **Sales, Gross Profit, Operating Profit, Net Profit** (absolute = sales x margin%).
- Durability for each TTM parameter at quarter Q = percentage of **all earlier TTM quarters** strictly lower than Q's value, with `priorQuarterCount` stored.
- For a breakout, use the latest quarter whose quarter-end date is on/before the breakout date (assumes data available at quarter end).

**Recommended:** expose all four durability scores; make the single `fundamentalsScore` used in filters = average of **Sales TTM durability** and **Net Profit TTM durability** (the two shown in the chart).

**Answer:** Aligned on this.

---

## 7. What appears in the "This Week" tab

Options:
- (a) only long-term breakouts (`weeksToBreak >= 50`)
- (b) all peak breakouts this week with long-term ones highlighted/filterable

**Recommended:** (b) show all this week's breakouts, mark long-term ones, and provide a toggle/filter for long-term only.

**Answer:** Aligned on this.

---

## 8. Index handling

**Recommended:** indices appear in the same two tabs with an "Index" badge, plus an asset-type filter (All / Stocks / Indices). They have no fundamentals, no volume/EMA-volume, and hide the fundamentals chart; fundamentals filters exclude indices when active.

Index file: `pipelines/long-term-breakout-screener/config/indices.json` with fields like:

```json
{
  "id": "nifty-50",
  "name": "NIFTY 50",
  "screenerCompanyId": "1272594",
  "companyPageSlug": "NIFTY"
}
```

You edit this file and subsequent runs pick it up.

**Answer:** For indices, let's just have another tab and show entire index information only during expand. This would mostly be used for understanding some past context or check the latest chart of the sectoral index for given stock. Aligned on rest of the recommendations. For returns calculations in analysis tab, we can exclude indices in summarization.

---

## 9. Automation / deployment

- Weekly schedule Saturday morning IST: `0 1 * * 6` (06:30 IST, same as NHB) or `0 0 * * 6` (05:30 IST)?
- Safety pattern: tests use fixtures only; live scrape requires `--live`; production write requires `--confirm-prod`; workflow only publishes when `PAGES_DEPLOYMENT_ENABLED=true` (manual dispatch can publish).
- New dedicated workflow for LTB site build/data refresh + scoped additions to `deploy.yml` (`include-ltb-site`, `include-ltb-data`) so it never overwrites NHB or existing paths.

**Recommended:** `0 1 * * 6`; NHB-style safety gates; dedicated workflow + scoped deploy additions.

**Answer:** Let's shift both to Friday 21:00 PM IST. Github workflows take time to get scheduled. This way the analysis would be ready by Saturday morning for me.

---

## 10. Front-end shared module mechanics

Plan: `apps/common-screener-components/` as a source-only React library (no independent deployment), imported by the LTB app via Vite alias/relative import. It contains the generic expandable grid, synced multi-pane SVG chart primitives, tooltip/filter controls, and theme CSS. The LTB app owns breakout-specific columns, tabs and chart composition.

**Recommended:** this approach (similar to `shared/` but app-scoped under `apps/`).

**Answer:** Agreed. The current project I feel refers 2 different chart libraries. I think we can align with what we have in NHB screen now to keep things consistent.

---

## 11. Price chart

Plan: In the price chart, render a horizontal from peak until its broken. Highlight the entry during breakout and when trade closes, put a label above it to show generated total and cagr return.
