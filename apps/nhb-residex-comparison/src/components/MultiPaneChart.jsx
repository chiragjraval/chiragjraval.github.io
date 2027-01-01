import React, { useMemo, useRef } from 'react';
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

function PaneChart({ paneId, paneLabel, quarters, data, seriesList, benchmarkName, benchmarkColor, formatRawValue, selection, onSelectIndex, onSelectRange }) {
  const chartRef = useRef(null);
  const dragRef = useRef(null);

  const option = useMemo(() => buildPaneOption({ paneId, paneLabel, quarters, data, seriesList, benchmarkName, benchmarkColor, formatRawValue, selection }), [paneId, paneLabel, quarters, data, seriesList, benchmarkName, benchmarkColor, formatRawValue, selection]);
  const onEvents = useMemo(() => ({}), []);

  return (
    <div
      className="nhb-pane-chart-wrap"
      style={{touchAction:'manipulation', userSelect:'none'}}
      onMouseDown={(e)=>{
        const chart=chartRef.current; if(!chart) return;
        const dom = typeof chart.getDom === 'function' ? chart.getDom() : e.currentTarget;
        const rect=dom.getBoundingClientRect();
        dragRef.current={startX:e.clientX-rect.left, rectLeft:rect.left, active:false, moved:false};
      }}
      onMouseMove={(e)=>{
        const drag = dragRef.current; if(!drag) return;
        const dx = Math.abs((e.clientX-drag.rectLeft) - drag.startX);
        if (dx > 4) drag.moved = drag.active = true;
      }}
      onMouseUp={(e)=>{
        const drag = dragRef.current; const chart=chartRef.current;
        if(!drag || !chart) { dragRef.current=null; return; }
        const dom = typeof chart.getDom === 'function' ? chart.getDom() : e.currentTarget;
        const rect = dom.getBoundingClientRect();
        const toIndex = (xPixel) => {
          let p = chart.convertFromPixel({xAxisIndex:0}, xPixel);
          if (p == null) p = chart.convertFromPixel({xAxisIndex:0}, [xPixel, 0]);
          if (Array.isArray(p)) p = p[0];
          const idx = Number(p);
          return Number.isFinite(idx) ? Math.round(idx) : -1;
        };
        const x2 = e.clientX-rect.left;
        const moved = Math.abs(x2 - drag.startX) > 4;
        if (moved && onSelectRange) {
          const i1 = toIndex(drag.startX);
          const i2 = toIndex(x2);
          if (i1 >= 0 && i2 >= 0) {
            const sIdx = Math.max(0, Math.min(quarters.length-1, Math.min(i1,i2)));
            const eIdx = Math.max(0, Math.min(quarters.length-1, Math.max(i1,i2)));
            onSelectRange(sIdx,eIdx);
          }
        } else if (!moved && onSelectIndex) {
          const idx = toIndex(drag.startX);
          if (idx>=0 && idx<quarters.length) onSelectIndex(idx);
        }
        dragRef.current=null;
      }}
      onMouseLeave={()=>{ dragRef.current=null; }}
    >
      <EChart
        option={option}
        style={{ width:'100%', height:'100%' }}
        ariaLabel={`${paneLabel} chart`}
        notMerge={false}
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
        <PaneChart paneId="rebased" paneLabel="Rebased (start = 100)" quarters={quarters} data={data} seriesList={seriesList} benchmarkName={benchmarkName} benchmarkColor={benchmarkColor} formatRawValue={formatRawValue} selection={selection} onSelectIndex={onSelectIndex} onSelectRange={onSelectRange} />
      </div>
      <div className="nhb-chart-panel">
        <div className="nhb-chart-panel-head"><h3>Relative (housing / index)</h3></div>
        <PaneChart paneId="relative" paneLabel="Relative ratio" quarters={quarters} data={data} seriesList={seriesList} benchmarkName={benchmarkName} benchmarkColor={benchmarkColor} formatRawValue={formatRawValue} selection={selection} onSelectIndex={onSelectIndex} onSelectRange={onSelectRange} />
      </div>
      <div className="nhb-chart-panel">
        <div className="nhb-chart-panel-head"><h3>Raw values</h3></div>
        <PaneChart paneId="raw" paneLabel="Raw value" quarters={quarters} data={data} seriesList={seriesList} benchmarkName={benchmarkName} benchmarkColor={benchmarkColor} formatRawValue={formatRawValue} selection={selection} onSelectIndex={onSelectIndex} onSelectRange={onSelectRange} />
      </div>
    </div>
  );
}
