import React, { useId, useState } from 'react';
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
  dataSource = null,
  dataSources = [],
  showDataSourceToggle = false,
  onDataSourceChange,
}) {
  const idPrefix = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const [moreOpen, setMoreOpen] = useState(false);
  const maxDuration = Math.max(50, Number.isFinite(maxWeeks) ? maxWeeks : 50);
  const isLog = priceScaleMode !== 'linear';
  const activePresetId = matchSharedFilterPreset(filters);
  const activePreset = activePresetId ? getSharedFilterPreset(activePresetId) : null;
  const groupState = getSharedFilterGroupState(filters);
  const hasDataSourceToggle = showDataSourceToggle && dataSources.length > 1;

  return (
    <div className="ltb-shared-controls ltb-shared-controls-compact" aria-label="Shared screener controls">
      <div className="ltb-toolbar-row">
        <div className="ltb-toolbar-main">
          {hasDataSourceToggle && (
            <div className="ltb-toolbar-field">
              <span className="ltb-toolbar-label">Source</span>
              <div className="ltb-segmented-control" role="group" aria-label="Data source">
                {dataSources.map((source) => {
                  const active = source.id === dataSource?.id;
                  return (
                    <button
                      key={source.id}
                      type="button"
                      className={`ltb-segment-button${active ? ' is-active' : ''}`}
                      aria-pressed={active}
                      onClick={() => onDataSourceChange?.(source.id)}
                    >
                      {source.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="ltb-toolbar-field">
            <span className="ltb-toolbar-label">Price scale</span>
            <div className="ltb-segmented-control" role="group" aria-label="Price chart scale">
              <button
                type="button"
                className={`ltb-segment-button${isLog ? ' is-active' : ''}`}
                aria-pressed={isLog}
                onClick={() => onPriceScaleChange?.('log')}
              >
                Log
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

          <div className="ltb-toolbar-field">
            <span className="ltb-toolbar-label">Preset</span>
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
            {!activePreset && (
              <span className="fdl-badge is-warning" aria-label="Custom filters active">
                Custom
              </span>
            )}
          </div>
        </div>

        <div className="ltb-toolbar-actions">
          <button
            type="button"
            className="fdl-button ltb-more-filters-button"
            aria-expanded={moreOpen}
            aria-controls={`${idPrefix}-more-filters`}
            onClick={() => setMoreOpen((v) => !v)}
          >
            {moreOpen ? 'Hide filters' : 'More filters'}
          </button>
          <button
            type="button"
            className="fdl-button"
            onClick={() => onChange?.(createDefaultSharedFilters())}
          >
            Reset
          </button>
        </div>
      </div>

      <div className="ltb-toolbar-row ltb-toolbar-groups" aria-label="Primary filters">
        <div className="ltb-toolbar-field">
          <span className="ltb-toolbar-label" id={`${idPrefix}-type-label`}>Type</span>
          <RangePills
            options={TYPE_OPTIONS}
            value={groupState.type}
            onChange={(value) => onChange?.(setSharedAthFilter(filters, value))}
            ariaLabel="Breakout type"
          />
        </div>

        <div className="ltb-toolbar-field">
          <span className="ltb-toolbar-label" id={`${idPrefix}-duration-label`}>Duration</span>
          <RangePills
            options={DURATION_OPTIONS}
            value={groupState.duration}
            onChange={(value) => onChange?.(setSharedTermFilter(filters, value))}
            ariaLabel="Breakout duration group"
          />
        </div>

        <div className="ltb-toolbar-field">
          <span className="ltb-toolbar-label" id={`${idPrefix}-momentum-label`}>Momentum</span>
          <RangePills
            options={THRESHOLD_OPTIONS}
            value={groupState.momentum}
            onChange={(value) => onChange?.(setSharedMomentumPreset(filters, value))}
            ariaLabel="Momentum threshold group"
          />
        </div>

        <div className="ltb-toolbar-field">
          <span className="ltb-toolbar-label" id={`${idPrefix}-fundamentals-label`}>Fundamentals</span>
          <RangePills
            options={THRESHOLD_OPTIONS}
            value={groupState.fundamentals}
            onChange={(value) => onChange?.(setSharedFundamentalsPreset(filters, value))}
            ariaLabel="Fundamentals threshold group"
          />
        </div>
      </div>

      {moreOpen && (
        <div
          id={`${idPrefix}-more-filters`}
          className="ltb-more-filters"
          aria-label="Detailed filter controls"
        >
          <div className="ltb-filter-cards ltb-filter-cards-compact">
            <section className="ltb-filter-card" aria-labelledby={`${idPrefix}-duration-heading`}>
              <h3 id={`${idPrefix}-duration-heading`}>Breakout duration</h3>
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
              <h3 id={`${idPrefix}-momentum-heading`}>Momentum score</h3>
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
              <h3 id={`${idPrefix}-fundamentals-heading`}>Fundamentals score</h3>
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
        </div>
      )}
    </div>
  );
}
