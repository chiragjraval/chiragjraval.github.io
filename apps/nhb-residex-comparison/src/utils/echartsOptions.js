export function toFiniteNumber(value) {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

export function ensureArray(value) {
  return Array.isArray(value) ? value : [];
}

export function formatQuarterLabel(date) {
  if (!date) return '';
  const [year, month] = String(date).split('-');
  const q = Math.ceil(Number(month) / 3);
  return Number.isFinite(q) ? `${year} Q${q}` : String(date);
}

