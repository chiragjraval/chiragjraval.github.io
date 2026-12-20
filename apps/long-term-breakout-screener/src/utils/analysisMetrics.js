function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

function normalizeYear(value) {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  const year = Number(value);
  return Number.isFinite(year) ? Math.trunc(year) : null;
}

function getEventYear(event) {
  const explicit = normalizeYear(event?.breakoutYear);
  if (explicit !== null) {
    return explicit;
  }
  const match = /^(\d{4})/.exec(String(event?.breakoutDate || ''));
  return match ? Number(match[1]) : null;
}

function normalizeYearDomain(yearDomain) {
  const values = Array.isArray(yearDomain) ? yearDomain : [];
  return Array.from(new Set(values.map(normalizeYear).filter((year) => year !== null)))
    .sort((a, b) => a - b);
}

function normalizeWeeklyDates(weeklyDates) {
  const values = Array.isArray(weeklyDates) ? weeklyDates : [];
  return Array.from(new Set(
    values.filter((date) => typeof date === 'string' && date.length >= 10),
  )).sort();
}

function getCompanyKey(event, index) {
  if (event?.screenerCompanyId != null) {
    return `id:${event.screenerCompanyId}`;
  }
  if (event?.companyCode) {
    return `code:${event.companyCode}`;
  }
  if (event?.companyName) {
    return `name:${event.companyName}`;
  }
  if (event?.eventId != null) {
    return `event:${event.eventId}`;
  }
  return `index:${index}`;
}

function analysisFilterState(filters = {}) {
  const range = filters?.dateRange || {};
  const customRangeActive = Boolean(range.start || range.end);
  const selectedYears = new Set(
    (Array.isArray(filters?.years) ? filters.years : [])
      .map(normalizeYear)
      .filter((year) => year !== null),
  );
  return {
    customRangeActive,
    range,
    selectedYears,
  };
}

export function yearCenterDate(year) {
  const normalized = normalizeYear(year);
  if (normalized === null) {
    return null;
  }
  return `${String(normalized).padStart(4, '0')}-07-01`;
}

export function buildYearDomain(events) {
  const years = new Set();
  for (const event of Array.isArray(events) ? events : []) {
    const year = getEventYear(event);
    if (year !== null) {
      years.add(year);
    }
  }
  return Array.from(years).sort((a, b) => a - b);
}

export function getAnalysisYearDomain(events, filters = {}) {
  const baseYears = buildYearDomain(events);
  const { customRangeActive, range, selectedYears } = analysisFilterState(filters);
  if (customRangeActive) {
    if (range.start && range.end && String(range.start) > String(range.end)) {
      return [];
    }
    const startYear = range.start ? normalizeYear(String(range.start).slice(0, 4)) : null;
    const endYear = range.end ? normalizeYear(String(range.end).slice(0, 4)) : null;
    return baseYears.filter((year) => (
      (startYear === null || year >= startYear)
      && (endYear === null || year <= endYear)
    ));
  }
  if (selectedYears.size > 0) {
    return baseYears.filter((year) => selectedYears.has(year));
  }
  return baseYears;
}

export function filterAnalysisWeeklyDates(weeklyDates, filters = {}) {
  const dates = normalizeWeeklyDates(weeklyDates);
  const { customRangeActive, range, selectedYears } = analysisFilterState(filters);
  if (customRangeActive) {
    if (range.start && range.end && String(range.start) > String(range.end)) {
      return [];
    }
    return dates.filter((date) => (
      (!range.start || date >= range.start)
      && (!range.end || date <= range.end)
    ));
  }
  if (selectedYears.size > 0) {
    return dates.filter((date) => selectedYears.has(Number(date.slice(0, 4))));
  }
  return dates;
}

export function buildAlignedAnalysisTimeDomain(weeklyDates, yearDomain) {
  const centers = normalizeYearDomain(yearDomain)
    .map(yearCenterDate)
    .filter(Boolean);
  const dates = Array.from(new Set([
    ...normalizeWeeklyDates(weeklyDates),
    ...centers,
  ])).sort();
  return {
    dates,
    domain: dates.length > 0 ? [dates[0], dates[dates.length - 1]] : [null, null],
  };
}

export function buildYearlyBreakoutMetrics(events, yearDomain) {
  const domain = normalizeYearDomain(yearDomain);
  const buckets = new Map(domain.map((year) => [year, {
    year,
    date: yearCenterDate(year),
    total: 0,
    athCount: 0,
    nonAthCount: 0,
    openCount: 0,
    closedCount: 0,
    wins: 0,
    returnsCount: 0,
    returns: [],
    companies: new Set(),
  }]));

  for (const event of Array.isArray(events) ? events : []) {
    if (!event) {
      continue;
    }
    const year = getEventYear(event);
    const bucket = buckets.get(year);
    if (!bucket) {
      continue;
    }
    bucket.total += 1;
    if (event.isAth) {
      bucket.athCount += 1;
    } else {
      bucket.nonAthCount += 1;
    }
    if (event.status === 'OPEN') {
      bucket.openCount += 1;
    } else {
      bucket.closedCount += 1;
    }
    if (isFiniteNumber(event.returnPct)) {
      bucket.returns.push(event.returnPct);
      bucket.returnsCount += 1;
      if (event.returnPct > 0) {
        bucket.wins += 1;
      }
    }
    bucket.companies.add(getCompanyKey(event, bucket.total));
  }

  return domain.map((year) => {
    const bucket = buckets.get(year);
    const avgReturn = bucket.returnsCount > 0
      ? bucket.returns.reduce((sum, value) => sum + value, 0) / bucket.returnsCount
      : null;
    return {
      year: bucket.year,
      date: bucket.date,
      total: bucket.total,
      athCount: bucket.athCount,
      nonAthCount: bucket.nonAthCount,
      athShare: bucket.total > 0 ? (bucket.athCount / bucket.total) * 100 : 0,
      openCount: bucket.openCount,
      closedCount: bucket.closedCount,
      wins: bucket.wins,
      returnsCount: bucket.returnsCount,
      avgReturn,
      winRate: bucket.returnsCount > 0 ? (bucket.wins / bucket.returnsCount) * 100 : null,
      uniqueCompanies: bucket.companies.size,
    };
  });
}

export function buildBenchmarkYearlyReturns(weeklyRows, yearDomain) {
  const rows = (Array.isArray(weeklyRows) ? weeklyRows : [])
    .filter((row) => row?.date && isFiniteNumber(row.price))
    .slice()
    .sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const lastCloseByYear = new Map();
  for (const row of rows) {
    const year = normalizeYear(String(row.date).slice(0, 4));
    if (year !== null) {
      lastCloseByYear.set(year, row.price);
    }
  }

  return normalizeYearDomain(yearDomain).map((year) => {
    const close = lastCloseByYear.get(year);
    const baseClose = lastCloseByYear.get(year - 1);
    const rawReturn = isFiniteNumber(close) && isFiniteNumber(baseClose) && baseClose !== 0
      ? ((close / baseClose) - 1) * 100
      : null;
    const returnPct = rawReturn === null ? null : Number(rawReturn.toFixed(10));
    return {
      year,
      date: yearCenterDate(year),
      returnPct,
      close: isFiniteNumber(close) ? close : null,
      baseClose: isFiniteNumber(baseClose) ? baseClose : null,
    };
  });
}

export function buildWeeklyOpenTradeSeries(events, weeklyDates) {
  const dates = normalizeWeeklyDates(weeklyDates);
  const latestDate = dates.length > 0 ? dates[dates.length - 1] : null;
  const records = (Array.isArray(events) ? events : [])
    .filter(Boolean)
    .map((event, index) => {
      const isOpen = event.status === 'OPEN';
      const exitDate = event.exitDate
        || (isOpen ? (latestDate || event.breakoutDate || '') : (event.breakoutDate || ''));
      return {
        breakoutDate: event.breakoutDate || '',
        effectiveExitDate: exitDate || '',
        explicitExitDate: event.exitDate || null,
        companyKey: getCompanyKey(event, index),
      };
    });

  let peakOpenCount = 0;
  let peakOpenDate = null;
  const weeks = dates.map((date) => {
    let openCount = 0;
    const companies = new Set();
    let newEntries = 0;
    let exits = 0;

    for (const record of records) {
      if (record.breakoutDate === date) {
        newEntries += 1;
      }
      if (record.explicitExitDate === date) {
        exits += 1;
      }
      if (
        record.breakoutDate
        && record.effectiveExitDate
        && record.breakoutDate <= date
        && date <= record.effectiveExitDate
      ) {
        openCount += 1;
        companies.add(record.companyKey);
      }
    }

    if (openCount > peakOpenCount) {
      peakOpenCount = openCount;
      peakOpenDate = date;
    }

    return {
      date,
      openCount,
      uniqueCompanies: companies.size,
      newEntries,
      exits,
    };
  });

  return {
    weeks,
    peakOpenCount,
    peakOpenDate,
    currentOpenCount: weeks.length > 0 ? weeks[weeks.length - 1].openCount : 0,
    latestDate,
  };
}

export function findBenchmarkIndexSummary(summary) {
  const benchmarkId = summary?.benchmark?.id;
  if (!benchmarkId || !Array.isArray(summary?.indices)) {
    return null;
  }
  return summary.indices.find((index) => (
    index?.id === benchmarkId || index?.indexId === benchmarkId
  )) || null;
}
