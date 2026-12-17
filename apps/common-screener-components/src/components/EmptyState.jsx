import React from 'react';

export default function EmptyState({
  title = 'Nothing to show',
  message,
  children,
  className = '',
}) {
  return (
    <div className={`fdl-state fdl-empty-state ${className}`.trim()} role="status">
      <p className="fdl-state-title">{title}</p>
      {message && <p className="fdl-state-message">{message}</p>}
      {children}
    </div>
  );
}
