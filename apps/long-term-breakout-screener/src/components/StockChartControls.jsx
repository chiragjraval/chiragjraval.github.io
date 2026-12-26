import React, { useId } from 'react';
import { COLORS } from '@common-screener';
import {
  LTB_CHART_STYLE_OPTIONS,
  LTB_INDICATOR_OPTIONS,
} from '../utils/chartPreferences.js';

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
        <div
          className="ltb-segmented-control"
          role="group"
          aria-labelledby={durationLabelId}
        >
          {[
            { id: 'daily', label: 'Daily' },
            { id: 'weekly', label: 'Weekly' },
          ].map((option) => {
            const active = duration === option.id;
            const disabled = option.id === 'daily' && !hasDailyData;
            return (
              <button
                key={option.id}
                type="button"
                className={`ltb-segment-button${active ? ' is-active' : ''}`}
                aria-pressed={active}
                aria-controls={controlsTarget}
                aria-label={disabled ? `${option.label} (unavailable for this stock)` : undefined}
                disabled={disabled}
                title={disabled ? 'Daily data is unavailable for this stock.' : undefined}
                onClick={() => onDurationChange(option.id)}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="ltb-chart-control-group">
        <span id={styleLabelId} className="ltb-chart-control-label">Style</span>
        <div
          className="ltb-segmented-control"
          role="group"
          aria-labelledby={styleLabelId}
        >
          {LTB_CHART_STYLE_OPTIONS.map((option) => {
            const active = chartStyle === option.id;
            const disabled = option.id !== 'closeLine' && !supportsOhlc;
            return (
              <button
                key={option.id}
                type="button"
                className={`ltb-segment-button${active ? ' is-active' : ''}`}
                aria-pressed={active}
                aria-controls={controlsTarget}
                aria-label={disabled ? `${option.label} (unavailable without OHLC data)` : undefined}
                disabled={disabled}
                title={disabled ? 'OHLC candle data is unavailable for this selection.' : undefined}
                onClick={() => onStyleChange(option.id)}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="ltb-chart-control-group ltb-chart-control-group-indicators">
        <span id={indicatorsLabelId} className="ltb-chart-control-label">Indicators</span>
        <div
          className="ltb-indicator-controls"
          role="group"
          aria-labelledby={indicatorsLabelId}
        >
          {LTB_INDICATOR_OPTIONS.map((option) => {
            const available = availability[option.id] !== false;
            return (
              <label
                key={option.id}
                className={`ltb-indicator-toggle${available ? '' : ' is-unavailable'}`}
                title={available ? undefined : `${option.label} is unavailable for this chart.`}
              >
                <input
                  type="checkbox"
                  checked={Boolean(visibility[option.id])}
                  aria-controls={controlsTarget}
                  onChange={() => onToggleIndicator(option.id)}
                />
                <span
                  className="ltb-indicator-swatch"
                  style={indicatorSwatchStyle(option.id)}
                  aria-hidden="true"
                />
                <span>
                  {option.label}
                  {!available && (
                    <span className="fdl-visually-hidden"> (unavailable for this chart)</span>
                  )}
                </span>
              </label>
            );
          })}
        </div>
      </div>
    </div>
  );
}
