import test from 'node:test';
import assert from 'node:assert/strict';
import {
  paddedExtent,
  linearScale,
  niceTicks,
  toTimestamp,
  createTimeScale,
  sortUniqueDates,
  nearestIndex,
  floorIndex,
  quarterIndexOnOrBefore,
  dateToRatio,
  ratioToTimestamp,
  dateDomain,
  indexFromRatio,
  clamp,
} from '../src/charts/scales.js';

test('clamp and paddedExtent handle finite values and equal extents', () => {
  assert.equal(clamp(5, 0, 10), 5);
  assert.equal(clamp(-1, 0, 10), 0);
  assert.equal(clamp(12, 0, 10), 10);
  assert.equal(clamp(5, 10, 0), 5);

  assert.deepEqual(paddedExtent([]), [0, 1]);
  assert.deepEqual(paddedExtent([null, NaN, Infinity]), [0, 1]);
  assert.deepEqual(paddedExtent([10, 20]), [9.2, 20.8]);
  assert.deepEqual(paddedExtent([5]), [4.5, 5.5]);
  assert.deepEqual(paddedExtent([0]), [-1, 1]);
});

test('linearScale maps, inverts and optionally clamps', () => {
  const scale = linearScale([0, 10], [100, 200]);
  assert.equal(scale(0), 100);
  assert.equal(scale(5), 150);
  assert.equal(scale(10), 200);
  assert.equal(scale.invert(150), 5);

  const clamped = linearScale([0, 10], [0, 100], { clamp: true });
  assert.equal(clamped(-5), 0);
  assert.equal(clamped(15), 100);

  const equal = linearScale([2, 2], [10, 30]);
  assert.equal(equal(2), 20);
  assert.equal(equal.invert(20), 2);
});

test('niceTicks returns readable ticks inside the domain', () => {
  assert.deepEqual(niceTicks(0, 100, 5), [0, 20, 40, 60, 80, 100]);
  assert.deepEqual(niceTicks(0, 1, 5), [0, 0.2, 0.4, 0.6, 0.8, 1]);

  const ticks = niceTicks(-3.2, 7.8, 5);
  assert.ok(ticks.length >= 2);
  assert.ok(ticks.every((tick) => tick >= -3.2 && tick <= 7.8));
  assert.deepEqual(niceTicks(NaN, 10), [0, 1]);
  assert.deepEqual(niceTicks(5, 5), [5, 5]);
});

test('date scales parse ISO dates in UTC and map ratios', () => {
  assert.equal(toTimestamp('2026-01-01'), Date.UTC(2026, 0, 1));
  assert.equal(Number.isNaN(toTimestamp('not-a-date')), true);
  assert.equal(Number.isNaN(toTimestamp(null)), true);

  const scale = createTimeScale(['2026-01-01', '2026-01-11'], [0, 100]);
  assert.equal(scale(toTimestamp('2026-01-01')), 0);
  assert.equal(scale(toTimestamp('2026-01-06')), 50);
  assert.equal(scale(toTimestamp('2026-01-11')), 100);
  assert.equal(dateToRatio('2026-01-06', ['2026-01-01', '2026-01-11']), 0.5);
  assert.equal(dateToRatio('2025-01-01', ['2026-01-01', '2026-01-11']), 0);
  assert.equal(dateToRatio('2027-01-01', ['2026-01-01', '2026-01-11']), 1);
  assert.equal(dateToRatio('2026-01-06', ['2026-01-01', '2026-01-01']), 0.5);
  assert.equal(ratioToTimestamp(['2026-01-01', '2026-01-11'], 0.25), Date.UTC(2026, 0, 3, 12));
});

test('date sorting, indexing and quarter floor behave correctly', () => {
  const dates = sortUniqueDates(['2026-01-15', '2026-01-01', '2026-01-08', '2026-01-01', null]);
  assert.deepEqual(dates, ['2026-01-01', '2026-01-08', '2026-01-15']);
  assert.deepEqual(dateDomain(dates), ['2026-01-01', '2026-01-15']);

  assert.equal(nearestIndex(dates, '2026-01-01'), 0);
  assert.equal(nearestIndex(dates, '2026-01-05'), 1);
  assert.equal(nearestIndex(dates, '2026-01-04'), 0);
  assert.equal(nearestIndex(dates, '2027-01-01'), 2);
  assert.equal(nearestIndex([], '2026-01-01'), -1);

  assert.equal(floorIndex(dates, '2026-01-08'), 1);
  assert.equal(floorIndex(dates, '2026-01-10'), 1);
  assert.equal(floorIndex(dates, '2025-12-31'), -1);
  assert.equal(quarterIndexOnOrBefore(dates, '2025-12-31'), 0);
  assert.equal(quarterIndexOnOrBefore(dates, '2026-01-10'), 1);
  assert.equal(quarterIndexOnOrBefore([], '2026-01-10'), -1);

  assert.equal(indexFromRatio(dates, ['2026-01-01', '2026-01-15'], 0.5, 'nearest'), 1);
  assert.equal(indexFromRatio(dates, ['2026-01-01', '2026-01-15'], 0.5, 'floor'), 1);
  assert.equal(indexFromRatio([], ['2026-01-01', '2026-01-15'], 0.5), -1);
});
