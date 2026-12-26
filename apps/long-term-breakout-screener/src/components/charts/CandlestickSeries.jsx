import React from 'react';
import { COLORS } from '@common-screener';
import { getRowOhlc } from '../../utils/stockChartData.js';

export default function CandlestickSeries({
  rows,
  x,
  y,
  widths,
  wickWidth = 1,
  upColor = COLORS.candleUp,
  downColor = COLORS.candleDown,
  opacity = 1,
}) {
  const list = Array.isArray(rows) ? rows : [];
  return (
    <g className="fdl-candlestick-series ltb-candlestick-series" opacity={opacity}>
      {list.map((row, index) => {
        const ohlc = getRowOhlc(row);
        if (!ohlc) {
          return null;
        }
        const xPos = x(row, index);
        const yOpen = y(ohlc.open);
        const yHigh = y(ohlc.high);
        const yLow = y(ohlc.low);
        const yClose = y(ohlc.close);
        if (![xPos, yOpen, yHigh, yLow, yClose].every(Number.isFinite)) {
          return null;
        }
        const bodyWidth = Math.max(
          1,
          Number.isFinite(widths?.[index]) ? widths[index] : 2,
        );
        const bodyTop = Math.min(yOpen, yClose);
        const bodyHeight = Math.max(1, Math.abs(yClose - yOpen));
        const color = ohlc.close >= ohlc.open ? upColor : downColor;
        return (
          <g key={row?.date || index} className="ltb-candlestick">
            <line
              x1={xPos}
              x2={xPos}
              y1={yHigh}
              y2={yLow}
              stroke={color}
              strokeWidth={wickWidth}
              strokeLinecap="round"
            />
            <rect
              x={xPos - bodyWidth / 2}
              y={bodyTop}
              width={bodyWidth}
              height={bodyHeight}
              rx={Math.min(0.6, bodyWidth / 4)}
              fill={color}
            />
          </g>
        );
      })}
    </g>
  );
}
