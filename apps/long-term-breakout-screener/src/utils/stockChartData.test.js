import test from 'node:test';
import assert from 'node:assert/strict';
import { computeBarWidth } from './chartLayout.js';
import {
  buildCandleWidths,
  buildSupertrendSegments,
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

test('volume candle widths are bounded and increase monotonically with volume', () => {
  const xPositions = [0, 10, 20, 30];
  const rows = [
    { volume: 0 },
    { volume: 100 },
    { volume: 200 },
    { volume: 400 },
  ];
  const maxBody = computeBarWidth(xPositions, { min: 1.5, max: 14, ratio: 0.72 });
  const minBody = Math.max(1, Math.min(maxBody, maxBody * 0.22));
  const widths = buildCandleWidths(rows, xPositions, 'volumeCandles');

  assert.equal(widths.length, rows.length);
  assert.ok(Math.abs(widths[0] - minBody) < 1e-9);
  assert.ok(Math.abs(widths[3] - maxBody) < 1e-9);
  assert.ok(widths[0] < widths[1]);
  assert.ok(widths[1] < widths[2]);
  assert.ok(widths[2] < widths[3]);
  assert.ok(widths.every((width) => width >= minBody && width <= maxBody));
});

test('volume candle widths treat missing or invalid volume as minimum and rescale visible rows', () => {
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
  const sparseMax = computeBarWidth(sparseX, { min: 1.5, max: 14, ratio: 0.72 });
  const sparseMin = Math.max(1, Math.min(sparseMax, sparseMax * 0.22));
  const sparseWidths = buildCandleWidths(sparseRows, sparseX, 'volumeCandles');
  assert.deepEqual(sparseWidths.slice(0, 4), [sparseMin, sparseMin, sparseMin, sparseMin]);
  assert.ok(Math.abs(sparseWidths[4] - sparseMax) < 1e-9);

  const subsetRows = allRows.slice(0, 2);
  const subsetX = allX.slice(0, 2);
  const subsetMax = computeBarWidth(subsetX, { min: 1.5, max: 14, ratio: 0.72 });
  const subsetWidths = buildCandleWidths(subsetRows, subsetX, 'volumeCandles');
  assert.ok(Math.abs(subsetWidths[1] - subsetMax) < 1e-9);
  assert.ok(subsetWidths[1] > allWidths[1]);
  assert.deepEqual(sparseWidths, [sparseMin, sparseMin, sparseMin, sparseMin, sparseMax]);
});

test('non-volume candle styles use a constant bar width', () => {
  const xPositions = [0, 10, 20];
  const rows = [{ volume: 100 }, { volume: 500 }, { volume: 900 }];
  const expected = computeBarWidth(xPositions, { min: 1.2, max: 12, ratio: 0.62 });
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
  ]);
  assert.deepEqual(
    gapSegments.map((segment) => segment.data.map((row) => row.date)),
    [['d1'], ['d3'], ['d6']],
  );
  assert.deepEqual(buildSupertrendSegments(null), []);
});

test('indicator availability checks finite numeric values only', () => {
  assert.equal(hasIndicatorValues([{ ema50: null }, { ema50: 101.5 }], 'ema50'), true);
  assert.equal(hasIndicatorValues([{}, { ema50: null }], 'ema50'), false);
  assert.equal(hasIndicatorValues([{ ema50: NaN }, { ema50: Infinity }], 'ema50'), false);
  assert.equal(hasIndicatorValues(null, 'ema50'), false);
});
