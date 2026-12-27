import React, { useMemo } from 'react';
import {
  AreaSeries,
  ChartFrame,
  COLORS,
  LineSeries,
  Pane,
  PointMarker,
  Segment,
  linearScale,
  logScale,
  logTicks,
  nearestIndex,
  niceTicks,
  paddedExtent,
} from '@common-screener';
import { parseWeekly } from '../../utils/detailData.js';
import { hasCompleteOhlc } from '../../utils/stockChartData.js';
import {
  INDEX_CHART_MARGINS,
  buildDateTicks,
  clampLabelPosition,
  computeBarWidth,
  splitPlotHeight,
} from '../../utils/chartLayout.js';
import {
  formatExitLabel,
  formatMonthYear,
  formatNumber,
} from '../../utils/formatting.js';
import CandlestickSeries from './CandlestickSeries.jsx';

function indexPriceTickFormatter(value) {
  return formatNumber(value, Math.abs(value) >= 1000 ? 0 : 1);
}

export default function IndexPriceMomentumChart({
  detail,
  weekly: weeklyProp,
  breakouts: breakoutsProp,
  priceScaleMode = 'log',
}) {
  const weekly = useMemo(() => weeklyProp || parseWeekly(detail), [weeklyProp, detail]);
  const weeklyDates = useMemo(() => weekly.map((row) => row.date).filter(Boolean), [weekly]);
  const breakouts = Array.isArray(breakoutsProp)
    ? breakoutsProp
    : (Array.isArray(detail?.breakouts) ? detail.breakouts : []);
  const peaks = Array.isArray(detail?.peaks) ? detail.peaks : [];
  const entity = detail?.entity || {};
  const asOfWeek = detail?.asOfWeek || weeklyDates[weeklyDates.length - 1] || null;
  const supportsOhlc = hasCompleteOhlc(weekly);

  return (
    <ChartFrame
      height={(width) => (width < 520 ? 420 : 500)}
      margins={INDEX_CHART_MARGINS}
      ariaLabel={`${entity.name || 'Index'} weekly price and momentum chart`}
    >
      {(frame) => {
        const { plot } = frame;
        const [pricePane, momentumPane] = splitPlotHeight(plot, [0.66, 0.34], 22);
        const domainStart = frame.domain?.[0];
        const domainEnd = frame.domain?.[1];
        const isInDomain = (date) => (
          date != null
          && (!domainStart || date >= domainStart)
          && (!domainEnd || date <= domainEnd)
        );
        const visibleWeekly = weekly.filter((row) => isInDomain(row.date));
        const scaleRows = visibleWeekly.length > 0 ? visibleWeekly : weekly;
        const visibleDates = weeklyDates.filter(isInDomain);
        const tickDates = visibleDates.length > 0 ? visibleDates : weeklyDates;

        const priceValues = [];
        for (const row of scaleRows) {
          if (supportsOhlc) {
            if (Number.isFinite(row.high)) priceValues.push(row.high);
            if (Number.isFinite(row.low)) priceValues.push(row.low);
            if (Number.isFinite(row.open)) priceValues.push(row.open);
            if (Number.isFinite(row.close)) priceValues.push(row.close);
          }
          if (Number.isFinite(row.price)) priceValues.push(row.price);
          if (Number.isFinite(row.ema50)) priceValues.push(row.ema50);
        }
        for (const peak of peaks) {
          if (!Number.isFinite(peak?.peakPrice) || !peak?.peakDate) {
            continue;
          }
          const peakEnd = peak.status === 'BROKEN' && peak.breakoutDate
            ? peak.breakoutDate
            : asOfWeek;
          const overlapsDomain = (!domainEnd || peak.peakDate <= domainEnd)
            && (!domainStart || !peakEnd || peakEnd >= domainStart);
          if (overlapsDomain) {
            priceValues.push(peak.peakPrice);
          }
        }
        for (const event of breakouts) {
          if (Number.isFinite(event?.entryPrice) && isInDomain(event.breakoutDate)) {
            priceValues.push(event.entryPrice);
          }
          if (Number.isFinite(event?.exitPrice) && isInDomain(event.exitDate)) {
            priceValues.push(event.exitPrice);
          }
        }
        const canUseLogPriceScale = priceScaleMode === 'log'
          && priceValues.length > 0
          && priceValues.every((value) => value > 0);
        let priceDomain;
        let priceTicks;
        let yPrice;
        if (canUseLogPriceScale) {
          const logValues = priceValues.map((value) => Math.log10(value));
          const [logMin, logMax] = paddedExtent(logValues, 0.06);
          priceDomain = [10 ** logMin, 10 ** logMax];
          priceTicks = logTicks(priceDomain[0], priceDomain[1], 4);
          yPrice = logScale(priceDomain, [pricePane.bottom, pricePane.top]);
        } else {
          priceDomain = paddedExtent(priceValues, 0.06);
          priceTicks = niceTicks(priceDomain[0], priceDomain[1], 4);
          yPrice = linearScale(priceDomain, [pricePane.bottom, pricePane.top]);
        }
        const yMomentum = linearScale([0, 100], [momentumPane.bottom, momentumPane.top]);

        const xTicks = buildDateTicks(
          tickDates,
          frame.xForDate,
          frame.width < 480 ? 4 : 7,
        ).map((tick) => ({ ...tick, label: formatMonthYear(tick.date) }));

        const activeIndex = frame.activeDate
          ? nearestIndex(weeklyDates, frame.activeDate)
          : -1;
        const activeRow = activeIndex >= 0 ? weekly[activeIndex] : null;
        const activeX = activeRow ? frame.xForDate(activeRow.date) : null;
        const barRows = scaleRows.length > 1 ? scaleRows : weekly;
        const xPositions = barRows.map((row) => frame.xForDate(row.date));
        const candleWidth = computeBarWidth(xPositions, { min: 2, max: 12, ratio: 0.62, maxGapRatio: 0.78 });

        return (
          <>
            <Pane
              top={pricePane.top}
              bottom={pricePane.bottom}
              left={plot.left}
              right={plot.right}
              yScale={yPrice}
              ticks={priceTicks}
              formatTick={indexPriceTickFormatter}
              title="Price"
            />
            <Pane
              top={momentumPane.top}
              bottom={momentumPane.bottom}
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
              {peaks.map((peak, index) => {
                if (!peak?.peakDate || !Number.isFinite(peak.peakPrice)) {
                  return null;
                }
                const endDate = peak.status === 'BROKEN' && peak.breakoutDate
                  ? peak.breakoutDate
                  : asOfWeek || weeklyDates[weeklyDates.length - 1];
                if (!endDate) {
                  return null;
                }
                const x1 = frame.xForDate(peak.peakDate);
                const x2 = frame.xForDate(endDate);
                const y = yPrice(peak.peakPrice);
                if (![x1, x2, y].every(Number.isFinite)) {
                  return null;
                }
                const broken = peak.status === 'BROKEN';
                return (
                  <Segment
                    key={`peak-${peak.peakDate}-${index}`}
                    x1={x1}
                    y1={y}
                    x2={Math.max(x1, x2)}
                    y2={y}
                    stroke={broken ? COLORS.peak : COLORS.peakUnbroken}
                    strokeWidth={broken ? 1.1 : 1}
                    strokeDasharray={broken ? '5 4' : '2 4'}
                    opacity={broken ? 0.42 : 0.3}
                  />
                );
              })}

              {supportsOhlc ? (
                <CandlestickSeries
                  rows={scaleRows}
                  x={(row) => frame.xForDate(row.date)}
                  y={(value) => yPrice(value)}
                  width={candleWidth}
                  wickWidth={1}
                />
              ) : (
                <LineSeries
                  data={weekly}
                  x={(row) => frame.xForDate(row.date)}
                  y={(row) => (row.price == null ? null : yPrice(row.price))}
                  stroke={COLORS.price}
                  strokeWidth={1.7}
                />
              )}
              <LineSeries
                data={weekly}
                x={(row) => frame.xForDate(row.date)}
                y={(row) => (row.ema50 == null ? null : yPrice(row.ema50))}
                stroke={COLORS.ema50}
                strokeWidth={1.25}
                strokeDasharray="4 3"
                opacity={0.92}
              />

              {breakouts.map((event, index) => {
                if (!event?.breakoutDate || !Number.isFinite(event.entryPrice)) {
                  return null;
                }
                const row = weekly.find((r) => r.date === event.breakoutDate);
                const candleLow = Number.isFinite(row?.low) ? row.low : (Number.isFinite(row?.close) ? row.close : (Number.isFinite(row?.price) ? row.price : event.entryPrice));
                const x = frame.xForDate(event.breakoutDate);
                const baseY = Number.isFinite(candleLow) ? yPrice(candleLow) : yPrice(event.entryPrice);
                const y = clampLabelPosition(baseY + 12, pricePane.top + 10, pricePane.bottom - 14);
                if (![x, y].every(Number.isFinite)) {
                  return null;
                }
                return (
                  <PointMarker
                    key={`entry-${event.eventId || index}`}
                    x={x}
                    y={y}
                    shape="triangle-up"
                    size={event.isLongTerm ? 4 : 3}
                    fill={event.isLongTerm ? COLORS.entry : COLORS.muted}
                    stroke={COLORS.surface}
                    strokeWidth={0.85}
                    opacity={event.isLongTerm ? 1 : 0.72}
                  />
                );
              })}
              {breakouts.map((event, index) => {
                if (
                  !event?.exitDate
                  || !Number.isFinite(event.exitPrice)
                  || !isInDomain(event.exitDate)
                ) {
                  return null;
                }
                const row = weekly.find((r) => r.date === event.exitDate);
                const candleLow = Number.isFinite(row?.low) ? row.low : (Number.isFinite(row?.close) ? row.close : (Number.isFinite(row?.price) ? row.price : event.exitPrice));
                const x = frame.xForDate(event.exitDate);
                const baseY = Number.isFinite(candleLow) ? yPrice(candleLow) : yPrice(event.exitPrice);
                const y = clampLabelPosition(baseY + 12, pricePane.top + 10, pricePane.bottom - 14);
                if (![x, y].every(Number.isFinite)) {
                  return null;
                }
                const textX = clampLabelPosition(x, plot.left + 2, plot.right - 2);
                const labelY = clampLabelPosition(y + 12, pricePane.top + 12, pricePane.bottom - 2);
                const pct = event.returnPct;
                const label = Number.isFinite(pct)
                  ? `${Math.abs(pct) < 0.05 ? '0' : (Math.abs(pct) >= 10 || Number.isInteger(Math.round(pct * 10) / 10) ? String(Math.round(pct)) : (Math.round(pct * 10) / 10).toFixed(1))}%`.replace(/^-0%$/, '0%')
                  : null;
                const labelClass = !Number.isFinite(pct) || Math.abs(pct) < 0.05
                  ? 'is-neutral'
                  : pct < 0 ? 'is-negative' : 'is-positive';
                return (
                  <React.Fragment key={`exit-${event.eventId || index}`}>
                    <PointMarker
                      x={x}
                      y={y}
                      shape="triangle-down"
                      size={event.isLongTerm ? 4 : 3}
                      fill={COLORS.exit}
                      stroke={COLORS.surface}
                      strokeWidth={0.85}
                      opacity={event.isLongTerm ? 1 : 0.78}
                    />
                    {label && (
                      <text
                        className={`ltb-exit-label ${labelClass}`}
                        x={textX}
                        y={labelY}
                        textAnchor="middle"
                      >
                        {label}
                      </text>
                    )}
                  </React.Fragment>
                );
              })}

              {activeRow && Number.isFinite(activeX) && (Number.isFinite(activeRow.close) || Number.isFinite(activeRow.price)) && (
                <PointMarker
                  x={activeX}
                  y={yPrice(Number.isFinite(activeRow.close) ? activeRow.close : activeRow.price)}
                  size={3.2}
                  fill={COLORS.price}
                  stroke={COLORS.surface}
                  strokeWidth={1}
                />
              )}

              <AreaSeries
                data={weekly}
                x={(row) => frame.xForDate(row.date)}
                y={(row) => (row.momentumScore == null ? null : yMomentum(row.momentumScore))}
                baselineY={momentumPane.bottom}
                fill={COLORS.momentumFill}
              />
              <LineSeries
                data={weekly}
                x={(row) => frame.xForDate(row.date)}
                y={(row) => (row.momentumScore == null ? null : yMomentum(row.momentumScore))}
                stroke={COLORS.momentum}
                strokeWidth={1.5}
              />
              {activeRow && Number.isFinite(activeX) && activeRow.momentumScore != null && (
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
