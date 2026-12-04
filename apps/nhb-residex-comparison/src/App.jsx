import { useEffect, useMemo, useState } from 'react';
import { alignSeries, HOUSING_SERIES } from './utils/alignSeries.js';
import { loadBenchmark, loadCity, loadManifest } from './utils/dataClient.js';
import {
  buildReturnSeries,
  calculateFullPeriodReturns,
  calculateSelectionReturns,
  EMPTY_SELECTION,
} from './utils/returns.js';
import { BENCHMARK_COLOR } from './components/chartOptions.js';
import HousingSeriesSelect from './components/HousingSeriesSelect.jsx';
import MultiPaneChart from './components/MultiPaneChart.jsx';
import ReturnAnalysisPanel from './components/ReturnAnalysisPanel.jsx';
import './App.css';

const dataBaseUrl = import.meta.env.VITE_NHB_DATA_BASE_URL || '/nhb-residex/';

const refreshDateFormatter = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  timeZone: 'Asia/Kolkata',
});

function formatRefreshTime(value) {
  const normalized = typeof value === 'string'
    ? value.replace(/(\.\d{3})\d+/, '$1')
    : value;
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  const formatted = refreshDateFormatter
    .format(date)
    .replace(/\b(am|pm)\b/i, (match) => match.toUpperCase());
  return `${formatted} IST`;
}

export default function App() {
  const [manifest, setManifest] = useState(null);
  const [manifestError, setManifestError] = useState('');
  const [stateId, setStateId] = useState('');
  const [cityFile, setCityFile] = useState('');
  const [benchmarkId, setBenchmarkId] = useState('');
  const [selectedSeriesIds, setSelectedSeriesIds] = useState(['composite']);
  const [series, setSeries] = useState(null);
  const [seriesError, setSeriesError] = useState('');
  const [loadingManifest, setLoadingManifest] = useState(true);
  const [loadingSeries, setLoadingSeries] = useState(false);
  const [selection, setSelection] = useState(EMPTY_SELECTION);

  useEffect(() => {
    const controller = new AbortController();
    loadManifest(dataBaseUrl, controller.signal)
      .then((value) => {
        setManifest(value);
        const defaultCity = value.cities.find(
          (city) => city.stateName === 'Karnataka' && city.cityName === 'Bengaluru',
        ) ?? value.cities[0];
        const firstBenchmark = value.benchmarks[0];
        if (defaultCity) {
          setStateId(defaultCity.stateId);
          setCityFile(defaultCity.file);
        }
        if (firstBenchmark) {
          setBenchmarkId(firstBenchmark.id);
        }
      })
      .catch((error) => {
        if (error.name !== 'AbortError') {
          setManifestError(error.message);
        }
      })
      .finally(() => setLoadingManifest(false));

    return () => controller.abort();
  }, []);

  const states = useMemo(() => {
    if (!manifest) {
      return [];
    }
    return [...new Map(
      manifest.cities.map((city) => [city.stateId, { id: city.stateId, name: city.stateName }]),
    ).values()].sort((left, right) => left.name.localeCompare(right.name));
  }, [manifest]);

  const cities = useMemo(
    () => manifest?.cities
      .filter((city) => city.stateId === stateId)
      .sort((left, right) => left.cityName.localeCompare(right.cityName)) ?? [],
    [manifest, stateId],
  );
  const selectedCity = manifest?.cities.find((city) => city.file === cityFile);
  const selectedBenchmark = manifest?.benchmarks.find(
    (benchmark) => benchmark.id === benchmarkId,
  );
  const selectedSeries = HOUSING_SERIES.filter((item) => selectedSeriesIds.includes(item.id));
  const availableSeries = selectedSeries.filter((item) => (
    series?.aligned.some((point) => point[`price_${item.id}`] !== null)
  ));
  const returnSeries = buildReturnSeries(
    availableSeries,
    selectedBenchmark?.name,
    BENCHMARK_COLOR,
  );
  const returnAnalysis = calculateSelectionReturns(
    series?.aligned ?? [],
    selection,
    returnSeries,
  ) ?? calculateFullPeriodReturns(
    series?.aligned ?? [],
    returnSeries,
  );
  const refreshLabel = manifest?.generatedAt ? formatRefreshTime(manifest.generatedAt) : null;
  const hasSelection = selection.mode === 'range'
    ? selection.startIndex !== null
    : selection.index !== null;

  useEffect(() => {
    if (!hasSelection) {
      return undefined;
    }

    function handlePointerDown(event) {
      const target = event.target;
      if (!(target instanceof Element)) {
        return;
      }
      if (target.closest('.nhb-comparison-card') || target.closest('.nhb-return-card')) {
        return;
      }
      setSelection(EMPTY_SELECTION);
    }

    document.addEventListener('pointerdown', handlePointerDown, true);
    return () => document.removeEventListener('pointerdown', handlePointerDown, true);
  }, [hasSelection]);

  useEffect(() => {
    setSelection(EMPTY_SELECTION);
  }, [cityFile, benchmarkId, selectedSeriesIds]);

  useEffect(() => {
    if (!selectedCity || !selectedBenchmark) {
      setSeries(null);
      return undefined;
    }

    const controller = new AbortController();
    setLoadingSeries(true);
    setSeriesError('');
    setSeries(null);
    Promise.all([
      loadCity(dataBaseUrl, selectedCity.file, controller.signal),
      loadBenchmark(dataBaseUrl, selectedBenchmark.file, controller.signal),
    ])
      .then(([cityData, benchmarkData]) => {
        setSeries({
          cityData,
          benchmarkData,
          aligned: alignSeries(cityData.observations, benchmarkData.observations),
        });
      })
      .catch((error) => {
        if (error.name !== 'AbortError') {
          setSeriesError(error.message);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoadingSeries(false);
        }
      });

    return () => controller.abort();
  }, [selectedCity?.file, selectedBenchmark?.file]);

  function changeState(nextStateId) {
    setStateId(nextStateId);
    const firstCity = manifest?.cities
      .filter((city) => city.stateId === nextStateId)
      .sort((left, right) => left.cityName.localeCompare(right.cityName))[0];
    setCityFile(firstCity?.file ?? '');
  }

  function toggleSeries(seriesId) {
    setSelectedSeriesIds((current) => (
      current.includes(seriesId)
        ? current.filter((id) => id !== seriesId)
        : [...current, seriesId]
    ));
  }

  function selectChartIndex(index) {
    const parsed = Number(index);
    if (
      !series?.aligned.length
      || !Number.isInteger(parsed)
      || parsed < 0
      || parsed >= series.aligned.length
    ) {
      return;
    }

    setSelection({
      mode: 'point',
      index: parsed,
      startIndex: null,
      endIndex: null,
    });
  }

  function selectChartRange(startIndex, endIndex) {
    const parsedStart = Number(startIndex);
    const parsedEnd = Number(endIndex);
    const length = series?.aligned.length ?? 0;
    if (
      length === 0
      || !Number.isInteger(parsedStart)
      || !Number.isInteger(parsedEnd)
      || parsedStart < 0
      || parsedStart >= length
      || parsedEnd < 0
      || parsedEnd >= length
    ) {
      return;
    }

    setSelection({
      mode: 'range',
      index: null,
      startIndex: Math.min(parsedStart, parsedEnd),
      endIndex: Math.max(parsedStart, parsedEnd),
    });
  }

  function clearSelection() {
    setSelection(EMPTY_SELECTION);
  }

  return (
    <div className="site-page nhb-page">
      <header className="nhb-heading">
        <p className="page-eyebrow">Financial Data Lab</p>
        <h1>NHB Residex comparison</h1>
        <p className="page-intro">
          Compare quarterly NHB city prices with weekly NIFTY index observations.
          Each quarter uses the latest benchmark value on or before its end date.
        </p>
      </header>

      {refreshLabel && (
        <p className="nhb-data-status">
          <span className="nhb-chip nhb-chip-refresh">
            Data refreshed:{' '}
            <time dateTime={manifest.generatedAt} title={manifest.generatedAt}>
              {refreshLabel}
            </time>
          </span>
        </p>
      )}

      {loadingManifest && <p className="nhb-notice" role="status">Loading available cities and benchmarks…</p>}
      {manifestError && <p className="nhb-notice nhb-error" role="alert">Could not load comparison data: {manifestError}</p>}

      {manifest && (
        <>
          <section className="nhb-controls" aria-label="Comparison options">
            <div>
              <label className="form-label" htmlFor="nhb-state">State</label>
              <select
                className="form-select"
                id="nhb-state"
                value={stateId}
                onChange={(event) => changeState(event.target.value)}
              >
                {states.map((state) => (
                  <option key={state.id} value={state.id}>{state.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="form-label" htmlFor="nhb-city">City</label>
              <select
                className="form-select"
                id="nhb-city"
                value={cityFile}
                onChange={(event) => setCityFile(event.target.value)}
                disabled={cities.length === 0}
              >
                {cities.map((city) => (
                  <option key={city.file} value={city.file}>{city.cityName}</option>
                ))}
              </select>
            </div>
            <HousingSeriesSelect
              options={HOUSING_SERIES}
              selectedIds={selectedSeriesIds}
              onToggle={toggleSeries}
            />
            <div>
              <label className="form-label" htmlFor="nhb-benchmark">Index to Compare</label>
              <select
                className="form-select"
                id="nhb-benchmark"
                value={benchmarkId}
                onChange={(event) => setBenchmarkId(event.target.value)}
              >
                {manifest.benchmarks.map((benchmark) => (
                  <option key={benchmark.id} value={benchmark.id}>{benchmark.name}</option>
                ))}
              </select>
            </div>
          </section>

          {loadingSeries && <p className="nhb-notice" role="status">Loading selected series…</p>}
          {seriesError && <p className="nhb-notice nhb-error" role="alert">Could not load the selected series: {seriesError}</p>}
          {!loadingSeries && !seriesError && series?.aligned.length === 0 && (
            <p className="nhb-notice" role="status">
              No benchmark observation is available on or before the selected city series.
            </p>
          )}
          {!loadingSeries && selectedSeriesIds.length === 0 && (
            <p className="nhb-notice" role="status">
              Select at least one housing price series to display the charts.
            </p>
          )}
          {!loadingSeries && selectedSeriesIds.length > 0 && series?.aligned.length > 0
            && availableSeries.length === 0 && (
              <p className="nhb-notice" role="status">
                No observations are available for the selected housing price series.
              </p>
            )}

          {series?.aligned.length > 0 && availableSeries.length > 0 && (
            <>
              <p className="nhb-muted nhb-chart-summary">
                <strong>{selectedCity.cityName}</strong>, {selectedCity.stateName} ·{' '}
                <strong>{selectedBenchmark.name}</strong>
                {' · '}Relative comparison starts {series.aligned[0].quarterEnd}
              </p>

              <div className="nhb-chart-toolbar">
                <p className="nhb-chart-instructions">
                  <strong>Point or range</strong>
                  Full-period returns are shown by default. Click a quarter for point
                  returns, or drag across any pane for a range. On touch screens, tap a
                  quarter, or touch two quarters at the same time to select a range and drag
                  either finger to adjust that side.
                </p>
                <div className="nhb-chart-actions">
                  <button
                    type="button"
                    className="nhb-action-button nhb-action-button-secondary"
                    onClick={clearSelection}
                    disabled={!hasSelection}
                  >
                    Clear
                  </button>
                </div>
              </div>

              <ReturnAnalysisPanel
                analysis={returnAnalysis}
                onClear={clearSelection}
              />

              <section className="nhb-chart-card nhb-comparison-card" aria-labelledby="comparison-chart-heading">
                <div className="nhb-comparison-heading">
                  <div>
                    <h2 id="comparison-chart-heading">Housing versus index</h2>
                    <p className="nhb-muted">
                      All three views share one quarter axis. Hover or tap for a combined
                      tooltip. Drag across any pane on desktop, or use two fingers on a touch
                      screen to select and adjust a range. Use the pane controls to hide or
                      maximize a view.
                    </p>
                  </div>
                </div>
                <MultiPaneChart
                  data={series.aligned}
                  housingSeries={availableSeries}
                  benchmarkName={selectedBenchmark.name}
                  selection={selection}
                  onSelectIndex={selectChartIndex}
                  onSelectRange={selectChartRange}
                />
              </section>
            </>
          )}
        </>
      )}
    </div>
  );
}
