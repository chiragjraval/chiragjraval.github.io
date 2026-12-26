import { computeBarWidth } from './chartLayout.js';

function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

export function getRowClose(row) {
  if (!row) {
    return null;
  }
  if (isFiniteNumber(row.close)) {
    return row.close;
  }
  return isFiniteNumber(row.price) ? row.price : null;
}

export function getRowOhlc(row) {
  const close = getRowClose(row);
  if (
    !row
    || close == null
    || !isFiniteNumber(row.open)
    || !isFiniteNumber(row.high)
    || !isFiniteNumber(row.low)
  ) {
    return null;
  }
  return {
    open: row.open,
    high: row.high,
    low: row.low,
    close,
  };
}

export function hasCompleteOhlc(rows) {
  const list = Array.isArray(rows) ? rows : [];
  return list.length > 0 && list.every((row) => getRowOhlc(row) !== null);
}

export function buildCandleWidths(rows, xPositions, style) {
  const list = Array.isArray(rows) ? rows : [];
  if (list.length === 0) {
    return [];
  }
  if (style !== 'volumeCandles') {
    const width = computeBarWidth(xPositions, { min: 1.2, max: 12, ratio: 0.62 });
    return list.map(() => width);
  }

  const maxBody = computeBarWidth(xPositions, { min: 1.5, max: 14, ratio: 0.72 });
  const minBody = Math.max(1, Math.min(maxBody, maxBody * 0.22));
  const volumes = list.map((row) => (
    isFiniteNumber(row?.volume) && row.volume > 0 ? row.volume : 0
  ));
  const maxVolume = Math.max(...volumes, 0);
  if (maxVolume <= 0) {
    return list.map(() => minBody);
  }
  return volumes.map((volume) => (
    minBody + ((maxBody - minBody) * (volume / maxVolume))
  ));
}

export function normalizeSupertrendDirection(value) {
  if (value == null || value === '') {
    return null;
  }
  const direction = String(value).trim().toUpperCase();
  return direction === 'UP' || direction === 'DOWN' ? direction : null;
}

export function buildSupertrendSegments(rows) {
  const segments = [];
  let current = null;
  for (const row of rows || []) {
    const direction = normalizeSupertrendDirection(row?.supertrendDirection);
    const value = isFiniteNumber(row?.supertrend) ? row.supertrend : null;
    if (!direction || value == null) {
      current = null;
      continue;
    }
    if (!current || current.direction !== direction) {
      current = { direction, data: [] };
      segments.push(current);
    }
    current.data.push(row);
  }
  return segments;
}

export function hasIndicatorValues(rows, key) {
  return (rows || []).some((row) => isFiniteNumber(row?.[key]));
}
