import test from 'node:test';
import assert from 'node:assert/strict';
import { positionTooltip } from '../src/charts/tooltipPosition.js';
import {
  clientPointToLocal,
  localXToRatio,
  nearestDateForClientX,
} from '../src/charts/pointerUtils.js';
import { COLORS } from '../src/charts/colors.js';

test('positionTooltip flips and clamps inside the container', () => {
  const leftSide = positionTooltip({
    x: 400,
    y: 100,
    containerWidth: 600,
    containerHeight: 300,
    tooltipWidth: 200,
    tooltipHeight: 150,
  });
  assert.deepEqual(leftSide, { left: 188, top: 112 });

  const bottomRight = positionTooltip({
    x: 590,
    y: 290,
    containerWidth: 600,
    containerHeight: 300,
    tooltipWidth: 200,
    tooltipHeight: 150,
  });
  assert.deepEqual(bottomRight, { left: 378, top: 128 });

  const tinyContainer = positionTooltip({
    x: 10,
    y: 10,
    containerWidth: 100,
    containerHeight: 80,
    tooltipWidth: 200,
    tooltipHeight: 150,
  });
  assert.ok(tinyContainer.left >= 8);
  assert.ok(tinyContainer.top >= 8);
});

test('pointer helpers map client coordinates to nearest weekly date', () => {
  const bounds = { left: 100, top: 50, width: 400, height: 200 };
  const local = clientPointToLocal(300, 150, bounds, 400, 200);
  assert.deepEqual(local, { x: 200, y: 100 });
  assert.equal(localXToRatio(150, 50, 350, true), (150 - 50) / 300);
  assert.equal(localXToRatio(20, 50, 350, false), null);
  assert.equal(localXToRatio(20, 50, 350, true), 0);

  const dates = ['2026-01-01', '2026-01-08', '2026-01-15'];
  const result = nearestDateForClientX({
    clientX: 320,
    bounds: { left: 100, top: 50, width: 400, height: 200 },
    layoutWidth: 400,
    layoutHeight: 200,
    plotLeft: 50,
    plotRight: 350,
    dates,
    domain: ['2026-01-01', '2026-01-15'],
  });
  assert.equal(result.date, '2026-01-08');
  assert.equal(result.index, 1);
  assert.ok(Math.abs(result.ratio - 0.5) < 0.02);

  const before = nearestDateForClientX({
    clientX: 100,
    bounds: { left: 100, top: 50, width: 400, height: 200 },
    layoutWidth: 400,
    layoutHeight: 200,
    plotLeft: 50,
    plotRight: 350,
    dates,
    domain: ['2026-01-01', '2026-01-15'],
    clampToPlot: false,
  });
  assert.equal(before.date, null);
  assert.equal(before.index, -1);
});

test('chart colors mirror the core theme tokens', () => {
  assert.equal(COLORS.brand, '#145da0');
  assert.equal(COLORS.accent, '#38a3a5');
  assert.equal(COLORS.surface, '#ffffff');
});
