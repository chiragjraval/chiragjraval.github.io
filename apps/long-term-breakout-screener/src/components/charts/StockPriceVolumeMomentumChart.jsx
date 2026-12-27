import React, { useMemo } from 'react';
import {
  AreaSeries,
  BarSeries,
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
import { parseDaily, parseWeekly } from '../../utils/detailData.js';
import {
  LTB_CHART_STYLE_OPTIONS,
  LTB_CHART_STYLES,
  normalizeIndicatorVisibility,
} from '../../utils/chartPreferences.js';
import {
  STOCK_CHART_MARGINS,
  VOLUME_CANDLE_LAYOUT_DEFAULTS,
  buildDateTicks,
  clampLabelPosition,
  computeBarWidth,
  createVolumeCandleXScale,
  filterRowsInDomain,
  splitPlotHeight,
} from '../../utils/chartLayout.js';
import {
  buildSupertrendSegments,
  collectPriceDomainValues,
  getRowClose,
  hasCompleteOhlc,
  hasIndicatorValues,
} from '../../utils/stockChartData.js';
import {
  formatCompactNumber,
  formatExitLabel,
  formatMonthYear,
  formatNumber,
  formatShortDate,
} from '../../utils/formatting.js';
import CandlestickSeries from './CandlestickSeries.jsx';

function priceTickFormatter(value) {
  return formatNumber(value, Math.abs(value) >= 1000 ? 0 : 1);
}

function styleLabel(style) {
  return LTB_CHART_STYLE_OPTIONS.find((option) => option.id === style)?.label || style;
}

export default function StockPriceVolumeMomentumChart({
  id,
  detail,
  weekly: weeklyProp,
  daily: dailyProp,
  breakouts: breakoutsProp,
  priceScaleMode = 'log',
  duration = 'weekly',
  chartStyle = 'volumeCandles',
  indicatorVisibility,
}) {
  const weekly = useMemo(() => weeklyProp || parseWeekly(detail), [weeklyProp, detail]);
  const dailyDocument = useMemo(() => {
    if (Array.isArray(dailyProp)) {
      return null;
    }
    return dailyProp || null;
  }, [dailyProp]);
  const daily = useMemo(() => (
    Array.isArray(dailyProp) ? dailyProp : parseDaily(dailyDocument)
  ), [dailyProp, dailyDocument]);
  const weeklyDates = useMemo(() => weekly.map((row) => row.date).filter(Boolean), [weekly]);
  const dailyDates = useMemo(() => daily.map((row) => row.date).filter(Boolean), [daily]);
  const effectiveDuration = duration === 'daily' && dailyDates.length > 0 ? 'daily' : 'weekly';
  const activeRows = effectiveDuration === 'daily' ? daily : weekly;
  const activeDates = effectiveDuration === 'daily' ? dailyDates : weeklyDates;
  const requestedStyle = LTB_CHART_STYLES.includes(chartStyle) ? chartStyle : 'volumeCandles';
  const resolvedStyle = requestedStyle !== 'closeLine' && hasCompleteOhlc(activeRows)
    ? requestedStyle
    : 'closeLine';
  const volumeXResolver = useMemo(() => {
    if (resolvedStyle !== 'volumeCandles') {
      return undefined;
    }
    return (context) => createVolumeCandleXScale(activeRows, {
      ...VOLUME_CANDLE_LAYOUT_DEFAULTS,
      ...context,
    });
  }, [resolvedStyle, activeRows]);
  const visibility = useMemo(
    () => normalizeIndicatorVisibility(indicatorVisibility),
    [indicatorVisibility],
  );
  const breakouts = useMemo(
    () => (Array.isArray(breakoutsProp)
      ? breakoutsProp
      : (Array.isArray(detail?.breakouts) ? detail.breakouts : [])),
    [breakoutsProp, detail?.breakouts],
  );
  const peaks = useMemo(
    () => (Array.isArray(detail?.peaks) ? detail.peaks : []),
    [detail?.peaks],
  );
  const entity = detail?.entity || {};
  const asOfWeek = detail?.asOfWeek || weeklyDates[weeklyDates.length - 1] || null;
  const supertrendSegments = useMemo(
    () => buildSupertrendSegments(activeRows),
    [activeRows],
  );
  const hasWeeklyVolumeEma = useMemo(
    () => weekly.some((row) => Number.isFinite(row.volumeEma50)),
    [weekly],
  );
  const peakMarkers = useMemo(() => peaks
    .map((peak, index) => ({
      peak,
      index,
      endDate: peak?.status === 'BROKEN' && peak.breakoutDate
        ? peak.breakoutDate
        : asOfWeek || weeklyDates[weeklyDates.length - 1],
    }))
    .filter(({ peak, endDate }) => (
      Boolean(peak?.peakDate)
      && Number.isFinite(peak.peakPrice)
      && Boolean(endDate)
    )), [peaks, asOfWeek, weeklyDates]);
  // Trade marker descriptors only change with weekly breakout inputs, not with
  // presentation toggles such as chart style, duration, or indicator visibility.
  const tradeMarkers = useMemo(() => {
    const entries = [];
    const exits = [];
    breakouts.forEach((event, index) => {
      const markerKey = event?.eventId || index;
      if (event?.breakoutDate && Number.isFinite(event.entryPrice)) {
        entries.push({
          key: `entry-${markerKey}`,
          date: event.breakoutDate,
          price: event.entryPrice,
          isLongTerm: Boolean(event.isLongTerm),
        });
      }
      if (event?.exitDate && Number.isFinite(event.exitPrice)) {
        exits.push({
          key: `exit-${markerKey}`,
          date: event.exitDate,
          price: event.exitPrice,
          isLongTerm: Boolean(event.isLongTerm),
          label: formatExitLabel(event),
          isNegative: event.returnPct < 0,
        });
      }
    });
    return { entries, exits };
  }, [breakouts]);
  const visibleIndicatorLabels = useMemo(() => {
    const labels = [];
    if (visibility.supertrend && hasIndicatorValues(activeRows, 'supertrend')) {
      labels.push('Supertrend');
    }
    if (visibility.ema50High && hasIndicatorValues(activeRows, 'ema50High')) {
      labels.push('EMA 50 high');
    }
    if (visibility.ema50Close && hasIndicatorValues(activeRows, 'ema50')) {
      labels.push('EMA 50 close');
    }
    if (visibility.ema50Low && hasIndicatorValues(activeRows, 'ema50Low')) {
      labels.push('EMA 50 low');
    }
    return labels;
  }, [activeRows, visibility]);
  const indicatorLabel = visibleIndicatorLabels.length > 0
    ? ` with ${visibleIndicatorLabels.join(', ')}`
    : '';
  const priceScaleLabel = priceScaleMode === 'linear' ? 'linear' : 'logarithmic';
  const chartAriaLabel = `${entity.companyName || entity.companyCode || 'Stock'} ${effectiveDuration} ${styleLabel(resolvedStyle).toLowerCase()} price, volume and momentum chart${indicatorLabel}, ${priceScaleLabel} price scale`;

  return (
    <ChartFrame
      id={id}
      height={(width) => (width < 520 ? 480 : 580)}
      margins={STOCK_CHART_MARGINS}
      ariaLabel={chartAriaLabel}
      resolveXMapping={volumeXResolver}
    >
      {(frame) => {
        const { plot } = frame;
        const [pricePane, volumePane, momentumPane] = splitPlotHeight(
          plot,
          [0.56, 0.22, 0.22],
          22,
        );
        const domainStart = frame.domain?.[0];
        const domainEnd = frame.domain?.[1];
        const isInDomain = (date) => (
          date != null
          && (!domainStart || date >= domainStart)
          && (!domainEnd || date <= domainEnd)
        );
        const visibleRows = filterRowsInDomain(activeRows, frame.domain);
        const scaleRows = visibleRows.length > 0 ? visibleRows : activeRows;
        const visibleDates = activeDates.filter(isInDomain);
        const tickDates = visibleDates.length > 0 ? visibleDates : activeDates;

        const priceValues = collectPriceDomainValues(scaleRows, visibility);
        const volumeValues = [];
        for (const row of scaleRows) {
          if (Number.isFinite(row.volume)) {
            volumeValues.push(row.volume);
          }
        }
        for (const { peak, endDate } of peakMarkers) {
          const overlapsDomain = (!domainEnd || peak.peakDate <= domainEnd)
            && (!domainStart || endDate >= domainStart);
          if (overlapsDomain) {
            priceValues.push(peak.peakPrice);
          }
        }
        for (const marker of tradeMarkers.entries) {
          if (isInDomain(marker.date)) {
            priceValues.push(marker.price);
          }
        }
        for (const marker of tradeMarkers.exits) {
          if (isInDomain(marker.date)) {
            priceValues.push(marker.price);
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

        const maxVolume = volumeValues.length > 0 ? Math.max(...volumeValues) : 1;
        const volumeDomain = [0, Math.max(1, maxVolume * 1.12)];
        const volumeTicks = niceTicks(volumeDomain[0], volumeDomain[1], 2);
        const yVolume = linearScale(volumeDomain, [volumePane.bottom, volumePane.top]);

        const yMomentum = linearScale([0, 100], [momentumPane.bottom, momentumPane.top]);

        const scaleXPositions = scaleRows.map((row) => frame.xForDate(row.date));
        const barWidth = computeBarWidth(
          scaleXPositions,
          { min: 0.6, max: 6, ratio: 0.7 },
        );
        const simpleBaseline = computeBarWidth(
          scaleXPositions,
          { min: 1.2, max: 12, ratio: 0.42 },
        );
        const volumeLayoutByDate = resolvedStyle === 'volumeCandles'
          ? frame.xMapping?.byDate
          : null;
        const candleWidths = resolvedStyle === 'closeLine'
          ? []
          : resolvedStyle === 'volumeCandles'
            ? scaleRows.map((row) => {
              const entry = volumeLayoutByDate?.get(String(row.date));
              return entry && Number.isFinite(entry.width)
                ? entry.width
                : simpleBaseline;
            })
            : scaleRows.map(() => simpleBaseline);
        const tickFormatter = effectiveDuration === 'daily'
          ? formatShortDate
          : formatMonthYear;
        const xTicks = buildDateTicks(
          tickDates,
          frame.xForDate,
          frame.width < 480 ? 4 : 7,
        ).map((tick) => ({ ...tick, label: tickFormatter(tick.date) }));

        const activeIndex = frame.activeDate
          ? nearestIndex(activeDates, frame.activeDate)
          : -1;
        const activeRow = activeIndex >= 0 ? activeRows[activeIndex] : null;
        const activeX = activeRow ? frame.xForDate(activeRow.date) : null;
        const activeClose = activeRow ? getRowClose(activeRow) : null;

        return (
          <>
            <Pane
              top={pricePane.top}
              bottom={pricePane.bottom}
              left={plot.left}
              right={plot.right}
              yScale={yPrice}
              ticks={priceTicks}
              formatTick={priceTickFormatter}
              title="Price (₹)"
            />
            <Pane
              top={volumePane.top}
              bottom={volumePane.bottom}
              left={plot.left}
              right={plot.right}
              yScale={yVolume}
              ticks={volumeTicks}
              formatTick={(value) => formatCompactNumber(value, 1)}
              title="Volume"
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
              {peakMarkers.map(({ peak, endDate, index }) => {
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
                    opacity={broken ? 0.45 : 0.3}
                  />
                );
              })}

              {resolvedStyle === 'closeLine' ? (
                <LineSeries
                  data={activeRows}
                  x={(row) => frame.xForDate(row.date)}
                  y={(row) => {
                    const close = getRowClose(row);
                    return close == null ? null : yPrice(close);
                  }}
                  stroke={COLORS.price}
                  strokeWidth={1.7}
                />
              ) : (
                <CandlestickSeries
                  rows={scaleRows}
                  x={(row) => frame.xForDate(row.date)}
                  y={(value) => yPrice(value)}
                  widths={candleWidths}
                  wickWidth={resolvedStyle === 'volumeCandles' ? 1.1 : 1}
                />
              )}

              {visibility.supertrend && supertrendSegments.map((segment, index) => (
                <LineSeries
                  key={`supertrend-${segment.direction}-${segment.data[0]?.date || index}`}
                  data={segment.data}
                  x={(row) => frame.xForDate(row.date)}
                  y={(row) => (Number.isFinite(row.supertrend) && row.supertrend > 0 ? yPrice(row.supertrend) : null)}
                  stroke={segment.direction === 'UP'
                    ? COLORS.supertrendUp
                    : COLORS.supertrendDown}
                  strokeWidth={1.5}
                  opacity={0.95}
                />
              ))}
              {visibility.ema50High && (
                <LineSeries
                  data={activeRows}
                  x={(row) => frame.xForDate(row.date)}
                  y={(row) => (Number.isFinite(row.ema50High) && row.ema50High > 0 ? yPrice(row.ema50High) : null)}
                  stroke={COLORS.ema50High}
                  strokeWidth={1.2}
                  strokeDasharray="4 3"
                  opacity={0.92}
                />
              )}
              {visibility.ema50Close && (
                <LineSeries
                  data={activeRows}
                  x={(row) => frame.xForDate(row.date)}
                  y={(row) => (Number.isFinite(row.ema50) && row.ema50 > 0 ? yPrice(row.ema50) : null)}
                  stroke={COLORS.ema50Close}
                  strokeWidth={1.2}
                  strokeDasharray="4 3"
                  opacity={0.92}
                />
              )}
              {visibility.ema50Low && (
                <LineSeries
                  data={activeRows}
                  x={(row) => frame.xForDate(row.date)}
                  y={(row) => (Number.isFinite(row.ema50Low) && row.ema50Low > 0 ? yPrice(row.ema50Low) : null)}
                  stroke={COLORS.ema50Low}
                  strokeWidth={1.2}
                  strokeDasharray="4 3"
                  opacity={0.92}
                />
              )}

              {tradeMarkers.entries.map((marker) => {
                const x = frame.xForDate(marker.date);
                const y = yPrice(marker.price);
                if (![x, y].every(Number.isFinite)) {
                  return null;
                }
                return (
                  <PointMarker
                    key={marker.key}
                    x={x}
                    y={y}
                    shape="triangle-up"
                    size={marker.isLongTerm ? 4.2 : 2.8}
                    fill={marker.isLongTerm ? COLORS.entry : COLORS.muted}
                    stroke={COLORS.surface}
                    strokeWidth={0.85}
                    opacity={marker.isLongTerm ? 1 : 0.72}
                  />
                );
              })}

              {tradeMarkers.exits.map((marker) => {
                if (!isInDomain(marker.date)) {
                  return null;
                }
                const x = frame.xForDate(marker.date);
                const y = yPrice(marker.price);
                if (![x, y].every(Number.isFinite)) {
                  return null;
                }
                const anchor = x > plot.right - 110
                  ? 'end'
                  : x < plot.left + 110
                    ? 'start'
                    : 'middle';
                const textX = clampLabelPosition(x, plot.left + 2, plot.right - 2);
                const preferredY = y - 9;
                const labelY = clampLabelPosition(
                  preferredY < pricePane.top + 12 ? y + 17 : preferredY,
                  pricePane.top + 11,
                  pricePane.bottom - 5,
                );
                const exitSize = marker.isLongTerm ? 4.2 : 3.4;
                return (
                  <React.Fragment key={marker.key}>
                    <PointMarker
                      x={x}
                      y={y}
                      shape="triangle-down"
                      size={exitSize}
                      fill={COLORS.exit}
                      stroke={COLORS.surface}
                      strokeWidth={0.85}
                      opacity={marker.isLongTerm ? 1 : 0.78}
                    />
                    {marker.label && (
                      <text
                        className={`ltb-exit-label ${marker.isNegative ? 'is-negative' : 'is-positive'}`}
                        x={textX}
                        y={labelY}
                        textAnchor={anchor}
                      >
                        {marker.label}
                      </text>
                    )}
                  </React.Fragment>
                );
              })}

              {resolvedStyle === 'closeLine'
                && activeRow
                && Number.isFinite(activeX)
                && activeClose != null && (
                <PointMarker
                  x={activeX}
                  y={yPrice(activeClose)}
                  size={3.2}
                  fill={COLORS.price}
                  stroke={COLORS.surface}
                  strokeWidth={1}
                />
              )}

              <BarSeries
                data={activeRows}
                x={(row) => frame.xForDate(row.date)}
                y={(row) => (Number.isFinite(row.volume) ? yVolume(row.volume) : null)}
                value={(row) => row.volume}
                baselineY={volumePane.bottom}
                width={barWidth}
                fill={COLORS.volume}
                opacity={0.65}
              />
              {hasWeeklyVolumeEma && (
                <LineSeries
                  data={weekly}
                  x={(row) => frame.xForDate(row.date)}
                  y={(row) => (Number.isFinite(row.volumeEma50) ? yVolume(row.volumeEma50) : null)}
                  stroke={COLORS.volumeEma}
                  strokeWidth={1.15}
                  opacity={0.9}
                />
              )}

              <AreaSeries
                data={weekly}
                x={(row) => frame.xForDate(row.date)}
                y={(row) => (Number.isFinite(row.momentumScore) ? yMomentum(row.momentumScore) : null)}
                baselineY={momentumPane.bottom}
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
