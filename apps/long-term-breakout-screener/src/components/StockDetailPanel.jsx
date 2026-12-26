import React, { useEffect, useMemo, useState } from 'react';
import {
  COLORS,
  ErrorState,
  ExpandableGrid,
  LoadingState,
  StatusBadge,
  SyncedChartGroup,
  floorIndex,
  nearestIndex,
} from '@common-screener';
import {
  buildBreakoutMatches,
  buildChartData,
} from '../utils/detailData.js';
import { filterBreakouts } from '../utils/breakoutFilters.js';
import {
  LTB_CHART_STYLE_OPTIONS,
  LTB_INDICATOR_OPTIONS,
  readChartPreferences,
  writeChartPreferences,
} from '../utils/chartPreferences.js';
import {
  getRowClose,
  getRowOhlc,
  hasCompleteOhlc,
  hasIndicatorValues,
  normalizeSupertrendDirection,
} from '../utils/stockChartData.js';
import {
  formatCrore,
  formatDate,
  formatNumber,
  formatPercent,
  formatPrice,
  formatQuarter,
  formatScore,
  formatSignedPercent,
  formatWeeks,
} from '../utils/formatting.js';
import StockPriceVolumeMomentumChart from './charts/StockPriceVolumeMomentumChart.jsx';
import FundamentalsChart from './charts/FundamentalsChart.jsx';

function LegendLine({ color, label, dashed = false }) {
  return (
    <span className="ltb-legend-item">
      <span
        className={`ltb-legend-swatch ltb-legend-line${dashed ? ' is-dashed' : ''}`}
        style={{ color }}
        aria-hidden="true"
      />
      {label}
    </span>
  );
}

function LegendBar({ color, label }) {
  return (
    <span className="ltb-legend-item">
      <span
        className="ltb-legend-swatch ltb-legend-bar"
        style={{ color }}
        aria-hidden="true"
      />
      {label}
    </span>
  );
}

function LegendMarker({ color, label, direction = 'up' }) {
  return (
    <span className="ltb-legend-item">
      <span
        className={`ltb-legend-marker is-${direction}`}
        style={{ color }}
        aria-hidden="true"
      />
      {label}
    </span>
  );
}

function TooltipRow({ label, value }) {
  return (
    <div className="ltb-tooltip-row">
      <span className="ltb-tooltip-label">{label}</span>
      <span className="ltb-tooltip-value">{value}</span>
    </div>
  );
}

function formatSupertrendValue(row) {
  if (!row || !Number.isFinite(row.supertrend)) {
    return '—';
  }
  const price = formatPrice(row.supertrend);
  const direction = normalizeSupertrendDirection(row.supertrendDirection);
  return direction ? `${price} · ${direction}` : price;
}

function indicatorSwatchStyle(key) {
  if (key === 'supertrend') {
    return {
      background: `linear-gradient(90deg, ${COLORS.supertrendUp} 50%, ${COLORS.supertrendDown} 50%)`,
    };
  }
  const color = {
    ema50High: COLORS.ema50High,
    ema50Close: COLORS.ema50Close,
    ema50Low: COLORS.ema50Low,
  }[key];
  return color ? { background: color } : undefined;
}

function deriveDailyFile(detailFile) {
  if (!detailFile || typeof detailFile !== 'string') {
    return '';
  }
  const match = detailFile.match(/^details\/stocks\/(.+)$/);
  return match ? `daily/stocks/${match[1]}` : '';
}

function AthBadge({ event }) {
  if (!event?.isAth) {
    return <span className="ltb-muted">—</span>;
  }
  return <StatusBadge label="ATH" tone="info" title="All-time-high breakout" />;
}

function HoldWeeksCell({ event }) {
  if (!event || !Number.isFinite(event.holdWeeks)) {
    return '—';
  }
  const status = event.status === 'OPEN' ? 'Open' : 'Closed';
  const label = `${status} trade held for ${event.holdWeeks} ${event.holdWeeks === 1 ? 'week' : 'weeks'}`;
  return (
    <span className="ltb-hold-value" title={label} aria-label={label}>
      {formatWeeks(event.holdWeeks)}
    </span>
  );
}

function StockCombinedTooltip({
  activeDate,
  weekly,
  weeklyDates,
  daily,
  dailyDates,
  quarterly,
  quarterlyDates,
  breakouts,
  duration,
  indicatorVisibility,
}) {
  const isDaily = duration === 'daily' && dailyDates.length > 0;
  const activeRows = isDaily ? daily : weekly;
  const activeDates = isDaily ? dailyDates : weeklyDates;
  const activeRowIndex = nearestIndex(activeDates, activeDate);
  const activeRow = activeRowIndex >= 0 ? activeRows[activeRowIndex] : null;
  const weeklyIndex = nearestIndex(weeklyDates, activeDate);
  const weeklyRow = weeklyIndex >= 0 ? weekly[weeklyIndex] : null;
  const quarterIndex = floorIndex(quarterlyDates, activeDate);
  const quarterRow = quarterIndex >= 0 ? quarterly[quarterIndex] : null;
  const matches = buildBreakoutMatches(breakouts, activeDate);
  const ohlc = getRowOhlc(activeRow);
  const close = getRowClose(activeRow);
  const indicators = indicatorVisibility || {};
  const showSupertrend = indicators.supertrend !== false;
  const showEmaHigh = indicators.ema50High !== false;
  const showEmaClose = indicators.ema50Close !== false;
  const showEmaLow = indicators.ema50Low !== false;

  return (
    <div className="ltb-tooltip">
      <div className="ltb-tooltip-head">
        <strong>{formatDate(activeDate)}</strong>
        <span>{isDaily ? 'Daily' : 'Week ending'}</span>
      </div>

      {activeRow && (
        <div className="ltb-tooltip-grid">
          {ohlc ? (
            <>
              <TooltipRow label="Open" value={formatPrice(ohlc.open)} />
              <TooltipRow label="High" value={formatPrice(ohlc.high)} />
              <TooltipRow label="Low" value={formatPrice(ohlc.low)} />
              <TooltipRow label="Close" value={formatPrice(ohlc.close)} />
            </>
          ) : (
            <TooltipRow label="Price" value={formatPrice(close)} />
          )}
          <TooltipRow
            label="Volume"
            value={activeRow.volume == null ? '—' : formatNumber(activeRow.volume, 0)}
          />
          {showSupertrend && (
            <TooltipRow label="Supertrend" value={formatSupertrendValue(activeRow)} />
          )}
          {showEmaHigh && (
            <TooltipRow label="EMA 50 high" value={formatPrice(activeRow.ema50High)} />
          )}
          {showEmaClose && (
            <TooltipRow label="EMA 50 close" value={formatPrice(activeRow.ema50)} />
          )}
          {showEmaLow && (
            <TooltipRow label="EMA 50 low" value={formatPrice(activeRow.ema50Low)} />
          )}
          <TooltipRow
            label="Volume EMA 50W"
            value={weeklyRow?.volumeEma50 == null
              ? '—'
              : formatNumber(weeklyRow.volumeEma50, 0)}
          />
          <TooltipRow
            label="Momentum score"
            value={formatScore(weeklyRow?.momentumScore)}
          />
        </div>
      )}

      <div className="ltb-tooltip-block">
        <p className="ltb-tooltip-block-title">
          Fundamentals
          {quarterRow ? ` · ${formatQuarter(quarterRow.date)}` : ''}
        </p>
        {quarterRow ? (
          <div className="ltb-tooltip-grid">
            <TooltipRow label="Sales TTM" value={formatCrore(quarterRow.salesTtm)} />
            <TooltipRow label="Net profit TTM" value={formatCrore(quarterRow.netProfitTtm)} />
            <TooltipRow
              label="Sales durability"
              value={quarterRow.salesDurability == null
                ? '—'
                : formatPercent(quarterRow.salesDurability, { digits: 1 })}
            />
            <TooltipRow
              label="Net profit durability"
              value={quarterRow.netProfitDurability == null
                ? '—'
                : formatPercent(quarterRow.netProfitDurability, { digits: 1 })}
            />
            <TooltipRow label="Fundamentals score" value={formatScore(quarterRow.fundamentalsScore)} />
          </div>
        ) : (
          <p className="ltb-tooltip-empty">
            No reported quarter on or before this {isDaily ? 'date' : 'week'}.
          </p>
        )}
      </div>

      {matches.length > 0 && (
        <div className="ltb-tooltip-block">
          <p className="ltb-tooltip-block-title">Breakout</p>
          {matches.map((event, index) => {
            const flags = [];
            if (event.breakoutDate === activeDate) {
              flags.push(isDaily ? 'Entry day' : 'Entry week');
            }
            if (event.exitDate && event.exitDate === activeDate) {
              flags.push(
                event.status === 'OPEN'
                  ? (isDaily ? 'Latest date (open)' : 'Latest week (open)')
                  : (isDaily ? 'Exit day' : 'Exit week'),
              );
            }
            if (
              event.breakoutDate
              && activeDate > event.breakoutDate
              && (!event.exitDate || activeDate < event.exitDate)
            ) {
              flags.push('Inside trade');
            }
            return (
              <div key={event.eventId || index} className="ltb-tooltip-breakout">
                <div className="ltb-tooltip-breakout-head">
                  <StatusBadge
                    label={event.isLongTerm ? 'Long-term' : 'Short-term'}
                    tone={event.isLongTerm ? 'brand' : 'neutral'}
                  />
                  {event.isAth && (
                    <StatusBadge label="ATH" tone="info" title="All-time-high breakout" />
                  )}
                  <StatusBadge status={event.status} />
                  {flags.length > 0 && <span className="ltb-tooltip-muted">{flags.join(' · ')}</span>}
                </div>
                <div className="ltb-tooltip-grid">
                  <TooltipRow label="Peak" value={`${formatDate(event.peakDate)} @ ${formatPrice(event.peakPrice)}`} />
                  <TooltipRow label="Entry" value={`${formatDate(event.breakoutDate)} @ ${formatPrice(event.entryPrice)}`} />
                  <TooltipRow label="Weeks to break" value={formatWeeks(event.weeksToBreak)} />
                  <TooltipRow label="Hold" value={formatWeeks(event.holdWeeks)} />
                  {Number.isFinite(event.returnPct) && (
                    <TooltipRow label="Total return" value={formatSignedPercent(event.returnPct)} />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function breakoutColumns() {
  return [
    {
      key: 'peakDate',
      header: 'Peak date',
      render: (row) => formatDate(row.peakDate),
    },
    {
      key: 'peakPrice',
      header: 'Peak price',
      align: 'right',
      render: (row) => formatPrice(row.peakPrice),
    },
    {
      key: 'breakoutDate',
      header: 'Breakout date',
      render: (row) => formatDate(row.breakoutDate),
    },
    {
      key: 'weeksToBreak',
      header: 'Weeks',
      align: 'right',
      render: (row) => formatWeeks(row.weeksToBreak),
    },
    {
      key: 'isLongTerm',
      header: 'Term',
      render: (row) => (
        <StatusBadge
          label={row.isLongTerm ? 'Long-term' : 'Short-term'}
          tone={row.isLongTerm ? 'brand' : 'neutral'}
        />
      ),
    },
    {
      key: 'isAth',
      header: 'ATH',
      align: 'center',
      render: (row) => <AthBadge event={row} />,
    },
    {
      key: 'momentumScore',
      header: 'Momentum',
      align: 'right',
      render: (row) => formatScore(row.momentumScore),
    },
    {
      key: 'fundamentalsScore',
      header: 'Fundamentals',
      align: 'right',
      render: (row) => formatScore(row.fundamentalsScore),
    },
    {
      key: 'entryPrice',
      header: 'Entry',
      align: 'right',
      render: (row) => formatPrice(row.entryPrice),
    },
    {
      key: 'exitDate',
      header: 'Exit date',
      render: (row) => formatDate(row.exitDate),
    },
    {
      key: 'exitPrice',
      header: 'Exit',
      align: 'right',
      render: (row) => formatPrice(row.exitPrice),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => <StatusBadge status={row.status} />,
    },
    {
      key: 'holdWeeks',
      header: 'Hold',
      align: 'right',
      render: (row) => <HoldWeeksCell event={row} />,
    },
    {
      key: 'returnPct',
      header: 'Return %',
      align: 'right',
      render: (row) => {
        if (!Number.isFinite(row.returnPct)) {
          return '—';
        }
        return (
          <span className={row.returnPct < 0 ? 'ltb-negative' : row.returnPct > 0 ? 'ltb-positive' : ''}>
            {formatSignedPercent(row.returnPct)}
          </span>
        );
      },
    },
  ];
}

export default function StockDetailPanel({
  detail,
  daily,
  summaryStock,
  thisWeekEvents,
  priceScaleMode = 'log',
  sharedFilters,
}) {
  const chartData = useMemo(() => buildChartData(detail, daily), [detail, daily]);
  const [preferences, setPreferences] = useState(() => readChartPreferences());
  const visibleBreakouts = useMemo(
    () => (sharedFilters
      ? filterBreakouts(chartData.breakouts, sharedFilters)
      : chartData.breakouts),
    [chartData.breakouts, sharedFilters],
  );
  const visibleThisWeekEvents = useMemo(
    () => (Array.isArray(thisWeekEvents) && sharedFilters
      ? filterBreakouts(thisWeekEvents, sharedFilters)
      : thisWeekEvents),
    [thisWeekEvents, sharedFilters],
  );
  const entity = detail?.entity || summaryStock || {};
  const latestRow = chartData.weekly[chartData.weekly.length - 1] || null;
  const latestQuarter = chartData.quarterly[chartData.quarterly.length - 1] || null;
  const companyName = entity.companyName || summaryStock?.companyName || entity.companyCode || 'Stock';
  const companyCode = entity.companyCode || summaryStock?.companyCode || '';
  const screenerLink = entity.screenerCompanyLink || summaryStock?.screenerCompanyLink || null;
  const dataQualityWarnings = Array.isArray(entity.dataQualityWarnings)
    ? entity.dataQualityWarnings
    : Array.isArray(summaryStock?.dataQualityWarnings)
      ? summaryStock.dataQualityWarnings
      : [];
  const columns = useMemo(() => breakoutColumns(), []);

  const hasDailyData = chartData.dailyDates.length > 0;
  const effectiveDuration = preferences.duration === 'daily' && hasDailyData
    ? 'daily'
    : 'weekly';
  const activeRows = effectiveDuration === 'daily' ? chartData.daily : chartData.weekly;
  const chartDates = effectiveDuration === 'daily'
    ? chartData.dailyDates
    : chartData.weeklyDates;
  const effectiveChartStyle = preferences.chartStyle !== 'closeLine'
    && hasCompleteOhlc(activeRows)
    ? preferences.chartStyle
    : 'closeLine';
  const indicatorAvailability = {
    supertrend: hasIndicatorValues(activeRows, 'supertrend'),
    ema50High: hasIndicatorValues(activeRows, 'ema50High'),
    ema50Close: hasIndicatorValues(activeRows, 'ema50'),
    ema50Low: hasIndicatorValues(activeRows, 'ema50Low'),
  };
  const visibility = preferences.indicatorVisibility;

  function savePreferences(updater) {
    setPreferences((current) => {
      const next = typeof updater === 'function' ? updater(current) : updater;
      writeChartPreferences(next);
      return next;
    });
  }

  function selectDuration(nextDuration) {
    if (nextDuration === 'daily' && !hasDailyData) {
      return;
    }
    savePreferences((current) => ({ ...current, duration: nextDuration }));
  }

  function selectChartStyle(nextStyle) {
    savePreferences((current) => ({ ...current, chartStyle: nextStyle }));
  }

  function toggleIndicator(key) {
    savePreferences((current) => ({
      ...current,
      indicatorVisibility: {
        ...current.indicatorVisibility,
        [key]: !current.indicatorVisibility[key],
      },
    }));
  }

  return (
    <div className="ltb-detail-panel">
      <div className="ltb-detail-head">
        <div className="ltb-detail-heading">
          <p className="ltb-detail-title">
            {companyName}
            {companyCode && <span className="ltb-muted"> · {companyCode}</span>}
          </p>
          {entity.description && <p className="ltb-detail-description">{entity.description}</p>}
          {screenerLink && (
            <a
              className="ltb-company-link"
              href={screenerLink}
              target="_blank"
              rel="noreferrer noopener"
            >
              View on Screener.in
            </a>
          )}
        </div>
        <div className="ltb-detail-stats">
          <span className="ltb-chip">
            <span className="ltb-chip-label">As of</span>
            {formatDate(detail?.asOfWeek)}
          </span>
          <span className="ltb-chip">
            <span className="ltb-chip-label">Latest price</span>
            {formatPrice(summaryStock?.latestPrice ?? latestRow?.price)}
          </span>
          <span className="ltb-chip">
            <span className="ltb-chip-label">Momentum</span>
            {formatScore(summaryStock?.latestMomentumScore ?? latestRow?.momentumScore)}
          </span>
          <span className="ltb-chip">
            <span className="ltb-chip-label">Fundamentals</span>
            {formatScore(summaryStock?.latestFundamentalsScore ?? latestQuarter?.fundamentalsScore)}
          </span>
        </div>
      </div>

      {dataQualityWarnings.length > 0 && (
        <div className="ltb-data-note ltb-data-warning-note" role="note">
          <strong>Price data quality notes:</strong>
          <ul>
            {dataQualityWarnings.map((warning, index) => (
              <li key={`${index}-${warning}`}>{warning}</li>
            ))}
          </ul>
        </div>
      )}

      {Array.isArray(visibleThisWeekEvents) && visibleThisWeekEvents.length > 0 && (
        <div className="ltb-week-events">
          <p className="ltb-subheading">Breakouts this week</p>
          <div className="ltb-week-event-list">
            {visibleThisWeekEvents.map((event, index) => (
              <div key={event.eventId || index} className="ltb-week-event">
                <StatusBadge
                  label={event.isLongTerm ? 'Long-term' : 'Short-term'}
                  tone={event.isLongTerm ? 'brand' : 'neutral'}
                />
                {event.isAth && (
                  <StatusBadge label="ATH" tone="info" title="All-time-high breakout" />
                )}
                <span>
                  Peak {formatDate(event.peakDate)} @ {formatPrice(event.peakPrice)} · broke{' '}
                  {formatDate(event.breakoutDate)} @ {formatPrice(event.entryPrice)} ·{' '}
                  {formatWeeks(event.weeksToBreak)}
                  {Number.isFinite(event.holdWeeks) && ` · Hold ${formatWeeks(event.holdWeeks)}`}
                </span>
                <StatusBadge status={event.status} />
                {Number.isFinite(event.returnPct) && (
                  <span className={event.returnPct < 0 ? 'ltb-negative' : 'ltb-positive'}>
                    {formatSignedPercent(event.returnPct)}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="ltb-charts-card">
        <div className="ltb-chart-controls" aria-label="Stock chart controls">
          <div className="ltb-chart-control-group">
            <span className="ltb-chart-control-label">Duration</span>
            <div className="ltb-segmented-control" role="group" aria-label="Chart duration">
              {[
                { id: 'daily', label: 'Daily' },
                { id: 'weekly', label: 'Weekly' },
              ].map((option) => {
                const active = effectiveDuration === option.id;
                const disabled = option.id === 'daily' && !hasDailyData;
                return (
                  <button
                    key={option.id}
                    type="button"
                    className={`ltb-segment-button${active ? ' is-active' : ''}`}
                    aria-pressed={active}
                    disabled={disabled}
                    title={disabled ? 'Daily data is unavailable for this stock.' : undefined}
                    onClick={() => selectDuration(option.id)}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="ltb-chart-control-group">
            <span className="ltb-chart-control-label">Style</span>
            <div className="ltb-segmented-control" role="group" aria-label="Chart style">
              {LTB_CHART_STYLE_OPTIONS.map((option) => {
                const active = preferences.chartStyle === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    className={`ltb-segment-button${active ? ' is-active' : ''}`}
                    aria-pressed={active}
                    onClick={() => selectChartStyle(option.id)}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="ltb-chart-control-group ltb-chart-control-group-indicators">
            <span className="ltb-chart-control-label">Indicators</span>
            <div className="ltb-indicator-controls" role="group" aria-label="Chart indicators">
              {LTB_INDICATOR_OPTIONS.map((option) => (
                <label key={option.id} className="ltb-indicator-toggle">
                  <input
                    type="checkbox"
                    checked={Boolean(visibility[option.id])}
                    onChange={() => toggleIndicator(option.id)}
                  />
                  <span
                    className="ltb-indicator-swatch"
                    style={indicatorSwatchStyle(option.id)}
                    aria-hidden="true"
                  />
                  <span>{option.label}</span>
                </label>
              ))}
            </div>
          </div>
        </div>

        <SyncedChartGroup
          dates={chartDates}
          zoomable
          renderTooltip={({ activeDate }) => (
            <StockCombinedTooltip
              activeDate={activeDate}
              weekly={chartData.weekly}
              weeklyDates={chartData.weeklyDates}
              daily={chartData.daily}
              dailyDates={chartData.dailyDates}
              quarterly={chartData.quarterly}
              quarterlyDates={chartData.quarterlyDates}
              breakouts={visibleBreakouts}
              duration={effectiveDuration}
              indicatorVisibility={visibility}
            />
          )}
          className="ltb-synced-charts"
        >
          <div className="ltb-chart-legend" aria-label="Price chart legend">
            <LegendLine
              color={COLORS.price}
              label={effectiveChartStyle === 'closeLine' ? 'Close' : 'OHLC candles'}
            />
            {visibility.supertrend && indicatorAvailability.supertrend && (
              <>
                <LegendLine color={COLORS.supertrendUp} label="Supertrend up" />
                <LegendLine color={COLORS.supertrendDown} label="Supertrend down" />
              </>
            )}
            {visibility.ema50High && indicatorAvailability.ema50High && (
              <LegendLine color={COLORS.ema50High} label="EMA 50 high" dashed />
            )}
            {visibility.ema50Close && indicatorAvailability.ema50Close && (
              <LegendLine color={COLORS.ema50Close} label="EMA 50 close" dashed />
            )}
            {visibility.ema50Low && indicatorAvailability.ema50Low && (
              <LegendLine color={COLORS.ema50Low} label="EMA 50 low" dashed />
            )}
            <LegendLine color={COLORS.peak} label="Broken peak to breakout" dashed />
            <LegendLine color={COLORS.peakUnbroken} label="Unbroken peak" dashed />
            <LegendMarker color={COLORS.entry} label="Entry" direction="up" />
            <LegendMarker color={COLORS.exit} label="Exit / latest" direction="down" />
          </div>
          <StockPriceVolumeMomentumChart
            detail={detail}
            weekly={chartData.weekly}
            daily={chartData.daily}
            breakouts={visibleBreakouts}
            priceScaleMode={priceScaleMode}
            duration={effectiveDuration}
            chartStyle={preferences.chartStyle}
            indicatorVisibility={visibility}
          />
          <div className="ltb-chart-legend ltb-chart-legend-fundamentals" aria-label="Fundamentals chart legend">
            <LegendBar color={COLORS.revenue} label="Revenue TTM" />
            <LegendBar color={COLORS.netProfit} label="Net profit TTM" />
            <LegendBar color={COLORS.netProfitNegative} label="Net loss TTM" />
            <LegendLine color={COLORS.salesDurability} label="Sales durability" />
            <LegendLine color={COLORS.netProfitDurability} label="Net profit durability" />
            <LegendLine color={COLORS.fundamentalsScore} label="Composite score" dashed />
          </div>
          <FundamentalsChart detail={detail} quarterly={chartData.quarterly} />
        </SyncedChartGroup>
      </div>

      <div className="ltb-detail-table">
        <p className="ltb-subheading">Past breakouts</p>
        <ExpandableGrid
          columns={columns}
          rows={visibleBreakouts}
          getRowId={(row, index) => row.eventId || index}
          defaultSort={{ key: 'breakoutDate', direction: 'desc' }}
          ariaLabel={`${companyName} past breakouts`}
          emptyMessage="No past breakouts in this dataset."
        />
      </div>
    </div>
  );
}

export function StockDetailLoader({
  detailFile,
  dataClient,
  summaryStock,
  thisWeekEvents,
  priceScaleMode = 'log',
  sharedFilters,
}) {
  const summaryDailyFile = summaryStock?.dailyFile || '';
  const cached = detailFile ? dataClient?.peekDetail?.(detailFile) : null;
  const cachedDailyFile = summaryDailyFile || cached?.dailyFile || deriveDailyFile(detailFile);
  const cachedDaily = cachedDailyFile ? dataClient?.peekDaily?.(cachedDailyFile) : null;
  const [state, setState] = useState(() => (
    cached
      ? { status: 'ready', detail: cached, daily: cachedDaily, error: null }
      : { status: 'loading', detail: null, daily: null, error: null }
  ));
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    if (!detailFile) {
      setState({
        status: 'error',
        detail: null,
        daily: null,
        error: new Error('This stock has no detail file.'),
      });
      return undefined;
    }
    if (!dataClient) {
      setState({
        status: 'error',
        detail: null,
        daily: null,
        error: new Error('Data client is unavailable.'),
      });
      return undefined;
    }

    const existing = dataClient.peekDetail?.(detailFile);
    const dailyFile = summaryDailyFile || existing?.dailyFile || deriveDailyFile(detailFile);
    const existingDaily = existing && dailyFile
      ? dataClient.peekDaily?.(dailyFile) || null
      : null;
    if (existing) {
      if (!dailyFile || existingDaily || typeof dataClient.loadDaily !== 'function') {
        setState({
          status: 'ready',
          detail: existing,
          daily: existingDaily,
          error: null,
        });
        return undefined;
      }
    }

    const controller = new AbortController();
    let disposed = false;
    const requestDaily = () => {
      if (!dailyFile || typeof dataClient.loadDaily !== 'function') {
        return Promise.resolve(null);
      }
      return dataClient.loadDaily(dailyFile, { signal: controller.signal })
        .catch((error) => {
          if (error?.name === 'AbortError') {
            throw error;
          }
          return null;
        });
    };

    if (existing) {
      setState({ status: 'ready', detail: existing, daily: null, error: null });
      requestDaily()
        .then((daily) => {
          if (disposed) {
            return;
          }
          setState({ status: 'ready', detail: existing, daily, error: null });
        })
        .catch((error) => {
          if (disposed || error?.name === 'AbortError') {
            return;
          }
          setState({ status: 'ready', detail: existing, daily: null, error: null });
        });
      return () => {
        disposed = true;
        controller.abort();
      };
    }

    setState({ status: 'loading', detail: null, daily: null, error: null });
    Promise.all([
      dataClient.loadDetail(detailFile, { signal: controller.signal }),
      requestDaily(),
    ])
      .then(([detail, daily]) => {
        if (disposed) {
          return;
        }
        setState({ status: 'ready', detail, daily, error: null });
      })
      .catch((error) => {
        if (disposed || error?.name === 'AbortError') {
          return;
        }
        setState({ status: 'error', detail: null, daily: null, error });
      });
    return () => {
      disposed = true;
      controller.abort();
    };
  }, [detailFile, summaryDailyFile, dataClient, retryKey]);

  if (state.status === 'loading') {
    return <LoadingState message="Loading stock history…" />;
  }
  if (state.status === 'error') {
    return (
      <ErrorState
        title="Could not load stock detail"
        message={state.error?.message || 'Unknown error'}
        onRetry={() => setRetryKey((key) => key + 1)}
      />
    );
  }
  return (
    <StockDetailPanel
      detail={state.detail}
      daily={state.daily}
      summaryStock={summaryStock}
      thisWeekEvents={thisWeekEvents}
      priceScaleMode={priceScaleMode}
      sharedFilters={sharedFilters}
    />
  );
}
