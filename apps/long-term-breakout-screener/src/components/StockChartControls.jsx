import React, { useId } from 'react';
import { COLORS } from '@common-screener';
import {
  LTB_CHART_STYLE_OPTIONS,
  LTB_INDICATOR_OPTIONS,
} from '../utils/chartPreferences.js';

function Icon({ children }) {
  return (
    <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" focusable="false" className="ltb-control-icon">
      {children}
    </svg>
  );
}

function DurationIcon({ type }) {
  if (type === 'daily') {
    return (
      <Icon>
        <circle cx="10" cy="10" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
        <path d="M10 6.5V10l2.5 2" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      </Icon>
    );
  }
  return (
    <Icon>
      <rect x="3" y="4" width="14" height="12" rx="2" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path d="M3 8h14M7 3v3M13 3v3" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </Icon>
  );
}

function StyleIcon({ type }) {
  if (type === 'closeLine') {
    return (
      <Icon>
        <path d="M3 13l4-4 3 3 6-7" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="16" cy="5" r="1" fill="currentColor" />
      </Icon>
    );
  }
  if (type === 'candles') {
    return (
      <Icon>
        <path d="M6 4v12M14 3v14" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
        <rect x="4.2" y="7" width="3.6" height="5" rx="0.5" fill="none" stroke="currentColor" strokeWidth="1.3" />
        <rect x="12.2" y="6" width="3.6" height="6" rx="0.5" fill="currentColor" opacity="0.8" />
      </Icon>
    );
  }
  return (
    <Icon>
      <path d="M6 3.5v13M14 4.5v11" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" />
      <rect x="4.2" y="6" width="3.6" height="4.5" rx="0.5" fill="none" stroke="currentColor" strokeWidth="1.2" />
      <rect x="12.2" y="6.5" width="3.6" height="4.5" rx="0.5" fill="currentColor" opacity="0.8" />
      <path d="M4 16h4M12 16h4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </Icon>
  );
}

function indicatorSwatchStyle(key) {
  if (key === 'supertrend') {
    return {
      background: `linear-gradient(90deg, ${COLORS.supertrendUp} 50%, ${COLORS.supertrendDown} 50%)`,
    };
  }
  const color = {
    ema50High: COLORS.ema50High,
    ema50Close: COLORS.ema50Close,
    ema50Low: COLORS.ema50Low,
  }[key];
  return color ? { background: color } : undefined;
}

const DURATION_OPTIONS = [
  { id: 'daily', label: 'Daily' },
  { id: 'weekly', label: 'Weekly' },
];

export default function StockChartControls({
  chartId,
  duration,
  hasDailyData,
  chartStyle,
  supportsOhlc,
  indicatorVisibility,
  indicatorAvailability,
  onDurationChange,
  onStyleChange,
  onToggleIndicator,
}) {
  const idPrefix = `ltb-chart-controls-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const durationLabelId = `${idPrefix}-duration-label`;
  const styleLabelId = `${idPrefix}-style-label`;
  const indicatorsLabelId = `${idPrefix}-indicators-label`;
  const controlsTarget = chartId || undefined;
  const visibility = indicatorVisibility || {};
  const availability = indicatorAvailability || {};

  return (
    <div className="ltb-chart-controls" role="group" aria-label="Stock chart controls">
      <div className="ltb-chart-control-group">
        <span id={durationLabelId} className="ltb-chart-control-label">Duration</span>
        <div className="ltb-segmented-control ltb-icon-segments" role="group" aria-labelledby={durationLabelId}>
          {DURATION_OPTIONS.map((option) => {
            const active = duration === option.id;
            const disabled = option.id === 'daily' && !hasDailyData;
            const label = disabled ? `${option.label} (unavailable for this stock)` : option.label;
            return (
              <button
                key={option.id}
                type="button"
                className={`ltb-segment-button ltb-icon-segment${active ? ' is-active' : ''}`}
                aria-pressed={active}
                aria-controls={controlsTarget}
                aria-label={label}
                title={disabled ? 'Daily data is unavailable for this stock.' : option.label}
                disabled={disabled}
                onClick={() => onDurationChange(option.id)}
              >
                <DurationIcon type={option.id} />
                <span className="ltb-icon-segment-text">{option.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="ltb-chart-control-group">
        <span id={styleLabelId} className="ltb-chart-control-label">Style</span>
        <div className="ltb-segmented-control ltb-icon-segments" role="group" aria-labelledby={styleLabelId}>
          {LTB_CHART_STYLE_OPTIONS.map((option) => {
            const active = chartStyle === option.id;
            const disabled = option.id !== 'closeLine' && !supportsOhlc;
            const label = disabled ? `${option.label} (unavailable without OHLC data)` : option.label;
            return (
              <button
                key={option.id}
                type="button"
                className={`ltb-segment-button ltb-icon-segment${active ? ' is-active' : ''}`}
                aria-pressed={active}
                aria-controls={controlsTarget}
                aria-label={label}
                title={disabled ? 'OHLC candle data is unavailable for this selection.' : option.label}
                disabled={disabled}
                onClick={() => onStyleChange(option.id)}
              >
                <StyleIcon type={option.id} />
                <span className="ltb-icon-segment-text">{option.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="ltb-chart-control-group ltb-chart-control-group-indicators">
        <span id={indicatorsLabelId} className="ltb-chart-control-label">Indicators</span>
        <div className="ltb-indicator-controls" role="group" aria-labelledby={indicatorsLabelId}>
          {LTB_INDICATOR_OPTIONS.map((option) => {
            const available = availability[option.id] !== false;
            const checked = Boolean(visibility[option.id]);
            return (
              <label
                key={option.id}
                className={`ltb-indicator-toggle${available ? '' : ' is-unavailable'}${checked ? ' is-checked' : ''}`}
                title={available ? option.label : `${option.label} is unavailable for this chart.`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  aria-controls={controlsTarget}
                  aria-label={option.label}
                  onChange={() => onToggleIndicator(option.id)}
                />
                <span className="ltb-indicator-swatch" style={indicatorSwatchStyle(option.id)} aria-hidden="true" />
                <span className="ltb-indicator-label">{option.label}</span>
              </label>
            );
          })}
        </div>
      </div>
    </div>
  );
}
