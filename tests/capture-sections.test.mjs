import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_MAX_CROPS,
  DEFAULT_SELECTORS,
  DEFAULT_WIDTHS,
  evaluateSectionMetrics,
  formatSummaryMarkdown,
  parseArgs,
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
