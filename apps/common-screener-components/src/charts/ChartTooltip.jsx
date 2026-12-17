import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { positionTooltip } from './tooltipPosition.js';

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

export default function ChartTooltip({
  anchorX,
  anchorY,
  containerWidth = 0,
  containerHeight = 0,
  offset = 12,
  padding = 8,
  maxWidth = 340,
  className = '',
  role = 'status',
  children,
}) {
  const ref = useRef(null);
  const [size, setSize] = useState({ width: maxWidth, height: 200 });

  useIsomorphicLayoutEffect(() => {
    const element = ref.current;
    if (!element) {
      return undefined;
    }
    const measure = () => {
      const width = element.offsetWidth || maxWidth;
      const height = element.offsetHeight || 200;
      setSize((current) => (
        current.width === width && current.height === height
          ? current
          : { width, height }
      ));
    };
    measure();
    let observer;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(measure);
      observer.observe(element);
    }
    return () => observer?.disconnect();
  }, [children, maxWidth]);

  const position = positionTooltip({
    x: anchorX,
    y: anchorY,
    containerWidth,
    containerHeight,
    tooltipWidth: size.width,
    tooltipHeight: size.height,
    offset,
    padding,
  });

  return (
    <div
      ref={ref}
      className={`fdl-chart-tooltip ${className}`.trim()}
      role={role}
      style={{
        position: 'absolute',
        left: `${position.left}px`,
        top: `${position.top}px`,
        maxWidth: `${maxWidth}px`,
      }}
    >
      {children}
    </div>
  );
}
