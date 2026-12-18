import React, { useMemo, useState } from 'react';
import { ExpandableGrid, StatusBadge } from '@common-screener';
import {
  buildStockLookup,
  createDefaultFilters,
  filterBreakouts,
  findStockForBreakout,
  getDistinctBreakoutYears,
  getMaxWeeksToBreak,
  summarizeBreakouts,
} from '../utils/breakoutFilters.js';
import {
  formatDate,
  formatInteger,
  formatPrice,
  formatScore,
  formatSignedPercent,
  formatWeeks,
} from '../utils/formatting.js';
import FilterPanel from './FilterPanel.jsx';
import ResultsSummary from './ResultsSummary.jsx';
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

export default function BreakoutAnalysisTab({ breakouts, summary, dataClient }) {
  const events = useMemo(
    () => (Array.isArray(breakouts) ? breakouts : []),
    [breakouts],
  );
  const stockLookup = useMemo(
    () => buildStockLookup(summary?.stocks),
    [summary],
  );
  const years = useMemo(() => getDistinctBreakoutYears(events), [events]);
  const maxWeeks = useMemo(() => getMaxWeeksToBreak(events), [events]);
  const [filters, setFilters] = useState(() => createDefaultFilters());
  const filtered = useMemo(() => filterBreakouts(events, filters), [events, filters]);
  const stats = useMemo(() => summarizeBreakouts(filtered), [filtered]);

  const columns = useMemo(() => [
    {
      key: 'companyName',
      header: 'Company',
      accessor: (row) => row.companyName || row.companyCode,
      render: (row) => (
        <div className="ltb-company-cell">
          <span className="ltb-company-name">{row.companyName || row.companyCode}</span>
          <span className="ltb-muted ltb-company-code">{row.companyCode}</span>
        </div>
      ),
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
      key: 'returnPct',
      header: 'Return %',
      align: 'right',
      render: (row) => valueCell(row.returnPct, (value) => formatSignedPercent(value)),
    },
    {
      key: 'cagrPct',
      header: 'CAGR %',
      align: 'right',
      render: (row) => valueCell(row.cagrPct, (value) => formatSignedPercent(value)),
    },
  ], []);

  return (
    <section className="ltb-tab-panel ltb-analysis" aria-label="Breakout analysis">
      <p className="ltb-result-line">
        <strong>{formatInteger(events.length)}</strong> long-term stock breakouts (≥50 weeks) across{' '}
        {formatInteger(years.length)} breakout years. Indices are excluded from this analysis.
      </p>

      <FilterPanel
        years={years}
        filters={filters}
        onChange={setFilters}
        maxWeeks={maxWeeks}
      />

      <ResultsSummary stats={stats} />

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
                }}
                thisWeekEvents={summaryStock?.thisWeekBreakouts}
              />
            );
          }}
          defaultSort={{ key: 'breakoutDate', direction: 'desc' }}
          ariaLabel="Matching long-term breakouts"
          emptyMessage="No long-term breakouts match the current filters."
        />
      </div>
    </section>
  );
}
