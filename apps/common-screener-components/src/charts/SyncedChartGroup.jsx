import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import ChartTooltip from './ChartTooltip.jsx';
import {
  CHART_RANGE_PRESETS,
  DEFAULT_CHART_RANGE_YEARS,
  deriveRangePreset,
  getChartRangePresetRange,
  getDateRangeSpanYears,
  isChartRangePresetAvailable,
  parseRangePresetId,
  resolveDefaultChartRange,
  resolveVisibleDateRange,
} from './dateRange.js';
import { formatDate } from './format.js';
import { dateToRatio, nearestIndex, sortUniqueDates } from './scales.js';
import useContainerWidth from './useContainerWidth.js';

export const SyncedChartContext = createContext(null);

export function useSyncedChart() {
  return useContext(SyncedChartContext);
}

export default function SyncedChartGroup({
  dates = [],
  activeDate: controlledActiveDate,
  defaultActiveDate = null,
  onActiveDateChange,
  renderTooltip,
  tooltipMaxWidth = 340,
  zoomable = false,
  rangePresets = CHART_RANGE_PRESETS,
  defaultRangeYears = DEFAULT_CHART_RANGE_YEARS,
  showRangeControls = true,
  compactRangeControls = false,
  rangeStartIndex: controlledRangeStartIndex,
  rangeEndIndex: controlledRangeEndIndex,
  onRangeChange,
  className = '',
  children,
}) {
  const normalizedDates = useMemo(() => sortUniqueDates(dates), [dates]);
  const rangeId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const lastIndex = Math.max(0, normalizedDates.length - 1);
  const isRangeControlled = Number.isFinite(controlledRangeStartIndex) && Number.isFinite(controlledRangeEndIndex);
  const [range, setRange] = useState(() => {
    const initial = resolveDefaultChartRange(normalizedDates, defaultRangeYears);
    return {
      startIndex: initial?.startIndex ?? 0,
      endIndex: initial?.endIndex ?? lastIndex,
    };
  });
  const previousRangeRef = useRef(null);

  useEffect(() => {
    const nextLastIndex = Math.max(0, normalizedDates.length - 1);
    const previous = previousRangeRef.current;
    if (previous && normalizedDates.length > 0) {
      if (previous.fullRange) {
        setRange({ startIndex: 0, endIndex: nextLastIndex });
        return;
      }
      let startIndex = nearestIndex(normalizedDates, previous.domain[0]);
      let endIndex = nearestIndex(normalizedDates, previous.domain[1]);
      if (!Number.isFinite(startIndex)) {
        startIndex = 0;
      }
      if (!Number.isFinite(endIndex)) {
        endIndex = nextLastIndex;
      }
      if (startIndex > endIndex) {
        [startIndex, endIndex] = [endIndex, startIndex];
      }
      if (endIndex - startIndex < 1 && nextLastIndex > 0) {
        if (endIndex < nextLastIndex) {
          endIndex += 1;
        } else {
          startIndex -= 1;
        }
      }
      setRange({
        startIndex: Math.max(0, Math.min(nextLastIndex, startIndex)),
        endIndex: Math.max(0, Math.min(nextLastIndex, endIndex)),
      });
      return;
    }
    const initial = resolveDefaultChartRange(normalizedDates, defaultRangeYears);
    setRange({
      startIndex: initial?.startIndex ?? 0,
      endIndex: initial?.endIndex ?? nextLastIndex,
    });
  }, [normalizedDates, defaultRangeYears]);

  const effectiveRange = isRangeControlled
    ? { startIndex: controlledRangeStartIndex, endIndex: controlledRangeEndIndex }
    : range;
  const resolvedRange = useMemo(
    () => resolveVisibleDateRange(normalizedDates, effectiveRange.startIndex, effectiveRange.endIndex),
    [normalizedDates, effectiveRange.startIndex, effectiveRange.endIndex],
  );
  const domain = resolvedRange.domain;

  useEffect(() => {
    previousRangeRef.current = {
      domain,
      fullRange: resolvedRange.isFullRange,
    };
  }, [domain, resolvedRange.isFullRange]);
  const [uncontrolledActiveDate, setUncontrolledActiveDate] = useState(defaultActiveDate);
  const isControlled = controlledActiveDate !== undefined;
  const activeDate = isControlled ? controlledActiveDate : uncontrolledActiveDate;
  const [pointer, setPointer] = useState(null);
  const [containerRef, width] = useContainerWidth({ minWidth: 280, fallbackWidth: 760 });

  const setActiveDate = useCallback((nextDate) => {
    if (!isControlled) {
      setUncontrolledActiveDate(nextDate);
    }
    if (onActiveDateChange) {
      onActiveDateChange(nextDate);
    }
  }, [isControlled, onActiveDateChange]);

  const clearActiveDate = useCallback(() => {
    setPointer(null);
    setActiveDate(null);
  }, [setActiveDate]);

  const updateVisibleRange = useCallback((startIndex, endIndex) => {
    const resolved = resolveVisibleDateRange(normalizedDates, startIndex, endIndex);
    if (!isRangeControlled) {
      setRange((current) => (
        current.startIndex === resolved.startIndex && current.endIndex === resolved.endIndex
          ? current
          : { startIndex: resolved.startIndex, endIndex: resolved.endIndex }
      ));
    }
    if (onRangeChange) {
      onRangeChange({ startIndex: resolved.startIndex, endIndex: resolved.endIndex });
    }
    clearActiveDate();
  }, [normalizedDates, clearActiveDate, isRangeControlled, onRangeChange]);

  const canZoom = zoomable && normalizedDates.length > 2;
  const activePreset = deriveRangePreset(
    normalizedDates,
    resolvedRange.startIndex,
    resolvedRange.endIndex,
  );
  const availableSpanYears = useMemo(
    () => getDateRangeSpanYears(normalizedDates),
    [normalizedDates],
  );
  const availableSpanLabel = availableSpanYears > 0 ? availableSpanYears.toFixed(1) : '0';
  const presetOptions = useMemo(() => {
    const configured = Array.isArray(rangePresets) ? rangePresets : [];
    return configured
      .map((preset) => {
        const parsed = parseRangePresetId(preset);
        if (!parsed) {
          return null;
        }
        const value = parsed === 'all' ? 'all' : `${parsed}Y`;
        return {
          value,
          label: parsed === 'all' ? 'All' : `${parsed}Y`,
          available: isChartRangePresetAvailable(normalizedDates, parsed),
        };
      })
      .filter(Boolean);
  }, [rangePresets, normalizedDates]);

  const handleStartChange = useCallback((event) => {
    const nextStart = Number(event.target.value);
    const maxStart = Math.max(0, resolvedRange.endIndex - 1);
    updateVisibleRange(Math.min(nextStart, maxStart), resolvedRange.endIndex);
  }, [resolvedRange.endIndex, updateVisibleRange]);

  const handleEndChange = useCallback((event) => {
    const nextEnd = Number(event.target.value);
    const minEnd = Math.min(lastIndex, resolvedRange.startIndex + 1);
    updateVisibleRange(resolvedRange.startIndex, Math.max(nextEnd, minEnd));
  }, [lastIndex, resolvedRange.startIndex, updateVisibleRange]);

  const resetRange = useCallback(() => {
    updateVisibleRange(0, lastIndex);
  }, [lastIndex, updateVisibleRange]);

  const selectRangePreset = useCallback((presetId) => {
    const next = getChartRangePresetRange(normalizedDates, presetId);
    if (!next) {
      return;
    }
    updateVisibleRange(next.startIndex, next.endIndex);
  }, [normalizedDates, updateVisibleRange]);

  const updatePointerFromClient = useCallback((clientX, clientY) => {
    const element = containerRef.current;
    if (!element || !Number.isFinite(clientX) || !Number.isFinite(clientY)) {
      return;
    }
    const bounds = element.getBoundingClientRect();
    setPointer({
      x: clientX - bounds.left,
      y: clientY - bounds.top,
    });
  }, [containerRef]);

  const activeIndex = activeDate != null ? nearestIndex(normalizedDates, activeDate) : -1;
  const activeRatio = activeDate != null ? dateToRatio(activeDate, domain) : null;
  const contextValue = useMemo(() => ({
    dates: normalizedDates,
    domain,
    activeDate,
    activeIndex,
    activeRatio,
    setActiveDate,
    clearActiveDate,
    updatePointerFromClient,
  }), [
    normalizedDates,
    domain,
    activeDate,
    activeIndex,
    activeRatio,
    setActiveDate,
    clearActiveDate,
    updatePointerFromClient,
  ]);

  const containerHeight = containerRef.current?.getBoundingClientRect().height || 420;
  const fallbackAnchorX = activeRatio != null ? activeRatio * width : width / 2;
  const anchorX = pointer?.x ?? fallbackAnchorX;
  const anchorY = pointer?.y ?? 24;
  const showTooltip = activeDate != null && renderTooltip != null;
  const resolvedTooltipMaxWidth = Math.max(0, Math.min(tooltipMaxWidth, width - 16));
  const tooltipResult = showTooltip
    ? (typeof renderTooltip === 'function'
      ? renderTooltip({
        activeDate,
        activeIndex,
        dates: normalizedDates,
        domain,
        anchorX,
        anchorY,
        containerWidth: width,
        containerHeight,
      })
      : renderTooltip)
    : null;
  const tooltipList = Array.isArray(tooltipResult)
    ? tooltipResult.filter(Boolean)
    : (tooltipResult ? [{ key: 'primary', content: tooltipResult, anchorX, anchorY, maxWidth: resolvedTooltipMaxWidth }] : []);
  const startPercent = lastIndex > 0 ? (resolvedRange.startIndex / lastIndex) * 100 : 0;
  const endPercent = lastIndex > 0 ? (resolvedRange.endIndex / lastIndex) * 100 : 100;

  return (
    <SyncedChartContext.Provider value={contextValue}>
      <div
        ref={containerRef}
        className={`fdl-synced-chart-group ${className}`.trim()}
      >
        {canZoom && showRangeControls && (
          <div className="fdl-chart-range" role="group" aria-label="Chart date range zoom">
            <div className="fdl-chart-range-head">
              <div className="fdl-chart-range-summary">
                <span className="fdl-chart-range-label">Chart date range</span>
                <span className="fdl-chart-range-value">
                  {formatDate(domain[0])} – {formatDate(domain[1])}
                </span>
              </div>
              <button
                type="button"
                className="fdl-button fdl-chart-range-reset"
                onClick={resetRange}
                disabled={resolvedRange.isFullRange}
              >
                Reset range
              </button>
            </div>
            {presetOptions.length > 0 && (
              <div className="fdl-chart-range-presets">
                <div
                  className="fdl-pill-group fdl-chart-range-pills"
                  role="group"
                  aria-label="Chart date range shortcuts"
                >
                  {presetOptions.map((option) => {
                    const active = activePreset === option.value;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        className={`fdl-pill${active ? ' is-active' : ''}`}
                        aria-pressed={active}
                        disabled={!option.available}
                        title={!option.available
                          ? `Only ${availableSpanLabel} years of history available.`
                          : undefined}
                        onClick={() => selectRangePreset(option.value)}
                      >
                        {option.label}
                      </button>
                    );
                  })}
                </div>
                {activePreset === 'custom' && (
                  <span className="fdl-badge is-warning">Custom</span>
                )}
              </div>
            )}
            <div className="fdl-chart-range-slider">
              <div className="fdl-chart-range-track" aria-hidden="true" />
              <div
                className="fdl-chart-range-selection"
                aria-hidden="true"
                style={{
                  left: `${startPercent}%`,
                  width: `${Math.max(0, endPercent - startPercent)}%`,
                }}
              />
              <input
                id={`${rangeId}-start`}
                type="range"
                className="fdl-chart-range-input fdl-chart-range-start"
                min={0}
                max={lastIndex}
                step={1}
                value={resolvedRange.startIndex}
                aria-label="Chart range start date"
                aria-valuetext={formatDate(domain[0])}
                onChange={handleStartChange}
              />
              <input
                id={`${rangeId}-end`}
                type="range"
                className="fdl-chart-range-input fdl-chart-range-end"
                min={0}
                max={lastIndex}
                step={1}
                value={resolvedRange.endIndex}
                aria-label="Chart range end date"
                aria-valuetext={formatDate(domain[1])}
                onChange={handleEndChange}
              />
            </div>
            <div className="fdl-chart-range-bounds" aria-hidden="true">
              <span>{formatDate(normalizedDates[0])}</span>
              <span>{formatDate(normalizedDates[lastIndex])}</span>
            </div>
          </div>
        )}
        {children}
        {tooltipList.map((item, index) => (
          <ChartTooltip
            key={item.key || `tooltip-${index}`}
            anchorX={Number.isFinite(item.anchorX) ? item.anchorX : anchorX}
            anchorY={Number.isFinite(item.anchorY) ? item.anchorY : anchorY}
            containerWidth={width}
            containerHeight={containerHeight}
            maxWidth={Number.isFinite(item.maxWidth) ? item.maxWidth : resolvedTooltipMaxWidth}
          >
            {item.content ?? item}
          </ChartTooltip>
        ))}
      </div>
    </SyncedChartContext.Provider>
  );
}
