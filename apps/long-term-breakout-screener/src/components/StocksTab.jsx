import React, { useId, useMemo, useState } from 'react';
import {
  ExpandableGrid,
  StatusBadge,
} from '@common-screener';
import { filterStocks } from '../utils/breakoutFilters.js';
import {
  formatDate,
  formatInteger,
  formatMarketCap,
  formatPrice,
  formatScore,
} from '../utils/formatting.js';
import { StockDetailLoader } from './StockDetailPanel.jsx';

export default function StocksTab({
  summary,
  dataClient,
  priceScaleMode = 'log',
  sharedFilters,
}) {
  const idPrefix = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const [search, setSearch] = useState('');
  const stocks = useMemo(
    () => (Array.isArray(summary?.stocks) ? summary.stocks : []),
    [summary],
  );
  const rows = useMemo(() => filterStocks(stocks, search), [stocks, search]);

  const columns = useMemo(() => [
    {
      key: 'company',
      header: 'Company',
      accessor: (row) => row.companyName || row.companyCode,
      render: (row) => (
        <div className="ltb-company-cell">
          {row.screenerCompanyLink ? (
            <a
              className="ltb-company-link"
              href={row.screenerCompanyLink}
              target="_blank"
              rel="noreferrer noopener"
            >
              {row.companyName || row.companyCode}
            </a>
          ) : (
            <span className="ltb-company-name">{row.companyName || row.companyCode}</span>
          )}
          <span className="ltb-muted ltb-company-code">{row.companyCode}</span>
          {Array.isArray(row.dataQualityWarnings) && row.dataQualityWarnings.length > 0 && (
            <span
              className="ltb-data-warning"
              title={row.dataQualityWarnings.join(' ')}
              aria-label={`Data quality warning: ${row.dataQualityWarnings.join(' ')}`}
            >
              Data warning
            </span>
          )}
        </div>
      ),
    },
    {
      key: 'marketCap',
      header: 'Market cap',
      align: 'right',
      render: (row) => formatMarketCap(row.marketCap),
    },
    {
      key: 'latestDate',
      header: 'Latest date',
      render: (row) => formatDate(row.latestDate),
    },
    {
      key: 'latestPrice',
      header: 'Latest price',
      align: 'right',
      render: (row) => formatPrice(row.latestPrice),
    },
    {
      key: 'latestMomentumScore',
      header: 'Momentum',
      align: 'right',
      render: (row) => formatScore(row.latestMomentumScore),
    },
    {
      key: 'latestFundamentalsScore',
      header: 'Fundamentals',
      align: 'right',
      render: (row) => formatScore(row.latestFundamentalsScore),
    },
    {
      key: 'isLongTermBreakoutThisWeek',
      header: 'Breakout this week',
      align: 'center',
      render: (row) => (
        <StatusBadge
          label={row.isLongTermBreakoutThisWeek ? 'Yes' : 'No'}
          tone={row.isLongTermBreakoutThisWeek ? 'brand' : 'neutral'}
        />
      ),
    },
    {
      key: 'longTermBreakoutCount',
      header: 'Past breakouts',
      align: 'right',
      render: (row) => formatInteger(row.longTermBreakoutCount),
    },
    {
      key: 'openTradeCount',
      header: 'Open trades',
      align: 'right',
      render: (row) => formatInteger(row.openTradeCount),
    },
  ], []);

  const emptyMessage = search.trim()
    ? 'No stocks matched the current search.'
    : 'No stocks are available in this dataset.';

  return (
    <section className="ltb-tab-panel" aria-label="Stocks">
      <div className="ltb-toolbar">
        <div className="fdl-field ltb-search-field">
          <label htmlFor={`${idPrefix}-search`}>Search stock</label>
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
        Showing <strong>{formatInteger(rows.length)}</strong> of{' '}
        <strong>{formatInteger(stocks.length)}</strong>{' '}
        {stocks.length === 1 ? 'stock' : 'stocks'} analyzed in this dataset. Search by company name
        or code, then expand any row to view its charts, fundamentals and all past breakouts.
      </p>

      <ExpandableGrid
        columns={columns}
        rows={rows}
        getRowId={(row, index) => row.id ?? row.screenerCompanyId ?? row.companyCode ?? index}
        getRowLabel={(row) => row.companyName || row.companyCode}
        renderExpanded={(row) => (
          <StockDetailLoader
            detailFile={row.detailFile}
            dataClient={dataClient}
            summaryStock={row}
            thisWeekEvents={row.thisWeekBreakouts}
            priceScaleMode={priceScaleMode}
            sharedFilters={sharedFilters}
          />
        )}
        defaultSort={{ key: 'company', direction: 'asc' }}
        ariaLabel="Stocks"
        emptyMessage={emptyMessage}
      />
    </section>
  );
}
