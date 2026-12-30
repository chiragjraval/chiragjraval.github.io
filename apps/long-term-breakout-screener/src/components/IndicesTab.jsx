import React, { useId, useMemo, useState } from 'react';
import {
  formatInteger,
  formatScore,
} from '../utils/formatting.js';
import { IndexDetailLoader } from './IndexDetailPanel.jsx';
import WatchlistPanel from './WatchlistPanel.jsx';

export default function IndicesTab({
  summary,
  dataClient,
  priceScaleMode = 'log',
  onPriceScaleChange,
  sharedFilters,
}) {
  const idPrefix = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const [pickedId, setPickedId] = useState(null);
  const indices = useMemo(
    () => (Array.isArray(summary?.indices) ? summary.indices : []),
    [summary],
  );
  const getRowId = (row, index) => row.id ?? row.indexId ?? index;
  const selectedId = indices.some((row, index) => getRowId(row, index) === pickedId)
    ? pickedId
    : (indices[0] ? getRowId(indices[0], 0) : null);
  const selectedRow = indices.find((row, index) => getRowId(row, index) === selectedId) || null;

  return (
    <section className="ltb-tab-panel" aria-label="Indices">
      <p className="ltb-result-line">
        <strong>{formatInteger(indices.length)}</strong> indices tracked. Indices do not contribute to This Week counts or breakout analysis.
      </p>

      {indices.length === 0 ? (
        <div className="ltb-empty-detail ltb-empty-detail-block">{"No indices are available in this dataset."}</div>
      ) : (
      <div className="ltb-dashboard-split">
        <div className="ltb-watchlist-pane" id={`${idPrefix}-watchlist`}>
          <WatchlistPanel
            items={indices}
            selectedId={selectedId}
            onSelect={(id) => setPickedId(id)}
            getItemId={getRowId}
            getItemLabel={(row) => row.name || row.indexId || 'Index'}
            ariaLabel="Indices watchlist"
            countLabel={`${formatInteger(indices.length)}`}
            emptyMessage="No indices are available in this dataset."
            renderItem={(row) => {
              const totalBreakouts = row.breakoutCount ?? 0;
              return (
                <div className="ltb-watchlist-compact">
                  <div className="ltb-watchlist-row-top">
                    <div className="ltb-watchlist-left">
                      <span className="ltb-watchlist-name">{row.name || row.indexId}</span>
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
            <IndexDetailLoader
              detailFile={selectedRow.detailFile}
              dataClient={dataClient}
              summaryIndex={selectedRow}
              priceScaleMode={priceScaleMode}
                  onPriceScaleChange={onPriceScaleChange}
              sharedFilters={sharedFilters}
            />
          ) : (
            <div className="ltb-empty-detail">No indices are available in this dataset.</div>
          )}
        </div>
      </div>
      )}
    </section>
  );
}
