import React, { useMemo } from 'react';
import EChart from './charts/EChart.jsx';
import { COLORS, EmptyState, formatPercent, formatSignedPercent } from '@common-screener';
import { buildBenchmarkYearlyReturns, buildYearlyBreakoutMetrics } from '../utils/analysisMetrics.js';

function toNum(v){ if (v == null || v === '') return null; const n=Number(v); return Number.isFinite(n)?n:null; }
function asMap(v){
  if (v instanceof Map) return v;
  if (Array.isArray(v)) {
    const m = new Map();
    v.forEach((row) => { if (row && row.year != null) m.set(String(row.year), row); });
    return m;
  }
  if (v && typeof v === 'object') return new Map(Object.entries(v));
  return new Map();
}

export default function AnalysisAlignedCharts({
  // supported props (BreakoutAnalysisTab)
  events,
  yearDomain,
  weeklyDates,
  weeklyOpen,
  benchmarkWeekly,
  benchmarkName,
  benchmarkStatus,
  emptyMessage,
  // optional precomputed props
  yearlyMetrics: yearlyMetricsProp,
  benchmarkByYear,
  weeklyOpenTrades,
  years,
}) {
  const yearList = Array.isArray(yearDomain) ? yearDomain : (Array.isArray(years) ? years : []);
  const yearlyMetrics = useMemo(() => Array.isArray(yearlyMetricsProp)
    ? yearlyMetricsProp
    : buildYearlyBreakoutMetrics(Array.isArray(events)?events:[], yearList),
  [yearlyMetricsProp, events, yearList]);

  const benchmarkMap = useMemo(() => {
    if (benchmarkByYear != null) return asMap(benchmarkByYear);
    const rows = buildBenchmarkYearlyReturns(Array.isArray(benchmarkWeekly)?benchmarkWeekly:[], yearList);
    return asMap(rows);
  }, [benchmarkByYear, benchmarkWeekly, yearList]);

  const openTrades = Array.isArray(weeklyOpen?.points)
    ? weeklyOpen.points
    : Array.isArray(weeklyOpen?.weeks)
      ? weeklyOpen.weeks
      : (Array.isArray(weeklyOpen) ? weeklyOpen : (Array.isArray(weeklyOpenTrades) ? weeklyOpenTrades : []));
  const xYears = yearList.map((y) => String(y));

  const option = useMemo(() => {
    if (xYears.length === 0) return null;
    const ath = yearlyMetrics.map(m => toNum(m.athCount) ?? 0);
    const nonAth = yearlyMetrics.map(m => toNum(m.nonAthCount) ?? 0);
    const avg = yearlyMetrics.map(m => toNum(m.avgReturnPct ?? m.avgReturn));
    const bench = xYears.map(y => {
      const row = benchmarkMap.get(String(y));
      return toNum(row?.returnPct ?? row?.value ?? row);
    });
    const win = yearlyMetrics.map(m => toNum(m.winRatePct ?? m.winRate));
    const openByYear = xYears.map(y => {
      const points = openTrades.filter(p => String(p?.date ?? p?.week ?? '').slice(0,4) === y);
      if (points.length === 0) return 0;
      const last = points[points.length - 1];
      return toNum(last?.openTrades ?? last?.openCount ?? last?.count ?? last?.value) ?? 0;
    });
    const hasBench = bench.some(v => v != null);

    return {
      animation:false,
      grid:[
        {left:58,right:'54%',top:56,height:200},
        {left:'56%',right:24,top:56,height:200},
        {left:58,right:'54%',top:340,height:200},
        {left:'56%',right:24,top:340,height:200},
      ],
      axisPointer:{link:[{xAxisIndex:[0,1,2,3]}]},
      tooltip:{
        trigger:'axis',
        confine:true,
        axisPointer:{type:'shadow'},
        formatter:(params) => {
          const items = (Array.isArray(params) ? params : [params]).filter(Boolean);
          if (!items.length) return '';
          const axisIndex = items[0]?.axisIndex ?? 0;
          const sameAxis = items.filter((it) => (it.axisIndex ?? 0) === axisIndex);
          const year = sameAxis[0]?.axisValue ?? items[0]?.axisValue ?? '';
          const lines = [`<span style="font-weight:700">${year}</span>`];
          for (const item of sameAxis) {
            const marker = item?.marker || '';
            const raw = item?.value;
            let value = '-';
            if (Array.isArray(raw)) value = raw[1] ?? raw[0] ?? '-';
            else if (raw != null && typeof raw === 'object') value = raw.value ?? raw.y ?? '-';
            else if (raw != null) value = raw;

            if (item.seriesName === 'Avg return' || String(item.seriesName || '').includes('return')) {
              value = Number.isFinite(Number(value)) ? formatSignedPercent(Number(value)) : '-';
            } else if (item.seriesName === 'Win rate') {
              value = Number.isFinite(Number(value)) ? formatPercent(Number(value), { digits: 0 }) : '-';
            } else if (Number.isFinite(Number(value))) {
              value = String(Number(value));
            }
            lines.push(`${marker}${item.seriesName}: ${value}`);
          }
          return lines.join('<br/>');
        }
      },
      legend:{top:4, left:'center', itemGap:14, textStyle:{color:'#666055',fontSize:11}},
      xAxis:[
        {type:'category',gridIndex:0,data:xYears,axisLabel:{show:false},axisLine:{lineStyle:{color:'#ddd7cf'}},axisTick:{show:false}},
        {type:'category',gridIndex:1,data:xYears,axisLabel:{show:false},axisLine:{lineStyle:{color:'#ddd7cf'}},axisTick:{show:false}},
        {type:'category',gridIndex:2,data:xYears,axisLabel:{color:'#7a766f',hideOverlap:true},axisLine:{lineStyle:{color:'#ddd7cf'}},axisTick:{show:false}},
        {type:'category',gridIndex:3,data:xYears,axisLabel:{color:'#7a766f',hideOverlap:true},axisLine:{lineStyle:{color:'#ddd7cf'}},axisTick:{show:false}},
      ],
      yAxis:[
        {type:'value',gridIndex:0,minInterval:1,axisLabel:{color:'#7a766f'},splitLine:{lineStyle:{color:'#efe9e1'}},name:'Breakouts',nameTextStyle:{color:'#7a766f',fontSize:10}},
        {type:'value',gridIndex:1,axisLabel:{color:'#7a766f',formatter:(v)=>formatSignedPercent(v)},splitLine:{lineStyle:{color:'#efe9e1'}},name:'Avg return',nameTextStyle:{color:'#7a766f',fontSize:10}},
        {type:'value',gridIndex:2,min:0,max:100,axisLabel:{color:'#7a766f',formatter:(v)=>formatPercent(v,{digits:0})},splitLine:{lineStyle:{color:'#efe9e1'}},name:'Win rate',nameTextStyle:{color:'#7a766f',fontSize:10}},
        {type:'value',gridIndex:3,minInterval:1,axisLabel:{color:'#7a766f'},splitLine:{lineStyle:{color:'#efe9e1'}},name:'Open trades',nameTextStyle:{color:'#7a766f',fontSize:10}},
      ],
      series:[
        {name:'ATH breakouts',type:'bar',stack:'breakouts',xAxisIndex:0,yAxisIndex:0,data:ath,itemStyle:{color:COLORS.ath},barMaxWidth:28},
        {name:'Non-ATH breakouts',type:'bar',stack:'breakouts',xAxisIndex:0,yAxisIndex:0,data:nonAth,itemStyle:{color:COLORS.nonAth},barMaxWidth:28},
        {name:'Avg return',type:'line',xAxisIndex:1,yAxisIndex:1,data:avg,showSymbol:true,symbolSize:5,lineStyle:{color:COLORS.primary,width:1.8},itemStyle:{color:COLORS.primary},connectNulls:false},
        ...(hasBench ? [{name:(benchmarkName || 'Benchmark') + ' return',type:'line',xAxisIndex:1,yAxisIndex:1,data:bench,showSymbol:false,lineStyle:{color:COLORS.benchmark,width:1.4,type:'dashed'},itemStyle:{color:COLORS.benchmark},connectNulls:false}] : []),
        {name:'Win rate',type:'line',xAxisIndex:2,yAxisIndex:2,data:win,showSymbol:true,symbolSize:5,lineStyle:{color:COLORS.positive,width:1.8},itemStyle:{color:COLORS.positive},areaStyle:{color:'rgba(61,165,122,0.10)'},connectNulls:false},
        {name:'Open trades',type:'line',xAxisIndex:3,yAxisIndex:3,data:openByYear,showSymbol:false,lineStyle:{color:COLORS.openTrades,width:1.6},itemStyle:{color:COLORS.openTrades},areaStyle:{color:'rgba(180,83,9,0.10)'}},
      ],
      dataZoom:[{type:'inside',xAxisIndex:[0,1,2,3],filterMode:'none'}],
    };
  }, [xYears, yearlyMetrics, benchmarkMap, openTrades, benchmarkName]);

  if (!option) return <EmptyState message={emptyMessage || "No analysis data available for the selected filters."} />;

  return (
    <div className="ltb-analysis-charts">
      <EChart option={option} style={{width:'100%',height:'620px'}} ariaLabel="Breakout analysis charts" />
      {benchmarkStatus === 'unavailable' && <p className="ltb-muted" style={{marginTop:8}}>Benchmark data unavailable.</p>}
    </div>
  );
}
