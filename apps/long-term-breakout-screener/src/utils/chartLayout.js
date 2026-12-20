export const STOCK_CHART_MARGINS = { top: 28, right: 48, bottom: 28, left: 62 };
export const INDEX_CHART_MARGINS = { top: 28, right: 20, bottom: 28, left: 60 };
export const ANALYSIS_CHART_MARGINS = { top: 28, right: 28, bottom: 42, left: 66 };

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
