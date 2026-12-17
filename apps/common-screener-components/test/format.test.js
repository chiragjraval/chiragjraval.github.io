import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatNumber,
  formatInteger,
  formatPrice,
  formatPercent,
  formatSignedPercent,
  formatCrore,
  formatDate,
  formatShortDate,
  formatQuarter,
  formatQuarterShort,
  formatDateRange,
} from '../src/charts/format.js';

test('Indian number and percent formatting', () => {
  assert.equal(formatNumber(1234567.891, 2), '12,34,567.89');
  assert.equal(formatNumber(1234, { maximumFractionDigits: 0 }), '1,234');
  assert.equal(formatInteger(1234567.8), '12,34,568');
  assert.equal(formatPrice(1872.6), '1,872.6');
  assert.equal(formatNumber(null), '—');
  assert.equal(formatNumber(NaN), '—');

  assert.equal(formatPercent(5.22), '5.22%');
  assert.equal(formatPercent(-10.8, { digits: 2 }), '-10.80%');
  assert.equal(formatSignedPercent(5.22), '+5.22%');
  assert.equal(formatSignedPercent(-10.8), '-10.80%');
  assert.equal(formatSignedPercent(0), '0.00%');
  assert.equal(formatPercent(null), '—');
  assert.equal(formatSignedPercent(12.3, 1), '+12.3%');

  assert.equal(formatCrore(1234.56), '1,234.56 Cr');
  assert.equal(formatCrore(1234.56, { digits: 0, includeUnit: false }), '1,235');
  assert.equal(formatCrore(null), '—');
});

test('date and quarter formatters use UTC and en-IN labels', () => {
  assert.equal(formatDate('2026-12-11'), '11 Dec 2026');
  assert.equal(formatShortDate('2026-12-11'), '11 Dec');
  assert.equal(formatDate(''), '—');
  assert.equal(formatDate(null), '—');
  assert.equal(formatQuarter('2026-09-30'), '2026 Q3');
  assert.equal(formatQuarter('2026-01-01'), '2026 Q1');
  assert.equal(formatQuarter('2026-12-31'), '2026 Q4');
  assert.equal(formatQuarterShort('2026-09-30'), '26 Q3');
  assert.equal(formatQuarter('bad'), 'bad');
  assert.equal(formatQuarter(null), '—');
  assert.equal(formatDateRange('2026-01-01', '2026-12-11'), '1 Jan 2026 – 11 Dec 2026');
  assert.equal(formatDateRange('', '2026-12-11'), 'Up to 11 Dec 2026');
});
