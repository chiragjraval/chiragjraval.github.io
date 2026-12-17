import React from 'react';
import { badgeToneForStatus } from './badgeTone.js';

export { badgeToneForStatus };

export default function StatusBadge({
  status,
  label,
  tone,
  className = '',
  title,
}) {
  const displayLabel = label ?? status ?? '';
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
