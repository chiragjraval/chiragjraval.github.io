import React, { useMemo, useRef } from 'react';
import EChart from './EChart.jsx';
import { COLORS } from '@common-screener';
import { formatMonthYear, formatNumber } from '../../utils/formatting.js';
import { getRowClose, getRowOhlc, hasCompleteOhlc } from '../../utils/stockChartData.js';

function toNum(v){ const n=Number(v); return Number.isFinite(n)?n:null; }
function yDomain(values, isLog){ const clean=values.filter(v=>Number.isFinite(v)&&(!isLog||v>0)); if(clean.length===0) return isLog?[1,10]:[0,1]; let min=Math.min(...clean), max=Math.max(...clean); if(min===max){const pad=min===0?1:Math.abs(min)*0.1; min-=pad; max+=pad;} const pad=(max-min)*0.06; min-=pad; max+=pad; if(isLog){min=Math.max(min,Math.min(...clean)*0.9); if(min<=0) min=Math.min(...clean)*0.9;} if(!isLog&&min>0&&min/max<0.2) min=0; return [min,max]; }

export default function IndexPriceMomentumChart({ detail, weekly: weeklyProp, breakouts: breakoutsProp, priceScaleMode='log' }) {
  const chartRef = useRef(null);
  const weekly = useMemo(()=> weeklyProp || [], [weeklyProp]);
  const dates = useMemo(()=> weekly.map(r=>r?.date).filter(Boolean), [weekly]);
  const breakouts = Array.isArray(breakoutsProp) ? breakoutsProp : (Array.isArray(detail?.breakouts)?detail.breakouts:[]);
  const peaks = Array.isArray(detail?.peaks)?detail.peaks:[];
  const asOfWeek = detail?.asOfWeek || dates[dates.length-1] || null;
  const supportsOhlc = hasCompleteOhlc(weekly);

  const option = useMemo(() => {
    const vals=[]; 
    for(const r of weekly){ const o=getRowOhlc(r); if(o){vals.push(o.high,o.low,o.open,o.close);} else { const c=getRowClose(r); if(c!=null) vals.push(c);} if(toNum(r?.ema50)!=null) vals.push(toNum(r.ema50)); }
    for(const p of peaks){ if(toNum(p?.peakPrice)!=null) vals.push(toNum(p.peakPrice)); }
    for(const e of breakouts){ if(toNum(e?.entryPrice)!=null) vals.push(toNum(e.entryPrice)); if(toNum(e?.exitPrice)!=null) vals.push(toNum(e.exitPrice)); }
    const canUseLog = priceScaleMode==='log' && vals.length>0 && vals.every(v=>v>0);
    const [yMin,yMax] = yDomain(vals, canUseLog);
    const visibleCount = Math.max(1, weekly.length);
    const autoBarWidth = Math.max(1, Math.min(18, Math.floor((860 / visibleCount) * 0.68)));
    const series=[];
    if (supportsOhlc) {
      series.push({ id:'price', name:'OHLC', type:'candlestick', xAxisIndex:0,yAxisIndex:0, barMaxWidth:18, barWidth:autoBarWidth, itemStyle:{color:COLORS.candleUp,color0:COLORS.candleDown,borderColor:COLORS.candleUp,borderColor0:COLORS.candleDown}, data: weekly.map(r=>[r.date,toNum(r.open),toNum(r.close),toNum(r.low),toNum(r.high)]) });
    } else {
      series.push({ id:'price', name:'Close', type:'line', xAxisIndex:0,yAxisIndex:0, showSymbol:false, lineStyle:{color:COLORS.price,width:1.7}, itemStyle:{color:COLORS.price}, data: weekly.map(r=>[r.date,toNum(r.price)]) });
    }
    series.push({ id:'ema50', name:'EMA 50', type:'line', xAxisIndex:0,yAxisIndex:0, showSymbol:false, connectNulls:false, lineStyle:{color:COLORS.ema50,width:1.25,type:'dashed'}, itemStyle:{color:COLORS.ema50}, data: weekly.map(r=>[r.date,toNum(r.ema50)]) });
    const markLines=[];
    for(const peak of peaks){ const y=toNum(peak?.peakPrice); if(!peak?.peakDate||y==null) continue; const endDate = peak.status==='BROKEN' && peak.breakoutDate ? peak.breakoutDate : asOfWeek || dates[dates.length-1]; if(!endDate) continue; markLines.push([{xAxis:peak.peakDate,yAxis:y,lineStyle:{color:peak.status==='BROKEN'?COLORS.peak:COLORS.peakUnbroken,type:peak.status==='BROKEN'?'dashed':'dotted',width:1,opacity:peak.status==='BROKEN'?0.45:0.35}},{xAxis:endDate,yAxis:y}]); }
    markLines.forEach((pair,i)=>{
      const a=pair[0], b=pair[1];
      series.push({id:'peak-'+i,name:'Peak',type:'line',xAxisIndex:0,yAxisIndex:0,silent:true,showSymbol:false,animation:false,clip:false,lineStyle:a.lineStyle||{color:'#999',type:'dashed',width:1},data:[[a.xAxis,a.yAxis],[b.xAxis,b.yAxis]],tooltip:{show:false},z:1});
    });
    const entries=[]; const exits=[];
    for(const ev of breakouts){ if(ev?.breakoutDate && toNum(ev.entryPrice)!=null){ const row=weekly.find(r=>r.date===ev.breakoutDate); const low=toNum(row?.low)??toNum(row?.close)??toNum(row?.price)??toNum(ev.entryPrice); entries.push({value:[ev.breakoutDate,low],symbol:'triangle',symbolSize:ev.isLongTerm?10:8,itemStyle:{color:ev.isLongTerm?COLORS.entry:COLORS.muted}});} if(ev?.exitDate && toNum(ev.exitPrice)!=null){ const row=weekly.find(r=>r.date===ev.exitDate); const low=toNum(row?.low)??toNum(row?.close)??toNum(row?.price)??toNum(ev.exitPrice); const label = Number.isFinite(ev.returnPct)? `${Math.abs(ev.returnPct)<0.05?'0':(Math.abs(ev.returnPct)>=10||Number.isInteger(Math.round(ev.returnPct*10)/10)?String(Math.round(ev.returnPct)):(Math.round(ev.returnPct*10)/10).toFixed(1))}%`.replace(/^-0%$/,'0%'):null; exits.push({value:[ev.exitDate,low],symbol:'triangle',symbolRotate:180,symbolSize:ev.isLongTerm?10:8,itemStyle:{color:COLORS.exit},label:{show:Boolean(label),formatter:label,position:'bottom',fontSize:10,color:!Number.isFinite(ev.returnPct)||Math.abs(ev.returnPct)<0.05?'#6c635a':ev.returnPct<0?'#c6534a':'#2d8a63'}});} }
    if(entries.length) series.push({id:'entries',type:'scatter',xAxisIndex:0,yAxisIndex:0,data:entries,tooltip:{show:false}});
    if(exits.length) series.push({id:'exits',type:'scatter',xAxisIndex:0,yAxisIndex:0,data:exits,tooltip:{show:false}});
    series.push({id:'mom-area', name:'Momentum', type:'line', xAxisIndex:1,yAxisIndex:1, showSymbol:false, lineStyle:{color:COLORS.momentum,width:1.5}, itemStyle:{color:COLORS.momentum}, areaStyle:{color:COLORS.momentumFill}, data: weekly.map(r=>[r.date,toNum(r.momentumScore)])});

    return {
      animation:false,
      grid:[{left:62,right:18,top:18,height:280},{left:62,right:18,top:340,height:100}],
      axisPointer:{link:[{xAxisIndex:[0,1]}]},
      tooltip:{trigger:'axis',confine:true,axisPointer:{type:'cross'}},
      xAxis:[
        {type:'category',data:dates,gridIndex:0,boundaryGap:true,axisLine:{lineStyle:{color:'#ddd7cf'}},axisTick:{show:false},axisLabel:{show:false}},
        {type:'category',data:dates,gridIndex:1,boundaryGap:true,axisLine:{lineStyle:{color:'#ddd7cf'}},axisTick:{show:false},axisLabel:{color:'#7a766f',formatter:(v)=>formatMonthYear(v),hideOverlap:true}},
      ],
      yAxis:[
        {type:canUseLog?'log':'value',gridIndex:0,min:yMin,max:yMax,scale:true,axisLabel:{color:'#7a766f',formatter:(v)=>formatNumber(v,Math.abs(v)>=1000?0:1)},splitLine:{lineStyle:{color:'#efe9e1'}}},
        {type:'value',gridIndex:1,min:0,max:100,interval:50,axisLabel:{color:'#7a766f'},splitLine:{lineStyle:{color:'#efe9e1'}}},
      ],
      dataZoom:[{type:'inside',xAxisIndex:[0,1],minSpan:2,filterMode:'none',zoomOnMouseWheel:true,moveOnMouseMove:true,moveOnMouseWheel:false}],
      series,
    };
  }, [weekly, dates, breakouts, peaks, asOfWeek, supportsOhlc, priceScaleMode]);

  const zoomRafRef = useRef(null);
  const lastBarWidthRef = useRef(null);
  const onEvents = useMemo(() => ({
    dataZoom: () => {
      const chart = chartRef.current;
      if (!chart) return;
      if (zoomRafRef.current != null) return;
      zoomRafRef.current = requestAnimationFrame(() => {
        zoomRafRef.current = null;
        const live = chartRef.current;
        if (!live || live.isDisposed?.()) return;
        const opt = live.getOption();
        const dz = Array.isArray(opt?.dataZoom) ? opt.dataZoom[0] : null;
        if (!dz) return;
        const total = Math.max(0, dates.length - 1);
        let start = 0; let end = total;
        if (Number.isFinite(dz.startValue) && Number.isFinite(dz.endValue)) {
          start = Math.max(0, Math.min(total, Math.round(Number(dz.startValue))));
          end = Math.max(start, Math.min(total, Math.round(Number(dz.endValue))));
        } else if (Number.isFinite(dz.start) && Number.isFinite(dz.end)) {
          start = Math.max(0, Math.min(total, Math.round((dz.start / 100) * total)));
          end = Math.max(start, Math.min(total, Math.round((dz.end / 100) * total)));
        }
        const visible = Math.max(1, end - start + 1);
        const w = typeof live.getWidth === 'function' ? live.getWidth() : 900;
        const plotW = Math.max(200, w - 90);
        const barWidth = Math.max(1, Math.min(18, Math.floor((plotW / visible) * 0.68)));
        if (lastBarWidthRef.current === barWidth) return;
        lastBarWidthRef.current = barWidth;
        live.setOption({ series: [{ id: 'price', barWidth }] }, { lazyUpdate: true });
      });
    },
  }), [dates.length]);

  return <EChart option={option} style={{width:'100%',height:'470px'}} ariaLabel={`${detail?.entity?.name||'Index'} weekly price and momentum chart`} onEvents={onEvents} chartRef={chartRef} />;
}
