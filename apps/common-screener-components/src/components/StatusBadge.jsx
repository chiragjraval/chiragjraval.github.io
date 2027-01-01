import React from 'react';
import { badgeToneForStatus } from './badgeTone.js';

export { badgeToneForStatus };

function humanizeStatus(status) {
  if (status === 'PENDING_ENTRY') return 'Pending entry';
  if (status === 'OPEN') return 'Open';
  if (status === 'CLOSED') return 'Closed';
  return status ?? '';
}

export default function StatusBadge({
  status,
  label,
  tone,
  className = '',
  title,
}) {
  const displayLabel = label ?? humanizeStatus(status);
  const resolvedTone = badgeToneForStatus(status, tone);
  return (
    <span
      className={`fdl-badge is-${resolvedTone} ${className}`.trim()}
      title={title}
    >
      {displayLabel}
    </span>
  );
}
