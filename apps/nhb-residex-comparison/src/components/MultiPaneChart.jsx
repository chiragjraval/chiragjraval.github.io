import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  BENCHMARK_COLOR,
  SELECTION_COLOR,
  SELECTION_FILL,
} from './chartOptions.js';

const DRAG_THRESHOLD_PX = 5;
const PANE_GAP_PX = 26;
const PANE_DEFS = [
  { id: 'relative', label: 'Relative' },
  { id: 'rebased', label: 'Rebased' },
  { id: 'raw', label: 'Raw' },
];

const dateFormatter = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

function formatDate(value) {
  if (!value) {
    return '';
  }
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? value : dateFormatter.format(date);
}

function formatQuarterShort(value) {
  if (!value) {
    return '';
  }
  const [year, month] = value.split('-');
  return `${year.slice(-2)} Q${Math.ceil(Number(month) / 3)}`;
}

function formatQuarterFull(value) {
  if (!value) {
    return '';
  }
  const [year, month] = value.split('-');
  return `${year} Q${Math.ceil(Number(month) / 3)}`;
}

function formatTick(value, paneId) {
  if (paneId === 'relative') {
    return Number(value).toFixed(3);
  }
  if (paneId === 'rebased') {
    return Number(value).toFixed(0);
  }
  return Number(value).toLocaleString('en-IN', { maximumFractionDigits: 0 });
}

function formatTooltipValue(value, digits) {
  if (!Number.isFinite(value)) {
    return '—';
  }
  return value.toLocaleString('en-IN', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

function paddedExtent(values) {
  const finite = values.filter((value) => Number.isFinite(value));
  if (finite.length === 0) {
    return [0, 1];
  }

  let min = Math.min(...finite);
  let max = Math.max(...finite);
  if (min === max) {
    const pad = Math.abs(min) * 0.1 || 1;
    min -= pad;
    max += pad;
  }

  const padding = (max - min) * 0.08;
  return [min - padding, max + padding];
}

function buildTicks([min, max], count = 5) {
  if (!Number.isFinite(min) || !Number.isFinite(max) || max <= min) {
    return [0, 1];
  }

  const roughStep = (max - min) / count;
  const magnitude = 10 ** Math.floor(Math.log10(roughStep));
  const residual = roughStep / magnitude;
  const step = (residual >= 7.5 ? 10 : residual >= 3.5 ? 5 : residual >= 1.5 ? 2 : 1)
    * magnitude;
  const start = Math.ceil(min / step) * step;
  const end = Math.floor(max / step) * step;
  const ticks = [];
  for (let value = start; value <= end + step * 1e-6; value += step) {
    ticks.push(Number(value.toFixed(10)));
  }

  return ticks.length >= 2 ? ticks : [min, max];
}

function linePath(segments) {
  return segments
    .map((segment) => segment
      .map(([x, y], index) => `${index === 0 ? 'M' : 'L'}${x.toFixed(2)} ${y.toFixed(2)}`)
      .join(' '))
    .filter(Boolean)
    .join(' ');
}

function hasValue(value) {
  return Number.isFinite(value) && value > 0;
}

export default function MultiPaneChart({
  data,
  housingSeries,
  benchmarkName,
  selection,
  onSelectIndex,
  onSelectRange,
}) {
  const containerRef = useRef(null);
  const svgRef = useRef(null);
  const dragRef = useRef(null);
  const touchModeRef = useRef(false);
  const [width, setWidth] = useState(760);
  const [hoverIndex, setHoverIndex] = useState(null);
  const [previewSelection, setPreviewSelection] = useState(null);
  const [visiblePanes, setVisiblePanes] = useState({
    rebased: true,
    relative: true,
    raw: true,
  });
  const [focusedPane, setFocusedPane] = useState(null);
  const clipId = useId().replace(/[^a-zA-Z0-9_-]/g, '');

  useEffect(() => {
    const element = containerRef.current;
    if (!element) {
      return undefined;
    }

    function updateWidth(nextWidth) {
      if (Number.isFinite(nextWidth) && nextWidth > 0) {
        setWidth(Math.max(300, Math.floor(nextWidth)));
      }
    }

    updateWidth(element.getBoundingClientRect().width);
    const observer = new ResizeObserver((entries) => {
      updateWidth(entries[0]?.contentRect?.width);
    });
    observer.observe(element);
    const handleWindowResize = () => updateWidth(element.getBoundingClientRect().width);
    window.addEventListener('resize', handleWindowResize);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', handleWindowResize);
    };
  }, []);

  useEffect(() => {
    if (focusedPane && !visiblePanes[focusedPane]) {
      setFocusedPane(null);
    }
  }, [focusedPane, visiblePanes]);

  const baseQuarter = data[0]?.quarterEnd;
  const availablePanes = PANE_DEFS.filter((pane) => visiblePanes[pane.id]);
  const renderPanes = focusedPane
    ? PANE_DEFS.filter((pane) => pane.id === focusedPane)
    : availablePanes;
  const paneCount = renderPanes.length;

  const leftMargin = width < 640 ? 48 : 66;
  const rightMargin = width < 640 ? 18 : 24;
  const topMargin = 6;
  const bottomMargin = 8;
  const axisHeight = 46;
  const paneHeight = focusedPane
    ? Math.max(360, Math.min(576, Math.round(width * 0.66)))
    : width < 640
      ? 202
      : 235;
  const totalHeight = paneCount > 0
    ? topMargin
      + paneCount * paneHeight
      + (paneCount - 1) * PANE_GAP_PX
      + axisHeight
      + bottomMargin
    : 220;

  const plotLeft = leftMargin;
  const plotRight = width - rightMargin;
  const plotWidth = Math.max(10, plotRight - plotLeft);
  const availableHeight = totalHeight - topMargin - axisHeight - bottomMargin;
  const blockHeight = paneCount > 0
    ? (availableHeight - (paneCount - 1) * PANE_GAP_PX) / paneCount
    : 0;

  let paneCursor = topMargin;
  const panes = renderPanes.map((definition) => {
    const paneTop = paneCursor + 22;
    const paneBottom = paneCursor + blockHeight - 2;
    const pane = {
      ...definition,
      outerTop: paneCursor,
      titleY: paneCursor + 14,
      top: paneTop,
      bottom: paneBottom,
      height: Math.max(20, paneBottom - paneTop),
    };
    paneCursor += blockHeight + PANE_GAP_PX;
    return pane;
  });

  const xAxisY = panes.length > 0 ? panes[panes.length - 1].bottom : totalHeight - axisHeight;
  const xAt = (index) => {
    if (data.length <= 1) {
      return plotLeft + plotWidth / 2;
    }
    return plotLeft + (index / (data.length - 1)) * plotWidth;
  };

  const rebasedValues = [100];
  const relativeValues = [];
  const rawValues = [];
  for (const point of data) {
    if (Number.isFinite(point.benchmarkRebased)) {
      rebasedValues.push(point.benchmarkRebased);
    }
    if (hasValue(point.benchmarkValue)) {
      rawValues.push(point.benchmarkValue);
    }
    for (const series of housingSeries) {
      if (hasValue(point[`rebased_${series.id}`])) {
        rebasedValues.push(point[`rebased_${series.id}`]);
      }
      if (hasValue(point[`ratio_${series.id}`])) {
        relativeValues.push(point[`ratio_${series.id}`]);
      }
      if (hasValue(point[`price_${series.id}`])) {
        rawValues.push(point[`price_${series.id}`]);
      }
    }
  }

  const domains = {
    rebased: paddedExtent(rebasedValues),
    relative: paddedExtent(relativeValues),
    raw: paddedExtent(rawValues),
  };
  const axisTicks = {
    rebased: buildTicks(domains.rebased),
    relative: buildTicks(domains.relative),
    raw: buildTicks(domains.raw),
  };

  const tickIndices = useMemo(() => {
    const count = data.length;
    if (count === 0) {
      return [];
    }
    const maxTicks = width < 640 ? 5 : 9;
    const step = Math.max(1, Math.ceil(count / maxTicks));
    const indices = [];
    for (let index = 0; index < count; index += step) {
      indices.push(index);
    }
    if (indices[indices.length - 1] !== count - 1) {
      if (count - 1 - indices[indices.length - 1] < step * 0.5) {
        indices.pop();
      }
      indices.push(count - 1);
    }
    return indices;
  }, [data.length, width]);

  function yFor(value, [min, max], pane) {
    if (!Number.isFinite(value) || max <= min) {
      return pane.bottom;
    }
    return pane.bottom - ((value - min) / (max - min)) * pane.height;
  }

  function buildSegments(pane, key, domain) {
    const segments = [];
    let current = [];
    data.forEach((point, index) => {
      const value = Number(point[key]);
      if (hasValue(value)) {
        current.push([xAt(index), yFor(value, domain, pane)]);
      } else if (current.length > 0) {
        segments.push(current);
        current = [];
      }
    });
    if (current.length > 0) {
      segments.push(current);
    }
    return segments;
  }

  function dataDots(pane, key, domain, color) {
    return data.map((point, index) => {
      const value = Number(point[key]);
      if (!hasValue(value)) {
        return null;
      }

      return (
        <circle
          key={`${key}-${point.quarterEnd}`}
          cx={xAt(index)}
          cy={yFor(value, domain, pane)}
          r={2.5}
          fill={color}
          stroke="#fff"
          strokeWidth={0.7}
          pointerEvents="none"
        />
      );
    });
  }

  function panesByType(type) {
    return panes.filter((pane) => pane.id === type);
  }

  function togglePane(paneId) {
    setVisiblePanes((current) => ({
      ...current,
      [paneId]: !current[paneId],
    }));
  }

  function toggleFocusedPane(paneId) {
    setFocusedPane((current) => (current === paneId ? null : paneId));
  }

  function indexFromClientX(clientX) {
    const svg = svgRef.current;
    if (!svg || data.length === 0) {
      return null;
    }

    const bounds = svg.getBoundingClientRect();
    const x = clientX - bounds.left;
    if (x < plotLeft - 4 || x > plotRight + 4) {
      return null;
    }
    if (data.length === 1) {
      return 0;
    }

    const ratio = (x - plotLeft) / plotWidth;
    return Math.max(0, Math.min(data.length - 1, Math.round(ratio * (data.length - 1))));
  }

  function handlePointerDown(event) {
    if (event.button !== undefined && event.button !== 0) {
      return;
    }

    touchModeRef.current = event.pointerType !== 'mouse';
    const index = indexFromClientX(event.clientX);
    if (index === null) {
      return;
    }

    dragRef.current = {
      pointerId: event.pointerId,
      startIndex: index,
      lastIndex: index,
      startClientX: event.clientX,
      active: false,
    };
    event.currentTarget.setPointerCapture?.(event.pointerId);
    setHoverIndex(index);
  }

  function handlePointerMove(event) {
    const drag = dragRef.current;
    if (!drag) {
      if (event.pointerType === 'mouse') {
        touchModeRef.current = false;
      }
      setHoverIndex(indexFromClientX(event.clientX));
      return;
    }

    if (drag.pointerId !== event.pointerId) {
      return;
    }

    const index = indexFromClientX(event.clientX);
    if (index === null) {
      return;
    }

    drag.lastIndex = index;
    if (!drag.active && Math.abs(event.clientX - drag.startClientX) >= DRAG_THRESHOLD_PX) {
      drag.active = true;
    }

    if (drag.active) {
      setHoverIndex(null);
      setPreviewSelection({
        mode: 'range',
        index: null,
        startIndex: Math.min(drag.startIndex, index),
        endIndex: Math.max(drag.startIndex, index),
      });
    }
  }

  function endPointer(event) {
    const drag = dragRef.current;
    if (!drag) {
      return;
    }

    const index = indexFromClientX(event?.clientX) ?? drag.lastIndex;
    dragRef.current = null;
    setPreviewSelection(null);
    event?.currentTarget?.releasePointerCapture?.(drag.pointerId);

    if (drag.active) {
      const startIndex = Math.min(drag.startIndex, index);
      const endIndex = Math.max(drag.startIndex, index);
      if (startIndex !== endIndex) {
        onSelectRange(startIndex, endIndex);
        return;
      }
    }

    onSelectIndex(drag.startIndex);
  }

  function handlePointerLeave() {
    if (!dragRef.current) {
      setHoverIndex(null);
    }
  }

  const activeSelection = previewSelection ?? selection;
  const rangeSelection = activeSelection?.mode === 'range'
    && activeSelection.startIndex !== null
    && activeSelection.endIndex !== null
    ? activeSelection
    : null;
  const pointSelection = activeSelection?.mode === 'point'
    && activeSelection.index !== null
    ? activeSelection
    : null;
  const selectionX1 = rangeSelection ? xAt(rangeSelection.startIndex) : null;
  const selectionX2 = rangeSelection ? xAt(rangeSelection.endIndex) : null;
  const pointX = pointSelection ? xAt(pointSelection.index) : null;

  const touchSelectionIndex = touchModeRef.current && pointSelection
    ? pointSelection.index
    : null;
  const tooltipIndex = hoverIndex ?? touchSelectionIndex;
  const hoveredPoint = tooltipIndex !== null ? data[tooltipIndex] : null;
  const hoverX = tooltipIndex !== null ? xAt(tooltipIndex) : null;
  const mobileTooltip = width < 640;
  const tooltipOnLeft = hoverX !== null && hoverX > width * 0.55;
  const tooltipStyle = tooltipOnLeft
    ? { right: `${width - hoverX + 12}px`, top: '8px' }
    : { left: `${hoverX + 12}px`, top: '8px' };

  const paneTitles = {
    rebased: `Rebased values · 100 = ${formatQuarterShort(baseQuarter)}`,
    relative: 'Relative performance ratio · INR/sq. ft. ÷ index',
    raw: 'Raw values · INR/sq. ft. and index points (shared axis)',
  };

  function renderTooltipBody() {
    if (!hoveredPoint) {
      return null;
    }

    return (
      <>
        <div className="nhb-tooltip-head">
          <div>
            <strong>{formatQuarterFull(hoveredPoint.quarterEnd)}</strong>
            <span className="nhb-tooltip-sub">Q end {formatDate(hoveredPoint.quarterEnd)}</span>
          </div>
          {hoveredPoint.benchmarkDate && (
            <span className="nhb-tooltip-sub">
              {benchmarkName}: {formatDate(hoveredPoint.benchmarkDate)}
            </span>
          )}
        </div>
        <div className="nhb-tooltip-scroll">
          <table className="nhb-tooltip-table">
            <thead>
              <tr>
                <th scope="col">Series</th>
                <th scope="col">Rebased</th>
                <th scope="col">Ratio</th>
                <th scope="col">Raw</th>
              </tr>
            </thead>
            <tbody>
              {housingSeries.map((series) => (
                <tr key={series.id}>
                  <th scope="row">
                    <span
                      className="nhb-series-swatch"
                      style={{ '--swatch-color': series.color }}
                      aria-hidden="true"
                    />
                    {series.label}
                  </th>
                  <td>{formatTooltipValue(Number(hoveredPoint[`rebased_${series.id}`]), 1)}</td>
                  <td>{formatTooltipValue(Number(hoveredPoint[`ratio_${series.id}`]), 4)}</td>
                  <td>{formatTooltipValue(Number(hoveredPoint[`price_${series.id}`]), 0)}</td>
                </tr>
              ))}
              <tr>
                <th scope="row">
                  <span
                    className="nhb-series-swatch is-benchmark"
                    style={{ '--swatch-color': BENCHMARK_COLOR }}
                    aria-hidden="true"
                  />
                  {benchmarkName}
                </th>
                <td>{formatTooltipValue(Number(hoveredPoint.benchmarkRebased), 1)}</td>
                <td>—</td>
                <td>{formatTooltipValue(Number(hoveredPoint.benchmarkValue), 0)}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="nhb-tooltip-note">
          Rebased base {formatQuarterShort(baseQuarter)} = 100 · Raw: INR/sq. ft.
          for housing, index points for {benchmarkName}.
        </p>
      </>
    );
  }

  if (paneCount === 0) {
    return (
      <div className="nhb-comparison" ref={containerRef}>
        <PaneControls
          focusedPane={focusedPane}
          visiblePanes={visiblePanes}
          onTogglePane={togglePane}
          onToggleFocus={toggleFocusedPane}
        />
        <p className="nhb-notice" role="status">
          All panes are hidden. Select at least one pane to show the comparison charts.
        </p>
      </div>
    );
  }

  return (
    <div className="nhb-comparison" ref={containerRef}>
      <div className="nhb-comparison-topbar">
        <PaneControls
          focusedPane={focusedPane}
          visiblePanes={visiblePanes}
          onTogglePane={togglePane}
          onToggleFocus={toggleFocusedPane}
        />
        <div className="nhb-chart-legend" aria-label="Series legend">
          {housingSeries.map((series) => (
            <span className="nhb-legend-item" key={series.id}>
              <span
                className="nhb-legend-line"
                style={{ '--legend-color': series.color }}
                aria-hidden="true"
              />
              {series.label}
            </span>
          ))}
          <span className="nhb-legend-item">
            <span
              className="nhb-legend-line is-dashed"
              style={{ '--legend-color': BENCHMARK_COLOR }}
              aria-hidden="true"
            />
            {benchmarkName}
          </span>
        </div>
      </div>

      {mobileTooltip && hoveredPoint && !dragRef.current && (
        <div className="nhb-shared-tooltip is-inline" role="status">
          {renderTooltipBody()}
        </div>
      )}

      <div className="nhb-chart-stage">
        <svg
          ref={svgRef}
          className="nhb-chart-svg"
          width={width}
          height={totalHeight}
          viewBox={`0 0 ${width} ${totalHeight}`}
          role="img"
          aria-label={`Shared comparison of ${housingSeries.map((series) => series.label).join(', ')} and ${benchmarkName} across rebased, relative, and raw panes`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={endPointer}
          onPointerCancel={endPointer}
          onPointerLeave={handlePointerLeave}
        >
          <title>Housing prices versus {benchmarkName}</title>
          <defs>
            {panes.map((pane) => (
              <clipPath id={`${clipId}-${pane.id}`} key={pane.id}>
                <rect
                  x={plotLeft}
                  y={pane.top}
                  width={plotWidth}
                  height={pane.height}
                />
              </clipPath>
            ))}
          </defs>

          {tickIndices.map((index) => (
            <line
              key={`v-grid-${index}`}
              className="nhb-grid-line"
              x1={xAt(index)}
              x2={xAt(index)}
              y1={panes[0].top}
              y2={panes[panes.length - 1].bottom}
            />
          ))}

          {panes.map((pane) => {
            const domain = domains[pane.id];
            const ticks = axisTicks[pane.id];
            return (
              <g key={`${pane.id}-frame`}>
                {ticks.map((tick) => (
                  <line
                    key={`${pane.id}-h-grid-${tick}`}
                    className="nhb-grid-line"
                    x1={plotLeft}
                    x2={plotRight}
                    y1={yFor(tick, domain, pane)}
                    y2={yFor(tick, domain, pane)}
                  />
                ))}
                <line
                  className="nhb-axis-line"
                  x1={plotLeft}
                  x2={plotLeft}
                  y1={pane.top}
                  y2={pane.bottom}
                />
                <text className="nhb-pane-title" x={plotLeft} y={pane.titleY}>
                  {paneTitles[pane.id]}
                </text>
                {ticks.map((tick) => (
                  <text
                    className="nhb-axis-tick"
                    key={`${pane.id}-left-tick-${tick}`}
                    x={plotLeft - 6}
                    y={yFor(tick, domain, pane) + 3}
                    textAnchor="end"
                  >
                    {formatTick(tick, pane.id)}
                  </text>
                ))}
              </g>
            );
          })}

          {rangeSelection && (
            <>
              {panes.map((pane) => (
                <rect
                  key={`${pane.id}-selection-fill`}
                  x={Math.min(selectionX1, selectionX2)}
                  y={pane.top}
                  width={Math.max(1, Math.abs(selectionX2 - selectionX1))}
                  height={pane.height}
                  fill={SELECTION_FILL}
                  pointerEvents="none"
                />
              ))}
              {[selectionX1, selectionX2].map((x, index) => (
                <line
                  key={`range-edge-${index}`}
                  x1={x}
                  x2={x}
                  y1={panes[0].top}
                  y2={panes[panes.length - 1].bottom}
                  stroke={SELECTION_COLOR}
                  strokeWidth={1.25}
                  strokeDasharray="4 4"
                  pointerEvents="none"
                />
              ))}
            </>
          )}

          {pointX !== null && (
            <line
              x1={pointX}
              x2={pointX}
              y1={panes[0].top}
              y2={panes[panes.length - 1].bottom}
              stroke={SELECTION_COLOR}
              strokeWidth={1.5}
              strokeDasharray="4 4"
              pointerEvents="none"
            />
          )}

          {hoverIndex !== null && !dragRef.current && (
            <line
              x1={xAt(hoverIndex)}
              x2={xAt(hoverIndex)}
              y1={panes[0].top}
              y2={panes[panes.length - 1].bottom}
              stroke="#587086"
              strokeWidth={1}
              strokeDasharray="4 4"
              pointerEvents="none"
            />
          )}

          {panesByType('rebased').map((pane) => (
            <g key="rebased-lines" clipPath={`url(#${clipId}-${pane.id})`}>
              {housingSeries.map((series) => (
                <g key={`rebased-${series.id}`}>
                  <path
                    d={linePath(buildSegments(pane, `rebased_${series.id}`, domains.rebased))}
                    fill="none"
                    stroke={series.color}
                    strokeWidth={2}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                  {dataDots(pane, `rebased_${series.id}`, domains.rebased, series.color)}
                </g>
              ))}
              <path
                d={linePath(buildSegments(pane, 'benchmarkRebased', domains.rebased))}
                fill="none"
                stroke={BENCHMARK_COLOR}
                strokeWidth={2}
                strokeDasharray="5 3"
                strokeLinejoin="round"
              />
              {dataDots(pane, 'benchmarkRebased', domains.rebased, BENCHMARK_COLOR)}
            </g>
          ))}

          {panesByType('relative').map((pane) => (
            <g key="relative-lines" clipPath={`url(#${clipId}-${pane.id})`}>
              {housingSeries.map((series) => (
                <g key={`relative-${series.id}`}>
                  <path
                    d={linePath(buildSegments(pane, `ratio_${series.id}`, domains.relative))}
                    fill="none"
                    stroke={series.color}
                    strokeWidth={2}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                  {dataDots(pane, `ratio_${series.id}`, domains.relative, series.color)}
                </g>
              ))}
            </g>
          ))}

          {panesByType('raw').map((pane) => (
            <g key="raw-lines" clipPath={`url(#${clipId}-${pane.id})`}>
              {housingSeries.map((series) => (
                <g key={`raw-${series.id}`}>
                  <path
                    d={linePath(buildSegments(pane, `price_${series.id}`, domains.raw))}
                    fill="none"
                    stroke={series.color}
                    strokeWidth={2}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                  {dataDots(pane, `price_${series.id}`, domains.raw, series.color)}
                </g>
              ))}
              <path
                d={linePath(buildSegments(pane, 'benchmarkValue', domains.raw))}
                fill="none"
                stroke={BENCHMARK_COLOR}
                strokeWidth={2}
                strokeDasharray="5 3"
                strokeLinejoin="round"
              />
              {dataDots(pane, 'benchmarkValue', domains.raw, BENCHMARK_COLOR)}
            </g>
          ))}

          {hoveredPoint && panes.map((pane) => (
            <g key={`${pane.id}-active`} clipPath={`url(#${clipId}-${pane.id})`} pointerEvents="none">
              {pane.id === 'rebased' && housingSeries.map((series) => {
                const value = Number(hoveredPoint[`rebased_${series.id}`]);
                return hasValue(value) ? (
                  <circle
                    key={`active-rebased-${series.id}`}
                    cx={hoverX}
                    cy={yFor(value, domains.rebased, pane)}
                    r={3.5}
                    fill={series.color}
                    stroke="#fff"
                    strokeWidth={1}
                  />
                ) : null;
              })}
              {pane.id === 'rebased' && hasValue(hoveredPoint.benchmarkRebased) && (
                <circle
                  cx={hoverX}
                  cy={yFor(hoveredPoint.benchmarkRebased, domains.rebased, pane)}
                  r={3.5}
                  fill={BENCHMARK_COLOR}
                  stroke="#fff"
                  strokeWidth={1}
                />
              )}
              {pane.id === 'relative' && housingSeries.map((series) => {
                const value = Number(hoveredPoint[`ratio_${series.id}`]);
                return hasValue(value) ? (
                  <circle
                    key={`active-relative-${series.id}`}
                    cx={hoverX}
                    cy={yFor(value, domains.relative, pane)}
                    r={3.5}
                    fill={series.color}
                    stroke="#fff"
                    strokeWidth={1}
                  />
                ) : null;
              })}
              {pane.id === 'raw' && housingSeries.map((series) => {
                const value = Number(hoveredPoint[`price_${series.id}`]);
                return hasValue(value) ? (
                  <circle
                    key={`active-raw-${series.id}`}
                    cx={hoverX}
                    cy={yFor(value, domains.raw, pane)}
                    r={3.5}
                    fill={series.color}
                    stroke="#fff"
                    strokeWidth={1}
                  />
                ) : null;
              })}
              {pane.id === 'raw' && hasValue(hoveredPoint.benchmarkValue) && (
                <circle
                  cx={hoverX}
                  cy={yFor(hoveredPoint.benchmarkValue, domains.raw, pane)}
                  r={3.5}
                  fill={BENCHMARK_COLOR}
                  stroke="#fff"
                  strokeWidth={1}
                />
              )}
            </g>
          ))}

          <line
            className="nhb-axis-line"
            x1={plotLeft}
            x2={plotRight}
            y1={xAxisY}
            y2={xAxisY}
          />
          {tickIndices.map((index, tickPosition) => {
            const x = xAt(index);
            const isFirst = tickPosition === 0;
            const isLast = tickPosition === tickIndices.length - 1;
            return (
              <g key={`x-tick-${index}`}>
                <line
                  className="nhb-axis-line"
                  x1={x}
                  x2={x}
                  y1={xAxisY}
                  y2={xAxisY + 4}
                />
                <text
                  className="nhb-axis-tick nhb-axis-tick-x"
                  x={x}
                  y={xAxisY + 17}
                  textAnchor={isFirst ? 'start' : isLast ? 'end' : 'middle'}
                >
                  {formatQuarterShort(data[index]?.quarterEnd)}
                </text>
              </g>
            );
          })}
        </svg>

        {!mobileTooltip && hoveredPoint && hoverX !== null && !dragRef.current && (
          <div
            className={`nhb-shared-tooltip ${tooltipOnLeft ? 'is-left' : 'is-right'}`}
            style={tooltipStyle}
            role="status"
          >
            {renderTooltipBody()}
          </div>
        )}
      </div>
    </div>
  );
}

function PaneControls({
  focusedPane,
  visiblePanes,
  onTogglePane,
  onToggleFocus,
}) {
  return (
    <div className="nhb-pane-toggles" role="group" aria-label="Visible chart panes">
      <span className="nhb-pane-toggles-label">Panes</span>
      {PANE_DEFS.map((pane) => (
        <span className={`nhb-pane-toggle${focusedPane === pane.id ? ' is-focused' : ''}`} key={pane.id}>
          <label>
            <input
              type="checkbox"
              checked={visiblePanes[pane.id]}
              onChange={() => onTogglePane(pane.id)}
            />
            {pane.label}
          </label>
          <button
            type="button"
            className="nhb-pane-focus"
            aria-pressed={focusedPane === pane.id}
            aria-label={focusedPane === pane.id
              ? `Restore all visible panes from ${pane.label}`
              : `Maximize ${pane.label} pane`}
            title={focusedPane === pane.id ? 'Restore panes' : `Maximize ${pane.label} pane`}
            onClick={() => onToggleFocus(pane.id)}
            disabled={!visiblePanes[pane.id]}
          >
            {focusedPane === pane.id ? 'Restore' : 'Maximize'}
          </button>
        </span>
      ))}
    </div>
  );
}
