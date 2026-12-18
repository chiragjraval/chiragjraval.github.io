import React from 'react';
import { toggleFilterValue } from './filterHelpers.js';

function normalizeOptions(options) {
  return (options || []).map((option) => (
    option && typeof option === 'object' && !React.isValidElement(option)
      ? { value: option.value, label: option.label ?? String(option.value) }
      : { value: option, label: String(option) }
  ));
}

export default function FilterPills({
  options = [],
  selected = [],
  onChange,
  allLabel = 'All',
  allowAll = true,
  singleSelect = false,
  disabled = false,
  ariaLabel = 'Filter options',
  className = '',
}) {
  const normalized = normalizeOptions(options);
  const activeValues = Array.isArray(selected) ? selected : [];
  const allActive = activeValues.length === 0;

  function handleAll() {
    onChange?.([]);
  }

  function handleToggle(value) {
    if (singleSelect) {
      onChange?.(activeValues.includes(value) ? [] : [value]);
      return;
    }
    onChange?.(toggleFilterValue(activeValues, value));
  }

  return (
    <div
      className={`fdl-pill-group ${className}`.trim()}
      role="group"
      aria-label={ariaLabel}
    >
      {allowAll && (
        <button
          type="button"
          className={`fdl-pill${allActive ? ' is-active' : ''}`}
          aria-pressed={allActive}
          disabled={disabled}
          onClick={handleAll}
        >
          {allLabel}
        </button>
      )}
      {normalized.map((option) => {
        const active = activeValues.includes(option.value);
        return (
          <button
            key={String(option.value)}
            type="button"
            className={`fdl-pill${active ? ' is-active' : ''}`}
            aria-pressed={active}
            disabled={disabled}
            onClick={() => handleToggle(option.value)}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
