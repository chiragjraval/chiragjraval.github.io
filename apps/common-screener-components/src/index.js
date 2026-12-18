// Shared expandable grids, filter controls and synced SVG chart primitives
// for screener apps.
//
// Usage:
//   import {
//     ExpandableGrid, FilterPills, ThresholdSlider, StatCard,
//     SyncedChartGroup, ChartFrame, Pane, LineSeries, BarSeries,
//     createDataClient, formatPercent, COLORS,
//   } from '@common-screener';
//   import '@common-screener/styles/common-screener.css';
//
//   const client = createDataClient({
//     baseUrl: dataBaseUrl,
//     validators: { summary: validateSummarySchema },
//   });
//   const summary = await client.loadSummary({ signal });
//
//   <SyncedChartGroup
//     dates={weeklyDates}
//     renderTooltip={({ activeDate }) => <CombinedTooltip date={activeDate} />}
//   >
//     <ChartFrame height={280} ariaLabel="Price history">
//       {({ plot, xForDate }) => (
//         <Pane {...plot} yScale={yScale} ticks={yTicks} title="Price" />
//       )}
//     </ChartFrame>
//   </SyncedChartGroup>

export {
  createDataClient,
  fetchJson,
  joinUrl,
} from './data/createDataClient.js';

export { default as ExpandableGrid } from './components/ExpandableGrid.jsx';
export { default as FilterPills } from './components/FilterPills.jsx';
export { default as RangePills } from './components/RangePills.jsx';
export { default as DateRangeInputs } from './components/DateRangeInputs.jsx';
export { default as ThresholdSlider } from './components/ThresholdSlider.jsx';
export { default as StatCard } from './components/StatCard.jsx';
export { default as StatusBadge } from './components/StatusBadge.jsx';
export { badgeToneForStatus } from './components/badgeTone.js';
export { default as EmptyState } from './components/EmptyState.jsx';
export { default as LoadingState } from './components/LoadingState.jsx';
export { default as ErrorState } from './components/ErrorState.jsx';

export {
  toggleFilterValue,
  clampNumber,
  isValidDateRange,
  normalizeDateRange,
  compareValues,
  sortRows,
} from './components/filterHelpers.js';

export { default as SyncedChartGroup, useSyncedChart, SyncedChartContext } from './charts/SyncedChartGroup.jsx';
export { default as ChartFrame, useChartFrame, ChartFrameContext } from './charts/ChartFrame.jsx';
export { default as Pane } from './charts/Pane.jsx';
export {
  default as Series,
  LineSeries,
  AreaSeries,
  BarSeries,
  Segment,
  PointMarker,
} from './charts/Series.jsx';
export { default as Crosshair } from './charts/Crosshair.jsx';
export { default as ChartTooltip } from './charts/ChartTooltip.jsx';

export {
  isFiniteNumber,
  clamp,
  paddedExtent,
  linearScale,
  logScale,
  niceStep,
  niceTicks,
  logTicks,
  toTimestamp,
  sortUniqueDates,
  createTimeScale,
  dateDomain,
  nearestIndex,
  floorIndex,
  quarterIndexOnOrBefore,
  ratioToTimestamp,
  dateToRatio,
  indexFromRatio,
} from './charts/scales.js';

export { resolveVisibleDateRange } from './charts/dateRange.js';

export {
  buildSegments,
  linePath,
  buildLinePath,
  areaPath,
  buildAreaPath,
  buildBars,
  rectPath,
} from './charts/paths.js';

export {
  formatNumber,
  formatInteger,
  formatPrice,
  formatPercent,
  formatSignedPercent,
  formatCrore,
  formatCompactNumber,
  formatDate,
  formatShortDate,
  formatQuarter,
  formatQuarterShort,
  formatDateRange,
} from './charts/format.js';

export { COLORS, CHART_COLORS } from './charts/colors.js';
export { positionTooltip } from './charts/tooltipPosition.js';
export { useContainerWidth } from './charts/useContainerWidth.js';
export { useChartPointer } from './charts/useChartPointer.js';
