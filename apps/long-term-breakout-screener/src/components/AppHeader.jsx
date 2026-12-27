import React from 'react';
import { formatDate, formatDateTime } from '../utils/formatting.js';
import { LTB_DATA_HELP_ITEMS } from '../utils/dataSource.js';

export default function AppHeader({
  summary,
  dataSource = null,
  mappingFailureNotice = null,
  tabs = [],
  activeTab,
  onTabChange,
  controls,
}) {
  const benchmark = summary?.benchmark?.name;
  const asOfWeek = summary?.asOfWeek ? formatDate(summary.asOfWeek) : null;
  const refreshed = summary?.generatedAt ? formatDateTime(summary.generatedAt) : null;
  return (
    <header className="page-heading ltb-heading ltb-heading-compact">
      <div className="ltb-header-top">
        <div className="ltb-brand-block">
          <p className="page-eyebrow">Stock Screeners</p>
          <div className="ltb-title-row">
            <h1>Long-Term Breakout Screener</h1>
            <span className="ltb-title-sub">Weekly breakouts with momentum and fundamental context</span>
          </div>
        </div>

        {summary && (
          <div className="ltb-meta ltb-meta-compact" aria-label="Dataset metadata">
            {asOfWeek && (
              <span className="ltb-meta-item">
                <span className="ltb-meta-label">As of</span>
                {asOfWeek}
              </span>
            )}
            {refreshed && (
              <span className="ltb-meta-item">
                <span className="ltb-meta-label">Refreshed</span>
                {refreshed}
              </span>
            )}
            {benchmark && (
              <span className="ltb-meta-item">
                <span className="ltb-meta-label">Benchmark</span>
                {benchmark}
              </span>
            )}
            {dataSource && (
              <span className="ltb-meta-item">
                <span className="ltb-meta-label">Source</span>
                <span className={`fdl-badge ltb-source-badge${dataSource.id === 'yfinance' ? ' is-info' : ''}`}>
                  {dataSource.label}
                </span>
              </span>
            )}
            <details className="ltb-data-help ltb-data-help-inline">
              <summary>About data</summary>
              <div className="ltb-data-help-grid">
                {LTB_DATA_HELP_ITEMS.map((item) => (
                  <div key={item.id} className="ltb-data-help-item">
                    <h2>{item.title}</h2>
                    <p>{item.body}</p>
                  </div>
                ))}
              </div>
            </details>
          </div>
        )}
      </div>

      {mappingFailureNotice && (
        <div className="ltb-mapping-warning" role="status" aria-live="polite">
          <span className="fdl-badge is-warning">Mapping warning</span>
          <span className="ltb-mapping-warning-message">{mappingFailureNotice.message}</span>
          {mappingFailureNotice.detail && (
            <span className="ltb-mapping-warning-detail">{mappingFailureNotice.detail}</span>
          )}
        </div>
      )}

      {controls}

      {summary && tabs.length > 0 && (
        <div className="fdl-tab-bar ltb-tabs" role="tablist" aria-label="Screener views">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              id={`ltb-tab-${tab.id}`}
              aria-selected={activeTab === tab.id}
              aria-controls={`ltb-panel-${tab.id}`}
              className={`fdl-tab${activeTab === tab.id ? ' is-active' : ''}`}
              onClick={() => onTabChange(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>
      )}
    </header>
  );
}
