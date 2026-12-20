import test from 'node:test';
import assert from 'node:assert/strict';
import {
  deriveRangePreset,
  findRangeStartIndexForYears,
  getChartRangePresetRange,
  isChartRangePresetAvailable,
  resolveDefaultChartRange,
  resolveVisibleDateRange,
  subtractCalendarYears,
} from '../src/charts/dateRange.js';

const dates = [
  '2024-01-05',
  '2024-06-07',
  '2024-11-01',
  '2025-04-04',
  '2025-09-05',
];

test('resolveVisibleDateRange returns full domain by default', () => {
  assert.deepEqual(resolveVisibleDateRange(dates, 0, dates.length - 1), {
    startIndex: 0,
    endIndex: 4,
    start: '2024-01-05',
    end: '2025-09-05',
    domain: ['2024-01-05', '2025-09-05'],
    isFullRange: true,
  });
  assert.equal(resolveVisibleDateRange([], 0, 0).domain[0], null);
  assert.equal(resolveVisibleDateRange([], 0, 0).isFullRange, true);
  assert.deepEqual(resolveVisibleDateRange(['2024-01-05'], 4, 9), {
    startIndex: 0,
    endIndex: 0,
    start: '2024-01-05',
    end: '2024-01-05',
    domain: ['2024-01-05', '2024-01-05'],
    isFullRange: true,
  });
});

test('resolveVisibleDateRange clamps, swaps and enforces a minimum gap', () => {
  assert.deepEqual(resolveVisibleDateRange(dates, -5, 99), {
    startIndex: 0,
    endIndex: 4,
    start: '2024-01-05',
    end: '2025-09-05',
    domain: ['2024-01-05', '2025-09-05'],
    isFullRange: true,
  });

  const swapped = resolveVisibleDateRange(dates, 3, 1);
  assert.equal(swapped.startIndex, 1);
  assert.equal(swapped.endIndex, 3);
  assert.deepEqual(swapped.domain, ['2024-06-07', '2025-04-04']);
  assert.equal(swapped.isFullRange, false);

  const sameIndex = resolveVisibleDateRange(dates, 2, 2);
  assert.equal(sameIndex.endIndex - sameIndex.startIndex, 1);
  assert.deepEqual(sameIndex.domain, ['2024-11-01', '2025-04-04']);

  const endCollapsed = resolveVisibleDateRange(dates, 4, 4);
  assert.deepEqual(endCollapsed.domain, ['2025-04-04', '2025-09-05']);

  const fractional = resolveVisibleDateRange(dates, 1.4, 3.4, { minGap: 2 });
  assert.equal(fractional.startIndex, 1);
  assert.equal(fractional.endIndex, 3);
  assert.equal(fractional.endIndex - fractional.startIndex, 2);
});

const historyDates = [
  '2014-01-03',
  '2015-07-03',
  '2018-03-02',
  '2021-01-01',
  '2024-01-05',
  '2024-07-05',
  '2025-07-04',
];

test('range preset helpers find calendar-year cutoffs and availability', () => {
  assert.equal(subtractCalendarYears('2025-07-04', 5), '2020-07-04');
  assert.equal(subtractCalendarYears('2024-02-29', 1), '2023-03-01');

  assert.equal(findRangeStartIndexForYears(historyDates, 1), 5);
  assert.equal(findRangeStartIndexForYears(historyDates, 3), 4);
  assert.equal(findRangeStartIndexForYears(historyDates, 5), 3);
  assert.equal(findRangeStartIndexForYears(historyDates, 10), 2);
  assert.equal(findRangeStartIndexForYears(historyDates, 'all'), 0);

  assert.equal(isChartRangePresetAvailable(historyDates, 10), true);
  assert.equal(isChartRangePresetAvailable(dates, 1), true);
  assert.equal(isChartRangePresetAvailable(dates, 3), false);
  assert.equal(isChartRangePresetAvailable(dates, 5), false);
  assert.equal(getChartRangePresetRange(dates, 3), null);
  assert.deepEqual(getChartRangePresetRange(historyDates, 5), {
    startIndex: 3,
    endIndex: 6,
    presetId: '5Y',
    isFullRange: false,
  });
});

test('default chart range prefers five years and falls back to full history', () => {
  assert.deepEqual(resolveDefaultChartRange(historyDates, 5), {
    startIndex: 3,
    endIndex: 6,
    presetId: '5Y',
    isFullRange: false,
  });
  assert.deepEqual(resolveDefaultChartRange(dates, 5), {
    startIndex: 0,
    endIndex: dates.length - 1,
    presetId: 'all',
    isFullRange: true,
  });
  assert.deepEqual(resolveDefaultChartRange(historyDates, 'all'), {
    startIndex: 0,
    endIndex: 6,
    presetId: 'all',
    isFullRange: true,
  });
  assert.equal(resolveDefaultChartRange([], 5).presetId, 'all');
});

test('deriveRangePreset reports active preset or custom range', () => {
  assert.equal(deriveRangePreset(historyDates, 0, 6), 'all');
  assert.equal(deriveRangePreset(historyDates, 3, 6), '5Y');
  assert.equal(deriveRangePreset(historyDates, 5, 6), '1Y');
  assert.equal(deriveRangePreset(historyDates, 4, 5), 'custom');
  assert.equal(deriveRangePreset(historyDates, 2, 6), '10Y');
  assert.equal(deriveRangePreset([], 0, 0), 'all');
});
