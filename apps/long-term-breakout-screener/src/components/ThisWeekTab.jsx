import React, { useId, useMemo, useState } from 'react';
import {
  buildWeekRows,
  filterBreakouts,
  getEarlierWeeks,
  getRecentWeeks,
  groupBreakoutsByWeek,
} from '../utils/breakoutFilters.js';
import { formatDate, formatInteger, formatPrice, formatScore, formatShortDate, formatWeeks } from '../utils/formatting.js';
import WatchlistPanel from './WatchlistPanel.jsx';
import { StockDetailLoader } from './StockDetailPanel.jsx';

export default function ThisWeekTab({
  summary,
  breakouts = [],
  dataClient,
  priceScaleMode = 'log',
  onPriceScaleChange,
  sharedFilters,
}) {
  const idPrefix = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const [selectedWeek, setSelectedWeek] = useState('');
  const [pickedId, setPickedId] = useState(null);

  const stocks = useMemo(
    () => (Array.isArray(summary?.stocks) ? summary.stocks : []),
    [summary],
  );
  const weeklyDates = useMemo(
    () => (Array.isArray(summary?.weeklyDates) ? summary.weeklyDates : []),
    [summary],
  );
  const breakoutEvents = useMemo(
    () => (Array.isArray(breakouts) ? breakouts : []),
    [breakouts],
  );
  const filteredBreakoutEvents = useMemo(
    () => filterBreakouts(breakoutEvents, sharedFilters),
    [breakoutEvents, sharedFilters],
  );
  const recentWeeks = useMemo(() => getRecentWeeks(weeklyDates, 12), [weeklyDates]);
  const recentWeeksNewestFirst = useMemo(() => [...recentWeeks].reverse(), [recentWeeks]);
  const earlierWeeks = useMemo(() => getEarlierWeeks(weeklyDates, 12), [weeklyDates]);
  const groupedByWeek = useMemo(
    () => groupBreakoutsByWeek(filteredBreakoutEvents),
    [filteredBreakoutEvents],
  );

  const latestWeek = recentWeeks.length > 0
    ? recentWeeks[recentWeeks.length - 1]
    : (summary?.asOfWeek || '');
  const activeWeek = selectedWeek && weeklyDates.includes(selectedWeek)
    ? selectedWeek
    : latestWeek;
  const weekEvents = groupedByWeek[activeWeek] || [];
  const allWeekEvents = useMemo(
    () => groupBreakoutsByWeek(breakoutEvents)[activeWeek] || [],
    [breakoutEvents, activeWeek],
  );

  const rows = useMemo(
    () => buildWeekRows(stocks, filteredBreakoutEvents, {
      week: activeWeek,
      termFilter: 'all',
      athFilter: 'all',
    }),
    [stocks, filteredBreakoutEvents, activeWeek],
  );

  const getRowId = (row, index) => row.id ?? row.stock?.id ?? row.stock?.screenerCompanyId ?? index;
  const selectedId = rows.some((row, index) => getRowId(row, index) === pickedId)
    ? pickedId
    : (rows[0] ? getRowId(rows[0], 0) : null);
  const selectedRow = rows.find((row, index) => getRowId(row, index) === selectedId) || null;

  const stocksWithBreakoutsInWeek = useMemo(() => {
    const companies = new Set();
    for (const event of weekEvents) {
      const key = event?.screenerCompanyId ?? event?.companyCode ?? event?.companyName;
      if (key != null) {
        companies.add(String(key));
      }
    }
    return companies.size;
  }, [weekEvents]);

  const skippedCount = summary?.dataQuality?.skippedStocks?.length || 0;
  const missingFundamentals = summary?.dataQuality?.stocksWithMissingFundamentals || 0;
  const totalStocks = Number.isFinite(summary?.totalStocks) ? summary.totalStocks : stocks.length;
  let emptyMessage = 'No stocks matched the current filters for this week.';
  if (weekEvents.length === 0) {
    emptyMessage = allWeekEvents.length > 0
      ? `No breakouts matched the shared filters for the week of ${formatDate(activeWeek)}.`
      : `No stock breakouts in the week of ${formatDate(activeWeek)}.`;
  }

  const earlierSelectValue = recentWeeks.includes(activeWeek) ? '' : activeWeek;

  return (
    <section className="ltb-tab-panel" aria-label="Weekly breakouts">
      <div className="ltb-week-nav">
        <div className="ltb-week-pills-wrap">
          <div className="ltb-week-nav-head">
            <span className="ltb-week-nav-label">Recent weeks</span>
            <span className="ltb-muted">Latest 12 weeks</span>
          </div>
          <div
            className="ltb-week-pills"
            role="group"
            aria-label="Recent weekly breakout dates"
          >
            {recentWeeksNewestFirst.map((week) => {
              const count = (groupedByWeek[week] || []).length;
              const active = week === activeWeek;
              return (
                <button
                  key={week}
                  type="button"
                  className={`fdl-pill ltb-week-pill${active ? ' is-active' : ''}`}
                  aria-pressed={active}
                  onClick={() => setSelectedWeek(week)}
                >
                  <span className="ltb-week-pill-date">{formatShortDate(week)}</span>
                  <span className="ltb-week-pill-count">{formatInteger(count)}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="fdl-field ltb-week-select">
          <label htmlFor={`${idPrefix}-earlier-weeks`}>Earlier weeks</label>
          <select
            id={`${idPrefix}-earlier-weeks`}
            className="fdl-input"
            value={earlierSelectValue}
            disabled={earlierWeeks.length === 0}
            onChange={(event) => {
              if (event.target.value) {
                setSelectedWeek(event.target.value);
              }
            }}
          >
            <option value="">
              {earlierWeeks.length > 0 ? 'Select an earlier week' : 'No earlier weeks'}
            </option>
            {earlierWeeks.map((week) => {
              const count = (groupedByWeek[week] || []).length;
              return (
                <option key={week} value={week}>
                  {formatDate(week)} — {formatInteger(count)} {count === 1 ? 'breakout' : 'breakouts'}
                </option>
              );
            })}
          </select>
        </div>
      </div>

      <p className="ltb-result-line">
        Showing <strong>{formatInteger(rows.length)}</strong>{' '}
        {rows.length === 1 ? 'stock' : 'stocks'} of{' '}
        <strong>{formatInteger(stocksWithBreakoutsInWeek)}</strong> with breakouts in the week of{' '}
        <strong>{formatDate(activeWeek)}</strong>. {formatInteger(totalStocks)} stocks analyzed.
      </p>

      <div className="ltb-dashboard-split">
        <div className="ltb-watchlist-pane" id={`${idPrefix}-watchlist`}>
          <WatchlistPanel
            items={rows}
            selectedId={selectedId}
            onSelect={(id) => setPickedId(id)}
            getItemId={getRowId}
            getItemLabel={(row) => row.stock?.companyName || row.stock?.companyCode || 'Stock'}
            ariaLabel="Weekly breakout watchlist"
            countLabel={`${formatInteger(rows.length)} ${rows.length === 1 ? 'stock' : 'stocks'}`}
            emptyMessage={emptyMessage}
            renderItem={(row) => {
              const { stock, primaryEvent } = row;
              return (
                <>
                  <div className="ltb-watchlist-row-top">
                    <span className="ltb-watchlist-name">{stock.companyName || stock.companyCode}</span>
                    <span className="ltb-watchlist-score">{formatScore(primaryEvent?.momentumScore)}</span>
                  </div>
                  <div className="ltb-watchlist-row-meta">
                    <span>{stock.companyCode}</span>
                    <span>{formatPrice(primaryEvent?.entryPrice)}</span>
                    <span>{formatWeeks(primaryEvent?.weeksToBreak)}</span>
                  </div>
                </>
              );
            }}
          />
        </div>

        <div className="ltb-detail-pane">
          <a className="ltb-back-to-list" href={`#${idPrefix}-watchlist`}>Back to list</a>
          {selectedRow ? (
            <StockDetailLoader
              detailFile={selectedRow.stock.detailFile}
              dataClient={dataClient}
              summaryStock={selectedRow.stock}
              thisWeekEvents={selectedRow.allEvents}
              priceScaleMode={priceScaleMode}
                    onPriceScaleChange={onPriceScaleChange}
              sharedFilters={sharedFilters}
            />
          ) : (
            <div className="ltb-empty-detail">{emptyMessage}</div>
          )}
        </div>
      </div>

      {(skippedCount > 0 || missingFundamentals > 0) && (
        <p className="ltb-data-note">
          Data quality:{' '}
          {skippedCount > 0 && (
            <>
              {formatInteger(skippedCount)} {skippedCount === 1 ? 'stock' : 'stocks'} skipped due to non-weekly price data
            </>
          )}
          {skippedCount > 0 && missingFundamentals > 0 ? ' · ' : ''}
          {missingFundamentals > 0 && (
            <>
              {formatInteger(missingFundamentals)} {missingFundamentals === 1 ? 'stock' : 'stocks'} with missing fundamentals
            </>
          )}
          . Skipped stocks are excluded from breakouts and analysis.
        </p>
      )}
    </section>
  );
}
