import React, { createContext, useCallback, useContext, useId, useMemo, useRef } from 'react';
import Crosshair from './Crosshair.jsx';
import { useSyncedChart } from './SyncedChartGroup.jsx';
import { clamp, dateDomain, toTimestamp } from './scales.js';
import useChartPointer from './useChartPointer.js';
import useContainerWidth from './useContainerWidth.js';

export const ChartFrameContext = createContext(null);

export function useChartFrame() {
  return useContext(ChartFrameContext);
}

const DEFAULT_MARGINS = { top: 26, right: 16, bottom: 28, left: 60 };

function resolveMargins(margins, width) {
  if (typeof margins === 'number') {
    return { top: margins, right: margins, bottom: margins, left: margins };
  }
  if (margins) {
    return { ...DEFAULT_MARGINS, ...margins };
  }
  return width < 480
    ? { top: 24, right: 10, bottom: 26, left: 46 }
    : DEFAULT_MARGINS;
}

export default function ChartFrame({
  id,
  height = 260,
  margins,
  dates,
  xDomain,
  label,
  ariaLabel,
  className = '',
  showCrosshair = true,
  resolveXMapping,
  children,
}) {
  const synced = useSyncedChart();
  const [containerRef, width] = useContainerWidth({ minWidth: 260, fallbackWidth: 760 });
  const svgRef = useRef(null);
  const clipId = `fdl-plot-clip-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const plotClipPath = `url(#${clipId})`;
  const resolvedHeight = Math.max(1, typeof height === 'function' ? height(width) : height);
  const resolvedMargins = resolveMargins(margins, width);
  const plot = useMemo(() => {
    const left = resolvedMargins.left;
    const top = resolvedMargins.top;
    const right = Math.max(left + 1, width - resolvedMargins.right);
    const bottom = Math.max(top + 1, resolvedHeight - resolvedMargins.bottom);
    return {
      left,
      top,
      right,
      bottom,
      width: right - left,
      height: bottom - top,
    };
  }, [resolvedMargins.left, resolvedMargins.right, resolvedMargins.top, resolvedMargins.bottom, width, resolvedHeight]);

  const resolvedDates = dates ?? synced?.dates ?? [];
  const resolvedDomain = useMemo(() => {
    if (xDomain && xDomain[0] != null && xDomain[1] != null) {
      return [xDomain[0], xDomain[1]];
    }
    if (synced?.domain && synced.domain[0] != null && synced.domain[1] != null) {
      return synced.domain;
    }
    return dateDomain(resolvedDates);
  }, [xDomain, synced?.domain, resolvedDates]);

  const startTime = toTimestamp(resolvedDomain[0]);
  const endTime = toTimestamp(resolvedDomain[1]);
  const hasTimeDomain = Number.isFinite(startTime) && Number.isFinite(endTime);

  const defaultXForTime = useCallback((time) => {
    if (!Number.isFinite(time) || !hasTimeDomain) {
      return plot.left;
    }
    if (startTime === endTime) {
      return plot.left + plot.width / 2;
    }
    // Keep out-of-domain points off-plot so clipping can cut series cleanly at
    // the visible edges instead of stacking them on the axis boundary.
    const ratio = (time - startTime) / (endTime - startTime);
    return plot.left + ratio * plot.width;
  }, [plot.left, plot.width, startTime, endTime, hasTimeDomain]);
  const defaultXForDate = useCallback(
    (value) => defaultXForTime(toTimestamp(value)),
    [defaultXForTime],
  );
  const customXMapping = useMemo(() => {
    if (typeof resolveXMapping !== 'function') {
      return null;
    }
    return resolveXMapping({
      plot,
      dates: resolvedDates,
      domain: resolvedDomain,
      width,
      height: resolvedHeight,
      fallbackXForDate: defaultXForDate,
    });
  }, [
    resolveXMapping,
    plot,
    resolvedDates,
    resolvedDomain,
    width,
    resolvedHeight,
    defaultXForDate,
  ]);
  const xForTime = defaultXForTime;
  const xForDate = customXMapping?.xForDate || defaultXForDate;
  const dateForX = customXMapping?.dateForX;
  const updatePointerFromClient = synced?.updatePointerFromClient;
  const handlePointerChange = useCallback((clientX, clientY, result) => {
    if (!updatePointerFromClient) {
      return;
    }
    if (!customXMapping || !result?.date) {
      updatePointerFromClient(clientX, clientY);
      return;
    }
    const svg = svgRef.current;
    if (!svg || typeof svg.getBoundingClientRect !== 'function') {
      updatePointerFromClient(clientX, clientY);
      return;
    }
    const centerX = xForDate(result.date);
    if (!Number.isFinite(centerX)) {
      updatePointerFromClient(clientX, clientY);
      return;
    }
    const bounds = svg.getBoundingClientRect();
    const renderedWidth = bounds.width || width;
    const clientCenterX = bounds.left + (centerX / Math.max(1, width)) * renderedWidth;
    updatePointerFromClient(clientCenterX, clientY);
  }, [updatePointerFromClient, customXMapping, xForDate, width]);

  const pointerHandlers = useChartPointer({
    svgRef,
    dates: resolvedDates,
    domain: resolvedDomain,
    plotLeft: plot.left,
    plotRight: plot.right,
    width,
    height: resolvedHeight,
    onActiveDateChange: synced?.setActiveDate,
    onPointerChange: handlePointerChange,
    onLeave: synced?.clearActiveDate,
    dateForX: customXMapping ? dateForX : undefined,
    xForDate: customXMapping ? xForDate : undefined,
  });

  const activeDate = synced?.activeDate ?? null;
  const activeX = activeDate != null
    ? clamp(xForDate(activeDate), plot.left, plot.right)
    : null;
  const frame = useMemo(() => ({
    width,
    height: resolvedHeight,
    plot,
    dates: resolvedDates,
    domain: resolvedDomain,
    activeDate,
    activeIndex: synced?.activeIndex ?? -1,
    xForDate,
    xForTime,
    xMapping: customXMapping,
    plotClipId: clipId,
    plotClipPath,
  }), [
    width,
    resolvedHeight,
    plot,
    resolvedDates,
    resolvedDomain,
    activeDate,
    synced?.activeIndex,
    xForDate,
    xForTime,
    customXMapping,
    clipId,
    plotClipPath,
  ]);

  const content = typeof children === 'function' ? children(frame) : children;

  return (
    <div id={id} ref={containerRef} className={`fdl-chart-frame ${className}`.trim()}>
      {label && <p className="fdl-chart-frame-label">{label}</p>}
      <svg
        ref={svgRef}
        className="fdl-chart-svg"
        width={width}
        height={resolvedHeight}
        viewBox={`0 0 ${width} ${resolvedHeight}`}
        role="img"
        aria-label={ariaLabel || label || 'Chart'}
        style={{ touchAction: 'pan-y' }}
        {...pointerHandlers}
      >
        <defs>
          <clipPath id={clipId}>
            <rect
              x={plot.left}
              y={plot.top}
              width={plot.width}
              height={plot.height}
            />
          </clipPath>
        </defs>
        <ChartFrameContext.Provider value={frame}>
          {content}
          {showCrosshair && activeDate != null && activeX != null && (
            <Crosshair
              x={activeX}
              top={plot.top}
              bottom={plot.bottom}
            />
          )}
        </ChartFrameContext.Provider>
      </svg>
    </div>
  );
}
