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
  getRecentWeeks,
  getEarlierWeeks,
  groupBreakoutsByWeek,
  buildWeekRows,
  filterStocks,
  buildStockLookup,
  findStockForBreakout,
  SHARED_FILTER_DEFAULTS,
  SHARED_FILTER_PRESETS,
  applySharedFilterPreset,
  getSharedFilterGroupState,
  getSharedFilterPreset,
  matchSharedFilterPreset,
  createDefaultSharedFilters,
  normalizeSharedFilters,
  selectAllSharedFilters,
  setSharedAthFilter,
  setSharedFundamentalsPreset,
  setSharedMomentumPreset,
  setSharedTermFilter,
  toggleSharedAthFilter,
  toggleSharedTermFilter,
  updateSharedMinWeeks,
  updateSharedMinMomentum,
  updateSharedMinFundamentals,
  readSharedFilters,
  writeSharedFilters,
  SHARED_FILTERS_STORAGE_KEY,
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
    isAth: true,
    returnPct: 20,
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
    isAth: false,
    returnPct: -5,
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
    isAth: true,
    returnPct: 0.6,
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
    isAth: false,
    returnPct: null,
    status: 'OPEN',
  },
];

test('default filters and distinct years/max weeks', () => {
  assert.deepEqual(createDefaultFilters(), {
    years: [],
    dateRange: { start: '', end: '' },
  });
  assert.deepEqual(createDefaultSharedFilters(), SHARED_FILTER_DEFAULTS);
  assert.deepEqual(getDistinctBreakoutYears(events), [2026, 2025, 2024]);
  assert.equal(getMaxWeeksToBreak(events), 81);
  assert.equal(getMaxWeeksToBreak([]), 0);
  assert.equal(getDistinctBreakoutYears([{ breakoutDate: '2024-05-01' }])[0], 2024);
});

test('shared filters preserve ATH, term, and duration invariants across transitions', () => {
  const defaults = createDefaultSharedFilters();
  assert.deepEqual(defaults, {
    athFilter: 'ath',
    termFilter: 'long-term',
    minWeeks: 50,
    minMomentum: 0,
    minFundamentals: 0,
    breakoutCandleQuality: 'all',
    breakoutVolumeQuality: 'all',
    followUpCandleQuality: 'all',
    followUpVolumeQuality: 'all',
  });
  assert.deepEqual(normalizeSharedFilters({ minWeeks: 50 }), defaults);
  assert.equal(updateSharedMinMomentum(defaults, 0).minMomentum, 0);
  assert.equal(updateSharedMinFundamentals(defaults, 0).minFundamentals, 0);
  assert.deepEqual(selectAllSharedFilters(defaults), {
    ...defaults,
    athFilter: 'all',
    termFilter: 'all',
    minWeeks: 1,
  });

  const all = selectAllSharedFilters(defaults);
  assert.deepEqual(updateSharedMinWeeks(all, 35), {
    ...all,
    termFilter: 'short-term',
    minWeeks: 35,
  });
  assert.deepEqual(updateSharedMinWeeks(all, 50), {
    ...all,
    termFilter: 'long-term',
    minWeeks: 50,
  });
  assert.equal(toggleSharedTermFilter(updateSharedMinWeeks(all, 35), 'long-term').minWeeks, 50);
  assert.equal(toggleSharedTermFilter(defaults, 'short-term').minWeeks, 49);
  assert.equal(toggleSharedTermFilter(defaults, 'long-term').minWeeks, 1);
  assert.equal(toggleSharedAthFilter(defaults, 'non-ath').athFilter, 'non-ath');
  assert.equal(toggleSharedAthFilter(defaults, 'ath').athFilter, 'all');
  assert.deepEqual(normalizeSharedFilters({
    athFilter: 'invalid',
    termFilter: 'all',
    minWeeks: 75,
    minMomentum: 120,
    minFundamentals: -1,
  }), {
    athFilter: 'ath',
    termFilter: 'all',
    minWeeks: 1,
    minMomentum: 100,
    minFundamentals: 0,
    breakoutCandleQuality: 'all',
    breakoutVolumeQuality: 'all',
    followUpCandleQuality: 'all',
    followUpVolumeQuality: 'all',
  });
});

test('shared filter presets apply and match exact canonical state', () => {
  assert.deepEqual(SHARED_FILTER_PRESETS.map((preset) => preset.id), [
    'all',
    'chirags-screener',
    'chirags-filter',
  ]);
  assert.deepEqual(getSharedFilterPreset('chirags-filter').filters, {
    athFilter: 'ath',
    termFilter: 'long-term',
    minWeeks: 50,
    minMomentum: 90,
    minFundamentals: 70,
  });
  assert.equal(matchSharedFilterPreset(createDefaultSharedFilters()), 'chirags-screener');
  assert.equal(matchSharedFilterPreset(applySharedFilterPreset(createDefaultSharedFilters(), 'all')), 'all');
  assert.equal(matchSharedFilterPreset(applySharedFilterPreset(createDefaultSharedFilters(), 'chirags-filter')), 'chirags-filter');
  assert.equal(
    matchSharedFilterPreset(applySharedFilterPreset(createDefaultSharedFilters(), 'missing')),
    'chirags-screener',
  );
  assert.deepEqual(applySharedFilterPreset({}, 'all'), {
    athFilter: 'all',
    termFilter: 'all',
    minWeeks: 1,
    minMomentum: 0,
    minFundamentals: 0,
    breakoutCandleQuality: 'all',
    breakoutVolumeQuality: 'all',
    followUpCandleQuality: 'all',
    followUpVolumeQuality: 'all',
  });
  assert.equal(matchSharedFilterPreset({ ...createDefaultSharedFilters(), minMomentum: 90 }), null);
  assert.equal(matchSharedFilterPreset({ ...createDefaultSharedFilters(), minFundamentals: 60 }), null);
});

test('shared filter group helpers derive active groups and apply transitions', () => {
  const defaults = createDefaultSharedFilters();
  assert.deepEqual(getSharedFilterGroupState(defaults), {
    type: 'ath',
    duration: 'long-term',
    momentum: 'all',
    fundamentals: 'all',
  });
  assert.deepEqual(getSharedFilterGroupState({ minMomentum: 69, minFundamentals: 90 }), {
    type: 'ath',
    duration: 'long-term',
    momentum: 'custom',
    fundamentals: 'high',
  });
  assert.equal(getSharedFilterGroupState({ minMomentum: 70 }).momentum, 'medium');
  assert.equal(getSharedFilterGroupState({ minFundamentals: 89 }).fundamentals, 'medium');

  const nonAth = setSharedAthFilter(defaults, 'non-ath');
  assert.equal(nonAth.athFilter, 'non-ath');
  assert.equal(setSharedAthFilter(defaults, 'invalid').athFilter, 'ath');

  assert.equal(setSharedTermFilter(defaults, 'all').minWeeks, 1);
  assert.equal(setSharedTermFilter(defaults, 'short-term').minWeeks, 49);
  assert.equal(setSharedTermFilter({ ...defaults, minWeeks: 35 }, 'long-term').minWeeks, 50);

  assert.equal(setSharedMomentumPreset(defaults, 'medium').minMomentum, 70);
  assert.equal(setSharedMomentumPreset(defaults, 'high').minMomentum, 90);
  assert.equal(setSharedMomentumPreset(defaults, 'all').minMomentum, 0);
  assert.equal(setSharedFundamentalsPreset(defaults, 'medium').minFundamentals, 70);
  assert.equal(setSharedFundamentalsPreset(defaults, 'high').minFundamentals, 90);
  assert.equal(setSharedFundamentalsPreset(defaults, 'all').minFundamentals, 0);

  const filterPreset = applySharedFilterPreset(defaults, 'chirags-filter');
  assert.deepEqual(getSharedFilterGroupState(filterPreset), {
    type: 'ath',
    duration: 'long-term',
    momentum: 'high',
    fundamentals: 'medium',
  });
});

test('shared score thresholds update independently and persisted state is normalized', () => {
  const initial = createDefaultSharedFilters();
  const scored = updateSharedMinFundamentals(
    updateSharedMinMomentum(initial, 72),
    55,
  );
  assert.deepEqual(scored, {
    ...initial,
    minMomentum: 72,
    minFundamentals: 55,
  });

  const values = new Map();
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
  assert.deepEqual(readSharedFilters(storage), initial);
  writeSharedFilters(scored, storage);
  assert.equal(values.has(SHARED_FILTERS_STORAGE_KEY), true);
  assert.deepEqual(readSharedFilters(storage), scored);
  values.set(SHARED_FILTERS_STORAGE_KEY, '{bad json');
  assert.deepEqual(readSharedFilters(storage), initial);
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
  assert.deepEqual(
    filterBreakouts(events, { ...defaults, athFilter: 'ath' }).map((event) => event.eventId),
    ['a', 'c'],
  );
  assert.deepEqual(
    filterBreakouts(events, { ...defaults, athFilter: 'non-ath' }).map((event) => event.eventId),
    ['b', 'd'],
  );
});

test('shared filters combine type, duration, and scores, excluding index events without fundamentals', () => {
  const typedEvents = [
    { ...events[0], isLongTerm: true },
    { ...events[1], isLongTerm: false },
    { ...events[2], isLongTerm: true },
    { ...events[3], isLongTerm: false },
    {
      eventId: 'index',
      isAth: true,
      isLongTerm: true,
      weeksToBreak: 80,
      momentumScore: 90,
      fundamentalsScore: null,
    },
  ];
  assert.deepEqual(
    filterBreakouts(typedEvents, {
      ...createDefaultSharedFilters(),
      minMomentum: 60,
      minFundamentals: 50,
    }).map((event) => event.eventId),
    ['a'],
  );
  assert.deepEqual(
    filterBreakouts(typedEvents, {
      athFilter: 'all',
      termFilter: 'short-term',
      minWeeks: 1,
      minMomentum: 0,
      minFundamentals: 0,
    }).map((event) => event.eventId),
    ['b', 'd'],
  );
});

test('summarizeBreakouts averages non-null returns; handles empty sets', () => {
  const summary = summarizeBreakouts(events);
  assert.equal(summary.count, 4);
  assert.equal(summary.uniqueCompanies, 3);
  assert.equal(summary.avgReturn, (20 - 5 + 0.6) / 3);
  assert.equal(summary.returnsCount, 3);
  assert.equal(summary.wins, 2);
  assert.ok(Math.abs(summary.winRate - (2 / 3) * 100) < 1e-9);
  assert.equal(summary.openCount, 2);
  assert.equal(summary.closedCount, 2);
  assert.equal(summary.athCount, 2);

  assert.deepEqual(summarizeBreakouts([]), {
    count: 0,
    uniqueCompanies: 0,
    avgReturn: null,
    winRate: null,
    wins: 0,
    returnsCount: 0,
    openCount: 0,
    closedCount: 0,
    athCount: 0,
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

test('weekly date helpers split latest pills from earlier dropdown weeks newest first', () => {
  const weeklyDates = [
    '2026-01-02',
    '2026-01-09',
    '2026-01-16',
    '2026-01-23',
    '2026-01-30',
    '2026-02-06',
    '2026-02-13',
    '2026-02-20',
    '2026-02-27',
    '2026-03-06',
    '2026-03-13',
    '2026-03-20',
    '2026-03-27',
    '2026-04-03',
    '2026-04-10',
  ];
  assert.deepEqual(getRecentWeeks(weeklyDates, 12), weeklyDates.slice(-12));
  assert.deepEqual(
    getEarlierWeeks(weeklyDates, 12),
    ['2026-01-16', '2026-01-09', '2026-01-02'],
  );
  assert.deepEqual(getRecentWeeks([...weeklyDates].reverse(), 12), weeklyDates.slice(-12));
  assert.deepEqual(getRecentWeeks(['2026-01-02', '2026-01-02', null, ''], 1), ['2026-01-02']);
  assert.deepEqual(
    getEarlierWeeks(['2026-01-02', '2026-01-02', null, '', '2026-01-09'], 1),
    ['2026-01-02'],
  );
  assert.deepEqual(getRecentWeeks(weeklyDates, 0), []);
  assert.deepEqual(getEarlierWeeks(weeklyDates, 0), [...weeklyDates].reverse());
});

test('groupBreakoutsByWeek groups events by breakoutDate and ignores invalid events', () => {
  const grouped = groupBreakoutsByWeek([
    { eventId: 'a', breakoutDate: '2026-12-11' },
    { eventId: 'b', breakoutDate: '2026-12-04' },
    { eventId: 'c', breakoutDate: '2026-12-11' },
    { eventId: 'd' },
    null,
  ]);
  assert.deepEqual(grouped['2026-12-11'].map((event) => event.eventId), ['a', 'c']);
  assert.deepEqual(grouped['2026-12-04'].map((event) => event.eventId), ['b']);
  assert.equal(grouped['2026-11-27'], undefined);
});

test('buildWeekRows selects a week, joins stocks and applies long-term, ATH and search filters', () => {
  const stocks = [
    {
      id: 'stock:1',
      screenerCompanyId: '1',
      companyCode: 'HCLTECH',
      companyName: 'HCL Technologies',
      detailFile: 'details/stocks/1.json',
    },
    {
      id: 'stock:2',
      screenerCompanyId: '2',
      companyCode: 'HAL',
      companyName: 'Hindustan Aeronautics',
      detailFile: 'details/stocks/2.json',
    },
  ];
  const weekBreakouts = [
    {
      eventId: 's1',
      screenerCompanyId: '1',
      companyCode: 'HCLTECH',
      companyName: 'HCL Technologies',
      breakoutDate: '2026-12-11',
      isLongTerm: false,
      isAth: true,
      weeksToBreak: 35,
      peakDate: '2026-04-10',
      status: 'OPEN',
    },
    {
      eventId: 'l1',
      screenerCompanyId: '2',
      companyCode: 'HAL',
      companyName: 'Hindustan Aeronautics',
      breakoutDate: '2026-12-11',
      isLongTerm: true,
      isAth: true,
      weeksToBreak: 81,
      peakDate: '2025-05-16',
      status: 'OPEN',
    },
    {
      eventId: 's2',
      screenerCompanyId: '2',
      companyCode: 'HAL',
      companyName: 'Hindustan Aeronautics',
      breakoutDate: '2026-12-11',
      isLongTerm: false,
      isAth: false,
      weeksToBreak: 40,
      peakDate: '2026-02-06',
      status: 'OPEN',
    },
    {
      eventId: 'old',
      screenerCompanyId: '1',
      companyCode: 'HCLTECH',
      companyName: 'HCL Technologies',
      breakoutDate: '2026-12-04',
      isLongTerm: true,
      isAth: false,
      weeksToBreak: 60,
      peakDate: '2025-10-10',
      status: 'CLOSED',
    },
  ];

  const all = buildWeekRows(stocks, weekBreakouts, {
    week: '2026-12-11',
    longTermOnly: false,
    athFilter: 'all',
  });
  assert.deepEqual(all.map((row) => row.stock.companyCode), ['HCLTECH', 'HAL']);
  assert.equal(all[0].stock.detailFile, 'details/stocks/1.json');
  assert.deepEqual(all[0].events.map((event) => event.eventId), ['s1']);
  assert.equal(all[1].events.length, 2);
  assert.equal(all[1].allEvents.length, 2);
  assert.equal(all[1].primaryEvent.eventId, 'l1');

  const longTermOnly = buildWeekRows(stocks, weekBreakouts, {
    week: '2026-12-11',
    longTermOnly: true,
    athFilter: 'all',
  });
  assert.deepEqual(longTermOnly.map((row) => row.stock.companyCode), ['HAL']);
  assert.deepEqual(longTermOnly[0].events.map((event) => event.eventId), ['l1']);

  const athOnly = buildWeekRows(stocks, weekBreakouts, {
    week: '2026-12-11',
    longTermOnly: false,
    athFilter: 'ath',
  });
  assert.deepEqual(athOnly.map((row) => row.stock.companyCode), ['HCLTECH', 'HAL']);
  assert.deepEqual(athOnly[1].events.map((event) => event.eventId), ['l1']);

  const nonAth = buildWeekRows(stocks, weekBreakouts, {
    week: '2026-12-11',
    longTermOnly: false,
    athFilter: 'non-ath',
  });
  assert.deepEqual(nonAth.map((row) => row.stock.companyCode), ['HAL']);
  assert.deepEqual(nonAth[0].events.map((event) => event.eventId), ['s2']);

  const longTermAth = buildWeekRows(stocks, weekBreakouts, {
    week: '2026-12-11',
    termFilter: 'long-term',
    athFilter: 'ath',
  });
  assert.deepEqual(longTermAth.map((row) => row.stock.companyCode), ['HAL']);
  assert.deepEqual(longTermAth[0].events.map((event) => event.eventId), ['l1']);

  const shortTermAth = buildWeekRows(stocks, weekBreakouts, {
    week: '2026-12-11',
    termFilter: 'short-term',
    athFilter: 'ath',
  });
  assert.deepEqual(shortTermAth.map((row) => row.stock.companyCode), ['HCLTECH']);
  assert.deepEqual(shortTermAth[0].events.map((event) => event.eventId), ['s1']);

  const shortTermAll = buildWeekRows(stocks, weekBreakouts, {
    week: '2026-12-11',
    termFilter: 'short-term',
    athFilter: 'all',
  });
  assert.deepEqual(shortTermAll.map((row) => row.stock.companyCode), ['HCLTECH', 'HAL']);
  assert.deepEqual(shortTermAll[1].events.map((event) => event.eventId), ['s2']);

  const impossibleCombo = buildWeekRows(stocks, weekBreakouts, {
    week: '2026-12-11',
    termFilter: 'long-term',
    athFilter: 'non-ath',
  });
  assert.deepEqual(impossibleCombo, []);

  const searched = buildWeekRows(stocks, weekBreakouts, {
    week: '2026-12-11',
    longTermOnly: false,
    athFilter: 'all',
    search: 'hcl',
  });
  assert.deepEqual(searched.map((row) => row.stock.companyCode), ['HCLTECH']);

  assert.deepEqual(buildWeekRows(stocks, weekBreakouts, {
    week: '2026-11-27',
    longTermOnly: false,
  }), []);
  assert.deepEqual(buildWeekRows(stocks, weekBreakouts, {
    week: '',
    longTermOnly: false,
  }), []);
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
