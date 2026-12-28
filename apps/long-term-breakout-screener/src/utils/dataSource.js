export const LTB_DATA_SOURCE_STORAGE_KEY = 'fdl.ltb.dataSource';
export const LTB_DEFAULT_DATA_SOURCE = 'yfinance';
export const LTB_DATA_SOURCE_IDS = Object.freeze(['yfinance', 'screener']);

export const LTB_DATA_HELP_ITEMS = Object.freeze([
  Object.freeze({
    id: 'sources',
    title: 'Data sources',
    body: 'YFinance (OHLC) is the default source, built from yfinance daily OHLCV and weekly prices. The canonical strategy dataset path (/data/long-term-breakout-screener/prod/) is retained as the alternate source during migration and will carry the promoted Python strategy output after cutover. Indices remain Screener-sourced in both views.',
  }),
  Object.freeze({
    id: 'adjustments',
    title: 'Price adjustments',
    body: 'YFinance stocks use yfinance Close with auto_adjust=False: splits and demergers are reflected, but dividends are not adjusted. Price, momentum, and breakout values may differ from Screener because the price sources and adjustment conventions differ.',
  }),
  Object.freeze({
    id: 'overrides',
    title: 'Demerger and corporate-action overrides',
    body: 'Known corporate actions that yfinance does not adjust correctly can be corrected in corporate-action-overrides.json with audited factors. No override is seeded for Reliance July 2023 because yfinance already reflects that demerger.',
  }),
  Object.freeze({
    id: 'mapping-retry',
    title: 'Symbol mapping and retries',
    body: 'Unmapped or failed stocks are skipped without blocking the dataset. When the YFinance mapping failure rate is above zero, a warning shows failed and retryable counts. Fix entries offline in yfinance-symbol-map.json and rerun with --retry-failed (or the retry_failed workflow option); mapping status updates are committed automatically.',
  }),
]);

export function normalizeDataSourceId(value) {
  return LTB_DATA_SOURCE_IDS.includes(value) ? value : LTB_DEFAULT_DATA_SOURCE;
}

function defaultStorage() {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function readDataSource(storage = defaultStorage()) {
  if (!storage || typeof storage.getItem !== 'function') {
    return LTB_DEFAULT_DATA_SOURCE;
  }
  try {
    return normalizeDataSourceId(storage.getItem(LTB_DATA_SOURCE_STORAGE_KEY));
  } catch {
    return LTB_DEFAULT_DATA_SOURCE;
  }
}

export function writeDataSource(sourceId, storage = defaultStorage()) {
  const normalized = normalizeDataSourceId(sourceId);
  if (!storage || typeof storage.setItem !== 'function') {
    return normalized;
  }
  try {
    storage.setItem(LTB_DATA_SOURCE_STORAGE_KEY, normalized);
  } catch {
    // Ignore unavailable storage (private mode, blocked storage, etc.).
  }
  return normalized;
}

function normalizeBaseUrl(value) {
  const raw = String(value ?? '').trim();
  if (!raw) {
    return '';
  }
  return raw.replace(/\/?$/, '/');
}

function parseBooleanFlag(value, fallback = false) {
  if (value == null || String(value).trim() === '') {
    return fallback;
  }
  const normalized = String(value).trim().toLowerCase();
  if (['true', '1', 'yes', 'on'].includes(normalized)) {
    return true;
  }
  if (['false', '0', 'no', 'off'].includes(normalized)) {
    return false;
  }
  return fallback;
}

export function resolveLtbDataSources({ env = {}, isDev = false, baseUrl = '/' } = {}) {
  const devBase = normalizeBaseUrl(baseUrl || '/');
  const defaultScreener = isDev
    ? `${devBase}ltb-data/test/`
    : '/data/long-term-breakout-screener/prod/';
  const defaultYfinance = isDev
    ? `${devBase}ltb-data/yfinance/test/`
    : '/data/long-term-breakout-screener/yfinance/prod/';

  return {
    yfinance: {
      id: 'yfinance',
      label: 'YFinance (OHLC)',
      baseUrl: normalizeBaseUrl(env.VITE_LTB_YFINANCE_DATA_BASE_URL) || defaultYfinance,
    },
    screener: {
      id: 'screener',
      label: 'Screener',
      baseUrl: normalizeBaseUrl(env.VITE_LTB_DATA_BASE_URL) || defaultScreener,
    },
  };
}

export function resolveShowSourceToggle({ env = {}, isDev = false } = {}) {
  // Local development exposes the toggle by default; production keeps it hidden
  // until the deployment explicitly enables it.
  return parseBooleanFlag(env.VITE_LTB_SHOW_SOURCE_TOGGLE, isDev);
}

function finiteOrNull(value) {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === 'string' && value.trim() !== '') {
    const numeric = Number(value);
    if (Number.isFinite(numeric)) {
      return numeric;
    }
  }
  return null;
}

export function getMappingFailureNotice(summary, sourceId = LTB_DEFAULT_DATA_SOURCE) {
  if (normalizeDataSourceId(sourceId) !== 'yfinance') {
    return null;
  }
  const mapping = summary?.dataQuality?.mapping;
  if (!mapping || typeof mapping !== 'object') {
    return null;
  }
  const failureRate = finiteOrNull(mapping.failureRate);
  if (failureRate == null || failureRate <= 0) {
    return null;
  }

  const failed = finiteOrNull(mapping.failed);
  const total = finiteOrNull(mapping.total);
  const retryable = finiteOrNull(mapping.lastRetryableCount);
  const percent = `${(failureRate * 100).toFixed(1)}%`;
  const counts = failed != null && total != null ? `${failed} / ${total}` : null;
  const message = counts
    ? `YFinance mapping failures: ${counts} (${percent}) — offline fix needed`
    : `YFinance mapping failures: ${percent} — offline fix needed`;

  const detailParts = [];
  if (failed != null && total != null) {
    detailParts.push(`${failed} of ${total} mappings failed`);
  }
  if (retryable != null) {
    detailParts.push(`${retryable} retryable`);
  }
  if (summary?.generatedAt) {
    detailParts.push(`dataset refreshed ${summary.generatedAt}`);
  }

  return {
    failed,
    total,
    retryable,
    failureRate,
    percent,
    message,
    detail: detailParts.join(' · '),
  };
}
