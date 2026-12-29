import React, { useEffect, useRef } from 'react';
import { echarts } from './echartsBase.js';

export default function EChart({
  option,
  className = '',
  style,
  ariaLabel,
  onEvents,
  onChartReady,
  group,
  notMerge = false,
  lazyUpdate = true,
  replaceMerge,
  chartRef: externalChartRef,
}) {
  const containerRef = useRef(null);
  const chartRef = useRef(null);
  const onChartReadyRef = useRef(onChartReady);

  onChartReadyRef.current = onChartReady;

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return undefined;

    const chart = echarts.init(el, undefined, { renderer: 'canvas' });
    chartRef.current = chart;
    if (externalChartRef) externalChartRef.current = chart;
    if (group) {
      chart.group = group;
      echarts.connect(group);
    }
    if (typeof onChartReadyRef.current === 'function') {
      onChartReadyRef.current(chart);
    }

    const handleResize = () => {
      if (!chart.isDisposed()) chart.resize();
    };

    let resizeObserver;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(handleResize);
      resizeObserver.observe(el);
    } else {
      window.addEventListener('resize', handleResize);
    }

    return () => {
      if (resizeObserver) resizeObserver.disconnect();
      else window.removeEventListener('resize', handleResize);
      if (!chart.isDisposed()) chart.dispose();
      chartRef.current = null;
      if (externalChartRef) externalChartRef.current = null;
    };
  }, [group]);

  useEffect(() => {
    const chart = chartRef.current;
    if (!chart || chart.isDisposed() || !option) return;
    const opts = notMerge ? true : { notMerge: false, lazyUpdate, replaceMerge };
    chart.setOption(option, opts);
  }, [option, notMerge, lazyUpdate, replaceMerge]);

  useEffect(() => {
    const chart = chartRef.current;
    if (!chart || chart.isDisposed() || !onEvents) return undefined;
    const entries = Object.entries(onEvents).filter(([, handler]) => typeof handler === 'function');
    entries.forEach(([name, handler]) => chart.on(name, handler));
    return () => {
      entries.forEach(([name, handler]) => chart.off(name, handler));
    };
  }, [onEvents]);

  return (
    <div
      ref={containerRef}
      className={className}
      style={style}
      role={ariaLabel ? 'img' : undefined}
      aria-label={ariaLabel}
    />
  );
}
