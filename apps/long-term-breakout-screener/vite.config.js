import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const appRoot = fileURLToPath(new URL('.', import.meta.url));
const repositoryRoot = resolve(appRoot, '../..');

export default defineConfig(({ command }) => ({
  plugins: [react()],
  resolve: {
    alias: {
      '@common-screener': resolve(appRoot, '../common-screener-components/src'),
      react: resolve(appRoot, 'node_modules/react'),
      'react-dom': resolve(appRoot, 'node_modules/react-dom'),
    },
    dedupe: ['react', 'react-dom'],
  },
  base: process.env.VITE_BASE_PATH || (command === 'build'
    ? '/financial-data-lab/long-term-breakout-screener/'
    : '/'),
  server: {
    fs: {
      allow: [appRoot, repositoryRoot],
    },
  },
  build: {
    outDir: 'build',
    copyPublicDir: false,
  },
}));
