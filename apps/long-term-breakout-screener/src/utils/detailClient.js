import { createDataClient } from '../../../common-screener-components/src/data/createDataClient.js';

const SUPPORTED_SCHEMA_VERSIONS = new Set([3, 4]);

function hasSupportedSchema(payload) {
  return Boolean(payload) && SUPPORTED_SCHEMA_VERSIONS.has(payload.schemaVersion);
}

export function validateSummary(payload) {
  if (!hasSupportedSchema(payload)) {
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
  if (!hasSupportedSchema(payload)) {
    throw new Error('Unsupported breakouts.json schema version');
  }
  if (!Array.isArray(payload.breakouts)) {
    throw new Error('breakouts.json has an unsupported shape');
  }
  return payload;
}

export function validateDetail(payload) {
  if (!hasSupportedSchema(payload)) {
    throw new Error('Unsupported detail schema version');
  }
  if (!payload.entity || typeof payload.entity !== 'object') {
    throw new Error('Detail file is missing an entity');
  }
  const weekly = payload.weekly;
  const weeklyColumns = Array.isArray(weekly?.columns) ? weekly.columns : [];
  const hasRequiredWeeklyColumns =
    weeklyColumns.includes('date') && weeklyColumns.includes('price');
  if (
    !weekly
    || !Array.isArray(weekly.columns)
    || !Array.isArray(weekly.rows)
    || !hasRequiredWeeklyColumns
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

export function validateDaily(payload) {
  if (!hasSupportedSchema(payload)) {
    throw new Error('Unsupported daily schema version');
  }
  const daily = payload.daily;
  const dailyColumns = Array.isArray(daily?.columns) ? daily.columns : [];
  const requiredColumns = ['date', 'open', 'high', 'low', 'close'];
  if (
    !daily
    || !Array.isArray(daily.columns)
    || !Array.isArray(daily.rows)
    || !requiredColumns.every((column) => dailyColumns.includes(column))
  ) {
    throw new Error('Daily file is missing daily columns/rows');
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
  const dailyCache = new Map();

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

  async function loadDaily(dailyFile, requestOptions = {}) {
    if (!dailyFile) {
      throw new Error('A dailyFile path is required');
    }
    if (dailyCache.has(dailyFile)) {
      return dailyCache.get(dailyFile);
    }
    const data = await client.loadJson(dailyFile, {
      signal: requestOptions.signal,
      cache: false,
      validate: validateDaily,
    });
    dailyCache.set(dailyFile, data);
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
    loadDaily,
    peekDetail(detailFile) {
      return detailFile ? detailCache.get(detailFile) || null : null;
    },
    peekDaily(dailyFile) {
      return dailyFile ? dailyCache.get(dailyFile) || null : null;
    },
    clearDetailCache() {
      detailCache.clear();
      dailyCache.clear();
    },
  };
}
