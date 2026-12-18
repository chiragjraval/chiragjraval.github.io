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
  const [selectedFilters, setSelectedFilters] = useState(['long-term']);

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
  const recentWeeksNewestFirst = useMemo(() => [...recentWeeks].reverse(), [recentWeeks]);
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
  const athFilter = selectedFilters.includes('ath')
    ? 'ath'
    : (selectedFilters.includes('non-ath') ? 'non-ath' : 'all');
  const termFilter = selectedFilters.includes('long-term')
    ? 'long-term'
    : (selectedFilters.includes('short-term') ? 'short-term' : 'all');

  function handleFilterChange(nextFilters) {
    setSelectedFilters((previousFilters) => {
      const added = nextFilters.find((value) => !previousFilters.includes(value));
      if (added === 'ath' || added === 'non-ath') {
        return [added, ...nextFilters.filter((value) => value !== 'ath' && value !== 'non-ath')];
      }
      if (added === 'long-term' || added === 'short-term') {
        return [
          added,
          ...nextFilters.filter((value) => value !== 'long-term' && value !== 'short-term'),
        ];
      }
      return nextFilters;
    });
  }

  const rows = useMemo(
    () => buildWeekRows(stocks, breakoutEvents, {
      week: activeWeek,
      termFilter,
      athFilter,
    }),
    [stocks, breakoutEvents, activeWeek, termFilter, athFilter],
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
  const filterLabels = {
    ath: 'ATH',
    'non-ath': 'Non-ATH',
    'long-term': 'Long-Term',
    'short-term': 'Short-Term',
  };

  let emptyMessage = 'No stocks matched the current filters for this week.';
  if (weekEvents.length === 0) {
    emptyMessage = `No stock breakouts in the week of ${formatDate(activeWeek)}.`;
  } else if (selectedFilters.length > 0) {
    const activeLabels = selectedFilters
      .map((filter) => filterLabels[filter])
      .filter(Boolean);
    if (activeLabels.length > 0) {
      emptyMessage = `No breakouts matched the selected filters (${activeLabels.join(' + ')}) for this week.`;
    }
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

      <div className="ltb-toolbar">
        <div className="ltb-filter-group">
          <span className="ltb-filter-label">Breakout filters</span>
          <FilterPills
            options={[
              { value: 'ath', label: 'ATH' },
              { value: 'non-ath', label: 'Non-ATH' },
              { value: 'long-term', label: 'Long-Term' },
              { value: 'short-term', label: 'Short-Term' },
            ]}
            selected={selectedFilters}
            onChange={handleFilterChange}
            allLabel="All"
            ariaLabel="Breakout filters"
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
