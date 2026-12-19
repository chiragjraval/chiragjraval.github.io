import React, { useMemo } from 'react';
import {
  BarSeries,
  ChartFrame,
  COLORS,
  LineSeries,
  Pane,
  PointMarker,
  floorIndex,
  linearScale,
  niceTicks,
} from '@common-screener';
import { parseQuarterly } from '../../utils/detailData.js';
import {
  STOCK_CHART_MARGINS,
  buildDateTicks,
  computeBarWidth,
} from '../../utils/chartLayout.js';
import {
  formatCompactNumber,
  formatMonthYear,
  formatNumber,
} from '../../utils/formatting.js';

export default function FundamentalsChart({ detail, quarterly: quarterlyProp }) {
  const quarterly = useMemo(
    () => quarterlyProp || parseQuarterly(detail),
    [quarterlyProp, detail],
  );
  const quarterlyDates = useMemo(
    () => quarterly.map((row) => row.date).filter(Boolean),
    [quarterly],
  );
  const entity = detail?.entity || {};

  return (
    <ChartFrame
      height={(width) => (width < 520 ? 300 : 340)}
      margins={STOCK_CHART_MARGINS}
      ariaLabel={`${entity.companyName || entity.companyCode || 'Stock'} quarterly revenue, net profit and fundamental durability chart`}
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
        const quarterlyInDomain = quarterly.filter((row) => isInDomain(row.date));
        const scaleQuarterly = quarterlyInDomain.length > 0 ? quarterlyInDomain : quarterly;
        const tickDates = frame.dates.filter(isInDomain);
        const moneyValues = [];
        for (const row of scaleQuarterly) {
          if (Number.isFinite(row.salesTtm)) moneyValues.push(row.salesTtm);
          if (Number.isFinite(row.netProfitTtm)) moneyValues.push(row.netProfitTtm);
        }
        let minMoney = 0;
        let maxMoney = 0;
        for (const value of moneyValues) {
          if (value < minMoney) minMoney = value;
          if (value > maxMoney) maxMoney = value;
        }
        const lowerMoney = minMoney < 0 ? minMoney * 1.1 : 0;
        let upperMoney = maxMoney > 0 ? maxMoney * 1.1 : 0;
        if (lowerMoney === 0 && upperMoney === 0) {
          upperMoney = 1;
        }
        const leftDomain = [lowerMoney, upperMoney];
        const leftTicks = niceTicks(leftDomain[0], leftDomain[1], 4);
        const yLeft = linearScale(leftDomain, [plot.bottom, plot.top]);
        const baselineY = yLeft(0);

        const yRight = linearScale([0, 100], [plot.bottom, plot.top]);

        const barRows = quarterlyInDomain.length > 1 ? quarterlyInDomain : quarterly;
        const xPositions = barRows.map((row) => frame.xForDate(row.date));
        const barWidth = computeBarWidth(xPositions, {
          min: 3,
          max: 18,
          ratio: 0.62,
          maxGapRatio: 0.78,
        });

        const xTicks = buildDateTicks(
          tickDates.length > 0 ? tickDates : frame.dates,
          frame.xForDate,
          frame.width < 480 ? 4 : 7,
        ).map((tick) => ({ ...tick, label: formatMonthYear(tick.date) }));

        const activeIndex = frame.activeDate
          ? floorIndex(quarterlyDates, frame.activeDate)
          : -1;
        const activeQuarter = activeIndex >= 0 ? quarterly[activeIndex] : null;
        const activeQuarterX = activeQuarter ? frame.xForDate(activeQuarter.date) : null;

        return (
          <>
            <Pane
              top={plot.top}
              bottom={plot.bottom}
              left={plot.left}
              right={plot.right}
              yScale={yLeft}
              ticks={leftTicks}
              formatTick={(value) => formatCompactNumber(value, 1)}
              title="Revenue & Net Profit TTM (₹ Cr) · durability (%)"
              showXAxis
              xTicks={xTicks}
            />

            <g className="fdl-pane ltb-right-axis" aria-hidden="true">
              <line
                className="fdl-axis-line"
                x1={plot.right}
                x2={plot.right}
                y1={plot.top}
                y2={plot.bottom}
              />
              {[0, 50, 100].map((tick) => {
                const y = yRight(tick);
                return (
                  <g key={`right-tick-${tick}`}>
                    <line
                      className="fdl-axis-line"
                      x1={plot.right}
                      x2={plot.right + 4}
                      y1={y}
                      y2={y}
                    />
                    <text
                      className="fdl-axis-tick"
                      x={plot.right + 8}
                      y={y + 3}
                      textAnchor="start"
                    >
                      {`${formatNumber(tick, 0)}%`}
                    </text>
                  </g>
                );
              })}
            </g>

            <g clipPath={frame.plotClipPath}>
              <BarSeries
                data={quarterly}
                x={(row) => frame.xForDate(row.date)}
                y={(row) => (row.salesTtm == null ? null : yLeft(row.salesTtm))}
                value={(row) => row.salesTtm}
                baselineY={baselineY}
                width={barWidth}
                fill={COLORS.revenue}
                opacity={0.82}
                getKey={(row, index) => `sales-${row.date || index}`}
              />
              <BarSeries
                data={quarterly}
                x={(row) => frame.xForDate(row.date)}
                y={(row) => (row.netProfitTtm == null ? null : yLeft(row.netProfitTtm))}
                value={(row) => row.netProfitTtm}
                baselineY={baselineY}
                width={barWidth}
                fill={(row) => (
                  row.netProfitTtm < 0 ? COLORS.netProfitNegative : COLORS.netProfit
                )}
                opacity={0.95}
                getKey={(row, index) => `profit-${row.date || index}`}
              />

              <LineSeries
                data={quarterly}
                x={(row) => frame.xForDate(row.date)}
                y={(row) => (row.salesDurability == null ? null : yRight(row.salesDurability))}
                stroke={COLORS.salesDurability}
                strokeWidth={1.75}
              />
              <LineSeries
                data={quarterly}
                x={(row) => frame.xForDate(row.date)}
                y={(row) => (row.netProfitDurability == null ? null : yRight(row.netProfitDurability))}
                stroke={COLORS.netProfitDurability}
                strokeWidth={1.55}
              />
              <LineSeries
                data={quarterly}
                x={(row) => frame.xForDate(row.date)}
                y={(row) => (row.fundamentalsScore == null ? null : yRight(row.fundamentalsScore))}
                stroke={COLORS.fundamentalsScore}
                strokeWidth={1.25}
                strokeDasharray="4 3"
                opacity={0.9}
              />

              {activeQuarter && Number.isFinite(activeQuarterX) && (
                <>
                  {Number.isFinite(activeQuarter.salesDurability) && (
                    <PointMarker
                      x={activeQuarterX}
                      y={yRight(activeQuarter.salesDurability)}
                      size={3.6}
                      fill={COLORS.salesDurability}
                      stroke={COLORS.surface}
                      strokeWidth={1}
                    />
                  )}
                  {Number.isFinite(activeQuarter.netProfitDurability) && (
                    <PointMarker
                      x={activeQuarterX}
                      y={yRight(activeQuarter.netProfitDurability)}
                      size={3.6}
                      fill={COLORS.netProfitDurability}
                      stroke={COLORS.surface}
                      strokeWidth={1}
                    />
                  )}
                  {Number.isFinite(activeQuarter.fundamentalsScore) && (
                    <PointMarker
                      x={activeQuarterX}
                      y={yRight(activeQuarter.fundamentalsScore)}
                      size={3.2}
                      fill={COLORS.fundamentalsScore}
                      stroke={COLORS.surface}
                      strokeWidth={1}
                    />
                  )}
                </>
              )}
            </g>
          </>
        );
      }}
    </ChartFrame>
  );
}
