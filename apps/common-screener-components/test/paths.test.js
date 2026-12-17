import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSegments,
  linePath,
  buildLinePath,
  areaPath,
  buildAreaPath,
  buildBars,
  rectPath,
} from '../src/charts/paths.js';

test('buildSegments breaks lines on null or undefined values', () => {
  const data = [
    { x: 0, y: 10 },
    { x: 1, y: 12 },
    { x: 2, y: null },
    { x: 3, y: undefined },
    { x: 4, y: 15 },
  ];
  const segments = buildSegments(data, {
    x: (item) => item.x,
    y: (item) => item.y,
  });
  assert.equal(segments.length, 2);
  assert.deepEqual(segments[0], [[0, 10], [1, 12]]);
  assert.deepEqual(segments[1], [[4, 15]]);
});

test('buildSegments supports array points and custom validity', () => {
  const segments = buildSegments(
    [[0, 1], [1, null], [2, 3], [3, 4]],
    {
      x: (item) => item[0],
      y: (item) => item[1],
      isDefined: (value) => Number.isFinite(value),
    },
  );
  assert.deepEqual(segments, [
    [[0, 1]],
    [[2, 3], [3, 4]],
  ]);
  assert.deepEqual(buildSegments([]), []);
});

test('linePath and buildLinePath emit rounded SVG paths', () => {
  const segments = [
    [[0, 10.123], [1.234, 12.987]],
    [[4, 15]],
  ];
  assert.equal(linePath(segments), 'M0 10.12 L1.23 12.99 M4 15');
  assert.equal(linePath(segments, 0), 'M0 10 L1 13 M4 15');
  assert.equal(linePath([]), '');
  assert.equal(
    buildLinePath([{ x: 0, y: 1 }, { x: 1, y: null }, { x: 2, y: 3 }], {
      x: (item) => item.x,
      y: (item) => item.y,
    }),
    'M0 1 M2 3',
  );
});

test('area paths close each segment at the baseline', () => {
  const segments = [
    [[0, 10], [2, 20]],
    [[4, 15]],
  ];
  assert.equal(areaPath(segments, 30), 'M0 30 L0 10 L2 20 L2 30 Z M4 30 L4 15 L4 30 Z');
  assert.equal(
    buildAreaPath([{ x: 0, y: 5 }, { x: 1, y: 7 }], {
      x: (item) => item.x,
      y: (item) => item.y,
      baselineY: 10,
    }),
    'M0 10 L0 5 L1 7 L1 10 Z',
  );
  assert.equal(areaPath([], 0), '');
});

test('buildBars produces centered rects and handles baseline functions', () => {
  const bars = buildBars(
    [
      { x: 10, value: 5 },
      { x: 20, value: -3 },
      { x: 30, value: null },
    ],
    {
      x: (item) => item.x,
      y: (item, index) => (item.value == null ? NaN : 100 - item.value * 5),
      value: (item) => item.value,
      baselineY: 100,
      width: () => 6,
    },
  );
  assert.equal(bars.length, 2);
  assert.equal(bars[0].rectX, 7);
  assert.equal(bars[0].rectY, 75);
  assert.equal(bars[0].height, 25);
  assert.equal(bars[1].rectX, 17);
  assert.equal(bars[1].rectY, 100);
  assert.equal(bars[1].height, 15);

  const customBaseline = buildBars([{ x: 0, y: 2 }], {
    x: (item) => item.x,
    y: (item) => item.y,
    baselineY: () => 5,
    width: 2,
  });
  assert.equal(customBaseline[0].height, 3);
  assert.equal(customBaseline[0].rectY, 2);
  assert.equal(rectPath({ x: 1, y: 2, width: 3, height: 4 }), 'M1 2 h3 v4 h-3 Z');
});
