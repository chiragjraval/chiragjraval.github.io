import { computeBarWidth } from './chartLayout.js';

function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

function isPositiveFiniteNumber(value) {
  return isFiniteNumber(value) && value > 0;
}

function positiveFiniteOrNull(value) {
  return isPositiveFiniteNumber(value) ? value : null;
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

function volumeValue(row) {
  return isFiniteNumber(row?.volume) && row.volume > 0 ? row.volume : 0;
}

export function buildCandleWidths(rows, xPositions, style, referenceRows = rows) {
  const list = Array.isArray(rows) ? rows : [];
  if (list.length === 0) {
    return [];
  }
  const simpleBaseline = computeBarWidth(xPositions, { min: 1.2, max: 12, ratio: 0.42 });
  if (style !== 'volumeCandles') {
    return list.map(() => simpleBaseline);
  }

  // Volume is normalized against the full active-timeframe series so zooming
  // or panning a visible window does not re-rank the candles. Widths are
  // bounded relative to the active timeframe spacing and never thinner than
  // the simple-candle baseline. The baseline is intentionally narrow enough
  // that high-volume bodies stay visibly wider without overlapping neighbors.
  const maxBody = Math.max(
    simpleBaseline,
    computeBarWidth(xPositions, { min: 2, max: 16, ratio: 0.9 }),
  );
  const referenceList = Array.isArray(referenceRows) ? referenceRows : list;
  const maxVolume = Math.max(...referenceList.map(volumeValue), 0);
  if (maxVolume <= 0) {
    return list.map(() => simpleBaseline);
  }
  return list.map((row) => {
    const ratio = volumeValue(row) / maxVolume;
    return simpleBaseline + ((maxBody - simpleBaseline) * ratio);
  });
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
    const value = positiveFiniteOrNull(row?.supertrend);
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
  return (rows || []).some((row) => isPositiveFiniteNumber(row?.[key]));
}

export function collectPriceDomainValues(rows, indicatorVisibility = {}) {
  const values = [];
  const visibility = indicatorVisibility || {};
  for (const row of rows || []) {
    const ohlc = getRowOhlc(row);
    if (ohlc) {
      values.push(ohlc.high, ohlc.low, ohlc.open, ohlc.close);
    } else {
      const close = getRowClose(row);
      if (close != null) {
        values.push(close);
      }
    }
    for (const key of ['supertrend', 'ema50High', 'ema50', 'ema50Low']) {
      if (visibility[key] === false) {
        continue;
      }
      const value = positiveFiniteOrNull(row?.[key]);
      if (value != null) {
        values.push(value);
      }
    }
  }
  return values;
}
