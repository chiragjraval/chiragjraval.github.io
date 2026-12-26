import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseWeekly,
  parseDaily,
  parseQuarterly,
  buildChartData,
  buildBreakoutMatches,
} from './detailData.js';
import {
  splitPlotHeight,
  buildDateTicks,
  computeBarWidth,
  clampLabelPosition,
} from './chartLayout.js';
import {
  formatScore,
  formatDateTime,
  formatMonthYear,
  formatExitLabel,
} from './formatting.js';

test('columnar detail parsing maps columns to objects and nulls', () => {
  const detail = {
    entity: { companyCode: 'ABC' },
    asOfWeek: '2026-01-15',
    weekly: {
      columns: ['date', 'price', 'ema50', 'volume', 'volumeEma50', 'momentumScore'],
      rows: [
        ['2026-01-08', 100.5, null, 1000, 900.5, null],
        ['2026-01-15', 110, 105.2, null, null, 72.3],
      ],
    },
    quarterly: {
      columns: ['date', 'salesTtm', 'netProfitTtm', 'salesDurability', 'netProfitDurability', 'fundamentalsScore'],
      rows: [
        ['2025-09-30', 1000, 200, 80, 70, 75],
      ],
    },
    peaks: [{ peakDate: '2025-01-01', peakPrice: 99, status: 'UNBROKEN' }],
    breakouts: [],
  };
  const weekly = parseWeekly(detail);
  assert.equal(weekly.length, 2);
  assert.deepEqual(weekly[0], {
    date: '2026-01-08',
    price: 100.5,
    ema50: null,
    volume: 1000,
    volumeEma50: 900.5,
    momentumScore: null,
  });
  assert.equal(weekly[1].price, 110);
  assert.equal(weekly[1].ema50, 105.2);
  assert.equal(weekly[1].volume, null);
  assert.equal(weekly[1].momentumScore, 72.3);

  const quarterly = parseQuarterly(detail);
  assert.deepEqual(quarterly, [{
    date: '2025-09-30',
    salesTtm: 1000,
    netProfitTtm: 200,
    salesDurability: 80,
    netProfitDurability: 70,
    fundamentalsScore: 75,
  }]);

  const chart = buildChartData(detail);
  assert.deepEqual(chart.weeklyDates, ['2026-01-08', '2026-01-15']);
  assert.deepEqual(chart.quarterlyDates, ['2025-09-30']);
  assert.equal(chart.peaks.length, 1);
  assert.deepEqual(parseQuarterly({}), []);
});

test('parseDaily parses schema-4 OHLCV indicator fields and normalizes directions', () => {
  const dailyDocument = {
    schemaVersion: 4,
    daily: {
      columns: [
        'date',
        'open',
        'high',
        'low',
        'close',
        'volume',
        'ema50High',
        'ema50Low',
        'ema50',
        'supertrend',
        'supertrendDirection',
      ],
      rows: [
        ['2026-01-02', 100, 105, 99, 104, 1500, null, null, null, null, null],
        ['2026-01-05', '101', '106', '100', '105.5', '1600', '106.1', '100.2', '103.3', '99.5', ' down '],
      ],
    },
  };
  const daily = parseDaily(dailyDocument);
  assert.deepEqual(daily[0], {
    date: '2026-01-02',
    open: 100,
    high: 105,
    low: 99,
    close: 104,
    volume: 1500,
    ema50High: null,
    ema50Low: null,
    ema50: null,
    supertrend: null,
    supertrendDirection: null,
  });
  assert.deepEqual(daily[1], {
    date: '2026-01-05',
    open: 101,
    high: 106,
    low: 100,
    close: 105.5,
    volume: 1600,
    ema50High: 106.1,
    ema50Low: 100.2,
    ema50: 103.3,
    supertrend: 99.5,
    supertrendDirection: 'DOWN',
  });
  assert.deepEqual(parseDaily({}), []);
  assert.deepEqual(parseDaily(null), []);

  const chart = buildChartData({ asOfWeek: '2026-01-05', weekly: { columns: [], rows: [] } }, dailyDocument);
  assert.deepEqual(chart.dailyDates, ['2026-01-02', '2026-01-05']);
  assert.deepEqual(chart.daily, daily);
  assert.deepEqual(buildChartData({ weekly: { columns: [], rows: [] } }, null).daily, []);
});

test('parseDaily remains compatible with legacy schema-3 daily documents without indicator columns', () => {
  const legacyDaily = {
    schemaVersion: 3,
    daily: {
      columns: ['date', 'open', 'high', 'low', 'close', 'volume'],
      rows: [['2026-01-02', 100, 105, 99, 104, 1500]],
    },
  };
  assert.deepEqual(parseDaily(legacyDaily), [
    {
      date: '2026-01-02',
      open: 100,
      high: 105,
      low: 99,
      close: 104,
      volume: 1500,
    },
  ]);
});

test('breakout matches include entry/exit dates and dates inside a trade', () => {
  const breakouts = [
    { eventId: 'a', breakoutDate: '2026-01-01', exitDate: '2026-03-01' },
    { eventId: 'b', breakoutDate: '2026-02-01', exitDate: null },
  ];
  assert.deepEqual(
    buildBreakoutMatches(breakouts, '2026-01-01').map((event) => event.eventId),
    ['a'],
  );
  assert.deepEqual(
    buildBreakoutMatches(breakouts, '2026-02-15').map((event) => event.eventId),
    ['a'],
  );
  assert.deepEqual(
    buildBreakoutMatches(breakouts, '2026-03-01').map((event) => event.eventId),
    ['a'],
  );
  assert.deepEqual(
    buildBreakoutMatches(breakouts, '2026-02-01').map((event) => event.eventId),
    ['a', 'b'],
  );
  assert.deepEqual(buildBreakoutMatches(breakouts, '2026-04-01'), []);
});

test('chart layout helpers split panes, place date ticks and size bars', () => {
  const panes = splitPlotHeight({ top: 28, height: 480 }, [0.56, 0.22, 0.22], 22);
  assert.equal(panes.length, 3);
  assert.equal(panes[0].top, 28);
  assert.ok(Math.abs(panes[2].bottom - 508) < 1e-9);
  assert.ok(Math.abs(panes[1].top - panes[0].bottom - 22) < 1e-9);

  const dates = ['2020-01-01', '2021-01-01', '2022-01-01', '2023-01-01', '2024-01-01'];
  const ticks = buildDateTicks(dates, (date) => Number(date.slice(0, 4)), 3);
  assert.deepEqual(ticks.map((tick) => tick.date), ['2020-01-01', '2022-01-01', '2024-01-01']);
  assert.deepEqual(ticks.map((tick) => tick.anchor), ['start', 'middle', 'end']);
  assert.deepEqual(buildDateTicks([], () => 0), []);

  assert.equal(computeBarWidth([0, 10, 20], { min: 1, max: 6, ratio: 0.5 }), 5);
  assert.equal(computeBarWidth([0, 2], { min: 1, max: 6, ratio: 0.5 }), 1);
  assert.equal(computeBarWidth([], { min: 1, max: 6 }), 6);
  assert.ok(Math.abs(
    computeBarWidth([0, 20, 40], { min: 3, max: 18, ratio: 0.62 }) - 12.4,
  ) < 1e-9);
  assert.ok(Math.abs(
    computeBarWidth([0, 6, 12], { min: 3, max: 18, ratio: 0.62, maxGapRatio: 0.78 }) - 3.72,
  ) < 1e-9);
  assert.ok(Math.abs(
    computeBarWidth([0, 2, 4], { min: 3, max: 18, ratio: 0.62, maxGapRatio: 0.78 }) - 1.56,
  ) < 1e-9);
  assert.equal(clampLabelPosition(5, 0, 10), 5);
  assert.equal(clampLabelPosition(-5, 0, 10), 0);
  assert.equal(clampLabelPosition(15, 0, 10), 10);
});

test('LTB formatting helpers handle nulls and labels', () => {
  assert.equal(formatScore(72.34), '72.3');
  assert.equal(formatScore(null), '—');
  assert.equal(formatDateTime('2026-12-18T00:37:33'), '18 Dec 2026 · 00:37');
  assert.equal(formatDateTime(''), '—');
  assert.equal(formatMonthYear('2026-12-11'), 'Dec 2026');
  assert.equal(formatMonthYear(''), '—');
  assert.equal(
    formatExitLabel({
      isLongTerm: false,
      status: 'OPEN',
      returnPct: 10,
    }),
    'OPEN · Total +10.00%',
  );
  assert.equal(
    formatExitLabel({
      isLongTerm: true,
      status: 'CLOSED',
      returnPct: 25.5,
    }),
    'Total +25.50%',
  );
  assert.equal(
    formatExitLabel({
      isLongTerm: true,
      status: 'OPEN',
      returnPct: 0.6,
    }),
    'OPEN · Total +0.60%',
  );
  assert.equal(formatExitLabel({ status: 'OPEN', returnPct: null }), null);
  assert.equal(formatExitLabel(null), null);
});
