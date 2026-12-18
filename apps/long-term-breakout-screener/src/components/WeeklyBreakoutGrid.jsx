import React, { useMemo } from 'react';
import {
  ExpandableGrid,
  StatusBadge,
} from '@common-screener';
import {
  formatDate,
  formatMarketCap,
  formatPrice,
  formatScore,
  formatSignedPercent,
  formatWeeks,
} from '../utils/formatting.js';
import { StockDetailLoader } from './StockDetailPanel.jsx';

function ReturnValue({ event, field }) {
  const value = event?.[field];
  if (!Number.isFinite(value)) {
    return '—';
  }
  return (
    <span className={value < 0 ? 'ltb-negative' : value > 0 ? 'ltb-positive' : ''}>
      {formatSignedPercent(value)}
    </span>
  );
}

function HoldValue({ event }) {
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

function AthBadge({ event }) {
  if (!event?.isAth) {
    return <span className="ltb-muted">—</span>;
  }
  return (
    <StatusBadge
      label="ATH"
      tone="info"
      title="All-time-high breakout"
    />
  );
}

export default function WeeklyBreakoutGrid({
  rows,
  dataClient,
  emptyMessage,
  priceScaleMode = 'log',
}) {
  const columns = useMemo(() => [
    {
      key: 'company',
      header: 'Company',
      accessor: (row) => row.stock.companyName || row.stock.companyCode,
      render: (row) => {
        const { stock, events } = row;
        return (
          <div className="ltb-company-cell">
            {stock.screenerCompanyLink ? (
              <a
                className="ltb-company-link"
                href={stock.screenerCompanyLink}
                target="_blank"
                rel="noreferrer noopener"
              >
                {stock.companyName || stock.companyCode}
              </a>
            ) : (
              <span className="ltb-company-name">{stock.companyName || stock.companyCode}</span>
            )}
            <span className="ltb-muted ltb-company-code">{stock.companyCode}</span>
            {events.length > 1 && (
              <span className="ltb-multi-note">{events.length} breakouts this week</span>
            )}
          </div>
        );
      },
    },
    {
      key: 'marketCap',
      header: 'Market cap',
      align: 'right',
      accessor: (row) => row.stock.marketCap,
      render: (row) => formatMarketCap(row.stock.marketCap),
    },
    {
      key: 'peakDate',
      header: 'Peak date',
      accessor: (row) => row.primaryEvent?.peakDate,
      render: (row) => formatDate(row.primaryEvent?.peakDate),
    },
    {
      key: 'peakPrice',
      header: 'Peak price',
      align: 'right',
      accessor: (row) => row.primaryEvent?.peakPrice,
      render: (row) => formatPrice(row.primaryEvent?.peakPrice),
    },
    {
      key: 'entryPrice',
      header: 'Breakout price',
      align: 'right',
      accessor: (row) => row.primaryEvent?.entryPrice,
      render: (row) => formatPrice(row.primaryEvent?.entryPrice),
    },
    {
      key: 'weeksToBreak',
      header: 'Weeks to break',
      align: 'right',
      accessor: (row) => row.primaryEvent?.weeksToBreak,
      render: (row) => formatWeeks(row.primaryEvent?.weeksToBreak),
    },
    {
      key: 'isLongTerm',
      header: 'Long-term',
      align: 'center',
      accessor: (row) => Boolean(row.primaryEvent?.isLongTerm),
      render: (row) => (
        <StatusBadge
          label={row.primaryEvent?.isLongTerm ? 'Long-term' : 'Short-term'}
          tone={row.primaryEvent?.isLongTerm ? 'brand' : 'neutral'}
        />
      ),
    },
    {
      key: 'isAth',
      header: 'ATH',
      align: 'center',
      accessor: (row) => Boolean(row.primaryEvent?.isAth),
      render: (row) => <AthBadge event={row.primaryEvent} />,
    },
    {
      key: 'momentumScore',
      header: 'Momentum',
      align: 'right',
      accessor: (row) => row.primaryEvent?.momentumScore,
      render: (row) => formatScore(row.primaryEvent?.momentumScore),
    },
    {
      key: 'fundamentalsScore',
      header: 'Fundamentals',
      align: 'right',
      accessor: (row) => row.primaryEvent?.fundamentalsScore,
      render: (row) => formatScore(row.primaryEvent?.fundamentalsScore),
    },
    {
      key: 'status',
      header: 'Status',
      accessor: (row) => row.primaryEvent?.status,
      render: (row) => (
        <StatusBadge status={row.primaryEvent?.status} />
      ),
    },
    {
      key: 'holdWeeks',
      header: 'Hold',
      align: 'right',
      accessor: (row) => row.primaryEvent?.holdWeeks,
      render: (row) => <HoldValue event={row.primaryEvent} />,
    },
    {
      key: 'returnPct',
      header: 'Return %',
      align: 'right',
      accessor: (row) => row.primaryEvent?.returnPct,
      render: (row) => <ReturnValue event={row.primaryEvent} field="returnPct" />,
    },
    {
      key: 'cagrPct',
      header: 'CAGR %',
      align: 'right',
      accessor: (row) => row.primaryEvent?.cagrPct,
      render: (row) => <ReturnValue event={row.primaryEvent} field="cagrPct" />,
    },
  ], []);

  return (
    <ExpandableGrid
      columns={columns}
      rows={rows}
      getRowId={(row, index) => row.id ?? index}
      getRowLabel={(row) => row.stock.companyName || row.stock.companyCode}
      renderExpanded={(row) => (
        <StockDetailLoader
          detailFile={row.stock.detailFile}
          dataClient={dataClient}
          summaryStock={row.stock}
          thisWeekEvents={row.allEvents}
          priceScaleMode={priceScaleMode}
        />
      )}
      defaultSort={{ key: 'weeksToBreak', direction: 'desc' }}
      emptyMessage={emptyMessage}
      ariaLabel="Weekly breakouts"
    />
  );
}
