import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
} from 'react';
import ChartTooltip from './ChartTooltip.jsx';
import { dateDomain, dateToRatio, nearestIndex, sortUniqueDates } from './scales.js';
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
  className = '',
  children,
}) {
  const normalizedDates = useMemo(() => sortUniqueDates(dates), [dates]);
  const domain = useMemo(() => dateDomain(normalizedDates), [normalizedDates]);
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

  return (
    <SyncedChartContext.Provider value={contextValue}>
      <div
        ref={containerRef}
        className={`fdl-synced-chart-group ${className}`.trim()}
      >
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
