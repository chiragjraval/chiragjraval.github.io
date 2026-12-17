import { existsSync } from 'node:fs';
import { cp, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDirectory = resolve(fileURLToPath(new URL('.', import.meta.url)));
const repositoryRoot = resolve(scriptDirectory, '../../..');
const source = resolve(repositoryRoot, 'data/long-term-breakout-screener/test');
const destination = resolve(repositoryRoot, 'apps/long-term-breakout-screener/public/ltb-data/test');

if (!existsSync(source)) {
  console.warn(`No local test data found at ${source}; run the test pipeline before starting dev.`);
  process.exit(0);
}

await mkdir(destination, { recursive: true });
await cp(source, destination, { recursive: true });
console.log(`Copied local test data from ${source} to ${destination}`);
