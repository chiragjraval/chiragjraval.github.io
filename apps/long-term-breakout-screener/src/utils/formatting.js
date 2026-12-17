import {
  formatNumber,
  formatInteger,
  formatPrice,
  formatPercent,
  formatSignedPercent,
  formatCrore,
  formatCompactNumber,
  formatDate,
  formatShortDate,
  formatQuarter,
  formatQuarterShort,
} from '../../../common-screener-components/src/charts/format.js';

export {
  formatNumber,
  formatInteger,
  formatPrice,
  formatPercent,
  formatSignedPercent,
  formatCrore,
  formatCompactNumber,
  formatDate,
  formatShortDate,
  formatQuarter,
  formatQuarterShort,
};

function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

export function formatScore(value, digits = 1) {
  return isFiniteNumber(value) ? formatNumber(value, digits) : '—';
}

export function formatMarketCap(value) {
  return isFiniteNumber(value) ? formatCrore(value, { digits: 0 }) : '—';
}

export function formatVolume(value) {
  return isFiniteNumber(value) ? formatCompactNumber(value, 2) : '—';
}

export function formatWeeks(value) {
  return isFiniteNumber(value) ? `${formatInteger(value)}w` : '—';
}

export function formatTrend(trend) {
  if (trend === 1) {
    return 'Uptrend';
  }
  if (trend === -1) {
    return 'Downtrend';
  }
  if (trend === 0) {
    return 'Neutral';
  }
  return '—';
}

export function formatDateTime(value) {
  if (!value) {
    return '—';
  }
  const text = String(value);
  const match = text.match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})/);
  if (match) {
    return `${formatDate(match[1])} · ${match[2]}`;
  }
  return formatDate(text);
}

const monthYearFormatter = new Intl.DateTimeFormat('en-IN', {
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

export function formatMonthYear(value) {
  if (!value) {
    return '—';
  }
  const text = String(value).trim();
  const match = text.match(/^(\d{4})-(\d{2})/);
  const date = match
    ? new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, 1))
    : new Date(text);
  if (Number.isNaN(date.getTime())) {
    return '—';
  }
  return monthYearFormatter.format(date);
}

export function formatExitLabel(event) {
  if (!event || !event.isLongTerm) {
    return null;
  }
  const statusPrefix = event.status === 'OPEN' ? 'OPEN · Total ' : 'Total ';
  const total = formatSignedPercent(event.returnPct);
  const cagr = isFiniteNumber(event.cagrPct)
    ? ` · CAGR ${formatSignedPercent(event.cagrPct)}`
    : '';
  return `${statusPrefix}${total}${cagr}`;
}
