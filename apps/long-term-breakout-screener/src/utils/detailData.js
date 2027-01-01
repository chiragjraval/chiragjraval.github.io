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
      if (column === 'date' || column === 'weekStartDate') {
        parsed[column] = value == null ? null : String(value);
      } else if (column === 'supertrendDirection') {
        const direction = value == null ? '' : String(value).trim();
        parsed[column] = direction ? direction.toUpperCase() : null;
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

export function parseDaily(daily) {
  return parseColumnar(daily?.daily);
}

export function parseQuarterly(detail) {
  return parseColumnar(detail?.quarterly);
}

export function buildChartData(detail, dailyDocument = null) {
  const weekly = parseWeekly(detail);
  const daily = parseDaily(dailyDocument);
  const quarterly = parseQuarterly(detail);
  const weeklyDates = weekly.map((row) => row.date).filter(Boolean);
  const dailyDates = daily.map((row) => row.date).filter(Boolean);
  const quarterlyDates = quarterly.map((row) => row.date).filter(Boolean);
  return {
    entity: detail?.entity || {},
    asOfWeek: detail?.asOfWeek || weeklyDates[weeklyDates.length - 1] || null,
    weekly,
    daily,
    quarterly,
    weeklyDates,
    dailyDates,
    quarterlyDates,
    peaks: Array.isArray(detail?.peaks) ? detail.peaks : [],
    breakouts: Array.isArray(detail?.breakouts) ? detail.breakouts : [],
  };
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
