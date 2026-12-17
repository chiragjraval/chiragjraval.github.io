import React from 'react';

export default function StatCard({
  label,
  value,
  helper,
  tone = 'neutral',
  className = '',
}) {
  return (
    <div className={`fdl-stat-card is-${tone} ${className}`.trim()}>
      <p className="fdl-stat-label">{label}</p>
      <p className="fdl-stat-value">{value}</p>
      {helper && <p className="fdl-stat-helper">{helper}</p>}
    </div>
  );
}
