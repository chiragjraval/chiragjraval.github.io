import { useCallback, useMemo, useRef } from 'react';
import { nearestDateForClientX } from './pointerUtils.js';
import { dateDomain } from './scales.js';

export function useChartPointer(options = {}) {
  const {
    svgRef,
    dates = [],
    domain,
    plotLeft,
    plotRight,
    width,
    height,
    onActiveDateChange,
    onPointerChange,
    onLeave,
    clampToPlot = false,
    disabled = false,
    dateForX,
    xForDate,
  } = options;
  const activePointerIdRef = useRef(null);
  const pointerTypeRef = useRef('mouse');
  const resolvedDomain = useMemo(
    () => (domain && domain[0] != null && domain[1] != null ? domain : dateDomain(dates)),
    [domain, dates],
  );

  const updateFromEvent = useCallback((event, clamp) => {
    const svg = svgRef?.current;
    if (!svg) {
      return;
    }
    const bounds = svg.getBoundingClientRect();
    const result = nearestDateForClientX({
      clientX: event.clientX,
      bounds,
      layoutWidth: width,
      layoutHeight: height,
      plotLeft,
      plotRight,
      dates,
      domain: resolvedDomain,
      clampToPlot: clamp || clampToPlot,
      dateForX,
      xForDate,
    });
    if (onPointerChange) {
      onPointerChange(event.clientX, event.clientY, result);
    }
    if (onActiveDateChange) {
      onActiveDateChange(result.date ?? null);
    }
  }, [
    svgRef,
    width,
    height,
    plotLeft,
    plotRight,
    dates,
    resolvedDomain,
    clampToPlot,
    dateForX,
    xForDate,
    onPointerChange,
    onActiveDateChange,
  ]);

  const onPointerDown = useCallback((event) => {
    if (disabled || !event) {
      return;
    }
    pointerTypeRef.current = event.pointerType || 'mouse';
    activePointerIdRef.current = event.pointerId;
    if (pointerTypeRef.current !== 'mouse') {
      try {
        event.currentTarget?.setPointerCapture?.(event.pointerId);
      } catch {
        // Synthetic or already-released pointer events may not support capture.
      }
      updateFromEvent(event, true);
    } else {
      updateFromEvent(event, false);
    }
  }, [disabled, updateFromEvent]);

  const onPointerMove = useCallback((event) => {
    if (disabled || !event) {
      return;
    }
    const pointerType = event.pointerType || 'mouse';
    if (pointerType === 'mouse') {
      updateFromEvent(event, false);
      return;
    }
    if (activePointerIdRef.current === event.pointerId) {
      updateFromEvent(event, true);
    }
  }, [disabled, updateFromEvent]);

  const onPointerUp = useCallback((event) => {
    if (!event) {
      return;
    }
    if (activePointerIdRef.current === event.pointerId) {
      activePointerIdRef.current = null;
      try {
        event.currentTarget?.releasePointerCapture?.(event.pointerId);
      } catch {
        // Ignore capture release failures for synthetic or already-released pointers.
      }
      if (event.pointerType === 'mouse') {
        updateFromEvent(event, false);
      }
    }
  }, [updateFromEvent]);

  const onPointerCancel = useCallback((event) => {
    if (!event) {
      return;
    }
    if (activePointerIdRef.current === event.pointerId) {
      activePointerIdRef.current = null;
      try {
        event.currentTarget?.releasePointerCapture?.(event.pointerId);
      } catch {
        // Ignore capture release failures for synthetic or already-released pointers.
      }
      if (event.pointerType !== 'mouse') {
        onActiveDateChange?.(null);
        onLeave?.();
      }
    }
  }, [onActiveDateChange, onLeave]);

  const onPointerLeave = useCallback((event) => {
    const pointerType = event?.pointerType;
    if (!pointerType || pointerType === 'mouse') {
      if (activePointerIdRef.current === null) {
        onActiveDateChange?.(null);
        onLeave?.();
      }
    }
  }, [onActiveDateChange, onLeave]);

  return {
    onPointerDown,
    onPointerMove,
    onPointerUp,
    onPointerCancel,
    onPointerLeave,
  };
}

export default useChartPointer;
