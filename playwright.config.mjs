import { defineConfig } from '@playwright/test';
import { existsSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import path from 'node:path';
import { visualContract as contract } from './tests/visual/contract.mjs';

const updating = process.env.VISUAL_UPDATE === '1';
if (process.argv.some(arg => arg.startsWith('--update-snapshots')) && !updating) throw new Error('Use npm run test:visual -- --update; raw snapshot update flags are forbidden');
if (process.env.CI || process.env.GITHUB_ACTIONS === 'true') throw new Error('Visual tests are local-only; never run them in GitHub Actions');
// Fonts rasterize differently per operating system, so each one compares against its own reviewed references.
const references = path.resolve('tests/visual/baselines', process.platform);
if (!updating && !existsSync(path.join(references, 'manifest.json'))) throw new Error(`No visual references for ${process.platform} yet (tests/visual/baselines/${process.platform}/). Record them once on this machine with npm run test:visual:update, review the images, then commit the folder with its manifest.json`);
if (updating && process.env.CI) throw new Error('CI cannot update visual baselines');
if (process.versions.node !== contract.node) throw new Error(`Visual renderer requires Node ${contract.node}; observed ${process.versions.node}`);

export default defineConfig({
  testDir: './tests/visual', testMatch: '**/*.spec.mjs',
  globalSetup: './tests/visual/setup.mjs',
  fullyParallel: false, workers: updating ? 1 : Math.min(2, Math.max(1, Math.floor(availableParallelism() / 2))), retries: 0,
  // One pass took 12.6 minutes on a shared Windows machine in December 2026 (about three of setup, three
  // for the gallery typecheck), past the old ten-minute limit. Each test keeps its own limit, so the global
  // one only stops a run that is slow overall; scripts/test-visual.mjs passes the same budget per repeat.
  timeout: 45000, globalTimeout: 1800000, maxFailures: 3,
  forbidOnly: !!process.env.CI,
  // 'changed' writes missing goldens and rewrites only mismatching ones, so passing goldens keep their bytes.
  updateSnapshots: updating ? 'changed' : 'none',
  snapshotPathTemplate: '{testDir}/baselines/{platform}/{projectName}/{arg}{ext}',
  outputDir: '.emdash/visual/results',
  reporter: [['list'], ['html', { outputFolder: '.emdash/visual/report', open: 'never' }], ['json', { outputFile: '.emdash/visual/results.json' }]],
  expect: { timeout: 5000, toHaveScreenshot: { ...contract.comparison, stylePath: path.resolve('tests/visual/capture.css') }, toMatchSnapshot: { threshold: contract.comparison.threshold, maxDiffPixels: 0 } },
  use: { browserName: 'chromium', channel: 'chromium', headless: true,
    locale: contract.locale, timezoneId: contract.timezoneId, colorScheme: contract.colorScheme,
    deviceScaleFactor: contract.deviceScaleFactor, reducedMotion: 'reduce',
    serviceWorkers: 'block', trace: 'retain-on-failure', screenshot: 'only-on-failure',
  },
  projects: contract.viewports.map(viewport => ({ name: `chromium-${viewport.width}`, use: { viewport } })),
});
