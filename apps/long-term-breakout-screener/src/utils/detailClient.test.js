import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createLtbDataClient,
  validateSummary,
  validateBreakouts,
  validateDetail,
} from './detailClient.js';

function response(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  };
}

const summary = {
  schemaVersion: 3,
  asOfWeek: '2026-12-11',
  weeklyDates: ['2026-12-04', '2026-12-11'],
  stocks: [{ id: 'stock:1' }],
  indices: [],
};
const breakouts = {
  schemaVersion: 3,
  breakouts: [],
};
const detail = {
  schemaVersion: 3,
  entity: { id: 'stock:1' },
  weekly: {
    columns: ['date', 'price', 'ema50'],
    rows: [['2026-12-11', 100, 95]],
  },
};

test('validators accept supported payloads and reject malformed ones', () => {
  assert.equal(validateSummary(summary), summary);
  assert.equal(validateBreakouts(breakouts), breakouts);
  assert.equal(validateDetail(detail), detail);

  assert.throws(() => validateSummary({ schemaVersion: 2 }), /schema version/);
  assert.throws(() => validateSummary({ schemaVersion: 3, asOfWeek: '2026-12-11', stocks: [], indices: [] }), /unsupported shape/);
  assert.throws(() => validateBreakouts({ schemaVersion: 2 }), /schema version/);
  assert.throws(() => validateBreakouts({ schemaVersion: 3 }), /unsupported shape/);
  assert.throws(() => validateDetail({ schemaVersion: 2, entity: {}, weekly: { columns: ['date', 'price'], rows: [] } }), /schema version/);
  assert.throws(() => validateDetail({ schemaVersion: 3, entity: {}, weekly: { columns: ['date'], rows: [] } }), /weekly columns/);
  assert.throws(
    () => validateDetail({ schemaVersion: 3, entity: {}, weekly: { columns: ['date', 'price'], rows: [] }, quarterly: { columns: [], rows: [] } }),
    /quarterly shape/,
  );
});

test('createLtbDataClient validates, caches detail data and honors abort signals', async () => {
  const calls = [];
  const client = createLtbDataClient('https://example.test/data/', {
    fetchImplementation: async (url, init) => {
      calls.push({ url, signal: init?.signal });
      if (url.endsWith('summary.json')) {
        return response(summary);
      }
      if (url.endsWith('breakouts.json')) {
        return response(breakouts);
      }
      if (url.endsWith('details/stocks/1.json')) {
        return response(detail);
      }
      return response({}, 404);
    },
  });

  assert.deepEqual(await client.loadSummary(), summary);
  assert.deepEqual(await client.loadBreakouts(), breakouts);
  assert.equal(client.peekDetail('details/stocks/1.json'), null);

  const controller = new AbortController();
  const loaded = await client.loadDetail('details/stocks/1.json', { signal: controller.signal });
  assert.equal(loaded, detail);
  assert.equal(calls.at(-1).signal, controller.signal);
  assert.equal(client.peekDetail('details/stocks/1.json'), detail);
  assert.equal(await client.loadDetail('details/stocks/1.json'), detail);
  assert.equal(calls.filter((call) => call.url.endsWith('details/stocks/1.json')).length, 1);

  client.clearDetailCache();
  assert.equal(client.peekDetail('details/stocks/1.json'), null);
  await client.loadDetail('details/stocks/1.json');
  assert.equal(calls.filter((call) => call.url.endsWith('details/stocks/1.json')).length, 2);

  await assert.rejects(client.loadDetail(''), /detailFile path is required/);
});

test('source-specific clients keep separate base URLs and independent detail caches', async () => {
  const calls = [];
  const fetchImplementation = async (url) => {
    calls.push(url);
    if (url.endsWith('details/stocks/1.json')) {
      return response(detail);
    }
    if (url.endsWith('summary.json')) {
      return response(summary);
    }
    if (url.endsWith('breakouts.json')) {
      return response(breakouts);
    }
    return response({}, 404);
  };
  const screener = createLtbDataClient('https://example.test/screener/', { fetchImplementation });
  const yfinance = createLtbDataClient('https://example.test/yfinance/', { fetchImplementation });

  await screener.loadSummary();
  await yfinance.loadSummary();
  await screener.loadDetail('details/stocks/1.json');
  await yfinance.loadDetail('details/stocks/1.json');

  assert.equal(screener.baseUrl, 'https://example.test/screener/');
  assert.equal(yfinance.baseUrl, 'https://example.test/yfinance/');
  assert.deepEqual(calls, [
    'https://example.test/screener/summary.json',
    'https://example.test/yfinance/summary.json',
    'https://example.test/screener/details/stocks/1.json',
    'https://example.test/yfinance/details/stocks/1.json',
  ]);

  screener.clearDetailCache();
  assert.equal(screener.peekDetail('details/stocks/1.json'), null);
  assert.equal(yfinance.peekDetail('details/stocks/1.json'), detail);
  await yfinance.loadDetail('details/stocks/1.json');
  assert.equal(calls.filter((url) => url.endsWith('details/stocks/1.json')).length, 2);
});
