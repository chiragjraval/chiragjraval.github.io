import React, { useEffect, useMemo, useState } from 'react';
import {
  COLORS,
  ErrorState,
  ExpandableGrid,
  LoadingState,
  StatusBadge,
} from '@common-screener';
import {
  buildChartData,
} from '../utils/detailData.js';
import { hasMeaningfulOhlc } from '../utils/stockChartData.js';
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
    return <span className="ltb-muted">â€”</span>;
  }
  return <StatusBadge label="ATH" tone="info" title="All-time-high breakout" />;
}

function HoldWeeksCell({ event }) {
  if (!event || !Number.isFinite(event.holdWeeks)) {
    return '—';
  }
  const status = event.status === 'OPEN' ? 'Open' : event.status === 'PENDING_ENTRY' ? 'Pending' : 'Closed';
  const label = `${status} trade held for ${event.holdWeeks} ${event.holdWeeks === 1 ? 'week' : 'weeks'}`;
  return (
    <span className="ltb-hold-value" title={label} aria-label={label}>
      {formatWeeks(event.holdWeeks)}
    </span>
  );
}

function formatPct(value) {
  return Number.isFinite(value) ? `${Number(value).toFixed(0)}%` : '—';
}
function qualityLabel(strength, pct) {
  if (!strength && !Number.isFinite(pct)) return '—';
  return `${strength || '—'} (${formatPct(pct)})`;
}
function followUpLabel(row) {
  if (!row?.followUpDate && !row?.followUpType) return '—';
  const type = row.followUpType === 'case1' ? 'C1' : row.followUpType === 'case2' ? 'C2' : '';
  const date = formatDate(row.followUpDate);
  return type ? `${type} ${date}` : date;
}

function caseFollowUpLabel(row, n) {
  const date = row?.[`followUpCase${n}Date`];
  if (!date) return '—';
  const candle = qualityLabel(row[`followUpCase${n}CandleStrength`], row[`followUpCase${n}BodyPct`]);
  const vol = qualityLabel(row[`followUpCase${n}VolumeStrength`], row[`followUpCase${n}VolumePct`]);
  return `${formatDate(date)} · candle ${candle} · vol ${vol}`;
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
      key: 'entryDate',
      header: 'Entry date',
      render: (row) => formatDate(row.entryDate),
    },
    {
      key: 'breakoutCandleStrength',
      header: 'B/O candle',
      render: (row) => qualityLabel(row.breakoutCandleStrength, row.breakoutBodyPct),
    },
    {
      key: 'breakoutVolumeStrength',
      header: 'B/O volume',
      render: (row) => qualityLabel(row.breakoutVolumeStrength, row.breakoutVolumePct),
    },
    {
      key: 'followUpCase1Date',
      header: 'Case 1 (close>BO high)',
      render: (row) => caseFollowUpLabel(row, 1),
    },
    {
      key: 'followUpCase2Date',
      header: 'Case 2 (pullback to peak)',
      render: (row) => caseFollowUpLabel(row, 2),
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
          return 'â€”';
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
  onPriceScaleChange,
  sharedFilters,
}) {
  const [scaleMode, setScaleMode] = useState(priceScaleMode);
  useEffect(() => { setScaleMode(priceScaleMode); }, [priceScaleMode]);
  const [detailTab, setDetailTab] = useState('price');
  const chartData = useMemo(() => buildChartData(detail), [detail]);
  const visibleBreakouts = useMemo(
    () => (sharedFilters
      ? filterBreakouts(chartData.breakouts, sharedFilters)
      : chartData.breakouts),
    [chartData.breakouts, sharedFilters],
  );
  const supportsOhlc = hasMeaningfulOhlc(chartData.weekly);
  const entity = detail?.entity || summaryIndex || {};
  const latestRow = chartData.weekly[chartData.weekly.length - 1] || null;
  const name = entity.name || summaryIndex?.name || entity.indexId || 'Index';
  const indexId = entity.indexId || summaryIndex?.indexId || '';
  const screenerLink = entity.screenerCompanyLink || summaryIndex?.screenerCompanyLink || null;
  const columns = useMemo(() => indexBreakoutColumns(), []);

  return (
    <div className="ltb-detail-panel">
      <div className="ltb-detail-tabs" role="tablist" aria-label="Index detail tabs">
        <button type="button" role="tab" aria-selected={detailTab === 'price'} className={`ltb-detail-tab${detailTab === 'price' ? ' is-active' : ''}`} onClick={() => setDetailTab('price')}>Price</button>
        <button type="button" role="tab" aria-selected={detailTab === 'breakouts'} className={`ltb-detail-tab${detailTab === 'breakouts' ? ' is-active' : ''}`} onClick={() => setDetailTab('breakouts')}>Past breakouts</button>
      </div>

      {detailTab === 'price' && (
        <div className="ltb-detail-tab-panel ltb-detail-tab-panel-inner is-active">
          <div className="ltb-charts-card">
            <div className="ltb-chart-controls ltb-chart-controls-row" role="group" aria-label="Index chart controls">
              <div className="ltb-chart-control-group">
                <div className="ltb-segmented-control" role="group" aria-label="Price scale">
                  <button type="button" className={`ltb-segment-button${scaleMode !== 'linear' ? ' is-active' : ''}`} aria-pressed={scaleMode !== 'linear'} onClick={() => { setScaleMode('log'); onPriceScaleChange?.('log'); }}>Log</button>
                  <button type="button" className={`ltb-segment-button${scaleMode === 'linear' ? ' is-active' : ''}`} aria-pressed={scaleMode === 'linear'} onClick={() => { setScaleMode('linear'); onPriceScaleChange?.('linear'); }}>Linear</button>
                </div>
              </div>
            </div>
            <div className="ltb-synced-charts ltb-index-chart-stack">
              <div className="ltb-chart-legend" aria-label="Index chart legend">
                <LegendLine color={COLORS.price} label={supportsOhlc ? 'OHLC candles' : 'Price'} />
                <LegendLine color={COLORS.ema50} label="EMA 50W trail" dashed />
                <LegendLine color={COLORS.peak} label="Broken peak to breakout" dashed />
                <LegendMarker color={COLORS.entry} label="Breakout entry" direction="up" />
                <LegendMarker color={COLORS.exit} label="Exit" direction="down" />
              </div>
              <div className="ltb-chart-block ltb-index-chart-block">
                <IndexPriceMomentumChart
                  detail={detail}
                  weekly={chartData.weekly}
                  breakouts={visibleBreakouts}
                  priceScaleMode={scaleMode}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {detailTab === 'breakouts' && (
        <div className="ltb-detail-tab-panel ltb-detail-tab-panel-inner is-active">
          <div className="ltb-detail-table">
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
      )}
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
    return <LoadingState message="Loading index historyâ€¦" />;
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

