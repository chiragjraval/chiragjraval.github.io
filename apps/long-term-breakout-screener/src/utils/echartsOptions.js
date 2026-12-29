export function toFiniteNumber(value) {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

export function clamp(value, min, max) {
  if (!Number.isFinite(value) || !Number.isFinite(min) || !Number.isFinite(max)) return value;
  return Math.min(max, Math.max(min, value));
}

export function axisLabelColor() {
  return '#7a766f';
}

export function baseGrid({ left = 60, right = 20, top = 24, bottom = 28 } = {}) {
  return { left, right, top, bottom, containLabel: false };
}

export function tooltipBase() {
  return {
    trigger: 'axis',
    confine: true,
    axisPointer: { type: 'cross' },
  };
}

export function ensureArray(value) {
  return Array.isArray(value) ? value : [];
}

