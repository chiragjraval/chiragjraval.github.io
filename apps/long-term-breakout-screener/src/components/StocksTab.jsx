import React, { useId, useMemo, useState } from 'react';
import { filterStocks } from '../utils/breakoutFilters.js';
import {
  formatInteger,
  formatMarketCap,
  formatScore,
} from '../utils/formatting.js';
import { StockDetailLoader } from './StockDetailPanel.jsx';
import WatchlistPanel from './WatchlistPanel.jsx';
import CompanyInfoButton from './CompanyInfoButton.jsx';

export default function StocksTab({
  summary,
  dataClient,
  dataSourceId,
  priceScaleMode = 'log',
  onPriceScaleChange,
  sharedFilters,
}) {
  const idPrefix = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const [search, setSearch] = useState('');
  const [pickedId, setPickedId] = useState(null);
  const stocks = useMemo(
    () => (Array.isArray(summary?.stocks) ? summary.stocks : []),
    [summary],
  );
  const rows = useMemo(() => filterStocks(stocks, search), [stocks, search]);
  const getRowId = (row, index) => row.id ?? row.screenerCompanyId ?? row.companyCode ?? index;
  const selectedId = rows.some((row, index) => getRowId(row, index) === pickedId)
    ? pickedId
    : (rows[0] ? getRowId(rows[0], 0) : null);
  const selectedRow = rows.find((row, index) => getRowId(row, index) === selectedId) || null;

  const emptyMessage = search.trim()
    ? 'No stocks matched the current search.'
    : 'No stocks are available in this dataset.';

  return (
    <section className="ltb-tab-panel" aria-label="Stocks">
      <div className="ltb-toolbar">
        <div className="fdl-field ltb-search-field">
          <label className="sr-only" htmlFor={`${idPrefix}-search`}>Search stock</label>
          <input
            id={`${idPrefix}-search`}
            type="search"
            className="fdl-input"
            value={search}
            placeholder="Search company name or code"
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
        <span className="ltb-result-count">{formatInteger(rows.length)} stocks</span>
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
            getItemLabel={(row) => row.companyName || row.companyCode || 'Stock'}
            ariaLabel="Stocks watchlist"
            countLabel={`${formatInteger(rows.length)}`}
            emptyMessage={emptyMessage}
            renderItem={(row) => {
              const totalBreakouts = row.longTermBreakoutCount ?? row.breakoutCount ?? 0;
              return (
                <div className="ltb-watchlist-compact">
                  <div className="ltb-watchlist-row-top">
                    <div className="ltb-watchlist-left">
                      <span className="ltb-watchlist-name">{row.companyName || row.companyCode}</span>
                      <CompanyInfoButton stock={row} dataClient={dataClient} />
                      <span className="ltb-watchlist-meta-item">{formatMarketCap(row.marketCap)}</span>
                    </div>
                    <span className="ltb-watchlist-return">{formatInteger(totalBreakouts)}</span>
                  </div>
                  <div className="ltb-watchlist-row-meta">
                    <span>M {formatScore(row.latestMomentumScore)}</span>
                    <span>F {formatScore(row.latestFundamentalsScore)}</span>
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
              detailFile={selectedRow.detailFile}
              dataClient={dataClient}
              summaryStock={selectedRow}
              thisWeekEvents={selectedRow.thisWeekBreakouts}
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
