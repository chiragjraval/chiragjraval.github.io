import React, { useId } from 'react';
import {
  DateRangeInputs,
  FilterPills,
  ThresholdSlider,
} from '@common-screener';
import {
  createDefaultFilters,
  isCustomRangeActive,
} from '../utils/breakoutFilters.js';
import { formatInteger } from '../utils/formatting.js';

export default function FilterPanel({
  years,
  filters,
  onChange,
  maxWeeks,
}) {
  const idPrefix = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const customRangeActive = isCustomRangeActive(filters.dateRange);
  const maxDuration = Math.max(50, Number.isFinite(maxWeeks) ? maxWeeks : 50);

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
        <h2>ATH breakout</h2>
        <FilterPills
          options={[
            { value: 'ath', label: 'ATH' },
            { value: 'non-ath', label: 'Non-ATH' },
          ]}
          selected={!filters.athFilter || filters.athFilter === 'all' ? [] : [filters.athFilter]}
          onChange={(selected) => update({ athFilter: selected[0] || 'all' })}
          allLabel="All"
          singleSelect
          ariaLabel="Filter breakouts by ATH status"
        />
        <p className="ltb-filter-note">
          ATH breakouts broke a peak that was an all-time high when the peak formed.
        </p>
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

      <div className="ltb-filter-grid">
        <ThresholdSlider
          id={`${idPrefix}-weeks`}
          label="Minimum duration (weeks)"
          value={filters.minWeeks}
          min={1}
          max={maxDuration}
          step={1}
          onChange={(minWeeks) => update({ minWeeks })}
          formatValue={(value) => `${formatInteger(value)} weeks`}
          description="Weeks from peak to breakout. Default is 50 weeks for long-term events; lower it to include short-term events."
        />
        <ThresholdSlider
          id={`${idPrefix}-fundamentals`}
          label="Minimum fundamentals score"
          value={filters.minFundamentals}
          min={0}
          max={100}
          step={1}
          onChange={(minFundamentals) => update({ minFundamentals })}
          formatValue={(value) => `${formatInteger(value)} / 100`}
          description="Events with missing fundamentals are excluded only when this threshold is above 0."
        />
        <ThresholdSlider
          id={`${idPrefix}-momentum`}
          label="Minimum momentum score"
          value={filters.minMomentum}
          min={0}
          max={100}
          step={1}
          onChange={(minMomentum) => update({ minMomentum })}
          formatValue={(value) => `${formatInteger(value)} / 100`}
          description="Events with missing momentum are excluded only when this threshold is above 0."
        />
      </div>

      <div className="ltb-filter-actions">
        <button
          type="button"
          className="fdl-button fdl-button-primary"
          onClick={() => onChange(createDefaultFilters())}
        >
          Reset filters
        </button>
      </div>
    </div>
  );
}
