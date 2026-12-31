# Phase 6 - Synchronized column tooltips and cross-view integration

Date: 2026-12-27
Status: Complete

## Scope

- Separate tooltip panels for price/volume and fundamentals/momentum columns with shared active date/crosshair.
- Single tooltip for index-only layout.
- End-to-end integration sanity across tabs.

## Baseline evidence (before changes)

- `npm test` (apps/long-term-breakout-screener): PASS (58/58).

## Implementation notes

- `apps/common-screener-components/src/charts/SyncedChartGroup.jsx`: extended (backwards-compatible) to support `renderTooltip` returning an array of tooltip descriptors (`{key, content, anchorX, anchorY, maxWidth}`) so multiple anchored tooltips can render for the same active date.
- `StockDetailPanel.jsx`: replaced single combined tooltip with two tooltips (Price/Volume and Fundamentals/Momentum) anchored separately; kept shared synced date.
- `IndexDetailPanel.jsx`: unchanged single-tooltip behavior (index-only).

## Changed files (tracked)

- `apps/common-screener-components/src/charts/SyncedChartGroup.jsx`
- `apps/long-term-breakout-screener/src/components/StockDetailPanel.jsx`

## Validation

- `npm test` (apps/long-term-breakout-screener): PASS (58/58).
- `npm run build` (apps/long-term-breakout-screener): PASS.

## Notes / limitations

- Right tooltip is anchored to the right chart-column area (container-relative) rather than per-frame pixel-perfect anchoring; still separate and synchronized.
- No browser screenshot in CLI.

## Exit gate

- [x] Separate tooltips show values relevant to each column while charts track same hovered date.
- [x] Index/no-fundamentals view shows single relevant tooltip; missing series handled by existing null-safe formatting.
- [x] Tests/build pass.

## Closeout

- Plan/phase docs local only (ignored).
- Scoped implementation committed and pushed.
- Main plan checklist/progress log updated locally.
