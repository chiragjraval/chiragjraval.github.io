import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LTB_DATA_HELP_ITEMS,
  LTB_DATA_SOURCE_IDS,
  LTB_DATA_SOURCE_STORAGE_KEY,
  LTB_DEFAULT_DATA_SOURCE,
  getMappingFailureNotice,
  normalizeDataSourceId,
  readDataSource,
  resolveLtbDataSources,
  resolveShowSourceToggle,
  writeDataSource,
} from './dataSource.js';

function memoryStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem(key) {
      return values.has(key) ? values.get(key) : null;
    },
    setItem(key, value) {
      values.set(key, String(value));
    },
  };
}

test('source registry resolves production and dev defaults plus environment overrides', () => {
  const production = resolveLtbDataSources({ env: {}, isDev: false });
  assert.deepEqual(Object.keys(production), ['yfinance', 'screener']);
  assert.deepEqual(LTB_DATA_SOURCE_IDS, ['yfinance', 'screener']);
  assert.deepEqual(production.screener, {
    id: 'screener',
    label: 'Screener',
    baseUrl: '/data/long-term-breakout-screener/prod/',
  });
  assert.deepEqual(production.yfinance, {
    id: 'yfinance',
    label: 'YFinance (OHLC)',
    baseUrl: '/data/long-term-breakout-screener/yfinance/prod/',
  });

  const development = resolveLtbDataSources({
    env: { BASE_URL: '/preview/' },
    isDev: true,
    baseUrl: '/preview/',
  });
  assert.equal(development.screener.baseUrl, '/preview/ltb-data/test/');
  assert.equal(development.yfinance.baseUrl, '/preview/ltb-data/yfinance/test/');

  const overridden = resolveLtbDataSources({
    env: {
      VITE_LTB_DATA_BASE_URL: 'https://example.test/screener',
      VITE_LTB_YFINANCE_DATA_BASE_URL: 'https://example.test/yfinance',
    },
    isDev: false,
  });
  assert.equal(overridden.screener.baseUrl, 'https://example.test/screener/');
  assert.equal(overridden.yfinance.baseUrl, 'https://example.test/yfinance/');
});

test('source toggle flag defaults to dev-only and honors explicit env values', () => {
  assert.equal(resolveShowSourceToggle({ env: {}, isDev: false }), false);
  assert.equal(resolveShowSourceToggle({ env: {}, isDev: true }), true);
  assert.equal(resolveShowSourceToggle({ env: { VITE_LTB_SHOW_SOURCE_TOGGLE: 'true' }, isDev: false }), true);
  assert.equal(resolveShowSourceToggle({ env: { VITE_LTB_SHOW_SOURCE_TOGGLE: '1' }, isDev: false }), true);
  assert.equal(resolveShowSourceToggle({ env: { VITE_LTB_SHOW_SOURCE_TOGGLE: 'false' }, isDev: true }), false);
  assert.equal(resolveShowSourceToggle({ env: { VITE_LTB_SHOW_SOURCE_TOGGLE: 'off' }, isDev: true }), false);
  assert.equal(resolveShowSourceToggle({ env: { VITE_LTB_SHOW_SOURCE_TOGGLE: 'unexpected' }, isDev: false }), false);
});

test('data source selection persists safely and falls back to yfinance', () => {
  assert.equal(normalizeDataSourceId('yfinance'), 'yfinance');
  assert.equal(normalizeDataSourceId('screener'), 'screener');
  assert.equal(LTB_DEFAULT_DATA_SOURCE, 'yfinance');
  assert.equal(normalizeDataSourceId('unknown'), 'yfinance');
  assert.equal(normalizeDataSourceId(null), 'yfinance');
  assert.equal(readDataSource(null), 'yfinance');

  const storage = memoryStorage();
  assert.equal(readDataSource(storage), 'yfinance');
  assert.equal(readDataSource(memoryStorage({ [LTB_DATA_SOURCE_STORAGE_KEY]: 'screener' })), 'screener');
  assert.equal(writeDataSource('yfinance', storage), 'yfinance');
  assert.equal(storage.getItem(LTB_DATA_SOURCE_STORAGE_KEY), 'yfinance');
  assert.equal(readDataSource(storage), 'yfinance');

  assert.equal(writeDataSource('invalid', storage), 'yfinance');
  assert.equal(readDataSource(storage), 'yfinance');

  const failingStorage = {
    getItem() {
      throw new Error('blocked');
    },
    setItem() {
      throw new Error('blocked');
    },
  };
  assert.equal(readDataSource(failingStorage), 'yfinance');
  assert.equal(writeDataSource('yfinance', failingStorage), 'yfinance');
});

test('mapping failure notice is yfinance-only and reflects positive failure rates', () => {
  const summary = {
    generatedAt: '2026-12-18T21:00:00',
    dataQuality: {
      mapping: {
        total: 500,
        verified: 485,
        failed: 15,
        failureRate: 0.03,
        lastRetryableCount: 15,
      },
    },
  };

  assert.equal(getMappingFailureNotice(summary, 'screener'), null);
  const notice = getMappingFailureNotice(summary, 'yfinance');
  assert.equal(notice.failed, 15);
  assert.equal(notice.total, 500);
  assert.equal(notice.retryable, 15);
  assert.equal(notice.percent, '3.0%');
  assert.equal(notice.message, 'YFinance mapping failures: 15 / 500 (3.0%) — offline fix needed');
  assert.match(notice.detail, /15 of 500 mappings failed/);
  assert.match(notice.detail, /15 retryable/);
  assert.match(notice.detail, /dataset refreshed 2026-12-18T21:00:00/);

  assert.equal(
    getMappingFailureNotice({
      dataQuality: { mapping: { total: 10, failed: 0, failureRate: 0, lastRetryableCount: 0 } },
    }, 'yfinance'),
    null,
  );
  assert.equal(getMappingFailureNotice({ dataQuality: {} }, 'yfinance'), null);
  assert.equal(getMappingFailureNotice({}, 'yfinance'), null);
  assert.equal(getMappingFailureNotice({
    dataQuality: { mapping: { total: 10, failed: 0, failureRate: 'invalid' } },
  }, 'yfinance'), null);
});

test('data help text documents sources, adjustments, overrides, and mapping retries', () => {
  const text = LTB_DATA_HELP_ITEMS.map((item) => `${item.title} ${item.body}`).join(' ');
  assert.equal(LTB_DATA_HELP_ITEMS.length, 4);
  assert.match(text, /YFinance \(OHLC\) is the default source/);
  assert.match(text, /Screener remains available as an alternate/);
  assert.match(text, /YFinance \(OHLC\)/);
  assert.match(text, /Indices remain Screener-sourced/);
  assert.match(text, /auto_adjust=False/);
  assert.match(text, /dividends are not adjusted/);
  assert.match(text, /corporate-action-overrides\.json/);
  assert.match(text, /Reliance July 2023/);
  assert.match(text, /yfinance-symbol-map\.json/);
  assert.match(text, /--retry-failed/);
  assert.match(text, /mapping failure rate/);
});
