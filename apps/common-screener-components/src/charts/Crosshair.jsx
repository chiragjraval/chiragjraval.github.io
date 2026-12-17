import React from 'react';
import { COLORS } from './colors.js';

export default function Crosshair({
  x,
  top,
  bottom,
  color = COLORS.crosshair,
  strokeWidth = 1,
  strokeDasharray = '4 4',
  opacity = 0.9,
  visible = true,
  className = '',
}) {
  if (!visible || !Number.isFinite(x) || !Number.isFinite(top) || !Number.isFinite(bottom)) {
    return null;
  }
  return (
    <line
      className={`fdl-chart-crosshair ${className}`.trim()}
      x1={x}
      x2={x}
      y1={top}
      y2={bottom}
      stroke={color}
      strokeWidth={strokeWidth}
      strokeDasharray={strokeDasharray}
      opacity={opacity}
      pointerEvents="none"
    />
  );
}
