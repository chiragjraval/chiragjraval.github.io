import React, { useMemo } from 'react';
import {
  AreaSeries,
  BarSeries,
  ChartFrame,
  COLORS,
  EmptyState,
  LineSeries,
  Pane,
  SyncedChartGroup,
  formatDate,
  formatInteger,
  formatPercent,
  formatSignedPercent,
  linearScale,
  nearestIndex,
  niceTicks,
  paddedExtent,
} from '@common-screener';
import {
  buildBenchmarkYearlyReturns,
  buildYearlyBreakoutMetrics,
  yearCenterDate,
} from '../utils/analysisMetrics.js';
import {
  ANALYSIS_CHART_MARGINS,
  computeBarWidth,
  splitPlotHeight,
} from '../utils/chartLayout.js';

function buildYearAxisTicks(domain, xForDate, width) {
  const startYear = Number(String(domain?.[0] || '').slice(0, 4));
  const endYear = Number(String(domain?.[1] || '').slice(0, 4));
  if (!Number.isFinite(startYear) || !Number.isFinite(endYear) || endYear < startYear) {
    return [];
  }
  const years = [];
  for (let year = startYear; year <= endYear; year += 1) {
    years.push(year);
  }
  const maxTicks = width < 480 ? 4 : width < 720 ? 6 : 9;
  const wanted = Math.max(1, Math.min(maxTicks, years.length));
  const indices = new Set();
  if (wanted === 1) {
    indices.add(0);
  } else {
    for (let index = 0; index < wanted; index += 1) {
      indices.add(Math.round((index * (years.length - 1)) / (wanted - 1)));
    }
  }
  return [...indices]
    .sort((left, right) => left - right)
    .map((index) => {
      const year = years[index];
      return {
        key: year,
        x: xForDate(yearCenterDate(year)),
        label: String(year),
        anchor: 'middle',
      };
    });
}

function TooltipRow({ label, value, tone }) {
  return (
    <div className="ltb-analysis-tooltip-row">
      <span>{label}</span>
      <strong className={tone || ''}>{value}</strong>
    </div>
  );
}

function AnalysisTooltip({
  activeDate,
  metricsByYear,
  benchmarkByYear,
  benchmarkName,
  showBenchmark,
  weeklyOpen,
  weeklyDates,
}) {
  if (!activeDate) {
    return null;
  }
  const year = Number(String(activeDate).slice(0, 4));
  const metrics = metricsByYear.get(year);
  const benchmark = benchmarkByYear.get(year);
  const isWeeklyDate = weeklyDates.includes(activeDate);
  const weekIndex = isWeeklyDate ? nearestIndex(weeklyDates, activeDate) : -1;
  const weekRow = weekIndex >= 0 ? (weeklyOpen?.weeks?.[weekIndex] ?? null) : null;

  let difference = null;
  if (metrics && showBenchmark && Number.isFinite(benchmark?.returnPct) && Number.isFinite(metrics.avgReturn)) {
    difference = metrics.avgReturn - benchmark.returnPct;
  }

  return (
    <div className="ltb-analysis-tooltip">
      <p className="ltb-analysis-tooltip-date">{formatDate(activeDate)}</p>
      {metrics && (
        <div className="ltb-analysis-tooltip-section">
          <p className="ltb-analysis-tooltip-title">{metrics.year} yearly summary</p>
          <TooltipRow
            label="Total breakouts"
            value={`${formatInteger(metrics.total)} (${formatInteger(metrics.athCount)} ATH · ${formatInteger(metrics.nonAthCount)} Non-ATH)`}
          />
          <TooltipRow
            label="ATH share"
            value={metrics.total > 0 ? formatPercent(metrics.athShare, { digits: 1 }) : '—'}
          />
          <TooltipRow
            label="Open / closed"
            value={`${formatInteger(metrics.openCount)} / ${formatInteger(metrics.closedCount)}`}
          />
          <TooltipRow
            label="Average return"
            value={metrics.avgReturn == null
              ? '—'
              : `${formatSignedPercent(metrics.avgReturn, { digits: 1 })} (${formatInteger(metrics.returnsCount)} returns)`}
            tone={metrics.avgReturn > 0 ? 'ltb-positive' : metrics.avgReturn < 0 ? 'ltb-negative' : ''}
          />
          <TooltipRow
            label="Win rate"
            value={metrics.winRate == null
              ? '—'
              : `${formatPercent(metrics.winRate, { digits: 1 })} (${formatInteger(metrics.wins)}/${formatInteger(metrics.returnsCount)})`}
          />
          {showBenchmark && (
            <TooltipRow
              label={`${benchmarkName} calendar year`}
              value={Number.isFinite(benchmark?.returnPct)
                ? formatSignedPercent(benchmark.returnPct, { digits: 1 })
                : '—'}
              tone={benchmark?.returnPct > 0 ? 'ltb-positive' : benchmark?.returnPct < 0 ? 'ltb-negative' : ''}
            />
          )}
          {showBenchmark && difference != null && (
            <TooltipRow
              label="Difference"
              value={formatSignedPercent(difference, { digits: 1 })}
              tone={difference > 0 ? 'ltb-positive' : difference < 0 ? 'ltb-negative' : ''}
            />
          )}
        </div>
      )}
      {weekRow && (
        <div className="ltb-analysis-tooltip-section">
          <p className="ltb-analysis-tooltip-title">Week ending {formatDate(weekRow.date)}</p>
          <TooltipRow label="Open trades" value={formatInteger(weekRow.openCount)} />
          <TooltipRow label="Unique companies" value={formatInteger(weekRow.uniqueCompanies)} />
          <TooltipRow label="New entries" value={formatInteger(weekRow.newEntries)} />
          <TooltipRow label="Exits" value={formatInteger(weekRow.exits)} />
        </div>
      )}
      {!metrics && !weekRow && (
        <p className="ltb-muted">No data for this date.</p>
      )}
    </div>
  );
}

export default function AnalysisAlignedCharts({
  events = [],
  yearDomain = [],
  weeklyDates = [],
  chartDates = [],
  weeklyOpen,
  benchmarkWeekly = [],
  benchmarkName = 'NIFTY 500',
  benchmarkStatus = 'ready',
  emptyMessage = 'No stock breakouts match the current filters.',
}) {
  const yearly = useMemo(
    () => buildYearlyBreakoutMetrics(events, yearDomain),
    [events, yearDomain],
  );
  const benchmarkReturns = useMemo(
    () => buildBenchmarkYearlyReturns(benchmarkWeekly, yearDomain),
    [benchmarkWeekly, yearDomain],
  );
  const benchmarkByYear = useMemo(
    () => new Map(benchmarkReturns.map((row) => [row.year, row])),
    [benchmarkReturns],
  );
  const metricsByYear = useMemo(
    () => new Map(yearly.map((row) => [row.year, row])),
    [yearly],
  );
  const benchmarkHasData = benchmarkReturns.some((row) => Number.isFinite(row.returnPct));
  const showBenchmark = benchmarkStatus === 'ready' && benchmarkHasData;

  let benchmarkNotice = '';
  if (benchmarkStatus === 'loading') {
    benchmarkNotice = `Loading ${benchmarkName} benchmark data…`;
  } else if (benchmarkStatus === 'unavailable') {
    benchmarkNotice = `${benchmarkName} benchmark detail is unavailable; the comparison line is hidden.`;
  } else if (benchmarkStatus === 'ready' && !benchmarkHasData) {
    benchmarkNotice = `${benchmarkName} calendar-year returns are unavailable for the selected years; the comparison line is hidden.`;
  }

  const normalizedWeeklyDates = useMemo(
    () => Array.from(new Set(weeklyDates.filter(Boolean))).slice().sort(),
    [weeklyDates],
  );

  const renderTooltip = ({ activeDate }) => (
    <AnalysisTooltip
      activeDate={activeDate}
      metricsByYear={metricsByYear}
      benchmarkByYear={benchmarkByYear}
      benchmarkName={benchmarkName}
      showBenchmark={showBenchmark}
      weeklyOpen={weeklyOpen}
      weeklyDates={normalizedWeeklyDates}
    />
  );

  return (
    <div className="ltb-analysis-charts-card">
      <div className="ltb-analysis-charts-head">
        <div>
          <h3>Analysis charts</h3>
          {events.length === 0 && yearDomain.length > 0 && (
            <p className="ltb-analysis-chart-notice">{emptyMessage}</p>
          )}
        </div>
        <div className="ltb-analysis-chart-legend" aria-label="Analysis chart legend">
          <span className="ltb-analysis-legend-item">
            <span className="ltb-analysis-legend-swatch" style={{ background: COLORS.brand }} aria-hidden="true" />
            ATH (bottom)
          </span>
          <span className="ltb-analysis-legend-item">
            <span className="ltb-analysis-legend-swatch" style={{ background: COLORS.accent }} aria-hidden="true" />
            Non-ATH (top)
          </span>
          <span className="ltb-analysis-legend-item">
            <span className="ltb-analysis-legend-swatch is-line" style={{ background: COLORS.brand }} aria-hidden="true" />
            Average breakout return
          </span>
          <span className="ltb-analysis-legend-item">
            <span className="ltb-analysis-legend-swatch is-dashed" style={{ color: COLORS.warning }} aria-hidden="true" />
            {benchmarkName} calendar year
          </span>
          <span className="ltb-analysis-legend-item">
            <span className="ltb-analysis-legend-swatch is-line" style={{ background: COLORS.positive }} aria-hidden="true" />
            Win rate
          </span>
          <span className="ltb-analysis-legend-item">
            <span className="ltb-analysis-legend-swatch" style={{ background: COLORS.momentum }} aria-hidden="true" />
            Open trades by week
          </span>
        </div>
      </div>

      <p className="ltb-analysis-chart-note">
        Average breakout return is grouped by breakout year, while {benchmarkName} is a calendar-year return.
        This is an indicative comparison, not a matched holding-period benchmark.
      </p>
      {benchmarkNotice && (
        <p className="ltb-analysis-chart-notice" role="status">{benchmarkNotice}</p>
      )}

      {yearDomain.length === 0 ? (
        <EmptyState title="No chartable years" message={emptyMessage} />
      ) : (
        <SyncedChartGroup
          dates={chartDates}
          defaultRangeYears="all"
          renderTooltip={renderTooltip}
          tooltipMaxWidth={360}
          className="ltb-analysis-synced-charts"
        >
          <ChartFrame
            className="ltb-analysis-chart-frame"
            margins={ANALYSIS_CHART_MARGINS}
            height={(width) => (width < 600 ? 880 : 760)}
            ariaLabel="Breakout analysis charts: yearly breakouts and ATH, average return versus NIFTY 500, win rate, and open trades by week"
          >
            {({ plot, domain, xForDate, plotClipPath, activeDate }) => {
              const panes = splitPlotHeight(plot, [0.24, 0.24, 0.24, 0.28], 34);
              if (panes.length < 4) {
                return null;
              }
              const [paneBreakouts, paneReturn, paneWin, paneOpen] = panes;

              const maxTotal = Math.max(1, ...yearly.map((row) => row.total));
              const countDomain = [0, maxTotal * 1.12];
              const yCount = linearScale(countDomain, [paneBreakouts.bottom, paneBreakouts.top]);
              const countTicks = niceTicks(0, maxTotal, 4)
                .filter((value) => Number.isInteger(value));

              const returnValues = [
                0,
                ...yearly.map((row) => row.avgReturn).filter(Number.isFinite),
                ...(showBenchmark
                  ? benchmarkReturns.map((row) => row.returnPct).filter(Number.isFinite)
                  : []),
              ];
              const returnExtent = paddedExtent(returnValues, 0.12);
              const yReturn = linearScale(returnExtent, [paneReturn.bottom, paneReturn.top]);
              const returnTicks = niceTicks(returnExtent[0], returnExtent[1], 4);

              const winDomain = [0, 100];
              const yWin = linearScale(winDomain, [paneWin.bottom, paneWin.top]);
              const winTicks = [0, 25, 50, 75, 100];

              const maxOpen = Math.max(1, weeklyOpen?.peakOpenCount ?? 0);
              const openDomain = [0, maxOpen * 1.15];
              const yOpen = linearScale(openDomain, [paneOpen.bottom, paneOpen.top]);
              const openTicks = niceTicks(0, maxOpen, 4)
                .filter((value) => Number.isInteger(value));

              const yearPositions = yearly.map((row) => xForDate(row.date));
              const barWidth = computeBarWidth(yearPositions, { min: 6, max: 46, ratio: 0.58 });
              const activeYear = activeDate ? Number(String(activeDate).slice(0, 4)) : null;
              const activeYearRow = yearly.find((row) => row.year === activeYear);
              const highlightX = activeYearRow ? xForDate(activeYearRow.date) : null;
              const highlightWidth = Math.max(24, barWidth + 10);
              const xTicks = buildYearAxisTicks(domain, xForDate, plot.width);

              const renderYearHighlight = (pane) => (
                highlightX != null && (
                  <rect
                    className="ltb-analysis-year-highlight"
                    x={highlightX - highlightWidth / 2}
                    y={pane.top}
                    width={highlightWidth}
                    height={pane.height}
                    rx={4}
                  />
                )
              );

              return (
                <g>
                  <Pane
                    {...plot}
                    {...paneBreakouts}
                    yScale={yCount}
                    ticks={countTicks}
                    formatTick={(value) => formatInteger(value)}
                    title="1. Breakouts by year"
                  />
                  <Pane
                    {...plot}
                    {...paneReturn}
                    yScale={yReturn}
                    ticks={returnTicks}
                    formatTick={(value) => formatSignedPercent(value, { digits: 0 })}
                    title={`2. Average return vs ${benchmarkName}`}
                  />
                  <Pane
                    {...plot}
                    {...paneWin}
                    yScale={yWin}
                    ticks={winTicks}
                    formatTick={(value) => formatPercent(value, { digits: 0 })}
                    title="3. Win rate by year"
                  />
                  <Pane
                    {...plot}
                    {...paneOpen}
                    yScale={yOpen}
                    ticks={openTicks}
                    formatTick={(value) => formatInteger(value)}
                    title="4. Open trades by week"
                    showXAxis
                    xTicks={xTicks}
                  />

                  <g clipPath={plotClipPath}>
                    {renderYearHighlight(paneBreakouts)}
                    {renderYearHighlight(paneReturn)}
                    {renderYearHighlight(paneWin)}

                    <BarSeries
                      data={yearly}
                      x={(row) => xForDate(row.date)}
                      y={(row) => yCount(row.athCount)}
                      value={(row) => row.athCount}
                      baselineY={yCount(0)}
                      width={barWidth}
                      fill={COLORS.brand}
                      rx={2}
                      getKey={(row) => `ath-${row.year}`}
                    />
                    <BarSeries
                      data={yearly}
                      x={(row) => xForDate(row.date)}
                      y={(row) => yCount(row.total)}
                      value={(row) => row.nonAthCount}
                      baselineY={(row) => yCount(row.athCount)}
                      width={barWidth}
                      fill={COLORS.accent}
                      rx={2}
                      getKey={(row) => `non-ath-${row.year}`}
                    />

                    <LineSeries
                      data={yearly}
                      x={(row) => xForDate(row.date)}
                      y={(row) => (Number.isFinite(row.avgReturn) ? yReturn(row.avgReturn) : null)}
                      stroke={COLORS.brand}
                      strokeWidth={2}
                      showPoints
                      pointRadius={3.1}
                    />
                    {showBenchmark && (
                      <LineSeries
                        data={yearly}
                        x={(row) => xForDate(row.date)}
                        y={(row) => {
                          const value = benchmarkByYear.get(row.year)?.returnPct;
                          return Number.isFinite(value) ? yReturn(value) : null;
                        }}
                        stroke={COLORS.warning}
                        strokeWidth={2}
                        strokeDasharray="5 4"
                        showPoints
                        pointRadius={2.9}
                      />
                    )}

                    <LineSeries
                      data={yearly}
                      x={(row) => xForDate(row.date)}
                      y={(row) => (Number.isFinite(row.winRate) ? yWin(row.winRate) : null)}
                      stroke={COLORS.positive}
                      strokeWidth={2}
                      showPoints
                      pointRadius={3.1}
                    />

                    {weeklyOpen?.weeks?.length > 0 && (
                      <>
                        <AreaSeries
                          data={weeklyOpen.weeks}
                          x={(row) => xForDate(row.date)}
                          y={(row) => yOpen(row.openCount)}
                          baselineY={yOpen(0)}
                          fill={COLORS.momentumFill}
                        />
                        <LineSeries
                          data={weeklyOpen.weeks}
                          x={(row) => xForDate(row.date)}
                          y={(row) => yOpen(row.openCount)}
                          stroke={COLORS.momentum}
                          strokeWidth={1.8}
                          showPoints={weeklyOpen.weeks.length <= 40}
                          pointRadius={1.8}
                        />
                      </>
                    )}
                  </g>
                </g>
              );
            }}
          </ChartFrame>
        </SyncedChartGroup>
      )}
    </div>
  );
}
