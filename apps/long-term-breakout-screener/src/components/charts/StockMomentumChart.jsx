import React, { useMemo } from 'react';
import EChart from './EChart.jsx';
import { COLORS } from '@common-screener';
import { formatMonthYear, formatShortDate, formatTooltipDate } from '../../utils/formatting.js';
import { getRowDisplayDate } from '../../utils/stockChartData.js';

function toNum(v){ if (v == null || v === '') return null; const n=Number(v); return Number.isFinite(n)?n:null; }

export default function StockMomentumChart({ detail, weekly: weeklyProp, duration = 'weekly', group }) {
  const weekly = useMemo(()=> Array.isArray(weeklyProp)?weeklyProp:[], [weeklyProp]);
  const dates = useMemo(()=> weekly.map(r=>r?.date).filter(Boolean), [weekly]);
  const displayByDate = useMemo(() => new Map(weekly.map((r) => [r?.date, getRowDisplayDate(r, duration) || r?.date]).filter(([k]) => Boolean(k))), [weekly, duration]);
  const displayDate = (value) => displayByDate.get(value) || value;
  const entity = detail?.entity || {};
  const labelFormatter = (value) => {
    const shown = displayDate(value);
    return duration === 'daily' ? formatShortDate(shown) : formatMonthYear(shown);
  };
  const option = useMemo(()=>({
    animation:false,
    grid:{left:52,right:18,top:14,bottom:28},
    tooltip:{
      trigger:'axis',
      confine:true,
      axisPointer:{type:'cross'},
      formatter:(params) => {
        const items = (Array.isArray(params) ? params : [params]).filter(Boolean);
        if (!items.length) return '';
        const date = items[0]?.axisValue ?? '';
        const value = items[0]?.value;
        const score = Array.isArray(value) ? value[1] : value;
        const display = (score == null || score === '' || !Number.isFinite(Number(score))) ? '-' : Number(score).toFixed(0);
        return `<span style="font-weight:700">${formatTooltipDate(displayDate(date))}</span><br/>Momentum score: ${display}`;
      }
    },
    xAxis:{type:'category',data:dates,axisLabel:{color:'#7a766f',formatter:labelFormatter,hideOverlap:true},axisLine:{lineStyle:{color:'#ddd7cf'}},axisTick:{show:false},axisPointer:{label:{formatter:({value})=>duration==='daily'?formatShortDate(displayDate(value)):formatTooltipDate(displayDate(value))}}},
    yAxis:{type:'value',min:0,max:100,interval:50,axisLabel:{color:'#7a766f'},splitLine:{lineStyle:{color:'#efe9e1'}}},
    series:[{id:'momentum',name:'Momentum score',type:'line',showSymbol:false,connectNulls:false,lineStyle:{color:COLORS.momentum,width:1.5},itemStyle:{color:COLORS.momentum},areaStyle:{color:COLORS.momentumFill},data:weekly.map(r=>[r.date,toNum(r.momentumScore)])}],
    dataZoom:[{type:'inside',xAxisIndex:0,filterMode:'none',zoomOnMouseWheel:true,moveOnMouseMove:true,moveOnMouseWheel:false}],
  }), [weekly, dates, labelFormatter, displayByDate, duration]);

  return <EChart className="ltb-echart-panel" option={option} style={{width:'100%',height:'100%'}} group={group} ariaLabel={`${entity.companyName||entity.companyCode||'Stock'} momentum score chart`} />;
}
