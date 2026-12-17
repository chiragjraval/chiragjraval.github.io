import React, { useId } from 'react';
import { isValidDateRange } from './filterHelpers.js';

export default function DateRangeInputs({
  value = { start: '', end: '' },
  onChange,
  startLabel = 'From',
  endLabel = 'To',
  min,
  max,
  clearable = true,
  clearLabel = 'Clear',
  idPrefix,
  className = '',
}) {
  const generatedId = useId();
  const prefix = idPrefix || `fdl-date-range-${generatedId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const start = value?.start || '';
  const end = value?.end || '';
  const valid = isValidDateRange(start, end);

  function update(patch) {
    onChange?.({ start, end, ...patch });
  }

  return (
    <div className={`fdl-date-range ${className}`.trim()}>
      <div className="fdl-field">
        <label htmlFor={`${prefix}-start`}>{startLabel}</label>
        <input
          id={`${prefix}-start`}
          type="date"
          className="fdl-input"
          value={start}
          min={min}
          max={max}
          onChange={(event) => update({ start: event.target.value })}
        />
      </div>
      <div className="fdl-field">
        <label htmlFor={`${prefix}-end`}>{endLabel}</label>
        <input
          id={`${prefix}-end`}
          type="date"
          className="fdl-input"
          value={end}
          min={min}
          max={max}
          onChange={(event) => update({ end: event.target.value })}
        />
      </div>
      {clearable && (start || end) && (
        <button
          type="button"
          className="fdl-button fdl-button-subtle fdl-date-range-clear"
          onClick={() => onChange?.({ start: '', end: '' })}
        >
          {clearLabel}
        </button>
      )}
      {!valid && (
        <p className="fdl-field-error" role="alert">
          Start date must be on or before end date.
        </p>
      )}
    </div>
  );
}
