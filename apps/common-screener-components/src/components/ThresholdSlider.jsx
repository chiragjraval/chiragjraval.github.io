import React, { useEffect, useId, useState } from 'react';
import { clampNumber } from './filterHelpers.js';

export default function ThresholdSlider({
  label,
  value,
  min = 0,
  max = 100,
  step = 1,
  onChange,
  formatValue,
  suffix = '',
  description,
  disabled = false,
  id,
  className = '',
}) {
  const generatedId = useId();
  const inputId = id || `fdl-threshold-${generatedId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const numericValue = Number.isFinite(value) ? value : min;
  const [textValue, setTextValue] = useState(String(numericValue));

  useEffect(() => {
    setTextValue(String(numericValue));
  }, [numericValue]);

  function displayValue(number) {
    if (typeof formatValue === 'function') {
      return formatValue(number);
    }
    return `${number}${suffix}`;
  }

  function commit(raw) {
    const next = clampNumber(raw, min, max, numericValue);
    setTextValue(String(next));
    if (next !== numericValue) {
      onChange?.(next);
    }
  }

  return (
    <div className={`fdl-threshold ${className}`.trim()}>
      <div className="fdl-threshold-head">
        <label htmlFor={inputId}>{label}</label>
        <span className="fdl-threshold-value">{displayValue(numericValue)}</span>
      </div>
      <div className="fdl-threshold-controls">
        <input
          id={inputId}
          type="range"
          min={min}
          max={max}
          step={step}
          value={numericValue}
          disabled={disabled}
          onChange={(event) => commit(event.target.value)}
          aria-valuetext={displayValue(numericValue)}
        />
        <input
          type="number"
          className="fdl-input fdl-threshold-number"
          min={min}
          max={max}
          step={step}
          value={textValue}
          disabled={disabled}
          aria-label={`${label} numeric value`}
          onChange={(event) => {
            const raw = event.target.value;
            setTextValue(raw);
            if (raw !== '') {
              const parsed = Number(raw);
              if (Number.isFinite(parsed)) {
                const clamped = clampNumber(parsed, min, max, numericValue);
                if (clamped !== numericValue) {
                  onChange?.(clamped);
                }
              }
            }
          }}
          onBlur={(event) => commit(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              commit(event.currentTarget.value);
            }
          }}
        />
      </div>
      {description && <p className="fdl-threshold-description">{description}</p>}
    </div>
  );
}
