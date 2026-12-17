import React from 'react';

export default function LoadingState({
  message = 'Loading data…',
  className = '',
}) {
  return (
    <div className={`fdl-state fdl-loading-state ${className}`.trim()} role="status" aria-live="polite">
      <span className="fdl-spinner" aria-hidden="true" />
      <span>{message}</span>
    </div>
  );
}
