import React, { useId, useMemo } from 'react';
import { COLORS } from '@common-screener';
import { LTB_CHART_STYLE_OPTIONS } from '../utils/chartPreferences.js';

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
      <rect x="3.6" y="6" width="4.8" height="4.5" rx="0.45" fill="none" stroke="currentColor" strokeWidth="1.2" />
      <rect x="11.6" y="6.5" width="4.8" height="4.5" rx="0.45" fill="currentColor" opacity="0.85" />
      <path d="M3.5 16h5M11.5 16h5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </Icon>
  );
}

function indicatorSwatchStyle(key) {
  if (key === 'supertrend') {
    return { background: `linear-gradient(90deg, ${COLORS.supertrendUp} 50%, ${COLORS.supertrendDown} 50%)` };
  }
  if (key === 'ema50Hlc') {
    return { background: `linear-gradient(90deg, ${COLORS.ema50High} 0 33%, ${COLORS.ema50Close} 33% 66%, ${COLORS.ema50Low} 66% 100%)` };
  }
  return undefined;
}

const DURATION_OPTIONS = [
  { id: 'daily', label: 'D', title: 'Daily' },
  { id: 'weekly', label: 'W', title: 'Weekly' },
];

const RANGE_PRESETS = [
  { id: '1Y', years: 1, label: '1Y' },
  { id: '3Y', years: 3, label: '3Y' },
  { id: '5Y', years: 5, label: '5Y' },
  { id: '10Y', years: 10, label: '10Y' },
  { id: 'all', years: null, label: 'All' },
];

function parseDateMs(value) {
  const ms = Date.parse(String(value || ''));
  return Number.isFinite(ms) ? ms : null;
}

function yearsBetween(startDate, endDate) {
  const start = parseDateMs(startDate);
  const end = parseDateMs(endDate);
  if (start == null || end == null || end < start) return 0;
  return (end - start) / (365.25 * 24 * 60 * 60 * 1000);
}

function findStartIndexForYears(dates, years) {
  if (!Array.isArray(dates) || dates.length === 0) return 0;
  if (years == null) return 0;
  const last = dates[dates.length - 1];
  const lastMs = parseDateMs(last);
  if (lastMs == null) return 0;
  const target = lastMs - years * 365.25 * 24 * 60 * 60 * 1000;
  let idx = 0;
  for (let i = 0; i < dates.length; i += 1) {
    const ms = parseDateMs(dates[i]);
    if (ms != null && ms >= target) {
      idx = i;
      break;
    }
  }
  return idx;
}

export function getDefaultChartRange(dates) {
  const lastIndex = Math.max(0, (dates?.length || 1) - 1);
  if (lastIndex < 1) return { startIndex: 0, endIndex: 0, preset: 'all' };
  const span = yearsBetween(dates[0], dates[lastIndex]);
  const preset = span >= 3 ? '3Y' : 'all';
  const startIndex = preset === '3Y' ? findStartIndexForYears(dates, 3) : 0;
  return { startIndex, endIndex: lastIndex, preset };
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
  priceScaleMode = 'log',
  onPriceScaleChange,
  dates = [],
  rangeStartIndex = 0,
  rangeEndIndex = 0,
  onRangeChange,
}) {
  const idPrefix = `ltb-chart-controls-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const controlsTarget = chartId || undefined;
  const visibility = indicatorVisibility || {};
  const availability = indicatorAvailability || {};
  const lastIndex = Math.max(0, dates.length - 1);
  const safeEnd = Math.min(lastIndex, Math.max(0, rangeEndIndex));
  const safeStart = Math.min(safeEnd, Math.max(0, rangeStartIndex));

  const activePreset = useMemo(() => {
    if (dates.length < 2) return 'all';
    if (safeStart === 0 && safeEnd === lastIndex) return 'all';
    for (const preset of RANGE_PRESETS) {
      if (preset.years == null) continue;
      const expectedStart = findStartIndexForYears(dates, preset.years);
      if (expectedStart === safeStart && safeEnd === lastIndex) return preset.id;
    }
    return 'custom';
  }, [dates, safeStart, safeEnd, lastIndex]);

  const emaAvailable = availability.ema50High !== false || availability.ema50Close !== false || availability.ema50Low !== false;
  const emaChecked = Boolean(visibility.ema50High || visibility.ema50Close || visibility.ema50Low);

  function applyRangePreset(presetId) {
    const preset = RANGE_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    const end = lastIndex;
    const start = preset.years == null ? 0 : findStartIndexForYears(dates, preset.years);
    onRangeChange?.({ startIndex: start, endIndex: end });
  }

  return (
    <div className="ltb-chart-controls ltb-chart-controls-row" role="group" aria-label="Stock chart controls">
      <div className="ltb-chart-control-group">
        <span className="ltb-chart-control-label">Duration</span>
        <div className="ltb-segmented-control ltb-icon-segments" role="group" aria-label="Duration">
          {DURATION_OPTIONS.map((option) => {
            const active = duration === option.id;
            const disabled = option.id === 'daily' && !hasDailyData;
            return (
              <button
                key={option.id}
                type="button"
                className={`ltb-segment-button ltb-icon-segment${active ? ' is-active' : ''}`}
                aria-pressed={active}
                aria-controls={controlsTarget}
                aria-label={option.title}
                title={disabled ? 'Daily data is unavailable for this stock.' : option.title}
                disabled={disabled}
                onClick={() => onDurationChange(option.id)}
              >
                <span className="ltb-icon-segment-text ltb-icon-segment-text-only">{option.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="ltb-chart-control-group">
        <span className="ltb-chart-control-label">Scale</span>
        <div className="ltb-segmented-control" role="group" aria-label="Price scale">
          <button
            type="button"
            className={`ltb-segment-button${priceScaleMode !== 'linear' ? ' is-active' : ''}`}
            aria-pressed={priceScaleMode !== 'linear'}
            onClick={() => onPriceScaleChange?.('log')}
          >
            Log
          </button>
          <button
            type="button"
            className={`ltb-segment-button${priceScaleMode === 'linear' ? ' is-active' : ''}`}
            aria-pressed={priceScaleMode === 'linear'}
            onClick={() => onPriceScaleChange?.('linear')}
          >
            Linear
          </button>
        </div>
      </div>

      <div className="ltb-chart-control-group">
        <span className="ltb-chart-control-label">Style</span>
        <div className="ltb-segmented-control ltb-icon-segments" role="group" aria-label="Chart style">
          {LTB_CHART_STYLE_OPTIONS.map((option) => {
            const active = chartStyle === option.id;
            const disabled = option.id !== 'closeLine' && !supportsOhlc;
            return (
              <button
                key={option.id}
                type="button"
                className={`ltb-segment-button ltb-icon-segment${active ? ' is-active' : ''}`}
                aria-pressed={active}
                aria-controls={controlsTarget}
                aria-label={option.label}
                title={disabled ? 'OHLC candle data is unavailable for this selection.' : option.label}
                disabled={disabled}
                onClick={() => onStyleChange(option.id)}
              >
                <StyleIcon type={option.id} />
              </button>
            );
          })}
        </div>
      </div>

      <div className="ltb-chart-control-group ltb-chart-control-group-indicators">
        <span className="ltb-chart-control-label">Indicators</span>
        <div className="ltb-indicator-controls" role="group" aria-label="Indicators">
          <label
            className={`ltb-indicator-toggle${availability.supertrend === false ? ' is-unavailable' : ''}${visibility.supertrend ? ' is-checked' : ''}`}
            title={availability.supertrend === false ? 'Supertrend is unavailable for this chart.' : 'Supertrend'}
          >
            <input
              type="checkbox"
              checked={Boolean(visibility.supertrend)}
              aria-controls={controlsTarget}
              aria-label="Supertrend"
              onChange={() => onToggleIndicator('supertrend')}
            />
            <span className="ltb-indicator-swatch" style={indicatorSwatchStyle('supertrend')} aria-hidden="true" />
            <span className="ltb-indicator-label">Supertrend</span>
          </label>
          <label
            className={`ltb-indicator-toggle${!emaAvailable ? ' is-unavailable' : ''}${emaChecked ? ' is-checked' : ''}`}
            title={!emaAvailable ? 'EMA 50 HLC is unavailable for this chart.' : 'EMA 50 HLC'}
          >
            <input
              type="checkbox"
              checked={emaChecked}
              aria-controls={controlsTarget}
              aria-label="EMA 50 HLC"
              onChange={() => onToggleIndicator('ema50Hlc')}
            />
            <span className="ltb-indicator-swatch" style={indicatorSwatchStyle('ema50Hlc')} aria-hidden="true" />
            <span className="ltb-indicator-label">EMA 50 HLC</span>
          </label>
        </div>
      </div>

      <div className="ltb-chart-control-group ltb-chart-control-group-range">
        <span className="ltb-chart-control-label">Range</span>
        <div className="ltb-range-control">
          <div className="ltb-segmented-control" role="group" aria-label="Date range">
            {RANGE_PRESETS.map((preset) => {
              const active = activePreset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  className={`ltb-segment-button${active ? ' is-active' : ''}`}
                  aria-pressed={active}
                  onClick={() => applyRangePreset(preset.id)}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
          {dates.length > 1 && (
            <div className="ltb-range-slider-wrap">
              <input
                type="range"
                className="ltb-range-slider"
                min={0}
                max={lastIndex}
                step={1}
                value={safeStart}
                aria-label="Range start"
                onChange={(e) => {
                  const next = Math.min(Number(e.target.value), safeEnd - 1 >= 0 ? safeEnd - 1 : safeEnd);
                  onRangeChange?.({ startIndex: Math.max(0, next), endIndex: safeEnd });
                }}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
