import test from 'node:test';
import assert from 'node:assert/strict';
import { computeBarWidth } from './chartLayout.js';
import {
  buildCandleWidths,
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

test('volume candle widths are bounded, monotonic, and never thinner than simple candles', () => {
  const xPositions = [0, 10, 20, 30];
  const rows = [
    { volume: 0 },
    { volume: 100 },
    { volume: 200 },
    { volume: 400 },
  ];
  const simpleBaseline = computeBarWidth(xPositions, { min: 1.2, max: 12, ratio: 0.42 });
  const maxBody = Math.max(
    simpleBaseline,
    computeBarWidth(xPositions, { min: 2, max: 16, ratio: 0.9 }),
  );
  const widths = buildCandleWidths(rows, xPositions, 'volumeCandles');

  assert.equal(widths.length, rows.length);
  assert.ok(Math.abs(widths[0] - simpleBaseline) < 1e-9);
  assert.ok(Math.abs(widths[3] - maxBody) < 1e-9);
  assert.ok(widths[3] >= simpleBaseline * 2);
  assert.ok(widths[0] < widths[1]);
  assert.ok(widths[1] < widths[2]);
  assert.ok(widths[2] < widths[3]);
  assert.ok(widths.every((width) => width >= simpleBaseline && width <= maxBody));
});

test('volume candle widths normalize against the active series and stay stable across panning', () => {
  const allRows = [
    { volume: 0 },
    { volume: 100 },
    { volume: 200 },
    { volume: 400 },
  ];
  const allX = [0, 10, 20, 30];
  const allWidths = buildCandleWidths(allRows, allX, 'volumeCandles');
  const sparseRows = [
    { volume: undefined },
    { volume: null },
    { volume: -5 },
    { volume: NaN },
    { volume: 100 },
  ];
  const sparseX = [0, 10, 20, 30, 40];
  const simpleBaseline = computeBarWidth(sparseX, { min: 1.2, max: 12, ratio: 0.42 });
  const sparseWidths = buildCandleWidths(sparseRows, sparseX, 'volumeCandles');
  assert.deepEqual(
    sparseWidths.slice(0, 4),
    [simpleBaseline, simpleBaseline, simpleBaseline, simpleBaseline],
  );
  assert.ok(sparseWidths[4] > simpleBaseline);

  const subsetRows = allRows.slice(0, 2);
  const subsetX = allX.slice(0, 2);
  const subsetWidths = buildCandleWidths(
    subsetRows,
    subsetX,
    'volumeCandles',
    allRows,
  );
  assert.ok(Math.abs(subsetWidths[0] - allWidths[0]) < 1e-9);
  assert.ok(Math.abs(subsetWidths[1] - allWidths[1]) < 1e-9);

  const pannedWidths = buildCandleWidths(
    allRows,
    allX.map((x) => x + 75),
    'volumeCandles',
  );
  assert.deepEqual(pannedWidths, allWidths);
});

test('non-volume candle styles use a constant simple-candle baseline width', () => {
  const xPositions = [0, 10, 20];
  const rows = [{ volume: 100 }, { volume: 500 }, { volume: 900 }];
  const expected = computeBarWidth(xPositions, { min: 1.2, max: 12, ratio: 0.42 });
  for (const style of ['simpleCandles', 'closeLine', undefined]) {
    assert.deepEqual(buildCandleWidths(rows, xPositions, style), [expected, expected, expected]);
  }
  assert.deepEqual(buildCandleWidths([], xPositions, 'volumeCandles'), []);
  assert.deepEqual(buildCandleWidths([], xPositions, 'simpleCandles'), []);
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
