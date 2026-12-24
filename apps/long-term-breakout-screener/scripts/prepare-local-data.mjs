import { existsSync } from 'node:fs';
import { cp, mkdir, rm } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDirectory = resolve(fileURLToPath(new URL('.', import.meta.url)));
const repositoryRoot = resolve(scriptDirectory, '../../..');
const copies = [
  {
    label: 'Screener',
    source: resolve(repositoryRoot, 'data/long-term-breakout-screener/test'),
    destination: resolve(repositoryRoot, 'apps/long-term-breakout-screener/public/ltb-data/test'),
  },
  {
    label: 'YFinance',
    source: resolve(repositoryRoot, 'data/long-term-breakout-screener/yfinance/test'),
    destination: resolve(repositoryRoot, 'apps/long-term-breakout-screener/public/ltb-data/yfinance/test'),
  },
];

for (const { label, source, destination } of copies) {
  if (!existsSync(source)) {
    console.warn(`No local ${label} test data found at ${source}; run the ${label} test pipeline before starting dev.`);
    continue;
  }
  await rm(destination, { recursive: true, force: true });
  await mkdir(destination, { recursive: true });
  await cp(source, destination, { recursive: true });
  console.log(`Copied local ${label} test data from ${source} to ${destination}`);
}
