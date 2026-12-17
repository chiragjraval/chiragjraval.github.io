import test from 'node:test';
import assert from 'node:assert/strict';
import {
  toggleFilterValue,
  clampNumber,
  isValidDateRange,
  normalizeDateRange,
  compareValues,
  sortRows,
} from '../src/components/filterHelpers.js';
import { badgeToneForStatus } from '../src/components/badgeTone.js';

test('filter helpers toggle, clamp and validate ranges', () => {
  assert.deepEqual(toggleFilterValue([], 2025), [2025]);
  assert.deepEqual(toggleFilterValue([2025], 2026), [2025, 2026]);
  assert.deepEqual(toggleFilterValue([2025, 2026], 2025), [2026]);
  assert.deepEqual(toggleFilterValue(null, 'X'), ['X']);

  assert.equal(clampNumber(120, 0, 100, 0), 100);
  assert.equal(clampNumber(-5, 0, 100, 0), 0);
  assert.equal(clampNumber('50', 0, 100, 0), 50);
  assert.equal(clampNumber('oops', 0, 100, 7), 7);

  assert.equal(isValidDateRange('2026-01-01', '2026-02-01'), true);
  assert.equal(isValidDateRange('2026-03-01', '2026-02-01'), false);
  assert.equal(isValidDateRange('', '2026-02-01'), true);
  assert.deepEqual(normalizeDateRange({ start: '2026-03-01', end: '2026-02-01' }), {
    start: '2026-02-01',
    end: '2026-03-01',
  });
});

test('sortRows sorts strings, numbers/dates and keeps empty values last', () => {
  assert.equal(compareValues(null, 2), 1);
  assert.equal(compareValues(2, null), -1);
  assert.equal(compareValues(null, null), 0);
  assert.equal(compareValues(2, 10), -8);
  assert.equal(compareValues(true, false), 1);
  assert.equal(compareValues('2025-12-01', '2026-01-01') < 0, true);

  const columns = [
    { key: 'year', accessor: (row) => row.year },
    { key: 'value', accessor: (row) => row.value },
  ];
  const rows = [
    { id: 'a', year: 2025, value: 5 },
    { id: 'b', year: 2026, value: null },
    { id: 'c', year: 2026, value: 20 },
  ];
  assert.deepEqual(
    sortRows(rows, columns, { key: 'year', direction: 'desc' }).map((row) => row.id),
    ['b', 'c', 'a'],
  );
  assert.deepEqual(
    sortRows(rows, columns, { key: 'value', direction: 'asc' }).map((row) => row.id),
    ['a', 'c', 'b'],
  );
  assert.deepEqual(sortRows(rows, columns, null).map((row) => row.id), ['a', 'b', 'c']);
});

test('badgeToneForStatus maps known statuses and overrides', () => {
  assert.equal(badgeToneForStatus('OPEN'), 'positive');
  assert.equal(badgeToneForStatus('BROKEN'), 'warning');
  assert.equal(badgeToneForStatus('LONG-TERM'), 'brand');
  assert.equal(badgeToneForStatus('closed'), 'neutral');
  assert.equal(badgeToneForStatus('OPEN', 'warning'), 'warning');
  assert.equal(badgeToneForStatus(undefined), 'neutral');
});
