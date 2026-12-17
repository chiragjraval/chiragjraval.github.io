const EMPTY = '—';

function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

function resolveNumberOptions(optionsOrDigits, defaultDigits = 2) {
  if (typeof optionsOrDigits === 'number') {
    return {
      minimumFractionDigits: 0,
      maximumFractionDigits: Math.max(0, optionsOrDigits),
    };
  }
  const options = optionsOrDigits || {};
  const maximumFractionDigits = options.maximumFractionDigits
    ?? options.digits
    ?? defaultDigits;
  return {
    minimumFractionDigits: options.minimumFractionDigits ?? 0,
    maximumFractionDigits: Math.max(0, maximumFractionDigits),
  };
}

export function formatNumber(value, optionsOrDigits = 2) {
  if (!isFiniteNumber(value)) {
    return EMPTY;
  }
  const options = resolveNumberOptions(optionsOrDigits);
  return value.toLocaleString('en-IN', options);
}

export function formatInteger(value) {
  return formatNumber(value, 0);
}

export function formatPrice(value, digits = 2) {
  return formatNumber(value, {
    minimumFractionDigits: 0,
    maximumFractionDigits: digits,
  });
}

export function formatPercent(value, options = {}) {
  if (!isFiniteNumber(value)) {
    return EMPTY;
  }
  const resolved = typeof options === 'number' ? { digits: options } : options || {};
  const digits = resolved.digits ?? 2;
  const signed = Boolean(resolved.signed);
  const absolute = Math.abs(value).toLocaleString('en-IN', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
  const sign = value > 0 ? (signed ? '+' : '') : value < 0 ? '-' : '';
  return `${sign}${absolute}%`;
}

export function formatSignedPercent(value, options = {}) {
  if (typeof options === 'number') {
    return formatPercent(value, { digits: options, signed: true });
  }
  return formatPercent(value, { ...options, signed: true });
}

export function formatCrore(value, options = {}) {
  if (!isFiniteNumber(value)) {
    return EMPTY;
  }
  const digits = typeof options === 'number' ? options : options?.digits ?? 2;
  const number = formatNumber(value, digits);
  return options?.includeUnit === false ? number : `${number} Cr`;
}

export function formatCompactNumber(value, digits = 1) {
  if (!isFiniteNumber(value)) {
    return EMPTY;
  }
  return value.toLocaleString('en-IN', {
    notation: 'compact',
    compactDisplay: 'short',
    maximumFractionDigits: digits,
  });
}

const dateFormatter = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

const shortDateFormatter = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});

function parseDate(value) {
  if (!value) {
    return null;
  }
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }
  const text = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    const date = new Date(`${text}T00:00:00Z`);
    return Number.isNaN(date.getTime()) ? null : date;
  }
  const date = new Date(text);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatDate(value) {
  const date = parseDate(value);
  return date ? dateFormatter.format(date) : EMPTY;
}

export function formatShortDate(value) {
  const date = parseDate(value);
  return date ? shortDateFormatter.format(date) : EMPTY;
}

export function formatQuarter(value) {
  if (!value) {
    return EMPTY;
  }
  const match = String(value).match(/^(\d{4})-(\d{2})/);
  if (!match) {
    return String(value);
  }
  const [, year, month] = match;
  const quarter = Math.ceil(Number(month) / 3);
  return `${year} Q${quarter}`;
}

export function formatQuarterShort(value) {
  if (!value) {
    return EMPTY;
  }
  const match = String(value).match(/^(\d{4})-(\d{2})/);
  if (!match) {
    return String(value);
  }
  const [, year, month] = match;
  const quarter = Math.ceil(Number(month) / 3);
  return `${year.slice(-2)} Q${quarter}`;
}

export function formatDateRange(start, end) {
  if (!start && !end) {
    return EMPTY;
  }
  if (!start) {
    return `Up to ${formatDate(end)}`;
  }
  if (!end) {
    return `From ${formatDate(start)}`;
  }
  return `${formatDate(start)} – ${formatDate(end)}`;
}
