import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAlignedAnalysisTimeDomain,
  buildBenchmarkYearlyReturns,
  buildWeeklyOpenTradeSeries,
  buildYearDomain,
  buildYearlyBreakoutMetrics,
  filterAnalysisWeeklyDates,
  findBenchmarkIndexSummary,
  getAnalysisYearDomain,
  yearCenterDate,
} from './analysisMetrics.js';

const events = [
  {
    eventId: 'a1',
    screenerCompanyId: '1',
    breakoutDate: '2024-01-05',
    breakoutYear: 2024,
    isAth: true,
    status: 'CLOSED',
    exitDate: '2024-01-19',
    returnPct: 20,
  },
  {
    eventId: 'a2',
    screenerCompanyId: '1',
    breakoutDate: '2024-01-12',
    breakoutYear: 2024,
    isAth: false,
    status: 'OPEN',
    exitDate: null,
    returnPct: -10,
  },
  {
    eventId: 'b1',
    screenerCompanyId: '2',
    breakoutDate: '2025-01-03',
    breakoutYear: 2025,
    isAth: true,
    status: 'CLOSED',
    exitDate: '2025-01-10',
    returnPct: null,
  },
  {
    eventId: 'b2',
    screenerCompanyId: '3',
    breakoutDate: '2025-01-10',
    breakoutYear: 2025,
    isAth: false,
    status: 'CLOSED',
    exitDate: '2025-01-17',
    returnPct: 5,
  },
];

test('buildYearDomain and yearCenterDate normalize breakout years', () => {
  assert.deepEqual(buildYearDomain(events), [2024, 2025]);
  assert.deepEqual(buildYearDomain([
    { breakoutDate: '2023-04-01' },
    { breakoutYear: 2025 },
    { breakoutDate: null },
  ]), [2023, 2025]);
  assert.equal(yearCenterDate(2024), '2024-07-01');
  assert.equal(yearCenterDate(null), null);
});

test('getAnalysisYearDomain and weekly filtering respect local analysis filters', () => {
  assert.deepEqual(getAnalysisYearDomain(events, { years: [2025] }), [2025]);
  assert.deepEqual(getAnalysisYearDomain(events, {
    dateRange: { start: '2024-06-01', end: '2025-12-31' },
  }), [2024, 2025]);
  assert.deepEqual(getAnalysisYearDomain(events, {
    dateRange: { start: '2025-12-31', end: '2025-01-01' },
  }), []);

  const weeklyDates = [
    '2024-01-05',
    '2024-12-27',
    '2025-01-03',
    '2025-12-26',
    '2026-01-02',
  ];
  assert.deepEqual(
    filterAnalysisWeeklyDates(weeklyDates, { years: [2024, 2026] }),
    ['2024-01-05', '2024-12-27', '2026-01-02'],
  );
  assert.deepEqual(
    filterAnalysisWeeklyDates(weeklyDates, {
      dateRange: { start: '2025-01-01', end: '2025-12-31' },
    }),
    ['2025-01-03', '2025-12-26'],
  );

  const aligned = buildAlignedAnalysisTimeDomain(
    ['2024-01-05', '2024-12-27', '2026-01-02'],
    [2024, 2026],
  );
  assert.deepEqual(aligned.dates, [
    '2024-01-05',
    '2024-07-01',
    '2024-12-27',
    '2026-01-02',
    '2026-07-01',
  ]);
  assert.deepEqual(aligned.domain, ['2024-01-05', '2026-07-01']);
  assert.deepEqual(buildAlignedAnalysisTimeDomain([], []), {
    dates: [],
    domain: [null, null],
  });
});

test('buildYearlyBreakoutMetrics includes zero years and non-null return averages', () => {
  const metrics = buildYearlyBreakoutMetrics(events, [2023, 2024, 2025]);
  assert.equal(metrics.length, 3);

  assert.deepEqual(metrics[0], {
    year: 2023,
    date: '2023-07-01',
    total: 0,
    athCount: 0,
    nonAthCount: 0,
    athShare: 0,
    openCount: 0,
    closedCount: 0,
    wins: 0,
    returnsCount: 0,
    avgReturn: null,
    winRate: null,
    uniqueCompanies: 0,
  });

  const y2024 = metrics[1];
  assert.equal(y2024.total, 2);
  assert.equal(y2024.athCount, 1);
  assert.equal(y2024.nonAthCount, 1);
  assert.equal(y2024.athShare, 50);
  assert.equal(y2024.openCount, 1);
  assert.equal(y2024.closedCount, 1);
  assert.equal(y2024.returnsCount, 2);
  assert.equal(y2024.wins, 1);
  assert.equal(y2024.avgReturn, 5);
  assert.equal(y2024.winRate, 50);
  assert.equal(y2024.uniqueCompanies, 1);

  const y2025 = metrics[2];
  assert.equal(y2025.total, 2);
  assert.equal(y2025.returnsCount, 1);
  assert.equal(y2025.avgReturn, 5);
  assert.equal(y2025.winRate, 100);
  assert.equal(y2025.uniqueCompanies, 2);
});

test('buildBenchmarkYearlyReturns uses prior-year close and omits missing base years', () => {
  const benchmark = buildBenchmarkYearlyReturns([
    { date: '2024-12-27', price: 120 },
    { date: '2023-12-29', price: 100 },
    { date: '2024-06-28', price: 110 },
    { date: '2025-03-28', price: 90 },
  ], [2023, 2024, 2025]);
  assert.equal(benchmark.length, 3);
  assert.equal(benchmark[0].year, 2023);
  assert.equal(benchmark[0].returnPct, null);
  assert.equal(benchmark[1].year, 2024);
  assert.equal(benchmark[1].returnPct, 20);
  assert.equal(benchmark[1].close, 120);
  assert.equal(benchmark[1].baseClose, 100);
  assert.equal(benchmark[2].year, 2025);
  assert.equal(benchmark[2].returnPct, -25);
  assert.equal(benchmark[2].close, 90);
  assert.equal(benchmark[2].baseClose, 120);
});

test('buildWeeklyOpenTradeSeries includes breakout and exit weeks and unique companies', () => {
  const weeklyDates = [
    '2024-01-05',
    '2024-01-12',
    '2024-01-19',
    '2024-01-26',
    '2025-01-03',
    '2025-01-10',
    '2025-01-17',
    '2025-01-24',
  ];
  const series = buildWeeklyOpenTradeSeries(events, weeklyDates);
  assert.equal(series.weeks.length, 8);
  assert.equal(series.peakOpenCount, 3);
  assert.equal(series.peakOpenDate, '2025-01-10');
  assert.equal(series.currentOpenCount, 1);
  assert.equal(series.latestDate, '2025-01-24');

  assert.deepEqual(series.weeks[0], {
    date: '2024-01-05',
    openCount: 1,
    uniqueCompanies: 1,
    newEntries: 1,
    exits: 0,
  });
  assert.deepEqual(series.weeks[1], {
    date: '2024-01-12',
    openCount: 2,
    uniqueCompanies: 1,
    newEntries: 1,
    exits: 0,
  });
  assert.deepEqual(series.weeks[2], {
    date: '2024-01-19',
    openCount: 2,
    uniqueCompanies: 1,
    newEntries: 0,
    exits: 1,
  });
  assert.deepEqual(series.weeks[5], {
    date: '2025-01-10',
    openCount: 3,
    uniqueCompanies: 3,
    newEntries: 1,
    exits: 1,
  });
  assert.deepEqual(series.weeks[6], {
    date: '2025-01-17',
    openCount: 2,
    uniqueCompanies: 2,
    newEntries: 0,
    exits: 1,
  });
  assert.equal(buildWeeklyOpenTradeSeries([], []).peakOpenCount, 0);
});

test('findBenchmarkIndexSummary matches benchmark id by entity id or indexId', () => {
  const summary = {
    benchmark: { id: 'nifty-500', name: 'NIFTY 500' },
    indices: [
      { id: 'index:nifty-50', indexId: 'nifty-50', name: 'NIFTY 50' },
      {
        id: 'index:nifty-500',
        indexId: 'nifty-500',
        name: 'NIFTY 500',
        detailFile: 'details/indices/nifty-500.json',
      },
    ],
  };
  assert.equal(
    findBenchmarkIndexSummary(summary).detailFile,
    'details/indices/nifty-500.json',
  );
  assert.equal(
    findBenchmarkIndexSummary({
      benchmark: { id: 'nifty-500' },
      indices: [{ id: 'custom', indexId: 'nifty-500', detailFile: 'x.json' }],
    }).detailFile,
    'x.json',
  );
  assert.equal(findBenchmarkIndexSummary({ benchmark: { id: 'missing' }, indices: [] }), null);
  assert.equal(findBenchmarkIndexSummary(null), null);
});
