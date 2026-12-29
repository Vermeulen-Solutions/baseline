import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadOverlayBundle } from '../scripts/design-review.mjs';
import {
  DEFECT_KINDS,
  auditMotion,
  computeRafStats,
  detectAsymmetricColumnVoid,
  detectBlankStageHole,
  detectContinuousTextOverlap,
  detectDynamicSoftPhoto,
  detectFramePacingJank,
  detectGpuSurfaceBudget,
  detectHeroFoucFlash,
  detectInteractiveFilterStuck,
  detectPinnedStageClip,
  detectReducedMotionStuck,
  detectSingleBeatPin,
  detectSmoothScrollConflict,
  detectStickyDeadZone,
  detectStickyHeaderSlice,
  detectTransformDoubleOffset,
  detectTweenConflictSnap,
  detectZSandwichWordBisection,
  evaluateMotionTelemetry,
  formatMotionReport,
  heightForWidth,
  parseArgs,
  stageDeltaChanged,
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
  assert.equal(parsed.laptop, true);
  assert.equal(parsed.json, true);
  assert.equal(parsed.out, 'report.json');
  assert.equal(parseArgs(['--base', 'http://127.0.0.1:4321', '--routes', '/', '--no-laptop']).laptop, false);
  assert.equal(parseArgs(['--base', 'http://127.0.0.1:4321', '--routes', '/']).blankCheck, true);
  assert.equal(parseArgs(['--base', 'http://127.0.0.1:4321', '--routes', '/', '--no-blank-check']).blankCheck, false);
  assert.equal(parseArgs(['--base', 'http://127.0.0.1:4321', '--routes', '/', '--max-raf-p95', '42']).maxRafP95, 42);
  assert.throws(() => parseArgs(['--base', 'http://127.0.0.1:4321', '--routes', '/', '--max-raf-p95', '0']), /--max-raf-p95/);
  assert.equal(parseArgs(['--help']).help, true);

  assert.equal(heightForWidth(390), 844);
  assert.equal(heightForWidth(1280), 800);
  assert.equal(heightForWidth(1366), 768);
  assert.equal(heightForWidth(1440), 900);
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

  // GSAP ScrollTrigger pin: true engages (relative -> fixed) and releases (fixed -> relative)
  // smoothly at scrollY = 3737 without mixing viewport and document coordinates.
  const gsapPinSmooth = detectTweenConflictSnap({
    frameSamples: [{
      id: 'pinned',
      sig: 'h2#atlas-title',
      frames: [
        { t: 0, scrollY: 3725, top: 12, scale: 1, fixedOrSticky: false, sticky: false, steady: true },
        { t: 16, scrollY: 3745, top: 0, scale: 1, fixedOrSticky: true, sticky: false, steady: true },
        { t: 32, scrollY: 4630, top: 0, scale: 1, fixedOrSticky: true, sticky: false, steady: true },
        { t: 48, scrollY: 4650, top: -13, scale: 1, fixedOrSticky: false, sticky: false, steady: true },
      ],
    }],
  });
  assert.deepEqual(gsapPinSmooth, []);

  // A genuine visual snap during pin engage (viewport top jumps outside [min(0, -dScroll), max(0, -dScroll)]) still flags.
  const gsapPinSnap = detectTweenConflictSnap({
    frameSamples: [{
      id: 'pinned-jump',
      sig: 'h2#atlas-jump',
      frames: [
        { t: 0, scrollY: 3725, top: 12, scale: 1, fixedOrSticky: false, sticky: false, steady: true },
        { t: 16, scrollY: 3745, top: 68, scale: 1, fixedOrSticky: true, sticky: false, steady: true },
      ],
    }],
  });
  assert.equal(gsapPinSnap.length, 1);
  assert.equal(gsapPinSnap[0].cause, 'single-frame-snap');
  assert.match(gsapPinSnap[0].detail, /\|Δy\|=56px/);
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

  // Pure clip-path aperture wipe (no transform/opacity/progress delta) registers as real stage motion.
  const clipWipe = detectStickyDeadZone([{
    sig: 'div.aperture-stage',
    innerHeight: 900,
    samples: Array.from({ length: 10 }, (_, idx) => {
      const pct = 18 - idx * 2;
      return {
        scrollY: 600 + idx * 130,
        pinned: true,
        progress: null,
        childStates: [{ x: 0, y: 0, scale: 1, opacity: 1, clipPath: `inset(${pct}% ${pct}% ${pct}% ${pct}%)`, clipNums: [pct, pct, pct, pct] }],
      };
    }),
  }]);
  assert.deepEqual(clipWipe, []);

  // Pure DrawSVGPlugin stroke-dashoffset / stroke-dasharray stage registers as real stage motion.
  const svgDraw = detectStickyDeadZone([{
    sig: 'div.schematic-stage',
    innerHeight: 900,
    samples: Array.from({ length: 10 }, (_, idx) => ({
      scrollY: 600 + idx * 130,
      pinned: true,
      progress: null,
      childStates: [{ x: 0, y: 0, scale: 1, opacity: 1, dashOffset: 300 - idx * 30, dashNums: [idx * 30, 300] }],
    })),
  }]);
  assert.deepEqual(svgDraw, []);

  // Frozen clip-path (identical values across > 0.8 * innerHeight) still flags sticky-dead-zone.
  assert.equal(
    stageDeltaChanged(
      { childStates: [{ x: 0, y: 0, scale: 1, opacity: 1, clipPath: 'inset(14% 18%)', clipNums: [14, 18] }] },
      { childStates: [{ x: 0, y: 0, scale: 1, opacity: 1, clipPath: 'inset(14% 18%)', clipNums: [14, 18] }] },
    ),
    false,
  );

  // Linearly advancing ScrollTrigger.progress must NOT mask a visually frozen stage when childStates are motionless.
  const progressMaskedFrozen = detectStickyDeadZone([{
    sig: 'div.frozen-despite-progress',
    innerHeight: 900,
    samples: Array.from({ length: 8 }, (_, idx) => ({
      scrollY: 400 + idx * 140,
      pinned: true,
      progress: idx * 0.14,
      childStates: [{ x: 0, y: 0, scale: 1, opacity: 1 }],
    })),
  }]);
  assert.equal(progressMaskedFrozen.length, 1);
  assert.equal(progressMaskedFrozen[0].kind, 'sticky-dead-zone');

  // Active full-stage WebGL canvas or playing video registers as visual progress without false positives.
  const activeShaderStage = detectStickyDeadZone([{
    sig: 'div.shader-stage',
    innerHeight: 900,
    samples: Array.from({ length: 8 }, (_, idx) => ({
      scrollY: 400 + idx * 140,
      pinned: true,
      progress: idx * 0.14,
      childStates: [{ x: 0, y: 0, scale: 1, opacity: 1, mediaActive: true, scrollBucket: idx }],
    })),
  }]);
  assert.deepEqual(activeShaderStage, []);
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

test('4c & 4d. pinned-stage-clip and interactive-filter-stuck catch laptop-height pinned clipping and Flip + batch() invisible items', () => {
  // Persistent bottom clip on 1280x800 laptop viewport flags pinned-stage-clip.
  const laptopClip = detectPinnedStageClip([{
    stageSig: 'div.rack-stage',
    steps: Array.from({ length: 6 }, (_, i) => ({
      scrollY: 800 + i * 120,
      pinned: true,
      visibleTop: 68,
      visibleBottom: 800,
      clipped: [{ sig: 'a.rack-footer__link', text: 'Inspect all 4 dossiers', top: 786, bottom: 818, alpha: 1 }],
    })),
  }]);
  assert.equal(laptopClip.length, 1);
  assert.equal(laptopClip[0].kind, 'pinned-stage-clip');
  assert.equal(laptopClip[0].edge, 'bottom');
  assert.equal(laptopClip[0].clipPx, 18);

  // Brief 1-step entrance translation across the bottom edge (< 40% of pinned steps) never false-positives.
  const transient = detectPinnedStageClip([{
    stageSig: 'div.scene',
    steps: Array.from({ length: 8 }, (_, i) => ({
      scrollY: 600 + i * 100,
      pinned: true,
      visibleTop: 0,
      visibleBottom: 800,
      clipped: i === 0 ? [{ sig: 'p.caption', text: 'Entering plate', top: 780, bottom: 812, alpha: 0.8 }] : [],
    })),
  }]);
  assert.deepEqual(transient, []);

  // Pre-scroll Flip filter leaving a ScrollTrigger.batch() item at opacity 0 flags interactive-filter-stuck.
  const stuckFilter = detectInteractiveFilterStuck([
    {
      groupSig: 'div.filter-root',
      triggerSig: 'button.filter-btn',
      filterValue: 'lighting',
      items: [{ sig: 'article.archive-item', text: 'Linear Luminaire', opacity: 0, clipped: false }],
    },
    {
      groupSig: 'div.filter-root',
      triggerSig: 'button.filter-btn',
      filterValue: 'audio',
      items: [{ sig: 'article.archive-item', text: 'Reference Synth', opacity: 1, clipped: false }],
    },
  ]);
  assert.equal(stuckFilter.length, 1);
  assert.equal(stuckFilter[0].kind, 'interactive-filter-stuck');
  assert.equal(stuckFilter[0].trigger, 'lighting');
  assert.match(stuckFilter[0].detail, /1\/1 matched item\(s\) invisible/);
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

test('8. transform-percent-double-offset catches CSS translate(%) + GSAP yPercent/xPercent double-offset without false positives', () => {
  const glitches = detectTransformDoubleOffset([
    // Bug: CSS translateY(105%) cached as residual +88px while GSAP animated yPercent -> 0.
    {
      sig: 'span.hero-line',
      axis: 'y',
      usedPercent: true,
      authoredPixel: false,
      residualPx: 88,
      sizePx: 84,
      percentAtRest: 0,
    },
    // Bug on X axis: CSS translateX(-100%) cached as -240px while GSAP animated xPercent -> 0.
    {
      sig: 'div.drawer-plate',
      axis: 'x',
      usedPercent: true,
      authoredPixel: false,
      residualPx: -240,
      sizePx: 240,
      percentAtRest: 0,
    },
    // Clean: gsap.set + yPercent -> 0 has 0px residual.
    {
      sig: 'span.clean-line',
      axis: 'y',
      usedPercent: true,
      authoredPixel: false,
      residualPx: 0,
      sizePx: 84,
      percentAtRest: 0,
    },
    // Intentional centering: yPercent rests at -50, not 0.
    {
      sig: 'div.centered-badge',
      axis: 'y',
      usedPercent: true,
      authoredPixel: false,
      residualPx: -24,
      sizePx: 48,
      percentAtRest: -50,
    },
    // Intentional mixed pixel + percent tween (authoredPixel: true).
    {
      sig: 'div.mixed-tween',
      axis: 'y',
      usedPercent: true,
      authoredPixel: true,
      residualPx: 60,
      sizePx: 80,
      percentAtRest: 0,
    },
    // CSS centering with non-percent tween (usedPercent: false).
    {
      sig: 'div.opacity-only',
      axis: 'y',
      usedPercent: false,
      authoredPixel: false,
      residualPx: -40,
      sizePx: 80,
      percentAtRest: 0,
    },
  ]);

  assert.equal(glitches.length, 2);
  assert.deepEqual(glitches.map((g) => [g.kind, g.target, g.axis]), [
    ['transform-percent-double-offset', 'span.hero-line', 'y'],
    ['transform-percent-double-offset', 'div.drawer-plate', 'x'],
  ]);
  assert.match(glitches[0].detail, /yPercent settled at 0%/);
  assert.match(glitches[0].detail, /88px/);
});

test('evaluateMotionTelemetry aggregates all defect classes and formats reports cleanly', () => {
  assert.equal(DEFECT_KINDS.length, 18);
  assert.ok(DEFECT_KINDS.includes('blank-screen'));
  const glitches = evaluateMotionTelemetry({
    beforeMount: [{ id: 'h1', sig: 'h1', opacity: 1, top: 80 }],
    afterMount: [{ id: 'h1', sig: 'h1', opacity: 0, top: 80 }],
    blankScreens: [{ kind: 'blank-screen', stage: 'opening-0%', width: 1440, maxStdev: 0.2, meanLuma: 255, blank: true }],
    stickyStages: [
      {
        sig: 'div.z-stage',
        innerHeight: 900,
        stageWidth: 1440,
        pinTravelPx: 1620,
        samples: Array.from({ length: 5 }, (_, i) => ({
          scrollY: 900 + i * 180,
          pinned: true,
          childStates: [{ id: 'c-1', cx: 720, cy: 450 - i * 4, scale: 1, opacity: 1, areaShare: 0.3 }],
          zSandwich: {
            backCenter: { x: 720, y: 450 - i * 2 },
            subjectCenter: { x: 760, y: 460 - i * 4 },
            opaqueW: 180,
            opaqueH: 420,
            ...(i === 0
              ? { bisectedWords: [{ word: 'bronze', fragments: ['bro', 'e'], minFragmentLen: 1, struckCount: 2, wordLen: 6 }] }
              : {}),
          },
        })),
      },
    ],
    filterProbes: [{ groupSig: 'div.archive', filterValue: 'lighting', items: [{ sig: 'article.card', opacity: 0 }] }],
    smoothScroll: { htmlScrollBehavior: 'smooth', hasLenis: true },
    transformDoubleOffsets: [{ sig: 'span.line', axis: 'y', usedPercent: true, authoredPixel: false, residualPx: 72, sizePx: 68, percentAtRest: 0 }],
    reducedMotionElements: [{ sig: 'h1', tag: 'h1', opacity: 0, clipped: false }],
    headerSlices: [
      { scrollY: 2200, target: 'div.rack-stage', itemSig: 'h2.rack-title', text: 'Selected hardware', headerSig: 'header.site-header', slicePx: 24, cause: 'stage-release-slice' },
      { scrollY: 2260, target: 'div.rack-stage', itemSig: 'h2.rack-title', text: 'Selected hardware', headerSig: 'header.site-header', slicePx: 28, cause: 'stage-release-slice' },
    ],
    columnVoidStops: [
      { scrollY: 2700, containers: [{ sig: 'div.column-grid', voidSide: 'right', voidWidthShare: 0.59, sparseCoverage: 0.04, denseCoverage: 0.62, docTop: 2768, docBottom: 3260 }] },
      { scrollY: 2840, containers: [{ sig: 'div.column-grid', voidSide: 'right', voidWidthShare: 0.59, sparseCoverage: 0.0, denseCoverage: 0.54, docTop: 2908, docBottom: 3260 }] },
    ],
    gpu: { peakActiveWebglCanvases: 3, peakPlayingVideos: 1, peakConcurrentGpuPlates: 4, isSoftwareRenderer: false },
    rafDeltas: Array.from({ length: 20 }, (_, i) => (i >= 18 ? 64 : 16.7)),
  }, { route: '/work', width: 1440 });

  assert.deepEqual(
    glitches.map((g) => g.kind),
    [
      'hero-fouc-flash',
      'z-sandwich-word-bisection',
      'single-beat-pin',
      'blank-screen',
      'interactive-filter-stuck',
      'smooth-scroll-conflict',
      'transform-percent-double-offset',
      'reduced-motion-stuck',
      'sticky-header-slice',
      'asymmetric-column-void',
      'gpu-surface-budget',
      'frame-pacing-jank',
    ],
  );
  assert.ok(glitches.every((g) => g.route === '/work' && g.width === 1440));
  const text = formatMotionReport({ routes: ['/work'], widths: [1440], glitches });
  assert.match(text, /12 glitches/);
  assert.match(text, /\[hero-fouc-flash\] \/work @ 1440px/);
  assert.match(text, /\[z-sandwich-word-bisection\] \/work @ 1440px/);
  assert.match(text, /\[single-beat-pin\] \/work @ 1440px/);
  assert.match(text, /\[transform-percent-double-offset\] \/work @ 1440px/);
  assert.match(text, /\[sticky-header-slice\] \/work @ 1440px/);
  assert.match(text, /\[asymmetric-column-void\] \/work @ 1440px/);
  assert.match(text, /\[gpu-surface-budget\] \/work @ 1440px/);
  assert.match(text, /\[frame-pacing-jank\] \/work @ 1440px/);
});

test('9-12. sticky-header-slice, asymmetric-column-void, gpu-surface-budget, and hardware-gated frame-pacing-jank handle edge cases cleanly', () => {
  // sticky-header-slice requires >= 2 stops and ignores [data-z-sandwich] stages.
  assert.deepEqual(
    detectStickyHeaderSlice([
      { scrollY: 1800, target: 'div.stage', itemSig: 'h2', slicePx: 18 },
      { scrollY: 1840, target: 'div.z-stage', itemSig: 'h2', slicePx: 30, zSandwich: true },
      { scrollY: 1880, target: 'div.z-stage', itemSig: 'h2', slicePx: 32, zSandwich: true },
    ]),
    [],
  );

  // asymmetric-column-void skips narrow phone viewports, <55% minor sidebars, and short non-spanning bands.
  const voidStops = [
    { scrollY: 3000, containers: [{ sig: 'div.folio', voidSide: 'right', voidWidthShare: 0.58, sparseCoverage: 0.05, denseCoverage: 0.58, docTop: 3068, docBottom: 3500 }] },
    { scrollY: 3120, containers: [{ sig: 'div.folio', voidSide: 'right', voidWidthShare: 0.58, sparseCoverage: 0.0, denseCoverage: 0.48, docTop: 3188, docBottom: 3500 }] },
  ];
  assert.equal(detectAsymmetricColumnVoid(voidStops, { width: 1440, innerHeight: 900 }).length, 1);
  assert.deepEqual(detectAsymmetricColumnVoid(voidStops, { width: 390, innerHeight: 844 }), []);
  assert.deepEqual(
    detectAsymmetricColumnVoid([
      { scrollY: 1000, containers: [{ sig: 'div.sidebar-title', voidSide: 'left', voidWidthShare: 0.32, sparseCoverage: 0.05, denseCoverage: 0.75, docTop: 1000, docBottom: 1600 }] },
      { scrollY: 1140, containers: [{ sig: 'div.sidebar-title', voidSide: 'left', voidWidthShare: 0.32, sparseCoverage: 0.02, denseCoverage: 0.75, docTop: 1140, docBottom: 1600 }] },
    ], { width: 1440, innerHeight: 900 }),
    [],
  );

  // Duplicate seam candidates on a 3-column grid within a SINGLE stop must never self-accumulate to count >= 2,
  // distinct DOM containers sharing the generic `div.column-grid` signature must not merge into one run,
  // and an alternating zig-zag container (1 stop 'right' void then 1 stop 'left' void) must not merge opposite sides.
  assert.deepEqual(
    detectAsymmetricColumnVoid([
      {
        scrollY: 2000,
        containers: [
          { id: 'void-1', sig: 'div.column-grid', voidSide: 'right', voidWidthShare: 0.8, sparseCoverage: 0.04, denseCoverage: 0.65, docTop: 2000, docBottom: 2500 },
          { id: 'void-1', sig: 'div.column-grid', voidSide: 'right', voidWidthShare: 0.68, sparseCoverage: 0.04, denseCoverage: 0.65, docTop: 2000, docBottom: 2500 },
        ],
      },
      {
        scrollY: 2600,
        containers: [
          { id: 'void-2', sig: 'div.column-grid', voidSide: 'right', voidWidthShare: 0.62, sparseCoverage: 0.06, denseCoverage: 0.55, docTop: 2600, docBottom: 3100 },
        ],
      },
      {
        scrollY: 3200,
        containers: [
          { id: 'void-zigzag', sig: 'div.zigzag-grid', voidSide: 'right', voidWidthShare: 0.6, sparseCoverage: 0.04, denseCoverage: 0.6, docTop: 3200, docBottom: 3580 },
        ],
      },
      {
        scrollY: 3420,
        containers: [
          { id: 'void-zigzag', sig: 'div.zigzag-grid', voidSide: 'left', voidWidthShare: 0.6, sparseCoverage: 0.04, denseCoverage: 0.6, docTop: 3420, docBottom: 3800 },
        ],
      },
    ], { width: 1440, innerHeight: 900 }),
    [],
  );

  // gpu-surface-budget allows <= 2 WebGL + <= 1 video (<= 3 combined) and flags > 2 WebGL, > 2 video, or > 3 combined.
  assert.deepEqual(detectGpuSurfaceBudget({ peakActiveWebglCanvases: 2, peakPlayingVideos: 1, peakConcurrentGpuPlates: 3 }), []);
  assert.equal(detectGpuSurfaceBudget({ peakActiveWebglCanvases: 2, peakPlayingVideos: 2, peakConcurrentGpuPlates: 4 }).length, 1);

  // frame-pacing-jank gates out software WebGL renderers unless explicit --max-raf-p95 is provided.
  const stats = computeRafStats([...Array.from({ length: 18 }, () => 16.6), 58, 62]);
  assert.equal(stats.rafSamples, 20);
  assert.ok(stats.rafP95Ms >= 58);
  assert.deepEqual(detectFramePacingJank({ ...stats, isSoftwareRenderer: true }), []);
  assert.equal(detectFramePacingJank({ ...stats, isSoftwareRenderer: true }, { maxRafP95Ms: 45 }).length, 1);
  assert.equal(detectFramePacingJank({ ...stats, isSoftwareRenderer: false }).length, 1);
});

test('13-15. z-sandwich-word-bisection, single-beat-pin, and disallowed root data-audit-void-ok guard catch anti-patterns cleanly', () => {
  // 1. z-sandwich-word-bisection flags static/tiny-drift bisected words and allows counter-gliding X reveal.
  const staticBisected = detectZSandwichWordBisection([
    {
      sig: 'div.z-sandwich-stage',
      samples: [
        {
          scrollY: 900,
          pinned: true,
          zSandwich: {
            backCenter: { x: 720, y: 460 },
            subjectCenter: { x: 780, y: 490 },
            opaqueW: 164,
            opaqueH: 420,
            bisectedWords: [
              { word: 'mass', fragments: ['ass'], minFragmentLen: 3, struckCount: 1, wordLen: 4 },
              { word: 'bronze', fragments: ['bro', 'e'], minFragmentLen: 1, struckCount: 2, wordLen: 6 },
            ],
          },
        },
        {
          scrollY: 1600,
          pinned: true,
          zSandwich: {
            backCenter: { x: 720, y: 430 },
            subjectCenter: { x: 780, y: 425 },
            opaqueW: 170,
            opaqueH: 430,
          },
        },
      ],
    },
  ]);
  assert.equal(staticBisected.length, 1);
  assert.equal(staticBisected[0].kind, 'z-sandwich-word-bisection');
  assert.deepEqual(staticBisected[0].words, ['mass', 'bronze']);
  assert.match(staticBisected[0].detail, /"mass" -> "ass", "bronze" -> "bro"\+"e"/);

  const counterGliding = detectZSandwichWordBisection([
    {
      sig: 'div.z-sandwich-stage',
      samples: [
        {
          scrollY: 900,
          pinned: true,
          zSandwich: {
            backCenter: { x: 640, y: 460 },
            subjectCenter: { x: 820, y: 490 },
            opaqueW: 164,
            opaqueH: 420,
            bisectedWords: [{ word: 'mass', fragments: ['ass'], minFragmentLen: 3, struckCount: 1, wordLen: 4 }],
          },
        },
        {
          scrollY: 1800,
          pinned: true,
          zSandwich: {
            backCenter: { x: 830, y: 430 },
            subjectCenter: { x: 690, y: 425 },
            opaqueW: 170,
            opaqueH: 430,
          },
        },
      ],
    },
  ]);
  assert.deepEqual(counterGliding, [], 'counter-gliding X reveal >= max(48, opaqueW * 0.55) clears bisection');

  // 2. single-beat-pin flags tall pins (>= 1.45 * innerHeight) with tiny drift or micro-SVG strokes, and passes real multi-beat stages.
  const tinyDriftWithSmallSvg = detectSingleBeatPin([
    {
      sig: 'div.single-beat-stage',
      innerHeight: 900,
      stageWidth: 1440,
      pinTravelPx: 1350, // 250svh track (1.5 * innerHeight)
      samples: Array.from({ length: 8 }, (_, idx) => ({
        scrollY: 900 + idx * 190,
        pinned: true,
        childStates: [
          { id: 'subject', cx: 720, cy: 500 - idx * 9, scale: 0.96 + idx * 0.008, opacity: 1, areaShare: 0.28 },
          { id: 'corner-svg', cx: 980, cy: 760, scale: 1, opacity: 1, isSvg: true, areaShare: 0.035, dashOffset: 240 - idx * 30 },
        ],
      })),
    },
  ]);
  assert.equal(tinyDriftWithSmallSvg.length, 1);
  assert.equal(tinyDriftWithSmallSvg[0].kind, 'single-beat-pin');

  // Sequential beat caption crossfade (dOpacity = 1), counter-gliding X (dx = 0.19), clip-path wipe ('inset(18%)' -> 'none'), and short pins all pass!
  const cleanMultiBeatStages = detectSingleBeatPin([
    {
      sig: 'div.beat-caption-stage',
      innerHeight: 900,
      stageWidth: 1440,
      pinTravelPx: 1620,
      samples: Array.from({ length: 6 }, (_, idx) => ({
        scrollY: 900 + idx * 260,
        pinned: true,
        childStates: [{ id: 'cap-1', cx: 400, cy: 720, scale: 1, opacity: idx < 3 ? 1 : 0, areaShare: 0.08 }],
      })),
    },
    {
      sig: 'div.aperture-wipe-stage',
      innerHeight: 900,
      stageWidth: 1440,
      pinTravelPx: 1620,
      samples: Array.from({ length: 6 }, (_, idx) => ({
        scrollY: 900 + idx * 260,
        pinned: true,
        childStates: [
          {
            id: 'plate',
            cx: 720,
            cy: 450,
            scale: 1,
            opacity: 1,
            clipPath: idx < 4 ? `inset(${18 - idx * 4}% ${18 - idx * 4}% round 32px)` : 'none',
          },
        ],
      })),
    },
    {
      sig: 'div.short-handoff-pin',
      innerHeight: 900,
      stageWidth: 1440,
      pinTravelPx: 900, // 200svh (1.0 * innerHeight < 1.45 threshold)
      samples: Array.from({ length: 5 }, (_, idx) => ({
        scrollY: 900 + idx * 200,
        pinned: true,
        childStates: [{ id: 'plate', cx: 720, cy: 450 - idx * 6, scale: 1, opacity: 1 }],
      })),
    },
  ]);
  assert.deepEqual(cleanMultiBeatStages, []);

  // 3. Disallowed root data-audit-void-ok on html/body/main emits asymmetric-column-void even with 0 scroll stops.
  const rootExempt = detectAsymmetricColumnVoid([], {
    width: 1440,
    innerHeight: 900,
    disallowedVoidOkTargets: ['main'],
  });
  assert.equal(rootExempt.length, 1);
  assert.equal(rootExempt[0].kind, 'asymmetric-column-void');
  assert.equal(rootExempt[0].cause, 'disallowed-root-void-exemption');
  assert.equal(rootExempt[0].target, 'main');
  assert.deepEqual(
    detectAsymmetricColumnVoid([], { width: 390, innerHeight: 844, disallowedVoidOkTargets: ['main'] }),
    [],
  );
});

test('check-quality opening arrival settle waits 2200ms only when data-motion-ready is true', async () => {
  // 1. Authored motion page where theatrical 1.2s-1.8s hero settles cleanly within 2200ms -> passes.
  let reads = 0;
  let settledMs = 0;
  const settledOk = await resolveFirstViewportHidden(null, {
    readHidden: async () => (++reads === 1 ? [{ sig: 'h1.hero', cause: 'opacity 0.1' }] : []),
    isMotionReady: async () => true,
    settlePage: async (ms) => { settledMs = ms; },
  });
  assert.deepEqual(settledOk, { hidden: [], settledOpening: true });
  assert.equal(settledMs, 2200);

  // 2. Authored motion page where hero stays genuinely stuck invisible -> still fails.
  const stillStuck = await resolveFirstViewportHidden(null, {
    readHidden: async () => [{ sig: 'h1.hero', cause: 'opacity 0' }],
    isMotionReady: async () => true,
    settlePage: async () => {},
  });
  assert.equal(stillStuck.hidden.length, 1);
  assert.equal(stillStuck.settledOpening, true);

  // 3. Ordinary non-motion page -> fails immediately without waiting 2200ms.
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

test('review-overlay Pause/Resume, speed hooks, and live --motion-* Tuner controls wire GSAP and Lenis', () => {
  const overlaySrc = loadOverlayBundle();
  const overlayDomSrc = fs.readFileSync(path.join(ROOT, 'scripts/lib/review-overlay-dom.js'), 'utf8');
  assert.match(overlaySrc, /window\.__baselineMotion\?\.gsap\?\.globalTimeline/);
  assert.match(overlaySrc, /window\.gsap\?\.globalTimeline/);
  assert.match(overlaySrc, /window\.smoothScroll/);
  assert.match(overlaySrc, /lenis\.stop\(\)/);
  assert.match(overlaySrc, /window\.smoothScroll\?\.start\?\.\(\)/);
  assert.match(overlaySrc, /baseline:motion-pause/);
  assert.match(overlaySrc, /baseline:behaviours-refresh/);
  assert.match(overlaySrc, /act === 'motion-speed'/);
  assert.match(overlaySrc, /tl\.timeScale\(next\)/);
  assert.match(overlaySrc, /new CustomEvent\('baseline:tune'/);
  assert.match(overlayDomSrc, /--motion-scrub/);
  assert.match(overlayDomSrc, /--motion-parallax/);
  assert.match(overlayDomSrc, /--lenis-lerp/);
});

if (process.env.BASELINE_UI_BROWSER_TESTS === '1') {
  test('Chromium runtime: auditMotion exempts direct <img>, aria-hidden <ShaderSurface>, and section-scoped data-audit-void-ok while rejecting root <main data-audit-void-ok> and catching descendant voids', async () => {
    const svgUri =
      'data:image/svg+xml;utf8,' +
      encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="960" height="600"><rect width="960" height="600" fill="#2c241d"/></svg>');
    const html = `<!doctype html><html><head><meta charset="utf-8"><style>
      body { margin: 0; background: #121215; color: #f4f2ee; font-family: system-ui, sans-serif; }
      main { display: block; }
      .band { min-height: 620px; padding: 40px; box-sizing: border-box; }
      .diptych { display: grid; grid-template-columns: 4fr 8fr; gap: 24px; min-height: 580px; align-items: stretch; }
      .copy p { line-height: 1.6; margin: 0 0 18px; }
    </style></head><body><main data-audit-void-ok>
      <section class="band">
        <div id="diptych-direct-img" class="grid diptych">
          <div class="copy"><h1>Direct media plate</h1><p>${'Craft ledger passage. '.repeat(28)}</p></div>
          <img src="${svgUri}" alt="Plate" style="display:block;width:100%;height:560px;object-fit:cover;" />
        </div>
      </section>
      <section class="band">
        <div id="diptych-shader-aria" class="grid diptych">
          <div class="copy"><h2>Shader column plate</h2><p>${'Optical field study. '.repeat(28)}</p></div>
          <div class="shader-col"><div data-shader-surface style="position:relative;width:100%;height:560px;"><canvas aria-hidden="true" width="800" height="560" style="display:block;width:100%;height:560px;"></canvas></div></div>
        </div>
      </section>
      <section class="band" data-audit-void-ok>
        <div id="scoped-intentional-pause" class="grid diptych">
          <div class="copy"><h2>Scoped architectural pause</h2><p>${'Intentional section-level quiet space. '.repeat(28)}</p></div>
          <div class="empty-col"></div>
        </div>
      </section>
      <section class="band">
        <div id="broken-empty-void" class="grid diptych">
          <div class="copy"><h2>Unbalanced dead column</h2><p>${'Dense left rail beside dead right void. '.repeat(28)}</p></div>
          <div class="empty-col"></div>
        </div>
      </section>
    </main></body></html>`;

    const server = http.createServer((_req, res) => {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end(html);
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    try {
      const report = await auditMotion({
        base: `http://127.0.0.1:${port}`,
        routes: ['/'],
        widths: [1440],
        laptop: false,
        maxRafP95: null,
      });
      const voidHits = report.glitches.filter((g) => g.kind === 'asymmetric-column-void');
      assert.deepEqual(
        voidHits.map((g) => [g.target, g.cause || 'column-void']),
        [
          ['main', 'disallowed-root-void-exemption'],
          ['div#broken-empty-void.grid.diptych', 'column-void'],
        ],
        'root <main data-audit-void-ok> is flagged AND does not mask #broken-empty-void, while section-scoped data-audit-void-ok, direct <img>, and aria-hidden <ShaderSurface> pass',
      );
      assert.equal(report.glitches.some((g) => g.kind === 'blank-screen'), false, 'non-blank page produces zero blank-screen glitches');
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
}
