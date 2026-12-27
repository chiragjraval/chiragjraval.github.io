export const STOCK_CHART_MARGINS = { top: 28, right: 48, bottom: 28, left: 62 };
export const INDEX_CHART_MARGINS = { top: 28, right: 20, bottom: 28, left: 60 };
export const ANALYSIS_CHART_MARGINS = { top: 28, right: 28, bottom: 42, left: 66 };

export const VOLUME_CANDLE_LAYOUT_DEFAULTS = Object.freeze({
  gap: 2,
  minCandleWidth: 3,
  maxCandleWidth: 60,
  maxGapShare: 0.35,
  minWidthShare: 0.35,
});

function nonNegativeNumber(value, fallback) {
  return Number.isFinite(value) && value >= 0 ? value : fallback;
}

function positiveVolume(row) {
  return Number.isFinite(row?.volume) && row.volume > 0 ? row.volume : 0;
}

export function isDateInDomain(date, domain) {
  const start = domain?.[0];
  const end = domain?.[1];
  return date != null
    && (!start || date >= start)
    && (!end || date <= end);
}

export function filterRowsInDomain(rows, domain) {
  return (Array.isArray(rows) ? rows : []).filter((row) => isDateInDomain(row?.date, domain));
}

export function buildVolumeCandleLayout(rows, options = {}) {
  const list = Array.isArray(rows) ? rows : [];
  if (list.length === 0) {
    return [];
  }

  const {
    gap: requestedGap = VOLUME_CANDLE_LAYOUT_DEFAULTS.gap,
    minCandleWidth: requestedMin = VOLUME_CANDLE_LAYOUT_DEFAULTS.minCandleWidth,
    maxCandleWidth: requestedMax = VOLUME_CANDLE_LAYOUT_DEFAULTS.maxCandleWidth,
    maxGapShare: requestedMaxGapShare = VOLUME_CANDLE_LAYOUT_DEFAULTS.maxGapShare,
    minWidthShare: requestedMinWidthShare = VOLUME_CANDLE_LAYOUT_DEFAULTS.minWidthShare,
  } = options;

  const left = Number.isFinite(options.left) ? options.left : 0;
  const innerWidth = nonNegativeNumber(options.innerWidth, 0);
  const count = list.length;
  const requestedGapValue = nonNegativeNumber(requestedGap, VOLUME_CANDLE_LAYOUT_DEFAULTS.gap);
  const maxGapShare = Math.min(1, nonNegativeNumber(
    requestedMaxGapShare,
    VOLUME_CANDLE_LAYOUT_DEFAULTS.maxGapShare,
  ));
  const minWidthShare = Math.min(1, nonNegativeNumber(
    requestedMinWidthShare,
    VOLUME_CANDLE_LAYOUT_DEFAULTS.minWidthShare,
  ));

  // Keep the requested fixed gap whenever it fits comfortably. Dense views
  // reduce that fixed gap uniformly so bars still have room and never overflow.
  const requestedTotalGap = count > 1 ? requestedGapValue * (count - 1) : 0;
  const totalGapSpace = Math.min(requestedTotalGap, innerWidth * maxGapShare);
  const effectiveGap = count > 1 ? totalGapSpace / (count - 1) : 0;
  const availableBarSpace = Math.max(0, innerWidth - totalGapSpace);
  const averageBarSpace = availableBarSpace / count;

  const requestedMinValue = nonNegativeNumber(
    requestedMin,
    VOLUME_CANDLE_LAYOUT_DEFAULTS.minCandleWidth,
  );
  const requestedMaxValue = nonNegativeNumber(
    requestedMax,
    VOLUME_CANDLE_LAYOUT_DEFAULTS.maxCandleWidth,
  );
  // The min bound is also allowed to adapt down in dense views; otherwise a
  // 3px floor across hundreds of bars would flatten all width differences
  // after renormalization.
  const minWidth = Math.min(requestedMinValue, averageBarSpace * minWidthShare);
  const maxWidth = Math.max(minWidth, requestedMaxValue);

  const totalVolume = list.reduce((sum, row) => sum + positiveVolume(row), 0);
  const clampedWidths = list.map((row) => {
    const rawWidth = totalVolume > 0
      ? (positiveVolume(row) / totalVolume) * availableBarSpace
      : 0;
    return Math.min(maxWidth, Math.max(minWidth, rawWidth));
  });
  const clampedSum = clampedWidths.reduce((sum, width) => sum + width, 0);
  const scaleFactor = clampedSum > 0 ? availableBarSpace / clampedSum : 0;

  const finalWidths = clampedWidths.map((width) => width * scaleFactor);
  // Eliminate floating-point drift on the final candle so the cumulative
  // layout ends exactly at the plot's right edge.
  if (finalWidths.length > 0 && availableBarSpace > 0) {
    const priorWidth = finalWidths
      .slice(0, -1)
      .reduce((sum, width) => sum + width, 0);
    finalWidths[finalWidths.length - 1] = Math.max(0, availableBarSpace - priorWidth);
  }

  let currentX = left;
  return list.map((row, index) => {
    const width = finalWidths[index];
    const x = currentX;
    const centerX = x + width / 2;
    currentX += width + effectiveGap;
    return {
      row,
      index,
      x,
      centerX,
      width,
      gap: effectiveGap,
    };
  });
}

export function createVolumeCandleXScale(rows, options = {}) {
  const list = Array.isArray(rows) ? rows : [];
  const plot = options.plot || {};
  const left = Number.isFinite(plot.left) ? plot.left : 0;
  const right = Number.isFinite(plot.right)
    ? plot.right
    : left + nonNegativeNumber(plot.width, 0);
  const innerWidth = Number.isFinite(plot.width)
    ? Math.max(0, plot.width)
    : Math.max(0, right - left);
  const domain = options.domain;
  const fallbackXForDate = typeof options.fallbackXForDate === 'function'
    ? options.fallbackXForDate
    : () => left;
  const visibleRows = filterRowsInDomain(list, domain);
  const layoutRows = visibleRows.length > 0 ? visibleRows : list;
  const layout = buildVolumeCandleLayout(layoutRows, {
    ...options,
    left,
    innerWidth,
  });
  const byDate = new Map();
  for (const entry of layout) {
    if (entry.row?.date != null) {
      byDate.set(String(entry.row.date), entry);
    }
  }

  function xForDate(value) {
    const entry = value == null ? null : byDate.get(String(value));
    return entry ? entry.centerX : fallbackXForDate(value);
  }

  function dateForX(x) {
    if (!Number.isFinite(x) || layout.length === 0) {
      return null;
    }
    let nearest = layout[0];
    let nearestDistance = Math.abs(nearest.centerX - x);
    for (let index = 1; index < layout.length; index += 1) {
      const distance = Math.abs(layout[index].centerX - x);
      if (distance < nearestDistance) {
        nearest = layout[index];
        nearestDistance = distance;
      }
    }
    return nearest.row?.date ?? null;
  }

  return {
    layout,
    byDate,
    xForDate,
    dateForX,
  };
}

export function splitPlotHeight(plot, weights, gap = 22) {
  const safeWeights = (weights || []).filter((weight) => Number.isFinite(weight) && weight > 0);
  if (!plot || safeWeights.length === 0) {
    return [];
  }
  const totalGap = gap * (safeWeights.length - 1);
  const usable = Math.max(1, plot.height - totalGap);
  const totalWeight = safeWeights.reduce((sum, weight) => sum + weight, 0);
  let cursor = plot.top;
  return safeWeights.map((weight) => {
    const height = (usable * weight) / totalWeight;
    const pane = {
      top: cursor,
      bottom: cursor + height,
      height,
    };
    cursor += height + gap;
    return pane;
  });
}

export function buildDateTicks(dates, xForDate, maxTicks = 7) {
  const list = Array.isArray(dates) ? dates.filter(Boolean) : [];
  if (list.length === 0) {
    return [];
  }
  const count = list.length;
  const wanted = Math.max(1, Math.min(maxTicks, count));
  const indices = new Set();
  if (wanted === 1) {
    indices.add(0);
  } else {
    for (let index = 0; index < wanted; index += 1) {
      indices.add(Math.round((index * (count - 1)) / (wanted - 1)));
    }
  }
  return [...indices]
    .sort((left, right) => left - right)
    .map((index) => ({
      key: list[index],
      date: list[index],
      x: xForDate(list[index]),
      anchor: index === 0 ? 'start' : index === count - 1 ? 'end' : 'middle',
    }));
}

export function computeBarWidth(xPositions, options = {}) {
  const {
    min = 0.6,
    max = 6,
    ratio = 0.7,
    maxGapRatio,
  } = options;
  const sorted = (xPositions || []).filter(Number.isFinite).sort((left, right) => left - right);
  let minGap = Infinity;
  for (let index = 1; index < sorted.length; index += 1) {
    const gap = sorted[index] - sorted[index - 1];
    if (gap > 0 && gap < minGap) {
      minGap = gap;
    }
  }
  if (!Number.isFinite(minGap)) {
    return max;
  }
  const width = Math.max(min, Math.min(max, minGap * ratio));
  if (Number.isFinite(maxGapRatio)) {
    return Math.min(width, minGap * maxGapRatio);
  }
  return width;
}

export function clampLabelPosition(value, min, max) {
  if (!Number.isFinite(value)) {
    return min;
  }
  if (max < min) {
    return min;
  }
  return Math.min(max, Math.max(min, value));
}
