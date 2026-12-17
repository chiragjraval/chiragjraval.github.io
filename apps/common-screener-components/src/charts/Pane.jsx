import React from 'react';

export default function Pane({
  top,
  bottom,
  left,
  right,
  yScale,
  ticks = [],
  formatTick = (value) => String(value),
  title,
  titleOffset = 8,
  showGrid = true,
  showLeftAxis = true,
  showXAxis = false,
  xTicks = [],
  xTickSize = 4,
  xTickOffset = 8,
  yTickOffset = 6,
  tickSize = 4,
  className = '',
}) {
  if (![top, bottom, left, right].every(Number.isFinite)) {
    return null;
  }
  const hasYScale = typeof yScale === 'function';
  const resolvedTicks = hasYScale ? ticks : [];

  return (
    <g className={`fdl-pane ${className}`.trim()}>
      {title && (
        <text
          className="fdl-pane-title"
          x={left}
          y={Math.max(10, top - titleOffset)}
        >
          {title}
        </text>
      )}

      {showGrid && hasYScale && resolvedTicks.map((tick) => {
        const y = yScale(tick);
        if (!Number.isFinite(y)) {
          return null;
        }
        return (
          <line
            key={`grid-${tick}`}
            className="fdl-grid-line"
            x1={left}
            x2={right}
            y1={y}
            y2={y}
          />
        );
      })}

      {showLeftAxis && (
        <line
          className="fdl-axis-line"
          x1={left}
          x2={left}
          y1={top}
          y2={bottom}
        />
      )}

      {showLeftAxis && hasYScale && resolvedTicks.map((tick) => {
        const y = yScale(tick);
        if (!Number.isFinite(y)) {
          return null;
        }
        return (
          <g key={`y-tick-${tick}`}>
            <line
              className="fdl-axis-line"
              x1={left - tickSize}
              x2={left}
              y1={y}
              y2={y}
            />
            <text
              className="fdl-axis-tick"
              x={left - yTickOffset}
              y={y + 3}
              textAnchor="end"
            >
              {formatTick(tick)}
            </text>
          </g>
        );
      })}

      {showXAxis && (
        <line
          className="fdl-axis-line"
          x1={left}
          x2={right}
          y1={bottom}
          y2={bottom}
        />
      )}

      {showXAxis && xTicks.map((tick, index) => {
        const x = typeof tick === 'object' ? tick.x : tick;
        if (!Number.isFinite(x)) {
          return null;
        }
        const label = typeof tick === 'object' ? tick.label : String(tick);
        const anchor = typeof tick === 'object' ? tick.anchor : 'middle';
        return (
          <g key={`x-tick-${typeof tick === 'object' && tick.key != null ? tick.key : index}`}>
            <line
              className="fdl-axis-line"
              x1={x}
              x2={x}
              y1={bottom}
              y2={bottom + xTickSize}
            />
            {label != null && (
              <text
                className="fdl-axis-tick fdl-axis-tick-x"
                x={x}
                y={bottom + xTickOffset}
                textAnchor={anchor || 'middle'}
              >
                {label}
              </text>
            )}
          </g>
        );
      })}
    </g>
  );
}
