import React, { useMemo, useState } from 'react';
import { sortRows } from './filterHelpers.js';

function nextSort(current, column) {
  if (!current || current.key !== column.key) {
    return { key: column.key, direction: column.defaultDirection || 'asc' };
  }
  return {
    key: column.key,
    direction: current.direction === 'asc' ? 'desc' : 'asc',
  };
}

function defaultRowId(row, index) {
  return row?.id ?? row?.eventId ?? row?.screenerCompanyId ?? index;
}

export default function ExpandableGrid({
  columns = [],
  rows = [],
  getRowId = (row) => defaultRowId(row, rows.indexOf(row)),
  getRowLabel,
  renderExpanded,
  defaultSort = null,
  onSortChange,
  defaultExpandedIds = [],
  expandedIds: controlledExpandedIds,
  onExpandedChange,
  emptyMessage = 'No rows match the current view.',
  caption,
  ariaLabel = 'Data grid',
  className = '',
  tableClassName = '',
}) {
  const [sort, setSort] = useState(defaultSort);
  const [uncontrolledExpanded, setUncontrolledExpanded] = useState(() => new Set(defaultExpandedIds));
  const isExpandedControlled = controlledExpandedIds !== undefined;
  const expandedSet = useMemo(() => {
    if (isExpandedControlled) {
      return new Set(controlledExpandedIds || []);
    }
    return uncontrolledExpanded;
  }, [isExpandedControlled, controlledExpandedIds, uncontrolledExpanded]);

  const sortedRows = useMemo(() => sortRows(rows, columns, sort), [rows, columns, sort]);
  const hasExpansion = typeof renderExpanded === 'function';
  const columnCount = columns.length + (hasExpansion ? 1 : 0);

  function handleSort(column) {
    if (column.sortable === false) {
      return;
    }
    const next = nextSort(sort, column);
    setSort(next);
    if (onSortChange) {
      onSortChange(next);
    }
  }

  function setExpanded(nextSet) {
    const nextIds = [...nextSet];
    if (!isExpandedControlled) {
      setUncontrolledExpanded(nextSet);
    }
    if (onExpandedChange) {
      onExpandedChange(nextIds);
    }
  }

  function toggleRow(rowId) {
    const next = new Set(expandedSet);
    if (next.has(rowId)) {
      next.delete(rowId);
    } else {
      next.add(rowId);
    }
    setExpanded(next);
  }

  function cellValue(row, column, rowIndex) {
    if (typeof column.accessor === 'function') {
      return column.accessor(row, rowIndex);
    }
    return row?.[column.key];
  }

  function renderCell(row, column, rowIndex) {
    if (typeof column.render === 'function') {
      return column.render(row, rowIndex);
    }
    const value = cellValue(row, column, rowIndex);
    if (value === null || value === undefined) {
      return '';
    }
    return value;
  }

  return (
    <div className={`fdl-grid-wrap ${className}`.trim()}>
      <table className={`fdl-grid ${tableClassName}`.trim()} aria-label={ariaLabel}>
        {caption && <caption className="fdl-grid-caption">{caption}</caption>}
        <thead>
          <tr>
            {hasExpansion && (
              <th scope="col" className="fdl-grid-expand-header">
                <span className="fdl-visually-hidden">Details</span>
              </th>
            )}
            {columns.map((column) => {
              const activeSort = sort?.key === column.key;
              const ariaSort = activeSort
                ? (sort.direction === 'desc' ? 'descending' : 'ascending')
                : 'none';
              return (
                <th
                  key={column.key}
                  scope="col"
                  aria-sort={column.sortable === false ? undefined : ariaSort}
                  className={[
                    column.headerClassName || '',
                    column.align ? `is-${column.align}` : '',
                    column.width ? 'has-width' : '',
                  ].filter(Boolean).join(' ')}
                  style={column.width ? { width: column.width } : undefined}
                >
                  {column.sortable === false ? (
                    column.header
                  ) : (
                    <button
                      type="button"
                      className="fdl-grid-sort-button"
                      onClick={() => handleSort(column)}
                    >
                      <span>{column.header}</span>
                      <span className="fdl-grid-sort-indicator" aria-hidden="true">
                        {activeSort ? (sort.direction === 'asc' ? '▲' : '▼') : '↕'}
                      </span>
                    </button>
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {sortedRows.length === 0 && (
            <tr className="fdl-grid-empty-row">
              <td colSpan={Math.max(1, columnCount)}>{emptyMessage}</td>
            </tr>
          )}
          {sortedRows.map((row, rowIndex) => {
            const rowId = getRowId(row, rowIndex);
            const isExpanded = expandedSet.has(rowId);
            const rowLabel = getRowLabel ? getRowLabel(row, rowIndex) : '';
            return (
              <React.Fragment key={rowId}>
                <tr className={`fdl-grid-row${isExpanded ? ' is-expanded' : ''}`}>
                  {hasExpansion && (
                    <td className="fdl-grid-expand-cell">
                      <button
                        type="button"
                        className="fdl-grid-expand-button"
                        aria-expanded={isExpanded}
                        aria-label={`${isExpanded ? 'Collapse' : 'Expand'}${rowLabel ? ` ${rowLabel}` : ''} details`}
                        onClick={() => toggleRow(rowId)}
                      >
                        <span aria-hidden="true">{isExpanded ? '−' : '+'}</span>
                      </button>
                    </td>
                  )}
                  {columns.map((column) => (
                    <td
                      key={column.key}
                      className={[
                        column.className || '',
                        column.align ? `is-${column.align}` : '',
                      ].filter(Boolean).join(' ')}
                    >
                      {renderCell(row, column, rowIndex)}
                    </td>
                  ))}
                </tr>
                {hasExpansion && isExpanded && (
                  <tr className="fdl-grid-expanded-row">
                    <td colSpan={Math.max(1, columnCount)}>
                      <div className="fdl-grid-expanded-content">
                        {renderExpanded(row, { columns, rowIndex })}
                      </div>
                    </td>
                  </tr>
                )}
              </React.Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
