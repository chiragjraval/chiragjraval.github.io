import React, { useEffect, useMemo, useState } from 'react';
import {
  COLORS,
  ErrorState,
  ExpandableGrid,
  LoadingState,
  StatusBadge,
  SyncedChartGroup,
  nearestIndex,
} from '@common-screener';
import {
  buildBreakoutMatches,
  buildChartData,
} from '../utils/detailData.js';
import { hasCompleteOhlc } from '../utils/stockChartData.js';
import { filterBreakouts } from '../utils/breakoutFilters.js';
import {
  formatDate,
  formatPrice,
  formatScore,
  formatSignedPercent,
  formatWeeks,
} from '../utils/formatting.js';
import IndexPriceMomentumChart from './charts/IndexPriceMomentumChart.jsx';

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

function IndexTooltip({ activeDate, weekly, weeklyDates, breakouts }) {
  const weeklyIndex = nearestIndex(weeklyDates, activeDate);
  const row = weeklyIndex >= 0 ? weekly[weeklyIndex] : null;
  const matches = buildBreakoutMatches(breakouts, activeDate);

  return (
    <div className="ltb-tooltip">
      <div className="ltb-tooltip-head">
        <strong>{formatDate(activeDate)}</strong>
        <span>Week ending</span>
      </div>
      {row && (
        <div className="ltb-tooltip-grid">
          <TooltipRow label="Price" value={formatPrice(row.price)} />
          <TooltipRow label="EMA 50W trail" value={formatPrice(row.ema50)} />
          <TooltipRow label="Momentum score" value={formatScore(row.momentumScore)} />
        </div>
      )}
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

function indexBreakoutColumns() {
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

export default function IndexDetailPanel({
  detail,
  summaryIndex,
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
  const supportsOhlc = hasCompleteOhlc(chartData.weekly);
  const entity = detail?.entity || summaryIndex || {};
  const latestRow = chartData.weekly[chartData.weekly.length - 1] || null;
  const name = entity.name || summaryIndex?.name || entity.indexId || 'Index';
  const indexId = entity.indexId || summaryIndex?.indexId || '';
  const screenerLink = entity.screenerCompanyLink || summaryIndex?.screenerCompanyLink || null;
  const columns = useMemo(() => indexBreakoutColumns(), []);

  return (
    <div className="ltb-detail-panel">
      <div className="ltb-detail-head">
        <div className="ltb-detail-heading">
          <p className="ltb-detail-title">
            {name}
            {indexId && <span className="ltb-muted"> · {indexId}</span>}
          </p>
          <p className="ltb-detail-description">
            Index price and momentum history with peak breakout markers and EMA 50W trail exits.
            Fundamentals and volume are not shown for indices.
          </p>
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
            {formatPrice(summaryIndex?.latestPrice ?? latestRow?.price)}
          </span>
          <span className="ltb-chip">
            <span className="ltb-chip-label">Momentum</span>
            {formatScore(summaryIndex?.latestMomentumScore ?? latestRow?.momentumScore)}
          </span>
          <span className="ltb-chip">
            <span className="ltb-chip-label">Past breakouts</span>
            {summaryIndex?.breakoutCount ?? chartData.breakouts.length}
          </span>
        </div>
      </div>

      <div className="ltb-charts-card">
        <SyncedChartGroup
          dates={chartData.weeklyDates}
          zoomable
          renderTooltip={({ activeDate }) => (
            <IndexTooltip
              activeDate={activeDate}
              weekly={chartData.weekly}
              weeklyDates={chartData.weeklyDates}
              breakouts={visibleBreakouts}
            />
          )}
          className="ltb-synced-charts"
        >
          <div className="ltb-chart-legend" aria-label="Index chart legend">
            <LegendLine color={COLORS.price} label={supportsOhlc ? 'OHLC candles' : 'Price'} />
            <LegendLine color={COLORS.ema50} label="EMA 50W trail" dashed />
            <LegendLine color={COLORS.peak} label="Broken peak to breakout" dashed />
            <LegendMarker color={COLORS.entry} label="Breakout entry" direction="up" />
            <LegendMarker color={COLORS.exit} label="Exit" direction="down" />
          </div>
          <IndexPriceMomentumChart
            detail={detail}
            weekly={chartData.weekly}
            breakouts={visibleBreakouts}
            priceScaleMode={priceScaleMode}
          />
        </SyncedChartGroup>
      </div>

      <div className="ltb-detail-table">
        <p className="ltb-subheading">Past breakout summary</p>
        <ExpandableGrid
          columns={columns}
          rows={visibleBreakouts}
          getRowId={(row, index) => row.eventId || index}
          defaultSort={{ key: 'breakoutDate', direction: 'desc' }}
          ariaLabel={`${name} past breakouts`}
          emptyMessage="No past breakouts in this dataset."
        />
      </div>
    </div>
  );
}

export function IndexDetailLoader({
  detailFile,
  dataClient,
  summaryIndex,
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
      setState({ status: 'error', detail: null, error: new Error('This index has no detail file.') });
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
    return <LoadingState message="Loading index history…" />;
  }
  if (state.status === 'error') {
    return (
      <ErrorState
        title="Could not load index detail"
        message={state.error?.message || 'Unknown error'}
        onRetry={() => setRetryKey((key) => key + 1)}
      />
    );
  }
  return (
    <IndexDetailPanel
      detail={state.detail}
      summaryIndex={summaryIndex}
      priceScaleMode={priceScaleMode}
      sharedFilters={sharedFilters}
    />
  );
}
