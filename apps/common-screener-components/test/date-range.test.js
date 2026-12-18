import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveVisibleDateRange } from '../src/charts/dateRange.js';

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
