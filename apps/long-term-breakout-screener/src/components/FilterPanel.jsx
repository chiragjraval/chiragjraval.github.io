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
    <div className="ltb-filter-panel ltb-analysis-date-panel">
      <div className="ltb-filter-section-head">
        <div className="ltb-filter-title-group">
          <h2>Breakout date</h2>
          {customRangeActive && (
            <span className="fdl-badge is-warning">Custom range active</span>
          )}
        </div>
      </div>

      <div className="ltb-analysis-date-row">
        <div className="ltb-analysis-year-pills">
          <FilterPills
            options={(years || []).map((year) => ({ value: year, label: String(year) }))}
            selected={filters.years}
            onChange={(selectedYears) => update({ years: selectedYears })}
            allLabel="All"
            disabled={customRangeActive}
            ariaLabel="Filter stock breakouts by year"
          />
        </div>

        <div className="ltb-analysis-date-inputs">
          <DateRangeInputs
            className="ltb-compact-date-range"
            value={filters.dateRange}
            onChange={(dateRange) => update({ dateRange })}
            startLabel="From"
            endLabel="To"
            clearable
            clearLabel="Clear"
            idPrefix={`${idPrefix}-range`}
          />
        </div>

        <div className="ltb-filter-actions ltb-analysis-filter-actions">
          <button
            type="button"
            className="fdl-button fdl-button-primary"
            onClick={() => onChange(createDefaultFilters())}
          >
            Reset analysis filters
          </button>
        </div>
      </div>

      {customRangeActive && (
        <p className="ltb-filter-note">
          Custom date range overrides year pills. Clear the range to use year selection again.
        </p>
      )}
    </div>
  );
}
