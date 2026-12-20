import React, { useEffect, useMemo, useState } from 'react';
import { ExpandableGrid, StatusBadge } from '@common-screener';
import {
  buildStockLookup,
  createDefaultFilters,
  filterBreakouts,
  findStockForBreakout,
  getDistinctBreakoutYears,
  summarizeBreakouts,
} from '../utils/breakoutFilters.js';
import { parseWeekly } from '../utils/detailData.js';
import {
  buildAlignedAnalysisTimeDomain,
  buildWeeklyOpenTradeSeries,
  filterAnalysisWeeklyDates,
  findBenchmarkIndexSummary,
  getAnalysisYearDomain,
} from '../utils/analysisMetrics.js';
import {
  formatDate,
  formatInteger,
  formatPrice,
  formatScore,
  formatSignedPercent,
  formatWeeks,
} from '../utils/formatting.js';
import AnalysisAlignedCharts from './AnalysisAlignedCharts.jsx';
import FilterPanel from './FilterPanel.jsx';
import { StockDetailLoader } from './StockDetailPanel.jsx';

function valueCell(value, formatter) {
  if (!Number.isFinite(value)) {
    return '—';
  }
  return (
    <span className={value < 0 ? 'ltb-negative' : value > 0 ? 'ltb-positive' : ''}>
      {formatter(value)}
    </span>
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

export default function BreakoutAnalysisTab({
  breakouts,
  summary,
  dataClient,
  priceScaleMode = 'log',
  sharedFilters,
}) {
  const events = useMemo(
    () => (Array.isArray(breakouts) ? breakouts : []),
    [breakouts],
  );
  const stockLookup = useMemo(
    () => buildStockLookup(summary?.stocks),
    [summary],
  );
  const years = useMemo(() => getDistinctBreakoutYears(events), [events]);
  const [filters, setFilters] = useState(() => createDefaultFilters());
  const activeFilters = useMemo(
    () => ({ ...sharedFilters, ...filters }),
    [sharedFilters, filters],
  );
  const filtered = useMemo(
    () => filterBreakouts(events, activeFilters),
    [events, activeFilters],
  );
  const stats = useMemo(() => summarizeBreakouts(filtered), [filtered]);
  const allWeeklyDates = useMemo(
    () => (Array.isArray(summary?.weeklyDates) ? summary.weeklyDates : []),
    [summary],
  );
  const analysisYearDomain = useMemo(
    () => getAnalysisYearDomain(events, filters),
    [events, filters],
  );
  const analysisWeeklyDates = useMemo(
    () => filterAnalysisWeeklyDates(allWeeklyDates, filters),
    [allWeeklyDates, filters],
  );
  const alignedTimeAxis = useMemo(
    () => buildAlignedAnalysisTimeDomain(analysisWeeklyDates, analysisYearDomain),
    [analysisWeeklyDates, analysisYearDomain],
  );
  const weeklyOpen = useMemo(
    () => buildWeeklyOpenTradeSeries(filtered, analysisWeeklyDates),
    [filtered, analysisWeeklyDates],
  );

  const benchmarkIndex = useMemo(
    () => findBenchmarkIndexSummary(summary),
    [summary],
  );
  const benchmarkDetailFile = benchmarkIndex?.detailFile || '';
  const benchmarkName = summary?.benchmark?.name || benchmarkIndex?.name || 'NIFTY 500';
  const [benchmarkState, setBenchmarkState] = useState({
    status: 'idle',
    weekly: [],
    detailFile: '',
  });

  useEffect(() => {
    if (!benchmarkDetailFile || typeof dataClient?.loadDetail !== 'function') {
      setBenchmarkState({ status: 'unavailable', weekly: [], detailFile: benchmarkDetailFile });
      return undefined;
    }
    const cached = dataClient.peekDetail?.(benchmarkDetailFile);
    if (cached) {
      setBenchmarkState({
        status: 'ready',
        weekly: parseWeekly(cached),
        detailFile: benchmarkDetailFile,
      });
      return undefined;
    }

    const controller = new AbortController();
    let cancelled = false;
    setBenchmarkState({
      status: 'loading',
      weekly: [],
      detailFile: benchmarkDetailFile,
    });
    dataClient.loadDetail(benchmarkDetailFile, { signal: controller.signal })
      .then((detail) => {
        if (cancelled) {
          return;
        }
        setBenchmarkState({
          status: 'ready',
          weekly: parseWeekly(detail),
          detailFile: benchmarkDetailFile,
        });
      })
      .catch((error) => {
        if (cancelled || error?.name === 'AbortError') {
          return;
        }
        setBenchmarkState({
          status: 'unavailable',
          weekly: [],
          detailFile: benchmarkDetailFile,
        });
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [benchmarkDetailFile, dataClient]);

  const columns = useMemo(() => [
    {
      key: 'companyName',
      header: 'Company',
      accessor: (row) => row.companyName || row.companyCode,
      render: (row) => {
        const screenerCompanyLink = findStockForBreakout(row, stockLookup)?.screenerCompanyLink
          || row.screenerCompanyLink;
        return (
          <div className="ltb-company-cell">
            {screenerCompanyLink ? (
              <a
                className="ltb-company-link"
                href={screenerCompanyLink}
                target="_blank"
                rel="noreferrer noopener"
              >
                {row.companyName || row.companyCode}
              </a>
            ) : (
              <span className="ltb-company-name">{row.companyName || row.companyCode}</span>
            )}
            <span className="ltb-muted ltb-company-code">{row.companyCode}</span>
          </div>
        );
      },
    },
    {
      key: 'breakoutDate',
      header: 'Breakout date',
      render: (row) => formatDate(row.breakoutDate),
    },
    {
      key: 'peakDate',
      header: 'Peak date',
      render: (row) => formatDate(row.peakDate),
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
      key: 'entryPrice',
      header: 'Entry',
      align: 'right',
      render: (row) => formatPrice(row.entryPrice),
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
      render: (row) => valueCell(row.returnPct, (value) => formatSignedPercent(value)),
    },
  ], [stockLookup]);

  return (
    <section className="ltb-tab-panel ltb-analysis" aria-label="Breakout analysis">
      <p className="ltb-result-line">
        <strong>{formatInteger(events.length)}</strong> stock breakouts across{' '}
        {formatInteger(years.length)} breakout years. The default minimum duration is 50 weeks;
        lower the duration filter to include short-term events. Indices are excluded from this analysis.
      </p>

      <FilterPanel
        years={years}
        filters={filters}
        onChange={setFilters}
      />

      <p className="ltb-analysis-totals" aria-label="Filtered breakout summary">
        Showing <strong>{formatInteger(stats.count)}</strong> matching breakouts across{' '}
        <strong>{formatInteger(analysisYearDomain.length)}</strong>{' '}
        {analysisYearDomain.length === 1 ? 'year' : 'years'}
        <span aria-hidden="true"> · </span>
        <strong>{formatInteger(stats.openCount)}</strong> open
        <span aria-hidden="true"> · </span>
        Peak parallel: <strong>{formatInteger(weeklyOpen.peakOpenCount)}</strong>
      </p>

      <AnalysisAlignedCharts
        events={filtered}
        yearDomain={analysisYearDomain}
        weeklyDates={analysisWeeklyDates}
        chartDates={alignedTimeAxis.dates}
        weeklyOpen={weeklyOpen}
        benchmarkWeekly={benchmarkState.weekly}
        benchmarkName={benchmarkName}
        benchmarkStatus={benchmarkState.status}
        emptyMessage="No stock breakouts match the current filters."
      />

      <div className="ltb-analysis-table">
        <p className="ltb-subheading">Matching breakouts</p>
        <ExpandableGrid
          columns={columns}
          rows={filtered}
          getRowId={(row, index) => row.eventId || index}
          getRowLabel={(row) => `${row.companyName || row.companyCode || 'Stock'} breakout ${formatDate(row.breakoutDate)}`}
          renderExpanded={(row) => {
            const summaryStock = findStockForBreakout(row, stockLookup);
            const fallbackDetailFile = row.screenerCompanyId != null
              ? `details/stocks/${row.screenerCompanyId}.json`
              : undefined;
            return (
              <StockDetailLoader
                detailFile={summaryStock?.detailFile || fallbackDetailFile}
                dataClient={dataClient}
                summaryStock={summaryStock || {
                  companyName: row.companyName,
                  companyCode: row.companyCode,
                  screenerCompanyLink: row.screenerCompanyLink,
                }}
                thisWeekEvents={summaryStock?.thisWeekBreakouts}
                priceScaleMode={priceScaleMode}
                sharedFilters={activeFilters}
              />
            );
          }}
          defaultSort={{ key: 'breakoutDate', direction: 'desc' }}
          ariaLabel="Matching stock breakouts"
          emptyMessage="No stock breakouts match the current filters."
        />
      </div>
    </section>
  );
}
