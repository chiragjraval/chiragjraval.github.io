import React, { useMemo } from 'react';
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
  group,
}) {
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

  return (
    <div id={id} className="ltb-echart-panel">
      <EChart
        option={optionMemo.option}
        style={{ width: '100%', height: `${optionMemo.height}px` }}
        ariaLabel={`${detail?.entity?.companyName || detail?.entity?.companyCode || 'Stock'} price and volume chart`}
        group={group}
        notMerge={false}
        lazyUpdate={true}
      />
    </div>
  );
}
