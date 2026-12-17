import React, { useId, useMemo, useState } from 'react';
import { buildThisWeekRows } from '../utils/breakoutFilters.js';
import { formatInteger } from '../utils/formatting.js';
import WeeklyBreakoutGrid from './WeeklyBreakoutGrid.jsx';

export default function ThisWeekTab({ summary, dataClient }) {
  const idPrefix = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const [longTermOnly, setLongTermOnly] = useState(true);
  const [search, setSearch] = useState('');

  const stocks = Array.isArray(summary?.stocks) ? summary.stocks : [];
  const rows = useMemo(
    () => buildThisWeekRows(stocks, { longTermOnly, search }),
    [stocks, longTermOnly, search],
  );
  const stocksWithBreakouts = useMemo(
    () => stocks.filter((stock) => Array.isArray(stock.thisWeekBreakouts) && stock.thisWeekBreakouts.length > 0).length,
    [stocks],
  );
  const skippedCount = summary?.dataQuality?.skippedStocks?.length || 0;
  const missingFundamentals = summary?.dataQuality?.stocksWithMissingFundamentals || 0;
  const totalStocks = Number.isFinite(summary?.totalStocks) ? summary.totalStocks : stocks.length;

  const emptyMessage = longTermOnly
    ? 'No long-term breakouts this week. Turn off “Long-term only” to see all candidate breakouts.'
    : 'No stocks matched the current search.';

  return (
    <section className="ltb-tab-panel" aria-label="This week's breakouts">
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
        <strong>{formatInteger(stocksWithBreakouts)}</strong> with breakouts this week ·{' '}
        {formatInteger(totalStocks)} stocks analyzed in total. Expand a row to view charts and all past breakouts.
      </p>

      <WeeklyBreakoutGrid rows={rows} dataClient={dataClient} emptyMessage={emptyMessage} />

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
