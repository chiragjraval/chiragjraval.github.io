function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

function average(values) {
  if (!values.length) {
    return null;
  }
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

export function createDefaultFilters(overrides = {}) {
  const { dateRange, ...rest } = overrides || {};
  return {
    years: [],
    ...rest,
    dateRange: {
      start: '',
      end: '',
      ...(dateRange || {}),
    },
  };
}

export const DEFAULT_FILTERS = createDefaultFilters();

export const SHARED_FILTERS_STORAGE_KEY = 'fdl.ltb.sharedFilters';

export const SHARED_FILTER_DEFAULTS = Object.freeze({
  athFilter: 'ath',
  termFilter: 'long-term',
  minWeeks: 50,
  minMomentum: 0,
  minFundamentals: 0,
  breakoutCandleQuality: 'all',
  breakoutVolumeQuality: 'all',
  followUpCandleQuality: 'all',
  followUpVolumeQuality: 'all',
});

export const SHARED_FILTER_PRESETS = Object.freeze([
  Object.freeze({
    id: 'all',
    label: 'All',
    filters: Object.freeze({
      athFilter: 'all',
      termFilter: 'all',
      minWeeks: 1,
      minMomentum: 0,
      minFundamentals: 0,
    }),
  }),
  Object.freeze({
    id: 'chirags-screener',
    label: "Chirag's Screener",
    filters: Object.freeze({
      athFilter: 'ath',
      termFilter: 'long-term',
      minWeeks: 50,
      minMomentum: 0,
      minFundamentals: 0,
    }),
  }),
  Object.freeze({
    id: 'chirags-filter',
    label: "Chirag's Filter",
    filters: Object.freeze({
      athFilter: 'ath',
      termFilter: 'long-term',
      minWeeks: 50,
      minMomentum: 90,
      minFundamentals: 70,
    }),
  }),
]);

const ATH_FILTER_VALUES = new Set(['all', 'ath', 'non-ath']);
const TERM_FILTER_VALUES = new Set(['all', 'long-term', 'short-term']);

const QUALITY_FILTER_VALUES = new Set(['all', 'strong', 'non-strong']);

function clampThreshold(value, fallback = 0) {
  if (!isFiniteNumber(value)) {
    return fallback;
  }
  return Math.min(100, Math.max(0, Math.round(value)));
}

function normalizeQualityFilter(value, fallback = 'all') {
  return QUALITY_FILTER_VALUES.has(value) ? value : fallback;
}

export function normalizeSharedFilters(filters = {}) {
  const source = filters && typeof filters === 'object' ? filters : {};
  const athFilter = ATH_FILTER_VALUES.has(source.athFilter)
    ? source.athFilter
    : SHARED_FILTER_DEFAULTS.athFilter;

  let termFilter;
  if (TERM_FILTER_VALUES.has(source.termFilter)) {
    termFilter = source.termFilter;
  } else if (isFiniteNumber(source.minWeeks)) {
    termFilter = source.minWeeks >= 50 ? 'long-term' : 'short-term';
  } else {
    termFilter = SHARED_FILTER_DEFAULTS.termFilter;
  }

  let minWeeks = isFiniteNumber(source.minWeeks)
    ? Math.max(1, Math.round(source.minWeeks))
    : SHARED_FILTER_DEFAULTS.minWeeks;
  if (termFilter === 'all') {
    minWeeks = 1;
  } else if (termFilter === 'long-term') {
    minWeeks = Math.max(50, minWeeks);
  } else if (termFilter === 'short-term') {
    minWeeks = Math.min(49, Math.max(1, minWeeks));
  }

  return {
    athFilter,
    termFilter,
    minWeeks,
    minMomentum: clampThreshold(source.minMomentum, SHARED_FILTER_DEFAULTS.minMomentum),
    minFundamentals: clampThreshold(source.minFundamentals, SHARED_FILTER_DEFAULTS.minFundamentals),
    breakoutCandleQuality: normalizeQualityFilter(source.breakoutCandleQuality, SHARED_FILTER_DEFAULTS.breakoutCandleQuality),
    breakoutVolumeQuality: normalizeQualityFilter(source.breakoutVolumeQuality, SHARED_FILTER_DEFAULTS.breakoutVolumeQuality),
    followUpCandleQuality: normalizeQualityFilter(source.followUpCandleQuality, SHARED_FILTER_DEFAULTS.followUpCandleQuality),
    followUpVolumeQuality: normalizeQualityFilter(source.followUpVolumeQuality, SHARED_FILTER_DEFAULTS.followUpVolumeQuality),
  };
}

export function createDefaultSharedFilters(overrides = {}) {
  return normalizeSharedFilters({
    ...SHARED_FILTER_DEFAULTS,
    ...(overrides || {}),
  });
}

export function getSharedFilterPreset(presetId) {
  return SHARED_FILTER_PRESETS.find((preset) => preset.id === presetId) || null;
}

export function matchSharedFilterPreset(filters = {}) {
  const normalized = normalizeSharedFilters(filters);
  const match = SHARED_FILTER_PRESETS.find((preset) => {
    const candidate = normalizeSharedFilters(preset.filters);
    return (
      normalized.athFilter === candidate.athFilter
      && normalized.termFilter === candidate.termFilter
      && normalized.minWeeks === candidate.minWeeks
      && normalized.minMomentum === candidate.minMomentum
      && normalized.minFundamentals === candidate.minFundamentals
    );
  });
  return match ? match.id : null;
}

export function applySharedFilterPreset(filters = {}, presetId) {
  const preset = getSharedFilterPreset(presetId);
  if (!preset) {
    return normalizeSharedFilters(filters);
  }
  return normalizeSharedFilters(preset.filters);
}

function thresholdGroupState(value) {
  if (!isFiniteNumber(value) || value <= 0) {
    return 'all';
  }
  if (value >= 90) {
    return 'high';
  }
  if (value >= 70) {
    return 'medium';
  }
  return 'custom';
}

export function getSharedFilterGroupState(filters = {}) {
  const normalized = normalizeSharedFilters(filters);
  return {
    type: normalized.athFilter,
    duration: normalized.termFilter,
    momentum: thresholdGroupState(normalized.minMomentum),
    fundamentals: thresholdGroupState(normalized.minFundamentals),
  };
}

export function setSharedAthFilter(filters = {}, value) {
  const normalized = normalizeSharedFilters(filters);
  if (!ATH_FILTER_VALUES.has(value)) {
    return normalized;
  }
  return normalizeSharedFilters({ ...normalized, athFilter: value });
}

export function setSharedTermFilter(filters = {}, value) {
  const normalized = normalizeSharedFilters(filters);
  if (!TERM_FILTER_VALUES.has(value)) {
    return normalized;
  }
  if (value === 'all') {
    return normalizeSharedFilters({
      ...normalized,
      termFilter: 'all',
      minWeeks: 1,
    });
  }
  if (value === 'long-term') {
    return normalizeSharedFilters({
      ...normalized,
      termFilter: 'long-term',
      minWeeks: Math.max(normalized.minWeeks, 50),
    });
  }
  return normalizeSharedFilters({
    ...normalized,
    termFilter: 'short-term',
    minWeeks: normalized.minWeeks >= 50 ? 49 : normalized.minWeeks,
  });
}

const THRESHOLD_PRESET_VALUES = Object.freeze({
  all: 0,
  medium: 70,
  high: 90,
});

export function setSharedMomentumPreset(filters = {}, preset) {
  const normalized = normalizeSharedFilters(filters);
  if (!(preset in THRESHOLD_PRESET_VALUES)) {
    return normalized;
  }
  return normalizeSharedFilters({
    ...normalized,
    minMomentum: THRESHOLD_PRESET_VALUES[preset],
  });
}

export function setSharedFundamentalsPreset(filters = {}, preset) {
  const normalized = normalizeSharedFilters(filters);
  if (!(preset in THRESHOLD_PRESET_VALUES)) {
    return normalized;
  }
  return normalizeSharedFilters({
    ...normalized,
    minFundamentals: THRESHOLD_PRESET_VALUES[preset],
  });
}

function defaultStorage() {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function readSharedFilters(storage = defaultStorage()) {
  if (!storage || typeof storage.getItem !== 'function') {
    return createDefaultSharedFilters();
  }
  try {
    const raw = storage.getItem(SHARED_FILTERS_STORAGE_KEY);
    if (!raw) {
      return createDefaultSharedFilters();
    }
    const parsed = JSON.parse(raw);
    return normalizeSharedFilters(parsed);
  } catch {
    return createDefaultSharedFilters();
  }
}

export function writeSharedFilters(filters, storage = defaultStorage()) {
  const normalized = normalizeSharedFilters(filters);
  if (!storage || typeof storage.setItem !== 'function') {
    return normalized;
  }
  try {
    storage.setItem(SHARED_FILTERS_STORAGE_KEY, JSON.stringify(normalized));
  } catch {
    // Ignore unavailable storage (private mode, blocked storage, etc.).
  }
  return normalized;
}

export function sharedFiltersToTypeSelection(filters) {
  const normalized = normalizeSharedFilters(filters);
  const selected = [];
  if (normalized.athFilter !== 'all') {
    selected.push(normalized.athFilter);
  }
  if (normalized.termFilter !== 'all') {
    selected.push(normalized.termFilter);
  }
  return selected;
}

export function selectAllSharedFilters(filters = {}) {
  const normalized = normalizeSharedFilters(filters);
  return normalizeSharedFilters({
    ...normalized,
    athFilter: 'all',
    termFilter: 'all',
    minWeeks: 1,
  });
}

export function toggleSharedAthFilter(filters = {}, value) {
  const normalized = normalizeSharedFilters(filters);
  if (value !== 'ath' && value !== 'non-ath') {
    return normalized;
  }
  const athFilter = normalized.athFilter === value ? 'all' : value;
  return normalizeSharedFilters({ ...normalized, athFilter });
}

export function toggleSharedTermFilter(filters = {}, value) {
  const normalized = normalizeSharedFilters(filters);
  if (value !== 'long-term' && value !== 'short-term') {
    return normalized;
  }
  if (normalized.termFilter === value) {
    return normalizeSharedFilters({
      ...normalized,
      termFilter: 'all',
      minWeeks: 1,
    });
  }
  if (value === 'long-term') {
    return normalizeSharedFilters({
      ...normalized,
      termFilter: 'long-term',
      minWeeks: Math.max(normalized.minWeeks, 50),
    });
  }
  return normalizeSharedFilters({
    ...normalized,
    termFilter: 'short-term',
    minWeeks: normalized.minWeeks >= 50 ? 49 : normalized.minWeeks,
  });
}

export function updateSharedMinWeeks(filters = {}, value) {
  const normalized = normalizeSharedFilters(filters);
  if (!isFiniteNumber(value)) {
    return normalized;
  }
  const minWeeks = Math.max(1, Math.round(value));
  return normalizeSharedFilters({
    ...normalized,
    minWeeks,
    termFilter: minWeeks >= 50 ? 'long-term' : 'short-term',
  });
}

export function updateSharedMinMomentum(filters = {}, value) {
  return normalizeSharedFilters({
    ...normalizeSharedFilters(filters),
    minMomentum: clampThreshold(value),
  });
}

export function updateSharedMinFundamentals(filters = {}, value) {
  return normalizeSharedFilters({
    ...normalizeSharedFilters(filters),
    minFundamentals: clampThreshold(value),
  });
}

function normalizeQualitySelection(value) {
  return QUALITY_FILTER_VALUES.has(value) ? value : 'all';
}

export function setSharedBreakoutCandleQuality(filters = {}, value) {
  return normalizeSharedFilters({ ...normalizeSharedFilters(filters), breakoutCandleQuality: normalizeQualitySelection(value) });
}
export function setSharedBreakoutVolumeQuality(filters = {}, value) {
  return normalizeSharedFilters({ ...normalizeSharedFilters(filters), breakoutVolumeQuality: normalizeQualitySelection(value) });
}
export function setSharedFollowUpCandleQuality(filters = {}, value) {
  return normalizeSharedFilters({ ...normalizeSharedFilters(filters), followUpCandleQuality: normalizeQualitySelection(value) });
}
export function setSharedFollowUpVolumeQuality(filters = {}, value) {
  return normalizeSharedFilters({ ...normalizeSharedFilters(filters), followUpVolumeQuality: normalizeQualitySelection(value) });
}


export function applySharedTypeSelection(filters = {}, nextSelected = []) {
  const normalized = normalizeSharedFilters(filters);
  const currentSelected = sharedFiltersToTypeSelection(normalized);
  const next = Array.isArray(nextSelected) ? nextSelected : [];
  if (next.length === 0) {
    return selectAllSharedFilters(normalized);
  }
  const added = next.find((value) => !currentSelected.includes(value));
  if (added === 'ath' || added === 'non-ath') {
    return toggleSharedAthFilter(normalized, added);
  }
  if (added === 'long-term' || added === 'short-term') {
    return toggleSharedTermFilter(normalized, added);
  }
  const removed = currentSelected.find((value) => !next.includes(value));
  if (removed === 'ath' || removed === 'non-ath') {
    return toggleSharedAthFilter(normalized, removed);
  }
  if (removed === 'long-term' || removed === 'short-term') {
    return toggleSharedTermFilter(normalized, removed);
  }
  return normalized;
}

export function getBreakoutYear(event) {
  if (isFiniteNumber(event?.breakoutYear)) {
    return event.breakoutYear;
  }
  if (typeof event?.breakoutDate === 'string') {
    const year = Number(event.breakoutDate.slice(0, 4));
    return Number.isFinite(year) ? year : null;
  }
  return null;
}

export function getDistinctBreakoutYears(breakouts) {
  const years = new Set();
  for (const event of breakouts || []) {
    const year = getBreakoutYear(event);
    if (year !== null) {
      years.add(year);
    }
  }
  return [...years].sort((left, right) => right - left);
}

export function getMaxWeeksToBreak(breakouts) {
  let max = 0;
  for (const event of breakouts || []) {
    if (isFiniteNumber(event?.weeksToBreak) && event.weeksToBreak > max) {
      max = event.weeksToBreak;
    }
  }
  return max;
}

export function isCustomRangeActive(range) {
  return Boolean(range && (range.start || range.end));
}

export function isValidCustomRange(range) {
  if (!range?.start || !range?.end) {
    return true;
  }
  return String(range.start) <= String(range.end);
}

function passesThreshold(value, minimum) {
  if (!minimum || minimum <= 0) {
    return true;
  }
  return isFiniteNumber(value) && value >= minimum;
}

function matchesQualityFilter(value, filter) {
  const wanted = normalizeQualitySelection(filter);
  if (wanted === 'all') return true;
  if (wanted === 'strong') return value === 'Strong';
  if (wanted === 'non-strong') return value !== 'Strong';
  return true;
}

function matchesFollowUpQuality(event, fieldBase, filter) {
  const wanted = normalizeQualitySelection(filter);
  if (wanted === 'all') return true;
  // Match against either case1 or case2 when present (Option 2); fall back to primary.
  const c1 = event?.[`followUpCase1${fieldBase}`];
  const c2 = event?.[`followUpCase2${fieldBase}`];
  const hasCaseFields = c1 != null || c2 != null || event?.followUpCase1Date != null || event?.followUpCase2Date != null;
  if (hasCaseFields) {
    if (wanted === 'strong') return c1 === 'Strong' || c2 === 'Strong';
    // non-strong: at least one recorded follow-up exists and none of the recorded ones is Strong? 
    // Simpler: match primary semantics unless both missing; treat as "any recorded non-strong".
    const vals = [c1, c2].filter((v) => v != null);
    if (vals.length === 0) return event?.[`followUp${fieldBase}`] !== 'Strong';
    return vals.some((v) => v !== 'Strong');
  }
  return matchesQualityFilter(event?.[`followUp${fieldBase}`], wanted);
}


export function filterBreakouts(breakouts, filters = {}) {
  const events = Array.isArray(breakouts) ? breakouts : [];
  const minWeeks = isFiniteNumber(filters.minWeeks) ? filters.minWeeks : 1;
  const minFundamentals = isFiniteNumber(filters.minFundamentals) ? filters.minFundamentals : 0;
  const minMomentum = isFiniteNumber(filters.minMomentum) ? filters.minMomentum : 0;
  const athFilter = filters.athFilter || 'all';
  const termFilter = filters.termFilter || 'all';
  const breakoutCandleQuality = filters.breakoutCandleQuality || 'all';
  const breakoutVolumeQuality = filters.breakoutVolumeQuality || 'all';
  const followUpCandleQuality = filters.followUpCandleQuality || 'all';
  const followUpVolumeQuality = filters.followUpVolumeQuality || 'all';
  const range = filters.dateRange || { start: '', end: '' };
  const customRange = isCustomRangeActive(range);
  if (customRange && !isValidCustomRange(range)) {
    return [];
  }
  const selectedYears = new Set(
    (Array.isArray(filters.years) ? filters.years : [])
      .map((year) => Number(year))
      .filter(Number.isFinite),
  );

  return events.filter((event) => {
    if (!event) {
      return false;
    }
    if (minWeeks > 1 && (!isFiniteNumber(event.weeksToBreak) || event.weeksToBreak < minWeeks)) {
      return false;
    }
    if (!passesThreshold(event.fundamentalsScore, minFundamentals)) {
      return false;
    }
    if (!passesThreshold(event.momentumScore, minMomentum)) {
      return false;
    }
    if (!matchesAthFilter(event, athFilter)) {
      return false;
    }
    if (!matchesTermFilter(event, termFilter)) {
      return false;
    }
    if (!matchesQualityFilter(event.breakoutCandleStrength, breakoutCandleQuality)) {
      return false;
    }
    if (!matchesQualityFilter(event.breakoutVolumeStrength, breakoutVolumeQuality)) {
      return false;
    }
    if (!matchesFollowUpQuality(event, 'CandleStrength', followUpCandleQuality)) {
      return false;
    }
    if (!matchesFollowUpQuality(event, 'VolumeStrength', followUpVolumeQuality)) {
      return false;
    }

    if (customRange) {
      const date = event.breakoutDate || '';
      if (range.start && date < range.start) {
        return false;
      }
      if (range.end && date > range.end) {
        return false;
      }
      return true;
    }

    if (selectedYears.size > 0) {
      const year = getBreakoutYear(event);
      if (year === null || !selectedYears.has(year)) {
        return false;
      }
    }
    return true;
  });
}

export function summarizeBreakouts(events) {
  const list = Array.isArray(events) ? events : [];
  const returns = list.map((event) => event?.returnPct).filter(isFiniteNumber);
  const wins = returns.filter((value) => value > 0).length;
  const companies = new Set();
  let openCount = 0;
  let closedCount = 0;
  let athCount = 0;
  for (const event of list) {
    const companyKey = event?.screenerCompanyId ?? event?.companyCode ?? event?.companyName;
    if (companyKey != null) {
      companies.add(String(companyKey));
    }
    if (event?.status === 'OPEN') {
      openCount += 1;
    } else if (event?.status === 'CLOSED') {
      closedCount += 1;
    }
    if (event?.isAth === true) {
      athCount += 1;
    }
  }

  return {
    count: list.length,
    uniqueCompanies: companies.size,
    avgReturn: average(returns),
    winRate: returns.length > 0 ? (wins / returns.length) * 100 : null,
    wins,
    returnsCount: returns.length,
    openCount,
    closedCount,
    athCount,
  };
}

function comparePrimaryEvents(left, right) {
  const leftWeeks = isFiniteNumber(left?.weeksToBreak) ? left.weeksToBreak : -Infinity;
  const rightWeeks = isFiniteNumber(right?.weeksToBreak) ? right.weeksToBreak : -Infinity;
  if (rightWeeks !== leftWeeks) {
    return rightWeeks - leftWeeks;
  }
  const leftPeak = String(left?.peakDate || '');
  const rightPeak = String(right?.peakDate || '');
  if (leftPeak !== rightPeak) {
    return leftPeak.localeCompare(rightPeak);
  }
  return String(left?.eventId || '').localeCompare(String(right?.eventId || ''));
}

export function primaryBreakoutEvent(events) {
  const list = Array.isArray(events) ? events.filter(Boolean) : [];
  if (list.length === 0) {
    return null;
  }
  return [...list].sort(comparePrimaryEvents)[0];
}

export function filterStocks(stocks, search = '') {
  const list = Array.isArray(stocks) ? stocks.filter(Boolean) : [];
  const query = String(search || '').trim().toLowerCase();
  if (!query) {
    return list;
  }
  const tokens = query.split(/\s+/).filter(Boolean);
  return list.filter((stock) => {
    const haystack = [
      stock.companyName,
      stock.companyCode,
      stock.screenerCompanyId,
    ]
      .filter((value) => value != null && value !== '')
      .join(' ')
      .toLowerCase();
    return tokens.every((token) => haystack.includes(token));
  });
}

export function buildStockLookup(stocks) {
  const lookup = new Map();
  for (const stock of stocks || []) {
    if (!stock) {
      continue;
    }
    if (stock.screenerCompanyId != null) {
      lookup.set(`id:${stock.screenerCompanyId}`, stock);
    }
    if (stock.companyCode) {
      lookup.set(`code:${String(stock.companyCode).trim().toUpperCase()}`, stock);
    }
  }
  return lookup;
}

export function findStockForBreakout(event, lookup) {
  if (!event || !lookup) {
    return null;
  }
  if (event.screenerCompanyId != null) {
    const byId = lookup.get(`id:${event.screenerCompanyId}`);
    if (byId) {
      return byId;
    }
  }
  if (event.companyCode) {
    const byCode = lookup.get(`code:${String(event.companyCode).trim().toUpperCase()}`);
    if (byCode) {
      return byCode;
    }
  }
  return null;
}

function normalizeWeeklyDates(weeklyDates) {
  const unique = new Set();
  for (const value of weeklyDates || []) {
    if (typeof value === 'string' && value.trim()) {
      unique.add(value.trim());
    }
  }
  return [...unique].sort((left, right) => left.localeCompare(right));
}

export function getRecentWeeks(weeklyDates, count = 12) {
  const dates = normalizeWeeklyDates(weeklyDates);
  const safeCount = Math.max(0, Math.floor(count));
  if (safeCount === 0) {
    return [];
  }
  return dates.slice(-safeCount);
}

export function getEarlierWeeks(weeklyDates, count = 12) {
  const dates = normalizeWeeklyDates(weeklyDates);
  const safeCount = Math.max(0, Math.floor(count));
  const earlier = safeCount === 0 ? dates : dates.slice(0, Math.max(0, dates.length - safeCount));
  return earlier.reverse();
}

export function groupBreakoutsByWeek(breakouts) {
  const grouped = {};
  for (const event of breakouts || []) {
    if (!event || typeof event.breakoutDate !== 'string' || !event.breakoutDate) {
      continue;
    }
    if (!grouped[event.breakoutDate]) {
      grouped[event.breakoutDate] = [];
    }
    grouped[event.breakoutDate].push(event);
  }
  return grouped;
}

function matchesAthFilter(event, athFilter) {
  if (athFilter === 'ath') {
    return event?.isAth === true;
  }
  if (athFilter === 'non-ath') {
    return event?.isAth !== true;
  }
  return true;
}

function matchesTermFilter(event, termFilter) {
  if (termFilter === 'long-term') {
    return event?.isLongTerm === true;
  }
  if (termFilter === 'short-term') {
    return event?.isLongTerm !== true;
  }
  return true;
}

export function buildWeekRows(stocks, breakouts, options = {}) {
  const {
    week = '',
    longTermOnly = true,
    termFilter = longTermOnly ? 'long-term' : 'all',
    athFilter = 'all',
    search = '',
  } = options;
  if (!week) {
    return [];
  }

  const grouped = groupBreakoutsByWeek(breakouts);
  const weekEvents = grouped[week] || [];
  if (weekEvents.length === 0) {
    return [];
  }

  const lookup = buildStockLookup(stocks);
  const query = String(search || '').trim().toLowerCase();
  const rowsByStock = new Map();

  for (const event of weekEvents) {
    const matchedStock = findStockForBreakout(event, lookup);
    const stock = matchedStock || {
      id: `stock:${event.screenerCompanyId ?? event.companyCode ?? event.eventId}`,
      screenerCompanyId: event.screenerCompanyId,
      companyCode: event.companyCode,
      companyName: event.companyName,
      marketCap: event.marketCap,
    };
    const key = stock.id ?? stock.screenerCompanyId ?? stock.companyCode;
    if (!rowsByStock.has(key)) {
      rowsByStock.set(key, {
        id: key,
        stock,
        allEvents: [],
        events: [],
      });
    }
    const entry = rowsByStock.get(key);
    entry.allEvents.push(event);
    if (!matchesTermFilter(event, termFilter)) {
      continue;
    }
    if (!matchesAthFilter(event, athFilter)) {
      continue;
    }
    entry.events.push(event);
  }

  const rows = [];
  for (const entry of rowsByStock.values()) {
    if (entry.events.length === 0) {
      continue;
    }
    const { stock } = entry;
    if (query) {
      const haystack = `${stock.companyName || ''} ${stock.companyCode || ''} ${stock.screenerCompanyId || ''}`.toLowerCase();
      if (!haystack.includes(query)) {
        continue;
      }
    }
    const primaryEvent = primaryBreakoutEvent(entry.events);
    const hasLongTerm = entry.allEvents.some((event) => event.isLongTerm === true);
    rows.push({
      ...entry,
      primaryEvent,
      hasLongTerm,
      isLongTermThisWeek: hasLongTerm,
    });
  }
  return rows;
}

export function buildThisWeekRows(stocks, options = {}) {
  const { longTermOnly = true, search = '' } = options;
  const query = String(search || '').trim().toLowerCase();
  const rows = [];

  for (const stock of stocks || []) {
    const allEvents = Array.isArray(stock?.thisWeekBreakouts)
      ? stock.thisWeekBreakouts.filter(Boolean)
      : [];
    if (allEvents.length === 0) {
      continue;
    }
    const hasLongTerm = allEvents.some((event) => event.isLongTerm === true);
    if (longTermOnly && !hasLongTerm) {
      continue;
    }
    if (query) {
      const haystack = `${stock.companyName || ''} ${stock.companyCode || ''}`.toLowerCase();
      if (!haystack.includes(query)) {
        continue;
      }
    }
    const events = longTermOnly
      ? allEvents.filter((event) => event.isLongTerm === true)
      : allEvents;
    const primaryEvent = primaryBreakoutEvent(events);
    rows.push({
      id: stock.id ?? stock.screenerCompanyId ?? stock.companyCode,
      stock,
      events,
      allEvents,
      primaryEvent,
      hasLongTerm,
      isLongTermThisWeek: Boolean(stock.isLongTermBreakoutThisWeek) || hasLongTerm,
    });
  }
  return rows;
}
