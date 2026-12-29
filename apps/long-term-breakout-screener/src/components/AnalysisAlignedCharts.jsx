import React, { useMemo } from 'react';
import EChart from './charts/EChart.jsx';
import { COLORS, EmptyState, formatPercent, formatSignedPercent } from '@common-screener';
import { buildBenchmarkYearlyReturns, buildYearlyBreakoutMetrics } from '../utils/analysisMetrics.js';
import { formatInteger } from '../utils/formatting.js';

function toNum(v){ const n=Number(v); return Number.isFinite(n)?n:null; }

export default function AnalysisAlignedCharts({
  yearlyMetrics: yearlyMetricsProp,
  benchmarkByYear,
  weeklyOpenTrades,
  years,
  chartData,
  highlightYear,
  analysisControls = null,
}) {
  const yearlyMetrics = useMemo(() => Array.isArray(yearlyMetricsProp) ? yearlyMetricsProp : (chartData ? buildYearlyBreakoutMetrics(chartData.breakouts, years) : []), [yearlyMetricsProp, chartData, years]);
  const benchmark = useMemo(() => benchmarkByYear instanceof Map ? benchmarkByYear : new Map(), [benchmarkByYear]);
  const openTrades = Array.isArray(weeklyOpenTrades) ? weeklyOpenTrades : [];
  const xYears = (years || yearlyMetrics.map(m=>m.year)).map(String);

  const option = useMemo(() => {
    if (xYears.length === 0) return null;
    const ath = yearlyMetrics.map(m => toNum(m.athCount) ?? 0);
    const nonAth = yearlyMetrics.map(m => toNum(m.nonAthCount) ?? 0);
    const avg = yearlyMetrics.map(m => toNum(m.avgReturnPct));
    const bench = xYears.map(y => toNum(benchmark.get(String(y))));
    const win = yearlyMetrics.map(m => toNum(m.winRatePct));
    const open = openTrades.map(p => toNum(p.openTrades) ?? 0);
    const openDates = openTrades.map(p => p.date);
    const hasBench = bench.some(v=>v!=null);
    const hasOpen = open.some(v=>v>0);

    return {
      animation:false,
      grid:[
        {left:56,right:20,top:28,height:120},
        {left:56,right:20,top:190,height:120},
        {left:56,right:20,top:352,height:120},
        {left:56,right:20,top:514,height:120},
      ],
      axisPointer:{link:[{xAxisIndex:[0,1,2,3]}]},
      tooltip:{trigger:'axis',confine:true},
      legend:{top:0, textStyle:{color:'#666055',fontSize:11}},
      xAxis:[
        {type:'category',gridIndex:0,data:xYears,axisLabel:{show:false},axisLine:{lineStyle:{color:'#ddd7cf'}},axisTick:{show:false}},
        {type:'category',gridIndex:1,data:xYears,axisLabel:{show:false},axisLine:{lineStyle:{color:'#ddd7cf'}},axisTick:{show:false}},
        {type:'category',gridIndex:2,data:xYears,axisLabel:{show:false},axisLine:{lineStyle:{color:'#ddd7cf'}},axisTick:{show:false}},
        {type:'category',gridIndex:3,data:xYears,axisLabel:{color:'#7a766f'},axisLine:{lineStyle:{color:'#ddd7cf'}},axisTick:{show:false}},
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
        ...(hasBench ? [{name:'Benchmark return',type:'line',xAxisIndex:1,yAxisIndex:1,data:bench,showSymbol:false,lineStyle:{color:COLORS.benchmark,width:1.4,type:'dashed'},itemStyle:{color:COLORS.benchmark},connectNulls:false}] : []),
        {name:'Win rate',type:'line',xAxisIndex:2,yAxisIndex:2,data:win,showSymbol:true,symbolSize:5,lineStyle:{color:COLORS.positive,width:1.8},itemStyle:{color:COLORS.positive},areaStyle:{color:'rgba(61,165,122,0.10)'},connectNulls:false},
        {name:'Open trades',type:'line',xAxisIndex:3,yAxisIndex:3,data:xYears.map(y=>{ // map yearly by last point in year fallback
            const points = openTrades.filter(p=>String(p.date).slice(0,4)===String(y));
            if(points.length===0) return 0; return toNum(points[points.length-1].openTrades) ?? 0;
          }),showSymbol:false,lineStyle:{color:COLORS.openTrades,width:1.6},itemStyle:{color:COLORS.openTrades},areaStyle:{color:'rgba(180,83,9,0.10)'}},
      ],
      dataZoom:[{type:'inside',xAxisIndex:[0,1,2,3],filterMode:'none'}],
    };
  }, [yearlyMetrics, xYears, benchmark, openTrades]);

  if (!option) return <EmptyState message="No analysis data available for the selected filters." />;
  return (
    <div className="ltb-analysis-charts">
      {analysisControls ? <div className="ltb-chart-legend" style={{marginBottom:8}}>{analysisControls}</div> : null}
      <EChart option={option} style={{width:'100%',height:'680px'}} ariaLabel="Breakout analysis charts" />
    </div>
  );
}
