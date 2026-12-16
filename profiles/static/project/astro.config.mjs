import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';
import devTools from './scripts/dev-tools-integration.mjs';
import baselineFeatures from './scripts/baseline-features-integration.mjs';
import { routing } from './src/config/routing.ts';

const fixtures = process.env.ASTRO_TEST_FIXTURES === '1';
export default defineConfig({
  output: 'static',
  ...routing,
  site: process.env.SITE_URL,
  outDir: fixtures ? './dist-fixtures' : './dist',
  cacheDir: fixtures ? './.astro-fixtures' : './.astro',
  integrations: [
    baselineFeatures(),
    devTools({ platform: 'static', fixtures }),
  ],
  devToolbar: { enabled: process.env.BASELINE_SOURCE_LOC === '1' },
  vite: { plugins: [tailwindcss()] },
});
