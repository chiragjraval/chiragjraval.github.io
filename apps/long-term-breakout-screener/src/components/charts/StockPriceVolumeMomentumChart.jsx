import React, { useMemo, useRef } from 'react';
import EChart from './EChart.jsx';
import { buildStockPriceVolumeOption } from '../../utils/stockPriceChartOptions.js';

export default function StockPriceVolumeMomentumChart({
  id,
  detail,
  weekly = [],
  daily = [],
  breakouts = [],
  priceScaleMode = 'log',
  duration = 'weekly',
  chartStyle = 'closeLine',
  indicatorVisibility,
  rangeStartIndex = 0,
  rangeEndIndex,
  onRangeChange,
  group,
}) {
  const chartRef = useRef(null);
  const lastRangeRef = useRef({ start: rangeStartIndex, end: rangeEndIndex });
  const rows = duration === 'daily' && Array.isArray(daily) && daily.length > 0 ? daily : weekly;
  const optionMemo = useMemo(() => buildStockPriceVolumeOption({
    rows,
    weeklyRows: weekly,
    breakouts,
    peaks: detail?.peaks || [],
    asOfWeek: detail?.asOfWeek || null,
    duration,
    chartStyle,
    indicatorVisibility,
    priceScaleMode,
    rangeStartIndex,
    rangeEndIndex,
  }), [rows, weekly, breakouts, detail?.peaks, detail?.asOfWeek, duration, chartStyle, indicatorVisibility, priceScaleMode, rangeStartIndex, rangeEndIndex]);

  const onEvents = useMemo(() => ({
    dataZoom: () => {
      const chart = chartRef.current;
      if (!chart) return;
      const opt = chart.getOption();
      const dz = Array.isArray(opt?.dataZoom) ? opt.dataZoom[0] : null;
      if (!dz) return;
      const total = Math.max(0, optionMemo.dates.length - 1);
      let start = 0;
      let end = total;
      if (Number.isFinite(dz.startValue) && Number.isFinite(dz.endValue)) {
        start = Math.max(0, Math.min(total, Math.round(Number(dz.startValue))));
        end = Math.max(start, Math.min(total, Math.round(Number(dz.endValue))));
      } else if (Number.isFinite(dz.start) && Number.isFinite(dz.end)) {
        start = Math.max(0, Math.min(total, Math.round((dz.start / 100) * total)));
        end = Math.max(start, Math.min(total, Math.round((dz.end / 100) * total)));
      }
      // Recompute bar width for current visible window (filterMode:'none' disables auto sizing).
      const visible = Math.max(1, end - start + 1);
      const grid = Array.isArray(opt?.grid) ? opt.grid[0] : null;
      const w = typeof chart.getWidth === 'function' ? chart.getWidth() : 900;
      const plotW = Math.max(200, w - 90); // approx grid left/right padding
      const barWidth = Math.max(1, Math.min(18, Math.floor((plotW / visible) * 0.68)));
      chart.setOption({ series: [{ id: 'ohlc', barWidth }, { id: 'volume', barWidth: Math.max(1, Math.min(14, barWidth)) }] }, { lazyUpdate: true });

      if (start === lastRangeRef.current.start && end === lastRangeRef.current.end) return;
      lastRangeRef.current = { start, end };
      onRangeChange?.({ startIndex: start, endIndex: end });
    },
  }), [onRangeChange, optionMemo.dates.length]);

  return (
    <div id={id} className="ltb-echart-panel">
      <EChart
        option={optionMemo.option}
        style={{ width: '100%', height: `${optionMemo.height}px` }}
        ariaLabel={`${detail?.entity?.companyName || detail?.entity?.companyCode || 'Stock'} price and volume chart`}
        group={group}
        notMerge={false}
        lazyUpdate={true}
        replaceMerge={['series']}
        onChartReady={(chart) => { chartRef.current = chart; }}
        onEvents={onEvents}
      />
    </div>
  );
}
