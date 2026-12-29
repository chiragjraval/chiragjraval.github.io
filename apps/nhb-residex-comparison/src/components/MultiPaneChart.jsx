import React, { useEffect, useMemo, useRef, useState } from 'react';
import EChart from './EChart.jsx';
import { formatQuarterLabel } from '../utils/echartsOptions.js';

const PANE_DEFS = [
  { id: 'relative', label: 'Relative' },
  { id: 'rebased', label: 'Rebased' },
  { id: 'raw', label: 'Raw' },
];

const dateFormatter = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
function formatDate(value){ if(!value) return ''; const d=new Date(`${value}T00:00:00Z`); return Number.isNaN(d.getTime())?value:dateFormatter.format(d); }
function toNum(v){ const n=Number(v); return Number.isFinite(n)?n:null; }
function pct(a,b){ if(!Number.isFinite(a)||!Number.isFinite(b)||b===0) return null; return ((a-b)/b)*100; }

export default function MultiPaneChart({ data, housingSeries, series, benchmarkName, formatRawValue, selection, onSelectIndex, onSelectRange }) {
  const seriesList = housingSeries || series || [];
  const [hiddenPanes, setHiddenPanes] = useState({});
  const [focusPane, setFocusPane] = useState(null);
  const chartRef = useRef(null);
  const dragRef = useRef(null);

  const visiblePanes = focusPane ? PANE_DEFS.filter(p=>p.id===focusPane) : PANE_DEFS.filter(p=>!hiddenPanes[p.id]);
  const quarters = useMemo(()=> (data||[]).map(r=>r.quarterEnd), [data]);

  const option = useMemo(() => {
    const panes = visiblePanes.length ? visiblePanes : PANE_DEFS;
    const gridCount = panes.length;
    const topPad = 30;
    const gap = 8;
    const totalH = 720;
    const usable = totalH - topPad - 30 - gap*(gridCount-1);
    const paneH = usable / gridCount;
    const grids=[]; const xAxes=[]; const yAxes=[]; const seriesOut=[]; const titles=[];
    panes.forEach((pane, i) => {
      const top = topPad + i*(paneH+gap);
      grids.push({ left: 62, right: 18, top, height: paneH, containLabel:false });
      xAxes.push({ type:'category', gridIndex:i, data:quarters, boundaryGap:false, axisLabel:{ show:i===gridCount-1, color:'#7a766f', formatter:(v)=>formatQuarterLabel(v), hideOverlap:true }, axisLine:{lineStyle:{color:'#ddd7cf'}}, axisTick:{show:false} });
      yAxes.push({ type:'value', gridIndex:i, scale:true, axisLabel:{color:'#7a766f', formatter:(v)=> pane.id==='relative'?Number(v).toFixed(3):pane.id==='rebased'?Number(v).toFixed(0):String(Math.round(v)) }, splitLine:{lineStyle:{color:'#efe9e1'}}, name:pane.label, nameLocation:'end', nameTextStyle:{color:'#6b655d',fontSize:11,align:'left',padding:[0,0,0,-40]} });
      const makeLine = (name, color, key, dash) => ({ name: `${pane.id}:${name}`, type:'line', xAxisIndex:i, yAxisIndex:i, showSymbol:false, connectNulls:false, data:(data||[]).map(r=>[r.quarterEnd, toNum(r[key])]), lineStyle:{color,width:1.8,type:dash?'dashed':'solid'}, itemStyle:{color} });
      // housing series
      for(const s of seriesList){
        let key = null;
        if(pane.id==='raw') key = `price_${s.id}`;
        if(pane.id==='rebased') key = `rebased_${s.id}`;
        if(pane.id==='relative') key = `ratio_${s.id}`;
        seriesOut.push(makeLine(s.label, s.color, key, false));
      }
      // benchmark
      const bKey = pane.id==='raw' ? 'benchmarkValue' : pane.id==='rebased' ? 'benchmarkRebased' : null;
      if (pane.id !== 'relative') {
        seriesOut.push(makeLine(benchmarkName || 'Benchmark', '#78716c', bKey, true));
      } else {
        // relative baseline 1.0 line
        seriesOut.push({ name:'relative:baseline', type:'line', xAxisIndex:i,yAxisIndex:i, showSymbol:false, data:(data||[]).map(r=>[r.quarterEnd,1]), lineStyle:{color:'#a8a29e',width:1,type:'dashed'}, itemStyle:{color:'#a8a29e'}, silent:true });
      }
    });

    // selection markArea on all panes
    if (selection && selection.startIndex >= 0 && selection.endIndex >= selection.startIndex && quarters.length) {
      const sDate = quarters[Math.max(0, selection.startIndex)];
      const eDate = quarters[Math.min(quarters.length-1, selection.endIndex)];
      panes.forEach((_, i) => {
        seriesOut.push({
          name:'selection', type:'line', xAxisIndex:i, yAxisIndex:i, data:[], silent:true,
          markArea: { silent:true, itemStyle:{color:'rgba(70,115,170,0.08)'}, data:[[ {xAxis:sDate},{xAxis:eDate} ]] },
          markLine: selection.startIndex === selection.endIndex ? { silent:true, symbol:['none','none'], lineStyle:{color:'#4673aa',width:1.5}, label:{show:false}, data:[{xAxis:sDate}] } : undefined,
        });
      });
    }

    return {
      animation:false,
      grid: grids,
      xAxis: xAxes,
      yAxis: yAxes,
      axisPointer:{ link: grids.map((_,i)=>({xAxisIndex:i})) },
      tooltip:{ trigger:'axis', confine:true, axisPointer:{type:'cross'},
        formatter:(params)=>{
          const p=Array.isArray(params)?params:[]; const date=p[0]?.axisValue; const row=(data||[]).find(r=>r.quarterEnd===date);
          if(!row) return '';
          let html = `<div style="font-weight:700;margin-bottom:4px">${formatDate(date)} (${formatQuarterLabel(date)})</div>`;
          if(row.benchmarkDate && row.benchmarkDate !== row.quarterEnd) html += `<div style="color:#777">Benchmark: ${formatDate(row.benchmarkDate)}</div>`;
          for(const s of seriesList){ const raw = toNum(row[`price_${s.id}`]); const reb = toNum(row[`rebased_${s.id}`]); const rel = toNum(row[`ratio_${s.id}`]); html += `<div><span style="color:${s.color}">●</span> ${s.label}: ${raw==null?'n/a':(formatRawValue?formatRawValue(raw):raw)}${reb==null?'':' | rebased '+reb.toFixed(1)}${rel==null?'':' | rel '+rel.toFixed(3)}</div>`; }
          const b = toNum(row.benchmarkValue); const br = toNum(row.benchmarkRebased);
          html += `<div><span style="color:#78716c">●</span> ${benchmarkName||'Benchmark'}: ${b==null?'n/a':(formatRawValue?formatRawValue(b):b)}${br==null?'':' | rebased '+br.toFixed(1)}</div>`;
          return html;
        }
      },
      dataZoom:[{type:'inside', xAxisIndex: grids.map((_,i)=>i), filterMode:'none', zoomOnMouseWheel:true, moveOnMouseMove:true, moveOnMouseWheel:false}],
      series: seriesOut,
    };
  }, [visiblePanes, quarters, data, series, benchmarkName, formatRawValue, selection]);

  const onEvents = useMemo(()=>({
    click: (params) => {
      if (!onSelectIndex) return;
      const date = params?.name || params?.value?.[0];
      const idx = quarters.indexOf(date);
      if (idx >= 0) onSelectIndex(idx);
    }
  }), [onSelectIndex, quarters]);

  return (
    <div className="fdl-chart-shell ltb-multi-pane-chart">
      <div className="ltb-multi-pane-toolbar" style={{display:'flex',gap:8,flexWrap:'wrap',marginBottom:8}}>
        {PANE_DEFS.map(p => (
          <button key={p.id} type="button" className={`ltb-range-preset${hiddenPanes[p.id]?'':' is-active'}`} onClick={()=> setHiddenPanes(m=>({...m,[p.id]:!m[p.id]}))}>{p.label}</button>
        ))}
        <button type="button" className="ltb-range-preset" onClick={()=> setFocusPane(f=>f?null: (visiblePanes[0]?.id || 'relative'))}>{focusPane?'Show all':'Focus'}</button>
      </div>
      <div
        className="ltb-multi-pane-stage"
        style={{touchAction:'manipulation', userSelect:'none'}}
        onMouseDown={(e)=>{
          const chart=chartRef.current; if(!chart) return;
          const rect=e.currentTarget.getBoundingClientRect();
          dragRef.current={startX:e.clientX-rect.left, rectLeft:rect.left, active:false, moved:false};
        }}
        onMouseMove={(e)=>{
          const d=dragRef.current; if(!d||!chartRef.current) return;
          const dx = (e.clientX-d.rectLeft)-d.startX;
          if(Math.abs(dx) > 5) { d.active=true; d.moved=true; }
        }}
        onMouseUp={(e)=>{
          const d=dragRef.current; const chart=chartRef.current; dragRef.current=null;
          if(!d||!chart||!d.active || !onSelectRange) return;
          const x0=d.startX; const x1=e.clientX-d.rectLeft;
          const p0=chart.convertFromPixel({xAxisIndex:0}, [x0, 0]);
          const p1=chart.convertFromPixel({xAxisIndex:0}, [x1, 0]);
          const i0=Math.max(0,Math.min(quarters.length-1, Math.round(p0)));
          const i1=Math.max(0,Math.min(quarters.length-1, Math.round(p1)));
          onSelectRange({startIndex:Math.min(i0,i1), endIndex:Math.max(i0,i1)});
        }}
        onMouseLeave={()=>{ dragRef.current=null; }}
      >
        <EChart option={option} style={{width:'100%',height:'740px'}} ariaLabel="NHB price comparison chart" onEvents={onEvents} onChartReady={(c)=>{chartRef.current=c;}} />
      </div>
      {selection && selection.startIndex >= 0 && (
        <div className="ltb-muted" style={{marginTop:8}}>
          Selected: {formatDate(quarters[selection.startIndex])}{selection.endIndex !== selection.startIndex ? ` to ${formatDate(quarters[selection.endIndex])}` : ''}
        </div>
      )}
    </div>
  );
}
