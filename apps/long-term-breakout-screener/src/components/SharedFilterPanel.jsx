import React, { useId } from 'react';
import { RangePills, ThresholdSlider } from '@common-screener';
import {
  SHARED_FILTER_PRESETS,
  applySharedFilterPreset,
  createDefaultSharedFilters,
  getSharedFilterGroupState,
  getSharedFilterPreset,
  matchSharedFilterPreset,
  setSharedAthFilter,
  setSharedFundamentalsPreset,
  setSharedMomentumPreset,
  setSharedTermFilter,
  updateSharedMinFundamentals,
  updateSharedMinMomentum,
  updateSharedMinWeeks,
} from '../utils/breakoutFilters.js';
import { formatInteger } from '../utils/formatting.js';

const TYPE_OPTIONS = [
  { value: 'all', label: 'All' },
  { value: 'ath', label: 'ATH' },
  { value: 'non-ath', label: 'Non-ATH' },
];

const DURATION_OPTIONS = [
  { value: 'all', label: 'All' },
  { value: 'long-term', label: 'Long-Term' },
  { value: 'short-term', label: 'Short-Term' },
];

const THRESHOLD_OPTIONS = [
  { value: 'all', label: 'All' },
  { value: 'medium', label: 'Medium ≥70' },
  { value: 'high', label: 'High ≥90' },
];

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
  const activePresetId = matchSharedFilterPreset(filters);
  const activePreset = activePresetId ? getSharedFilterPreset(activePresetId) : null;
  const groupState = getSharedFilterGroupState(filters);

  return (
    <div className="ltb-shared-controls" aria-label="Shared screener controls">
      <div className="ltb-preset-bar">
        <div className="ltb-preset-group">
          <span className="ltb-preset-label">Presets</span>
          <div className="fdl-pill-group" role="group" aria-label="Shared filter presets">
            {SHARED_FILTER_PRESETS.map((preset) => {
              const active = activePresetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  className={`fdl-pill${active ? ' is-active' : ''}`}
                  aria-pressed={active}
                  onClick={() => onChange?.(applySharedFilterPreset(filters, preset.id))}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>
        {!activePreset && (
          <span className="fdl-badge is-warning" aria-label="Custom filters active">
            Custom
          </span>
        )}
      </div>

      <div className="ltb-filter-cards">
        <section className="ltb-filter-card" aria-labelledby={`${idPrefix}-type-heading`}>
          <h3 id={`${idPrefix}-type-heading`}>Type</h3>
          <RangePills
            options={TYPE_OPTIONS}
            value={groupState.type}
            onChange={(value) => onChange?.(setSharedAthFilter(filters, value))}
            ariaLabel="Breakout type"
          />
        </section>

        <section className="ltb-filter-card" aria-labelledby={`${idPrefix}-duration-heading`}>
          <h3 id={`${idPrefix}-duration-heading`}>Breakout Duration</h3>
          <RangePills
            options={DURATION_OPTIONS}
            value={groupState.duration}
            onChange={(value) => onChange?.(setSharedTermFilter(filters, value))}
            ariaLabel="Breakout duration group"
          />
          <ThresholdSlider
            id={`${idPrefix}-weeks`}
            className="ltb-filter-card-slider"
            label="Minimum duration"
            value={filters.minWeeks}
            min={1}
            max={maxDuration}
            step={1}
            onChange={(minWeeks) => onChange?.(updateSharedMinWeeks(filters, minWeeks))}
            formatValue={(value) => `${formatInteger(value)} ${value === 1 ? 'week' : 'weeks'}`}
          />
        </section>

        <section className="ltb-filter-card" aria-labelledby={`${idPrefix}-momentum-heading`}>
          <h3 id={`${idPrefix}-momentum-heading`}>Momentum</h3>
          <RangePills
            options={THRESHOLD_OPTIONS}
            value={groupState.momentum}
            onChange={(value) => onChange?.(setSharedMomentumPreset(filters, value))}
            ariaLabel="Momentum threshold group"
          />
          <ThresholdSlider
            id={`${idPrefix}-momentum`}
            className="ltb-filter-card-slider"
            label="Custom momentum"
            value={filters.minMomentum}
            min={0}
            max={100}
            step={1}
            onChange={(minMomentum) => onChange?.(updateSharedMinMomentum(filters, minMomentum))}
            formatValue={(value) => `${formatInteger(value)} / 100`}
          />
        </section>

        <section className="ltb-filter-card" aria-labelledby={`${idPrefix}-fundamentals-heading`}>
          <h3 id={`${idPrefix}-fundamentals-heading`}>Fundamentals</h3>
          <RangePills
            options={THRESHOLD_OPTIONS}
            value={groupState.fundamentals}
            onChange={(value) => onChange?.(setSharedFundamentalsPreset(filters, value))}
            ariaLabel="Fundamentals threshold group"
          />
          <ThresholdSlider
            id={`${idPrefix}-fundamentals`}
            className="ltb-filter-card-slider"
            label="Custom fundamentals"
            value={filters.minFundamentals}
            min={0}
            max={100}
            step={1}
            onChange={(minFundamentals) => onChange?.(updateSharedMinFundamentals(filters, minFundamentals))}
            formatValue={(value) => `${formatInteger(value)} / 100`}
          />
        </section>
      </div>

      <div className="ltb-shared-controls-footer">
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
    </div>
  );
}
