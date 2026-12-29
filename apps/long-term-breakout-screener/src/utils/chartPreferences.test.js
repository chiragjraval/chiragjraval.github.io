import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_CHART_PREFERENCES,
  DEFAULT_INDICATOR_VISIBILITY,
  LTB_CHART_DURATION_STORAGE_KEY,
  LTB_CHART_INDICATORS_STORAGE_KEY,
  LTB_CHART_STYLE_STORAGE_KEY,
  normalizeIndicatorVisibility,
  readChartPreferences,
  writeChartPreferences,
} from './chartPreferences.js';

function createStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    values,
    getItem(key) {
      return values.has(key) ? values.get(key) : null;
    },
    setItem(key, value) {
      values.set(key, String(value));
    },
  };
}

test('chart preferences default to weekly, simple candles, and all indicators visible', () => {
  const read = readChartPreferences(createStorage());
  assert.deepEqual(read, {
    duration: 'weekly',
    chartStyle: 'simpleCandles',
    indicatorVisibility: {
      supertrend: true,
      ema50High: true,
      ema50Close: true,
      ema50Low: true,
    },
  });
  assert.equal(DEFAULT_CHART_PREFERENCES.duration, 'weekly');
  assert.equal(DEFAULT_CHART_PREFERENCES.chartStyle, 'simpleCandles');
  assert.deepEqual(DEFAULT_INDICATOR_VISIBILITY, read.indicatorVisibility);
});

test('chart duration preference reads, writes, and normalizes persisted values', () => {
  const storage = createStorage();
  const written = writeChartPreferences({ duration: 'daily' }, storage);
  assert.equal(written.duration, 'daily');
  assert.equal(written.persisted, true);
  assert.equal(storage.values.get(LTB_CHART_DURATION_STORAGE_KEY), 'daily');
  assert.equal(readChartPreferences(storage).duration, 'daily');

  const weekly = writeChartPreferences({ duration: 'weekly' }, storage);
  assert.equal(weekly.duration, 'weekly');
  assert.equal(readChartPreferences(storage).duration, 'weekly');

  storage.values.set(LTB_CHART_DURATION_STORAGE_KEY, 'monthly');
  assert.equal(readChartPreferences(storage).duration, 'weekly');
  assert.equal(
    writeChartPreferences({ duration: 'yearly' }, storage).duration,
    'weekly',
  );
});

test('chart style preference reads, writes, and normalizes persisted values', () => {
  const storage = createStorage();
  for (const style of ['simpleCandles', 'closeLine']) {
    const written = writeChartPreferences({ chartStyle: style }, storage);
    assert.equal(written.chartStyle, style);
    assert.equal(storage.values.get(LTB_CHART_STYLE_STORAGE_KEY), style);
    assert.equal(readChartPreferences(storage).chartStyle, style);
  }

  // Legacy/invalid values fall back to default (simpleCandles).
  storage.values.set(LTB_CHART_STYLE_STORAGE_KEY, 'volumeCandles');
  assert.equal(readChartPreferences(storage).chartStyle, 'simpleCandles');
  storage.values.set(LTB_CHART_STYLE_STORAGE_KEY, 'bars');
  assert.equal(readChartPreferences(storage).chartStyle, 'simpleCandles');
  assert.equal(
    writeChartPreferences({ chartStyle: 'area' }, storage).chartStyle,
    'simpleCandles',
  );
});

test('indicator visibility reads, writes, and normalizes persisted values', () => {
  const storage = createStorage();
  const granted = writeChartPreferences(
    {
      indicatorVisibility: {
        supertrend: false,
        ema50High: true,
        ema50Close: false,
        ema50Low: true,
        extraIndicator: false,
      },
    },
    storage,
  );
  assert.equal(granted.persisted, true);
  assert.deepEqual(granted.indicatorVisibility, {
    supertrend: false,
    ema50High: true,
    ema50Close: false,
    ema50Low: true,
  });
  assert.deepEqual(readChartPreferences(storage).indicatorVisibility, granted.indicatorVisibility);
  assert.deepEqual(
    JSON.parse(storage.values.get(LTB_CHART_INDICATORS_STORAGE_KEY)),
    granted.indicatorVisibility,
  );
  assert.deepEqual(
    normalizeIndicatorVisibility({ supertrend: 'no', ema50Low: false }),
    {
      supertrend: true,
      ema50High: true,
      ema50Close: true,
      ema50Low: false,
    },
  );
});

test('invalid preference storage falls back safely and reports write failures', () => {
  const storage = createStorage({
    [LTB_CHART_DURATION_STORAGE_KEY]: 'quarterly',
    [LTB_CHART_STYLE_STORAGE_KEY]: 'unknown',
    [LTB_CHART_INDICATORS_STORAGE_KEY]: '{not valid json',
  });
  assert.deepEqual(readChartPreferences(storage), {
    duration: 'weekly',
    chartStyle: 'simpleCandles',
    indicatorVisibility: { ...DEFAULT_INDICATOR_VISIBILITY },
  });

  const failingStorage = {
    getItem() {
      throw new Error('storage read failed');
    },
    setItem() {
      throw new Error('storage write failed');
    },
  };
  assert.deepEqual(readChartPreferences(failingStorage), {
    duration: 'weekly',
    chartStyle: 'simpleCandles',
    indicatorVisibility: { ...DEFAULT_INDICATOR_VISIBILITY },
  });
  const result = writeChartPreferences(
    {
      duration: 'daily',
      chartStyle: 'closeLine',
      indicatorVisibility: { supertrend: false },
    },
    failingStorage,
  );
  assert.equal(result.persisted, false);
  assert.equal(result.duration, 'daily');
  assert.equal(result.chartStyle, 'closeLine');
  assert.equal(result.indicatorVisibility.supertrend, false);
});
