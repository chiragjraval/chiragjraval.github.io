import { useCallback, useEffect, useRef, useState } from 'react';
import {
  getRelativeCoordinate,
  usePlotArea,
  useXAxisInverseDataSnapScale,
} from 'recharts';

const DRAG_THRESHOLD_PX = 6;
const TAP_SLOP_PX = 10;
const MOUSE_CLICK_SUPPRESSION_MS = 50;
const TOUCH_CLICK_SUPPRESSION_MS = 700;

function isOverlayTarget(target) {
  return Boolean(target?.closest?.('.recharts-legend-wrapper, .recharts-tooltip-wrapper'));
}

function normalizeRange(startIndex, endIndex) {
  return {
    startIndex: Math.min(startIndex, endIndex),
    endIndex: Math.max(startIndex, endIndex),
  };
}

export function ChartInteractionBridge({ apiRef }) {
  const inverseScale = useXAxisInverseDataSnapScale();
  const plotArea = usePlotArea();

  useEffect(() => {
    apiRef.current = inverseScale && plotArea ? { inverseScale, plotArea } : null;
  }, [apiRef, inverseScale, plotArea]);

  return null;
}

export function useChartRangeInteraction({ data, onSelectIndex, onSelectRange }) {
  const apiRef = useRef(null);
  const dragRef = useRef(null);
  const oneFingerRef = useRef(null);
  const twoFingerRef = useRef(null);
  const suppressClickRef = useRef(false);
  const suppressTimerRef = useRef(null);
  const endDragRef = useRef(null);
  const [previewSelection, setPreviewSelection] = useState(null);

  const suppressNextClick = useCallback((duration) => {
    suppressClickRef.current = true;
    if (suppressTimerRef.current) {
      clearTimeout(suppressTimerRef.current);
    }
    suppressTimerRef.current = setTimeout(() => {
      suppressClickRef.current = false;
      suppressTimerRef.current = null;
    }, duration);
  }, []);

  const indexAtRelativePoint = useCallback((relativeX, relativeY) => {
    const api = apiRef.current;
    if (!api?.inverseScale || !api.plotArea || !Array.isArray(data) || data.length === 0) {
      return null;
    }

    const {
      x,
      y,
      width,
      height,
    } = api.plotArea;
    if (
      relativeX < x
      || relativeX > x + width
      || relativeY < y
      || relativeY > y + height
    ) {
      return null;
    }

    const quarter = api.inverseScale(relativeX);
    const index = data.findIndex((point) => point.quarterEnd === quarter);
    return index >= 0 ? index : null;
  }, [data]);

  const indexFromMouseEvent = useCallback((event) => {
    if (!event?.currentTarget || event.clientX == null || event.clientY == null) {
      return null;
    }

    const { relativeX, relativeY } = getRelativeCoordinate(event);
    return indexAtRelativePoint(relativeX, relativeY);
  }, [indexAtRelativePoint]);

  const indicesFromTouchEvent = useCallback((event) => {
    if (!event?.currentTarget) {
      return [];
    }

    const positions = getRelativeCoordinate(event);
    if (!Array.isArray(positions)) {
      return [];
    }

    return positions.map(({ relativeX, relativeY }) => (
      indexAtRelativePoint(relativeX, relativeY)
    ));
  }, [indexAtRelativePoint]);

  const handleClick = useCallback((state, event) => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    if (isOverlayTarget(event?.target)) {
      return;
    }
    if (state?.activeTooltipIndex === null || state?.activeTooltipIndex === undefined) {
      return;
    }

    onSelectIndex(state.activeTooltipIndex);
  }, [onSelectIndex]);

  const handleMouseDown = useCallback((_state, event) => {
    if (isOverlayTarget(event?.target)) {
      return;
    }

    const index = indexFromMouseEvent(event);
    if (index === null) {
      return;
    }

    dragRef.current = {
      startIndex: index,
      lastIndex: index,
      startClientX: event.clientX,
      active: false,
    };
  }, [indexFromMouseEvent]);

  const handleMouseMove = useCallback((_state, event) => {
    const drag = dragRef.current;
    if (!drag || isOverlayTarget(event?.target)) {
      return;
    }

    const index = indexFromMouseEvent(event);
    if (index === null) {
      return;
    }

    const distance = Math.abs(event.clientX - drag.startClientX);
    if (!drag.active && distance < DRAG_THRESHOLD_PX) {
      return;
    }

    drag.active = true;
    drag.lastIndex = index;
    const range = normalizeRange(drag.startIndex, index);
    setPreviewSelection({ mode: 'range', index: null, ...range });
  }, [indexFromMouseEvent]);

  const handleMouseUp = useCallback((_state, event) => {
    const drag = dragRef.current;
    if (!drag) {
      return;
    }

    if (event?.currentTarget) {
      const index = indexFromMouseEvent(event);
      if (index !== null) {
        drag.lastIndex = index;
      }
    }

    dragRef.current = null;
    setPreviewSelection(null);
    if (!drag.active) {
      return;
    }

    const range = normalizeRange(drag.startIndex, drag.lastIndex);
    if (range.startIndex === range.endIndex) {
      return;
    }

    suppressNextClick(MOUSE_CLICK_SUPPRESSION_MS);
    onSelectRange(range.startIndex, range.endIndex);
  }, [indexFromMouseEvent, onSelectRange, suppressNextClick]);

  const handleTouchStart = useCallback((_state, event) => {
    if (isOverlayTarget(event?.target) || !event?.touches) {
      return;
    }

    if (event.touches.length >= 2) {
      oneFingerRef.current = null;
      const indices = indicesFromTouchEvent(event);
      if (indices.length < 2 || indices[0] === null || indices[1] === null) {
        return;
      }

      twoFingerRef.current = {
        startIndex: indices[0],
        endIndex: indices[1],
      };
      const range = normalizeRange(indices[0], indices[1]);
      setPreviewSelection({ mode: 'range', index: null, ...range });
      return;
    }

    if (event.touches.length === 1) {
      const touch = event.touches[0];
      const index = indicesFromTouchEvent(event)[0] ?? null;
      oneFingerRef.current = index === null
        ? null
        : {
          startIndex: index,
          startClientX: touch.clientX,
          startClientY: touch.clientY,
          moved: false,
        };
    }
  }, [indicesFromTouchEvent]);

  const handleTouchMove = useCallback((_state, event) => {
    if (!event?.touches) {
      return;
    }

    if (oneFingerRef.current && event.touches.length === 1) {
      const touch = event.touches[0];
      const gesture = oneFingerRef.current;
      const distance = Math.hypot(
        touch.clientX - gesture.startClientX,
        touch.clientY - gesture.startClientY,
      );
      if (distance > TAP_SLOP_PX) {
        gesture.moved = true;
      }
      return;
    }

    if (!twoFingerRef.current || event.touches.length < 2) {
      return;
    }

    const indices = indicesFromTouchEvent(event);
    if (indices.length < 2 || indices[0] === null || indices[1] === null) {
      return;
    }

    twoFingerRef.current = {
      startIndex: indices[0],
      endIndex: indices[1],
    };
    const range = normalizeRange(indices[0], indices[1]);
    setPreviewSelection({ mode: 'range', index: null, ...range });
  }, [indicesFromTouchEvent]);

  const handleTouchEnd = useCallback(() => {
    const gesture = twoFingerRef.current;
    if (gesture) {
      twoFingerRef.current = null;
      oneFingerRef.current = null;
      setPreviewSelection(null);
      const range = normalizeRange(gesture.startIndex, gesture.endIndex);
      if (range.startIndex === range.endIndex) {
        return;
      }

      suppressNextClick(TOUCH_CLICK_SUPPRESSION_MS);
      onSelectRange(range.startIndex, range.endIndex);
      return;
    }

    const tap = oneFingerRef.current;
    oneFingerRef.current = null;
    if (!tap || tap.moved) {
      return;
    }

    suppressNextClick(TOUCH_CLICK_SUPPRESSION_MS);
    onSelectIndex(tap.startIndex);
  }, [onSelectIndex, onSelectRange, suppressNextClick]);

  useEffect(() => {
    endDragRef.current = handleMouseUp;
  }, [handleMouseUp]);

  useEffect(() => {
    const handleWindowMouseUp = () => {
      endDragRef.current?.(null, null);
    };
    const handleTouchCancel = () => {
      oneFingerRef.current = null;
      twoFingerRef.current = null;
      setPreviewSelection(null);
    };

    window.addEventListener('mouseup', handleWindowMouseUp);
    window.addEventListener('touchcancel', handleTouchCancel);
    return () => {
      window.removeEventListener('mouseup', handleWindowMouseUp);
      window.removeEventListener('touchcancel', handleTouchCancel);
    };
  }, []);

  useEffect(() => () => {
    if (suppressTimerRef.current) {
      clearTimeout(suppressTimerRef.current);
    }
  }, []);

  return {
    apiRef,
    previewSelection,
    handleClick,
    handleMouseDown,
    handleMouseMove,
    handleMouseUp,
    handleTouchStart,
    handleTouchMove,
    handleTouchEnd,
  };
}
