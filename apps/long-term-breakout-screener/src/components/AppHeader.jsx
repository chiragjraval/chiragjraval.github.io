import React from 'react';
import { formatDate, formatDateTime } from '../utils/formatting.js';

export default function AppHeader({
  summary,
  tabs = [],
  activeTab,
  onTabChange,
  priceScaleMode = 'log',
  onPriceScaleChange,
}) {
  const benchmark = summary?.benchmark?.name;
  const asOfWeek = summary?.asOfWeek ? formatDate(summary.asOfWeek) : null;
  const refreshed = summary?.generatedAt ? formatDateTime(summary.generatedAt) : null;
  const isLog = priceScaleMode !== 'linear';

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
        </div>
      )}

      <div className="ltb-price-scale" role="group" aria-label="Price chart scale">
        <span className="ltb-price-scale-label">Price scale</span>
        <div className="ltb-segmented-control">
          <button
            type="button"
            className={`ltb-segment-button${isLog ? ' is-active' : ''}`}
            aria-pressed={isLog}
            onClick={() => onPriceScaleChange?.('log')}
          >
            Logarithmic
          </button>
          <button
            type="button"
            className={`ltb-segment-button${!isLog ? ' is-active' : ''}`}
            aria-pressed={!isLog}
            onClick={() => onPriceScaleChange?.('linear')}
          >
            Linear
          </button>
        </div>
      </div>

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
