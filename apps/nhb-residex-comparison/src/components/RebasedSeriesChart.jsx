import React, { useMemo } from 'react';
import EChart from './EChart.jsx';
function toNum(v){ const n=Number(v); return Number.isFinite(n)?n:null; }
function q(v){ if(!v) return ''; const [y,m]=String(v).split('-'); return `${y} Q${Math.ceil(Number(m)/3)}`; }
export default function RebasedSeriesChart({ data, housingSeries, benchmarkName, selection, onSelectIndex }) {
  const quarters = (data||[]).map(r=>r.quarterEnd);
  const option = useMemo(()=>({
    animation:false, grid:{left:62,right:18,top:20,bottom:34}, tooltip:{trigger:'axis',confine:true},
    xAxis:{type:'category',data:quarters,axisLabel:{color:'#7a766f',formatter:q,hideOverlap:true},axisLine:{lineStyle:{color:'#ddd7cf'}}},
    yAxis:{type:'value',scale:true,axisLabel:{color:'#7a766f',formatter:(v)=>Number(v).toFixed(0)},splitLine:{lineStyle:{color:'#efe9e1'}}},
    dataZoom:[{type:'inside',xAxisIndex:0,filterMode:'none'}],
    series:[
      ...(housingSeries||[]).map(s=>({name:s.label,type:'line',showSymbol:false,connectNulls:false,data:(data||[]).map(r=>[r.quarterEnd,toNum(r[`rebased_${s.id}`])]),lineStyle:{color:s.color,width:1.8},itemStyle:{color:s.color}})),
      {name:benchmarkName||'Benchmark',type:'line',showSymbol:false,connectNulls:false,data:(data||[]).map(r=>[r.quarterEnd,toNum(r.benchmarkRebased)]),lineStyle:{color:'#78716c',width:1.8,type:'dashed'},itemStyle:{color:'#78716c'}},
      ...(selection&&selection.startIndex>=0&&quarters[selection.startIndex]?[{name:'selection',type:'line',data:[],silent:true,markArea:{silent:true,itemStyle:{color:'rgba(70,115,170,0.08)'},data:[[ {xAxis:quarters[Math.max(0,selection.startIndex)]},{xAxis:quarters[Math.min(quarters.length-1,selection.endIndex)]} ]]}}]:[])
    ]
  }),[data,housingSeries,benchmarkName,selection,quarters]);
  const onEvents = useMemo(()=>({click:(p)=>{const idx=quarters.indexOf(p?.name ?? p?.value?.[0]); if(idx>=0) onSelectIndex?.(idx);}}),[quarters,onSelectIndex]);
  return (<div className="fdl-chart-shell"><p className="ltb-chart-label">Rebased (first available value = 100)</p><EChart option={option} style={{width:'100%',height:'320px'}} ariaLabel="Rebased NHB values chart" onEvents={onEvents} /></div>);
}
