import { COLORS } from '../../../common-screener-components/src/charts/colors.js';
import { formatCompactNumber, formatExitLabel, formatMonthYear, formatNumber, formatShortDate, formatTooltipDate } from './formatting.js';
import { normalizeIndicatorVisibility } from './chartPreferences.js';
import { collectPriceDomainValues, getRowClose, getRowDisplayDate, getRowOhlc, hasMeaningfulOhlc, hasIndicatorValues } from './stockChartData.js';

function toNum(v) { if (v == null || v === '') return null; const n = Number(v); return Number.isFinite(n) ? n : null; }

function formatPriceValue(value) {
  const n = toNum(value);
  if (n == null) return '—';
  return formatNumber(n, Math.abs(n) >= 1000 ? 0 : 1);
}

function yDomain(values, isLog) {
  const clean = values.filter((v) => Number.isFinite(v) && (!isLog || v > 0));
  if (clean.length === 0) return isLog ? [1, 10] : [0, 1];
  let min = Math.min(...clean);
  let max = Math.max(...clean);
  if (min === max) { const pad = min === 0 ? 1 : Math.abs(min) * 0.1; min -= pad; max += pad; }
  const pad = (max - min) * 0.06;
  min -= pad; max += pad;
  if (isLog) { min = Math.max(min, Math.min(...clean) * 0.9); if (min <= 0) min = Math.min(...clean) * 0.9; }
  if (!isLog && min > 0 && min / max < 0.2) min = 0;
  return [min, max];
}

export function buildStockPriceVolumeOption({
  rows,
  weeklyRows,
  breakouts = [],
  peaks = [],
  asOfWeek = null,
  duration = 'weekly',
  chartStyle = 'closeLine',
  indicatorVisibility,
  priceScaleMode = 'log',
  rangeStartIndex = 0,
  rangeEndIndex,
  width = 800,
  pane = 'combined',
}) {
  const list = Array.isArray(rows) ? rows.filter((r) => r && r.date) : [];
  const dates = list.map((r) => r.date);
  const displayByDate = new Map(list.map((r) => [r.date, getRowDisplayDate(r, duration) || r.date]));
  const displayDate = (date) => displayByDate.get(date) || date;
  const last = Math.max(0, dates.length - 1);
  const start = Math.max(0, Math.min(Number(rangeStartIndex) || 0, last));
  const end = Math.max(start, Math.min(Number(rangeEndIndex ?? last) || last, last));

  const visible = list.slice(start, end + 1);
  const scaleRows = visible.length > 0 ? visible : list;

  const visibility = normalizeIndicatorVisibility(indicatorVisibility);
  const supportsOhlc = hasMeaningfulOhlc(list);
  const useCandles = chartStyle !== 'closeLine' && supportsOhlc;
  const useVolumeWidth = chartStyle === 'volumeCandles' && supportsOhlc;

  const visibleValues = collectPriceDomainValues(scaleRows, visibility);
  // Include peak/breakout reference values in domain (matching original chart behavior)
  for (const peak of Array.isArray(peaks) ? peaks : []) {
    const y = toNum(peak?.peakPrice);
    if (y == null || !peak?.peakDate) continue;
    const peakEnd = peak.status === 'BROKEN' && peak.breakoutDate ? peak.breakoutDate : asOfWeek;
    const overlaps = (!dates[end] || peak.peakDate <= dates[end]) && (!dates[start] || !peakEnd || peakEnd >= dates[start]);
    if (overlaps) visibleValues.push(y);
  }
  for (const event of Array.isArray(breakouts) ? breakouts : []) {
    if (toNum(event?.entryPrice) != null && (!dates[start] || event.breakoutDate >= dates[start]) && (!dates[end] || event.breakoutDate <= dates[end])) visibleValues.push(toNum(event.entryPrice));
    if (toNum(event?.exitPrice) != null && (!dates[start] || event.exitDate >= dates[start]) && (!dates[end] || event.exitDate <= dates[end])) visibleValues.push(toNum(event.exitPrice));
  }
  const canUseLog = priceScaleMode === 'log' && visibleValues.length > 0 && visibleValues.every((v) => v > 0);
  const [yMin, yMax] = yDomain(visibleValues, canUseLog);

  const volumeValues = scaleRows.map((r) => { const v = toNum(r.volume); return v != null && v >= 0 ? v : null; }).filter((v) => v != null);
  const maxVolume = Math.max(1, ...volumeValues);
  const volumeMaxDomain = maxVolume * 1.15;

  const volumes = list.map((r) => { const v = toNum(r.volume); return v != null && v >= 0 ? v : null; });
  const maxVolAll = Math.max(1, ...volumes.filter((v) => v != null));

  const showSupertrend = visibility.supertrend && hasIndicatorValues(list, 'supertrend');
  const showEmaHigh = visibility.ema50High && hasIndicatorValues(list, 'ema50High');
  const showEmaClose = visibility.ema50Close && hasIndicatorValues(list, 'ema50');
  const showEmaLow = visibility.ema50Low && hasIndicatorValues(list, 'ema50Low');
  const showVolEma = hasIndicatorValues(weeklyRows || list, 'volumeEma50');

  // grids: price top, volume bottom
  const priceTop = 18;
  const priceHeight = 330;
  const volumeTop = priceTop + priceHeight + 12;
  const volumeHeight = 110;
  const totalHeight = volumeTop + volumeHeight + 42;

  const markLines = [];
  for (const peak of Array.isArray(peaks) ? peaks : []) {
    const y = toNum(peak?.peakPrice);
    if (!peak?.peakDate || y == null) continue;
    const peakEnd = peak.status === 'BROKEN' && peak.breakoutDate ? peak.breakoutDate : asOfWeek || dates[dates.length - 1];
    if (!peakEnd) continue;
    markLines.push([{ xAxis: peak.peakDate, yAxis: y, lineStyle: { color: peak.status === 'BROKEN' ? COLORS.peak : COLORS.peakUnbroken, type: peak.status === 'BROKEN' ? 'dashed' : 'dotted', width: 1, opacity: peak.status === 'BROKEN' ? 0.5 : 0.35 } }, { xAxis: peakEnd, yAxis: y }]);
  }

  const entryData = [];
  const exitData = [];
  for (const event of Array.isArray(breakouts) ? breakouts : []) {
    if (event?.breakoutDate && toNum(event.entryPrice) != null) {
      const row = list.find((r) => r.date === event.breakoutDate);
      const low = toNum(row?.low) ?? toNum(row?.close) ?? toNum(row?.price) ?? toNum(event.entryPrice);
      entryData.push({ value: [event.breakoutDate, low], symbolRotate: 0, itemStyle: { color: event.isLongTerm ? COLORS.entry : COLORS.muted }, symbol: 'triangle', symbolSize: event.isLongTerm ? 10 : 8, event });
    }
    if (event?.exitDate && toNum(event.exitPrice) != null && (!dates[start] || event.exitDate >= dates[start]) && (!dates[end] || event.exitDate <= dates[end])) {
      const row = list.find((r) => r.date === event.exitDate);
      const low = toNum(row?.low) ?? toNum(row?.close) ?? toNum(row?.price) ?? toNum(event.exitPrice);
      const label = formatExitLabel(event.returnPct);
      exitData.push({ value: [event.exitDate, low], symbol: 'triangle', symbolRotate: 180, symbolSize: event.isLongTerm ? 10 : 8, itemStyle: { color: COLORS.exit }, label: { show: Boolean(label), formatter: label, position: 'bottom', fontSize: 10, color: !Number.isFinite(event.returnPct) || Math.abs(event.returnPct) < 0.05 ? '#6c635a' : event.returnPct < 0 ? '#c6534a' : '#2d8a63' }, event });
    }
  }

  const series = [];

  // Price series
  if (useVolumeWidth) {
    series.push({
      id: 'price-candles',
      name: 'OHLC',
      type: 'custom',
      xAxisIndex: 0,
      yAxisIndex: 0,
      renderItem: (params, api) => {
        const date = api.value(0);
        const open = api.value(1); const close = api.value(2); const low = api.value(3); const high = api.value(4); const rawVol = api.value(5); const vol = Number.isFinite(rawVol) && rawVol >= 0 ? rawVol : 0;
        if ([open,close,low,high].some((v) => !Number.isFinite(v))) return null;
        const pOpen = api.coord([date, open]);
        const pClose = api.coord([date, close]);
        const pLow = api.coord([date, low]);
        const pHigh = api.coord([date, high]);
        const x = pOpen[0];
        // width from volume
        const band = Math.max(4, (api.size([1,0])[0] || 8) * 0.75);
        const ratio = Math.sqrt(vol / maxVolAll);
        const width = Math.max(2, Math.min(band, 2 + ratio * Math.max(2, band - 2)));
        const color = close >= open ? COLORS.candleUp : COLORS.candleDown;
        return {
          type: 'group',
          children: [
            { type: 'line', shape: { x1: x, y1: pHigh[1], x2: x, y2: pLow[1] }, style: { stroke: color, lineWidth: 1 } },
            { type: 'rect', shape: { x: x - width / 2, y: Math.min(pOpen[1], pClose[1]), width, height: Math.max(1, Math.abs(pClose[1] - pOpen[1])) }, style: { fill: color, stroke: color, lineWidth: 1 } },
          ],
        };
      },
      dimensions: ['date','open','close','low','high','volume'],
      encode: { x: 0, y: [1,2,3,4], tooltip: [1,2,3,4,5] },
      data: list.map((r) => { const vol = toNum(r.volume); return [r.date, toNum(r.open), toNum(r.close), toNum(r.low), toNum(r.high), vol != null && vol >= 0 ? vol : null]; }),
      clip: true,
      z: 3,
    });
  } else if (useCandles) {
    series.push({
      id: 'price-candles',
      name: 'OHLC',
      type: 'candlestick',
      xAxisIndex: 0,
      yAxisIndex: 0,
      itemStyle: { color: COLORS.candleUp, color0: COLORS.candleDown, borderColor: COLORS.candleUp, borderColor0: COLORS.candleDown },
      encode: { x: 0, y: [1,2,3,4] },
      data: list.map((r) => [r.date, toNum(r.open), toNum(r.close), toNum(r.low), toNum(r.high)]),
      barMaxWidth: 18,
      z: 3,
    });
  } else {
    series.push({
      id: 'price-close',
      name: 'Close',
      type: 'line',
      xAxisIndex: 0,
      yAxisIndex: 0,
      showSymbol: false,
      connectNulls: false,
      lineStyle: { color: COLORS.price, width: 1.8 },
      itemStyle: { color: COLORS.price },
      encode: { x: 0, y: 1 },
      data: list.map((r) => [r.date, toNum(getRowClose(r))]),
      z: 3,
    });
  }

  // EMA / Supertrend (split by direction to preserve color)
  if (showSupertrend) {
    const up = list.map((r) => [r.date, (String(r.supertrendDirection).toUpperCase() === 'UP' && toNum(r.supertrend) != null) ? toNum(r.supertrend) : null]);
    const down = list.map((r) => [r.date, (String(r.supertrendDirection).toUpperCase() === 'DOWN' && toNum(r.supertrend) != null) ? toNum(r.supertrend) : null]);
    series.push({ id:'st-up', name:'Supertrend up', type:'line', xAxisIndex:0,yAxisIndex:0, showSymbol:false, connectNulls:false, lineStyle:{color:COLORS.supertrendUp,width:1.25}, itemStyle:{color:COLORS.supertrendUp}, data:up, z:2 });
    series.push({ id:'st-down', name:'Supertrend down', type:'line', xAxisIndex:0,yAxisIndex:0, showSymbol:false, connectNulls:false, lineStyle:{color:COLORS.supertrendDown,width:1.25}, itemStyle:{color:COLORS.supertrendDown}, data:down, z:2 });
  }
  if (showEmaHigh) series.push({ id:'ema-high', name:'EMA 50 high', type:'line', xAxisIndex:0,yAxisIndex:0, showSymbol:false, connectNulls:false, lineStyle:{color:COLORS.ema50High,width:1.15,type:'dashed'}, itemStyle:{color:COLORS.ema50High}, data:list.map(r=>[r.date,toNum(r.ema50High)]), z:2 });
  if (showEmaClose) series.push({ id:'ema-close', name:'EMA 50 close', type:'line', xAxisIndex:0,yAxisIndex:0, showSymbol:false, connectNulls:false, lineStyle:{color:COLORS.ema50Close,width:1.15,type:'dashed'}, itemStyle:{color:COLORS.ema50Close}, data:list.map(r=>[r.date,toNum(r.ema50)]), z:2 });
  if (showEmaLow) series.push({ id:'ema-low', name:'EMA 50 low', type:'line', xAxisIndex:0,yAxisIndex:0, showSymbol:false, connectNulls:false, lineStyle:{color:COLORS.ema50Low,width:1.15,type:'dashed'}, itemStyle:{color:COLORS.ema50Low}, data:list.map(r=>[r.date,toNum(r.ema50Low)]), z:2 });

  // Peak lines (clamped to visible range so they remain visible when zoomed past endpoints)
  const dateIndex = new Map(dates.map((d, i) => [d, i]));
  const visStart = start;
  const visEnd = end;
  markLines.forEach((pair, i) => {
    const a = pair[0]; const b = pair[1];
    const ia = dateIndex.has(a.xAxis) ? dateIndex.get(a.xAxis) : -1;
    const ib = dateIndex.has(b.xAxis) ? dateIndex.get(b.xAxis) : -1;
    if (ia < 0 || ib < 0) return;
    const lo = Math.min(ia, ib);
    const hi = Math.max(ia, ib);
    if (hi < visStart || lo > visEnd) return; // fully outside
    const cLo = Math.max(lo, visStart);
    const cHi = Math.min(hi, visEnd);
    const x1 = dates[cLo];
    const x2 = dates[cHi];
    if (!x1 || !x2) return;
    series.push({
      id: 'peak-' + i,
      name: 'Peak',
      type: 'line',
      xAxisIndex: 0,
      yAxisIndex: 0,
      silent: true,
      showSymbol: false,
      animation: false,
      clip: false,
      lineStyle: a.lineStyle || { color: '#999', type: 'dashed', width: 1 },
      data: [[x1, a.yAxis], [x2, b.yAxis]],
      tooltip: { show: false },
      z: 1,
    });
  });
  // Markers
  if (entryData.length > 0) series.push({ id:'entries', name:'Entry', type:'scatter', xAxisIndex:0,yAxisIndex:0, data:entryData, z:5, tooltip:{show:false} });
  if (exitData.length > 0) series.push({ id:'exits', name:'Exit', type:'scatter', xAxisIndex:0,yAxisIndex:0, data:exitData, z:5, tooltip:{show:false} });

  // Volume bars
  series.push({
    id: 'volume', name: 'Volume', type: 'bar', xAxisIndex:1, yAxisIndex:1,
    data: list.map((r) => {
      const vol = toNum(r.volume);
      return { value:[r.date, vol != null && vol >= 0 ? vol : null], itemStyle:{ color: (toNum(r.close) ?? toNum(r.price) ?? 0) >= (toNum(r.open) ?? toNum(r.close) ?? 0) ? 'rgba(63,158,124,0.55)' : 'rgba(214,93,93,0.55)' } };
    }),
    barMaxWidth: 18,
    z: 2,
  });
  const volumeEmaSource = weeklyRows && weeklyRows.length ? weeklyRows : list;
  series.push({
    id:'volume-ema', name:'Volume EMA 50W', type:'line', xAxisIndex:1, yAxisIndex:1,
    showSymbol:false, connectNulls:false,
    lineStyle:{color:COLORS.ema50,width:1.2}, itemStyle:{color:COLORS.ema50},
    data: volumeEmaSource.map((r)=>[r.date,toNum(r.volumeEma50)]),
    z:3,
  });

  const labelFormatter = (value) => {
    const shown = displayDate(value);
    return duration === 'daily' ? formatShortDate(shown) : formatMonthYear(shown);
  };

  const total = Math.max(1, last);
  const startPct = (start / total) * 100;
  const endPct = (end / total) * 100;

  const makeTooltipFormatter = (tooltipPane) => (params) => {
    const p = Array.isArray(params) ? params : [];
    const date = p[0]?.axisValue || p[0]?.value?.[0];
    if (!date) return '';
    const row = list.find((r) => r.date === date) || {};
    const close = toNum(getRowClose(row));
    const ohlc = getRowOhlc(row);
    const lines = [`<span style="font-weight:700">${formatTooltipDate(displayDate(date))}</span>`];

    const includePrice = tooltipPane !== 'volume';
    const includeVolume = tooltipPane !== 'price';
    if (includePrice) {
      if (ohlc) {
        lines.push(`O: ${formatPriceValue(ohlc.open)} H: ${formatPriceValue(ohlc.high)} L: ${formatPriceValue(ohlc.low)} C: ${formatPriceValue(ohlc.close)}`);
      } else {
        lines.push(`Price: ${formatPriceValue(close)}`);
      }
      if (showSupertrend && toNum(row.supertrend) != null) lines.push(`Supertrend: ${formatPriceValue(row.supertrend)} (${row.supertrendDirection || ''})`);
      if (showEmaHigh && toNum(row.ema50High) != null) lines.push(`EMA 50H: ${formatPriceValue(row.ema50High)}`);
      if (showEmaClose && toNum(row.ema50) != null) lines.push(`EMA 50C: ${formatPriceValue(row.ema50)}`);
      if (showEmaLow && toNum(row.ema50Low) != null) lines.push(`EMA 50L: ${formatPriceValue(row.ema50Low)}`);
    }
    if (includeVolume) {
      if (toNum(row.volume) != null) lines.push(`Volume: ${formatNumber(row.volume, 0)}`);
      const volEmaRow = (weeklyRows && weeklyRows.length ? weeklyRows : list).find((r) => r?.date === date) || {};
      if (toNum(volEmaRow.volumeEma50) != null) lines.push(`Volume EMA 50W: ${formatNumber(volEmaRow.volumeEma50, 0)}`);
    }
    return lines.join('<br/>');
  };

  const option = {
    animation: false,
    grid: [
      { left: 62, right: 18, top: priceTop, height: priceHeight, containLabel: false },
      { left: 62, right: 18, top: volumeTop, height: volumeHeight, containLabel: false },
    ],
    axisPointer: { link: [{ xAxisIndex: [0,1] }] },
    tooltip: {
      trigger: 'axis',
      confine: true,
      axisPointer: { type: 'cross' },
      formatter: makeTooltipFormatter('combined'),
    },
    xAxis: [
      { type: 'category', data: dates, gridIndex: 0, boundaryGap: true, axisLine: { lineStyle: { color: '#ddd7cf' } }, axisTick: { show: false }, axisLabel: { show: false }, axisPointer: { label: { show: false } } },
      { type: 'category', data: dates, gridIndex: 1, boundaryGap: true, axisLine: { lineStyle: { color: '#ddd7cf' } }, axisTick: { show: false }, axisLabel: { color: axisLabelColorSafe(), formatter: labelFormatter, hideOverlap: true }, axisPointer: { label: { formatter: ({ value }) => formatShortDate(displayDate(value)) } } },
    ],
    yAxis: [
      { type: canUseLog ? 'log' : 'value', gridIndex: 0, min: yMin, max: yMax, scale: true, axisLabel: { color: axisLabelColorSafe(), formatter: (v) => formatNumber(v, Math.abs(v) >= 1000 ? 0 : 1) }, splitLine: { lineStyle: { color: '#efe9e1' } } },
      { type: 'value', gridIndex: 1, min: 0, max: volumeMaxDomain, axisLabel: { color: axisLabelColorSafe(), formatter: (v) => formatCompactNumber(v) }, splitLine: { lineStyle: { color: '#efe9e1' } } },
    ],
    dataZoom: [
      { type: 'inside', xAxisIndex: [0,1], start: startPct, end: endPct, minSpan: 2, filterMode: 'filter', zoomOnMouseWheel: true, moveOnMouseMove: true, moveOnMouseWheel: false },
    ],
    series,
  };

  const paneOption = pane === 'combined'
    ? option
    : selectPriceVolumePane(option, pane, makeTooltipFormatter);

  return {
    option: paneOption,
    height: pane === 'combined' ? totalHeight : null,
    dates,
    start,
    end,
  };
}

function selectPriceVolumePane(option, pane, makeTooltipFormatter) {
  const axisIndex = pane === 'volume' ? 1 : 0;
  const sourceGrid = option.grid[axisIndex];
  const grid = { ...sourceGrid };
  delete grid.height;
  const isVolume = pane === 'volume';
  return {
    ...option,
    grid: [{
      ...grid,
      top: isVolume ? 6 : 18,
      bottom: isVolume ? 28 : 8,
    }],
    axisPointer: { link: [{ xAxisIndex: [0] }] },
    xAxis: [{ ...option.xAxis[axisIndex], gridIndex: 0 }],
    yAxis: [{ ...option.yAxis[axisIndex], gridIndex: 0 }],
    dataZoom: option.dataZoom.map((zoom) => ({ ...zoom, xAxisIndex: [0] })),
    tooltip: {
      ...option.tooltip,
      formatter: typeof makeTooltipFormatter === 'function' ? makeTooltipFormatter(pane) : option.tooltip?.formatter,
    },
    series: option.series
      .filter((series) => (series.xAxisIndex ?? 0) === axisIndex)
      .map((series) => ({ ...series, xAxisIndex: 0, yAxisIndex: 0 })),
  };
}

function axisLabelColorSafe() { return '#7a766f'; }
