import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useState,
} from 'react';
import ChartTooltip from './ChartTooltip.jsx';
import { resolveVisibleDateRange } from './dateRange.js';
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
  className = '',
  children,
}) {
  const normalizedDates = useMemo(() => sortUniqueDates(dates), [dates]);
  const rangeId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const lastIndex = Math.max(0, normalizedDates.length - 1);
  const [range, setRange] = useState(() => ({
    startIndex: 0,
    endIndex: lastIndex,
  }));

  useEffect(() => {
    setRange({ startIndex: 0, endIndex: Math.max(0, normalizedDates.length - 1) });
  }, [normalizedDates]);

  const resolvedRange = useMemo(
    () => resolveVisibleDateRange(normalizedDates, range.startIndex, range.endIndex),
    [normalizedDates, range.startIndex, range.endIndex],
  );
  const domain = resolvedRange.domain;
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
    setRange((current) => (
      current.startIndex === resolved.startIndex && current.endIndex === resolved.endIndex
        ? current
        : { startIndex: resolved.startIndex, endIndex: resolved.endIndex }
    ));
    clearActiveDate();
  }, [normalizedDates, clearActiveDate]);

  const canZoom = zoomable && normalizedDates.length > 2;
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
  const tooltipContent = showTooltip
    ? (typeof renderTooltip === 'function'
      ? renderTooltip({
        activeDate,
        activeIndex,
        dates: normalizedDates,
        domain,
      })
      : renderTooltip)
    : null;
  const startPercent = lastIndex > 0 ? (resolvedRange.startIndex / lastIndex) * 100 : 0;
  const endPercent = lastIndex > 0 ? (resolvedRange.endIndex / lastIndex) * 100 : 100;

  return (
    <SyncedChartContext.Provider value={contextValue}>
      <div
        ref={containerRef}
        className={`fdl-synced-chart-group ${className}`.trim()}
      >
        {canZoom && (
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
        {showTooltip && (
          <ChartTooltip
            anchorX={anchorX}
            anchorY={anchorY}
            containerWidth={width}
            containerHeight={containerHeight}
            maxWidth={tooltipMaxWidth}
          >
            {tooltipContent}
          </ChartTooltip>
        )}
      </div>
    </SyncedChartContext.Provider>
  );
}
