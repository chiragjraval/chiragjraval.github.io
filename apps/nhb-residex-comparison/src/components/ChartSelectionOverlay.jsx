import { ReferenceArea, ReferenceLine } from 'recharts';
import { SELECTION_COLOR, SELECTION_FILL } from './chartOptions.js';

export default function ChartSelectionOverlay({ data, selection }) {
  if (!selection || !Array.isArray(data) || data.length === 0) {
    return null;
  }

  if (selection.mode === 'point') {
    const quarter = data[selection.index]?.quarterEnd;
    if (!quarter) {
      return null;
    }

    return (
      <ReferenceLine
        x={quarter}
        stroke={SELECTION_COLOR}
        strokeWidth={1.5}
        strokeDasharray="4 4"
        ifOverflow="extendDomain"
      />
    );
  }

  const startQuarter = data[selection.startIndex]?.quarterEnd;
  const endQuarter = data[selection.endIndex]?.quarterEnd;

  if (startQuarter && endQuarter) {
    return (
      <ReferenceArea
        x1={startQuarter}
        x2={endQuarter}
        fill={SELECTION_FILL}
        stroke={SELECTION_COLOR}
        strokeOpacity={0.55}
        strokeDasharray="4 4"
        ifOverflow="extendDomain"
      />
    );
  }

  if (startQuarter) {
    return (
      <ReferenceLine
        x={startQuarter}
        stroke={SELECTION_COLOR}
        strokeWidth={1.5}
        strokeDasharray="4 4"
        ifOverflow="extendDomain"
      />
    );
  }

  return null;
}
