function round(value, precision) {
  if (!Number.isFinite(value)) {
    return 0;
  }
  const factor = 10 ** precision;
  return Math.round(value * factor) / factor;
}

function coordinate(value, fallback) {
  return Number.isFinite(value) ? value : fallback;
}

export function buildSegments(data, options = {}) {
  const items = Array.isArray(data) ? data : [];
  const resolveX = typeof options.x === 'function'
    ? options.x
    : (item) => (Array.isArray(item) ? item[0] : item?.x);
  const resolveY = typeof options.y === 'function'
    ? options.y
    : (item) => (Array.isArray(item) ? item[1] : item?.y);
  const isValid = typeof options.isDefined === 'function'
    ? options.isDefined
    : (value) => typeof value === 'number' && Number.isFinite(value);

  const segments = [];
  let current = [];
  items.forEach((item, index) => {
    const value = resolveY(item, index);
    const xValue = resolveX(item, index);
    const validX = isValid(xValue);
    const validY = isValid(value);
    if (validX && validY) {
      current.push([xValue, value]);
    } else if (current.length > 0) {
      segments.push(current);
      current = [];
    }
  });
  if (current.length > 0) {
    segments.push(current);
  }
  return segments;
}

export function linePath(segments, precision = 2) {
  return (segments || [])
    .map((segment) => {
      if (!Array.isArray(segment) || segment.length === 0) {
        return '';
      }
      return segment
        .map(([x, y], index) => {
          const command = index === 0 ? 'M' : 'L';
          return `${command}${round(coordinate(x, 0), precision)} ${round(coordinate(y, 0), precision)}`;
        })
        .join(' ');
    })
    .filter(Boolean)
    .join(' ');
}

export function buildLinePath(data, options = {}) {
  return linePath(buildSegments(data, options), options.precision ?? 2);
}

export function areaPath(segments, baselineY, precision = 2) {
  return (segments || [])
    .map((segment) => {
      if (!Array.isArray(segment) || segment.length === 0) {
        return '';
      }
      const baseline = round(coordinate(baselineY, 0), precision);
      const [firstX] = segment[0];
      const points = segment
        .map(([x, y]) => `L${round(coordinate(x, 0), precision)} ${round(coordinate(y, 0), precision)}`)
        .join(' ');
      const lastX = segment[segment.length - 1][0];
      return `M${round(coordinate(firstX, 0), precision)} ${baseline} ${points} L${round(coordinate(lastX, 0), precision)} ${baseline} Z`;
    })
    .filter(Boolean)
    .join(' ');
}

export function buildAreaPath(data, options = {}) {
  return areaPath(buildSegments(data, options), options.baselineY ?? 0, options.precision ?? 2);
}

export function buildBars(data, options = {}) {
  const items = Array.isArray(data) ? data : [];
  const resolveX = typeof options.x === 'function'
    ? options.x
    : (item, index) => index;
  const resolveY = typeof options.y === 'function'
    ? options.y
    : (item) => item?.y;
  const resolveValue = typeof options.value === 'function'
    ? options.value
    : (item) => (Number.isFinite(item?.value) ? item.value : item?.y);
  const resolveBaseline = typeof options.baselineY === 'function'
    ? options.baselineY
    : () => options.baselineY ?? 0;
  const resolveWidth = typeof options.width === 'function'
    ? options.width
    : (_, index) => options.width ?? options.barWidth ?? 4;

  return items
    .map((item, index) => {
      const centerX = resolveX(item, index);
      const value = resolveValue(item, index);
      const yValue = resolveY(item, index);
      const baseline = resolveBaseline(item, index);
      const width = Math.max(0, resolveWidth(item, index));
      if (!Number.isFinite(centerX) || !Number.isFinite(yValue) || !Number.isFinite(baseline)) {
        return null;
      }
      const top = Math.min(yValue, baseline);
      const height = Math.abs(baseline - yValue);
      return {
        index,
        datum: item,
        value,
        x: centerX,
        rectX: centerX - width / 2,
        rectY: top,
        width,
        height,
        baselineY: baseline,
      };
    })
    .filter(Boolean);
}

export function rectPath({ x, y, width, height }, precision = 2) {
  return `M${round(x, precision)} ${round(y, precision)} h${round(width, precision)} v${round(height, precision)} h${round(-width, precision)} Z`;
}
