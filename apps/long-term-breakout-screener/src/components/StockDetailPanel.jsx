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
  quarterly,
  quarterlyDates,
  breakouts,
}) {
  const weeklyIndex = nearestIndex(weeklyDates, activeDate);
  const weeklyRow = weeklyIndex >= 0 ? weekly[weeklyIndex] : null;
  const quarterIndex = floorIndex(quarterlyDates, activeDate);
  const quarterRow = quarterIndex >= 0 ? quarterly[quarterIndex] : null;
  const matches = buildBreakoutMatches(breakouts, activeDate);

  return (
    <div className="ltb-tooltip">
      <div className="ltb-tooltip-head">
        <strong>{formatDate(activeDate)}</strong>
        <span>Week ending</span>
      </div>

      {weeklyRow && (
        <div className="ltb-tooltip-grid">
          <TooltipRow label="Price" value={formatPrice(weeklyRow.price)} />
          <TooltipRow label="EMA 50W trail" value={formatPrice(weeklyRow.ema50)} />
          <TooltipRow
            label="Volume"
            value={weeklyRow.volume == null ? '—' : formatNumber(weeklyRow.volume, 0)}
          />
          <TooltipRow
            label="Volume EMA 50W"
            value={weeklyRow.volumeEma50 == null ? '—' : formatNumber(weeklyRow.volumeEma50, 0)}
          />
          <TooltipRow label="Momentum score" value={formatScore(weeklyRow.momentumScore)} />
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
          <p className="ltb-tooltip-empty">No reported quarter on or before this week.</p>
        )}
      </div>

      {matches.length > 0 && (
        <div className="ltb-tooltip-block">
          <p className="ltb-tooltip-block-title">Breakout</p>
          {matches.map((event, index) => {
            const flags = [];
            if (event.breakoutDate === activeDate) {
              flags.push('Entry week');
            }
            if (event.exitDate && event.exitDate === activeDate) {
              flags.push(event.status === 'OPEN' ? 'Latest week (open)' : 'Exit week');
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
  summaryStock,
  thisWeekEvents,
  priceScaleMode = 'log',
  sharedFilters,
}) {
  const chartData = useMemo(() => buildChartData(detail), [detail]);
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
        <SyncedChartGroup
          dates={chartData.weeklyDates}
          zoomable
          renderTooltip={({ activeDate }) => (
            <StockCombinedTooltip
              activeDate={activeDate}
              weekly={chartData.weekly}
              weeklyDates={chartData.weeklyDates}
              quarterly={chartData.quarterly}
              quarterlyDates={chartData.quarterlyDates}
              breakouts={visibleBreakouts}
            />
          )}
          className="ltb-synced-charts"
        >
          <div className="ltb-chart-legend" aria-label="Price chart legend">
            <LegendLine color={COLORS.price} label="Price" />
            <LegendLine color={COLORS.ema50} label="EMA 50W trail" dashed />
            <LegendLine color={COLORS.peak} label="Broken peak to breakout" dashed />
            <LegendLine color={COLORS.peakUnbroken} label="Unbroken peak" dashed />
            <LegendMarker color={COLORS.entry} label="Entry" direction="up" />
            <LegendMarker color={COLORS.exit} label="Exit / latest" direction="down" />
          </div>
          <StockPriceVolumeMomentumChart
            detail={detail}
            weekly={chartData.weekly}
            breakouts={visibleBreakouts}
            priceScaleMode={priceScaleMode}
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
  const cached = detailFile ? dataClient?.peekDetail?.(detailFile) : null;
  const [state, setState] = useState(() => (
    cached
      ? { status: 'ready', detail: cached, error: null }
      : { status: 'loading', detail: null, error: null }
  ));
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    if (!detailFile) {
      setState({ status: 'error', detail: null, error: new Error('This stock has no detail file.') });
      return undefined;
    }
    const existing = dataClient?.peekDetail?.(detailFile);
    if (existing) {
      setState({ status: 'ready', detail: existing, error: null });
      return undefined;
    }
    if (!dataClient) {
      setState({ status: 'error', detail: null, error: new Error('Data client is unavailable.') });
      return undefined;
    }

    const controller = new AbortController();
    setState({ status: 'loading', detail: null, error: null });
    dataClient.loadDetail(detailFile, { signal: controller.signal })
      .then((detail) => {
        setState({ status: 'ready', detail, error: null });
      })
      .catch((error) => {
        if (error?.name === 'AbortError') {
          return;
        }
        setState({ status: 'error', detail: null, error });
      });
    return () => controller.abort();
  }, [detailFile, dataClient, retryKey]);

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
      summaryStock={summaryStock}
      thisWeekEvents={thisWeekEvents}
      priceScaleMode={priceScaleMode}
      sharedFilters={sharedFilters}
    />
  );
}
