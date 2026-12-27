import React, { useMemo } from 'react';
import {
  AreaSeries,
  ChartFrame,
  COLORS,
  LineSeries,
  Pane,
  PointMarker,
  linearScale,
  nearestIndex,
} from '@common-screener';
import { parseWeekly } from '../../utils/detailData.js';
import { STOCK_CHART_MARGINS, buildDateTicks } from '../../utils/chartLayout.js';
import { formatMonthYear, formatNumber, formatShortDate } from '../../utils/formatting.js';

export default function StockMomentumChart({
  detail,
  weekly: weeklyProp,
  duration = 'weekly',
  dailyDates = [],
}) {
  const weekly = useMemo(() => weeklyProp || parseWeekly(detail), [weeklyProp, detail]);
  const weeklyDates = useMemo(() => weekly.map((row) => row.date).filter(Boolean), [weekly]);
  const entity = detail?.entity || {};
  const tickFormatter = duration === 'daily' ? formatShortDate : formatMonthYear;
  // Use weekly dates for momentum (momentum score is weekly in data model).
  const dates = weeklyDates;

  return (
    <ChartFrame
      height={(width) => (width < 520 ? 108 : 124)}
      margins={{ ...STOCK_CHART_MARGINS, top: 12, bottom: 36 }}
      ariaLabel={`${entity.companyName || entity.companyCode || 'Stock'} momentum score chart`}
    >
      {(frame) => {
        const { plot } = frame;
        const domainStart = frame.domain?.[0];
        const domainEnd = frame.domain?.[1];
        const isInDomain = (date) => (
          date != null
          && (!domainStart || date >= domainStart)
          && (!domainEnd || date <= domainEnd)
        );
        const visibleDates = dates.filter(isInDomain);
        const tickDates = visibleDates.length > 0 ? visibleDates : dates;
        const yMomentum = linearScale([0, 100], [plot.bottom, plot.top]);
        const xTicks = buildDateTicks(
          tickDates,
          frame.xForDate,
          frame.width < 480 ? 4 : 7,
        ).map((tick) => ({ ...tick, label: tickFormatter(tick.date) }));

        const activeIndex = frame.activeDate ? nearestIndex(weeklyDates, frame.activeDate) : -1;
        const activeRow = activeIndex >= 0 ? weekly[activeIndex] : null;
        const activeX = activeRow ? frame.xForDate(activeRow.date) : null;

        return (
          <>
            <Pane
              top={plot.top}
              bottom={plot.bottom}
              left={plot.left}
              right={plot.right}
              yScale={yMomentum}
              ticks={[0, 50, 100]}
              formatTick={(value) => formatNumber(value, 0)}
              title="Momentum score"
              showXAxis
              xTicks={xTicks}
            />
            <g clipPath={frame.plotClipPath}>
              <AreaSeries
                data={weekly}
                x={(row) => frame.xForDate(row.date)}
                y={(row) => (Number.isFinite(row.momentumScore) ? yMomentum(row.momentumScore) : null)}
                baselineY={plot.bottom}
                fill={COLORS.momentumFill}
              />
              <LineSeries
                data={weekly}
                x={(row) => frame.xForDate(row.date)}
                y={(row) => (Number.isFinite(row.momentumScore) ? yMomentum(row.momentumScore) : null)}
                stroke={COLORS.momentum}
                strokeWidth={1.5}
              />
              {activeRow && Number.isFinite(activeX) && Number.isFinite(activeRow.momentumScore) && (
                <PointMarker
                  x={activeX}
                  y={yMomentum(activeRow.momentumScore)}
                  size={3.2}
                  fill={COLORS.momentum}
                  stroke={COLORS.surface}
                  strokeWidth={1}
                />
              )}
            </g>
          </>
        );
      }}
    </ChartFrame>
  );
}
