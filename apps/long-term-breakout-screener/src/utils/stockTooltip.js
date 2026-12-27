import { formatPrice } from '../../../common-screener-components/src/charts/format.js';
import { floorIndex, nearestIndex } from '../../../common-screener-components/src/charts/scales.js';
import { buildBreakoutMatches } from './detailData.js';
import {
  getRowClose,
  getRowOhlc,
  normalizeSupertrendDirection,
} from './stockChartData.js';

function finiteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function positiveFiniteNumber(value) {
  return finiteNumber(value) != null && value > 0 ? value : null;
}

export function formatSupertrendValue(indicator) {
  const value = positiveFiniteNumber(indicator?.value);
  if (value == null) {
    return formatPrice(null);
  }
  const price = formatPrice(value);
  const direction = normalizeSupertrendDirection(indicator?.direction);
  return direction ? `${price} \u2014 ${direction}` : price;
}

export function buildStockTooltipModel({
  activeDate,
  weekly = [],
  weeklyDates = [],
  daily = [],
  dailyDates = [],
  quarterly = [],
  quarterlyDates = [],
  breakouts = [],
  duration = 'weekly',
  indicatorVisibility = {},
} = {}) {
  const isDaily = duration === 'daily' && dailyDates.length > 0;
  const activeRows = isDaily ? daily : weekly;
  const activeDates = isDaily ? dailyDates : weeklyDates;
  const activeRowIndex = nearestIndex(activeDates, activeDate);
  const activeRow = activeRowIndex >= 0 ? activeRows[activeRowIndex] : null;
  const weeklyIndex = nearestIndex(weeklyDates, activeDate);
  const weeklyRow = weeklyIndex >= 0 ? weekly[weeklyIndex] : null;
  const quarterIndex = floorIndex(quarterlyDates, activeDate);
  const quarterRow = quarterIndex >= 0 ? quarterly[quarterIndex] : null;
  const visibility = indicatorVisibility || {};
  const isVisible = (key) => visibility[key] !== false;

  const supertrendValue = positiveFiniteNumber(activeRow?.supertrend);
  const indicators = [
    {
      key: 'supertrend',
      label: 'Supertrend',
      visible: isVisible('supertrend'),
      value: supertrendValue,
      direction: supertrendValue == null
        ? null
        : normalizeSupertrendDirection(activeRow?.supertrendDirection),
    },
    {
      key: 'ema50High',
      label: 'EMA 50 high',
      visible: isVisible('ema50High'),
      value: positiveFiniteNumber(activeRow?.ema50High),
    },
    {
      key: 'ema50Close',
      label: 'EMA 50 close',
      visible: isVisible('ema50Close'),
      value: positiveFiniteNumber(activeRow?.ema50),
    },
    {
      key: 'ema50Low',
      label: 'EMA 50 low',
      visible: isVisible('ema50Low'),
      value: positiveFiniteNumber(activeRow?.ema50Low),
    },
  ];

  return {
    isDaily,
    activeDate,
    activeRow,
    weeklyRow,
    quarterRow,
    matches: buildBreakoutMatches(breakouts, activeDate),
    ohlc: getRowOhlc(activeRow),
    close: getRowClose(activeRow),
    volume: finiteNumber(activeRow?.volume),
    indicators,
    visibleIndicators: indicators.filter((indicator) => indicator.visible),
  };
}
