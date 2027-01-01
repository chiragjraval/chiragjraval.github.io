const STATUS_TONES = {
  OPEN: 'positive',
  CLOSED: 'neutral',
  PENDING_ENTRY: 'warning',
  BROKEN: 'warning',
  UNBROKEN: 'neutral',
  'LONG-TERM': 'brand',
  LONG_TERM: 'brand',
  LONGTERM: 'brand',
  'SHORT-TERM': 'neutral',
  SHORT_TERM: 'neutral',
  POSITIVE: 'positive',
  NEGATIVE: 'negative',
  WARNING: 'warning',
  INFO: 'info',
};

export function badgeToneForStatus(status, tone) {
  if (tone) {
    return tone;
  }
  return STATUS_TONES[String(status || '').toUpperCase()] || 'neutral';
}

export default badgeToneForStatus;
