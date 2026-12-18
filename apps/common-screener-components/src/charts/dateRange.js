import { clamp, dateDomain } from './scales.js';

export function resolveVisibleDateRange(dates, startIndex, endIndex, options = {}) {
  const list = Array.isArray(dates) ? dates : [];
  const count = list.length;

  if (count === 0) {
    return {
      startIndex: 0,
      endIndex: -1,
      start: null,
      end: null,
      domain: dateDomain([]),
      isFullRange: true,
    };
  }

  if (count === 1) {
    return {
      startIndex: 0,
      endIndex: 0,
      start: list[0],
      end: list[0],
      domain: [list[0], list[0]],
      isFullRange: true,
    };
  }

  const lastIndex = count - 1;
  const requestedGap = Number.isFinite(options.minGap) ? Math.floor(options.minGap) : 1;
  const minGap = clamp(requestedGap, 0, lastIndex);
  let start = Number.isFinite(startIndex) ? Math.round(startIndex) : 0;
  let end = Number.isFinite(endIndex) ? Math.round(endIndex) : lastIndex;

  start = clamp(start, 0, lastIndex);
  end = clamp(end, 0, lastIndex);

  if (start > end) {
    [start, end] = [end, start];
  }

  if (end - start < minGap) {
    start = clamp(start, 0, lastIndex - minGap);
    end = start + minGap;
  }

  return {
    startIndex: start,
    endIndex: end,
    start: list[start],
    end: list[end],
    domain: [list[start], list[end]],
    isFullRange: start === 0 && end === lastIndex,
  };
}
