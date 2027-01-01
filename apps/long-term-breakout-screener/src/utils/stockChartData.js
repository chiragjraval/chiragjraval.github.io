function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

function isPositiveFiniteNumber(value) {
  return isFiniteNumber(value) && value > 0;
}

function positiveFiniteOrNull(value) {
  return isPositiveFiniteNumber(value) ? value : null;
}

export function getRowDisplayDate(row, duration = 'weekly') {
  if (!row) return null;
  if (duration === 'daily') return row.date ?? null;
  return row.weekStartDate || row.date || null;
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

export function hasMeaningfulOhlc(rows) {
  const list = Array.isArray(rows) ? rows : [];
  if (!hasCompleteOhlc(list)) return false;
  // Treat flat OHLC (all O==H==L==C across rows) as close-only data.
  return list.some((row) => {
    const ohlc = getRowOhlc(row);
    return ohlc && (ohlc.high !== ohlc.low || ohlc.open !== ohlc.close);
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
