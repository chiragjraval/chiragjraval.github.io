import React from 'react';
import { formatDate, formatDateTime } from '../utils/formatting.js';
import { LTB_DATA_HELP_ITEMS } from '../utils/dataSource.js';

export default function AppHeader({
  summary,
  dataSource = null,
  dataSources = [],
  showDataSourceToggle = false,
  onDataSourceChange,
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
    <header className="page-heading ltb-heading">
      <p className="page-eyebrow">Stock Screeners</p>
      <h1>Long-Term Breakout Screener</h1>
      <p className="page-intro">
        Weekly peak breakout candidates with momentum and fundamental durability context.
        Long-term events have at least 50 weeks from the prior peak to the breakout week.
      </p>

      {summary && (
        <div className="ltb-meta" aria-label="Dataset metadata">
          {asOfWeek && (
            <span className="ltb-meta-item">
              <span className="ltb-meta-label">As of week</span>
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
              <span className="ltb-meta-label">Momentum benchmark</span>
              {benchmark}
            </span>
          )}
          {dataSource && (
            <span className="ltb-meta-item">
              <span className="ltb-meta-label">Data source</span>
              <span className={`fdl-badge ltb-source-badge${dataSource.id === 'yfinance' ? ' is-info' : ''}`}>
                {dataSource.label}
              </span>
            </span>
          )}
        </div>
      )}

      {mappingFailureNotice && (
        <div className="ltb-mapping-warning" role="status" aria-live="polite">
          <span className="fdl-badge is-warning">Mapping warning</span>
          <span className="ltb-mapping-warning-message">{mappingFailureNotice.message}</span>
          {mappingFailureNotice.detail && (
            <span className="ltb-mapping-warning-detail">{mappingFailureNotice.detail}</span>
          )}
        </div>
      )}

      <details className="ltb-data-help">
        <summary>About data sources, adjustments and mapping</summary>
        <div className="ltb-data-help-grid">
          {LTB_DATA_HELP_ITEMS.map((item) => (
            <div key={item.id} className="ltb-data-help-item">
              <h2>{item.title}</h2>
              <p>{item.body}</p>
            </div>
          ))}
        </div>
      </details>

      {showDataSourceToggle && dataSources.length > 1 && (
        <div className="ltb-data-source-control">
          <span className="ltb-price-scale-label">Data source</span>
          <div className="ltb-segmented-control" role="group" aria-label="Data source">
            {dataSources.map((source) => {
              const active = source.id === dataSource?.id;
              return (
                <button
                  key={source.id}
                  type="button"
                  className={`ltb-segment-button${active ? ' is-active' : ''}`}
                  aria-pressed={active}
                  onClick={() => onDataSourceChange?.(source.id)}
                >
                  {source.label}
                </button>
              );
            })}
          </div>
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
