export function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

export function clamp(value, min, max) {
  if (!Number.isFinite(value)) {
    return min;
  }
  if (min > max) {
    return clamp(value, max, min);
  }
  return Math.min(max, Math.max(min, value));
}

export function paddedExtent(values, padding = 0.08) {
  const finite = [];
  for (const value of values || []) {
    if (isFiniteNumber(value)) {
      finite.push(value);
    }
  }
  if (finite.length === 0) {
    return [0, 1];
  }

  let min = Math.min(...finite);
  let max = Math.max(...finite);
  if (min === max) {
    const pad = Math.abs(min) * 0.1 || 1;
    return [min - pad, max + pad];
  }

  const pad = (max - min) * Math.max(0, padding);
  return [min - pad, max + pad];
}

export function linearScale(domain, range, options = {}) {
  const [d0, d1] = domain || [];
  const [r0, r1] = range || [];
  const clampOutput = Boolean(options.clamp);
  const hasDomain = Number.isFinite(d0) && Number.isFinite(d1) && d1 !== d0;
  const hasRange = Number.isFinite(r0) && Number.isFinite(r1);
  const safeR0 = hasRange ? r0 : 0;
  const safeR1 = hasRange ? r1 : 1;
  const slope = hasDomain ? (safeR1 - safeR0) / (d1 - d0) : 0;

  function scale(value) {
    if (!Number.isFinite(value) || !hasDomain) {
      return (safeR0 + safeR1) / 2;
    }
    const mapped = safeR0 + (value - d0) * slope;
    return clampOutput ? clamp(mapped, Math.min(safeR0, safeR1), Math.max(safeR0, safeR1)) : mapped;
  }

  scale.invert = (pixel) => {
    if (!Number.isFinite(pixel) || !hasDomain) {
      return d0;
    }
    return d0 + (pixel - safeR0) / slope;
  };
  scale.domain = [d0, d1];
  scale.range = [safeR0, safeR1];
  return scale;
}

export function niceStep(span, count = 5) {
  const safeCount = Math.max(1, Math.floor(count));
  if (!Number.isFinite(span) || span <= 0) {
    return 1;
  }
  const roughStep = span / safeCount;
  const magnitude = 10 ** Math.floor(Math.log10(roughStep));
  const residual = roughStep / magnitude;
  const factor = residual >= 7.5 ? 10 : residual >= 3.5 ? 5 : residual >= 1.5 ? 2 : 1;
  return factor * magnitude;
}

export function niceTicks(min, max, count = 5) {
  if (!Number.isFinite(min) || !Number.isFinite(max)) {
    return [0, 1];
  }
  if (max <= min) {
    return [min, max];
  }

  const step = niceStep(max - min, count);
  const start = Math.ceil(min / step - 1e-9) * step;
  const end = Math.floor(max / step + 1e-9) * step;
  const ticks = [];
  for (let value = start; value <= end + step * 1e-6; value += step) {
    ticks.push(Number(value.toFixed(10)));
  }
  return ticks.length >= 2 ? ticks : [min, max];
}

export function toTimestamp(value) {
  if (value == null || value === '') {
    return NaN;
  }
  if (value instanceof Date) {
    return value.getTime();
  }
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : NaN;
  }
  const text = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    const [year, month, day] = text.split('-').map(Number);
    return Date.UTC(year, month - 1, day);
  }
  return Date.parse(text);
}

export function sortUniqueDates(dates) {
  const unique = new Map();
  for (const value of dates || []) {
    if (value == null || value === '') {
      continue;
    }
    unique.set(String(value), value);
  }
  return [...unique.values()].sort((a, b) => toTimestamp(a) - toTimestamp(b));
}

export function createTimeScale(domain, range, options = {}) {
  const start = toTimestamp(domain?.[0]);
  const end = toTimestamp(domain?.[1]);
  if (!Number.isFinite(start) || !Number.isFinite(end)) {
    return linearScale([0, 1], range, options);
  }
  return linearScale([start, end], range, options);
}

export function dateDomain(dates) {
  const sorted = sortUniqueDates(dates);
  if (sorted.length === 0) {
    return [null, null];
  }
  return [sorted[0], sorted[sorted.length - 1]];
}

function lowerBound(times, target) {
  let low = 0;
  let high = times.length;
  while (low < high) {
    const mid = (low + high) >>> 1;
    if (times[mid] < target) {
      low = mid + 1;
    } else {
      high = mid;
    }
  }
  return low;
}

export function nearestIndex(values, target) {
  if (!values || values.length === 0) {
    return -1;
  }
  const times = values.map(toTimestamp);
  const wanted = toTimestamp(target);
  if (!Number.isFinite(wanted)) {
    return -1;
  }

  const index = lowerBound(times, wanted);
  if (index <= 0) {
    return 0;
  }
  if (index >= times.length) {
    return times.length - 1;
  }
  const before = times[index - 1];
  const after = times[index];
  return wanted - before <= after - wanted ? index - 1 : index;
}

export function floorIndex(values, target) {
  if (!values || values.length === 0) {
    return -1;
  }
  const times = values.map(toTimestamp);
  const wanted = toTimestamp(target);
  if (!Number.isFinite(wanted)) {
    return -1;
  }
  const index = lowerBound(times, wanted);
  if (index < times.length && times[index] === wanted) {
    return index;
  }
  return index - 1;
}

export function quarterIndexOnOrBefore(values, target) {
  const index = floorIndex(values, target);
  if (index >= 0) {
    return index;
  }
  return values && values.length > 0 ? 0 : -1;
}

export function ratioToTimestamp(domain, ratio) {
  const start = toTimestamp(domain?.[0]);
  const end = toTimestamp(domain?.[1]);
  if (!Number.isFinite(start) || !Number.isFinite(end)) {
    return NaN;
  }
  const safeRatio = clamp(ratio, 0, 1);
  return start + (end - start) * safeRatio;
}

export function dateToRatio(value, domain) {
  const start = toTimestamp(domain?.[0]);
  const end = toTimestamp(domain?.[1]);
  const current = toTimestamp(value);
  if (!Number.isFinite(start) || !Number.isFinite(end) || !Number.isFinite(current)) {
    return null;
  }
  if (start === end) {
    return 0.5;
  }
  return clamp((current - start) / (end - start), 0, 1);
}

export function indexFromRatio(dates, domain, ratio, mode = 'nearest') {
  if (!dates || dates.length === 0) {
    return -1;
  }
  if (dates.length === 1) {
    return 0;
  }
  const target = ratioToTimestamp(domain, ratio);
  if (!Number.isFinite(target)) {
    return -1;
  }
  return mode === 'floor' ? floorIndex(dates, target) : nearestIndex(dates, target);
}
