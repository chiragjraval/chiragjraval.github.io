export const LTB_CHART_DURATION_STORAGE_KEY = 'fdl.ltb.chartDuration';
export const LTB_CHART_STYLE_STORAGE_KEY = 'fdl.ltb.chartStyle';
export const LTB_CHART_INDICATORS_STORAGE_KEY = 'fdl.ltb.chartIndicators';

export const LTB_CHART_DURATIONS = Object.freeze(['weekly', 'daily']);
export const LTB_CHART_STYLES = Object.freeze([
  'simpleCandles',
  'volumeCandles',
  'closeLine',
]);
export const LTB_INDICATOR_KEYS = Object.freeze([
  'supertrend',
  'ema50High',
  'ema50Close',
  'ema50Low',
]);

export const LTB_CHART_STYLE_OPTIONS = Object.freeze([
  Object.freeze({ id: 'simpleCandles', label: 'Simple candles' }),
  Object.freeze({ id: 'volumeCandles', label: 'Volume candles' }),
  Object.freeze({ id: 'closeLine', label: 'Close line' }),
]);

export const LTB_INDICATOR_OPTIONS = Object.freeze([
  Object.freeze({ id: 'supertrend', label: 'Supertrend' }),
  Object.freeze({ id: 'ema50High', label: 'EMA 50 high' }),
  Object.freeze({ id: 'ema50Close', label: 'EMA 50 close' }),
  Object.freeze({ id: 'ema50Low', label: 'EMA 50 low' }),
]);

export const DEFAULT_INDICATOR_VISIBILITY = Object.freeze({
  supertrend: true,
  ema50High: true,
  ema50Close: true,
  ema50Low: true,
});

export const DEFAULT_CHART_PREFERENCES = Object.freeze({
  duration: 'weekly',
  chartStyle: 'volumeCandles',
  indicatorVisibility: DEFAULT_INDICATOR_VISIBILITY,
});

function resolveStorage(storage) {
  if (storage) {
    return storage;
  }
  try {
    return typeof globalThis !== 'undefined' ? globalThis.localStorage : null;
  } catch {
    return null;
  }
}

function readItem(storage, key) {
  try {
    return storage?.getItem?.(key) ?? null;
  } catch {
    return null;
  }
}

function writeItem(storage, key, value) {
  try {
    storage?.setItem?.(key, value);
    return true;
  } catch {
    return false;
  }
}

function normalizeDuration(value) {
  return LTB_CHART_DURATIONS.includes(value)
    ? value
    : DEFAULT_CHART_PREFERENCES.duration;
}

function normalizeChartStyle(value) {
  return LTB_CHART_STYLES.includes(value)
    ? value
    : DEFAULT_CHART_PREFERENCES.chartStyle;
}

export function normalizeIndicatorVisibility(value) {
  const next = {};
  for (const key of LTB_INDICATOR_KEYS) {
    next[key] = typeof value?.[key] === 'boolean'
      ? value[key]
      : DEFAULT_INDICATOR_VISIBILITY[key];
  }
  return next;
}

function parseIndicatorVisibility(raw) {
  if (!raw) {
    return { ...DEFAULT_INDICATOR_VISIBILITY };
  }
  try {
    return normalizeIndicatorVisibility(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_INDICATOR_VISIBILITY };
  }
}

export function readChartPreferences(storage) {
  const target = resolveStorage(storage);
  return {
    duration: normalizeDuration(readItem(target, LTB_CHART_DURATION_STORAGE_KEY)),
    chartStyle: normalizeChartStyle(readItem(target, LTB_CHART_STYLE_STORAGE_KEY)),
    indicatorVisibility: parseIndicatorVisibility(
      readItem(target, LTB_CHART_INDICATORS_STORAGE_KEY),
    ),
  };
}

export function writeChartPreferences(preferences, storage) {
  const target = resolveStorage(storage);
  const duration = normalizeDuration(preferences?.duration);
  const chartStyle = normalizeChartStyle(preferences?.chartStyle);
  const indicatorVisibility = normalizeIndicatorVisibility(
    preferences?.indicatorVisibility,
  );
  return {
    duration,
    chartStyle,
    indicatorVisibility,
    persisted: [
      writeItem(target, LTB_CHART_DURATION_STORAGE_KEY, duration),
      writeItem(target, LTB_CHART_STYLE_STORAGE_KEY, chartStyle),
      writeItem(
        target,
        LTB_CHART_INDICATORS_STORAGE_KEY,
        JSON.stringify(indicatorVisibility),
      ),
    ].every(Boolean),
  };
}
