import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createDataClient,
  fetchJson,
  joinUrl,
} from '../src/data/createDataClient.js';

function jsonResponse(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  };
}

test('joinUrl normalizes base and path slashes', () => {
  assert.equal(joinUrl('https://example.test/data/', '/summary.json'), 'https://example.test/data/summary.json');
  assert.equal(joinUrl('https://example.test/data', 'details/57.json'), 'https://example.test/data/details/57.json');
  assert.equal(joinUrl('', 'summary.json'), 'summary.json');
  assert.equal(joinUrl('https://example.test/data/', ''), 'https://example.test/data/');
});

test('fetchJson reports HTTP and JSON parse failures', async () => {
  const data = await fetchJson('https://example.test/a.json', {
    fetchImplementation: async () => jsonResponse({ ok: true }),
  });
  assert.deepEqual(data, { ok: true });

  await assert.rejects(
    fetchJson('https://example.test/missing.json', {
      fetchImplementation: async () => jsonResponse({}, 404),
    }),
    /HTTP 404/,
  );

  await assert.rejects(
    fetchJson('https://example.test/bad.json', {
      fetchImplementation: async () => ({
        ok: true,
        status: 200,
        json: async () => {
          throw new SyntaxError('bad json');
        },
      }),
    }),
    /Invalid JSON from https:\/\/example\.test\/bad\.json/,
  );
});

test('createDataClient joins paths, validates payloads and caches detail files', async () => {
  const calls = [];
  const summary = { schemaVersion: 1, stocks: [] };
  const detail = { schemaVersion: 1, entity: { code: 'ABC' } };
  const client = createDataClient({
    baseUrl: 'https://example.test/data/',
    fetchImplementation: async (url) => {
      calls.push(url);
      if (url.endsWith('summary.json')) {
        return jsonResponse(summary);
      }
      if (url.endsWith('details/stocks/100.json')) {
        return jsonResponse(detail);
      }
      return jsonResponse({}, 404);
    },
    validators: {
      summary: (payload) => {
        if (payload.schemaVersion !== 1) {
          throw new Error('Unsupported summary schema');
        }
      },
    },
  });

  const loadedSummary = await client.loadSummary();
  assert.deepEqual(loadedSummary, summary);
  assert.equal(calls[0], 'https://example.test/data/summary.json');

  const firstDetail = await client.loadDetail('details/stocks/100.json');
  const secondDetail = await client.loadDetail('details/stocks/100.json');
  assert.equal(firstDetail, detail);
  assert.equal(secondDetail, detail);
  assert.equal(calls.filter((url) => url.endsWith('details/stocks/100.json')).length, 1);

  client.clearCache('details/stocks/100.json');
  await client.loadDetail('details/stocks/100.json');
  assert.equal(calls.filter((url) => url.endsWith('details/stocks/100.json')).length, 2);

  await assert.rejects(client.loadBreakouts(), /HTTP 404/);
  await assert.rejects(client.loadDetail(''), /detailFile path is required/);
});

test('createDataClient propagates validator errors and abort errors', async () => {
  const client = createDataClient({
    baseUrl: 'https://example.test/data/',
    fetchImplementation: async () => jsonResponse({ schemaVersion: 2 }),
  });
  await assert.rejects(
    client.loadJson('summary.json', {
      validate: (payload) => {
        if (payload.schemaVersion !== 1) {
          throw new Error('Unsupported summary schema');
        }
      },
    }),
    /Unsupported summary schema/,
  );

  const abortError = Object.assign(new Error('aborted'), { name: 'AbortError' });
  const abortingClient = createDataClient({
    baseUrl: 'https://example.test/data/',
    fetchImplementation: async () => {
      throw abortError;
    },
  });
  await assert.rejects(abortingClient.loadSummary(), (error) => error.name === 'AbortError');
});
