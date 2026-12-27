import React, { useId } from 'react';
import { DateRangeInputs, FilterPills } from '@common-screener';
import { isCustomRangeActive } from '../utils/breakoutFilters.js';

export default function FilterPanel({ years, filters, onChange }) {
  const idPrefix = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const customRangeActive = isCustomRangeActive(filters.dateRange);

  function update(patch) {
    onChange({ ...filters, ...patch });
  }

  return (
    <div className="ltb-filter-panel ltb-analysis-date-panel ltb-analysis-date-panel-compact">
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
            clearable={false}
            idPrefix={`${idPrefix}-range`}
          />
        </div>
      </div>
    </div>
  );
}
