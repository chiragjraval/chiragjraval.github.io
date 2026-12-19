import React, { useId } from 'react';
import { FilterPills, ThresholdSlider } from '@common-screener';
import {
  applySharedTypeSelection,
  createDefaultSharedFilters,
  sharedFiltersToTypeSelection,
  updateSharedMinFundamentals,
  updateSharedMinMomentum,
  updateSharedMinWeeks,
} from '../utils/breakoutFilters.js';
import { formatInteger } from '../utils/formatting.js';

export default function SharedFilterPanel({
  filters,
  onChange,
  maxWeeks = 50,
  priceScaleMode = 'log',
  onPriceScaleChange,
}) {
  const idPrefix = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const maxDuration = Math.max(50, Number.isFinite(maxWeeks) ? maxWeeks : 50);
  const isLog = priceScaleMode !== 'linear';
  const selectedTypes = sharedFiltersToTypeSelection(filters);

  return (
    <div className="ltb-shared-controls" aria-label="Shared screener controls">
      <div className="ltb-shared-controls-head">
        <div className="ltb-price-scale" role="group" aria-label="Price chart scale">
          <span className="ltb-price-scale-label">Price scale</span>
          <div className="ltb-segmented-control">
            <button
              type="button"
              className={`ltb-segment-button${isLog ? ' is-active' : ''}`}
              aria-pressed={isLog}
              onClick={() => onPriceScaleChange?.('log')}
            >
              Logarithmic
            </button>
            <button
              type="button"
              className={`ltb-segment-button${!isLog ? ' is-active' : ''}`}
              aria-pressed={!isLog}
              onClick={() => onPriceScaleChange?.('linear')}
            >
              Linear
            </button>
          </div>
        </div>
        <button
          type="button"
          className="fdl-button"
          onClick={() => onChange?.(createDefaultSharedFilters())}
        >
          Reset shared filters
        </button>
      </div>

      <div className="ltb-filter-section">
        <h2>Breakout filters</h2>
        <FilterPills
          options={[
            { value: 'ath', label: 'ATH' },
            { value: 'non-ath', label: 'Non-ATH' },
            { value: 'long-term', label: 'Long-Term' },
            { value: 'short-term', label: 'Short-Term' },
          ]}
          selected={selectedTypes}
          onChange={(selected) => onChange?.(applySharedTypeSelection(filters, selected))}
          allLabel="All"
          ariaLabel="Shared breakout filters"
        />
        <p className="ltb-filter-note">
          Filters apply across every tab. Defaults are ATH + Long-Term with a 50-week minimum duration, 90+ momentum, and 60+ fundamentals.
        </p>
      </div>

      <div className="ltb-filter-grid">
        <ThresholdSlider
          id={`${idPrefix}-weeks`}
          label="Minimum breakout duration (weeks)"
          value={filters.minWeeks}
          min={1}
          max={maxDuration}
          step={1}
          onChange={(minWeeks) => onChange?.(updateSharedMinWeeks(filters, minWeeks))}
          formatValue={(value) => `${formatInteger(value)} weeks`}
          description="Values below 50 switch to Short-Term; values at or above 50 switch to Long-Term."
        />
        <ThresholdSlider
          id={`${idPrefix}-momentum`}
          label="Minimum momentum score"
          value={filters.minMomentum}
          min={0}
          max={100}
          step={1}
          onChange={(minMomentum) => onChange?.(updateSharedMinMomentum(filters, minMomentum))}
          formatValue={(value) => `${formatInteger(value)} / 100`}
          description="Events with missing momentum are excluded only when this threshold is above 0."
        />
        <ThresholdSlider
          id={`${idPrefix}-fundamentals`}
          label="Minimum fundamentals score"
          value={filters.minFundamentals}
          min={0}
          max={100}
          step={1}
          onChange={(minFundamentals) => onChange?.(updateSharedMinFundamentals(filters, minFundamentals))}
          formatValue={(value) => `${formatInteger(value)} / 100`}
          description="Events without fundamentals, including index events, are excluded when this threshold is above 0."
        />
      </div>
    </div>
  );
}
