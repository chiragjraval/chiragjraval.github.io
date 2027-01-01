import React, { useEffect, useId, useMemo, useState } from 'react';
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
  formatMarketCap,
  formatScore,
  formatSignedPercent,
  formatWeeks,
} from '../utils/formatting.js';
import AnalysisAlignedCharts from './AnalysisAlignedCharts.jsx';
import FilterPanel from './FilterPanel.jsx';
import { StockDetailLoader } from './StockDetailPanel.jsx';
import WatchlistPanel from './WatchlistPanel.jsx';
import CompanyInfoButton from './CompanyInfoButton.jsx';

export default function BreakoutAnalysisTab({
  breakouts,
  summary,
  dataClient,
  dataSourceId,
  priceScaleMode = 'log',
  onPriceScaleChange,
  sharedFilters,
}) {
  const idPrefix = useId().replace(/[^a-zA-Z0-9_-]/g, '');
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
  const [pickedId, setPickedId] = useState(null);
  const [analysisTab, setAnalysisTab] = useState('summary');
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

  const getRowId = (row, index) => row.eventId || `${row.screenerCompanyId || row.companyCode || 'row'}-${row.breakoutDate || index}`;
  const selectedId = filtered.some((row, index) => getRowId(row, index) === pickedId)
    ? pickedId
    : (filtered[0] ? getRowId(filtered[0], 0) : null);
  const selectedRow = filtered.find((row, index) => getRowId(row, index) === selectedId) || null;
  const selectedStock = selectedRow ? findStockForBreakout(selectedRow, stockLookup) : null;

  return (
    <section className="ltb-tab-panel ltb-analysis" aria-label="Breakout analysis">
      <FilterPanel
        years={years}
        filters={filters}
        onChange={setFilters}
      />

      <div className="ltb-detail-tabs" role="tablist" aria-label="Breakout analysis tabs">
        <button type="button" role="tab" aria-selected={analysisTab === 'summary'} className={`ltb-detail-tab${analysisTab === 'summary' ? ' is-active' : ''}`} onClick={() => setAnalysisTab('summary')}>Summary</button>
        <button type="button" role="tab" aria-selected={analysisTab === 'matching'} className={`ltb-detail-tab${analysisTab === 'matching' ? ' is-active' : ''}`} onClick={() => setAnalysisTab('matching')}>Matching Breakouts</button>
      </div>

      {analysisTab === 'summary' && (
        <div className="ltb-detail-tab-panel is-active">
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
        </div>
      )}

      {analysisTab === 'matching' && (
        <div className="ltb-detail-tab-panel is-active">
          <div className="ltb-dashboard-split">
            <div className="ltb-watchlist-pane" id={`${idPrefix}-watchlist`}>
              <WatchlistPanel
                items={filtered}
                selectedId={selectedId}
                onSelect={(id) => setPickedId(id)}
                getItemId={getRowId}
                getItemLabel={(row) => row.companyName || row.companyCode || 'Stock'}
                ariaLabel="Matching breakouts watchlist"
                countLabel={`${formatInteger(filtered.length)}`}
                emptyMessage="No stock breakouts match the current filters."
                renderItem={(row) => {
                  const ret = row.returnPct;
                  const stock = findStockForBreakout(stockLookup, row) || row;
                  return (
                    <div className="ltb-watchlist-compact">
                      <div className="ltb-watchlist-row-top">
                        <div className="ltb-watchlist-left">
                          <span className="ltb-watchlist-name">{row.companyName || row.companyCode}</span>
                          <CompanyInfoButton stock={stock} dataClient={dataClient} />
                          <span className="ltb-watchlist-meta-item">{formatMarketCap(row.marketCap)}</span>
                          <span className="ltb-watchlist-meta-item">{formatWeeks(row.weeksToBreak)}</span>
                        </div>
                        <span className={`ltb-watchlist-return ${Number.isFinite(ret) ? (ret < 0 ? 'ltb-negative' : ret > 0 ? 'ltb-positive' : '') : ''}`}>
                          {Number.isFinite(ret) ? formatSignedPercent(ret) : '—'}
                        </span>
                      </div>
                      <div className="ltb-watchlist-row-meta">
                        <span>{formatDate(row.breakoutDate)}</span>
                        <span>M {formatScore(row.momentumScore)}</span>
                        <span>F {formatScore(row.fundamentalsScore)}</span>
                      </div>
                    </div>
                  );
                }}
              />
            </div>

            <div className="ltb-detail-pane">
              <a className="ltb-back-to-list" href={`#${idPrefix}-watchlist`}>Back to list</a>
              {selectedRow ? (
                <StockDetailLoader
                  detailFile={selectedStock?.detailFile || (selectedRow.screenerCompanyId != null ? `details/stocks/${selectedRow.screenerCompanyId}.json` : undefined)}
                  dataClient={dataClient}
                  summaryStock={selectedStock || {
                    companyName: selectedRow.companyName,
                    companyCode: selectedRow.companyCode,
                    screenerCompanyLink: selectedRow.screenerCompanyLink,
                  }}
                  thisWeekEvents={selectedStock?.thisWeekBreakouts}
                  priceScaleMode={priceScaleMode}
                  onPriceScaleChange={onPriceScaleChange}
                  sharedFilters={activeFilters}
                />
              ) : (
                <div className="ltb-empty-detail">No stock breakouts match the current filters.</div>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
