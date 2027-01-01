import React, { useEffect, useId, useMemo, useState } from 'react';
import {
  COLORS,
  ErrorState,
  ExpandableGrid,
  LoadingState,
  StatusBadge,
} from '@common-screener';
import { buildChartData } from '../utils/detailData.js';
import { filterBreakouts } from '../utils/breakoutFilters.js';
import {
  readChartPreferences,
  writeChartPreferences,
} from '../utils/chartPreferences.js';
import {
  hasMeaningfulOhlc,
  hasIndicatorValues,
} from '../utils/stockChartData.js';
import {
  buildStockTooltipModel,
  formatSupertrendValue,
} from '../utils/stockTooltip.js';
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
import StockMomentumChart from './charts/StockMomentumChart.jsx';
import StockChartControls, { getDefaultChartRange } from './StockChartControls.jsx';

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
  onPriceScaleChange,
  sharedFilters,
  detailTab = 'price',
  onDetailTabChange,
}) {
  const chartData = useMemo(() => buildChartData(detail, daily), [detail, daily]);
  const chartId = `ltb-stock-chart-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const [preferences, setPreferences] = useState(() => readChartPreferences());
  const [chartRange, setChartRange] = useState({ startIndex: 0, endIndex: 0 });
  const setDetailTab = onDetailTabChange || (() => {});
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

  useEffect(() => {
    const next = getDefaultChartRange(chartDates);
    setChartRange({ startIndex: next.startIndex, endIndex: next.endIndex });
  }, [chartDates.join('|')]);

  const supportsOhlc = hasMeaningfulOhlc(activeRows);
  const effectiveChartStyle = preferences.chartStyle !== 'closeLine' && supportsOhlc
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
    savePreferences((current) => {
      if (key === 'ema50Hlc') {
        const currentValue = Boolean(
          current.indicatorVisibility.ema50High
          || current.indicatorVisibility.ema50Close
          || current.indicatorVisibility.ema50Low,
        );
        const next = !currentValue;
        return {
          ...current,
          indicatorVisibility: {
            ...current.indicatorVisibility,
            ema50High: next,
            ema50Close: next,
            ema50Low: next,
          },
        };
      }
      return {
        ...current,
        indicatorVisibility: {
          ...current.indicatorVisibility,
          [key]: !current.indicatorVisibility[key],
        },
      };
    });
  }

  return (
    <div className="ltb-detail-panel">
      <div className="ltb-detail-tabs" role="tablist" aria-label="Company detail tabs">
        <button type="button" role="tab" aria-selected={detailTab === 'price'} className={`ltb-detail-tab${detailTab === 'price' ? ' is-active' : ''}`} onClick={() => setDetailTab('price')}>Price</button>
        <button type="button" role="tab" aria-selected={detailTab === 'fundamentals'} className={`ltb-detail-tab${detailTab === 'fundamentals' ? ' is-active' : ''}`} onClick={() => setDetailTab('fundamentals')}>Fundamentals</button>
        <button type="button" role="tab" aria-selected={detailTab === 'breakouts'} className={`ltb-detail-tab${detailTab === 'breakouts' ? ' is-active' : ''}`} onClick={() => setDetailTab('breakouts')}>Past breakouts</button>
      </div>

      {detailTab === 'price' && (
        <div className="ltb-detail-tab-panel ltb-detail-tab-panel-inner is-active">
          <div className="ltb-charts-card">
            <StockChartControls
              chartId={chartId}
              duration={effectiveDuration}
              hasDailyData={hasDailyData}
              chartStyle={effectiveChartStyle}
              supportsOhlc={supportsOhlc}
              indicatorVisibility={visibility}
              indicatorAvailability={indicatorAvailability}
              onDurationChange={selectDuration}
              onStyleChange={selectChartStyle}
              onToggleIndicator={toggleIndicator}
              priceScaleMode={priceScaleMode}
              onPriceScaleChange={onPriceScaleChange}
              dates={chartDates}
              rangeStartIndex={chartRange.startIndex}
              rangeEndIndex={chartRange.endIndex}
              onRangeChange={setChartRange}
            />
            <div className="ltb-stock-chart-main">
              <div className="ltb-chart-block grow-price">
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
                  id={chartId}
                  detail={detail}
                  weekly={chartData.weekly}
                  daily={chartData.daily}
                  breakouts={visibleBreakouts}
                  priceScaleMode={priceScaleMode}
                  duration={effectiveDuration}
                  chartStyle={preferences.chartStyle}
                  indicatorVisibility={visibility}
                  pane="price"
                  rangeStartIndex={chartRange.startIndex}
                  rangeEndIndex={chartRange.endIndex}
                  onRangeChange={setChartRange}
                  group={chartId}
                />
              </div>
              <div className="ltb-chart-block grow-volume">
                <div className="ltb-chart-legend" aria-label="Volume chart legend">
                  <LegendBar color={COLORS.volume} label="Volume" />
                  <LegendLine color={COLORS.ema50} label="Volume EMA 50W" />
                </div>
                <StockPriceVolumeMomentumChart
                  id={chartId}
                  detail={detail}
                  weekly={chartData.weekly}
                  daily={chartData.daily}
                  breakouts={visibleBreakouts}
                  priceScaleMode={priceScaleMode}
                  duration={effectiveDuration}
                  chartStyle={preferences.chartStyle}
                  indicatorVisibility={visibility}
                  pane="volume"
                  rangeStartIndex={chartRange.startIndex}
                  rangeEndIndex={chartRange.endIndex}
                  onRangeChange={setChartRange}
                  group={chartId}
                />
              </div>
              <div className="ltb-chart-block grow-momentum">
                <div className="ltb-chart-legend" aria-label="Momentum score legend">
                  <LegendLine color={COLORS.momentum} label="Momentum score" />
                </div>
                <StockMomentumChart
                  detail={detail}
                  weekly={chartData.weekly}
                  duration={effectiveDuration}
                  group={chartId}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {detailTab === 'fundamentals' && (
        <div className="ltb-detail-tab-panel ltb-detail-tab-panel-inner is-active">
          <div className="ltb-charts-card">
            <div className="ltb-chart-block grow-fundamentals">
              <div className="ltb-chart-legend ltb-chart-legend-fundamentals" aria-label="Fundamentals chart legend">
                <LegendBar color="#272AF5" label="Revenue TTM" />
                <LegendBar color="#52CB56" label="Net profit TTM" />
                <LegendBar color="#F4312A" label="Net loss TTM" />
              </div>
              <FundamentalsChart detail={detail} quarterly={chartData.quarterly} group={chartId} pane="fundamentals" />
            </div>
            <div className="ltb-chart-block grow-score">
              <div className="ltb-chart-legend ltb-chart-legend-fundamentals" aria-label="Durability chart legend">
                <LegendLine color={COLORS.salesDurability} label="Sales durability" />
                <LegendLine color={COLORS.netProfitDurability} label="Net profit durability" />
                <LegendLine color={COLORS.fundamentalsScore} label="Composite score" dashed />
              </div>
              <FundamentalsChart detail={detail} quarterly={chartData.quarterly} group={chartId} pane="durability" />
            </div>
          </div>
        </div>
      )}

      {detailTab === 'breakouts' && (
        <div className="ltb-detail-tab-panel ltb-detail-tab-panel-inner ltb-detail-tab-panel-table is-active">
          <div className="ltb-detail-table">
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
      )}

      {false && dataQualityWarnings.length > 0 && (
        <div className="ltb-data-note ltb-data-warning-note ltb-data-quality-bottom" role="note">
          <strong>Price data quality notes:</strong>
          <ul>
            {dataQualityWarnings.map((warning, index) => (
              <li key={`${index}-${warning}`}>{warning}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export function StockDetailLoader({
  detailFile,
  dataClient,
  summaryStock,
  thisWeekEvents,
  priceScaleMode = 'log',
  onPriceScaleChange,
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
  const [detailTab, setDetailTab] = useState('price');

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
      onPriceScaleChange={onPriceScaleChange}
      sharedFilters={sharedFilters}
      detailTab={detailTab}
      onDetailTabChange={setDetailTab}
    />
  );
}
