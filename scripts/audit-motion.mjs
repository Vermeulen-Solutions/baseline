#!/usr/bin/env node
/**
 * Deterministic motion glitch auditor (npm run audit:motion).
 *
 * Drives Chromium with real mouse wheel scroll profiles (slow scrub, normal wheel notches,
 * fast flick + reversal) while collecting a 60Hz requestAnimationFrame telemetry buffer,
 * plus a prefers-reduced-motion: reduce pass.
 *
 * Usage:
 *   npm run audit:motion -- --base http://127.0.0.1:4321 --routes /,/about [--widths 1440,390] [--json] [--out report.json]
 *
 * Exit codes:
 *   0 = zero blocking glitches
 *   2 = one or more glitches detected
 *   1 = usage or runtime error
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { msysToNative, reachableBase, restoreGitBashRoute } from './capture-routes.mjs';

export const DEFAULT_WIDTHS = Object.freeze([1440, 390]);

export const DEFECT_KINDS = Object.freeze([
  'hero-fouc-flash',
  'tween-conflict-snap',
  'sticky-dead-zone',
  'continuous-text-overlap',
  'blank-stage-hole',
  'smooth-scroll-conflict',
  'dynamic-soft-photo',
  'reduced-motion-stuck',
]);

export function parseArgs(argv) {
  const out = {
    base: null,
    routes: [],
    widths: [...DEFAULT_WIDTHS],
    json: false,
    out: null,
    help: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i];
    const value = () => {
      const next = argv[++i];
      if (next === undefined || next.startsWith('--')) throw new Error(`Missing value for ${flag}`);
      return next;
    };
    if (flag === '--help' || flag === '-h') out.help = true;
    else if (flag === '--base') out.base = value().replace(/\/+$/, '');
    else if (flag === '--routes') out.routes.push(...value().split(',').map((r) => restoreGitBashRoute(r.trim())).filter(Boolean));
    else if (flag === '--widths') out.widths = value().split(',').map((n) => Number(n.trim()));
    else if (flag === '--json') out.json = true;
    else if (flag === '--out') out.out = msysToNative(value());
    else throw new Error(`Unknown flag: ${flag}`);
  }
  if (out.help) return out;
  if (!out.base || !/^https?:\/\//.test(out.base)) {
    throw new Error('--base must be an http(s) origin, for example http://127.0.0.1:4321');
  }
  if (!out.routes.length) {
    throw new Error('--routes needs a comma-separated list such as /,/about');
  }
  for (const route of out.routes) {
    if (/^[A-Za-z]:[\\/]/.test(route)) {
      throw new Error(`Route "${route}" looks like a Windows path: Git Bash converted it. Re-run with MSYS_NO_PATHCONV=1.`);
    }
    if (!route.startsWith('/')) {
      throw new Error(`Route "${route}" must start with "/"`);
    }
  }
  if (!out.widths.length || out.widths.some((w) => !Number.isInteger(w) || w < 280 || w > 3840)) {
    throw new Error('--widths must be integers between 280 and 3840');
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// Pure deterministic defect rules (unit-testable without Chromium).

/**
 * 1. hero-fouc-flash:
 * Above-the-fold heading/media paints visibly pre-module (opacity >= 0.5) and then snaps
 * to opacity < 0.25 or jumps |Δy| > 16px right after data-motion-ready mounts.
 */
export function detectHeroFoucFlash(beforeSamples = [], afterSamples = [], { opacityDrop = 0.25, jumpPx = 16, minVisibleOpacity = 0.5 } = {}) {
  const beforeMap = new Map();
  for (const sample of beforeSamples) {
    if (!sample || typeof sample.id !== 'string') continue;
    if (!beforeMap.has(sample.id)) beforeMap.set(sample.id, sample);
  }
  const seen = new Set();
  const issues = [];
  for (const after of afterSamples) {
    if (!after || typeof after.id !== 'string' || seen.has(after.id)) continue;
    const before = beforeMap.get(after.id);
    if (!before) continue;
    const beforeOpacity = Number(before.opacity ?? 1);
    if (beforeOpacity < minVisibleOpacity) continue;
    const afterOpacity = Number(after.opacity ?? 1);
    const dy = Number.isFinite(before.top) && Number.isFinite(after.top) ? Math.abs(after.top - before.top) : 0;
    const dropped = afterOpacity < opacityDrop;
    const jumped = dy > jumpPx;
    if (dropped || jumped) {
      seen.add(after.id);
      const reasons = [];
      if (dropped) reasons.push(`opacity snapped ${beforeOpacity.toFixed(2)} -> ${afterOpacity.toFixed(2)}`);
      if (jumped) reasons.push(`jumped ${Math.round(dy)}px vertically`);
      issues.push({
        kind: 'hero-fouc-flash',
        target: after.sig || before.sig || after.id,
        detail: `Painted visibly before motion mount then ${reasons.join(' and ')} after data-motion-ready`,
      });
    }
  }
  return issues;
}

/**
 * 2. tween-conflict-snap:
 * Concurrent GSAP tweens targeting transform on the same DOM element, OR single-frame
 * bounding-box snap (|Δy| > 24px or |Δscale| > 0.05 in one frame under steady wheel input).
 */
export function detectTweenConflictSnap({ activeTweens = [], frameSamples = [] } = {}, { snapDyPx = 24, snapDScale = 0.05, maxFrameDtMs = 50 } = {}) {
  const issues = [];
  const seenTween = new Set();
  for (const entry of activeTweens) {
    if (!entry || !(entry.transformTweenCount >= 2)) continue;
    const target = entry.sig || entry.id || 'element';
    if (seenTween.has(target)) continue;
    seenTween.add(target);
    const props = Array.isArray(entry.properties) && entry.properties.length ? ` (${entry.properties.join(', ')})` : '';
    issues.push({
      kind: 'tween-conflict-snap',
      target,
      cause: 'concurrent-gsap-transform-tweens',
      detail: `${entry.transformTweenCount} concurrent GSAP tweens animating transform on the same element${props}`,
    });
  }

  const seenSnap = new Set();
  for (const track of frameSamples) {
    if (!track || !Array.isArray(track.frames) || track.frames.length < 2) continue;
    const target = track.sig || track.id || 'element';
    if (seenSnap.has(target)) continue;
    for (let i = 1; i < track.frames.length; i += 1) {
      const prev = track.frames[i - 1];
      const curr = track.frames[i];
      if (!prev || !curr) continue;
      if (prev.steady === false || curr.steady === false) continue;
      if (Number.isFinite(prev.t) && Number.isFinite(curr.t)) {
        const dt = curr.t - prev.t;
        if (dt <= 0 || dt > maxFrameDtMs) continue;
      }
      const prevDocY = prev.fixedOrSticky ? prev.top : (prev.top + (prev.scrollY ?? 0));
      const currDocY = curr.fixedOrSticky ? curr.top : (curr.top + (curr.scrollY ?? 0));
      const dy = Number.isFinite(prevDocY) && Number.isFinite(currDocY) ? Math.abs(currDocY - prevDocY) : 0;
      const dScale = Number.isFinite(prev.scale) && Number.isFinite(curr.scale) ? Math.abs(curr.scale - prev.scale) : 0;
      if (dy > snapDyPx || dScale > snapDScale) {
        seenSnap.add(target);
        const reasons = [];
        if (dy > snapDyPx) reasons.push(`|Δy|=${Math.round(dy)}px`);
        if (dScale > snapDScale) reasons.push(`|Δscale|=${dScale.toFixed(3)}`);
        issues.push({
          kind: 'tween-conflict-snap',
          target,
          cause: 'single-frame-snap',
          detail: `Single-frame snap under steady wheel input (${reasons.join(', ')})`,
        });
        break;
      }
    }
  }
  return issues;
}

function stageDeltaChanged(a, b, minChangePct) {
  if (Number.isFinite(a.progress) && Number.isFinite(b.progress)) {
    if (Math.abs(b.progress - a.progress) >= minChangePct) return true;
  }
  const kidsA = Array.isArray(a.childStates) ? a.childStates : [];
  const kidsB = Array.isArray(b.childStates) ? b.childStates : [];
  if (kidsA.length !== kidsB.length) return true;
  for (let i = 0; i < kidsA.length; i += 1) {
    const ca = kidsA[i];
    const cb = kidsB[i];
    if (!ca || !cb) continue;
    if (Math.abs((cb.opacity ?? 1) - (ca.opacity ?? 1)) >= minChangePct) return true;
    if (Math.abs((cb.scale ?? 1) - (ca.scale ?? 1)) >= minChangePct) return true;
    if (Math.abs((cb.x ?? 0) - (ca.x ?? 0)) >= 2 || Math.abs((cb.y ?? 0) - (ca.y ?? 0)) >= 2) return true;
  }
  if (a.transformSignature !== undefined && b.transformSignature !== undefined && a.transformSignature !== b.transformSignature) {
    // Only treat signature difference as change when childStates were not supplied.
    if (!kidsA.length && !kidsB.length) return true;
  }
  return false;
}

/**
 * 3. sticky-dead-zone:
 * Sticky/pinned stage where > 0.8 * innerHeight of continuous wheel travel produces
 * < 1% visual/transform/progress change.
 */
export function detectStickyDeadZone(stages = [], { minDeadRatio = 0.8, minChangePct = 0.01 } = {}) {
  const issues = [];
  for (const stage of stages) {
    if (!stage || !Array.isArray(stage.samples) || stage.samples.length < 2) continue;
    const innerHeight = Number(stage.innerHeight || 900);
    const thresholdPx = innerHeight * minDeadRatio;
    const pinnedSamples = stage.samples.filter((s) => s && s.pinned !== false && Number.isFinite(s.scrollY));
    if (pinnedSamples.length < 2) continue;

    let anchor = pinnedSamples[0];
    let maxDeadTravel = 0;
    let maxRange = null;

    for (let i = 1; i < pinnedSamples.length; i += 1) {
      const sample = pinnedSamples[i];
      if (stageDeltaChanged(anchor, sample, minChangePct)) {
        anchor = sample;
      } else {
        const travel = Math.abs(sample.scrollY - anchor.scrollY);
        if (travel > maxDeadTravel) {
          maxDeadTravel = travel;
          maxRange = [Math.round(anchor.scrollY), Math.round(sample.scrollY)];
        }
      }
    }

    if (maxDeadTravel > thresholdPx) {
      issues.push({
        kind: 'sticky-dead-zone',
        target: stage.sig || 'sticky-stage',
        deadTravelPx: Math.round(maxDeadTravel),
        thresholdPx: Math.round(thresholdPx),
        detail: `Sticky stage stayed within <${Math.round(minChangePct * 100)}% change across ${Math.round(maxDeadTravel)}px of wheel travel (limit ${Math.round(thresholdPx)}px${maxRange ? `, scrollY ${maxRange[0]}..${maxRange[1]}` : ''})`,
      });
    }
  }
  return issues;
}

/**
 * 4a. continuous-text-overlap:
 * Samples visible text boxes across wheel increments through pinned/sticky tracks and flags
 * mid-crossfade overlaps where alphaA >= 0.45 && alphaB >= 0.45.
 */
export function detectContinuousTextOverlap(stageSnapshots = [], { minAlpha = 0.45, minOverlapPx = 4 } = {}) {
  const issues = [];
  const seen = new Set();
  for (const stage of stageSnapshots) {
    if (!stage || !Array.isArray(stage.steps)) continue;
    const stageSig = stage.stageSig || stage.sig || 'sticky-stage';
    for (const step of stage.steps) {
      const boxes = Array.isArray(step?.boxes) ? step.boxes : [];
      for (let i = 0; i < boxes.length; i += 1) {
        const a = boxes[i];
        if (!a || Number(a.alpha ?? 0) < minAlpha) continue;
        for (let j = i + 1; j < boxes.length; j += 1) {
          const b = boxes[j];
          if (!b || Number(b.alpha ?? 0) < minAlpha) continue;
          if (a.id !== undefined && b.id !== undefined && a.id === b.id) continue;
          const overlapW = Math.min(a.right, b.right) - Math.max(a.left, b.left);
          const overlapH = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
          if (overlapW >= minOverlapPx && overlapH >= minOverlapPx) {
            const pairKey = [a.sig || a.text || a.id, b.sig || b.text || b.id].sort().join('\0');
            const dedupeKey = `${stageSig}\0${pairKey}`;
            if (seen.has(dedupeKey)) continue;
            seen.add(dedupeKey);
            const labelA = (a.text || a.sig || 'text A').slice(0, 32);
            const labelB = (b.text || b.sig || 'text B').slice(0, 32);
            issues.push({
              kind: 'continuous-text-overlap',
              target: stageSig,
              scrollY: Math.round(step.scrollY ?? 0),
              detail: `Mid-crossfade text overlap at scrollY=${Math.round(step.scrollY ?? 0)}px: "${labelA}" (alpha ${Number(a.alpha).toFixed(2)}) overlaps "${labelB}" (alpha ${Number(b.alpha).toFixed(2)}) by ${Math.round(overlapW)}x${Math.round(overlapH)}px`,
            });
          }
        }
      }
    }
  }
  return issues;
}

/**
 * 4b. blank-stage-hole:
 * Flags empty holes in pinned/sticky tracks where all stage text drops below alpha < 0.15
 * for > 120px of continuous wheel travel (only on stages that display text at some point).
 */
export function detectBlankStageHole(stageSnapshots = [], { maxAlpha = 0.15, minHoleTravelPx = 120, visibleAlpha = 0.45 } = {}) {
  const issues = [];
  for (const stage of stageSnapshots) {
    if (!stage || !Array.isArray(stage.steps) || stage.steps.length < 2) continue;
    const stageSig = stage.stageSig || stage.sig || 'sticky-stage';
    const steps = stage.steps.filter((s) => s && Number.isFinite(s.scrollY));
    const maxAlphaOf = (step) => (Array.isArray(step.boxes) ? step.boxes : []).reduce((m, b) => Math.max(m, Number(b?.alpha ?? 0)), 0);

    // Only audit stages that actually contain visible text during the track.
    const firstVisibleIdx = steps.findIndex((s) => maxAlphaOf(s) >= visibleAlpha);
    if (firstVisibleIdx === -1) continue;

    let holeStart = null;
    let worstTravel = 0;
    let worstRange = null;

    for (let i = firstVisibleIdx; i < steps.length; i += 1) {
      const step = steps[i];
      const peak = maxAlphaOf(step);
      if (peak < maxAlpha) {
        if (holeStart === null) holeStart = step.scrollY;
        const travel = Math.abs(step.scrollY - holeStart);
        if (travel > worstTravel) {
          worstTravel = travel;
          worstRange = [Math.round(holeStart), Math.round(step.scrollY)];
        }
      } else {
        holeStart = null;
      }
    }

    if (worstTravel > minHoleTravelPx) {
      issues.push({
        kind: 'blank-stage-hole',
        target: stageSig,
        travelPx: Math.round(worstTravel),
        detail: `All stage text dropped below alpha ${maxAlpha} for ${Math.round(worstTravel)}px of wheel travel (limit ${minHoleTravelPx}px${worstRange ? `, scrollY ${worstRange[0]}..${worstRange[1]}` : ''})`,
      });
    }
  }
  return issues;
}

/**
 * 5. smooth-scroll-conflict:
 * CSS scroll-behavior: smooth on <html> (or <body>) while GSAP ScrollTrigger scrub or Lenis (html.lenis) is active.
 */
export function detectSmoothScrollConflict({ htmlScrollBehavior = 'auto', bodyScrollBehavior = 'auto', hasLenis = false, hasGsapScrub = false } = {}) {
  const hasSmoothCss = htmlScrollBehavior === 'smooth' || bodyScrollBehavior === 'smooth';
  if (!hasSmoothCss || (!hasLenis && !hasGsapScrub)) return [];
  const drivers = [];
  if (hasLenis) drivers.push('Lenis (html.lenis)');
  if (hasGsapScrub) drivers.push('GSAP ScrollTrigger scrub');
  return [{
    kind: 'smooth-scroll-conflict',
    target: htmlScrollBehavior === 'smooth' ? 'html' : 'body',
    detail: `scroll-behavior: smooth conflicts with active ${drivers.join(' and ')}`,
  }];
}

/**
 * 6. dynamic-soft-photo:
 * Checks peak mid-scroll rect.width * devicePixelRatio against img.naturalWidth
 * to catch blurry mid-animation upscaling on active transforms.
 */
export function detectDynamicSoftPhoto(imagePeaks = [], { minUpscaleRatio = 1.15, minRenderedPx = 160 } = {}) {
  const issues = [];
  const seen = new Set();
  for (const img of imagePeaks) {
    if (!img || img.isVector) continue;
    const src = String(img.src || '');
    if (/\.svg(?:[?#]|$)/i.test(src) || /^data:image\/svg\+xml/i.test(src)) continue;
    const naturalWidth = Number(img.naturalWidth || 0);
    const peakWidth = Number(img.peakWidth || 0);
    const dpr = Number(img.dpr || 1);
    if (naturalWidth <= 0 || peakWidth < minRenderedPx) continue;
    const renderedPx = peakWidth * dpr;
    const ratio = renderedPx / naturalWidth;
    if (ratio > minUpscaleRatio) {
      const target = img.sig || src || 'img';
      if (seen.has(target)) continue;
      seen.add(target);
      issues.push({
        kind: 'dynamic-soft-photo',
        target,
        renderedPx: Math.round(renderedPx),
        naturalWidth: Math.round(naturalWidth),
        ratio: Number(ratio.toFixed(2)),
        detail: `Peak mid-scroll width ${Math.round(renderedPx)}px (${Math.round(peakWidth)}px @ ${dpr}x) exceeds naturalWidth ${Math.round(naturalWidth)}px (${ratio.toFixed(2)}x)${img.activeTransform ? ' during active transform' : ''}`,
      });
    }
  }
  return issues;
}

/**
 * 7. reduced-motion-stuck:
 * Under prefers-reduced-motion: reduce, confirms primary headings and media settle cleanly visible
 * (opacity >= 0.9, not clipped shut).
 */
export function detectReducedMotionStuck(elements = [], { minOpacity = 0.9 } = {}) {
  const issues = [];
  const seen = new Set();
  for (const el of elements) {
    if (!el) continue;
    if (el.display === 'none' || el.visibility === 'hidden') continue;
    const opacity = Number(el.opacity ?? 1);
    const clipped = Boolean(el.clipped);
    if (opacity < minOpacity || clipped) {
      const target = el.sig || el.tag || 'element';
      if (seen.has(target)) continue;
      seen.add(target);
      const cause = clipped ? 'clipped shut by clip-path' : `stuck at opacity ${opacity.toFixed(2)} (< ${minOpacity})`;
      issues.push({
        kind: 'reduced-motion-stuck',
        target,
        detail: `Under prefers-reduced-motion: reduce, ${target} failed to settle visible (${cause})`,
      });
    }
  }
  return issues;
}

export function evaluateMotionTelemetry(telemetry = {}, { route = '/', width = 1440 } = {}) {
  const raw = [
    ...detectHeroFoucFlash(telemetry.beforeMount, telemetry.afterMount),
    ...detectTweenConflictSnap({ activeTweens: telemetry.activeTweens, frameSamples: telemetry.frameSamples }),
    ...detectStickyDeadZone(telemetry.stickyStages),
    ...detectContinuousTextOverlap(telemetry.stageSnapshots),
    ...detectBlankStageHole(telemetry.stageSnapshots),
    ...detectSmoothScrollConflict(telemetry.smoothScroll),
    ...detectDynamicSoftPhoto(telemetry.imagePeaks),
    ...detectReducedMotionStuck(telemetry.reducedMotionElements),
  ];
  return raw.map((glitch) => ({ ...glitch, route, width }));
}

export function formatMotionReport(report) {
  const lines = [];
  lines.push(`Motion audit: ${report.routes.length} route${report.routes.length === 1 ? '' : 's'} x ${report.widths.length} width${report.widths.length === 1 ? '' : 's'}, ${report.glitches.length} glitch${report.glitches.length === 1 ? '' : 'es'}.`);
  for (const g of report.glitches) {
    lines.push(`  [${g.kind}] ${g.route} @ ${g.width}px (${g.target}): ${g.detail}`);
  }
  return lines.join('\n');
}

// ---------------------------------------------------------------------------------------------
// Browser telemetry harness (runs in Chromium via Playwright).

function installMotionCollector() {
  const sig = (el) => {
    if (!el || el.nodeType !== 1) return 'node';
    const id = el.id ? `#${el.id}` : '';
    const cls = el.classList?.length ? `.${[...el.classList].slice(0, 2).join('.')}` : '';
    return `${el.tagName.toLowerCase()}${id}${cls}`;
  };

  const effectiveOpacity = (el) => {
    let op = 1;
    for (let node = el; node && node.nodeType === 1; node = node.parentElement) {
      const s = getComputedStyle(node);
      if (s.display === 'none' || s.visibility === 'hidden') return 0;
      op *= parseFloat(s.opacity) || 0;
      if (op === 0) return 0;
    }
    return op;
  };

  const transformScale = (el) => {
    const s = getComputedStyle(el);
    const m = /^matrix(?:3d)?\(([^)]+)\)/.exec(s.transform);
    if (!m) return 1;
    const nums = m[1].split(',').map(Number);
    if (nums.length >= 4 && Number.isFinite(nums[0]) && Number.isFinite(nums[1])) {
      return Math.hypot(nums[0], nums[1]);
    }
    return 1;
  };

  const isFixedOrSticky = (el) => {
    for (let node = el; node && node.nodeType === 1; node = node.parentElement) {
      const pos = getComputedStyle(node).position;
      if (pos === 'fixed' || pos === 'sticky') return true;
    }
    return false;
  };

  let nextId = 1;
  const idMap = new WeakMap();
  const idOf = (el) => {
    let id = idMap.get(el);
    if (!id) {
      id = `el-${nextId++}`;
      idMap.set(el, id);
    }
    return id;
  };

  const captureAboveFold = () => {
    const out = [];
    for (const el of document.querySelectorAll('h1, h2, img, picture, video, canvas, [data-motion-opening]')) {
      if (el.closest('[hidden], template, [aria-hidden="true"], [data-quality-ignore]')) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2 || r.bottom <= 0 || r.top >= window.innerHeight) continue;
      out.push({
        id: idOf(el),
        sig: sig(el),
        opacity: effectiveOpacity(el),
        top: r.top,
      });
    }
    return out;
  };

  const TRANSFORM_VARS = new Set(['x', 'y', 'xPercent', 'yPercent', 'scale', 'scaleX', 'scaleY', 'rotation', 'rotate', 'skewX', 'skewY', 'transform']);

  const state = {
    steady: true,
    beforeMount: [],
    afterMount: [],
    afterCaptured: false,
    frameMap: new Map(),
    activeTweens: new Map(),
    imagePeaks: new Map(),
    running: true,
  };

  window.__auditMotion = {
    setSteady(v) { state.steady = Boolean(v); },
    captureBefore() {
      if (!state.beforeMount.length) state.beforeMount = captureAboveFold();
    },
    captureAfter() {
      const snap = captureAboveFold();
      state.afterMount.push(...snap);
      state.afterCaptured = true;
    },
    exportTelemetry() {
      state.running = false;
      const htmlStyle = getComputedStyle(document.documentElement);
      const bodyStyle = document.body ? getComputedStyle(document.body) : null;
      const gsapRef = window.__baselineMotion?.gsap || window.gsap || null;
      const stRef = window.__baselineMotion?.ScrollTrigger || window.ScrollTrigger || null;
      const hasGsapScrub = Boolean(stRef?.getAll?.().some((st) => Boolean(st?.vars?.scrub)));
      const hasLenis = document.documentElement.classList.contains('lenis') || Boolean(window.smoothScroll);
      return {
        beforeMount: state.beforeMount,
        afterMount: state.afterMount,
        activeTweens: [...state.activeTweens.values()],
        frameSamples: [...state.frameMap.values()],
        imagePeaks: [...state.imagePeaks.values()],
        smoothScroll: {
          htmlScrollBehavior: htmlStyle.scrollBehavior || 'auto',
          bodyScrollBehavior: bodyStyle?.scrollBehavior || 'auto',
          hasLenis,
          hasGsapScrub,
          hasGsap: Boolean(gsapRef),
        },
      };
    },
  };

  document.addEventListener('DOMContentLoaded', () => {
    if (document.documentElement.dataset.motionReady !== 'true') {
      window.__auditMotion.captureBefore();
    }
  }, { once: true });

  const mo = new MutationObserver(() => {
    if (document.documentElement.dataset.motionReady === 'true' && !state.afterCaptured) {
      window.__auditMotion.captureAfter();
      setTimeout(() => window.__auditMotion.captureAfter(), 60);
      setTimeout(() => window.__auditMotion.captureAfter(), 160);
    }
  });
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-motion-ready'] });

  const sampleFrame = (t) => {
    if (!state.running) return;
    if (document.body) {
      const gsapRef = window.__baselineMotion?.gsap || window.gsap || null;
      const tracked = [...document.querySelectorAll('h1, h2, [data-motion-opening], .impression-scene__plate, section img, picture, [data-scroll]')].slice(0, 50);
      for (const el of tracked) {
        if (!el.isConnected) continue;
        const r = el.getBoundingClientRect();
        if (r.width < 2 || r.height < 2) continue;
        const id = idOf(el);
        const s = sig(el);
        let track = state.frameMap.get(id);
        if (!track) {
          track = { id, sig: s, frames: [] };
          state.frameMap.set(id, track);
        }
        if (track.frames.length < 360) {
          track.frames.push({
            t,
            scrollY: window.scrollY,
            top: r.top,
            scale: transformScale(el),
            fixedOrSticky: isFixedOrSticky(el),
            steady: state.steady,
          });
        }
        if (gsapRef?.getTweensOf) {
          try {
            const tweens = gsapRef.getTweensOf(el).filter((tw) => tw && typeof tw.isActive === 'function' && tw.isActive());
            const transformTweens = tweens.filter((tw) => {
              const vars = tw.vars || {};
              return Object.keys(vars).some((k) => TRANSFORM_VARS.has(k));
            });
            if (transformTweens.length >= 2) {
              const props = [...new Set(transformTweens.flatMap((tw) => Object.keys(tw.vars || {}).filter((k) => TRANSFORM_VARS.has(k))))];
              state.activeTweens.set(id, { id, sig: s, transformTweenCount: transformTweens.length, properties: props });
            }
          } catch {}
        }
      }

      const dpr = window.devicePixelRatio || 1;
      for (const img of document.querySelectorAll('img')) {
        if (!img.complete || img.naturalWidth <= 0) continue;
        const r = img.getBoundingClientRect();
        if (r.width < 2 || r.height < 2) continue;
        const id = idOf(img);
        const src = img.currentSrc || img.getAttribute('src') || '';
        const computed = getComputedStyle(img);
        const activeTransform = computed.transform !== 'none' || transformScale(img) !== 1;
        const existing = state.imagePeaks.get(id);
        if (!existing || r.width > existing.peakWidth) {
          state.imagePeaks.set(id, {
            id,
            sig: sig(img),
            src,
            naturalWidth: img.naturalWidth,
            naturalHeight: img.naturalHeight,
            peakWidth: r.width,
            peakHeight: r.height,
            dpr,
            activeTransform: Boolean(existing?.activeTransform || activeTransform),
          });
        }
      }
    }
    requestAnimationFrame(sampleFrame);
  };
  requestAnimationFrame(sampleFrame);
}

function discoverPinnedStagesInPage() {
  const sig = (el) => {
    const id = el.id ? `#${el.id}` : '';
    const cls = el.classList?.length ? `.${[...el.classList].slice(0, 2).join('.')}` : '';
    return `${el.tagName.toLowerCase()}${id}${cls}`;
  };
  const stages = [];
  const seen = new Set();

  // 1. GSAP ScrollTrigger pinned stages.
  const stRef = window.__baselineMotion?.ScrollTrigger || window.ScrollTrigger || null;
  if (stRef?.getAll) {
    for (const st of stRef.getAll()) {
      const pinEl = st?.pin instanceof Element ? st.pin : (st?.trigger instanceof Element && st?.vars?.pin ? st.trigger : null);
      if (!pinEl || seen.has(pinEl)) continue;
      const start = Number(st.start);
      const end = Number(st.end);
      if (!Number.isFinite(start) || !Number.isFinite(end) || end - start < 200) continue;
      seen.add(pinEl);
      pinEl.dataset.auditMotionStage = String(stages.length);
      stages.push({ index: stages.length, sig: sig(pinEl), startY: Math.max(0, start), endY: end, kind: 'gsap-pin' });
    }
  }

  // 2. CSS position: sticky stages (height >= 50% viewport inside a taller track).
  for (const el of document.querySelectorAll('*')) {
    if (seen.has(el)) continue;
    const s = getComputedStyle(el);
    if (s.position !== 'sticky') continue;
    const rect = el.getBoundingClientRect();
    if (rect.height < window.innerHeight * 0.5) continue;
    const parent = el.parentElement;
    if (!parent) continue;
    const pr = parent.getBoundingClientRect();
    if (pr.height < window.innerHeight * 1.2) continue;
    seen.add(el);
    el.dataset.auditMotionStage = String(stages.length);
    const startY = Math.max(0, Math.round(pr.top + window.scrollY));
    const endY = Math.max(startY + 200, Math.round(pr.bottom + window.scrollY - rect.height));
    stages.push({ index: stages.length, sig: sig(el), startY, endY, kind: 'css-sticky' });
  }

  return stages;
}

function samplePinnedStageInPage(stageIndex) {
  const stage = document.querySelector(`[data-audit-motion-stage="${stageIndex}"]`);
  if (!stage) return null;

  const sig = (el) => {
    const id = el.id ? `#${el.id}` : '';
    const cls = el.classList?.length ? `.${[...el.classList].slice(0, 2).join('.')}` : '';
    return `${el.tagName.toLowerCase()}${id}${cls}`;
  };

  const effectiveAlpha = (el) => {
    let op = 1;
    for (let node = el; node && node.nodeType === 1; node = node.parentElement) {
      const s = getComputedStyle(node);
      if (s.display === 'none' || s.visibility === 'hidden') return 0;
      if (/^inset\(\s*(?:[5-9]\d|100)%|^circle\(\s*0(?:px|%)?[\s)]/.test(s.clipPath || '')) return 0;
      op *= parseFloat(s.opacity) || 0;
      if (op === 0) return 0;
    }
    return op;
  };

  const scaleOf = (el) => {
    const m = /^matrix(?:3d)?\(([^)]+)\)/.exec(getComputedStyle(el).transform);
    if (!m) return 1;
    const nums = m[1].split(',').map(Number);
    return nums.length >= 2 ? Math.hypot(nums[0], nums[1]) : 1;
  };

  const stageRect = stage.getBoundingClientRect();
  const pinned = stageRect.top <= 40 && stageRect.bottom >= window.innerHeight * 0.5;

  const stRef = window.__baselineMotion?.ScrollTrigger || window.ScrollTrigger || null;
  let progress = null;
  if (stRef?.getAll) {
    const match = stRef.getAll().find((st) => st?.pin === stage || st?.trigger === stage);
    if (match && Number.isFinite(match.progress)) progress = match.progress;
  }

  const children = [...stage.children].slice(0, 20);
  const childStates = children.map((child) => {
    const r = child.getBoundingClientRect();
    return {
      x: Math.round(r.left - stageRect.left),
      y: Math.round(r.top - stageRect.top),
      scale: Number(scaleOf(child).toFixed(4)),
      opacity: Number(effectiveAlpha(child).toFixed(4)),
    };
  });

  // Collect leaf text blocks inside the stage (avoid ancestor/descendant self-overlap).
  const textEls = [];
  for (const el of stage.querySelectorAll('h1, h2, h3, h4, p, li, figcaption, blockquote, span, a, button')) {
    if (el.closest('[hidden], template, [aria-hidden="true"]')) continue;
    const text = (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
    if (!text) continue;
    // Keep leaf-most text elements so parent containers don't double-count against their own children.
    if ([...el.children].some((c) => (c.innerText || c.textContent || '').trim().length > 0)) continue;
    textEls.push(el);
  }

  const boxes = [];
  for (let i = 0; i < textEls.length; i += 1) {
    const el = textEls[i];
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) continue;
    if (r.bottom <= stageRect.top || r.top >= stageRect.bottom || r.right <= stageRect.left || r.left >= stageRect.right) continue;
    boxes.push({
      id: i,
      sig: sig(el),
      text: (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 60),
      left: r.left,
      top: r.top,
      right: r.right,
      bottom: r.bottom,
      alpha: effectiveAlpha(el),
    });
  }

  return {
    scrollY: window.scrollY,
    pinned,
    progress,
    childStates,
    boxes,
  };
}

function collectReducedMotionElements() {
  const sig = (el) => {
    const id = el.id ? `#${el.id}` : '';
    const cls = el.classList?.length ? `.${[...el.classList].slice(0, 2).join('.')}` : '';
    return `${el.tagName.toLowerCase()}${id}${cls}`;
  };
  const out = [];
  for (const el of document.querySelectorAll('h1, h2, img, picture, video, canvas, [data-motion-opening]')) {
    if (el.closest('[data-quality-ignore], dialog:not([open]), [aria-hidden="true"], [inert], [hidden], template')) continue;
    const style = getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden') continue;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) continue;
    let opacity = 1;
    let clipped = false;
    for (let node = el; node && node.nodeType === 1; node = node.parentElement) {
      const s = getComputedStyle(node);
      opacity *= parseFloat(s.opacity) || 0;
      if (/^inset\(\s*(?:[5-9]\d|100)%|^circle\(\s*0(?:px|%)?[\s)]/.test(s.clipPath || '')) {
        clipped = true;
      }
    }
    out.push({
      sig: sig(el),
      tag: el.tagName.toLowerCase(),
      opacity,
      clipped,
      display: style.display,
      visibility: style.visibility,
    });
  }
  return out;
}

async function loadChromium() {
  for (const base of [path.join(process.cwd(), 'package.json'), import.meta.url]) {
    try {
      return createRequire(base)('@playwright/test').chromium;
    } catch {}
  }
  throw new Error('audit:motion needs @playwright/test and an installed Chromium (npx playwright install chromium).');
}

export async function auditMotion(options, hooks = {}) {
  const chromium = await loadChromium();
  const browser = await chromium.launch();
  const glitches = [];
  const summaries = [];

  try {
    for (const route of options.routes) {
      const url = new URL(route, options.base).href;
      for (const width of options.widths) {
        const height = width < 500 ? 844 : 900;

        // Pass 1: full motion with real wheel profiles.
        const context = await browser.newContext({
          viewport: { width, height },
          deviceScaleFactor: width < 500 ? 2 : 1,
          reducedMotion: 'no-preference',
        });
        const page = await context.newPage();
        await page.addInitScript(installMotionCollector);

        const response = await page.goto(url, { waitUntil: 'load', timeout: 60000 });
        if (!response || response.status() >= 400) {
          await context.close();
          throw new Error(`HTTP ${response?.status() ?? 'no response'} for ${route} at ${width}px`);
        }

        await page.waitForTimeout(350);
        await page.mouse.move(Math.round(width / 2), Math.round(height / 2));

        // Discover sticky/pinned tracks and scrub them across 25+ real wheel increments.
        const stages = await page.evaluate(discoverPinnedStagesInPage);
        const stickyStages = [];
        const stageSnapshots = [];

        for (const stage of stages) {
          // Scroll up to the start of the stage first.
          await page.evaluate((y) => window.scrollTo({ top: y, left: 0, behavior: 'instant' }), Math.max(0, stage.startY - 40));
          await page.waitForTimeout(120);
          await page.evaluate(() => window.__auditMotion?.setSteady(true));

          const span = Math.max(200, stage.endY - stage.startY + 80);
          const stepsCount = Math.max(28, Math.min(60, Math.ceil(span / 40)));
          const dy = Math.max(12, Math.round(span / stepsCount));
          const samples = [];
          const steps = [];

          for (let s = 0; s <= stepsCount; s += 1) {
            const snap = await page.evaluate(samplePinnedStageInPage, stage.index);
            if (snap) {
              samples.push({ scrollY: snap.scrollY, pinned: snap.pinned, progress: snap.progress, childStates: snap.childStates });
              steps.push({ scrollY: snap.scrollY, boxes: snap.boxes });
            }
            if (s < stepsCount) {
              await page.mouse.wheel(0, dy);
              await page.waitForTimeout(24);
            }
          }
          stickyStages.push({ sig: stage.sig, innerHeight: height, samples });
          stageSnapshots.push({ stageSig: stage.sig, steps });
        }

        // Scroll profile 1: slow steady wheel scrub from top.
        await page.evaluate(() => window.scrollTo({ top: 0, left: 0, behavior: 'instant' }));
        await page.waitForTimeout(80);
        await page.evaluate(() => window.__auditMotion?.setSteady(true));
        const maxScroll = await page.evaluate(() => Math.max(0, document.documentElement.scrollHeight - window.innerHeight));
        const slowSteps = Math.min(18, Math.max(6, Math.ceil(maxScroll / 160)));
        for (let i = 0; i < slowSteps; i += 1) {
          await page.mouse.wheel(0, 90);
          await page.waitForTimeout(24);
        }

        // Scroll profile 2: normal mouse wheel notches.
        for (let i = 0; i < 8; i += 1) {
          await page.mouse.wheel(0, 120);
          await page.waitForTimeout(32);
        }

        // Scroll profile 3: fast flick + immediate reversal.
        await page.evaluate(() => window.__auditMotion?.setSteady(false));
        for (let i = 0; i < 4; i += 1) {
          await page.mouse.wheel(0, 420);
          await page.waitForTimeout(16);
        }
        for (let i = 0; i < 3; i += 1) {
          await page.mouse.wheel(0, -360);
          await page.waitForTimeout(16);
        }
        await page.waitForTimeout(180);

        const rawTelemetry = await page.evaluate(() => window.__auditMotion?.exportTelemetry?.() || {});
        await context.close();

        // Pass 2: prefers-reduced-motion: reduce check.
        const reducedCtx = await browser.newContext({
          viewport: { width, height },
          deviceScaleFactor: 1,
          reducedMotion: 'reduce',
        });
        const reducedPage = await reducedCtx.newPage();
        await reducedPage.goto(url, { waitUntil: 'load', timeout: 60000 });
        await reducedPage.waitForTimeout(400);
        const reducedMotionElements = await reducedPage.evaluate(collectReducedMotionElements);
        await reducedCtx.close();

        const routeGlitches = evaluateMotionTelemetry(
          {
            ...rawTelemetry,
            stickyStages,
            stageSnapshots,
            reducedMotionElements,
          },
          { route, width },
        );
        glitches.push(...routeGlitches);
        summaries.push({
          route,
          width,
          stagesAudited: stages.length,
          glitchCount: routeGlitches.length,
        });
        hooks.progress?.(`${route} @ ${width}px: ${routeGlitches.length} glitch${routeGlitches.length === 1 ? '' : 'es'}`);
      }
    }
  } finally {
    await browser.close();
  }

  return {
    base: options.base,
    routes: options.routes,
    widths: options.widths,
    passed: glitches.length === 0,
    glitches,
    summary: summaries,
  };
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    console.log('Usage: npm run audit:motion -- --base http://127.0.0.1:4321 --routes /,/about [--widths 1440,390] [--json] [--out report.json]');
    return;
  }
  options.base = await reachableBase(options.base);
  const report = await auditMotion(options, {
    progress: (line) => { if (!options.json) process.stderr.write(`${line}\n`); },
  });
  if (options.out) {
    mkdirSync(path.dirname(path.resolve(options.out)), { recursive: true });
    writeFileSync(options.out, JSON.stringify(report, null, 2) + '\n', 'utf8');
  }
  if (options.json) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(formatMotionReport(report));
  }
  if (report.glitches.length > 0) process.exitCode = 2;
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (isMain) {
  main().catch((err) => {
    console.error(`audit:motion failed: ${err.message}`);
    process.exitCode = 1;
  });
}
