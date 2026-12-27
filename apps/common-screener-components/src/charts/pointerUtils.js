import {
  clamp,
  indexFromRatio,
  ratioToTimestamp,
  toTimestamp,
} from './scales.js';

export function clientPointToLocal(clientX, clientY, bounds, layoutWidth, layoutHeight) {
  if (!bounds || !Number.isFinite(clientX) || !Number.isFinite(clientY)) {
    return null;
  }
  const width = bounds.width || layoutWidth || 1;
  const height = bounds.height || layoutHeight || 1;
  return {
    x: ((clientX - bounds.left) / width) * (layoutWidth || width),
    y: ((clientY - bounds.top) / height) * (layoutHeight || height),
  };
}

export function localXToRatio(localX, plotLeft, plotRight, clampToPlot = true) {
  const plotWidth = plotRight - plotLeft;
  if (!Number.isFinite(localX) || !Number.isFinite(plotWidth) || plotWidth <= 0) {
    return null;
  }
  if (!clampToPlot && (localX < plotLeft - 4 || localX > plotRight + 4)) {
    return null;
  }
  return clamp((localX - plotLeft) / plotWidth, 0, 1);
}

export function nearestDateForClientX({
  clientX,
  bounds,
  layoutWidth,
  layoutHeight,
  plotLeft,
  plotRight,
  dates,
  domain,
  clampToPlot = true,
  dateForX,
  xForDate,
}) {
  const local = clientPointToLocal(
    clientX,
    bounds ? bounds.top + 1 : 0,
    bounds,
    layoutWidth,
    layoutHeight,
  );
  if (!local) {
    return { ratio: null, index: -1, date: null };
  }
  const ratio = localXToRatio(local.x, plotLeft, plotRight, clampToPlot);
  if (ratio === null) {
    return { ratio: null, index: -1, date: null };
  }
  const sortedDates = dates || [];
  const resolvedDomain = domain || [
    sortedDates[0],
    sortedDates[sortedDates.length - 1],
  ];
  if (typeof dateForX === 'function') {
    const clampedX = plotLeft + ratio * (plotRight - plotLeft);
    const date = dateForX(clampedX);
    if (date == null) {
      return { ratio: null, index: -1, date: null };
    }
    const index = sortedDates.findIndex((entry) => String(entry) === String(date));
    if (index < 0) {
      return { ratio: null, index: -1, date: null };
    }
    const centerX = typeof xForDate === 'function' ? xForDate(date) : NaN;
    const dateRatio = Number.isFinite(centerX) && plotRight !== plotLeft
      ? clamp((centerX - plotLeft) / (plotRight - plotLeft), 0, 1)
      : ratio;
    return { ratio: dateRatio, index, date };
  }
  const index = indexFromRatio(sortedDates, resolvedDomain, ratio, 'nearest');
  if (index < 0) {
    return { ratio, index: -1, date: null };
  }
  const date = sortedDates[index];
  const targetTime = toTimestamp(date);
  const start = toTimestamp(resolvedDomain[0]);
  const end = toTimestamp(resolvedDomain[1]);
  const dateRatio = Number.isFinite(start) && Number.isFinite(end) && end !== start
    ? clamp((targetTime - start) / (end - start), 0, 1)
    : ratio;
  return { ratio: dateRatio, index, date };
}

export function timestampForRatio(domain, ratio) {
  return ratioToTimestamp(domain, ratio);
}
