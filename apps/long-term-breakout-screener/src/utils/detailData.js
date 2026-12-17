function toNullableNumber(value) {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  const numeric = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(numeric) ? numeric : null;
}

function parseColumnar(columnar) {
  const columns = Array.isArray(columnar?.columns) ? columnar.columns : [];
  const rows = Array.isArray(columnar?.rows) ? columnar.rows : [];
  return rows.map((row) => {
    const parsed = {};
    columns.forEach((column, index) => {
      const value = row?.[index];
      if (column === 'date') {
        parsed.date = value == null ? null : String(value);
      } else {
        parsed[column] = toNullableNumber(value);
      }
    });
    return parsed;
  });
}

export function parseWeekly(detail) {
  return parseColumnar(detail?.weekly);
}

export function parseQuarterly(detail) {
  return parseColumnar(detail?.quarterly);
}

export function buildChartData(detail) {
  const weekly = parseWeekly(detail);
  const quarterly = parseQuarterly(detail);
  const weeklyDates = weekly.map((row) => row.date).filter(Boolean);
  const quarterlyDates = quarterly.map((row) => row.date).filter(Boolean);
  return {
    entity: detail?.entity || {},
    asOfWeek: detail?.asOfWeek || weeklyDates[weeklyDates.length - 1] || null,
    weekly,
    quarterly,
    weeklyDates,
    quarterlyDates,
    peaks: Array.isArray(detail?.peaks) ? detail.peaks : [],
    breakouts: Array.isArray(detail?.breakouts) ? detail.breakouts : [],
  };
}

export function buildTrendRuns(weekly) {
  const runs = [];
  let current = null;
  (weekly || []).forEach((row, index) => {
    if (!row || row.supertrend == null || row.trend == null) {
      current = null;
      return;
    }
    if (!current || current.trend !== row.trend) {
      const previous = weekly[index - 1];
      current = { trend: row.trend, rows: [] };
      if (previous && previous.supertrend != null && previous.trend != null) {
        current.rows.push(previous);
      }
      runs.push(current);
    }
    current.rows.push(row);
  });
  return runs;
}

export function buildBreakoutMatches(breakouts, activeDate) {
  if (!activeDate) {
    return [];
  }
  return (breakouts || []).filter((event) => (
    event
    && (
      event.breakoutDate === activeDate
      || (
        event.exitDate
        && event.breakoutDate
        && activeDate >= event.breakoutDate
        && activeDate <= event.exitDate
      )
    )
  ));
}
