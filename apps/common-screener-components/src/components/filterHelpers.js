import { clamp } from '../charts/scales.js';

export function toggleFilterValue(selected, value) {
  const current = Array.isArray(selected) ? selected : [];
  if (current.includes(value)) {
    return current.filter((item) => item !== value);
  }
  return [...current, value];
}

export function clampNumber(value, min, max, fallback = min) {
  const numeric = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(numeric)) {
    return fallback;
  }
  return clamp(numeric, min, max);
}

export function isValidDateRange(start, end) {
  if (!start || !end) {
    return true;
  }
  return String(start) <= String(end);
}

export function normalizeDateRange(range) {
  const start = range?.start || '';
  const end = range?.end || '';
  if (start && end && start > end) {
    return { start: end, end: start };
  }
  return { start, end };
}

function isEmpty(value) {
  return value === null || value === undefined || value === '';
}

export function compareValues(left, right) {
  const leftEmpty = isEmpty(left);
  const rightEmpty = isEmpty(right);
  if (leftEmpty && rightEmpty) {
    return 0;
  }
  if (leftEmpty) {
    return 1;
  }
  if (rightEmpty) {
    return -1;
  }
  if (typeof left === 'number' && typeof right === 'number') {
    return left - right;
  }
  const leftDate = typeof left === 'string' && /^\d{4}-\d{2}-\d{2}/.test(left)
    ? Date.parse(left)
    : NaN;
  const rightDate = typeof right === 'string' && /^\d{4}-\d{2}-\d{2}/.test(right)
    ? Date.parse(right)
    : NaN;
  if (Number.isFinite(leftDate) && Number.isFinite(rightDate)) {
    return leftDate - rightDate;
  }
  if (typeof left === 'boolean' && typeof right === 'boolean') {
    return Number(left) - Number(right);
  }
  return String(left).localeCompare(String(right), 'en-IN', {
    numeric: true,
    sensitivity: 'base',
  });
}

export function sortRows(rows, columns, sort) {
  const items = Array.isArray(rows) ? [...rows] : [];
  if (!sort || !sort.key) {
    return items;
  }
  const column = (columns || []).find((candidate) => candidate.key === sort.key);
  if (!column) {
    return items;
  }
  const direction = sort.direction === 'desc' ? -1 : 1;
  const accessor = column.sortValue || column.accessor || ((row) => row?.[column.key]);
  return items
    .map((row, index) => ({ row, index, value: accessor(row, index) }))
    .sort((left, right) => {
      const compared = compareValues(left.value, right.value);
      if (compared !== 0) {
        return compared * direction;
      }
      return left.index - right.index;
    })
    .map((item) => item.row);
}
