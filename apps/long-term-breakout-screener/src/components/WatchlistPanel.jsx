import React from 'react';

export default function WatchlistPanel({
  items = [],
  selectedId = null,
  onSelect,
  getItemId = (item, index) => item?.id ?? index,
  getItemLabel = () => '',
  renderItem,
  emptyMessage = 'No items match the current view.',
  ariaLabel = 'Watchlist',
  countLabel,
}) {
  return (
    <div className="ltb-watchlist" aria-label={ariaLabel}>
      <div className="ltb-watchlist-head">
        <span className="ltb-watchlist-title">{ariaLabel}</span>
        {countLabel ? <span className="ltb-watchlist-count">{countLabel}</span> : null}
      </div>
      {items.length === 0 ? (
        <p className="ltb-watchlist-empty">{emptyMessage}</p>
      ) : (
        <ul className="ltb-watchlist-list" role="listbox" aria-label={ariaLabel}>
          {items.map((item, index) => {
            const id = getItemId(item, index);
            const selected = id === selectedId;
            const label = getItemLabel(item, index);
            return (
              <li key={id} className="ltb-watchlist-item">
                <button
                  type="button"
                  role="option"
                  aria-selected={selected}
                  className={`ltb-watchlist-row${selected ? ' is-selected' : ''}`}
                  onClick={() => onSelect?.(id, item)}
                >
                  {renderItem ? renderItem(item, { selected }) : <span className="ltb-watchlist-name">{label}</span>}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
