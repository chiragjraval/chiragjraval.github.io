import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseWeekly,
  parseQuarterly,
  buildChartData,
  buildTrendRuns,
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
  formatTrend,
  formatExitLabel,
} from './formatting.js';

test('columnar detail parsing maps columns to objects and nulls', () => {
  const detail = {
    entity: { companyCode: 'ABC' },
    asOfWeek: '2026-01-15',
    weekly: {
      columns: ['date', 'price', 'ema50', 'volume', 'volumeEma50', 'supertrend', 'trend', 'momentumScore'],
      rows: [
        ['2026-01-08', 100.5, null, 1000, 900.5, null, 0, null],
        ['2026-01-15', 110, 105.2, null, null, 101.5, 1, 72.3],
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
    supertrend: null,
    trend: 0,
    momentumScore: null,
  });
  assert.equal(weekly[1].price, 110);
  assert.equal(weekly[1].ema50, 105.2);
  assert.equal(weekly[1].volume, null);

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

test('trend runs split contiguous supertrend directions and include boundary continuity', () => {
  const weekly = [
    { date: '1', supertrend: 10, trend: 1 },
    { date: '2', supertrend: 11, trend: 1 },
    { date: '3', supertrend: 12, trend: -1 },
    { date: '4', supertrend: 13, trend: -1 },
    { date: '5', supertrend: null, trend: 0 },
    { date: '6', supertrend: 14, trend: 1 },
  ];
  const runs = buildTrendRuns(weekly);
  assert.equal(runs.length, 3);
  assert.deepEqual(runs[0].rows.map((row) => row.date), ['1', '2']);
  assert.deepEqual(runs[1].rows.map((row) => row.date), ['2', '3', '4']);
  assert.deepEqual(runs[2].rows.map((row) => row.date), ['6']);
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
  assert.equal(formatTrend(1), 'Uptrend');
  assert.equal(formatTrend(-1), 'Downtrend');
  assert.equal(formatTrend(0), 'Neutral');
  assert.equal(formatTrend(null), '—');
  assert.equal(formatExitLabel({ isLongTerm: false, returnPct: 10 }), null);
  assert.equal(
    formatExitLabel({
      isLongTerm: true,
      status: 'CLOSED',
      returnPct: 25.5,
      cagrPct: 12.25,
    }),
    'Total +25.50% · CAGR +12.25%',
  );
  assert.equal(
    formatExitLabel({
      isLongTerm: true,
      status: 'OPEN',
      returnPct: 0.6,
      cagrPct: 36.36,
    }),
    'OPEN · Total +0.60% · CAGR +36.36%',
  );
});
