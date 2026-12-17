const defaultDataBaseUrl = import.meta.env.DEV
  ? `${import.meta.env.BASE_URL}ltb-data/test/`
  : '/data/long-term-breakout-screener/prod/';

export const ltbDataBaseUrl = (
  import.meta.env.VITE_LTB_DATA_BASE_URL || defaultDataBaseUrl
).replace(/\/?$/, '/');
