import { clamp } from './scales.js';

export function positionTooltip({
  x,
  y,
  containerWidth = 0,
  containerHeight = 0,
  tooltipWidth = 280,
  tooltipHeight = 180,
  offset = 12,
  padding = 8,
}) {
  const safeWidth = Math.max(0, containerWidth);
  const safeHeight = Math.max(0, containerHeight);
  const maxLeft = Math.max(padding, safeWidth - tooltipWidth - padding);
  const maxTop = Math.max(padding, safeHeight - tooltipHeight - padding);
  const numericX = Number.isFinite(x) ? x : safeWidth / 2;
  const numericY = Number.isFinite(y) ? y : safeHeight / 2;

  let left = numericX + offset;
  if (left + tooltipWidth > safeWidth - padding) {
    left = numericX - tooltipWidth - offset;
  }
  left = clamp(left, padding, maxLeft);

  let top = numericY + offset;
  if (top + tooltipHeight > safeHeight - padding) {
    top = numericY - tooltipHeight - offset;
  }
  top = clamp(top, padding, maxTop);

  return { left, top };
}
