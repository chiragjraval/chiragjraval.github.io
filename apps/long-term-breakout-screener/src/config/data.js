import {
  LTB_DEFAULT_DATA_SOURCE,
  resolveLtbDataSources,
  resolveShowSourceToggle,
} from '../utils/dataSource.js';

const env = import.meta.env ?? {};
const isDev = Boolean(env.DEV);

export const ltbDataSources = resolveLtbDataSources({
  env,
  isDev,
  baseUrl: env.BASE_URL,
});
export const ltbShowSourceToggle = resolveShowSourceToggle({ env, isDev });
export const ltbDataBaseUrl = ltbDataSources[LTB_DEFAULT_DATA_SOURCE].baseUrl;
