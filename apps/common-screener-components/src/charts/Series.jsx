import React from 'react';
import { COLORS } from './colors.js';
import { areaPath, buildBars, buildSegments, linePath } from './paths.js';

export function LineSeries({
  data,
  x,
  y,
  isDefined,
  stroke = COLORS.brand,
  strokeWidth = 1.75,
  strokeDasharray,
  strokeLinecap = 'round',
  strokeLinejoin = 'round',
  opacity = 1,
  fill = 'none',
  clipPath,
  showPoints = false,
  pointRadius = 2,
  pointFill,
  pointStroke = COLORS.surface,
  pointStrokeWidth = 0.75,
  className = '',
  precision = 2,
}) {
  const segments = buildSegments(data, { x, y, isDefined });
  const d = linePath(segments, precision);
  if (!d) {
    return null;
  }
  return (
    <g className={`fdl-series fdl-line-series ${className}`.trim()} clipPath={clipPath}>
      <path
        d={d}
        fill={fill}
        stroke={stroke}
        strokeWidth={strokeWidth}
        strokeDasharray={strokeDasharray}
        strokeLinecap={strokeLinecap}
        strokeLinejoin={strokeLinejoin}
        opacity={opacity}
      />
      {showPoints && segments.flatMap((segment, segmentIndex) => segment.map(([px, py], pointIndex) => (
        <circle
          key={`point-${segmentIndex}-${pointIndex}`}
          cx={px}
          cy={py}
          r={pointRadius}
          fill={pointFill || stroke}
          stroke={pointStroke}
          strokeWidth={pointStrokeWidth}
        />
      )))}
    </g>
  );
}

export function AreaSeries({
  data,
  x,
  y,
  isDefined,
  baselineY = 0,
  fill = COLORS.momentumFill,
  stroke = 'none',
  strokeWidth = 1,
  opacity = 1,
  clipPath,
  className = '',
  precision = 2,
}) {
  const segments = buildSegments(data, { x, y, isDefined });
  const d = areaPath(segments, baselineY, precision);
  if (!d) {
    return null;
  }
  return (
    <g className={`fdl-series fdl-area-series ${className}`.trim()} clipPath={clipPath}>
      <path
        d={d}
        fill={fill}
        stroke={stroke}
        strokeWidth={stroke === 'none' ? undefined : strokeWidth}
        opacity={opacity}
      />
    </g>
  );
}

export function BarSeries({
  data,
  x,
  y,
  value,
  baselineY,
  width,
  barWidth,
  fill = COLORS.volume,
  opacity = 1,
  rx = 0,
  clipPath,
  className = '',
  getKey,
}) {
  const bars = buildBars(data, {
    x,
    y,
    value,
    baselineY,
    width: width ?? barWidth,
  });
  if (bars.length === 0) {
    return null;
  }
  const resolveFill = typeof fill === 'function' ? fill : () => fill;
  return (
    <g className={`fdl-series fdl-bar-series ${className}`.trim()} clipPath={clipPath}>
      {bars.map((bar) => (
        <rect
          key={getKey ? getKey(bar.datum, bar.index) : bar.index}
          x={bar.rectX}
          y={bar.rectY}
          width={bar.width}
          height={Math.max(0, bar.height)}
          rx={rx}
          fill={resolveFill(bar.datum, bar.index)}
          opacity={opacity}
        />
      ))}
    </g>
  );
}

export function Segment({
  x1,
  y1,
  x2,
  y2,
  stroke = COLORS.peak,
  strokeWidth = 1.25,
  strokeDasharray,
  opacity = 1,
  clipPath,
  className = '',
}) {
  if (![x1, y1, x2, y2].every(Number.isFinite)) {
    return null;
  }
  return (
    <line
      className={`fdl-series fdl-segment ${className}`.trim()}
      x1={x1}
      y1={y1}
      x2={x2}
      y2={y2}
      stroke={stroke}
      strokeWidth={strokeWidth}
      strokeDasharray={strokeDasharray}
      opacity={opacity}
      clipPath={clipPath}
    />
  );
}

export function PointMarker({
  x,
  y,
  shape = 'circle',
  size = 3.5,
  fill = COLORS.entry,
  stroke = COLORS.surface,
  strokeWidth = 1,
  opacity = 1,
  className = '',
}) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    return null;
  }
  if (shape === 'triangle-up' || shape === 'triangle-down') {
    const height = size * 2.1;
    const half = size * 1.05;
    const points = shape === 'triangle-up'
      ? `${x},${y - height * 0.62} ${x - half},${y + height * 0.48} ${x + half},${y + height * 0.48}`
      : `${x},${y + height * 0.62} ${x - half},${y - height * 0.48} ${x + half},${y - height * 0.48}`;
    return (
      <polygon
        className={`fdl-series fdl-point-marker ${className}`.trim()}
        points={points}
        fill={fill}
        stroke={stroke}
        strokeWidth={strokeWidth}
        opacity={opacity}
      />
    );
  }
  const transform = shape === 'diamond'
    ? `translate(${x} ${y}) rotate(45)`
    : undefined;
  if (shape === 'square' || shape === 'diamond') {
    const side = shape === 'diamond' ? size * 1.45 : size * 1.6;
    return (
      <rect
        className={`fdl-series fdl-point-marker ${className}`.trim()}
        x={shape === 'diamond' ? -side / 2 : x - side / 2}
        y={shape === 'diamond' ? -side / 2 : y - side / 2}
        width={side}
        height={side}
        fill={fill}
        stroke={stroke}
        strokeWidth={strokeWidth}
        opacity={opacity}
        transform={transform}
      />
    );
  }
  return (
    <circle
      className={`fdl-series fdl-point-marker ${className}`.trim()}
      cx={x}
      cy={y}
      r={size}
      fill={fill}
      stroke={stroke}
      strokeWidth={strokeWidth}
      opacity={opacity}
    />
  );
}

export default {
  LineSeries,
  AreaSeries,
  BarSeries,
  Segment,
  PointMarker,
};
