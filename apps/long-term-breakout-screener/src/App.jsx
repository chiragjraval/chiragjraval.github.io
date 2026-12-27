import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ErrorState, LoadingState } from '@common-screener';
import { ltbDataSources, ltbShowSourceToggle } from './config/data.js';
import { createLtbDataClient } from './utils/detailClient.js';
import {
  LTB_DEFAULT_DATA_SOURCE,
  getMappingFailureNotice,
  normalizeDataSourceId,
  readDataSource,
  writeDataSource,
} from './utils/dataSource.js';
import {
  getMaxWeeksToBreak,
  readSharedFilters,
  writeSharedFilters,
} from './utils/breakoutFilters.js';
import AppHeader from './components/AppHeader.jsx';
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

export default function App() {
  const [activeTab, setActiveTab] = useState('this-week');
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

  return (
    <div className="site-page ltb-page">
      <AppHeader
        summary={state.summary}
        dataSource={activeDataSource}
        mappingFailureNotice={mappingFailureNotice}
        tabs={state.status === 'ready' ? TABS : []}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        controls={state.status === 'ready' ? (
          <SharedFilterPanel
            filters={sharedFilters}
            onChange={handleSharedFiltersChange}
            maxWeeks={maxWeeks}
            priceScaleMode={priceScaleMode}
            onPriceScaleChange={handlePriceScaleChange}
            dataSource={activeDataSource}
            dataSources={DATA_SOURCES}
            showDataSourceToggle={ltbShowSourceToggle}
            onDataSourceChange={handleDataSourceChange}
          />
        ) : null}
      />

      {state.status === 'loading' && (
        <LoadingState message="Loading breakout screener data…" />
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
        >
          {activeTab === 'this-week' && (
            <ThisWeekTab
              summary={state.summary}
              breakouts={state.breakouts.breakouts}
              dataClient={dataClient}
              priceScaleMode={priceScaleMode}
              sharedFilters={sharedFilters}
            />
          )}
          {activeTab === 'analysis' && (
            <BreakoutAnalysisTab
              breakouts={state.breakouts.breakouts}
              summary={state.summary}
              dataClient={dataClient}
              priceScaleMode={priceScaleMode}
              sharedFilters={sharedFilters}
            />
          )}
          {activeTab === 'stocks' && (
            <StocksTab
              summary={state.summary}
              dataClient={dataClient}
              priceScaleMode={priceScaleMode}
              sharedFilters={sharedFilters}
            />
          )}
          {activeTab === 'indices' && (
            <IndicesTab
              summary={state.summary}
              dataClient={dataClient}
              priceScaleMode={priceScaleMode}
              sharedFilters={sharedFilters}
            />
          )}
        </div>
      )}
    </div>
  );
}
