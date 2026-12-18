import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createDefaultFilters,
  getDistinctBreakoutYears,
  getMaxWeeksToBreak,
  isCustomRangeActive,
  isValidCustomRange,
  filterBreakouts,
  summarizeBreakouts,
  primaryBreakoutEvent,
  buildThisWeekRows,
  filterStocks,
  buildStockLookup,
  findStockForBreakout,
} from './breakoutFilters.js';

const events = [
  {
    eventId: 'a',
    screenerCompanyId: '1',
    companyCode: 'AAA',
    breakoutDate: '2024-03-15',
    breakoutYear: 2024,
    peakDate: '2024-01-05',
    weeksToBreak: 60,
    momentumScore: 70,
    fundamentalsScore: 80,
    returnPct: 20,
    cagrPct: 40,
    status: 'CLOSED',
  },
  {
    eventId: 'b',
    screenerCompanyId: '1',
    companyCode: 'AAA',
    breakoutDate: '2025-06-20',
    breakoutYear: 2025,
    peakDate: '2024-02-02',
    weeksToBreak: 72,
    momentumScore: 55,
    fundamentalsScore: null,
    returnPct: -5,
    cagrPct: -10,
    status: 'CLOSED',
  },
  {
    eventId: 'c',
    screenerCompanyId: '2',
    companyCode: 'BBB',
    breakoutDate: '2026-12-04',
    breakoutYear: 2026,
    peakDate: '2025-05-16',
    weeksToBreak: 81,
    momentumScore: null,
    fundamentalsScore: 95,
    returnPct: 0.6,
    cagrPct: null,
    status: 'OPEN',
  },
  {
    eventId: 'd',
    screenerCompanyId: '3',
    companyCode: 'CCC',
    breakoutDate: '2026-01-02',
    breakoutYear: 2026,
    peakDate: '2025-01-03',
    weeksToBreak: 52,
    momentumScore: 65,
    fundamentalsScore: 50,
    returnPct: null,
    cagrPct: null,
    status: 'OPEN',
  },
];

test('default filters and distinct years/max weeks', () => {
  assert.deepEqual(createDefaultFilters(), {
    years: [],
    dateRange: { start: '', end: '' },
    minWeeks: 50,
    minFundamentals: 0,
    minMomentum: 0,
  });
  assert.deepEqual(getDistinctBreakoutYears(events), [2026, 2025, 2024]);
  assert.equal(getMaxWeeksToBreak(events), 81);
  assert.equal(getMaxWeeksToBreak([]), 0);
  assert.equal(getDistinctBreakoutYears([{ breakoutDate: '2024-05-01' }])[0], 2024);
});

test('filterBreakouts handles year pills, inclusive custom ranges and thresholds', () => {
  const defaults = createDefaultFilters();
  assert.deepEqual(
    filterBreakouts(events, defaults).map((event) => event.eventId),
    ['a', 'b', 'c', 'd'],
  );
  assert.deepEqual(
    filterBreakouts(events, { ...defaults, years: [2024, 2026] }).map((event) => event.eventId),
    ['a', 'c', 'd'],
  );
  assert.deepEqual(
    filterBreakouts(events, {
      ...defaults,
      years: [2024],
      dateRange: { start: '2025-01-01', end: '2026-12-04' },
    }).map((event) => event.eventId),
    ['b', 'c', 'd'],
  );
  assert.deepEqual(
    filterBreakouts(events, {
      ...defaults,
      dateRange: { start: '2026-01-02', end: '2026-01-02' },
    }).map((event) => event.eventId),
    ['d'],
  );
  assert.deepEqual(
    filterBreakouts(events, {
      ...defaults,
      dateRange: { start: '2026-12-04', end: '' },
    }).map((event) => event.eventId),
    ['c'],
  );
  assert.deepEqual(
    filterBreakouts(events, {
      ...defaults,
      dateRange: { start: '2026-05-01', end: '2025-05-01' },
    }),
    [],
  );
  assert.equal(isCustomRangeActive({ start: '', end: '' }), false);
  assert.equal(isCustomRangeActive({ start: '2025-01-01', end: '' }), true);
  assert.equal(isValidCustomRange({ start: '2025-01-01', end: '2025-02-01' }), true);
  assert.equal(isValidCustomRange({ start: '2025-03-01', end: '2025-02-01' }), false);
});

test('threshold filters exclude nulls only when minimum is above zero', () => {
  const defaults = createDefaultFilters();
  assert.deepEqual(
    filterBreakouts(events, { ...defaults, minWeeks: 75 }).map((event) => event.eventId),
    ['c'],
  );
  assert.deepEqual(
    filterBreakouts(events, { ...defaults, minFundamentals: 60 }).map((event) => event.eventId),
    ['a', 'c'],
  );
  assert.deepEqual(
    filterBreakouts(events, { ...defaults, minMomentum: 60 }).map((event) => event.eventId),
    ['a', 'd'],
  );
  assert.deepEqual(
    filterBreakouts(events, {
      ...defaults,
      minFundamentals: 0,
      minMomentum: 0,
    }).map((event) => event.eventId),
    ['a', 'b', 'c', 'd'],
  );
});

test('summarizeBreakouts averages non-null returns and camp; handles empty sets', () => {
  const summary = summarizeBreakouts(events);
  assert.equal(summary.count, 4);
  assert.equal(summary.uniqueCompanies, 3);
  assert.equal(summary.avgReturn, (20 - 5 + 0.6) / 3);
  assert.equal(summary.avgCagr, (40 - 10) / 2);
  assert.equal(summary.returnsCount, 3);
  assert.equal(summary.wins, 2);
  assert.ok(Math.abs(summary.winRate - (2 / 3) * 100) < 1e-9);
  assert.equal(summary.openCount, 2);
  assert.equal(summary.closedCount, 2);

  assert.deepEqual(summarizeBreakouts([]), {
    count: 0,
    uniqueCompanies: 0,
    avgReturn: null,
    avgCagr: null,
    winRate: null,
    wins: 0,
    returnsCount: 0,
    openCount: 0,
    closedCount: 0,
  });
});

test('primaryBreakoutEvent sorts by weeks desc then earliest peak date', () => {
  const primary = primaryBreakoutEvent([
    { eventId: 'late', weeksToBreak: 81, peakDate: '2025-05-16' },
    { eventId: 'early', weeksToBreak: 81, peakDate: '2024-05-16' },
    { eventId: 'shorter', weeksToBreak: 60, peakDate: '2023-01-01' },
  ]);
  assert.equal(primary.eventId, 'early');
  assert.equal(primaryBreakoutEvent([]), null);
});

test('buildThisWeekRows filters long-term only, searches names/codes and keeps one row per stock', () => {
  const stocks = [
    {
      id: 'stock:1',
      screenerCompanyId: '1',
      companyCode: 'HCLTECH',
      companyName: 'HCL Technologies',
      isLongTermBreakoutThisWeek: false,
      thisWeekBreakouts: [
        {
          eventId: 's1',
          isLongTerm: false,
          weeksToBreak: 35,
          peakDate: '2026-04-10',
          breakoutDate: '2026-12-11',
          status: 'OPEN',
        },
      ],
    },
    {
      id: 'stock:2',
      screenerCompanyId: '2',
      companyCode: 'HAL',
      companyName: 'Hindustan Aeronautics',
      isLongTermBreakoutThisWeek: true,
      thisWeekBreakouts: [
        {
          eventId: 'l1',
          isLongTerm: true,
          weeksToBreak: 81,
          peakDate: '2025-05-16',
          breakoutDate: '2026-12-04',
          status: 'OPEN',
        },
        {
          eventId: 's2',
          isLongTerm: false,
          weeksToBreak: 40,
          peakDate: '2026-02-06',
          breakoutDate: '2026-12-11',
          status: 'OPEN',
        },
      ],
    },
    {
      id: 'stock:3',
      companyCode: 'EMPTY',
      companyName: 'No Breakouts',
      thisWeekBreakouts: [],
    },
  ];

  const longTermOnly = buildThisWeekRows(stocks, { longTermOnly: true });
  assert.equal(longTermOnly.length, 1);
  assert.equal(longTermOnly[0].stock.companyCode, 'HAL');
  assert.deepEqual(longTermOnly[0].events.map((event) => event.eventId), ['l1']);
  assert.equal(longTermOnly[0].allEvents.length, 2);
  assert.equal(longTermOnly[0].primaryEvent.eventId, 'l1');

  const all = buildThisWeekRows(stocks, { longTermOnly: false });
  assert.deepEqual(all.map((row) => row.stock.companyCode), ['HCLTECH', 'HAL']);
  assert.equal(all[1].events.length, 2);
  assert.equal(all[1].primaryEvent.eventId, 'l1');

  const searched = buildThisWeekRows(stocks, { longTermOnly: false, search: 'hcl' });
  assert.equal(searched.length, 1);
  assert.equal(searched[0].stock.companyCode, 'HCLTECH');

  const byCode = buildThisWeekRows(stocks, { longTermOnly: false, search: 'hal' });
  assert.equal(byCode.length, 1);
  assert.equal(byCode[0].stock.companyCode, 'HAL');
});

test('filterStocks searches names/codes and ignores empty values', () => {
  const stocks = [
    { screenerCompanyId: '1', companyCode: 'HAL', companyName: 'Hindustan Aeronautics' },
    { screenerCompanyId: '2', companyCode: 'HCLTECH', companyName: 'HCL Technologies' },
    { screenerCompanyId: '3', companyCode: 'INFY', companyName: 'Infosys' },
    null,
  ];

  assert.equal(filterStocks(stocks).length, 3);
  assert.equal(filterStocks(stocks, '   ').length, 3);
  assert.deepEqual(
    filterStocks(stocks, 'tech hcl').map((stock) => stock.companyCode),
    ['HCLTECH'],
  );
  assert.deepEqual(
    filterStocks(stocks, 'aero').map((stock) => stock.companyCode),
    ['HAL'],
  );
  assert.deepEqual(
    filterStocks(stocks, '3').map((stock) => stock.companyCode),
    ['INFY'],
  );
  assert.deepEqual(filterStocks(stocks, 'missing'), []);
});

test('buildStockLookup/findStockForBreakout resolves by company id then code', () => {
  const stocks = [
    { id: 'stock:1', screenerCompanyId: '1', companyCode: 'AAA', detailFile: 'details/stocks/1.json' },
    { id: 'stock:2', screenerCompanyId: '2', companyCode: 'BBB', detailFile: 'details/stocks/2.json' },
  ];
  const lookup = buildStockLookup(stocks);
  assert.equal(
    findStockForBreakout({ screenerCompanyId: '2', companyCode: 'WRONG' }, lookup).detailFile,
    'details/stocks/2.json',
  );
  assert.equal(
    findStockForBreakout({ screenerCompanyId: '999', companyCode: 'bbb' }, lookup).detailFile,
    'details/stocks/2.json',
  );
  assert.equal(findStockForBreakout({ companyCode: 'ZZZ' }, lookup), null);
  assert.equal(findStockForBreakout(null, lookup), null);
  assert.equal(findStockForBreakout({ screenerCompanyId: '1' }, null), null);
});
