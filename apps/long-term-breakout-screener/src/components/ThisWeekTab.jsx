import React, { useId, useMemo, useState } from 'react';
import {
  buildWeekRows,
  filterBreakouts,
  getEarlierWeeks,
  getRecentWeeks,
  groupBreakoutsByWeek,
} from '../utils/breakoutFilters.js';
import {
  formatDate,
  formatInteger,
  formatMarketCap,
  formatScore,
  formatShortDate,
  formatSignedPercent,
  formatWeeks,
} from '../utils/formatting.js';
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
      <div className="ltb-week-nav ltb-week-nav-compact">
        <div className="ltb-week-pills" role="group" aria-label="Recent weekly breakout dates">
          {recentWeeksNewestFirst.map((week) => {
            const active = week === activeWeek;
            const breakoutCount = (groupedByWeek[week] || []).length;
            return (
              <button
                key={week}
                type="button"
                className={`fdl-pill ltb-week-pill${active ? ' is-active' : ''}`}
                aria-pressed={active}
                onClick={() => setSelectedWeek(week)}
              >
                <span className="ltb-week-pill-date">{formatShortDate(week)}</span>
                <span className="ltb-week-pill-count">({formatInteger(breakoutCount)})</span>
              </button>
            );
          })}
          <div className="ltb-week-select ltb-week-select-compact">
            <label className="sr-only" htmlFor={`${idPrefix}-earlier-weeks`}>Earlier weeks</label>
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
              <option value="">{earlierWeeks.length > 0 ? 'Earlier weeks' : 'No earlier weeks'}</option>
              {earlierWeeks.map((week) => (
                <option key={week} value={week}>
                  {formatDate(week)} ({formatInteger((groupedByWeek[week] || []).length)})
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="ltb-empty-detail ltb-empty-detail-block">{emptyMessage}</div>
      ) : (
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
              const ret = primaryEvent?.returnPct;
              return (
                <div className="ltb-watchlist-compact">
                  <div className="ltb-watchlist-row-top">
                    <div className="ltb-watchlist-left">
                      <span className="ltb-watchlist-name">{stock.companyName || stock.companyCode}</span>
                      {stock.description && (
                        <span className="ltb-info-tooltip-wrap">
                          <button type="button" className="ltb-info-icon ltb-watchlist-info" aria-label={`About ${stock.companyName || stock.companyCode}`}>i</button>
                          <span className="ltb-info-tooltip" role="tooltip">{stock.description}</span>
                        </span>
                      )}
                      <span className="ltb-watchlist-meta-item">{formatMarketCap(stock.marketCap)}</span>
                      <span className="ltb-watchlist-meta-item">{formatWeeks(primaryEvent?.weeksToBreak)}</span>
                    </div>
                    <span className={`ltb-watchlist-return ${Number.isFinite(ret) ? (ret < 0 ? 'ltb-negative' : ret > 0 ? 'ltb-positive' : '') : ''}`}>
                      {Number.isFinite(ret) ? formatSignedPercent(ret) : '—'}
                    </span>
                  </div>
                  <div className="ltb-watchlist-row-meta">
                    <span>M {formatScore(primaryEvent?.momentumScore)}</span>
                    <span>F {formatScore(primaryEvent?.fundamentalsScore)}</span>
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
      )}
    </section>
  );
}
