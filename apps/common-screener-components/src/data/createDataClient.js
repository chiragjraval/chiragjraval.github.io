export function joinUrl(baseUrl, path) {
  const base = String(baseUrl || '').replace(/\/+$/, '');
  const suffix = String(path || '').replace(/^\/+/, '');
  if (!base) {
    return suffix;
  }
  if (!suffix) {
    return `${base}/`;
  }
  return `${base}/${suffix}`;
}

export async function fetchJson(url, options = {}) {
  const {
    signal,
    fetchImplementation = fetch,
  } = options;
  const response = await fetchImplementation(url, { signal });
  if (!response.ok) {
    throw new Error(`Could not load ${url}: HTTP ${response.status}`);
  }
  try {
    return await response.json();
  } catch (error) {
    if (error?.name === 'AbortError') {
      throw error;
    }
    throw new Error(`Invalid JSON from ${url}`, { cause: error });
  }
}

export function createDataClient(options = {}) {
  const {
    baseUrl = '',
    fetchImplementation = fetch,
    validators = {},
  } = options;
  const cache = new Map();

  async function loadJson(path, requestOptions = {}) {
    const {
      signal,
      cache: shouldCache = false,
      cacheKey = path,
      validate,
    } = requestOptions;
    if (shouldCache && cache.has(cacheKey)) {
      return cache.get(cacheKey);
    }
    const url = /^https?:\/\//i.test(path) || String(path).startsWith('/')
      ? path
      : joinUrl(baseUrl, path);
    const data = await fetchJson(url, { signal, fetchImplementation });
    const validator = validate || validators[path] || validators[cacheKey];
    if (typeof validator === 'function') {
      validator(data);
    }
    if (shouldCache) {
      cache.set(cacheKey, data);
    }
    return data;
  }

  function loadSummary(requestOptions = {}) {
    return loadJson('summary.json', { ...requestOptions, validate: requestOptions.validate || validators.summary });
  }

  function loadBreakouts(requestOptions = {}) {
    return loadJson('breakouts.json', { ...requestOptions, validate: requestOptions.validate || validators.breakouts });
  }

  function loadDetail(detailFile, requestOptions = {}) {
    if (!detailFile) {
      return Promise.reject(new Error('A detailFile path is required'));
    }
    return loadJson(detailFile, {
      ...requestOptions,
      cache: requestOptions.cache ?? true,
      cacheKey: requestOptions.cacheKey || detailFile,
      validate: requestOptions.validate || validators.detail,
    });
  }

  return {
    baseUrl,
    loadJson,
    loadSummary,
    loadBreakouts,
    loadDetail,
    clearCache(key) {
      if (key === undefined) {
        cache.clear();
      } else {
        cache.delete(key);
      }
    },
  };
}

export default createDataClient;
