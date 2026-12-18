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
    minWeeks: 50,
    minFundamentals: 0,
    minMomentum: 0,
    ...rest,
    dateRange: {
      start: '',
      end: '',
      ...(dateRange || {}),
    },
  };
}

export const DEFAULT_FILTERS = createDefaultFilters();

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

export function filterBreakouts(breakouts, filters = {}) {
  const events = Array.isArray(breakouts) ? breakouts : [];
  const minWeeks = isFiniteNumber(filters.minWeeks) ? filters.minWeeks : 50;
  const minFundamentals = isFiniteNumber(filters.minFundamentals) ? filters.minFundamentals : 0;
  const minMomentum = isFiniteNumber(filters.minMomentum) ? filters.minMomentum : 0;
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
    if (!isFiniteNumber(event.weeksToBreak) || event.weeksToBreak < minWeeks) {
      return false;
    }
    if (!passesThreshold(event.fundamentalsScore, minFundamentals)) {
      return false;
    }
    if (!passesThreshold(event.momentumScore, minMomentum)) {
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
  const cagrs = list.map((event) => event?.cagrPct).filter(isFiniteNumber);
  const wins = returns.filter((value) => value > 0).length;
  const companies = new Set();
  let openCount = 0;
  let closedCount = 0;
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
  }

  return {
    count: list.length,
    uniqueCompanies: companies.size,
    avgReturn: average(returns),
    avgCagr: average(cagrs),
    winRate: returns.length > 0 ? (wins / returns.length) * 100 : null,
    wins,
    returnsCount: returns.length,
    openCount,
    closedCount,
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
