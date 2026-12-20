import { clamp, dateDomain } from './scales.js';

export const CHART_RANGE_PRESETS = Object.freeze([1, 3, 5, 10, 'all']);
export const DEFAULT_CHART_RANGE_YEARS = 5;

const MS_PER_YEAR = 365.2425 * 24 * 60 * 60 * 1000;

function normalizeDates(dates) {
  if (!Array.isArray(dates)) {
    return [];
  }
  return dates.filter((date) => typeof date === 'string' && date.length >= 10).slice().sort();
}

function parseDateParts(date) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(date || ''));
  if (!match) {
    return null;
  }
  return {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
  };
}

function toIsoDate(date) {
  const year = String(date.getUTCFullYear()).padStart(4, '0');
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function subtractCalendarYears(date, years) {
  const parts = parseDateParts(date);
  if (!parts || !Number.isFinite(years)) {
    return null;
  }
  return toIsoDate(new Date(Date.UTC(parts.year - Math.floor(years), parts.month - 1, parts.day)));
}

export function getDateRangeSpanYears(dates) {
  const list = normalizeDates(dates);
  if (list.length < 2) {
    return 0;
  }
  const first = Date.parse(list[0]);
  const last = Date.parse(list[list.length - 1]);
  if (!Number.isFinite(first) || !Number.isFinite(last) || last <= first) {
    return 0;
  }
  return (last - first) / MS_PER_YEAR;
}

export function parseRangePresetId(presetId) {
  if (presetId === 'all') {
    return 'all';
  }
  if (typeof presetId === 'number' && Number.isFinite(presetId) && presetId > 0) {
    return presetId;
  }
  if (typeof presetId === 'string') {
    const match = /^(\d+(?:\.\d+)?)Y$/.exec(presetId);
    if (match) {
      const years = Number(match[1]);
      return years > 0 ? years : null;
    }
  }
  return null;
}

export function isChartRangePresetAvailable(dates, presetId) {
  const years = parseRangePresetId(presetId);
  if (years === 'all') {
    return normalizeDates(dates).length > 0;
  }
  if (!Number.isFinite(years)) {
    return false;
  }
  return getDateRangeSpanYears(dates) + 1e-6 >= years;
}

export function findRangeStartIndexForYears(dates, years) {
  const list = normalizeDates(dates);
  if (list.length === 0) {
    return 0;
  }
  const parsed = parseRangePresetId(years);
  if (parsed === 'all' || !Number.isFinite(parsed)) {
    return 0;
  }
  const cutoff = subtractCalendarYears(list[list.length - 1], parsed);
  if (!cutoff) {
    return 0;
  }
  const index = list.findIndex((date) => date.slice(0, 10) >= cutoff);
  return index === -1 ? list.length - 1 : index;
}

export function getChartRangePresetRange(dates, presetId) {
  const list = normalizeDates(dates);
  const lastIndex = Math.max(0, list.length - 1);
  const parsed = parseRangePresetId(presetId);
  if (parsed === 'all') {
    return {
      startIndex: 0,
      endIndex: lastIndex,
      presetId: 'all',
      isFullRange: true,
    };
  }
  if (!Number.isFinite(parsed) || !isChartRangePresetAvailable(list, parsed)) {
    return null;
  }
  const startIndex = findRangeStartIndexForYears(list, parsed);
  return {
    startIndex,
    endIndex: lastIndex,
    presetId: `${parsed}Y`,
    isFullRange: startIndex === 0,
  };
}

export function resolveDefaultChartRange(dates, preferredYears = DEFAULT_CHART_RANGE_YEARS) {
  const parsed = parseRangePresetId(preferredYears);
  if (parsed && parsed !== 'all') {
    const presetRange = getChartRangePresetRange(dates, parsed);
    if (presetRange) {
      return presetRange;
    }
  }
  return getChartRangePresetRange(dates, 'all');
}

export function deriveRangePreset(dates, startIndex, endIndex) {
  const list = normalizeDates(dates);
  if (list.length === 0) {
    return 'all';
  }
  const resolved = resolveVisibleDateRange(list, startIndex, endIndex);
  if (resolved.isFullRange) {
    return 'all';
  }
  const lastIndex = list.length - 1;
  if (resolved.endIndex !== lastIndex) {
    return 'custom';
  }
  for (const years of CHART_RANGE_PRESETS) {
    if (years === 'all') {
      continue;
    }
    if (
      isChartRangePresetAvailable(list, years)
      && findRangeStartIndexForYears(list, years) === resolved.startIndex
    ) {
      return `${years}Y`;
    }
  }
  return 'custom';
}

export function resolveVisibleDateRange(dates, startIndex, endIndex, options = {}) {
  const list = Array.isArray(dates) ? dates : [];
  const count = list.length;

  if (count === 0) {
    return {
      startIndex: 0,
      endIndex: -1,
      start: null,
      end: null,
      domain: dateDomain([]),
      isFullRange: true,
    };
  }

  if (count === 1) {
    return {
      startIndex: 0,
      endIndex: 0,
      start: list[0],
      end: list[0],
      domain: [list[0], list[0]],
      isFullRange: true,
    };
  }

  const lastIndex = count - 1;
  const requestedGap = Number.isFinite(options.minGap) ? Math.floor(options.minGap) : 1;
  const minGap = clamp(requestedGap, 0, lastIndex);
  let start = Number.isFinite(startIndex) ? Math.round(startIndex) : 0;
  let end = Number.isFinite(endIndex) ? Math.round(endIndex) : lastIndex;

  start = clamp(start, 0, lastIndex);
  end = clamp(end, 0, lastIndex);

  if (start > end) {
    [start, end] = [end, start];
  }

  if (end - start < minGap) {
    start = clamp(start, 0, lastIndex - minGap);
    end = start + minGap;
  }

  return {
    startIndex: start,
    endIndex: end,
    start: list[start],
    end: list[end],
    domain: [list[start], list[end]],
    isFullRange: start === 0 && end === lastIndex,
  };
}
