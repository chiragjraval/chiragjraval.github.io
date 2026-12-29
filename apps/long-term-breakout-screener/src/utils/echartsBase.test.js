import test from 'node:test';
import assert from 'node:assert/strict';
import { echarts } from '../components/charts/echartsBase.js';

test('echarts core module exports expected API', () => {
  assert.equal(typeof echarts.init, 'function');
  assert.equal(typeof echarts.connect, 'function');
  assert.equal(typeof echarts.use, 'function');
});
