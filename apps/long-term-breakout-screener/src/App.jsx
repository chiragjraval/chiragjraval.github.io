import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ErrorState, LoadingState } from '@common-screener';
import { ltbDataSources, ltbShowSourceToggle } from './config/data.js';
import { createLtbDataClient } from './utils/detailClient.js';
import {
  LTB_DATA_HELP_ITEMS,
  LTB_DEFAULT_DATA_SOURCE,
  getMappingFailureNotice,
  normalizeDataSourceId,
  readDataSource,
  writeDataSource,
} from './utils/dataSource.js';
import {
  getMaxWeeksToBreak,
  getSharedFilterGroupState,
  matchSharedFilterPreset,
  readSharedFilters,
  SHARED_FILTER_PRESETS,
  writeSharedFilters,
} from './utils/breakoutFilters.js';
import { formatDate, formatDateTime } from './utils/formatting.js';
import SharedFilterPanel from './components/SharedFilterPanel.jsx';
import ThisWeekTab from './components/ThisWeekTab.jsx';
import BreakoutAnalysisTab from './components/BreakoutAnalysisTab.jsx';
import StocksTab from './components/StocksTab.jsx';
import IndicesTab from './components/IndicesTab.jsx';

const TABS = [
  { id: 'this-week', label: 'Weekly Breakouts' },
  { id: 'analysis', label: 'Breakout Analysis' },
  { id: 'stocks', label: 'Stocks' },
  { id: 'indices', label: 'Indices' },
];

const PRICE_SCALE_STORAGE_KEY = 'fdl.ltb.priceScaleMode';

function readPriceScaleMode() {
  try {
    const stored = window.localStorage.getItem(PRICE_SCALE_STORAGE_KEY);
    return stored === 'linear' ? 'linear' : 'log';
  } catch {
    return 'log';
  }
}

function writePriceScaleMode(mode) {
  try {
    window.localStorage.setItem(PRICE_SCALE_STORAGE_KEY, mode === 'linear' ? 'linear' : 'log');
  } catch {
    // Ignore unavailable storage (private mode, blocked storage, etc.).
  }
}

const DATA_SOURCES = Object.values(ltbDataSources);

function mappingGapCompanies(summary) {
  const dq = summary?.dataQuality;
  if (!dq || typeof dq !== 'object') return [];
  const candidates = [
    dq.mappingGaps,
    dq.mappingFailures,
    dq.unmappedCompanies,
    dq.mapping?.failures,
    dq.mapping?.unmapped,
    dq.mapping?.entries,
  ];
  for (const list of candidates) {
    if (Array.isArray(list) && list.length > 0) return list;
  }
  // Fallback: skipped stocks often correspond to unresolved mapping/data gaps.
  if (Array.isArray(dq.skippedStocks) && dq.skippedStocks.length > 0) return dq.skippedStocks;
  return [];
}

function companyLabel(item) {
  if (!item || typeof item !== 'object') return String(item ?? '');
  return item.companyName || item.name || item.companyCode || item.screenerCompanyId || item.id || 'Unknown company';
}

function companyDetail(item) {
  if (!item || typeof item !== 'object') return '';
  const parts = [];
  if (item.companyCode && item.companyCode !== companyLabel(item)) parts.push(item.companyCode);
  if (item.status && item.status !== 'unresolved') parts.push(item.status);
  if (item.lastError) parts.push(item.lastError);
  else if (item.reason) parts.push(item.reason);
  return parts.join(' · ');
}

function TopbarMeta({ summary, dataSource, mappingFailureNotice }) {
  const host = typeof document !== 'undefined' ? document.getElementById('ltb-topbar-meta') : null;
  const [mappingOpen, setMappingOpen] = useState(false);
  const popoverRef = useRef(null);

  useEffect(() => {
    if (!mappingOpen) return undefined;
    const onDocMouseDown = (event) => {
      if (popoverRef.current && !popoverRef.current.contains(event.target)) {
        setMappingOpen(false);
      }
    };
    const onDocKeyDown = (event) => {
      if (event.key === 'Escape') setMappingOpen(false);
    };
    document.addEventListener('mousedown', onDocMouseDown);
    document.addEventListener('keydown', onDocKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocMouseDown);
      document.removeEventListener('keydown', onDocKeyDown);
    };
  }, [mappingOpen]);

  if (!host || !summary) {
    return null;
  }

  const asOfWeek = summary?.asOfWeek ? formatDate(summary.asOfWeek) : null;
  const refreshed = summary?.generatedAt ? formatDateTime(summary.generatedAt) : null;
  const benchmark = summary?.benchmark?.name || null;
  const gaps = mappingGapCompanies(summary);
  const gapCount = mappingFailureNotice?.failed ?? gaps.length;
  const gapSummary = gapCount > 0 ? `${gapCount} mapping gap${gapCount === 1 ? '' : 's'}` : 'Mapping gaps';

  return createPortal(
    <div className="ltb-topbar-meta" aria-label="Dataset metadata">
      {asOfWeek && (
        <span className="ltb-meta-item">
          <span className="ltb-meta-label">As of</span>
          <span className="ltb-meta-value">{asOfWeek}</span>
        </span>
      )}
      {refreshed && (
        <span className="ltb-meta-item">
          <span className="ltb-meta-label">Refreshed</span>
          <span className="ltb-meta-value">{refreshed}</span>
        </span>
      )}
      {benchmark && (
        <span className="ltb-meta-item">
          <span className="ltb-meta-label">Benchmark</span>
          <span className="ltb-meta-value">{benchmark}</span>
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
      {mappingFailureNotice && (
        <span className="ltb-meta-item ltb-mapping-meta" ref={popoverRef}>
          <button
            type="button"
            className="ltb-mapping-indicator"
            aria-label={`Mapping warning: ${gapSummary}. Open details.`}
            aria-haspopup="dialog"
            aria-expanded={mappingOpen}
            aria-controls="ltb-mapping-popover"
            title={mappingFailureNotice.message}
            onClick={() => setMappingOpen((open) => !open)}
          >
            <span className="ltb-mapping-indicator-icon" aria-hidden="true">⚠</span>
            <span className="ltb-mapping-indicator-text">{gapSummary}</span>
          </button>
          {mappingOpen && (
            <div className="ltb-mapping-popover" id="ltb-mapping-popover" role="dialog" aria-label="Mapping gaps">
              <div className="ltb-mapping-popover-head">
                <span className="ltb-mapping-popover-title">Mapping gaps</span>
                <button type="button" className="ltb-mapping-popover-close" aria-label="Close mapping gaps" onClick={() => setMappingOpen(false)}>×</button>
              </div>
              <p className="ltb-mapping-popover-summary">{mappingFailureNotice.message}</p>
              {mappingFailureNotice.detail && (
                <p className="ltb-mapping-popover-detail">{mappingFailureNotice.detail}</p>
              )}
              {gaps.length > 0 ? (
                <ul className="ltb-mapping-gap-list">
                  {gaps.map((item, index) => (
                    <li key={item?.screenerCompanyId || item?.companyCode || item?.id || index} className="ltb-mapping-gap-item">
                      <span className="ltb-mapping-gap-name">{companyLabel(item)}</span>
                      {companyDetail(item) && <span className="ltb-mapping-gap-detail">{companyDetail(item)}</span>}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="ltb-mapping-popover-empty">Company-level gap details are not available in this dataset summary.</p>
              )}
            </div>
          )}
        </span>
      )}
    </div>,
    host,
  );
}

export default function App() {
  const [activeTab, setActiveTab] = useState('this-week');
  const [railCollapsed, setRailCollapsed] = useState(false);
  const [filtersCollapsed, setFiltersCollapsed] = useState(false);
  const [activeDataSourceId, setActiveDataSourceId] = useState(() => (
    ltbShowSourceToggle ? readDataSource() : LTB_DEFAULT_DATA_SOURCE
  ));
  const [requestKey, setRequestKey] = useState(0);
  const [priceScaleMode, setPriceScaleMode] = useState(() => readPriceScaleMode());
  const [sharedFilters, setSharedFilters] = useState(() => readSharedFilters());
  const [state, setState] = useState({
    status: 'loading',
    summary: null,
    breakouts: null,
    error: null,
  });

  const activeDataSource = ltbDataSources[activeDataSourceId] || ltbDataSources[LTB_DEFAULT_DATA_SOURCE];
  const dataClient = useMemo(
    () => createLtbDataClient(activeDataSource.baseUrl),
    [activeDataSource.baseUrl],
  );

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setState({
      status: 'loading',
      summary: null,
      breakouts: null,
      error: null,
    });

    Promise.all([
      dataClient.loadSummary({ signal: controller.signal }),
      dataClient.loadBreakouts({ signal: controller.signal }),
    ])
      .then(([summary, breakouts]) => {
        if (!active) {
          return;
        }
        setState({
          status: 'ready',
          summary,
          breakouts,
          error: null,
        });
      })
      .catch((error) => {
        if (!active || error?.name === 'AbortError') {
          return;
        }
        setState({
          status: 'error',
          summary: null,
          breakouts: null,
          error,
        });
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [dataClient, requestKey]);

  useEffect(() => () => {
    dataClient.clearDetailCache();
  }, [dataClient]);

  const retry = useCallback(() => {
    setRequestKey((key) => key + 1);
  }, []);

  const handleDataSourceChange = useCallback((sourceId) => {
    const nextId = normalizeDataSourceId(sourceId);
    if (!ltbShowSourceToggle || nextId === activeDataSourceId) {
      return;
    }
    dataClient.clearDetailCache();
    writeDataSource(nextId);
    setActiveDataSourceId(nextId);
  }, [activeDataSourceId, dataClient]);

  const handlePriceScaleChange = useCallback((mode) => {
    const next = mode === 'linear' ? 'linear' : 'log';
    setPriceScaleMode(next);
    writePriceScaleMode(next);
  }, []);

  const handleSharedFiltersChange = useCallback((filters) => {
    const normalized = writeSharedFilters(filters);
    setSharedFilters(normalized);
  }, []);

  const maxWeeks = getMaxWeeksToBreak(state.breakouts?.breakouts);
  const mappingFailureNotice = getMappingFailureNotice(state.summary, activeDataSourceId);
  const filterGroupState = getSharedFilterGroupState(sharedFilters);
  const activePresetId = matchSharedFilterPreset(sharedFilters);
  const activePreset = SHARED_FILTER_PRESETS.find((p) => p.id === activePresetId);
  const filterChips = [
    activePreset ? activePreset.label : 'Custom',
    filterGroupState.type === 'ath' ? 'ATH' : filterGroupState.type === 'non-ath' ? 'Non-ATH' : 'All types',
    filterGroupState.duration === 'long-term' ? 'Long-Term' : filterGroupState.duration === 'short-term' ? 'Short-Term' : 'All durations',
    `Dur >=${sharedFilters.minWeeks ?? 1}w`,
    `Mom >=${sharedFilters.minMomentum ?? 0}`,
    `Fund >=${sharedFilters.minFundamentals ?? 0}`,
  ];

  return (
    <div className="site-page ltb-page ltb-page-workspace">
      <TopbarMeta summary={state.summary} dataSource={activeDataSource} mappingFailureNotice={mappingFailureNotice} />

      <div className={`ltb-workspace${railCollapsed ? ' is-rail-collapsed' : ''}`}>
        {!railCollapsed && (
        <aside className="ltb-rail" aria-label="Screener controls">
          <div className="ltb-rail-section ltb-rail-section-collapse">
            <button type="button" className="ltb-rail-collapse-btn" onClick={() => setRailCollapsed(true)} aria-label="Collapse sidebar" title="Collapse sidebar">
              ◀ Hide panel
            </button>
          </div>

          <div className="ltb-rail-section">
            <p className="ltb-rail-title">Views</p>
            <div className="ltb-rail-tabs" role="tablist" aria-label="Screener views">
              {TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  id={`ltb-tab-${tab.id}`}
                  aria-selected={activeTab === tab.id}
                  aria-controls={`ltb-panel-${tab.id}`}
                  className={`ltb-rail-tab${activeTab === tab.id ? ' is-active' : ''}`}
                  onClick={() => setActiveTab(tab.id)}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {state.status === 'ready' && (
            <div className="ltb-rail-section ltb-rail-filters">
              <div className="ltb-rail-title-row">
                <p className="ltb-rail-title">Filters</p>
                <button
                  type="button"
                  className="ltb-filter-toggle"
                  onClick={() => setFiltersCollapsed((v) => !v)}
                  aria-expanded={!filtersCollapsed}
                  aria-controls="ltb-filters-body"
                >
                  {filtersCollapsed ? 'Show' : 'Hide'}
                </button>
              </div>
              <div id="ltb-filters-body" className={filtersCollapsed ? 'is-collapsed' : ''}>
                <SharedFilterPanel
                  filters={sharedFilters}
                  onChange={handleSharedFiltersChange}
                  maxWeeks={maxWeeks}
                  dataSource={activeDataSource}
                  dataSources={DATA_SOURCES}
                  showDataSourceToggle={ltbShowSourceToggle}
                  onDataSourceChange={handleDataSourceChange}
                />
              </div>
            </div>
          )}

          <div className="ltb-rail-bottom">
            <details className="ltb-data-help">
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
        </aside>
        )}

        <main className="ltb-main">
          <div className="ltb-main-topbar">
            {railCollapsed && (
              <button type="button" className="ltb-rail-expand-btn" onClick={() => setRailCollapsed(false)} aria-label="Show sidebar" title="Show sidebar">
                ▶ Views &amp; filters
              </button>
            )}
            {state.status === 'ready' && (
              <div className="ltb-active-filters" aria-label="Active filters">
                {filterChips.map((chip, i) => (
                  <span key={i} className={`fdl-badge ltb-filter-chip${i === 0 && !activePresetId ? ' is-warning' : ''}`}>{chip}</span>
                ))}
              </div>
            )}
          </div>

          {state.status === 'loading' && (
            <LoadingState message="Loading breakout screener data." />
          )}

          {state.status === 'error' && (
            <ErrorState
              title="Could not load breakout screener data"
              message={state.error?.message || 'Unknown error while loading summary and breakout files.'}
              onRetry={retry}
            />
          )}

          {state.status === 'ready' && (
            <div
              key={activeDataSourceId}
              id={`ltb-panel-${activeTab}`}
              role="tabpanel"
              aria-labelledby={`ltb-tab-${activeTab}`}
              className="ltb-tab-host"
            >
              {activeTab === 'this-week' && (
                <ThisWeekTab
                  summary={state.summary}
                  breakouts={state.breakouts.breakouts}
                  dataClient={dataClient}
                  priceScaleMode={priceScaleMode}
                  onPriceScaleChange={handlePriceScaleChange}
                  sharedFilters={sharedFilters}
                />
              )}
              {activeTab === 'analysis' && (
                <BreakoutAnalysisTab
                  breakouts={state.breakouts.breakouts}
                  summary={state.summary}
                  dataClient={dataClient}
                  priceScaleMode={priceScaleMode}
                  onPriceScaleChange={handlePriceScaleChange}
                  sharedFilters={sharedFilters}
                />
              )}
              {activeTab === 'stocks' && (
                <StocksTab
                  summary={state.summary}
                  dataClient={dataClient}
                  priceScaleMode={priceScaleMode}
                  onPriceScaleChange={handlePriceScaleChange}
                  sharedFilters={sharedFilters}
                />
              )}
              {activeTab === 'indices' && (
                <IndicesTab
                  summary={state.summary}
                  dataClient={dataClient}
                  priceScaleMode={priceScaleMode}
                  onPriceScaleChange={handlePriceScaleChange}
                  sharedFilters={sharedFilters}
                />
              )}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
