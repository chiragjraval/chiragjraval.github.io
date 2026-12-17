import React from 'react';

export default function ErrorState({
  title = 'Could not load data',
  message,
  onRetry,
  retryLabel = 'Retry',
  className = '',
}) {
  return (
    <div className={`fdl-state fdl-error-state ${className}`.trim()} role="alert">
      <p className="fdl-state-title">{title}</p>
      {message && <p className="fdl-state-message">{message}</p>}
      {onRetry && (
        <button type="button" className="fdl-button fdl-button-primary" onClick={onRetry}>
          {retryLabel}
        </button>
      )}
    </div>
  );
}
