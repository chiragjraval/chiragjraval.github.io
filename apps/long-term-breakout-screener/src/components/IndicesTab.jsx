import React, { useMemo } from 'react';
import {
  ExpandableGrid,
  StatusBadge,
} from '@common-screener';
import {
  formatDate,
  formatInteger,
  formatPrice,
  formatScore,
} from '../utils/formatting.js';
import { IndexDetailLoader } from './IndexDetailPanel.jsx';

export default function IndicesTab({
  summary,
  dataClient,
  priceScaleMode = 'log',
  sharedFilters,
}) {
  const indices = Array.isArray(summary?.indices) ? summary.indices : [];

  const columns = useMemo(() => [
    {
      key: 'name',
      header: 'Index',
      accessor: (row) => row.name || row.indexId,
      render: (row) => (
        <div className="ltb-company-cell">
          {row.screenerCompanyLink ? (
            <a
              className="ltb-company-link"
              href={row.screenerCompanyLink}
              target="_blank"
              rel="noreferrer noopener"
            >
              {row.name || row.indexId}
            </a>
          ) : (
            <span className="ltb-company-name">{row.name || row.indexId}</span>
          )}
          <span className="ltb-muted ltb-company-code">{row.indexId}</span>
        </div>
      ),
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
      key: 'isBreakoutThisWeek',
      header: 'Breakout this week',
      align: 'center',
      render: (row) => (
        <StatusBadge
          label={row.isBreakoutThisWeek ? 'Yes' : 'No'}
          tone={row.isBreakoutThisWeek ? 'brand' : 'neutral'}
        />
      ),
    },
    {
      key: 'breakoutCount',
      header: 'Past breakouts',
      align: 'right',
      render: (row) => formatInteger(row.breakoutCount),
    },
  ], []);

  return (
    <section className="ltb-tab-panel" aria-label="Indices">
      <p className="ltb-result-line">
        <strong>{formatInteger(indices.length)}</strong> indices tracked separately. Indices never
        contribute to This Week counts, breakout analysis filters, averages or returns. Expand an index
        to view its price and momentum charts.
      </p>

      <ExpandableGrid
        columns={columns}
        rows={indices}
        getRowId={(row, index) => row.id ?? row.indexId ?? index}
        getRowLabel={(row) => row.name || row.indexId}
        renderExpanded={(row) => (
          <IndexDetailLoader
            detailFile={row.detailFile}
            dataClient={dataClient}
            summaryIndex={row}
            priceScaleMode={priceScaleMode}
            sharedFilters={sharedFilters}
          />
        )}
        defaultSort={{ key: 'name', direction: 'asc' }}
        ariaLabel="Indices"
        emptyMessage="No indices are available in this dataset."
      />
    </section>
  );
}
