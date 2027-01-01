import test from 'node:test';
import assert from 'node:assert/strict';
import { buildStockPriceVolumeOption } from './stockPriceChartOptions.js';

const rows = [
  { date: '2024-01-05', open: 10, high: 12, low: 9, close: 11, volume: 100, supertrend: 9.5, supertrendDirection: 'UP', ema50: 10.5, ema50High: 11, ema50Low: 10, momentumScore: 70 },
  { date: '2024-01-12', open: 11, high: 13, low: 10, close: 12, volume: 200, supertrend: 10, supertrendDirection: 'UP', ema50: 10.8, ema50High: 11.2, ema50Low: 10.2, momentumScore: 75 },
  { date: '2024-01-19', open: 12, high: 12.5, low: 10.5, close: 10.8, volume: 150, supertrend: 11.5, supertrendDirection: 'DOWN', ema50: 11, ema50High: 11.4, ema50Low: 10.4, momentumScore: 60 },
];

test('buildStockPriceVolumeOption returns option with price and volume grids/series', () => {
  const { option, height, dates } = buildStockPriceVolumeOption({
    rows,
    weeklyRows: rows,
    breakouts: [],
    peaks: [],
    asOfWeek: '2024-01-19',
    duration: 'weekly',
    chartStyle: 'candles',
    indicatorVisibility: { supertrend: true, ema50High: true, ema50Close: true, ema50Low: true },
    priceScaleMode: 'linear',
    rangeStartIndex: 0,
    rangeEndIndex: 2,
  });
  assert.equal(dates.length, 3);
  assert.ok(height > 300);
  assert.equal(option.grid.length, 2);
  assert.ok(option.series.some((s) => s.type === 'candlestick'));
  assert.ok(option.series.some((s) => s.id === 'volume'));
  assert.ok(option.series.some((s) => s.id === 'st-up'));
});

test('buildStockPriceVolumeOption uses custom series for volume candles', () => {
  const { option } = buildStockPriceVolumeOption({ rows, weeklyRows: rows, chartStyle: 'volumeCandles', priceScaleMode: 'linear' });
  const custom = option.series.find((s) => s.id === 'price-candles');
  assert.ok(custom);
  assert.equal(custom.type, 'custom');
  assert.equal(typeof custom.renderItem, 'function');
});

test('buildStockPriceVolumeOption handles empty and invalid volume safely', () => {
  const bad = [{ date: '2024-01-05', close: 10, volume: null }];
  const { option } = buildStockPriceVolumeOption({ rows: bad, weeklyRows: bad, chartStyle: 'closeLine', priceScaleMode: 'linear' });
  assert.ok(option.series.some((s) => s.id === 'price-close'));
});

test('buildStockPriceVolumeOption returns independently renderable price and volume panes', () => {
  const price = buildStockPriceVolumeOption({
    rows,
    weeklyRows: rows,
    pane: 'price',
  });
  const volume = buildStockPriceVolumeOption({
    rows,
    weeklyRows: rows,
    pane: 'volume',
  });

  assert.equal(price.height, null);
  assert.equal(price.option.grid.length, 1);
  assert.ok(price.option.series.some((series) => series.id === 'price-close'));
  assert.ok(price.option.series.every((series) => series.xAxisIndex === 0 && series.yAxisIndex === 0));
  assert.ok(!price.option.series.some((series) => series.id === 'volume'));

  assert.equal(volume.height, null);
  assert.equal(volume.option.grid.length, 1);
  assert.ok(volume.option.series.some((series) => series.id === 'volume'));
  assert.ok(volume.option.series.every((series) => series.xAxisIndex === 0 && series.yAxisIndex === 0));
  assert.ok(!volume.option.series.some((series) => series.id === 'price-close'));
});
