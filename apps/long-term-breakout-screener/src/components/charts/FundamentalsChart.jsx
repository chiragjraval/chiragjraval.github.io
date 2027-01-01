import React, { useMemo } from 'react';
import EChart from './EChart.jsx';
import { COLORS } from '@common-screener';
import { formatAxisQuarter, formatCompactNumber, formatDate, formatNumber, formatPercent, formatQuarter, formatTooltipDate } from '../../utils/formatting.js';

function toNum(v){ if (v == null || v === '') return null; const n=Number(v); return Number.isFinite(n)?n:null; }

const FUNDAMENTAL_COLORS = {
  revenue: '#272AF5',
  netProfit: '#52CB56',
  netProfitNegative: '#F4312A',
};

export default function FundamentalsChart({ detail, quarterly: quarterlyProp, group, pane = 'combined' }) {
  const quarterly = useMemo(() => Array.isArray(quarterlyProp) ? quarterlyProp : [], [quarterlyProp]);
  const dates = useMemo(() => quarterly.map((r)=>r?.date).filter(Boolean), [quarterly]);
  const entity = detail?.entity || {};

  const option = useMemo(() => {
    const rows = quarterly.map((r) => {
      const sales = toNum(r.salesTtm);
      const profit = toNum(r.netProfitTtm);
      // Profit is part of sales: show profit at base and (sales - profit) on top.
      const remainder = (sales != null && profit != null) ? (sales - profit) : (sales != null && profit == null ? sales : null);
      return { sales, profit, remainder };
    });
    const moneyVals = rows.flatMap(r => [r.sales, r.profit, r.remainder]).filter(v => v != null);
    let min = Math.min(0, ...moneyVals);
    let max = Math.max(1, ...moneyVals);
    if (min === max) { min -= 1; max += 1; }
    const pad = (max-min)*0.08; min -= pad; max += pad;

    return {
      animation:false,
      grid:{ left:62, right:48, top:28, bottom:34 },
      tooltip:{ trigger:'axis', confine:true, axisPointer:{type:'cross'},
        formatter:(params)=>{
          const p=Array.isArray(params)?params:[]; const date=p[0]?.axisValue; const row=quarterly.find(r=>r.date===date);
          if(!row) return '';
          const lines = [`<span style="font-weight:700">${formatTooltipDate(row.date)}</span>`];
          if (pane !== 'durability') {
            lines.push(`Sales TTM: ${formatCompactNumber(row.salesTtm)}`);
            lines.push(`Net profit TTM: ${formatCompactNumber(row.netProfitTtm)}`);
          }
          if (pane !== 'fundamentals') {
            lines.push(`Sales durability: ${row.salesDurability==null?'-':formatPercent(row.salesDurability,{digits:1})}`);
            lines.push(`Net profit durability: ${row.netProfitDurability==null?'-':formatPercent(row.netProfitDurability,{digits:1})}`);
            lines.push(`Fundamentals score: ${row.fundamentalsScore==null?'-':formatNumber(row.fundamentalsScore,0)}`);
          }
          return lines.join('<br/>');
        }
      },
      xAxis:{ type:'category', data:dates, axisLabel:{color:'#7a766f', hideOverlap:true, formatter:(v)=>formatAxisQuarter(v)}, axisLine:{lineStyle:{color:'#ddd7cf'}}, axisTick:{show:false} },
      yAxis:[
        { type:'value', min, max, axisLabel:{color:'#7a766f', formatter:(v)=>formatCompactNumber(v)}, splitLine:{lineStyle:{color:'#efe9e1'}} },
        { type:'value', min:0, max:100, axisLabel:{color:'#7a766f', formatter:(v)=>formatNumber(v,0)}, splitLine:{show:false} },
      ],
      series:[
        { id:'profit', name:'Net profit TTM', type:'bar', stack:'fundamentals', data:rows.map((r)=>({value:r.profit, itemStyle:{color:(r.profit!=null && r.profit<0)?FUNDAMENTAL_COLORS.netProfitNegative:FUNDAMENTAL_COLORS.netProfit}})), barMaxWidth:18 },
        { id:'sales-remainder', name:'Revenue (ex-profit)', type:'bar', stack:'fundamentals', data:rows.map((r)=>({value:r.remainder, itemStyle:{color:FUNDAMENTAL_COLORS.revenue}})), barMaxWidth:18 },
        { id:'sales-dur', name:'Sales durability', type:'line', yAxisIndex:1, showSymbol:false, connectNulls:false, lineStyle:{color:COLORS.salesDurability,width:1.5}, itemStyle:{color:COLORS.salesDurability}, data:quarterly.map(r=>[r.date,toNum(r.salesDurability)]) },
        { id:'profit-dur', name:'Net profit durability', type:'line', yAxisIndex:1, showSymbol:false, connectNulls:false, lineStyle:{color:COLORS.netProfitDurability,width:1.5}, itemStyle:{color:COLORS.netProfitDurability}, data:quarterly.map(r=>[r.date,toNum(r.netProfitDurability)]) },
        { id:'score', name:'Fundamentals score', type:'line', yAxisIndex:1, showSymbol:false, connectNulls:false, lineStyle:{color:COLORS.fundamentalsScore,width:1.4,type:'dashed'}, itemStyle:{color:COLORS.fundamentalsScore}, data:quarterly.map(r=>[r.date,toNum(r.fundamentalsScore)]) },
      ],
      dataZoom:[{type:'inside',xAxisIndex:0,filterMode:'none',zoomOnMouseWheel:true,moveOnMouseMove:true,moveOnMouseWheel:false}],
    };
  }, [quarterly, dates, pane]);

  const paneOption = useMemo(() => {
    if (pane === 'combined') {
      return option;
    }

    const isDurability = pane === 'durability';
    const seriesIds = isDurability
      ? new Set(['sales-dur', 'profit-dur', 'score'])
      : new Set(['profit', 'sales-remainder']);
    const axisIndex = isDurability ? 1 : 0;
    return {
      ...option,
      grid: {
        ...option.grid,
        left: 62,
        right: 18,
        top: 24,
        bottom: 28,
      },
      xAxis: {
        ...option.xAxis,
        axisLabel: {
          ...(option.xAxis.axisLabel || {}),
          formatter: (v) => formatAxisQuarter(v),
          hideOverlap: true,
        },
      },
      yAxis: [{ ...option.yAxis[axisIndex], gridIndex: 0 }],
      series: option.series
        .filter((series) => seriesIds.has(series.id))
        .map((series) => ({ ...series, yAxisIndex: 0 })),
    };
  }, [option, pane]);

  return (
    <EChart
      className="ltb-echart-panel"
      option={paneOption}
      style={{ width: '100%', height: '100%' }}
      group={group}
      ariaLabel={`${entity.companyName || entity.companyCode || 'Stock'} quarterly ${pane === 'durability' ? 'durability and score' : 'fundamentals'} chart`}
    />
  );
}
