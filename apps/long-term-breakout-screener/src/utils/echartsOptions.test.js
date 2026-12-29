import test from 'node:test';
import assert from 'node:assert/strict';
import { axisLabelColor, baseGrid, clamp, ensureArray, toFiniteNumber, tooltipBase } from './echartsOptions.js';

test('toFiniteNumber returns finite numbers or null', () => {
  assert.equal(toFiniteNumber(1.2), 1.2);
  assert.equal(toFiniteNumber('3'), 3);
  assert.equal(toFiniteNumber(null), null);
  assert.equal(toFiniteNumber(undefined), null);
  assert.equal(toFiniteNumber(NaN), null);
  assert.equal(toFiniteNumber(Infinity), null);
});

test('clamp clamps finite values and passes through invalid inputs', () => {
  assert.equal(clamp(5, 1, 10), 5);
  assert.equal(clamp(-1, 0, 10), 0);
  assert.equal(clamp(11, 0, 10), 10);
  assert.equal(clamp(NaN, 0, 10), NaN);
});

test('baseGrid and tooltipBase return expected defaults', () => {
  assert.deepEqual(baseGrid(), { left: 60, right: 20, top: 24, bottom: 28, containLabel: false });
  assert.deepEqual(baseGrid({ left: 10 }), { left: 10, right: 20, top: 24, bottom: 28, containLabel: false });
  const t = tooltipBase();
  assert.equal(t.trigger, 'axis');
  assert.equal(t.confine, true);
  assert.equal(t.axisPointer.type, 'cross');
});

test('ensureArray normalizes values', () => {
  assert.deepEqual(ensureArray([1]), [1]);
  assert.deepEqual(ensureArray(null), []);
  assert.deepEqual(ensureArray('x'), []);
  assert.equal(axisLabelColor(), '#7a766f');
});
