import React, { useEffect, useMemo, useRef, useState } from 'react';
import EChart from './EChart.jsx';
import { formatQuarterLabel } from '../utils/echartsOptions.js';

const dateFormatter = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
function formatDate(value){ if(!value) return ''; const d=new Date(`${value}T00:00:00Z`); return Number.isNaN(d.getTime())?value:dateFormatter.format(d); }
function toNum(v){ const n=Number(v); return Number.isFinite(n)?n:null; }

function buildPaneOption({ paneId, paneLabel, quarters, data, seriesList, benchmarkName, benchmarkColor = '#1f2937', formatRawValue, selection }) {
  const seriesOut = [];
  const makeLine = (name, color, key, dash) => ({
    name, type:'line', showSymbol:false, connectNulls:false,
    data:(data||[]).map(r=>[r.quarterEnd, toNum(r[key])]),
    lineStyle:{color,width:1.8,type:dash?'dashed':'solid'}, itemStyle:{color},
  });

  for (const s of seriesList) {
    let key = null;
    if (paneId === 'raw') key = `price_${s.id}`;
    if (paneId === 'rebased') key = `rebased_${s.id}`;
    if (paneId === 'relative') key = `ratio_${s.id}`;
    seriesOut.push(makeLine(s.label, s.color, key, false));
  }

  if (paneId !== 'relative') {
    const bKey = paneId === 'raw' ? 'benchmarkValue' : 'benchmarkRebased';
    seriesOut.push(makeLine(benchmarkName || 'Benchmark', benchmarkColor, bKey, false));
  }

  if (selection && selection.startIndex >= 0 && selection.endIndex >= selection.startIndex && quarters.length) {
    const sDate = quarters[Math.max(0, selection.startIndex)];
    const eDate = quarters[Math.min(quarters.length - 1, selection.endIndex)];
    seriesOut.push({
      name:'selection', type:'line', data:(data||[]).map(r=>[r.quarterEnd, null]), silent:true, showSymbol:false, lineStyle:{opacity:0},
      markArea: { silent:true, itemStyle:{color:'rgba(70,115,170,0.08)'}, data:[[ {xAxis:sDate},{xAxis:eDate} ]] },
      markLine: selection.startIndex === selection.endIndex ? { silent:true, symbol:['none','none'], lineStyle:{color:'#4673aa',width:1.5}, label:{show:false}, data:[{xAxis:sDate}] } : undefined,
    });
  }

  const yFormatter = (v) => {
    if (paneId === 'relative') return Number(v).toFixed(3);
    if (paneId === 'rebased') return Number(v).toFixed(0);
    return String(Math.round(v));
  };

  return {
    animation:false,
    grid: { left: 58, right: 14, top: 24, bottom: 28, containLabel:false },
    xAxis: { type:'category', data:quarters, boundaryGap:false, axisLabel:{ color:'#7a766f', fontSize:10, formatter:(v)=>formatQuarterLabel(v), hideOverlap:true }, axisLine:{lineStyle:{color:'#ddd7cf'}}, axisTick:{show:false} },
    yAxis: { type:'value', scale:true, axisLabel:{color:'#7a766f', fontSize:10, formatter:yFormatter }, splitLine:{lineStyle:{color:'#efe9e1'} } },
    axisPointer:{ type:'cross' },
    tooltip:{ trigger:'axis', confine:true, axisPointer:{type:'cross'},
      formatter:(params)=>{
        const p=Array.isArray(params)?params:[]; const date=p[0]?.axisValue; const row=(data||[]).find(r=>r.quarterEnd===date);
        if(!row) return '';
        let html = `<span style="font-weight:700">${formatDate(date)} (${formatQuarterLabel(date)})</span>`;
        if(row.benchmarkDate && row.benchmarkDate !== row.quarterEnd) html += `<br/><span style="color:#777">Benchmark: ${formatDate(row.benchmarkDate)}</span>`;
        if (paneId === 'relative') {
          for(const s of seriesList){
            const rel = toNum(row[`ratio_${s.id}`]);
            html += `<br/><span style="color:${s.color}">●</span> ${s.label}: ${rel==null?'n/a':rel.toFixed(3)}`;
          }
        } else if (paneId === 'rebased') {
          for(const s of seriesList){
            const reb = toNum(row[`rebased_${s.id}`]);
            html += `<br/><span style="color:${s.color}">●</span> ${s.label}: ${reb==null?'n/a':reb.toFixed(2)}`;
          }
          const br = toNum(row.benchmarkRebased);
          html += `<br/><span style="color:${benchmarkColor}">●</span> ${benchmarkName||'Benchmark'}: ${br==null?'n/a':br.toFixed(2)}`;
        } else {
          for(const s of seriesList){
            const raw = toNum(row[`price_${s.id}`]);
            html += `<br/><span style="color:${s.color}">●</span> ${s.label}: ${raw==null?'n/a':(formatRawValue?formatRawValue(raw):raw)}`;
          }
          const b = toNum(row.benchmarkValue);
          html += `<br/><span style="color:${benchmarkColor}">●</span> ${benchmarkName||'Benchmark'}: ${b==null?'n/a':(formatRawValue?formatRawValue(b):b)}`;
        }
        return html;
      }
    },
    dataZoom:[{type:'inside', filterMode:'none', zoomOnMouseWheel:true, moveOnMouseMove:false, moveOnMouseWheel:false}],
    series: seriesOut,
  };
}

function PaneChart({ paneId, paneLabel, quarters, data, seriesList, benchmarkName, benchmarkColor, formatRawValue, selection, onSelectIndex, onSelectRange, onDragPreview }) {
  const chartRef = useRef(null);
  const dragRef = useRef(null);
  const listenersRef = useRef(null);
  const callbacksRef = useRef({ onSelectIndex, onSelectRange, onDragPreview, quarters });
  callbacksRef.current = { onSelectIndex, onSelectRange, onDragPreview, quarters };

  const option = useMemo(() => buildPaneOption({ paneId, paneLabel, quarters, data, seriesList, benchmarkName, benchmarkColor, formatRawValue, selection }), [paneId, paneLabel, quarters, data, seriesList, benchmarkName, benchmarkColor, formatRawValue, selection]);
  const onEvents = useMemo(() => ({}), []);

  const toIndex = (chart, xPixel) => {
    let p = chart.convertFromPixel({ xAxisIndex: 0 }, xPixel);
    if (p == null) p = chart.convertFromPixel({ xAxisIndex: 0 }, [xPixel, 0]);
    if (Array.isArray(p)) p = p[0];
    const idx = Number(p);
    if (!Number.isFinite(idx)) return null;
    return Math.round(idx);
  };

  const clampIndex = (idx, len) => Math.max(0, Math.min(len - 1, idx));

  const detachWindowListeners = () => {
    const l = listenersRef.current;
    if (!l) return;
    window.removeEventListener('mousemove', l.move);
    window.removeEventListener('mouseup', l.up);
    window.removeEventListener('pointermove', l.move);
    window.removeEventListener('pointerup', l.up);
    listenersRef.current = null;
  };

  useEffect(() => () => detachWindowListeners(), []);

  return (
    <div
      className="nhb-pane-chart-wrap"
      style={{touchAction:'manipulation', userSelect:'none'}}
      onMouseDown={(e)=>{
        if (e.button !== 0) return;
        const chart = chartRef.current; if(!chart) return;
        const dom = typeof chart.getDom === 'function' ? chart.getDom() : e.currentTarget;
        const rect = dom.getBoundingClientRect();
        const startX = e.clientX - rect.left;
        dragRef.current = { startX, active:false, moved:false, previewStart:null, previewEnd:null };
        detachWindowListeners();

        const onMove = (ev) => {
          const drag = dragRef.current; const ch = chartRef.current;
          if (!drag || !ch) return;
          const domNow = typeof ch.getDom === 'function' ? ch.getDom() : null;
          if (!domNow) return;
          const r = domNow.getBoundingClientRect();
          const x2 = ev.clientX - r.left;
          const dx = Math.abs(x2 - drag.startX);
          if (dx > 4) { drag.moved = true; drag.active = true; }
          const { onDragPreview, quarters: qs } = callbacksRef.current;
          if (!drag.active || !onDragPreview || !qs || !qs.length) return;
          const i1 = toIndex(ch, drag.startX);
          const i2 = toIndex(ch, x2);
          if (i1 == null || i2 == null) return;
          const sIdx = clampIndex(Math.min(i1, i2), qs.length);
          const eIdx = clampIndex(Math.max(i1, i2), qs.length);
          if (drag.previewStart === sIdx && drag.previewEnd === eIdx) return;
          drag.previewStart = sIdx;
          drag.previewEnd = eIdx;
          onDragPreview({ mode: 'range', index: null, startIndex: sIdx, endIndex: eIdx });
        };

        const onUp = (ev) => {
          detachWindowListeners();
          const drag = dragRef.current; const ch = chartRef.current;
          const { onDragPreview, onSelectRange: onRange, onSelectIndex: onIndex, quarters: qs } = callbacksRef.current;
          if (onDragPreview) onDragPreview(null);
          if (!drag || !ch || !qs || !qs.length) { dragRef.current = null; return; }
          const domNow = typeof ch.getDom === 'function' ? ch.getDom() : null;
          if (!domNow) { dragRef.current = null; return; }
          const r = domNow.getBoundingClientRect();
          const x2 = ev.clientX - r.left;
          const moved = Math.abs(x2 - drag.startX) > 4;
          if (moved && onRange) {
            const i1 = toIndex(ch, drag.startX);
            const i2 = toIndex(ch, x2);
            if (i1 != null && i2 != null) {
              const sIdx = clampIndex(Math.min(i1, i2), qs.length);
              const eIdx = clampIndex(Math.max(i1, i2), qs.length);
              onRange(sIdx, eIdx);
            }
          } else if (!moved && onIndex) {
            const idx = toIndex(ch, drag.startX);
            if (idx != null && idx >= 0 && idx < qs.length) onIndex(idx);
          }
          dragRef.current = null;
        };

        listenersRef.current = { move: onMove, up: onUp };
        window.addEventListener('mousemove', onMove);
        window.addEventListener('mouseup', onUp);
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
      }}
    >
      <EChart
        option={option}
        style={{ width:'100%', height:'100%' }}
        ariaLabel={`${paneLabel} chart`}
        notMerge={false}
        lazyUpdate={false}
        replaceMerge={['series']}
        onChartReady={(chart)=>{ chartRef.current = chart; }}
        onEvents={onEvents}
      />
    </div>
  );
}

export default function MultiPaneChart({ data, housingSeries, series, benchmarkName, benchmarkColor = '#1f2937', formatRawValue, selection, onSelectIndex, onSelectRange }) {
  const seriesList = housingSeries || series || [];
  const quarters = useMemo(()=> (data||[]).map(r=>r.quarterEnd), [data]);
  const [dragPreview, setDragPreview] = useState(null);
  const effectiveSelection = dragPreview ?? selection;

  return (
    <div className="nhb-multi-pane-chart">
      <div className="nhb-chart-legend" aria-label="Chart legend">
        {seriesList.map((s) => (
          <span key={s.id} className="nhb-chart-legend-item">
            <span className="nhb-series-swatch" style={{ '--swatch-color': s.color }} aria-hidden="true" />
            <span>{s.label}</span>
          </span>
        ))}
        {benchmarkName ? (
          <span className="nhb-chart-legend-item">
            <span className="nhb-series-swatch is-benchmark" style={{ '--swatch-color': benchmarkColor }} aria-hidden="true" />
            <span>{benchmarkName}</span>
          </span>
        ) : null}
      </div>

      <div className="nhb-chart-panel">
        <div className="nhb-chart-panel-head"><h3>Rebased (start = 100)</h3></div>
        <PaneChart paneId="rebased" paneLabel="Rebased (start = 100)" quarters={quarters} data={data} seriesList={seriesList} benchmarkName={benchmarkName} benchmarkColor={benchmarkColor} formatRawValue={formatRawValue} selection={effectiveSelection} onSelectIndex={onSelectIndex} onSelectRange={onSelectRange} onDragPreview={setDragPreview} />
      </div>
      <div className="nhb-chart-panel">
        <div className="nhb-chart-panel-head"><h3>Relative (housing / index)</h3></div>
        <PaneChart paneId="relative" paneLabel="Relative ratio" quarters={quarters} data={data} seriesList={seriesList} benchmarkName={benchmarkName} benchmarkColor={benchmarkColor} formatRawValue={formatRawValue} selection={effectiveSelection} onSelectIndex={onSelectIndex} onSelectRange={onSelectRange} onDragPreview={setDragPreview} />
      </div>
      <div className="nhb-chart-panel">
        <div className="nhb-chart-panel-head"><h3>Raw values</h3></div>
        <PaneChart paneId="raw" paneLabel="Raw value" quarters={quarters} data={data} seriesList={seriesList} benchmarkName={benchmarkName} benchmarkColor={benchmarkColor} formatRawValue={formatRawValue} selection={effectiveSelection} onSelectIndex={onSelectIndex} onSelectRange={onSelectRange} onDragPreview={setDragPreview} />
      </div>
    </div>
  );
}
