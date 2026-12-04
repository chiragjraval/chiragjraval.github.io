export const EMPTY_SELECTION = Object.freeze({
  mode: 'point',
  index: null,
  startIndex: null,
  endIndex: null,
});

export function buildReturnSeries(housingSeries, benchmarkName, benchmarkColor) {
  return [
    ...housingSeries.map((series) => ({
      id: series.id,
      label: series.label,
      color: series.color,
      rawKey: `price_${series.id}`,
      rebasedKey: `rebased_${series.id}`,
      isBenchmark: false,
    })),
    {
      id: 'benchmark',
      label: benchmarkName || 'Selected index',
      color: benchmarkColor,
      rawKey: 'benchmarkValue',
      rebasedKey: 'benchmarkRebased',
      isBenchmark: true,
    },
  ];
}

export function normalizeIndex(data, index) {
  if (!Array.isArray(data) || data.length === 0) {
    return null;
  }

  const parsed = Number(index);
  if (!Number.isInteger(parsed) || parsed < 0 || parsed >= data.length) {
    return null;
  }

  return parsed;
}

export function valueAt(point, key) {
  if (!point || !key) {
    return null;
  }

  const value = Number(point[key]);
  return Number.isFinite(value) && value > 0 ? value : null;
}

export function calculateReturn(startValue, endValue) {
  if (
    !Number.isFinite(startValue)
    || !Number.isFinite(endValue)
    || startValue <= 0
    || endValue <= 0
  ) {
    return null;
  }

  return ((endValue / startValue) - 1) * 100;
}

function firstValue(data, key) {
  for (let index = 0; index < data.length; index += 1) {
    const value = valueAt(data[index], key);
    if (value !== null) {
      return { index, value };
    }
  }
  return null;
}

function lastValue(data, key) {
  for (let index = data.length - 1; index >= 0; index -= 1) {
    const value = valueAt(data[index], key);
    if (value !== null) {
      return { index, value };
    }
  }
  return null;
}

function keyFor(series, basis) {
  return basis === 'rebased' ? series.rebasedKey : series.rawKey;
}

export function calculatePointReturns(data, index, seriesDefinitions, basis = 'raw') {
  const selectedIndex = normalizeIndex(data, index);
  if (selectedIndex === null || !Array.isArray(seriesDefinitions)) {
    return null;
  }

  const latestIndex = data.length - 1;
  const selectedDate = data[selectedIndex].quarterEnd;
  const latestDate = data[latestIndex].quarterEnd;

  return {
    mode: 'point',
    selectedIndex,
    selectedDate,
    latestDate,
    rows: seriesDefinitions.map((series) => {
      const key = keyFor(series, basis);
      const first = firstValue(data, key);
      const last = lastValue(data, key);
      const selectedValue = valueAt(data[selectedIndex], key);
      const latestValue = valueAt(data[latestIndex], key);

      return {
        ...series,
        firstDate: first === null ? null : data[first.index].quarterEnd,
        selectedDate,
        latestDate,
        fullPeriodLatestDate: last === null ? null : data[last.index].quarterEnd,
        firstValue: first?.value ?? null,
        selectedValue,
        latestValue,
        inceptionToSelected: calculateReturn(first?.value ?? null, selectedValue),
        selectedToLatest: calculateReturn(selectedValue, latestValue),
        fullPeriodReturnPct: calculateReturn(first?.value ?? null, last?.value ?? null),
      };
    }),
  };
}

export function calculateRangeReturns(data, startIndex, endIndex, seriesDefinitions, basis = 'raw') {
  const normalizedStart = normalizeIndex(data, startIndex);
  const normalizedEnd = normalizeIndex(data, endIndex);
  if (normalizedStart === null || normalizedEnd === null || !Array.isArray(seriesDefinitions)) {
    return null;
  }

  const fromIndex = Math.min(normalizedStart, normalizedEnd);
  const toIndex = Math.max(normalizedStart, normalizedEnd);
  const startDate = data[fromIndex].quarterEnd;
  const endDate = data[toIndex].quarterEnd;

  return {
    mode: 'range',
    startIndex: fromIndex,
    endIndex: toIndex,
    startDate,
    endDate,
    rows: seriesDefinitions.map((series) => {
      const key = keyFor(series, basis);
      const startValue = valueAt(data[fromIndex], key);
      const endValue = valueAt(data[toIndex], key);
      const first = firstValue(data, key);
      const last = lastValue(data, key);

      return {
        ...series,
        startDate,
        endDate,
        startValue,
        endValue,
        returnPct: calculateReturn(startValue, endValue),
        firstDate: first === null ? null : data[first.index].quarterEnd,
        latestDate: last === null ? null : data[last.index].quarterEnd,
        firstValue: first?.value ?? null,
        latestValue: last?.value ?? null,
        fullPeriodReturnPct: calculateReturn(first?.value ?? null, last?.value ?? null),
      };
    }),
  };
}

export function calculateFullPeriodReturns(data, seriesDefinitions, basis = 'raw') {
  if (!Array.isArray(data) || data.length === 0 || !Array.isArray(seriesDefinitions)) {
    return null;
  }

  const latestDate = data[data.length - 1].quarterEnd;

  return {
    mode: 'full',
    latestDate,
    rows: seriesDefinitions.map((series) => {
      const key = keyFor(series, basis);
      const first = firstValue(data, key);
      const last = lastValue(data, key);

      return {
        ...series,
        firstDate: first === null ? null : data[first.index].quarterEnd,
        latestDate: last === null ? null : data[last.index].quarterEnd,
        firstValue: first?.value ?? null,
        latestValue: last?.value ?? null,
        returnPct: calculateReturn(first?.value ?? null, last?.value ?? null),
      };
    }),
  };
}

export function calculateSelectionReturns(data, selection, seriesDefinitions, basis = 'raw') {
  if (!selection) {
    return null;
  }

  if (selection.mode === 'range') {
    if (selection.startIndex === null || selection.endIndex === null) {
      return null;
    }
    return calculateRangeReturns(
      data,
      selection.startIndex,
      selection.endIndex,
      seriesDefinitions,
      basis,
    );
  }

  if (selection.mode === 'point' && selection.index !== null) {
    return calculatePointReturns(data, selection.index, seriesDefinitions, basis);
  }

  return null;
}
