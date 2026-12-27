import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSupertrendSegments,
  collectPriceDomainValues,
  getRowClose,
  getRowOhlc,
  hasCompleteOhlc,
  hasIndicatorValues,
  normalizeSupertrendDirection,
} from './stockChartData.js';

test('OHLC helpers prefer close, fall back to price, and require finite fields', () => {
  assert.equal(getRowClose({ close: 12.5, price: 99 }), 12.5);
  assert.equal(getRowClose({ price: 99 }), 99);
  assert.equal(getRowClose({ close: null, price: 99 }), 99);
  assert.equal(getRowClose({ close: Infinity, price: 99 }), 99);
  assert.equal(getRowClose({ close: NaN }), null);
  assert.equal(getRowClose(null), null);

  assert.deepEqual(
    getRowOhlc({ open: 10, high: 12, low: 9, close: 11, price: 99 }),
    { open: 10, high: 12, low: 9, close: 11 },
  );
  assert.deepEqual(
    getRowOhlc({ open: 10, high: 12, low: 9, price: 11 }),
    { open: 10, high: 12, low: 9, close: 11 },
  );
  assert.equal(getRowOhlc({ open: 10, high: null, low: 9, close: 11 }), null);
  assert.equal(getRowOhlc({ open: 10, high: 12, low: 9 }), null);

  assert.equal(hasCompleteOhlc([{ open: 1, high: 2, low: 0, close: 1 }]), true);
  assert.equal(
    hasCompleteOhlc([
      { open: 1, high: 2, low: 0, close: 1 },
      { open: 1, high: 2, low: 0, price: 1 },
    ]),
    true,
  );
  assert.equal(hasCompleteOhlc([{ price: 1 }]), false);
  assert.equal(hasCompleteOhlc([]), false);
});

test('Supertrend directions and segments handle reversals and gaps', () => {
  assert.equal(normalizeSupertrendDirection('up'), 'UP');
  assert.equal(normalizeSupertrendDirection(' down '), 'DOWN');
  assert.equal(normalizeSupertrendDirection(null), null);
  assert.equal(normalizeSupertrendDirection(''), null);
  assert.equal(normalizeSupertrendDirection('sideways'), null);

  const reversalSegments = buildSupertrendSegments([
    { date: 'd1', supertrend: 10, supertrendDirection: 'UP' },
    { date: 'd2', supertrend: 11, supertrendDirection: 'up' },
    { date: 'd3', supertrend: 9, supertrendDirection: 'DOWN' },
    { date: 'd4', supertrend: 8, supertrendDirection: 'DOWN' },
    { date: 'd5', supertrend: 12, supertrendDirection: 'UP' },
  ]);
  assert.deepEqual(
    reversalSegments.map((segment) => segment.direction),
    ['UP', 'DOWN', 'UP'],
  );
  assert.deepEqual(
    reversalSegments.map((segment) => segment.data.map((row) => row.date)),
    [['d1', 'd2'], ['d3', 'd4'], ['d5']],
  );

  const gapSegments = buildSupertrendSegments([
    { date: 'd1', supertrend: 10, supertrendDirection: 'UP' },
    { date: 'd2', supertrend: null, supertrendDirection: 'UP' },
    { date: 'd3', supertrend: 11, supertrendDirection: 'UP' },
    { date: 'd4', supertrend: 12, supertrendDirection: 'SIDEWAYS' },
    { date: 'd5', supertrend: NaN, supertrendDirection: 'DOWN' },
    { date: 'd6', supertrend: 9, supertrendDirection: 'DOWN' },
    { date: 'd7', supertrend: 0, supertrendDirection: 'UP' },
    { date: 'd8', supertrend: -2, supertrendDirection: 'UP' },
  ]);
  assert.deepEqual(
    gapSegments.map((segment) => segment.data.map((row) => row.date)),
    [['d1'], ['d3'], ['d6']],
  );
  assert.deepEqual(buildSupertrendSegments(null), []);
});

test('indicator availability checks positive finite numeric values only', () => {
  assert.equal(hasIndicatorValues([{ ema50: null }, { ema50: 101.5 }], 'ema50'), true);
  assert.equal(hasIndicatorValues([{}, { ema50: null }], 'ema50'), false);
  assert.equal(hasIndicatorValues([{ ema50: NaN }, { ema50: Infinity }], 'ema50'), false);
  assert.equal(hasIndicatorValues([{ ema50: 0 }, { ema50: -3 }], 'ema50'), false);
  assert.equal(hasIndicatorValues(null, 'ema50'), false);
});

test('price domain collection keeps valid OHLC and omits unavailable or invalid indicators', () => {
  const rows = [
    {
      open: 10,
      high: 12,
      low: 9,
      close: 11,
      supertrend: null,
      ema50High: NaN,
      ema50: Infinity,
      ema50Low: -5,
    },
    {
      price: 20,
      supertrend: 0,
      ema50: 22,
      ema50High: 24,
      ema50Low: 18,
    },
  ];
  assert.deepEqual(
    collectPriceDomainValues(rows, {
      supertrend: true,
      ema50High: true,
      ema50Close: true,
      ema50Low: true,
    }),
    [12, 9, 10, 11, 20, 24, 22, 18],
  );
  assert.deepEqual(
    collectPriceDomainValues(rows, {
      supertrend: false,
      ema50High: false,
      ema50Close: true,
      ema50Low: false,
    }),
    [12, 9, 10, 11, 20, 22],
  );
  assert.deepEqual(collectPriceDomainValues(null), []);
});

test('index chart OHLC detection falls back for close-only and accepts valid OHLC rows', () => {
  const closeOnlyIndexRows = [
    { date: '2026-01-02', price: 100, ema50: 98, momentumScore: 70 },
    { date: '2026-01-09', price: 105, ema50: 99, momentumScore: 72 },
  ];
  assert.equal(hasCompleteOhlc(closeOnlyIndexRows), false);

  const ohlcIndexRows = [
    { date: '2026-01-02', open: 99, high: 101, low: 98, close: 100, price: 100, ema50: 98 },
    { date: '2026-01-09', open: 100, high: 106, low: 99, close: 105, price: 105, ema50: 99 },
  ];
  assert.equal(hasCompleteOhlc(ohlcIndexRows), true);

  const invalidOhlcRows = [
    { date: '2026-01-02', open: 99, high: 101, low: 98, close: 100 },
    { date: '2026-01-09', open: 100, high: null, low: 99, close: 105 },
  ];
  assert.equal(hasCompleteOhlc(invalidOhlcRows), false);
});
