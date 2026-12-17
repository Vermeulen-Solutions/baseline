import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  DEFAULT_MAX_CROPS,
  DEFAULT_SELECTORS,
  DEFAULT_WIDTHS,
  buildComparisonReport,
  evaluateSectionMetrics,
  formatSummaryMarkdown,
  parseArgs,
  renderComparisonHtml,
  slugForElement,
  slugForRoute,
} from '../scripts/capture-sections.mjs';

test('parseArgs validates required options, defaults and bounds', () => {
  assert.throws(() => parseArgs(['--routes', '/']), /--base must be an http/);
  assert.throws(() => parseArgs(['--base', 'http://127.0.0.1:4321']), /--routes needs/);
  assert.throws(() => parseArgs(['--base', 'http://127.0.0.1:4321', '--routes', '/']), /--out/);
  assert.throws(() => parseArgs(['--base', 'http://127.0.0.1:4321', '--routes', 'about', '--out', 'tmp']), /must start with \//);
  assert.throws(() => parseArgs(['--base', 'http://127.0.0.1:4321', '--routes', '/', '--out', 'tmp', '--widths', '90']), /--widths/);
  assert.throws(() => parseArgs(['--base', 'http://127.0.0.1:4321', '--routes', '/', '--out', 'tmp', '--max-crops', '0']), /--max-crops/);
  assert.throws(() => parseArgs(['--bogus']), /Unknown option/);

  const parsed = parseArgs(['--base', 'http://127.0.0.1:4321/', '--routes', '/, /workshop/', '--out', '../crops']);
  assert.equal(parsed.base, 'http://127.0.0.1:4321');
  assert.deepEqual(parsed.routes, ['/', '/workshop/']);
  assert.deepEqual(parsed.widths, DEFAULT_WIDTHS);
  assert.deepEqual(parsed.selectors, DEFAULT_SELECTORS);
  assert.equal(parsed.maxCrops, DEFAULT_MAX_CROPS);
  assert.equal(parsed.motion, false);
});

test('slugForRoute and slugForElement emit deterministic filesystem-safe names', () => {
  assert.equal(slugForRoute('/'), 'home');
  assert.equal(slugForRoute('/workshop/tune-up/'), 'workshop_tune-up');
  assert.equal(slugForElement({ tag: 'header', id: '', className: 'site-header sticky', index: 1 }), '01-header-site-header');
  assert.equal(slugForElement({ tag: 'SECTION', id: 'featured-builds', className: 'py-[20px]', index: 4 }), '04-section-featured-builds');
  assert.equal(slugForElement({ tag: 'footer', index: 9 }).length <= 48, true);
});

test('evaluateSectionMetrics flags layout, header wrapping, tall headings, gaps, broken images and empty bands', () => {
  const cleanHeader = evaluateSectionMetrics({
    tag: 'header',
    box: { x: 0, y: 0, width: 1440, height: 72 },
    horizontalOverflowPx: 0,
    gapAbovePx: null,
    headingHeightPx: 0,
    imageFallbackCount: 0,
    headerRowCount: 1,
    textChars: 64,
    mediaCount: 1,
  });
  assert.deepEqual(cleanHeader.flags, []);

  const wrappedHeader = evaluateSectionMetrics({
    tag: 'header',
    box: { x: 0, y: 0, width: 390, height: 120 },
    horizontalOverflowPx: 8,
    gapAbovePx: null,
    headingHeightPx: 0,
    imageFallbackCount: 0,
    headerRowCount: 2,
    overlayOverlapCount: 0,
    textChars: 64,
    mediaCount: 0,
  });
  assert.deepEqual(wrappedHeader.flags, ['horizontal-overflow', 'wrapped-header']);

  const occludedHeader = evaluateSectionMetrics({
    tag: 'header',
    box: { x: 0, y: 0, width: 1280, height: 66 },
    horizontalOverflowPx: 0,
    gapAbovePx: null,
    headingHeightPx: 0,
    imageFallbackCount: 0,
    headerRowCount: 1,
    overlayOverlapCount: 2,
    textChars: 48,
    mediaCount: 0,
  });
  assert.deepEqual(occludedHeader.flags, ['overlay-occlusion']);

  const sectionNonHeader = evaluateSectionMetrics({
    tag: 'section',
    box: { x: 0, y: 66, width: 1280, height: 420 },
    horizontalOverflowPx: 0,
    gapAbovePx: 0,
    headingHeightPx: 48,
    imageFallbackCount: 0,
    headerRowCount: null,
    overlayOverlapCount: 1,
    textChars: 80,
    mediaCount: 1,
  });
  assert.deepEqual(sectionNonHeader.flags, []);

  const brokenHero = evaluateSectionMetrics({
    tag: 'section',
    box: { x: 0, y: 90, width: 1440, height: 720 },
    horizontalOverflowPx: 0,
    gapAbovePx: 220,
    headingHeightPx: 540,
    imageFallbackCount: 2,
    headerRowCount: null,
    textChars: 120,
    mediaCount: 2,
  });
  assert.deepEqual(brokenHero.flags, ['tall-heading', 'broken-image', 'large-gap-above']);

  const emptySection = evaluateSectionMetrics({
    tag: 'section',
    box: { x: 0, y: 900, width: 1440, height: 420 },
    horizontalOverflowPx: 0,
    gapAbovePx: 40,
    headingHeightPx: 0,
    imageFallbackCount: 0,
    headerRowCount: null,
    textChars: 8,
    mediaCount: 0,
  });
  assert.deepEqual(emptySection.flags, ['empty-band']);
});

test('formatSummaryMarkdown lists every crop and its flags clearly', () => {
  const md = formatSummaryMarkdown({
    base: 'http://127.0.0.1:4321',
    routes: ['/'],
    widths: [1440],
    crops: [{
      route: '/',
      width: 1440,
      label: '01-header-site-header',
      file: 'home-1440-01-header-site-header.png',
      box: { x: 0, y: 0, width: 1440, height: 72 },
      flags: ['wrapped-header'],
    }],
  });
  assert.match(md, /Captured crops: 1/);
  assert.match(md, /Flagged crops: 1/);
  assert.match(md, /wrapped-header/);
  assert.match(md, /home-1440-01-header-site-header\.png/);
});

test('parseArgs and buildComparisonReport generate self-contained Before/After HTML with change detection', () => {
  const compareOpts = parseArgs([
    '--compare', 'run/crops-before', 'run/crops-after',
    '--comments', 'run/audit/review-comments.json',
    '--title', 'Trial Compare',
    '--out', 'run/compare.html',
  ]);
  assert.deepEqual(compareOpts.compare, { before: 'run/crops-before', after: 'run/crops-after' });
  assert.equal(compareOpts.comments, 'run/audit/review-comments.json');
  assert.equal(compareOpts.title, 'Trial Compare');
  assert.equal(compareOpts.out, 'run/compare.html');
  assert.throws(() => parseArgs(['--compare', 'before', 'after']), /--out <file\.html> is required/);

  const dir = mkdtempSync(path.join(os.tmpdir(), 'capture-compare-'));
  try {
    const beforeDir = path.join(dir, 'crops-before');
    const afterDir = path.join(dir, 'crops-after');
    mkdirSync(beforeDir, { recursive: true });
    mkdirSync(afterDir, { recursive: true });

    writeFileSync(path.join(beforeDir, 'same.png'), Buffer.from('same-bytes'));
    writeFileSync(path.join(afterDir, 'same.png'), Buffer.from('same-bytes'));
    writeFileSync(path.join(beforeDir, 'hero.png'), Buffer.from('before-hero'));
    writeFileSync(path.join(afterDir, 'hero.png'), Buffer.from('after-hero-updated'));

    writeFileSync(path.join(beforeDir, 'manifest.json'), JSON.stringify({
      version: 1,
      routes: ['/'],
      widths: [1440],
      crops: [
        { route: '/', width: 1440, label: '01-header', file: 'same.png', box: { x: 0, y: 0, width: 1440, height: 66 }, flags: [] },
        { route: '/', width: 1440, label: '02-hero', file: 'hero.png', box: { x: 0, y: 66, width: 1312, height: 600 }, flags: ['broken-image'] },
      ],
    }));
    writeFileSync(path.join(afterDir, 'manifest.json'), JSON.stringify({
      version: 1,
      routes: ['/'],
      widths: [1440],
      crops: [
        { route: '/', width: 1440, label: '01-header', file: 'same.png', box: { x: 0, y: 0, width: 1440, height: 66 }, flags: [] },
        { route: '/', width: 1440, label: '02-hero', file: 'hero.png', box: { x: 0, y: 66, width: 1312, height: 440 }, flags: [] },
      ],
    }));
    const storePath = path.join(dir, 'review-comments.json');
    writeFileSync(storePath, JSON.stringify({
      mark: 8.5,
      direction: 'approve',
      sendNote: 'Verified <clean>',
      comments: [{ id: 'c-1', status: 'resolved', kind: 'copy', tags: [], text: 'Shorten heading', replies: [{ author: 'agent', text: 'Done' }] }],
    }));

    const outFile = path.join(dir, 'compare.html');
    const summary = buildComparisonReport({ beforeDir, afterDir, outFile, commentsPath: storePath, title: 'Phase A Compare' });
    assert.equal(summary.totalPairs, 2);
    assert.equal(summary.changedCount, 1);
    assert.equal(summary.beforeFlagged, 1);
    assert.equal(summary.afterFlagged, 0);

    const html = readFileSync(outFile, 'utf8');
    assert.match(html, /Phase A Compare/);
    assert.match(html, /crops-before\/hero\.png/);
    assert.match(html, /crops-after\/hero\.png/);
    assert.match(html, /Verified &lt;clean&gt;/);
    assert.match(html, /id="changed-only"/);
    assert.match(html, /data-view-mode="flip"/);
    assert.match(html, /id="zoom-dialog"/);
    assert.equal(typeof renderComparisonHtml, 'function');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
