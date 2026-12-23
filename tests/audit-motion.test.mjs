import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DEFECT_KINDS,
  detectBlankStageHole,
  detectContinuousTextOverlap,
  detectDynamicSoftPhoto,
  detectHeroFoucFlash,
  detectReducedMotionStuck,
  detectSmoothScrollConflict,
  detectStickyDeadZone,
  detectTweenConflictSnap,
  evaluateMotionTelemetry,
  formatMotionReport,
  parseArgs,
} from '../scripts/audit-motion.mjs';
import { resolveFirstViewportHidden } from '../scripts/check-quality.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));

test('audit:motion CLI argument validation', () => {
  assert.throws(() => parseArgs(['--routes', '/']), /--base must be an http\(s\) origin/);
  assert.throws(() => parseArgs(['--base', 'http://127.0.0.1:4321']), /--routes needs/);
  assert.throws(() => parseArgs(['--base', 'http://127.0.0.1:4321', '--routes', 'about']), /must start with "\/"/);
  assert.throws(() => parseArgs(['--base', 'http://127.0.0.1:4321', '--routes', '/', '--widths', '120']), /--widths must be integers/);
  assert.throws(() => parseArgs(['--base', 'http://127.0.0.1:4321', '--routes', '/', '--bogus']), /Unknown flag/);

  const parsed = parseArgs(['--base', 'http://127.0.0.1:4321/', '--routes', '/,/about', '--widths', '1440,390', '--json', '--out', 'report.json']);
  assert.equal(parsed.base, 'http://127.0.0.1:4321');
  assert.deepEqual(parsed.routes, ['/', '/about']);
  assert.deepEqual(parsed.widths, [1440, 390]);
  assert.equal(parsed.json, true);
  assert.equal(parsed.out, 'report.json');
  assert.equal(parseArgs(['--help']).help, true);
});

test('1. hero-fouc-flash catches visible pre-mount elements that snap hidden or jump, and allows motion-prep', () => {
  const foucOpacity = detectHeroFoucFlash(
    [{ id: 'h1', sig: 'h1.hero', opacity: 1, top: 120 }],
    [{ id: 'h1', sig: 'h1.hero', opacity: 0.05, top: 120 }],
  );
  assert.equal(foucOpacity.length, 1);
  assert.equal(foucOpacity[0].kind, 'hero-fouc-flash');
  assert.match(foucOpacity[0].detail, /opacity snapped/);

  const foucJump = detectHeroFoucFlash(
    [{ id: 'h1', sig: 'h1.hero', opacity: 1, top: 120 }],
    [{ id: 'h1', sig: 'h1.hero', opacity: 1, top: 152 }],
  );
  assert.equal(foucJump.length, 1);
  assert.match(foucJump[0].detail, /jumped 32px/);

  // FOUC-free motion-prep: starts at opacity 0 before mount, so animating from 0 -> 1 never flags.
  const prepClean = detectHeroFoucFlash(
    [{ id: 'h1', sig: 'h1.hero', opacity: 0, top: 120 }],
    [{ id: 'h1', sig: 'h1.hero', opacity: 0.1, top: 145 }],
  );
  assert.deepEqual(prepClean, []);
});

test('2. tween-conflict-snap catches concurrent GSAP transform tweens and single-frame snaps under steady wheel', () => {
  const concurrent = detectTweenConflictSnap({
    activeTweens: [{ id: 'card', sig: 'article.card', transformTweenCount: 2, properties: ['y', 'scale'] }],
  });
  assert.equal(concurrent.length, 1);
  assert.equal(concurrent[0].kind, 'tween-conflict-snap');
  assert.equal(concurrent[0].cause, 'concurrent-gsap-transform-tweens');

  const ySnap = detectTweenConflictSnap({
    frameSamples: [{
      id: 'hero',
      sig: 'h1.hero',
      frames: [
        { t: 0, scrollY: 100, top: 200, scale: 1, fixedOrSticky: false, steady: true },
        { t: 16, scrollY: 112, top: 224, scale: 1, fixedOrSticky: false, steady: true },
      ],
    }],
  });
  assert.equal(ySnap.length, 1);
  assert.equal(ySnap[0].cause, 'single-frame-snap');
  assert.match(ySnap[0].detail, /\|Δy\|=36px/);

  const scaleSnap = detectTweenConflictSnap({
    frameSamples: [{
      id: 'media',
      sig: 'img.stage',
      frames: [
        { t: 0, scrollY: 100, top: 200, scale: 1, fixedOrSticky: true, steady: true },
        { t: 16, scrollY: 112, top: 200, scale: 1.09, fixedOrSticky: true, steady: true },
      ],
    }],
  });
  assert.equal(scaleSnap.length, 1);
  assert.match(scaleSnap[0].detail, /\|Δscale\|=0\.090/);

  // Smooth scrolling (viewport top shifts inversely with scrollY so docY is constant) never flags.
  const smooth = detectTweenConflictSnap({
    frameSamples: [{
      id: 'ok',
      sig: 'h2.title',
      frames: [
        { t: 0, scrollY: 100, top: 400, scale: 1, fixedOrSticky: false, steady: true },
        { t: 16, scrollY: 140, top: 360, scale: 1.01, fixedOrSticky: false, steady: true },
      ],
    }],
  });
  assert.deepEqual(smooth, []);
});

test('3. sticky-dead-zone flags > 0.8 * innerHeight of frozen wheel travel and passes active stages', () => {
  const frozen = detectStickyDeadZone([{
    sig: 'div.scene__stage',
    innerHeight: 900,
    samples: [
      { scrollY: 500, pinned: true, progress: 0.2, childStates: [{ x: 0, y: 0, scale: 1, opacity: 1 }] },
      { scrollY: 900, pinned: true, progress: 0.99, childStates: [{ x: 0, y: -40, scale: 1.05, opacity: 1 }] },
      { scrollY: 1200, pinned: true, progress: 0.992, childStates: [{ x: 0, y: -40, scale: 1.05, opacity: 1 }] },
      { scrollY: 1700, pinned: true, progress: 0.996, childStates: [{ x: 0, y: -40, scale: 1.05, opacity: 1 }] },
    ],
  }]);
  assert.equal(frozen.length, 1);
  assert.equal(frozen[0].kind, 'sticky-dead-zone');
  assert.equal(frozen[0].deadTravelPx, 800);

  const active = detectStickyDeadZone([{
    sig: 'div.scene__stage',
    innerHeight: 900,
    samples: Array.from({ length: 10 }, (_, idx) => ({
      scrollY: 500 + idx * 120,
      pinned: true,
      progress: idx * 0.1,
      childStates: [{ x: 0, y: -idx * 15, scale: 1 + idx * 0.01, opacity: 1 }],
    })),
  }]);
  assert.deepEqual(active, []);
});

test('4. continuous-text-overlap and blank-stage-hole catch mid-crossfade collisions and empty holes', () => {
  const overlap = detectContinuousTextOverlap([{
    stageSig: 'div.stage',
    steps: [{
      scrollY: 640,
      boxes: [
        { id: 1, sig: 'h2.plate-1', text: 'First Chapter', left: 100, top: 300, right: 420, bottom: 360, alpha: 0.65 },
        { id: 2, sig: 'h2.plate-2', text: 'Second Chapter', left: 110, top: 310, right: 430, bottom: 370, alpha: 0.55 },
      ],
    }],
  }]);
  assert.equal(overlap.length, 1);
  assert.equal(overlap[0].kind, 'continuous-text-overlap');

  // Clean sequential crossfade (one side < 0.45) passes.
  const cleanFade = detectContinuousTextOverlap([{
    stageSig: 'div.stage',
    steps: [{
      scrollY: 640,
      boxes: [
        { id: 1, sig: 'h2.plate-1', text: 'First Chapter', left: 100, top: 300, right: 420, bottom: 360, alpha: 0.85 },
        { id: 2, sig: 'h2.plate-2', text: 'Second Chapter', left: 110, top: 310, right: 430, bottom: 370, alpha: 0.2 },
      ],
    }],
  }]);
  assert.deepEqual(cleanFade, []);

  // Blank hole > 120px between visible slides flags.
  const hole = detectBlankStageHole([{
    stageSig: 'div.stage',
    steps: [
      { scrollY: 400, boxes: [{ id: 1, alpha: 1 }] },
      { scrollY: 520, boxes: [{ id: 1, alpha: 0.05 }, { id: 2, alpha: 0.04 }] },
      { scrollY: 600, boxes: [{ id: 1, alpha: 0 }, { id: 2, alpha: 0.08 }] },
      { scrollY: 700, boxes: [{ id: 1, alpha: 0 }, { id: 2, alpha: 0.1 }] },
      { scrollY: 760, boxes: [{ id: 2, alpha: 0.9 }] },
    ],
  }]);
  assert.equal(hole.length, 1);
  assert.equal(hole[0].kind, 'blank-stage-hole');
  assert.equal(hole[0].travelPx, 180);

  // Textless photo stage never falsely triggers blank-stage-hole.
  const textless = detectBlankStageHole([{
    stageSig: 'div.photo-stage',
    steps: [
      { scrollY: 400, boxes: [] },
      { scrollY: 700, boxes: [] },
    ],
  }]);
  assert.deepEqual(textless, []);
});

test('5. smooth-scroll-conflict catches scroll-behavior: smooth paired with Lenis or GSAP scrub', () => {
  assert.equal(detectSmoothScrollConflict({ htmlScrollBehavior: 'smooth', hasLenis: true }).length, 1);
  assert.equal(detectSmoothScrollConflict({ htmlScrollBehavior: 'smooth', hasGsapScrub: true }).length, 1);
  assert.deepEqual(detectSmoothScrollConflict({ htmlScrollBehavior: 'smooth', hasLenis: false, hasGsapScrub: false }), []);
  assert.deepEqual(detectSmoothScrollConflict({ htmlScrollBehavior: 'auto', hasLenis: true, hasGsapScrub: true }), []);
});

test('6. dynamic-soft-photo catches peak mid-scroll upscaling and skips vectors', () => {
  const soft = detectDynamicSoftPhoto([
    { sig: 'img.hero-photo', src: '/img/hero.jpg', naturalWidth: 800, peakWidth: 620, dpr: 2, activeTransform: true },
    { sig: 'img.mark', src: '/img/mark.svg', naturalWidth: 64, peakWidth: 400, dpr: 2 },
    { sig: 'img.crisp', src: '/img/crisp.webp', naturalWidth: 1600, peakWidth: 700, dpr: 2 },
  ]);
  assert.equal(soft.length, 1);
  assert.equal(soft[0].kind, 'dynamic-soft-photo');
  assert.equal(soft[0].renderedPx, 1240);
  assert.equal(soft[0].naturalWidth, 800);
});

test('7. reduced-motion-stuck catches hidden or clipped headings/media under reduced motion', () => {
  const stuck = detectReducedMotionStuck([
    { sig: 'h1.hero', tag: 'h1', opacity: 0.2, clipped: false },
    { sig: 'img.cover', tag: 'img', opacity: 1, clipped: true },
    { sig: 'h2.ok', tag: 'h2', opacity: 1, clipped: false },
  ]);
  assert.equal(stuck.length, 2);
  assert.ok(stuck.every((g) => g.kind === 'reduced-motion-stuck'));
});

test('evaluateMotionTelemetry aggregates all 7 defect classes and formats reports cleanly', () => {
  assert.equal(DEFECT_KINDS.length, 8);
  const glitches = evaluateMotionTelemetry({
    beforeMount: [{ id: 'h1', sig: 'h1', opacity: 1, top: 80 }],
    afterMount: [{ id: 'h1', sig: 'h1', opacity: 0, top: 80 }],
    smoothScroll: { htmlScrollBehavior: 'smooth', hasLenis: true },
    reducedMotionElements: [{ sig: 'h1', tag: 'h1', opacity: 0, clipped: false }],
  }, { route: '/work', width: 1440 });

  assert.deepEqual(
    glitches.map((g) => g.kind),
    ['hero-fouc-flash', 'smooth-scroll-conflict', 'reduced-motion-stuck'],
  );
  assert.ok(glitches.every((g) => g.route === '/work' && g.width === 1440));
  const text = formatMotionReport({ routes: ['/work'], widths: [1440], glitches });
  assert.match(text, /3 glitches/);
  assert.match(text, /\[hero-fouc-flash\] \/work @ 1440px/);
});

test('check-quality opening arrival settle waits 1200ms only when data-motion-ready is true', async () => {
  // 1. Authored motion page where hero settles cleanly within 1200ms -> passes.
  let reads = 0;
  let settledMs = 0;
  const settledOk = await resolveFirstViewportHidden(null, {
    readHidden: async () => (++reads === 1 ? [{ sig: 'h1.hero', cause: 'opacity 0.1' }] : []),
    isMotionReady: async () => true,
    settlePage: async (ms) => { settledMs = ms; },
  });
  assert.deepEqual(settledOk, { hidden: [], settledOpening: true });
  assert.equal(settledMs, 1200);

  // 2. Authored motion page where hero stays genuinely stuck invisible -> still fails.
  const stillStuck = await resolveFirstViewportHidden(null, {
    readHidden: async () => [{ sig: 'h1.hero', cause: 'opacity 0' }],
    isMotionReady: async () => true,
    settlePage: async () => {},
  });
  assert.equal(stillStuck.hidden.length, 1);
  assert.equal(stillStuck.settledOpening, true);

  // 3. Ordinary non-motion page -> fails immediately without waiting 1200ms.
  let waited = false;
  const nonMotion = await resolveFirstViewportHidden(null, {
    readHidden: async () => [{ sig: 'h1.hero', cause: 'opacity 0' }],
    isMotionReady: async () => false,
    settlePage: async () => { waited = true; },
  });
  assert.equal(nonMotion.hidden.length, 1);
  assert.equal(nonMotion.settledOpening, false);
  assert.equal(waited, false);
});

test('review-overlay Pause/Resume and speed hooks cover GSAP globalTimeline and Lenis smoothScroll', () => {
  const overlaySrc = fs.readFileSync(path.join(ROOT, 'scripts/lib/review-overlay.js'), 'utf8');
  assert.match(overlaySrc, /window\.__baselineMotion\?\.gsap\?\.globalTimeline/);
  assert.match(overlaySrc, /window\.gsap\?\.globalTimeline/);
  assert.match(overlaySrc, /window\.smoothScroll/);
  assert.match(overlaySrc, /lenis\.stop\(\)/);
  assert.match(overlaySrc, /window\.smoothScroll\?\.start\?\.\(\)/);
  assert.match(overlaySrc, /act === 'motion-speed'/);
  assert.match(overlaySrc, /tl\.timeScale\(next\)/);
});
