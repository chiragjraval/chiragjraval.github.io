import React, { useMemo } from 'react';
import EChart from './EChart.jsx';
function toNum(v){ const n=Number(v); return Number.isFinite(n)?n:null; }
function q(v){ if(!v) return ''; const [y,m]=String(v).split('-'); return `${y} Q${Math.ceil(Number(m)/3)}`; }
export default function RelativeSeriesChart({ data, housingSeries, selection, onSelectIndex }) {
  const quarters = (data||[]).map(r=>r.quarterEnd);
  const option = useMemo(()=>({
    animation:false, grid:{left:62,right:18,top:20,bottom:34}, tooltip:{trigger:'axis',confine:true},
    xAxis:{type:'category',data:quarters,axisLabel:{color:'#7a766f',formatter:q,hideOverlap:true},axisLine:{lineStyle:{color:'#ddd7cf'}}},
    yAxis:{type:'value',scale:true,axisLabel:{color:'#7a766f',formatter:(v)=>Number(v).toFixed(3)},splitLine:{lineStyle:{color:'#efe9e1'}}},
    dataZoom:[{type:'inside',xAxisIndex:0,filterMode:'none'}],
    series:[
      ...(housingSeries||[]).map(s=>({name:s.label,type:'line',showSymbol:false,connectNulls:false,data:(data||[]).map(r=>[r.quarterEnd,toNum(r[`ratio_${s.id}`])]),lineStyle:{color:s.color,width:1.8},itemStyle:{color:s.color}})),
      {name:'Benchmark = 1.0',type:'line',showSymbol:false,data:(data||[]).map(r=>[r.quarterEnd,1]),lineStyle:{color:'#a8a29e',width:1,type:'dashed'},itemStyle:{color:'#a8a29e'},silent:true},
      ...(selection&&selection.startIndex>=0&&quarters[selection.startIndex]?[{name:'selection',type:'line',data:[],silent:true,markArea:{silent:true,itemStyle:{color:'rgba(70,115,170,0.08)'},data:[[ {xAxis:quarters[Math.max(0,selection.startIndex)]},{xAxis:quarters[Math.min(quarters.length-1,selection.endIndex)]} ]]}}]:[])
    ]
  }),[data,housingSeries,selection,quarters]);
  const onEvents = useMemo(()=>({click:(p)=>{const idx=quarters.indexOf(p?.name ?? p?.value?.[0]); if(idx>=0) onSelectIndex?.(idx);}}),[quarters,onSelectIndex]);
  return (<div className="fdl-chart-shell"><p className="ltb-chart-label">Relative (NHB / benchmark)</p><EChart option={option} style={{width:'100%',height:'320px'}} ariaLabel="Relative NHB values chart" onEvents={onEvents} /></div>);
}
