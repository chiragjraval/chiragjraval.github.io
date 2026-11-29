import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import ChartFrame from './ChartFrame.jsx';
import ChartSelectionOverlay from './ChartSelectionOverlay.jsx';
import {
  BENCHMARK_COLOR,
  CHART_MARGIN,
  TOOLTIP_CONTENT_STYLE,
  TOOLTIP_POSITION,
  TOOLTIP_WRAPPER_STYLE,
  Y_AXIS_TICK,
} from './chartOptions.js';
import {
  ChartInteractionBridge,
  useChartRangeInteraction,
} from './useChartRangeInteraction.js';

const SYNC_ID = 'nhb-residex-date';

export default function RawSeriesChart({
  data,
  housingSeries,
  benchmarkName,
  selection,
  onSelectIndex,
  onSelectRange,
}) {
  const {
    apiRef,
    previewSelection,
    handleClick,
    handleMouseDown,
    handleMouseMove,
    handleMouseUp,
    handleTouchStart,
    handleTouchMove,
    handleTouchEnd,
  } = useChartRangeInteraction({ data, onSelectIndex, onSelectRange });
  const overlaySelection = previewSelection ?? selection;

  return (
    <ChartFrame
      label="Raw value (INR/sq. ft. or index points)"
      ariaLabel="Selected NHB carpet-area prices and matched index values by quarter"
    >
      <ResponsiveContainer width="100%" height="100%">
        <LineChart
          className="nhb-selectable-chart"
          data={data}
          margin={CHART_MARGIN}
          syncId={SYNC_ID}
          syncMethod="value"
          onClick={handleClick}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
        >
          <CartesianGrid strokeDasharray="3 3" />
          <ChartInteractionBridge apiRef={apiRef} />
          <ChartSelectionOverlay data={data} selection={overlaySelection} />
          <XAxis
            dataKey="quarterEnd"
            tickFormatter={formatQuarter}
            angle={-45}
            textAnchor="end"
            height={50}
          />
          <YAxis width={56} tick={Y_AXIS_TICK} />
          <Tooltip
            cursor={{ stroke: '#587086', strokeWidth: 1, strokeDasharray: '4 4' }}
            position={TOOLTIP_POSITION}
            contentStyle={TOOLTIP_CONTENT_STYLE}
            wrapperStyle={TOOLTIP_WRAPPER_STYLE}
            formatter={(value, name) => [
              Number(value).toLocaleString('en-IN', { maximumFractionDigits: 2 }),
              name,
            ]}
            labelFormatter={(label, payload) => {
              const benchmarkDate = payload?.[0]?.payload?.benchmarkDate;
              return benchmarkDate
                ? `Q end: ${label} · ${benchmarkName}: ${benchmarkDate}`
                : `Q end: ${label}`;
            }}
          />
          <Legend />
          {housingSeries.map((series) => (
            <Line
              key={series.id}
              type="monotone"
              dataKey={`price_${series.id}`}
              name={`${series.label} (INR per sq. ft.)`}
              stroke={series.color}
              dot={{ r: 1.5 }}
              activeDot={{ r: 4 }}
            />
          ))}
          <Line
            type="monotone"
            dataKey="benchmarkValue"
            name={`${benchmarkName} (index points)`}
            stroke={BENCHMARK_COLOR}
            strokeDasharray="5 3"
            dot={{ r: 1.5 }}
            activeDot={{ r: 4 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </ChartFrame>
  );
}

function formatQuarter(value) {
  const [year, month] = value.split('-');
  return `${year.slice(-2)} Q${Math.ceil(Number(month) / 3)}`;
}
