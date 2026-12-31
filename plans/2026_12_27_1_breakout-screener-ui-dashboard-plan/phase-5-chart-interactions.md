# Phase 5 - Chart controls, volume bars, and trade markers

Date: 2026-12-27
Status: Complete

## Scope

- Icon-based chart controls (duration/style) with accessible labels/state and text-visible labels.
- Volume bar direction coloring and style-appropriate width.
- Entry/exit markers moved below candle with percentage-only return labels.

## Baseline evidence (before changes)

- `npm test` (apps/long-term-breakout-screener): PASS (58/58).

## Implementation notes

- `StockChartControls.jsx`: replaced text-only segmented controls with icon+label controls (SVG icons), preserved `aria-label`/`title`/`aria-pressed`/disabled states and indicator checkboxes.
- `StockPriceVolumeMomentumChart.jsx`: volume bars now colored by candle direction (green/red; close-line fallback compares to previous close) and width uses close-line vs candle-style baseline. Entry/exit markers positioned below candle low (clamped) and exit labels show percentage only (green profit / red loss / neutral zero).
- `IndexPriceMomentumChart.jsx`: entry/exit markers moved below candle/price with percentage-only return labels.
- `App.css`: icon control styles and neutral exit-label style.

## Changed files (tracked)

- `apps/long-term-breakout-screener/src/components/StockChartControls.jsx`
- `apps/long-term-breakout-screener/src/components/charts/StockPriceVolumeMomentumChart.jsx`
- `apps/long-term-breakout-screener/src/components/charts/IndexPriceMomentumChart.jsx`
- `apps/long-term-breakout-screener/src/App.css`

## Validation

- `npm test` (apps/long-term-breakout-screener): PASS (58/58).
- `npm run build` (apps/long-term-breakout-screener): PASS.

## Notes / limitations

- Icon controls include visible text labels (compact) plus aria-label/title; no external icon dependency.
- Marker "below candle" uses candle low/close fallback with clamped offset; dense-chart collision handling is basic.
- CLI session: no browser visual/keyboard screenshot validation.

## Exit gate

- [x] Chart controls are compact but discoverable and operable without a pointer.
- [x] Volume bars align with the appropriate candle/date and use the candle's direction color.
- [x] Entry/exit arrows appear below candles with percentage-only return labels below arrows; profit green/loss red/zero neutral.
- [x] Tests/build pass.

## Closeout

- Plan/phase docs local only (ignored).
- Scoped implementation committed and pushed.
- Main plan checklist/progress log updated locally.
