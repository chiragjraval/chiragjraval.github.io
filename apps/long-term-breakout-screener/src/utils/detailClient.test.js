import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createLtbDataClient,
  validateSummary,
  validateBreakouts,
  validateDetail,
  validateDaily,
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
const daily = {
  schemaVersion: 4,
  entity: { id: 'stock:1' },
  generatedAt: '2026-12-18T21:00:00',
  asOfWeek: '2026-12-11',
  appliedOverrides: [],
  indicatorMetadata: {
    emaPeriod: 50,
    supertrendAtrPeriod: 10,
    supertrendMultiplier: 3.0,
    supertrendDirectionValues: ['UP', 'DOWN'],
  },
  daily: {
    columns: [
      'date',
      'open',
      'high',
      'low',
      'close',
      'volume',
      'ema50High',
      'ema50Low',
      'ema50',
      'supertrend',
      'supertrendDirection',
    ],
    rows: [
      ['2026-12-10', 98, 102, 97, 101, 1200, 101.5, 97.5, 99.5, 95.25, 'UP'],
      ['2026-12-11', 101, 103, 100, 102, 1300, 101.75, 97.75, 99.75, 96.0, 'UP'],
    ],
  },
};

test('validators accept schema 3 and schema 4 payloads and reject malformed ones', () => {
  assert.equal(validateSummary(summary), summary);
  assert.equal(validateBreakouts(breakouts), breakouts);
  assert.equal(validateDetail(detail), detail);
  assert.equal(validateDaily(daily), daily);

  const schema4Summary = { ...summary, schemaVersion: 4 };
  const schema4Breakouts = { ...breakouts, schemaVersion: 4 };
  const schema4Detail = { ...detail, schemaVersion: 4 };
  assert.equal(validateSummary(schema4Summary), schema4Summary);
  assert.equal(validateBreakouts(schema4Breakouts), schema4Breakouts);
  assert.equal(validateDetail(schema4Detail), schema4Detail);
  const schema3Daily = { ...daily, schemaVersion: 3 };
  assert.equal(validateDaily(schema3Daily), schema3Daily);

  assert.throws(() => validateSummary({ schemaVersion: 2 }), /schema version/);
  assert.throws(() => validateSummary({ schemaVersion: 5, asOfWeek: '2026-12-11', weeklyDates: [], stocks: [], indices: [] }), /schema version/);
  assert.throws(() => validateSummary({ schemaVersion: 3, asOfWeek: '2026-12-11', stocks: [], indices: [] }), /unsupported shape/);
  assert.throws(() => validateBreakouts({ schemaVersion: 2 }), /schema version/);
  assert.throws(() => validateBreakouts({ schemaVersion: 3 }), /unsupported shape/);
  assert.throws(() => validateDetail({ schemaVersion: 2, entity: {}, weekly: { columns: ['date', 'price'], rows: [] } }), /schema version/);
  assert.throws(() => validateDetail({ schemaVersion: 3, entity: {}, weekly: { columns: ['date'], rows: [] } }), /weekly columns/);
  assert.throws(
    () => validateDetail({ schemaVersion: 3, entity: {}, weekly: { columns: ['date', 'price'], rows: [] }, quarterly: { columns: [], rows: [] } }),
    /quarterly shape/,
  );
  assert.throws(() => validateDaily({ ...daily, schemaVersion: 2 }), /schema version/);
  assert.throws(() => validateDaily({ ...daily, schemaVersion: 5 }), /schema version/);
  assert.throws(
    () => validateDaily({ ...daily, daily: { columns: ['date', 'close'], rows: [] } }),
    /daily columns/,
  );
  assert.throws(
    () => validateDaily({ ...daily, daily: { columns: ['date', 'open', 'high', 'low', 'close'], rows: {} } }),
    /daily columns/,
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

test('createLtbDataClient loads, validates, caches daily data and rejects invalid daily files', async () => {
  const calls = [];
  let dailyResponse = daily;
  const client = createLtbDataClient('https://example.test/data/', {
    fetchImplementation: async (url, init) => {
      calls.push({ url, signal: init?.signal });
      if (url.endsWith('daily/stocks/1.json')) {
        return response(dailyResponse);
      }
      return response({}, 404);
    },
  });

  const controller = new AbortController();
  assert.equal(client.peekDaily('daily/stocks/1.json'), null);
  const loaded = await client.loadDaily('daily/stocks/1.json', { signal: controller.signal });
  assert.equal(loaded, daily);
  assert.equal(calls.at(-1).signal, controller.signal);
  assert.equal(client.peekDaily('daily/stocks/1.json'), daily);
  assert.equal(await client.loadDaily('daily/stocks/1.json'), daily);
  assert.equal(calls.filter((call) => call.url.endsWith('daily/stocks/1.json')).length, 1);

  client.clearDetailCache();
  assert.equal(client.peekDaily('daily/stocks/1.json'), null);

  dailyResponse = {
    ...daily,
    daily: { columns: ['date', 'close'], rows: [['2026-12-11', 102]] },
  };
  await assert.rejects(
    client.loadDaily('daily/stocks/1.json'),
    /Daily file is missing daily columns\/rows/,
  );
  assert.equal(client.peekDaily('daily/stocks/1.json'), null);

  dailyResponse = daily;
  const reloaded = await client.loadDaily('daily/stocks/1.json');
  assert.equal(reloaded, daily);
  assert.equal(client.peekDaily('daily/stocks/1.json'), daily);
  await assert.rejects(client.loadDaily(''), /dailyFile path is required/);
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
