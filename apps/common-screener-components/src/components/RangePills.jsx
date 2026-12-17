import React from 'react';

export default function RangePills({
  options = [],
  value,
  onChange,
  allowClear = false,
  ariaLabel = 'Range options',
  className = '',
}) {
  const normalized = (options || []).map((option) => (
    option && typeof option === 'object'
      ? { value: option.value, label: option.label ?? String(option.value) }
      : { value: option, label: String(option) }
  ));
  return (
    <div
      className={`fdl-pill-group ${className}`.trim()}
      role="group"
      aria-label={ariaLabel}
    >
      {normalized.map((option) => {
        const active = value === option.value;
        return (
          <button
            key={String(option.value)}
            type="button"
            className={`fdl-pill${active ? ' is-active' : ''}`}
            aria-pressed={active}
            onClick={() => {
              if (active && allowClear) {
                onChange?.(null);
              } else {
                onChange?.(option.value);
              }
            }}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
