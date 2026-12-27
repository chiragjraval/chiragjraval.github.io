import test from 'node:test';
import assert from 'node:assert/strict';
import {
  VOLUME_CANDLE_LAYOUT_DEFAULTS,
  buildDateTicks,
  buildVolumeCandleLayout,
  createVolumeCandleXScale,
} from './chartLayout.js';

const EPSILON = 1e-8;

function assertClose(actual, expected, message = '') {
  assert.ok(
    Math.abs(actual - expected) <= EPSILON,
    `${message} expected ${expected}, received ${actual}`,
  );
}

function row(date, volume) {
  return { date, volume };
}

test('volume candle layout allocates visible volume share, clamps, and renormalizes to exact width', () => {
  const rows = [row('d1', 0), row('d2', 0), row('d3', 100)];
  const left = 40;
  const innerWidth = 110;
  const gap = 2;
  const layout = buildVolumeCandleLayout(rows, {
    left,
    innerWidth,
    gap,
    minCandleWidth: 10,
    maxCandleWidth: 60,
  });

  assert.equal(layout.length, 3);
  // Raw widths are [0, 0, 106], then clamped to [10, 10, 60]. The clamped
  // sum (80) is renormalized to availableBarSpace (106).
  const scale = 106 / 80;
  assertClose(layout[0].width, 10 * scale);
  assertClose(layout[1].width, 10 * scale);
  assertClose(layout[2].width, 60 * scale);
  assertClose(layout[0].x, left);
  assertClose(layout[1].x, layout[0].x + layout[0].width + gap);
  assertClose(layout[2].x, layout[1].x + layout[1].width + gap);
  assertClose(layout[2].x + layout[2].width, left + innerWidth);
  for (const entry of layout) {
    assertClose(entry.centerX, entry.x + entry.width / 2);
  }
});

test('volume candle layout preserves proportional widths when no clamping is needed', () => {
  const rows = [row('d1', 100), row('d2', 200), row('d3', 300), row('d4', 400)];
  const left = 12;
  const innerWidth = 112;
  const gap = 2;
  const layout = buildVolumeCandleLayout(rows, {
    left,
    innerWidth,
    gap,
    minCandleWidth: 3,
    maxCandleWidth: 60,
  });
  const available = innerWidth - gap * 3;

  layout.forEach((entry, index) => {
    assertClose(entry.width, (rows[index].volume / 1000) * available);
  });
  assertClose(layout[0].x, left);
  for (let index = 1; index < layout.length; index += 1) {
    assertClose(
      layout[index].x,
      layout[index - 1].x + layout[index - 1].width + gap,
    );
  }
  assertClose(layout[3].x + layout[3].width, left + innerWidth);
  assert.ok(layout.every((entry) => entry.centerX >= left));
  assert.ok(layout.every((entry) => entry.centerX <= left + innerWidth));
});

test('extreme volume spikes do not collapse neighboring candles or overflow the plot', () => {
  const rows = [
    row('d1', 10),
    row('d2', 20),
    row('d3', 30),
    row('d4', 10_000_000),
  ];
  const left = 20;
  const innerWidth = 320;
  const gap = 2;
  const layout = buildVolumeCandleLayout(rows, {
    left,
    innerWidth,
    gap,
    minCandleWidth: 3,
    maxCandleWidth: 60,
  });

  assert.ok(layout.slice(0, 3).every((entry) => entry.width > 0));
  assert.ok(layout.slice(0, 3).every((entry) => entry.width < layout[3].width));
  assertClose(
    layout.reduce((sum, entry) => sum + entry.width, 0) + gap * 3,
    innerWidth,
  );
  assertClose(layout[layout.length - 1].x + layout[layout.length - 1].width, left + innerWidth);
  assert.ok(layout.every((entry) => Number.isFinite(entry.x) && Number.isFinite(entry.centerX)));
});

test('dense candle counts adapt the fixed gap so widths remain positive and fit exactly', () => {
  const rows = Array.from({ length: 300 }, (_, index) => row(`d${index}`, 100 + (index % 7)));
  const left = 10;
  const innerWidth = 320;
  const layout = buildVolumeCandleLayout(rows, {
    left,
    innerWidth,
    gap: VOLUME_CANDLE_LAYOUT_DEFAULTS.gap,
  });

  const firstGap = layout[1].x - (layout[0].x + layout[0].width);
  assert.ok(firstGap > 0);
  assert.ok(firstGap < VOLUME_CANDLE_LAYOUT_DEFAULTS.gap);
  for (let index = 1; index < layout.length; index += 1) {
    const gap = layout[index].x - (layout[index - 1].x + layout[index - 1].width);
    assertClose(gap, firstGap);
    assert.ok(layout[index].width > 0);
  }
  assertClose(
    layout[layout.length - 1].x + layout[layout.length - 1].width,
    left + innerWidth,
  );
});

test('volume candle layout handles empty, single, sparse, invalid, and zero-width inputs safely', () => {
  assert.deepEqual(buildVolumeCandleLayout([], { left: 10, innerWidth: 100 }), []);

  const single = buildVolumeCandleLayout([row('only', 0)], { left: 15, innerWidth: 120 });
  assert.equal(single.length, 1);
  assertClose(single[0].x, 15);
  assertClose(single[0].width, 120);
  assertClose(single[0].centerX, 75);

  const sparse = buildVolumeCandleLayout(
    [
      { date: 'missing' },
      { date: 'null', volume: null },
      { date: 'negative', volume: -10 },
      { date: 'nan', volume: NaN },
      { date: 'infinity', volume: Infinity },
    ],
    { left: 5, innerWidth: 205, gap: 2, minCandleWidth: 3, maxCandleWidth: 60 },
  );
  assert.equal(sparse.length, 5);
  assert.ok(sparse.every((entry) => Number.isFinite(entry.width) && entry.width > 0));
  assertClose(sparse[sparse.length - 1].x + sparse[sparse.length - 1].width, 210);

  const zeroWidth = buildVolumeCandleLayout([row('a', 10), row('b', 20)], {
    left: 7,
    innerWidth: 0,
    gap: 2,
  });
  assert.ok(zeroWidth.every((entry) => entry.x === 7 && entry.width === 0));
});

test('volume candle x scale recalculates from the visible slice and maps dates and pointers by centerX', () => {
  const rows = [row('d1', 100), row('d2', 100), row('d3', 400), row('d4', 400)];
  const plot = { left: 20, right: 420, width: 400 };
  const fallbackXForDate = (date) => {
    const index = rows.findIndex((entry) => entry.date === date);
    return index < 0 ? plot.left - 100 : plot.left + index * 100;
  };
  const full = createVolumeCandleXScale(rows, {
    plot,
    domain: ['d1', 'd4'],
    fallbackXForDate,
    gap: 2,
    minCandleWidth: 3,
    maxCandleWidth: 60,
  });
  const zoomed = createVolumeCandleXScale(rows, {
    plot,
    domain: ['d3', 'd4'],
    fallbackXForDate,
    gap: 2,
    minCandleWidth: 3,
    maxCandleWidth: 60,
  });

  assert.equal(full.layout.length, 4);
  assert.equal(zoomed.layout.length, 2);
  assert.ok(zoomed.byDate.get('d3').width > full.byDate.get('d3').width);
  assertClose(zoomed.layout[1].x + zoomed.layout[1].width, plot.right);
  assertClose(full.xForDate('d3'), full.byDate.get('d3').centerX);
  assert.equal(full.xForDate('outside'), fallbackXForDate('outside'));

  // d3 is much wider than d2 in the cumulative layout. A pointer just right
  // of the midpoint between their centers must still resolve to d3, which
  // time-ratio interpolation would get wrong.
  const d2 = full.byDate.get('d2');
  const d3 = full.byDate.get('d3');
  const pointerX = d2.centerX + (d3.centerX - d2.centerX) * 0.75;
  assert.equal(full.dateForX(pointerX), 'd3');
  assert.equal(full.dateForX(plot.right + 40), 'd4');
  assert.equal(full.dateForX(NaN), null);
});

test('date ticks in volume-candle mode use each rendered candle centerX', () => {
  const rows = [row('d1', 100), row('d2', 300), row('d3', 900)];
  const plot = { left: 30, right: 330, width: 300 };
  const scale = createVolumeCandleXScale(rows, {
    plot,
    domain: ['d1', 'd3'],
    fallbackXForDate: () => plot.left,
    gap: 2,
    minCandleWidth: 3,
    maxCandleWidth: 60,
  });
  const ticks = buildDateTicks(rows.map((entry) => entry.date), scale.xForDate, 3);
  assert.deepEqual(ticks.map((tick) => tick.date), ['d1', 'd2', 'd3']);
  ticks.forEach((tick) => {
    assertClose(tick.x, scale.byDate.get(tick.date).centerX);
  });
});
