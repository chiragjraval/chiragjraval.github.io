import React, { useId, useMemo, useState } from 'react';
import { FilterPills } from '@common-screener';
import {
  buildWeekRows,
  getEarlierWeeks,
  getRecentWeeks,
  groupBreakoutsByWeek,
} from '../utils/breakoutFilters.js';
import { formatDate, formatInteger, formatShortDate } from '../utils/formatting.js';
import WeeklyBreakoutGrid from './WeeklyBreakoutGrid.jsx';

export default function ThisWeekTab({
  summary,
  breakouts = [],
  dataClient,
  priceScaleMode = 'log',
}) {
  const idPrefix = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const [selectedWeek, setSelectedWeek] = useState('');
  const [longTermOnly, setLongTermOnly] = useState(true);
  const [athFilter, setAthFilter] = useState('all');
  const [search, setSearch] = useState('');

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
  const recentWeeks = useMemo(() => getRecentWeeks(weeklyDates, 12), [weeklyDates]);
  const earlierWeeks = useMemo(() => getEarlierWeeks(weeklyDates, 12), [weeklyDates]);
  const groupedByWeek = useMemo(
    () => groupBreakoutsByWeek(breakoutEvents),
    [breakoutEvents],
  );

  const latestWeek = recentWeeks.length > 0
    ? recentWeeks[recentWeeks.length - 1]
    : (summary?.asOfWeek || '');
  const activeWeek = selectedWeek && weeklyDates.includes(selectedWeek)
    ? selectedWeek
    : latestWeek;
  const weekEvents = groupedByWeek[activeWeek] || [];

  const rows = useMemo(
    () => buildWeekRows(stocks, breakoutEvents, {
      week: activeWeek,
      longTermOnly,
      athFilter,
      search,
    }),
    [stocks, breakoutEvents, activeWeek, longTermOnly, athFilter, search],
  );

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
  const hasLongTermInWeek = weekEvents.some((event) => event?.isLongTerm === true);

  let emptyMessage = 'No stocks matched the current filters for this week.';
  if (weekEvents.length === 0) {
    emptyMessage = `No stock breakouts in the week of ${formatDate(activeWeek)}.`;
  } else if (longTermOnly && !hasLongTermInWeek) {
    emptyMessage = 'No long-term breakouts in this week. Turn off “Long-term only” to see all candidate breakouts.';
  } else if (search.trim()) {
    emptyMessage = 'No stocks matched the current search.';
  } else if (athFilter !== 'all') {
    emptyMessage = `No ${athFilter === 'ath' ? 'ATH' : 'non-ATH'} breakouts matched the current filters for this week.`;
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
            {recentWeeks.map((week) => {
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

      <div className="ltb-toolbar">
        <label className="ltb-toggle" htmlFor={`${idPrefix}-longterm`}>
          <input
            id={`${idPrefix}-longterm`}
            type="checkbox"
            checked={longTermOnly}
            onChange={(event) => setLongTermOnly(event.target.checked)}
          />
          <span className="ltb-toggle-text">
            <strong>Long-term only</strong>
            <span>At least 50 weeks from peak to breakout</span>
          </span>
        </label>

        <div className="ltb-filter-group">
          <span className="ltb-filter-label">ATH filter</span>
          <FilterPills
            options={[
              { value: 'ath', label: 'ATH' },
              { value: 'non-ath', label: 'Non-ATH' },
            ]}
            selected={athFilter === 'all' ? [] : [athFilter]}
            onChange={(values) => setAthFilter(values[0] || 'all')}
            allLabel="All"
            singleSelect
            ariaLabel="ATH breakout filter"
          />
        </div>

        <div className="fdl-field ltb-search-field">
          <label htmlFor={`${idPrefix}-search`}>Search company</label>
          <input
            id={`${idPrefix}-search`}
            type="search"
            className="fdl-input"
            value={search}
            placeholder="Company name or code"
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
      </div>

      <p className="ltb-result-line">
        Showing <strong>{formatInteger(rows.length)}</strong>{' '}
        {rows.length === 1 ? 'stock' : 'stocks'} of{' '}
        <strong>{formatInteger(stocksWithBreakoutsInWeek)}</strong> with breakouts in the week of{' '}
        <strong>{formatDate(activeWeek)}</strong> ·{' '}
        {formatInteger(totalStocks)} stocks analyzed in total. Expand a row to view charts and all past breakouts.
      </p>

      <WeeklyBreakoutGrid
        rows={rows}
        dataClient={dataClient}
        priceScaleMode={priceScaleMode}
        emptyMessage={emptyMessage}
      />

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
