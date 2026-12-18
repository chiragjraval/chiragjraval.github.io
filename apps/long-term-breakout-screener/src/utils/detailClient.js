import { createDataClient } from '../../../common-screener-components/src/data/createDataClient.js';

export function validateSummary(payload) {
  if (!payload || payload.schemaVersion !== 2) {
    throw new Error('Unsupported summary.json schema version');
  }
  if (
    !payload.asOfWeek
    || !Array.isArray(payload.weeklyDates)
    || !Array.isArray(payload.stocks)
    || !Array.isArray(payload.indices)
  ) {
    throw new Error('summary.json has an unsupported shape');
  }
  return payload;
}

export function validateBreakouts(payload) {
  if (!payload || payload.schemaVersion !== 2) {
    throw new Error('Unsupported breakouts.json schema version');
  }
  if (!Array.isArray(payload.breakouts)) {
    throw new Error('breakouts.json has an unsupported shape');
  }
  return payload;
}

export function validateDetail(payload) {
  if (!payload || payload.schemaVersion !== 2) {
    throw new Error('Unsupported detail schema version');
  }
  if (!payload.entity || typeof payload.entity !== 'object') {
    throw new Error('Detail file is missing an entity');
  }
  const weekly = payload.weekly;
  const weeklyColumns = Array.isArray(weekly?.columns) ? weekly.columns : [];
  const hasRequiredWeeklyColumns =
    weeklyColumns.includes('date') && weeklyColumns.includes('price');
  const hasRetiredWeeklyColumns =
    weeklyColumns.includes('supertrend') || weeklyColumns.includes('trend');
  if (
    !weekly
    || !Array.isArray(weekly.columns)
    || !Array.isArray(weekly.rows)
    || !hasRequiredWeeklyColumns
    || hasRetiredWeeklyColumns
  ) {
    throw new Error('Detail file is missing weekly columns/rows');
  }
  if (payload.quarterly != null) {
    const quarterly = payload.quarterly;
    if (
      !Array.isArray(quarterly.columns)
      || !Array.isArray(quarterly.rows)
      || !quarterly.columns.includes('date')
    ) {
      throw new Error('Detail file has an unsupported quarterly shape');
    }
  }
  return payload;
}

export function createLtbDataClient(baseUrl, options = {}) {
  const client = createDataClient({
    baseUrl,
    fetchImplementation: options.fetchImplementation || fetch,
    validators: {
      summary: validateSummary,
      breakouts: validateBreakouts,
      detail: validateDetail,
    },
  });
  const detailCache = new Map();

  async function loadDetail(detailFile, requestOptions = {}) {
    if (!detailFile) {
      throw new Error('A detailFile path is required');
    }
    if (detailCache.has(detailFile)) {
      return detailCache.get(detailFile);
    }
    const data = await client.loadDetail(detailFile, {
      signal: requestOptions.signal,
      cache: false,
      validate: validateDetail,
    });
    detailCache.set(detailFile, data);
    return data;
  }

  return {
    baseUrl,
    loadSummary(requestOptions = {}) {
      return client.loadSummary(requestOptions);
    },
    loadBreakouts(requestOptions = {}) {
      return client.loadBreakouts(requestOptions);
    },
    loadDetail,
    peekDetail(detailFile) {
      return detailFile ? detailCache.get(detailFile) || null : null;
    },
    clearDetailCache() {
      detailCache.clear();
    },
  };
}
