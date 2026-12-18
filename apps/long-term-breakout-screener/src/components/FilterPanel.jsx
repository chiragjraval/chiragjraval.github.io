import React, { useId } from 'react';
import {
  DateRangeInputs,
  FilterPills,
} from '@common-screener';
import {
  createDefaultFilters,
  isCustomRangeActive,
} from '../utils/breakoutFilters.js';
export default function FilterPanel({
  years,
  filters,
  onChange,
}) {
  const idPrefix = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const customRangeActive = isCustomRangeActive(filters.dateRange);

  function update(patch) {
    onChange({ ...filters, ...patch });
  }

  return (
    <div className="ltb-filter-panel">
      <div className="ltb-filter-section">
        <div className="ltb-filter-section-head">
          <h2>Breakout year</h2>
          {customRangeActive && <span className="fdl-badge is-warning">Custom range active</span>}
        </div>
        <FilterPills
          options={(years || []).map((year) => ({ value: year, label: String(year) }))}
          selected={filters.years}
          onChange={(selectedYears) => update({ years: selectedYears })}
          allLabel="All"
          disabled={customRangeActive}
          ariaLabel="Filter stock breakouts by year"
        />
        {customRangeActive && (
          <p className="ltb-filter-note">
            The custom date range below overrides year pills. Clear the range to use year selection again.
          </p>
        )}
      </div>

      <div className="ltb-filter-section">
        <h2>Custom date range</h2>
        <DateRangeInputs
          value={filters.dateRange}
          onChange={(dateRange) => update({ dateRange })}
          startLabel="From breakout date"
          endLabel="To breakout date"
          clearable
          clearLabel="Clear range"
          idPrefix={`${idPrefix}-range`}
        />
        <p className="ltb-filter-note">Inclusive bounds on breakout date.</p>
      </div>

      <div className="ltb-filter-actions">
        <button
          type="button"
          className="fdl-button fdl-button-primary"
          onClick={() => onChange(createDefaultFilters())}
        >
          Reset analysis filters
        </button>
      </div>
    </div>
  );
}
