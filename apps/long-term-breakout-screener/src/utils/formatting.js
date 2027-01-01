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
  if (!event || !isFiniteNumber(event.returnPct)) {
    return null;
  }
  const statusPrefix = event.status === 'OPEN' ? 'OPEN · Total ' : 'Total ';
  return `${statusPrefix}${formatSignedPercent(event.returnPct)}`;
}


export function formatTooltipDate(value) {
  const text = String(value || '').trim();
  const m = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return formatDate(value);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const mon = months[Number(m[2]) - 1];
  if (!mon) return formatDate(value);
  return `${m[3]}-${mon}-${m[1]}`;
}

export function formatAxisQuarter(value) {
  const text = String(value || '').trim();
  const m = text.match(/^(\d{4})-(\d{2})/);
  if (!m) return String(value || '');
  const quarter = Math.ceil(Number(m[2]) / 3);
  return `${m[1]}-Q${quarter}`;
}
