import test from 'node:test';
import assert from 'node:assert/strict';
import { formatPrice } from '../../../common-screener-components/src/charts/format.js';
import {
  buildStockTooltipModel,
  formatSupertrendValue,
} from './stockTooltip.js';

const weekly = [
  {
    date: '2025-10-03',
    price: 100,
    open: 98,
    high: 101,
    low: 97,
    close: 100,
    volume: 1000,
    ema50High: 102.5,
    ema50: 99.5,
    ema50Low: 96.5,
    supertrend: 95.25,
    supertrendDirection: 'up',
    volumeEma50: 850,
    momentumScore: 64.2,
  },
  {
    date: '2025-10-10',
    price: 132,
    open: 130,
    high: 133,
    low: 129,
    close: 132,
    volume: 2000,
    ema50High: null,
    ema50: null,
    ema50Low: null,
    supertrend: null,
    supertrendDirection: null,
    volumeEma50: 900,
    momentumScore: 70,
  },
];

const weeklyDates = weekly.map((row) => row.date);
const daily = [
  {
    date: '2025-10-07',
    open: 110,
    high: 112,
    low: 109,
    close: 111,
    volume: 500,
    ema50High: 111.5,
    ema50: 110.5,
    ema50Low: 109.5,
    supertrend: 108.75,
    supertrendDirection: 'DOWN',
  },
  {
    date: '2025-10-08',
    open: 111,
    high: 113,
    low: 110,
    close: 112,
    volume: null,
    ema50High: Infinity,
    ema50: undefined,
    ema50Low: NaN,
    supertrend: Infinity,
    supertrendDirection: 'UP',
  },
];
const dailyDates = daily.map((row) => row.date);
const quarterly = [
  { date: '2025-06-30', salesTtm: 1000 },
  { date: '2025-09-30', salesTtm: 1200 },
];
const quarterlyDates = quarterly.map((row) => row.date);
const breakouts = [
  {
    eventId: 'trade-1',
    breakoutDate: '2025-10-03',
    exitDate: '2025-10-10',
    status: 'CLOSED',
  },
];

test('stock tooltip model exposes weekly OHLC, Supertrend, HLC EMAs, quarterly floor join, and matches', () => {
  const model = buildStockTooltipModel({
    activeDate: '2025-10-03',
    weekly,
    weeklyDates,
    quarterly,
    quarterlyDates,
    breakouts,
    duration: 'weekly',
  });

  assert.equal(model.isDaily, false);
  assert.deepEqual(model.ohlc, { open: 98, high: 101, low: 97, close: 100 });
  assert.equal(model.close, 100);
  assert.equal(model.volume, 1000);
  assert.equal(model.weeklyRow.date, '2025-10-03');
  assert.equal(model.weeklyRow.volumeEma50, 850);
  assert.equal(model.weeklyRow.momentumScore, 64.2);
  assert.equal(model.quarterRow.date, '2025-09-30');
  assert.deepEqual(model.indicators, [
    {
      key: 'supertrend',
      label: 'Supertrend',
      visible: true,
      value: 95.25,
      direction: 'UP',
    },
    { key: 'ema50High', label: 'EMA 50 high', visible: true, value: 102.5 },
    { key: 'ema50Close', label: 'EMA 50 close', visible: true, value: 99.5 },
    { key: 'ema50Low', label: 'EMA 50 low', visible: true, value: 96.5 },
  ]);
  assert.equal(formatSupertrendValue(model.indicators[0]), '95.25 \u2014 UP');
  assert.deepEqual(model.matches.map((event) => event.eventId), ['trade-1']);
});

test('stock tooltip model filters hidden indicators while retaining raw indicator data', () => {
  const model = buildStockTooltipModel({
    activeDate: '2025-10-03',
    weekly,
    weeklyDates,
    indicatorVisibility: {
      supertrend: false,
      ema50High: true,
      ema50Close: false,
      ema50Low: true,
    },
  });
  assert.deepEqual(
    model.visibleIndicators.map((indicator) => indicator.key),
    ['ema50High', 'ema50Low'],
  );
  assert.deepEqual(
    model.indicators.map((indicator) => indicator.visible),
    [false, true, false, true],
  );
});

test('stock tooltip model reports missing and non-finite indicators as null values', () => {
  const weeklyMissing = buildStockTooltipModel({
    activeDate: '2025-10-10',
    weekly,
    weeklyDates,
  });
  assert.equal(weeklyMissing.activeRow.date, '2025-10-10');
  assert.deepEqual(
    weeklyMissing.indicators.map((indicator) => indicator.value),
    [null, null, null, null],
  );
  assert.equal(weeklyMissing.indicators[0].direction, null);
  assert.equal(formatSupertrendValue(weeklyMissing.indicators[0]), formatPrice(null));

  const dailyNonFinite = buildStockTooltipModel({
    activeDate: '2025-10-08',
    weekly,
    weeklyDates,
    daily,
    dailyDates,
    duration: 'daily',
  });
  assert.equal(dailyNonFinite.activeRow.date, '2025-10-08');
  assert.equal(dailyNonFinite.volume, null);
  assert.equal(dailyNonFinite.ohlc.close, 112);
  assert.deepEqual(
    dailyNonFinite.indicators.map((indicator) => indicator.value),
    [null, null, null, null],
  );
  assert.equal(dailyNonFinite.indicators[0].direction, null);

  const nonPositive = buildStockTooltipModel({
    activeDate: '2025-10-03',
    weekly: [{
      date: '2025-10-03',
      price: 100,
      supertrend: 0,
      supertrendDirection: 'UP',
      ema50High: -1,
      ema50: 0,
      ema50Low: Infinity,
    }],
    weeklyDates: ['2025-10-03'],
  });
  assert.deepEqual(
    nonPositive.indicators.map((indicator) => indicator.value),
    [null, null, null, null],
  );
  assert.equal(nonPositive.indicators[0].direction, null);
  assert.equal(formatSupertrendValue({ value: -5, direction: 'UP' }), formatPrice(null));
});

test('stock tooltip model uses daily rows while retaining nearest weekly metrics and falls back to weekly', () => {
  const model = buildStockTooltipModel({
    activeDate: '2025-10-07',
    weekly,
    weeklyDates,
    daily,
    dailyDates,
    quarterly,
    quarterlyDates,
    duration: 'daily',
  });
  assert.equal(model.isDaily, true);
  assert.equal(model.activeRow.date, '2025-10-07');
  assert.deepEqual(model.ohlc, { open: 110, high: 112, low: 109, close: 111 });
  assert.equal(model.volume, 500);
  assert.equal(model.weeklyRow.date, '2025-10-10');
  assert.equal(model.weeklyRow.volumeEma50, 900);
  assert.equal(model.weeklyRow.momentumScore, 70);
  assert.deepEqual(
    model.indicators.map((indicator) => [indicator.key, indicator.value, indicator.direction]),
    [
      ['supertrend', 108.75, 'DOWN'],
      ['ema50High', 111.5, undefined],
      ['ema50Close', 110.5, undefined],
      ['ema50Low', 109.5, undefined],
    ],
  );
  assert.equal(formatSupertrendValue(model.indicators[0]), '108.75 \u2014 DOWN');

  const fallback = buildStockTooltipModel({
    activeDate: '2025-10-03',
    weekly,
    weeklyDates,
    daily: [],
    dailyDates: [],
    duration: 'daily',
  });
  assert.equal(fallback.isDaily, false);
  assert.equal(fallback.activeRow.date, '2025-10-03');
  assert.equal(fallback.quarterRow, null);
  assert.deepEqual(fallback.matches, []);
});
