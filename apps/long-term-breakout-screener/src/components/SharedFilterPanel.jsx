import React, { useId } from 'react';
import {
  SHARED_FILTER_PRESETS,
  applySharedFilterPreset,
  createDefaultSharedFilters,
  getSharedFilterGroupState,
  matchSharedFilterPreset,
  setSharedAthFilter,
  setSharedFundamentalsPreset,
  setSharedMomentumPreset,
  setSharedTermFilter,
  updateSharedMinFundamentals,
  updateSharedMinMomentum,
  updateSharedMinWeeks,
} from '../utils/breakoutFilters.js';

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

const SCORE_OPTIONS = [
  { value: 'all', label: 'All' },
  { value: 'medium', label: 'Medium >=70' },
  { value: 'high', label: 'High >=90' },
];

function NumberThresholdInput({ id, label, value, min, max, step = 1, onChange, width = '4.5rem' }) {
  return (
    <label className="ltb-inline-threshold" htmlFor={id}>
      <span className="ltb-inline-threshold-prefix">&gt;=</span>
      <input
        id={id}
        className="ltb-inline-threshold-input"
        type="number"
        min={min}
        max={max}
        step={step}
        inputMode="numeric"
        value={value}
        onChange={(event) => {
          const raw = event.target.value;
          if (raw === '') return;
          const next = Number(raw);
          if (Number.isFinite(next)) {
            onChange(next);
          }
        }}
        aria-label={label}
        style={{ width }}
      />
    </label>
  );
}

function FilterGroup({ label, children }) {
  return (
    <div className="ltb-filter-group">
      <span className="ltb-filter-group-label">{label}</span>
      <div className="ltb-filter-group-control">{children}</div>
    </div>
  );
}

export default function SharedFilterPanel({
  filters,
  onChange,
  maxWeeks = 50,
  dataSource = null,
  dataSources = [],
  showDataSourceToggle = false,
  onDataSourceChange,
}) {
  const idPrefix = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const maxDuration = Math.max(50, Number.isFinite(maxWeeks) ? maxWeeks : 50);
  const activePresetId = matchSharedFilterPreset(filters);
  const groupState = getSharedFilterGroupState(filters);
  const hasDataSourceToggle = showDataSourceToggle && dataSources.length > 1;

  return (
    <div className="ltb-shared-filters" aria-label="Shared screener filters">
      <div className="ltb-filter-bar">
        {hasDataSourceToggle && (
          <FilterGroup label="Price Source">
            <div className="ltb-segmented-control" role="group" aria-label="Price source">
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
          </FilterGroup>
        )}

        <FilterGroup label="Preset">
          <div className="ltb-segmented-control" role="group" aria-label="Preset">
            {SHARED_FILTER_PRESETS.map((preset) => {
              const active = activePresetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  className={`ltb-segment-button${active ? ' is-active' : ''}`}
                  aria-pressed={active}
                  onClick={() => onChange?.(applySharedFilterPreset(filters, preset.id))}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
          {!activePresetId && <span className="fdl-badge is-warning ltb-custom-badge">Custom</span>}
        </FilterGroup>

        <FilterGroup label="Breakout type">
          <div className="ltb-segmented-control" role="group" aria-label="Breakout type">
            {TYPE_OPTIONS.map((option) => {
              const active = groupState.type === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  className={`ltb-segment-button${active ? ' is-active' : ''}`}
                  aria-pressed={active}
                  onClick={() => onChange?.(setSharedAthFilter(filters, option.value))}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </FilterGroup>

        <FilterGroup label="Breakout duration">
          <div className="ltb-segmented-control" role="group" aria-label="Breakout duration">
            {DURATION_OPTIONS.map((option) => {
              const active = groupState.duration === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  className={`ltb-segment-button${active ? ' is-active' : ''}`}
                  aria-pressed={active}
                  onClick={() => onChange?.(setSharedTermFilter(filters, option.value))}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
          <NumberThresholdInput
            id={`${idPrefix}-duration`}
            label="Minimum breakout duration in weeks"
            value={filters.minWeeks ?? 1}
            min={1}
            max={maxDuration}
            onChange={(value) => onChange?.(updateSharedMinWeeks(filters, value))}
          />
        </FilterGroup>

        <FilterGroup label="Momentum Score">
          <div className="ltb-segmented-control" role="group" aria-label="Momentum score">
            {SCORE_OPTIONS.map((option) => {
              const active = groupState.momentum === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  className={`ltb-segment-button${active ? ' is-active' : ''}`}
                  aria-pressed={active}
                  onClick={() => onChange?.(setSharedMomentumPreset(filters, option.value))}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
          <NumberThresholdInput
            id={`${idPrefix}-momentum`}
            label="Minimum momentum score"
            value={filters.minMomentum ?? 0}
            min={0}
            max={100}
            onChange={(value) => onChange?.(updateSharedMinMomentum(filters, value))}
          />
        </FilterGroup>

        <FilterGroup label="Fundamentals Score">
          <div className="ltb-segmented-control" role="group" aria-label="Fundamentals score">
            {SCORE_OPTIONS.map((option) => {
              const active = groupState.fundamentals === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  className={`ltb-segment-button${active ? ' is-active' : ''}`}
                  aria-pressed={active}
                  onClick={() => onChange?.(setSharedFundamentalsPreset(filters, option.value))}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
          <NumberThresholdInput
            id={`${idPrefix}-fundamentals`}
            label="Minimum fundamentals score"
            value={filters.minFundamentals ?? 0}
            min={0}
            max={100}
            onChange={(value) => onChange?.(updateSharedMinFundamentals(filters, value))}
          />
        </FilterGroup>
      </div>
    </div>
  );
}
