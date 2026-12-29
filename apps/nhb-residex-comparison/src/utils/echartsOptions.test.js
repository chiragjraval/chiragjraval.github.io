import test from 'node:test';
import assert from 'node:assert/strict';
import { ensureArray, formatQuarterLabel, toFiniteNumber } from './echartsOptions.js';

test('toFiniteNumber returns finite numbers or null', () => {
  assert.equal(toFiniteNumber(1.2), 1.2);
  assert.equal(toFiniteNumber('3'), 3);
  assert.equal(toFiniteNumber(null), null);
  assert.equal(toFiniteNumber('bad'), null);
});

test('ensureArray normalizes values', () => {
  assert.deepEqual(ensureArray([1]), [1]);
  assert.deepEqual(ensureArray(undefined), []);
});

test('formatQuarterLabel formats ISO quarter-end dates', () => {
  assert.equal(formatQuarterLabel('2024-03-31'), '2024 Q1');
  assert.equal(formatQuarterLabel('2024-12-31'), '2024 Q4');
  assert.equal(formatQuarterLabel(''), '');
});
