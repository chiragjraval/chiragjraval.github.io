import assert from 'node:assert/strict';
import test from 'node:test';
import {
  calculateFullPeriodReturns,
  calculatePointReturns,
  calculateRangeReturns,
  calculateReturn,
  calculateSelectionReturns,
  valueAt,
} from './returns.js';

const series = [
  {
    id: 'composite',
    label: 'Composite price',
    color: '#145da0',
    rawKey: 'price_composite',
    rebasedKey: 'rebased_composite',
    isBenchmark: false,
  },
  {
    id: 'benchmark',
    label: 'NIFTY 50',
    color: '#334155',
    rawKey: 'benchmarkValue',
    rebasedKey: 'benchmarkRebased',
    isBenchmark: true,
  },
];

const data = [
  {
    quarterEnd: '2013-06-30',
    price_composite: 100,
    rebased_composite: 100,
    benchmarkValue: 200,
    benchmarkRebased: 100,
  },
  {
    quarterEnd: '2015-06-30',
    price_composite: 150,
    rebased_composite: 150,
    benchmarkValue: 250,
    benchmarkRebased: 125,
  },
  {
    quarterEnd: '2020-06-30',
    price_composite: 200,
    rebased_composite: 200,
    benchmarkValue: 300,
    benchmarkRebased: 150,
  },
];

test('calculates point returns from inception and to the latest quarter', () => {
  const result = calculatePointReturns(data, 1, series);

  assert.equal(result.mode, 'point');
  assert.equal(result.selectedDate, '2015-06-30');
  assert.equal(result.latestDate, '2020-06-30');
  assert.equal(result.rows[0].firstDate, '2013-06-30');
  assert.equal(result.rows[0].inceptionToSelected, 50);
  assert.equal(result.rows[0].selectedToLatest, (200 / 150 - 1) * 100);
  assert.equal(result.rows[0].fullPeriodReturnPct, 100);
  assert.equal(result.rows[0].fullPeriodLatestDate, '2020-06-30');
  assert.equal(result.rows[1].inceptionToSelected, 25);
  assert.equal(result.rows[1].fullPeriodReturnPct, 50);
});

test('uses the first available value for a series that starts later', () => {
  const lateSeries = [{
    id: 'late',
    label: 'Late series',
    rawKey: 'price_late',
    rebasedKey: 'rebased_late',
  }];
  const lateData = [
    { quarterEnd: '2013-06-30', price_late: null },
    { quarterEnd: '2015-06-30', price_late: 40 },
    { quarterEnd: '2020-06-30', price_late: 60 },
  ];

  const result = calculatePointReturns(lateData, 1, lateSeries);

  assert.equal(result.rows[0].firstDate, '2015-06-30');
  assert.equal(result.rows[0].inceptionToSelected, 0);
  assert.equal(result.rows[0].selectedToLatest, 50);
  assert.equal(result.rows[0].fullPeriodReturnPct, 50);
});

test('calculates range returns and normalizes reversed endpoints', () => {
  const forward = calculateRangeReturns(data, 0, 2, series);
  const reversed = calculateRangeReturns(data, 2, 0, series);

  assert.equal(forward.startDate, '2013-06-30');
  assert.equal(forward.endDate, '2020-06-30');
  assert.equal(forward.rows[0].returnPct, 100);
  assert.equal(forward.rows[0].fullPeriodReturnPct, 100);
  assert.equal(forward.rows[0].firstDate, '2013-06-30');
  assert.equal(forward.rows[0].latestDate, '2020-06-30');
  assert.equal(forward.rows[1].returnPct, 50);
  assert.equal(forward.rows[1].fullPeriodReturnPct, 50);
  assert.equal(reversed.startIndex, forward.startIndex);
  assert.equal(reversed.endIndex, forward.endIndex);
  assert.deepEqual(reversed.rows[0].returnPct, forward.rows[0].returnPct);
});

test('returns null instead of inventing data for missing observations', () => {
  const missingData = [
    { quarterEnd: '2013-06-30', price_composite: 100 },
    { quarterEnd: '2015-06-30', price_composite: null },
    { quarterEnd: '2020-06-30', price_composite: 200 },
  ];

  const result = calculatePointReturns(missingData, 1, [series[0]]);

  assert.equal(result.rows[0].inceptionToSelected, null);
  assert.equal(result.rows[0].selectedToLatest, null);
  assert.equal(result.rows[0].fullPeriodReturnPct, 100);
});

test('calculates full-period returns using each series own first and last values', () => {
  const mixedSeries = [{
    id: 'late',
    label: 'Late series',
    rawKey: 'price_late',
    rebasedKey: 'rebased_late',
  }];
  const mixedData = [
    { quarterEnd: '2013-06-30', price_late: null },
    { quarterEnd: '2015-06-30', price_late: 40 },
    { quarterEnd: '2018-06-30', price_late: 50 },
    { quarterEnd: '2020-06-30', price_late: null },
  ];

  const result = calculateFullPeriodReturns(mixedData, mixedSeries);

  assert.equal(result.mode, 'full');
  assert.equal(result.rows[0].firstDate, '2015-06-30');
  assert.equal(result.rows[0].latestDate, '2018-06-30');
  assert.equal(result.rows[0].returnPct, 25);
});

test('produces the same percentage return for raw and rebased values', () => {
  const raw = calculateRangeReturns(data, 0, 1, series, 'raw');
  const rebased = calculateRangeReturns(data, 0, 1, series, 'rebased');

  assert.equal(raw.rows[0].returnPct, rebased.rows[0].returnPct);
  assert.equal(raw.rows[1].returnPct, rebased.rows[1].returnPct);
});

test('returns null for invalid selections and values', () => {
  assert.equal(calculateReturn(0, 100), null);
  assert.equal(calculateReturn(100, null), null);
  assert.equal(valueAt({ price: -1 }, 'price'), null);
  assert.equal(calculatePointReturns(data, 5, series), null);
  assert.equal(calculateRangeReturns(data, -1, 2, series), null);
  assert.equal(calculateSelectionReturns(data, {
    mode: 'range',
    startIndex: 0,
    endIndex: null,
  }, series), null);
});
