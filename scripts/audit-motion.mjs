#!/usr/bin/env node
/**
 * Deterministic motion glitch auditor (npm run audit:motion).
 *
 * Drives Chromium with real mouse wheel scroll profiles (slow scrub, normal wheel notches,
 * fast flick + reversal) plus a full-page 0..maxScroll geometry sweep while collecting
 * a 60Hz requestAnimationFrame telemetry buffer, GPU surface counts, and a
 * prefers-reduced-motion: reduce pass.
 *
 * Usage:
 *   npm run audit:motion -- --base http://127.0.0.1:4321 --routes /,/about [--widths 1440,390] [--max-raf-p95 45] [--json] [--out report.json]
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
import { DEFAULT_BLANK_STDEV_THRESHOLD, analyzeScreenshotVariance } from './lib/blank-screen.mjs';

export const DEFAULT_WIDTHS = Object.freeze([1440, 390]);

export const DEFECT_KINDS = Object.freeze([
  'hero-fouc-flash',
  'tween-conflict-snap',
  'sticky-dead-zone',
  'continuous-text-overlap',
  'blank-stage-hole',
  'blank-screen',
  'pinned-stage-clip',
  'interactive-filter-stuck',
  'smooth-scroll-conflict',
  'transform-percent-double-offset',
  'dynamic-soft-photo',
  'reduced-motion-stuck',
  'sticky-header-slice',
  'asymmetric-column-void',
  'gpu-surface-budget',
  'frame-pacing-jank',
  'z-sandwich-word-bisection',
  'single-beat-pin',
]);

export function heightForWidth(width) {
  if (width < 500) return 844;
  if (width >= 1024 && width <= 1280) return 800;
  if (width > 1280 && width <= 1366) return 768;
  return 900;
}

export function parseArgs(argv) {
  const out = {
    base: null,
    routes: [],
    widths: [...DEFAULT_WIDTHS],
    laptop: true,
    blankCheck: true,
    maxRafP95: null,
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
    else if (flag === '--no-laptop') out.laptop = false;
    else if (flag === '--no-blank-check') out.blankCheck = false;
    else if (flag === '--max-raf-p95') {
      const lim = Number(value());
      if (!Number.isFinite(lim) || lim <= 0 || lim > 2000) {
        throw new Error('--max-raf-p95 must be a number between 1 and 2000 (ms)');
      }
      out.maxRafP95 = lim;
    }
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

export function computeRafStats(deltas = []) {
  const clean = (Array.isArray(deltas) ? deltas : [])
    .map(Number)
    .filter((d) => Number.isFinite(d) && d > 0 && d < 2000)
    .sort((a, b) => a - b);
  if (!clean.length) {
    return { rafP50Ms: 0, rafP95Ms: 0, rafMaxMs: 0, rafSamples: 0 };
  }
  const pick = (p) => clean[Math.min(clean.length - 1, Math.max(0, Math.ceil(clean.length * p) - 1))];
  return {
    rafP50Ms: Number(pick(0.5).toFixed(2)),
    rafP95Ms: Number(pick(0.95).toFixed(2)),
    rafMaxMs: Number(clean[clean.length - 1].toFixed(2)),
    rafSamples: clean.length,
  };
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
      if (prev.epoch !== curr.epoch) continue;
      if (Number.isFinite(prev.t) && Number.isFinite(curr.t)) {
        const dt = curr.t - prev.t;
        if (dt <= 0 || dt > maxFrameDtMs) continue;
      }
      let dy = 0;
      if (prev.sticky || curr.sticky || Boolean(prev.fixedOrSticky) !== Boolean(curr.fixedOrSticky)) {
        const dScroll = (curr.scrollY ?? 0) - (prev.scrollY ?? 0);
        const minExpected = Math.min(0, -dScroll);
        const maxExpected = Math.max(0, -dScroll);
        const dTop = (curr.top ?? 0) - (prev.top ?? 0);
        if (Number.isFinite(dTop) && Number.isFinite(dScroll)) {
          dy = dTop < minExpected ? minExpected - dTop : dTop > maxExpected ? dTop - maxExpected : 0;
        }
      } else {
        const prevDocY = prev.fixedOrSticky ? prev.top : (prev.top + (prev.scrollY ?? 0));
        const currDocY = curr.fixedOrSticky ? curr.top : (curr.top + (curr.scrollY ?? 0));
        dy = Number.isFinite(prevDocY) && Number.isFinite(currDocY) ? Math.abs(currDocY - prevDocY) : 0;
      }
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

export function stageDeltaChanged(a, b, minChangePct = 0.01) {
  const kidsA = Array.isArray(a.childStates) ? a.childStates : [];
  const kidsB = Array.isArray(b.childStates) ? b.childStates : [];
  if (kidsA.length > 0 && kidsB.length > 0) {
    if (kidsA.length !== kidsB.length) return true;
    const clipThreshold = Math.max(0.75, minChangePct * 100);
    for (let i = 0; i < kidsA.length; i += 1) {
      const ca = kidsA[i];
      const cb = kidsB[i];
      if (!ca || !cb) continue;
      if (Math.abs((cb.opacity ?? 1) - (ca.opacity ?? 1)) >= minChangePct) return true;
      if (Math.abs((cb.scale ?? 1) - (ca.scale ?? 1)) >= minChangePct) return true;
      if (Math.abs((cb.x ?? 0) - (ca.x ?? 0)) >= 2 || Math.abs((cb.y ?? 0) - (ca.y ?? 0)) >= 2) return true;
      const clipA = ca.clipPath || 'none';
      const clipB = cb.clipPath || 'none';
      if (clipA !== clipB) {
        const numsA = Array.isArray(ca.clipNums) ? ca.clipNums : null;
        const numsB = Array.isArray(cb.clipNums) ? cb.clipNums : null;
        if (numsA && numsB && numsA.length > 0 && numsA.length === numsB.length) {
          if (numsA.some((n, idx) => Math.abs((numsB[idx] ?? n) - n) >= clipThreshold)) return true;
        } else {
          return true;
        }
      }
      if (Number.isFinite(ca.dashOffset) && Number.isFinite(cb.dashOffset) && Math.abs(cb.dashOffset - ca.dashOffset) >= 1.5) {
        return true;
      }
      if (Array.isArray(ca.dashNums) && Array.isArray(cb.dashNums) && ca.dashNums.length > 0 && ca.dashNums.length === cb.dashNums.length) {
        if (ca.dashNums.some((n, idx) => Math.abs((cb.dashNums[idx] ?? n) - n) >= 1.5)) return true;
      }
      if (ca.mediaActive && cb.mediaActive) {
        if (ca.scrollBucket !== undefined && cb.scrollBucket !== undefined && ca.scrollBucket !== cb.scrollBucket) {
          return true;
        }
        if (Number.isFinite(ca.videoTime) && Number.isFinite(cb.videoTime) && Math.abs(cb.videoTime - ca.videoTime) >= 0.02) {
          return true;
        }
      }
    }
    return false;
  }
  if (kidsA.length !== kidsB.length) return true;
  if (Number.isFinite(a.progress) && Number.isFinite(b.progress)) {
    if (Math.abs(b.progress - a.progress) >= minChangePct) return true;
  }
  if (a.transformSignature !== undefined && b.transformSignature !== undefined && a.transformSignature !== b.transformSignature) {
    return true;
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
 * 4c. pinned-stage-clip:
 * Flags pinned/sticky stages whose visible controls, captions, or headers persistently clip past
 * the bottom of the viewport/stage or tuck underneath a fixed/sticky header across >= 40% of pinned steps
 * (catching 1280x800 and 1366x768 laptop height overflow where 1440x900 passes).
 */
export function detectPinnedStageClip(stageSnapshots = [], { minAlpha = 0.75, minClipPx = 2, minPinnedSteps = 3, minClipShare = 0.4 } = {}) {
  const issues = [];
  for (const stage of stageSnapshots) {
    if (!stage || !Array.isArray(stage.steps)) continue;
    const stageSig = stage.stageSig || stage.sig || 'sticky-stage';
    const pinnedSteps = stage.steps.filter((s) => s && s.pinned !== false && Array.isArray(s.clipped));
    if (pinnedSteps.length < minPinnedSteps) continue;

    const tallies = new Map();
    for (const step of pinnedSteps) {
      const vTop = Number(step.visibleTop ?? 0);
      const vBottom = Number(step.visibleBottom ?? 900);
      const seenInStep = new Set();
      for (const item of step.clipped) {
        if (!item || Number(item.alpha ?? 0) < minAlpha) continue;
        const topOverflow = vTop - Number(item.top ?? vTop);
        const bottomOverflow = Number(item.bottom ?? vBottom) - vBottom;
        const overflowPx = Math.max(topOverflow, bottomOverflow);
        if (overflowPx <= minClipPx) continue;
        const edge = bottomOverflow >= topOverflow ? 'bottom' : 'top';
        const key = `${edge}\0${item.sig || 'element'}\0${(item.text || '').slice(0, 32)}`;
        if (seenInStep.has(key)) continue;
        seenInStep.add(key);
        const prev = tallies.get(key) || {
          count: 0,
          edge,
          sig: item.sig || 'element',
          text: (item.text || '').slice(0, 40),
          worstPx: 0,
        };
        prev.count += 1;
        prev.worstPx = Math.max(prev.worstPx, overflowPx);
        tallies.set(key, prev);
      }
    }

    const persistent = [...tallies.values()]
      .filter((entry) => entry.count / pinnedSteps.length >= minClipShare)
      .sort((a, b) => b.worstPx - a.worstPx)
      .slice(0, 2);

    for (const hit of persistent) {
      const label = hit.text ? `"${hit.text}" (${hit.sig})` : hit.sig;
      const where = hit.edge === 'bottom' ? 'below the pinned viewport bottom' : 'under the top edge / sticky header';
      issues.push({
        kind: 'pinned-stage-clip',
        target: stageSig,
        edge: hit.edge,
        clipPx: Math.round(hit.worstPx),
        detail: `Pinned stage clips ${label} ${Math.round(hit.worstPx)}px ${where} across ${hit.count}/${pinnedSteps.length} pinned steps`,
      });
    }
  }
  return issues;
}

/**
 * 4d. interactive-filter-stuck:
 * Catches Flip / client filter controls where clicking a filter before scrolling leaves matched
 * unhidden items invisible (for example stuck at opacity: 0 from ScrollTrigger.batch()).
 */
export function detectInteractiveFilterStuck(filterProbes = [], { minOpacity = 0.85 } = {}) {
  const issues = [];
  const seen = new Set();
  for (const probe of filterProbes) {
    if (!probe || !Array.isArray(probe.items) || probe.items.length === 0) continue;
    const stuck = probe.items.filter((item) => item && (Number(item.opacity ?? 1) < minOpacity || Boolean(item.clipped)));
    if (!stuck.length) continue;
    const groupTarget = probe.groupSig || 'filter-group';
    const triggerLabel = probe.filterValue || probe.triggerSig || 'filter';
    const dedupeKey = `${groupTarget}\0${triggerLabel}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    const sample = stuck[0];
    const reason = sample.clipped ? 'clipped shut' : `opacity ${Number(sample.opacity ?? 0).toFixed(2)}`;
    issues.push({
      kind: 'interactive-filter-stuck',
      target: groupTarget,
      trigger: triggerLabel,
      stuckCount: stuck.length,
      matchedCount: probe.items.length,
      detail: `Activating filter "${triggerLabel}" before scroll left ${stuck.length}/${probe.items.length} matched item(s) invisible (${sample.sig || 'item'}${sample.text ? ` "${sample.text.slice(0, 28)}"` : ''} at ${reason})`,
    });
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
 * 5b. transform-percent-double-offset:
 * Catches elements where authored CSS transform: translateY(%) / translateX(%) was parsed by GSAP
 * into a residual pixel el._gsap.y / el._gsap.x offset while the tween only animated yPercent / xPercent
 * back to 0%, permanently displacing the element by >= 45% of its box at rest.
 */
export function detectTransformDoubleOffset(
  samples = [],
  { minResidualPx = 14, minSizeRatio = 0.45, maxRestPercent = 10 } = {},
) {
  const issues = [];
  const seen = new Set();
  for (const sample of samples) {
    if (!sample || sample.usedPercent !== true || sample.authoredPixel === true) continue;
    const axis = sample.axis === 'x' ? 'x' : 'y';
    const residualPx = Number(sample.residualPx);
    const sizePx = Number(sample.sizePx);
    const percentAtRest = Number(sample.percentAtRest ?? 0);
    if (!Number.isFinite(residualPx) || !Number.isFinite(sizePx) || sizePx <= 0) continue;
    if (!Number.isFinite(percentAtRest) || Math.abs(percentAtRest) > maxRestPercent) continue;
    const absResidual = Math.abs(residualPx);
    if (absResidual < minResidualPx || absResidual / sizePx < minSizeRatio) continue;
    const target = sample.sig || 'element';
    const key = `${target}\0${axis}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const propName = axis === 'x' ? 'xPercent' : 'yPercent';
    const cssFn = axis === 'x' ? 'translateX' : 'translateY';
    issues.push({
      kind: 'transform-percent-double-offset',
      target,
      axis,
      residualPx: Math.round(residualPx),
      sizePx: Math.round(sizePx),
      detail: `GSAP ${propName} settled at ${Math.round(percentAtRest)}% while residual pixel ${axis}=${Math.round(residualPx)}px (${Math.round((absResidual / sizePx) * 100)}% of ${Math.round(sizePx)}px box) remained from CSS ${cssFn}(%) — set initial offset via gsap.set() instead of CSS transform`,
    });
  }
  return issues;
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

/**
 * 8. sticky-header-slice:
 * Catches obscuring fixed/sticky top bars slicing unheld releasing stage headings/controls or
 * under-offset sticky elements across >= 2 scroll stops (excluding [data-z-sandwich]).
 */
export function detectStickyHeaderSlice(sliceSamples = [], { minStops = 2, minSlicePx = 4 } = {}) {
  const tallies = new Map();
  for (const sample of Array.isArray(sliceSamples) ? sliceSamples : []) {
    if (!sample || sample.zSandwich) continue;
    const slicePx = Number(sample.slicePx ?? 0);
    if (!Number.isFinite(slicePx) || slicePx < minSlicePx) continue;
    const scrollBucket = Math.round(Number(sample.scrollY ?? 0) / 8);
    const target = sample.target || sample.stageSig || sample.sig || 'sticky-element';
    const itemSig = sample.itemSig || sample.sig || 'heading';
    const key = `${target}\0${itemSig}`;
    const entry = tallies.get(key) || {
      target,
      itemSig,
      text: String(sample.text || '').slice(0, 40),
      headerSig: sample.headerSig || 'header',
      cause: sample.cause || 'stage-release-slice',
      stops: new Set(),
      worstPx: 0,
      minScrollY: Infinity,
      maxScrollY: -Infinity,
    };
    entry.stops.add(scrollBucket);
    entry.worstPx = Math.max(entry.worstPx, slicePx);
    const sy = Number(sample.scrollY ?? 0);
    if (Number.isFinite(sy)) {
      entry.minScrollY = Math.min(entry.minScrollY, sy);
      entry.maxScrollY = Math.max(entry.maxScrollY, sy);
    }
    tallies.set(key, entry);
  }

  const issues = [];
  const seenTarget = new Set();
  for (const hit of [...tallies.values()].sort((a, b) => b.worstPx - a.worstPx)) {
    if (hit.stops.size < minStops) continue;
    if (seenTarget.has(hit.target)) continue;
    seenTarget.add(hit.target);
    const label = hit.text ? `"${hit.text}" (${hit.itemSig})` : hit.itemSig;
    const where =
      hit.cause === 'under-offset-sticky'
        ? `sticks underneath obscuring ${hit.headerSig}`
        : `slides unheld underneath obscuring ${hit.headerSig} during stage release`;
    const range =
      Number.isFinite(hit.minScrollY) && Number.isFinite(hit.maxScrollY)
        ? ` (scrollY ${Math.round(hit.minScrollY)}..${Math.round(hit.maxScrollY)})`
        : '';
    issues.push({
      kind: 'sticky-header-slice',
      target: hit.target,
      cause: hit.cause,
      slicePx: Math.round(hit.worstPx),
      stops: hit.stops.size,
      detail: `${label} ${where} by ${Math.round(hit.worstPx)}px across ${hit.stops.size} stops${range}`,
    });
  }
  return issues;
}

/**
 * 9. asymmetric-column-void:
 * On desktop viewports (width >= 1024), flags multi-column main containers where one side owns
 * >= 55% of viewport width with <= 12% leaf vertical coverage while the opposite side has >= 40%
 * coverage across >= 2 consecutive stops spanning >= 35% innerHeight.
 */
export function detectAsymmetricColumnVoid(
  columnVoidStops = [],
  {
    width = 1440,
    innerHeight = 900,
    minViewportWidth = 1024,
    minDominantWidthShare = 0.55,
    maxVoidCoverage = 0.12,
    minOppositeCoverage = 0.4,
    minConsecutiveStops = 2,
    minHeightShare = 0.35,
    disallowedVoidOkTargets = [],
  } = {},
) {
  if (width < minViewportWidth) return [];
  const issues = [];
  const seenDisallowed = new Set();
  for (const rawTarget of Array.isArray(disallowedVoidOkTargets) ? disallowedVoidOkTargets : []) {
    const target = typeof rawTarget === 'string' && rawTarget.trim() ? rawTarget.trim() : null;
    if (!target || seenDisallowed.has(target)) continue;
    seenDisallowed.add(target);
    issues.push({
      kind: 'asymmetric-column-void',
      target,
      cause: 'disallowed-root-void-exemption',
      detail: `data-audit-void-ok is disallowed on root containers (${target}); scope void exemptions to the specific intentional section or grid instead of blanketing html, body, or main`,
    });
  }

  const stops = (Array.isArray(columnVoidStops) ? columnVoidStops : [])
    .filter((s) => s && Number.isFinite(s.scrollY))
    .sort((a, b) => a.scrollY - b.scrollY);
  if (stops.length < minConsecutiveStops) return issues;

  const minSpanPx = innerHeight * minHeightShare;
  const activeRuns = new Map();
  const bestCompleted = new Map();

  const commitRun = (run) => {
    if (!run || run.count < minConsecutiveStops) return;
    const scrollSpan = Math.max(0, run.lastScrollY - run.firstScrollY);
    const docSpan =
      Number.isFinite(run.minDocTop) && Number.isFinite(run.maxDocBottom) && run.maxDocBottom > run.minDocTop
        ? run.maxDocBottom - run.minDocTop
        : 0;
    const spanPx = Math.max(scrollSpan, docSpan);
    if (spanPx < minSpanPx) return;
    const prev = bestCompleted.get(run.containerKey);
    if (!prev || spanPx > prev.spanPx) {
      bestCompleted.set(run.containerKey, { ...run, spanPx });
    }
  };

  for (const stop of stops) {
    const matchedThisStop = new Set();
    const candidates = Array.isArray(stop.containers) ? stop.containers : [];
    for (const c of candidates) {
      if (!c || c.exempt) continue;
      const sig = c.sig || 'div.column-grid';
      const side = c.voidSide || 'right';
      const containerKey = c.id || sig;
      const runKey = `${containerKey}\0${side}`;
      const widthShare = Number(c.voidWidthShare ?? 0);
      const sparseCov = Number(c.sparseCoverage ?? 1);
      const denseCov = Number(c.denseCoverage ?? 0);
      if (
        widthShare < minDominantWidthShare ||
        sparseCov > maxVoidCoverage ||
        denseCov < minOppositeCoverage
      ) {
        continue;
      }
      const alreadyMatchedInStop = matchedThisStop.has(runKey);
      matchedThisStop.add(runKey);
      const docTop = Number.isFinite(c.docTop) ? Number(c.docTop) : undefined;
      const docBottom = Number.isFinite(c.docBottom) ? Number(c.docBottom) : undefined;
      const existing = activeRuns.get(runKey);
      if (existing) {
        if (!alreadyMatchedInStop) {
          existing.count += 1;
        }
        existing.lastScrollY = stop.scrollY;
        existing.maxWidthShare = Math.max(existing.maxWidthShare, widthShare);
        existing.minSparseCov = Math.min(existing.minSparseCov, sparseCov);
        existing.maxDenseCov = Math.max(existing.maxDenseCov, denseCov);
        if (docTop !== undefined) existing.minDocTop = Math.min(existing.minDocTop, docTop);
        if (docBottom !== undefined) existing.maxDocBottom = Math.max(existing.maxDocBottom, docBottom);
      } else {
        activeRuns.set(runKey, {
          containerKey,
          sig,
          side,
          count: 1,
          firstScrollY: stop.scrollY,
          lastScrollY: stop.scrollY,
          maxWidthShare: widthShare,
          minSparseCov: sparseCov,
          maxDenseCov: denseCov,
          minDocTop: docTop ?? Infinity,
          maxDocBottom: docBottom ?? -Infinity,
        });
      }
    }
    for (const [runKey, run] of [...activeRuns.entries()]) {
      if (!matchedThisStop.has(runKey)) {
        commitRun(run);
        activeRuns.delete(runKey);
      }
    }
  }
  for (const run of activeRuns.values()) {
    commitRun(run);
  }

  for (const hit of bestCompleted.values()) {
    issues.push({
      kind: 'asymmetric-column-void',
      target: hit.sig,
      side: hit.side,
      voidWidthPct: Math.round(hit.maxWidthShare * 100),
      sparseCoveragePct: Math.round(hit.minSparseCov * 100),
      denseCoveragePct: Math.round(hit.maxDenseCov * 100),
      stops: hit.count,
      spanPx: Math.round(hit.spanPx),
      detail: `${hit.side} column side owns ${Math.round(hit.maxWidthShare * 100)}% of viewport width with <=${Math.round(hit.minSparseCov * 100)}% vertical coverage while opposite column holds ${Math.round(hit.maxDenseCov * 100)}% across ${hit.count} consecutive stops (${Math.round(hit.spanPx)}px span, scrollY ${Math.round(hit.firstScrollY)}..${Math.round(hit.lastScrollY)})`,
    });
  }
  return issues;
}

/**
 * 10. gpu-surface-budget:
 * Flags routes exceeding concurrent active GPU surface limits (> 2 active WebGL canvases,
 * > 2 playing videos, or > 3 combined active GPU plates).
 */
export function detectGpuSurfaceBudget(
  gpu = {},
  { maxWebglCanvases = 2, maxPlayingVideos = 2, maxCombinedPlates = 3 } = {},
) {
  const webgl = Number(gpu?.peakActiveWebglCanvases ?? 0);
  const videos = Number(gpu?.peakPlayingVideos ?? 0);
  const combined = Number(gpu?.peakConcurrentGpuPlates ?? webgl + videos);
  const reasons = [];
  if (webgl > maxWebglCanvases) reasons.push(`${webgl} active WebGL canvases (limit ${maxWebglCanvases})`);
  if (videos > maxPlayingVideos) reasons.push(`${videos} playing videos (limit ${maxPlayingVideos})`);
  if (combined > maxCombinedPlates) reasons.push(`${combined} concurrent GPU plates (limit ${maxCombinedPlates})`);
  if (!reasons.length) return [];
  return [{
    kind: 'gpu-surface-budget',
    target: 'viewport-gpu',
    peakActiveWebglCanvases: webgl,
    peakPlayingVideos: videos,
    peakConcurrentGpuPlates: combined,
    detail: `Concurrent GPU surface budget exceeded: ${reasons.join('; ')}`,
  }];
}

/**
 * 11. frame-pacing-jank:
 * Flags wheel-scroll rAF p95 exceeding budget on hardware GPU renderers (or whenever an explicit
 * --max-raf-p95 limit is passed on the CLI).
 */
export function detectFramePacingJank(
  framePacing = {},
  { maxRafP95Ms = null, defaultLimitMs = 45, minSamples = 12 } = {},
) {
  const explicit = Number.isFinite(maxRafP95Ms) && maxRafP95Ms > 0 ? Number(maxRafP95Ms) : null;
  const isSoftware = Boolean(framePacing?.isSoftwareRenderer);
  if (isSoftware && explicit === null) return [];
  const samples = Number(framePacing?.rafSamples ?? 0);
  const p95 = Number(framePacing?.rafP95Ms ?? 0);
  const p50 = Number(framePacing?.rafP50Ms ?? 0);
  const max = Number(framePacing?.rafMaxMs ?? p95);
  const limit = explicit ?? defaultLimitMs;
  if (samples < minSamples || !Number.isFinite(p95) || p95 <= limit) return [];
  return [{
    kind: 'frame-pacing-jank',
    target: 'window.requestAnimationFrame',
    rafP50Ms: Number(p50.toFixed(2)),
    rafP95Ms: Number(p95.toFixed(2)),
    rafMaxMs: Number(max.toFixed(2)),
    limitMs: limit,
    detail: `Wheel-scroll rAF p95=${p95.toFixed(1)}ms exceeded ${limit}ms budget (p50=${p50.toFixed(1)}ms, max=${max.toFixed(1)}ms across ${samples} frames)`,
  }];
}

/**
 * 12. z-sandwich-word-bisection:
 * Flags [data-z-sandwich] pinned stages where an opaque foreground cutout slices a display word
 * into < 4-letter visible fragments at entry without counter-gliding X/Y differential reveal.
 */
export function detectZSandwichWordBisection(
  stages = [],
  { minFragmentLetters = 4, minRevealPx = 48, minRevealOpaqueShare = 0.55 } = {},
) {
  const issues = [];
  const seen = new Set();
  for (const stage of Array.isArray(stages) ? stages : []) {
    if (!stage || !Array.isArray(stage.samples)) continue;
    const pinnedSamples = stage.samples.filter((s) => s && s.pinned !== false && s.zSandwich);
    if (!pinnedSamples.length) continue;
    const target = stage.sig || 'z-sandwich-stage';
    if (seen.has(target)) continue;

    const firstZ = pinnedSamples[0].zSandwich;
    const bisected = (Array.isArray(firstZ?.bisectedWords) ? firstZ.bisectedWords : []).filter(
      (w) =>
        w &&
        Number(w.struckCount ?? 0) > 0 &&
        Number(w.struckCount ?? 0) < Number(w.wordLen ?? 0) &&
        Number(w.minFragmentLen ?? 0) > 0 &&
        Number(w.minFragmentLen ?? 0) < minFragmentLetters,
    );
    if (!bisected.length) continue;

    const relXs = pinnedSamples.map(
      (s) => Number(s.zSandwich?.backCenter?.x ?? 0) - Number(s.zSandwich?.subjectCenter?.x ?? 0),
    );
    const relYs = pinnedSamples.map(
      (s) => Number(s.zSandwich?.backCenter?.y ?? 0) - Number(s.zSandwich?.subjectCenter?.y ?? 0),
    );
    const diffX = relXs.length >= 2 ? Math.max(...relXs) - Math.min(...relXs) : 0;
    const diffY = relYs.length >= 2 ? Math.max(...relYs) - Math.min(...relYs) : 0;
    const opaqueW = Math.max(1, ...pinnedSamples.map((s) => Number(s.zSandwich?.opaqueW ?? 0)));
    const opaqueH = Math.max(1, ...pinnedSamples.map((s) => Number(s.zSandwich?.opaqueH ?? 0)));
    const needX = Math.max(minRevealPx, opaqueW * minRevealOpaqueShare);
    const needY = Math.max(64, opaqueH * minRevealOpaqueShare);
    if (diffX >= needX || diffY >= needY) continue;

    seen.add(target);
    const examples = bisected
      .slice(0, 3)
      .map((w) => {
        const frags = Array.isArray(w.fragments) && w.fragments.length ? w.fragments.map((f) => `"${f}"`).join('+') : `<${minFragmentLetters}ch`;
        return `"${w.word}" -> ${frags}`;
      })
      .join(', ');
    issues.push({
      kind: 'z-sandwich-word-bisection',
      target,
      words: bisected.map((w) => w.word),
      diffX: Math.round(diffX),
      diffY: Math.round(diffY),
      detail: `Foreground cutout bisects [data-z-sandwich] display word(s) into <${minFragmentLetters}-letter fragments (${examples}) without counter-gliding reveal (differential travel Δx=${Math.round(diffX)}px, Δy=${Math.round(diffY)}px; need >=${Math.round(needX)}px X or >=${Math.round(needY)}px Y)`,
    });
  }
  return issues;
}

/**
 * 13. single-beat-pin:
 * Flags tall pinned stages (pinTravelPx >= 1.45 * innerHeight) whose pre-hold visual progression
 * stays below the multi-beat threshold across translation, scale, opacity crossfades, clip-path
 * expansion, scrubbed video, and stage-scale SVG drawing (capping tiny micro-SVG schematics).
 */
export function detectSingleBeatPin(
  stages = [],
  { minPinRatio = 1.45, minSamples = 4, preHoldShare = 0.82, minPeakChange = 0.11 } = {},
) {
  const normalizeClipVec = (clipPath, clipNums, stageWidth, innerHeight) => {
    if (!clipPath || clipPath === 'none') return [0, 0, 0, 0];
    const head = String(clipPath).split(/\s+round\s+/i)[0];
    const tokens = head.match(/-?\d+(?:\.\d+)?(?:%|px)?/g);
    if (tokens && tokens.length) {
      const vals = tokens.slice(0, 4).map((tok, idx) => {
        const num = Number.parseFloat(tok);
        if (!Number.isFinite(num)) return 0;
        if (tok.endsWith('px')) {
          const denom = idx % 2 === 0 ? innerHeight : stageWidth;
          return num / Math.max(1, denom);
        }
        return num / 100;
      });
      if (vals.length === 1) return [vals[0], vals[0], vals[0], vals[0]];
      if (vals.length === 2) return [vals[0], vals[1], vals[0], vals[1]];
      if (vals.length === 3) return [vals[0], vals[1], vals[2], vals[1]];
      return [vals[0], vals[1], vals[2], vals[3]];
    }
    if (Array.isArray(clipNums) && clipNums.length) {
      const vals = clipNums.slice(0, 4).map((n) => (Number.isFinite(n) ? Number(n) / 100 : 0));
      while (vals.length < 4) vals.push(vals[0] ?? 0);
      return vals;
    }
    return [0, 0, 0, 0];
  };

  const issues = [];
  const seen = new Set();
  for (const stage of Array.isArray(stages) ? stages : []) {
    if (!stage || !Array.isArray(stage.samples)) continue;
    const target = stage.sig || 'sticky-stage';
    if (seen.has(target)) continue;

    const innerHeight = Math.max(1, Number(stage.innerHeight || 900));
    const stageWidth = Math.max(1, Number(stage.stageWidth || 1440));
    const pinnedSamples = stage.samples.filter((s) => s && s.pinned !== false && Number.isFinite(s.scrollY));
    if (pinnedSamples.length < minSamples) continue;

    const measuredTravel = Math.max(0, pinnedSamples[pinnedSamples.length - 1].scrollY - pinnedSamples[0].scrollY);
    const pinTravelPx = Number.isFinite(stage.pinTravelPx) ? Number(stage.pinTravelPx) : measuredTravel;
    if (pinTravelPx < innerHeight * minPinRatio) continue;

    const firstScrollY = pinnedSamples[0].scrollY;
    const cutoffY = firstScrollY + pinTravelPx * preHoldShare;
    const preHold = pinnedSamples.filter((s) => s.scrollY <= cutoffY);
    const windowSamples = preHold.length >= 2 ? preHold : pinnedSamples;

    const byChild = new Map();
    for (const sample of windowSamples) {
      const kids = Array.isArray(sample.childStates) ? sample.childStates : [];
      kids.forEach((child, idx) => {
        if (!child) return;
        const key = child.id ?? `idx-${idx}`;
        let list = byChild.get(key);
        if (!list) {
          list = [];
          byChild.set(key, list);
        }
        list.push(child);
      });
    }

    let peak = 0;
    for (const states of byChild.values()) {
      if (states.length < 2) continue;
      const xs = states.map((c) => Number(c.cx ?? c.x ?? 0));
      const ys = states.map((c) => Number(c.cy ?? c.y ?? 0));
      const dx = (Math.max(...xs) - Math.min(...xs)) / stageWidth;
      const dy = (Math.max(...ys) - Math.min(...ys)) / innerHeight;

      const scales = states.map((c) => Number(c.scale ?? 1));
      const dScale = Math.max(...scales) - Math.min(...scales);

      const ops = states.map((c) => Number(c.opacity ?? 1));
      const dOpacity = Math.max(...ops) - Math.min(...ops);

      let dClip = 0;
      if (states.some((c) => (c.clipPath && c.clipPath !== 'none') || (Array.isArray(c.clipNums) && c.clipNums.length))) {
        const vecs = states.map((c) => normalizeClipVec(c.clipPath, c.clipNums, stageWidth, innerHeight));
        for (let k = 0; k < 4; k += 1) {
          const vals = vecs.map((v) => v[k]);
          dClip = Math.max(dClip, Math.max(...vals) - Math.min(...vals));
        }
      }

      const vTimes = states.map((c) => c.videoTime).filter((v) => Number.isFinite(v));
      const dVideo = vTimes.length >= 2 && Math.max(...vTimes) - Math.min(...vTimes) >= 0.35 ? 0.25 : 0;

      const dashOffsets = states.map((c) => c.dashOffset).filter((v) => Number.isFinite(v));
      let dashDelta = dashOffsets.length >= 2 ? Math.max(...dashOffsets) - Math.min(...dashOffsets) : 0;
      if (dashDelta < 12) {
        const dashFirst = states
          .map((c) => (Array.isArray(c.dashNums) && Number.isFinite(c.dashNums[0]) ? Number(c.dashNums[0]) : null))
          .filter((v) => v !== null);
        if (dashFirst.length >= 2) {
          dashDelta = Math.max(dashDelta, Math.max(...dashFirst) - Math.min(...dashFirst));
        }
      }
      const rawSvg = dashDelta >= 12 ? Math.min(0.35, dashDelta / 120) : 0;
      const hasArea = states.some((c) => c.areaShare !== undefined);
      const maxAreaShare = hasArea ? Math.max(0, ...states.map((c) => Number(c.areaShare ?? 0))) : 0;
      const isSmallSvg = Boolean(states.some((c) => c.isSvg)) && (!hasArea || maxAreaShare < 0.12);
      const dSvg = isSmallSvg ? Math.min(0.04, rawSvg) : rawSvg;

      const childPeak = Math.max(dx, dy, dScale, dOpacity, dClip, dVideo, dSvg);
      if (childPeak > peak) peak = childPeak;
    }

    if (peak < minPeakChange) {
      seen.add(target);
      issues.push({
        kind: 'single-beat-pin',
        target,
        pinTravelPx: Math.round(pinTravelPx),
        peakChange: Number(peak.toFixed(3)),
        minPeakChange,
        detail: `Pinned stage spans ${Math.round(pinTravelPx)}px (${(pinTravelPx / innerHeight).toFixed(2)}x viewport) with peak pre-hold visual progression of only ${(peak * 100).toFixed(1)}% (<${Math.round(minPeakChange * 100)}% multi-beat threshold) — choreograph distinct scroll beats (stageBeats, zSandwich counter-glide, or full-bleed aperture wipe) or shorten the pin`,
      });
    }
  }
  return issues;
}

export function detectBlankScreen(samples = [], { threshold = DEFAULT_BLANK_STDEV_THRESHOLD } = {}) {
  const issues = [];
  for (const entry of Array.isArray(samples) ? samples : []) {
    if (!entry || entry.blank === false) continue;
    if (entry.blank !== true && entry.kind !== 'blank-screen') continue;
    const stage = entry.stage || 'viewport';
    const maxStdev = Number(entry.maxStdev ?? 0);
    const meanLuma = Number(entry.meanLuma ?? 0);
    issues.push({
      kind: 'blank-screen',
      target: stage,
      stage,
      maxStdev,
      meanLuma,
      detail: `Blank viewport at ${stage} (channel max stdev ${maxStdev.toFixed(2)} < ${threshold}, mean luma ${meanLuma.toFixed(1)})`,
    });
  }
  return issues;
}

export function evaluateMotionTelemetry(
  telemetry = {},
  { route = '/', width = 1440, innerHeight = heightForWidth(width), maxRafP95 = null } = {},
) {
  const rafStats = telemetry.rafStats || computeRafStats(telemetry.rafDeltas);
  const blankInputs = [
    ...(Array.isArray(telemetry.blankScreens) ? telemetry.blankScreens : []),
    ...(telemetry.blankScreen ? [telemetry.blankScreen] : []),
  ];
  const raw = [
    ...detectHeroFoucFlash(telemetry.beforeMount, telemetry.afterMount),
    ...detectTweenConflictSnap({ activeTweens: telemetry.activeTweens, frameSamples: telemetry.frameSamples }),
    ...detectStickyDeadZone(telemetry.stickyStages),
    ...detectZSandwichWordBisection(telemetry.stickyStages),
    ...detectSingleBeatPin(telemetry.stickyStages),
    ...detectContinuousTextOverlap(telemetry.stageSnapshots),
    ...detectBlankStageHole(telemetry.stageSnapshots),
    ...detectBlankScreen(blankInputs),
    ...detectPinnedStageClip(telemetry.stageSnapshots),
    ...detectInteractiveFilterStuck(telemetry.filterProbes),
    ...detectSmoothScrollConflict(telemetry.smoothScroll),
    ...detectTransformDoubleOffset(telemetry.transformDoubleOffsets),
    ...detectDynamicSoftPhoto(telemetry.imagePeaks),
    ...detectReducedMotionStuck(telemetry.reducedMotionElements),
    ...detectStickyHeaderSlice(telemetry.headerSlices),
    ...detectAsymmetricColumnVoid(telemetry.columnVoidStops, {
      width,
      innerHeight,
      disallowedVoidOkTargets: telemetry.disallowedVoidOkTargets,
    }),
    ...detectGpuSurfaceBudget(telemetry.gpu),
    ...detectFramePacingJank(
      { ...rafStats, isSoftwareRenderer: telemetry.gpu?.isSoftwareRenderer },
      { maxRafP95Ms: maxRafP95 },
    ),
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
  const webglCanvases = new WeakSet();
  const activeDrawCanvases = new WeakMap();
  const origGetContext = HTMLCanvasElement.prototype.getContext;

  HTMLCanvasElement.prototype.getContext = function patchedGetContext(type, ...rest) {
    const ctx = origGetContext.call(this, type, ...rest);
    if (ctx && typeof type === 'string' && /^(?:webgl2?|experimental-webgl)$/i.test(type)) {
      webglCanvases.add(this);
      if (!ctx.__auditHooked && typeof ctx.drawArrays === 'function') {
        try {
          ctx.__auditHooked = true;
          const canvasRef = this;
          const origDrawArrays = ctx.drawArrays;
          ctx.drawArrays = function (...dArgs) {
            activeDrawCanvases.set(canvasRef, performance.now());
            return origDrawArrays.apply(this, dArgs);
          };
          if (typeof ctx.drawElements === 'function') {
            const origDrawElements = ctx.drawElements;
            ctx.drawElements = function (...dArgs) {
              activeDrawCanvases.set(canvasRef, performance.now());
              return origDrawElements.apply(this, dArgs);
            };
          }
        } catch {}
      }
    }
    return ctx;
  };

  const detectSoftwareGpu = () => {
    try {
      const probe = document.createElement('canvas');
      probe.width = 1;
      probe.height = 1;
      const gl = origGetContext.call(probe, 'webgl') || origGetContext.call(probe, 'experimental-webgl');
      if (!gl) return true;
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      const unmasked = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '') : '';
      const baseRenderer = String(gl.getParameter(gl.RENDERER) || '');
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /swiftshader|llvmpipe|software|microsoft basic render|mesa offscreen|lavapipe|subzero/i.test(
        `${unmasked} ${baseRenderer}`,
      );
    } catch {
      return true;
    }
  };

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

  const positioningFlags = (el) => {
    let fixed = false;
    let sticky = false;
    for (let node = el; node && node.nodeType === 1; node = node.parentElement) {
      const pos = getComputedStyle(node).position;
      if (pos === 'fixed') fixed = true;
      else if (pos === 'sticky') sticky = true;
    }
    return { fixed, sticky };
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
  const tweenAxisUsage = new WeakMap();
  const percentTargets = new Set();

  const recordTweenAxes = () => {
    const gsapRef = window.__baselineMotion?.gsap || window.gsap || null;
    const children = gsapRef?.globalTimeline?.getChildren?.(true, true, false);
    if (!Array.isArray(children)) return;
    for (const tw of children) {
      if (!tw || typeof tw.targets !== 'function') continue;
      const vars = tw.vars || {};
      const startAt = vars.startAt && typeof vars.startAt === 'object' ? vars.startAt : {};
      const hasXPct = 'xPercent' in vars || 'xPercent' in startAt;
      const hasYPct = 'yPercent' in vars || 'yPercent' in startAt;
      const hasX = 'x' in vars || 'x' in startAt;
      const hasY = 'y' in vars || 'y' in startAt;
      if (!hasXPct && !hasYPct && !hasX && !hasY) continue;
      for (const target of tw.targets()) {
        if (!target || target.nodeType !== 1) continue;
        const entry = tweenAxisUsage.get(target) || { usedXPercent: false, authoredX: false, usedYPercent: false, authoredY: false };
        if (hasXPct) entry.usedXPercent = true;
        if (hasYPct) entry.usedYPercent = true;
        if (hasX) entry.authoredX = true;
        if (hasY) entry.authoredY = true;
        tweenAxisUsage.set(target, entry);
        if (entry.usedXPercent || entry.usedYPercent) percentTargets.add(target);
      }
    }
  };

  const sampleDoubleOffsetTargets = (intoMap, requireNearRest = false) => {
    for (const el of percentTargets) {
      if (!el.isConnected) continue;
      const cache = el._gsap;
      if (!cache) continue;
      const usage = tweenAxisUsage.get(el);
      if (!usage) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) continue;
      const id = idOf(el);
      const targetSig = sig(el);
      if (usage.usedYPercent) {
        const residualY = Number.parseFloat(cache.y);
        const rawPct = Number(cache.yPercent ?? 0);
        const yPct = Number.isFinite(rawPct) ? rawPct : 0;
        if (Number.isFinite(residualY) && (!requireNearRest || Math.abs(yPct) <= 10)) {
          const key = `${id}:y`;
          const prev = intoMap.get(key);
          if (!prev || Math.abs(yPct) <= Math.abs(prev.percentAtRest)) {
            intoMap.set(key, {
              sig: targetSig,
              axis: 'y',
              usedPercent: true,
              authoredPixel: usage.authoredY,
              residualPx: residualY,
              sizePx: r.height,
              percentAtRest: yPct,
            });
          }
        }
      }
      if (usage.usedXPercent) {
        const residualX = Number.parseFloat(cache.x);
        const rawPct = Number(cache.xPercent ?? 0);
        const xPct = Number.isFinite(rawPct) ? rawPct : 0;
        if (Number.isFinite(residualX) && (!requireNearRest || Math.abs(xPct) <= 10)) {
          const key = `${id}:x`;
          const prev = intoMap.get(key);
          if (!prev || Math.abs(xPct) <= Math.abs(prev.percentAtRest)) {
            intoMap.set(key, {
              sig: targetSig,
              axis: 'x',
              usedPercent: true,
              authoredPixel: usage.authoredX,
              residualPx: residualX,
              sizePx: r.width,
              percentAtRest: xPct,
            });
          }
        }
      }
    }
  };

  const state = {
    steady: false,
    epoch: 0,
    wheelActive: false,
    lastRafTs: null,
    rafDeltas: [],
    peakActiveWebglCanvases: 0,
    peakPlayingVideos: 0,
    peakConcurrentGpuPlates: 0,
    beforeMount: [],
    afterMount: [],
    afterCaptured: false,
    frameMap: new Map(),
    activeTweens: new Map(),
    imagePeaks: new Map(),
    doubleOffsets: new Map(),
    running: true,
  };

  const isStaticShaderHost = (shaderHost) => {
    if (!shaderHost) return false;
    if (document.documentElement?.dataset?.baselineMotionPaused === 'true') return true;
    if (document.documentElement?.dataset?.baselineReducedMotion === 'true') return true;
    if (shaderHost.dataset?.shaderReduced === 'static' || shaderHost.dataset?.shaderBypass === 'edit') return true;
    return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  };

  const sampleGpuSurfaces = (nowTs) => {
    let activeWebgl = 0;
    for (const c of document.querySelectorAll('canvas')) {
      if (!webglCanvases.has(c)) continue;
      const r = c.getBoundingClientRect();
      if (r.width < 32 || r.height < 32 || r.bottom <= 0 || r.top >= window.innerHeight) continue;
      if (effectiveOpacity(c) <= 0.05) continue;
      const lastDraw = activeDrawCanvases.get(c);
      const shaderHost = c.closest('[data-shader-surface]');
      const shaderAnimating = shaderHost?.dataset?.shaderReady === 'true' && !isStaticShaderHost(shaderHost);
      if ((lastDraw !== undefined && nowTs - lastDraw <= 240) || shaderAnimating) {
        activeWebgl += 1;
      }
    }
    let playingVideos = 0;
    for (const v of document.querySelectorAll('video')) {
      if (v.paused || v.ended || v.readyState < 2) continue;
      const r = v.getBoundingClientRect();
      if (r.width < 32 || r.height < 32 || r.bottom <= 0 || r.top >= window.innerHeight) continue;
      if (effectiveOpacity(v) <= 0.05) continue;
      playingVideos += 1;
    }
    state.peakActiveWebglCanvases = Math.max(state.peakActiveWebglCanvases, activeWebgl);
    state.peakPlayingVideos = Math.max(state.peakPlayingVideos, playingVideos);
    state.peakConcurrentGpuPlates = Math.max(state.peakConcurrentGpuPlates, activeWebgl + playingVideos);
  };

  window.__auditMotion = {
    setSteady(v) {
      const next = Boolean(v);
      if (next && !state.steady) state.epoch += 1;
      state.steady = next;
    },
    setWheelActive(v) {
      state.wheelActive = Boolean(v);
      state.lastRafTs = null;
    },
    isWebglCanvasActive(canvas) {
      if (!canvas || !webglCanvases.has(canvas)) return false;
      const lastDraw = activeDrawCanvases.get(canvas);
      if (lastDraw !== undefined && performance.now() - lastDraw <= 600) return true;
      const shaderHost = canvas.closest('[data-shader-surface]');
      return shaderHost?.dataset?.shaderReady === 'true' && !isStaticShaderHost(shaderHost);
    },
    captureBefore() {
      if (!state.beforeMount.length) state.beforeMount = captureAboveFold();
    },
    captureAfter() {
      recordTweenAxes();
      const snap = captureAboveFold();
      state.afterMount.push(...snap);
      state.afterCaptured = true;
    },
    exportTelemetry() {
      state.running = false;
      sampleGpuSurfaces(performance.now());
      const htmlStyle = getComputedStyle(document.documentElement);
      const bodyStyle = document.body ? getComputedStyle(document.body) : null;
      const gsapRef = window.__baselineMotion?.gsap || window.gsap || null;
      const stRef = window.__baselineMotion?.ScrollTrigger || window.ScrollTrigger || null;
      const hasGsapScrub = Boolean(stRef?.getAll?.().some((st) => Boolean(st?.vars?.scrub)));
      const hasLenis = document.documentElement.classList.contains('lenis') || Boolean(window.smoothScroll);
      recordTweenAxes();
      sampleDoubleOffsetTargets(state.doubleOffsets, false);
      const transformDoubleOffsets = [...state.doubleOffsets.values()];
      const disallowedVoidOkTargets = [
        ...document.querySelectorAll('html[data-audit-void-ok], body[data-audit-void-ok], main[data-audit-void-ok]'),
      ].map((el) => sig(el));
      return {
        beforeMount: state.beforeMount,
        afterMount: state.afterMount,
        activeTweens: [...state.activeTweens.values()],
        frameSamples: [...state.frameMap.values()],
        imagePeaks: [...state.imagePeaks.values()],
        transformDoubleOffsets,
        disallowedVoidOkTargets,
        rafDeltas: state.rafDeltas,
        gpu: {
          peakActiveWebglCanvases: state.peakActiveWebglCanvases,
          peakPlayingVideos: state.peakPlayingVideos,
          peakConcurrentGpuPlates: state.peakConcurrentGpuPlates,
          isSoftwareRenderer: detectSoftwareGpu(),
        },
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
    if (document.documentElement?.dataset.motionReady === 'true' && !state.afterCaptured) {
      window.__auditMotion.captureAfter();
      setTimeout(() => window.__auditMotion.captureAfter(), 60);
      setTimeout(() => window.__auditMotion.captureAfter(), 160);
    }
  });
  let moAttached = false;
  const attachMotionObserver = () => {
    if (moAttached || !document.documentElement) return;
    moAttached = true;
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-motion-ready'] });
  };
  attachMotionObserver();
  if (!moAttached) {
    document.addEventListener('readystatechange', attachMotionObserver);
    document.addEventListener('DOMContentLoaded', attachMotionObserver, { once: true });
  }

  const sampleFrame = (t) => {
    if (!moAttached) attachMotionObserver();
    if (!state.running) return;
    if (state.wheelActive) {
      if (state.lastRafTs !== null) {
        const dt = t - state.lastRafTs;
        if (dt > 0 && dt < 2000 && state.rafDeltas.length < 1200) {
          state.rafDeltas.push(dt);
        }
      }
      state.lastRafTs = t;
    } else {
      state.lastRafTs = null;
    }

    if (document.body) {
      sampleGpuSurfaces(t);
      recordTweenAxes();
      sampleDoubleOffsetTargets(state.doubleOffsets, true);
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
          const posFlags = positioningFlags(el);
          track.frames.push({
            t,
            scrollY: window.scrollY,
            top: r.top,
            scale: transformScale(el),
            fixedOrSticky: posFlags.fixed,
            sticky: posFlags.sticky && !posFlags.fixed,
            steady: state.steady,
            epoch: state.epoch,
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

  const hasObscuringFill = (el) => {
    const checkStyle = (node) => {
      const cs = getComputedStyle(node);
      if (cs.backdropFilter && cs.backdropFilter !== 'none') return true;
      if (cs.webkitBackdropFilter && cs.webkitBackdropFilter !== 'none') return true;
      if (cs.backgroundImage && cs.backgroundImage !== 'none') return true;
      const bg = String(cs.backgroundColor || '').trim();
      if (!bg || bg === 'transparent') return false;
      const rgba = /^rgba?\(([^)]+)\)/i.exec(bg);
      if (rgba) {
        const parts = rgba[1].split(/[,/]/).map((s) => s.trim()).filter(Boolean);
        if (parts.length >= 4) return Number.parseFloat(parts[3]) >= 0.2;
        return true;
      }
      if (/^oklch\(/i.test(bg)) {
        const slash = bg.split('/')[1];
        if (slash) return Number.parseFloat(slash) >= 0.2;
        return true;
      }
      return true;
    };
    if (checkStyle(el)) return true;
    const hr = el.getBoundingClientRect();
    for (const child of el.children) {
      const cr = child.getBoundingClientRect();
      if (cr.width >= hr.width * 0.65 && cr.height >= 24 && checkStyle(child)) return true;
    }
    return false;
  };

  const scaleOf = (el) => {
    const m = /^matrix(?:3d)?\(([^)]+)\)/.exec(getComputedStyle(el).transform);
    if (!m) return 1;
    const nums = m[1].split(',').map(Number);
    return nums.length >= 2 ? Math.hypot(nums[0], nums[1]) : 1;
  };

  const stageRect = stage.getBoundingClientRect();
  const stageArea = Math.max(1, stageRect.width * stageRect.height);
  const rawStickyTop = Number.parseFloat(getComputedStyle(stage).top);
  const minPinnedTop = Number.isFinite(rawStickyTop) ? Math.min(-8, rawStickyTop - 8) : -8;
  const pinned = stageRect.top >= minPinnedTop && stageRect.top <= 96 && stageRect.bottom >= window.innerHeight * 0.5;
  const isZSandwich = Boolean(
    stage.hasAttribute('data-z-sandwich') ||
      stage.closest('[data-z-sandwich]') ||
      stage.querySelector('[data-z-sandwich]'),
  );

  let headerBottom = 0;
  const obscuringHeaders = [];
  for (const hdr of document.querySelectorAll('header, [role="banner"], [data-sticky-header]')) {
    if (hdr === stage || stage.contains(hdr) || hdr.contains(stage)) continue;
    const hs = getComputedStyle(hdr);
    if (hs.display === 'none' || hs.visibility === 'hidden') continue;
    if (hs.position !== 'fixed' && hs.position !== 'sticky') continue;
    const hr = hdr.getBoundingClientRect();
    if (hr.top <= 8 && hr.height >= 24 && hr.height < window.innerHeight * 0.25) {
      headerBottom = Math.max(headerBottom, hr.bottom);
      if (hr.width >= window.innerWidth * 0.5 && effectiveAlpha(hdr) >= 0.35 && hasObscuringFill(hdr)) {
        obscuringHeaders.push({
          sig: sig(hdr),
          top: Math.max(0, hr.top),
          bottom: hr.bottom,
          left: hr.left,
          right: hr.right,
        });
      }
    }
  }
  const visibleTop = Math.max(0, stageRect.top, headerBottom);
  const visibleBottom = Math.min(window.innerHeight, stageRect.bottom);

  const hasVerticalScroller = (el) => {
    for (let node = el.parentElement; node && node !== stage; node = node.parentElement) {
      const oy = getComputedStyle(node).overflowY;
      if ((oy === 'auto' || oy === 'scroll') && node.scrollHeight > node.clientHeight + 2) return true;
    }
    return false;
  };

  const stRef = window.__baselineMotion?.ScrollTrigger || window.ScrollTrigger || null;
  let progress = null;
  if (stRef?.getAll) {
    const match = stRef.getAll().find((st) => st?.pin === stage || st?.trigger === stage);
    if (match && Number.isFinite(match.progress)) progress = match.progress;
  }

  const parseNums = (str) => {
    if (!str || str === 'none') return [];
    const matches = String(str).match(/-?\d+(?:\.\d+)?/g);
    return matches ? matches.slice(0, 8).map((v) => Number(Number(v).toFixed(2))) : [];
  };

  const MICRO_PROGRESS_SEL =
    '[role="progressbar"], progress, [data-aperture-progress], [data-rack-progress], [data-scroll-progress]';
  const isMicroIndicator = (el, r) => {
    if (r.width < 2 || r.height < 2) return true;
    if (el.matches?.(MICRO_PROGRESS_SEL) || el.closest?.(MICRO_PROGRESS_SEL)) return true;
    const area = r.width * r.height;
    if ((r.height <= 6 || r.width <= 6) && area < stageArea * 0.008) return true;
    const isSvgNode = el.namespaceURI === 'http://www.w3.org/2000/svg' || el.tagName?.toLowerCase() === 'svg';
    if (isSvgNode) {
      const diag = Math.hypot(r.width, r.height);
      if (area < stageArea * 0.015 || diag < 24) return true;
    }
    return false;
  };

  const visualSet = new Set();
  for (const child of stage.children) {
    const r = child.getBoundingClientRect();
    if (!isMicroIndicator(child, r)) visualSet.add(child);
  }
  const extraVisualSelector = [
    '[style*="clip-path"]',
    '[style*="transform"]',
    '[style*="opacity"]',
    '[data-beat-caption]',
    '[data-aperture-plate]',
    '[data-stage-plate]',
    '[data-z-plane]',
    '[data-rack-track]',
    '[data-plate-parallax]',
    'figure',
    'picture',
    'img',
    'canvas',
    'video',
    'svg path',
    'svg line',
    'svg polyline',
    'svg circle',
    'svg rect',
  ].join(', ');
  for (const el of stage.querySelectorAll(extraVisualSelector)) {
    if (visualSet.size >= 36) break;
    const r = el.getBoundingClientRect();
    if (!isMicroIndicator(el, r)) visualSet.add(el);
  }

  const childIdMap = window.__auditMotionChildIds || (window.__auditMotionChildIds = new WeakMap());
  let childSeq = window.__auditMotionChildSeq || 0;
  const childIdOf = (el) => {
    let cid = childIdMap.get(el);
    if (!cid) {
      childSeq += 1;
      window.__auditMotionChildSeq = childSeq;
      cid = `c-${childSeq}`;
      childIdMap.set(el, cid);
    }
    return cid;
  };

  const scrollBucket = Math.round(window.scrollY / 24);
  const childStates = [...visualSet].slice(0, 36).map((child) => {
    const r = child.getBoundingClientRect();
    const cs = getComputedStyle(child);
    const clipPath = cs.clipPath && cs.clipPath !== 'none' ? cs.clipPath : 'none';
    const isSvg = child.namespaceURI === 'http://www.w3.org/2000/svg' || child.tagName?.toLowerCase() === 'svg';
    const rawOffset = isSvg ? parseFloat(cs.strokeDashoffset) : NaN;
    const dashOffset = Number.isFinite(rawOffset) ? Number(rawOffset.toFixed(2)) : null;
    const dashNums = isSvg && cs.strokeDasharray && cs.strokeDasharray !== 'none' ? parseNums(cs.strokeDasharray) : [];
    const alpha = effectiveAlpha(child);
    const areaShare = Number(Math.min(1, (Math.max(0, r.width) * Math.max(0, r.height)) / stageArea).toFixed(4));
    const tag = child.tagName?.toLowerCase();
    let mediaActive = false;
    let videoTime = null;
    if (r.width >= 120 && r.height >= 120 && alpha >= 0.25) {
      if (tag === 'canvas' && window.__auditMotion?.isWebglCanvasActive?.(child)) {
        mediaActive = true;
      } else if (tag === 'video' && !child.paused && !child.ended && child.readyState >= 2) {
        mediaActive = true;
        videoTime = Number((child.currentTime || 0).toFixed(2));
      }
    }
    return {
      id: childIdOf(child),
      x: Math.round(r.left - stageRect.left),
      y: Math.round(r.top - stageRect.top),
      cx: Number((r.left + r.width / 2 - stageRect.left).toFixed(2)),
      cy: Number((r.top + r.height / 2 - stageRect.top).toFixed(2)),
      areaShare,
      ...(isSvg ? { isSvg: true } : {}),
      scale: Number(scaleOf(child).toFixed(4)),
      opacity: Number(alpha.toFixed(4)),
      ...(clipPath !== 'none' ? { clipPath, clipNums: parseNums(clipPath) } : {}),
      ...(dashOffset !== null ? { dashOffset } : {}),
      ...(dashNums.length ? { dashNums } : {}),
      ...(mediaActive ? { mediaActive: true, scrollBucket } : {}),
      ...(videoTime !== null ? { videoTime } : {}),
    };
  });

  let zSandwich = null;
  if (isZSandwich) {
    const zRoot = stage.hasAttribute('data-z-sandwich')
      ? stage
      : stage.querySelector('[data-z-sandwich]') || stage.closest('[data-z-sandwich]');
    const backEl = zRoot?.querySelector('[data-z-plane="back"]') || zRoot?.querySelector('h1, h2, h3');
    const subjectEl = zRoot?.querySelector('[data-z-plane="subject"]');
    if (backEl && subjectEl) {
      const subjectImg = subjectEl.tagName === 'IMG' ? subjectEl : subjectEl.querySelector('img');
      const cutoutCache = window.__auditZCutoutCache || (window.__auditZCutoutCache = new WeakMap());
      let uBounds = subjectImg ? cutoutCache.get(subjectImg) : null;
      if (!uBounds) {
        uBounds = { u0: 0, v0: 0, u1: 1, v1: 1 };
        if (subjectImg && subjectImg.complete && subjectImg.naturalWidth > 0) {
          try {
            const c = document.createElement('canvas');
            c.width = 96;
            c.height = 96;
            const ctx = c.getContext('2d', { willReadFrequently: true });
            if (ctx) {
              ctx.drawImage(subjectImg, 0, 0, 96, 96);
              const d = ctx.getImageData(0, 0, 96, 96).data;
              let x0 = 96, y0 = 96, x1 = 0, y1 = 0;
              for (let py = 0; py < 96; py += 1) {
                for (let px = 0; px < 96; px += 1) {
                  if (d[(py * 96 + px) * 4 + 3] >= 140) {
                    x0 = Math.min(x0, px);
                    y0 = Math.min(y0, py);
                    x1 = Math.max(x1, px + 1);
                    y1 = Math.max(y1, py + 1);
                  }
                }
              }
              if (x1 > x0 && y1 > y0) {
                uBounds = { u0: x0 / 96, v0: y0 / 96, u1: x1 / 96, v1: y1 / 96 };
              }
            }
            cutoutCache.set(subjectImg, uBounds);
          } catch {
            cutoutCache.set(subjectImg, uBounds);
          }
        }
      }
      const br = backEl.getBoundingClientRect();
      const sr = (subjectImg || subjectEl).getBoundingClientRect();
      const opaqueRect = {
        left: sr.left + uBounds.u0 * sr.width,
        top: sr.top + uBounds.v0 * sr.height,
        right: sr.left + uBounds.u1 * sr.width,
        bottom: sr.top + uBounds.v1 * sr.height,
      };
      const bisectedWords = [];
      if (pinned) {
        const walker = document.createTreeWalker(backEl, NodeFilter.SHOW_TEXT);
        const range = document.createRange();
        let charsChecked = 0;
        for (let node = walker.nextNode(); node && charsChecked < 160; node = walker.nextNode()) {
          const parent = node.parentElement;
          if (!parent || parent.closest('script, style, [aria-hidden="true"]')) continue;
          if (effectiveAlpha(parent) < 0.5) continue;
          const raw = node.data || '';
          for (const match of raw.matchAll(/[\p{L}\p{N}]+/gu)) {
            const word = match[0];
            const startOffset = match.index ?? 0;
            const wordLen = word.length;
            if (wordLen < 2) continue;
            charsChecked += wordLen;
            const struckFlags = [];
            for (let k = 0; k < wordLen; k += 1) {
              range.setStart(node, startOffset + k);
              range.setEnd(node, startOffset + k + 1);
              const cr = range.getBoundingClientRect();
              const ox = Math.max(0, Math.min(cr.right, opaqueRect.right) - Math.max(cr.left, opaqueRect.left));
              const oy = Math.max(0, Math.min(cr.bottom, opaqueRect.bottom) - Math.max(cr.top, opaqueRect.top));
              const share = cr.width > 0 && cr.height > 0 ? (ox * oy) / (cr.width * cr.height) : 0;
              struckFlags.push(share >= 0.55);
            }
            const struckCount = struckFlags.filter(Boolean).length;
            if (struckCount <= 0 || struckCount >= wordLen) continue;
            const fragments = [];
            let cur = '';
            for (let k = 0; k < wordLen; k += 1) {
              if (struckFlags[k]) {
                if (cur) {
                  fragments.push(cur);
                  cur = '';
                }
              } else {
                cur += word[k];
              }
            }
            if (cur) fragments.push(cur);
            const minFragmentLen = fragments.length ? Math.min(...fragments.map((f) => f.length)) : 0;
            if (minFragmentLen > 0 && minFragmentLen < 4) {
              bisectedWords.push({ word, fragments, minFragmentLen, struckCount, wordLen });
            }
          }
        }
      }
      zSandwich = {
        backCenter: { x: Math.round(br.left + br.width / 2), y: Math.round(br.top + br.height / 2) },
        subjectCenter: {
          x: Math.round((opaqueRect.left + opaqueRect.right) / 2),
          y: Math.round((opaqueRect.top + opaqueRect.bottom) / 2),
        },
        opaqueW: Math.round(opaqueRect.right - opaqueRect.left),
        opaqueH: Math.round(opaqueRect.bottom - opaqueRect.top),
        ...(bisectedWords.length ? { bisectedWords } : {}),
      };
    }
  }

  // Collect leaf text blocks inside the stage (avoid ancestor/descendant self-overlap).
  const textEls = [];
  for (const el of stage.querySelectorAll('h1, h2, h3, h4, p, li, figcaption, blockquote, span, a, button')) {
    if (el.closest('[hidden], template, [aria-hidden="true"]')) continue;
    const text = (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
    if (!text) continue;
    if ([...el.children].some((c) => (c.innerText || c.textContent || '').trim().length > 0)) continue;
    textEls.push(el);
  }

  const boxes = [];
  const clipped = [];
  for (let i = 0; i < textEls.length; i += 1) {
    const el = textEls[i];
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) continue;
    const text = (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 60);
    const alpha = effectiveAlpha(el);
    if (pinned && alpha >= 0.75 && r.right > 8 && r.left < window.innerWidth - 8 && !hasVerticalScroller(el)) {
      if (r.bottom > visibleBottom + 2 || r.top < visibleTop - 2) {
        clipped.push({
          sig: sig(el),
          text,
          top: r.top,
          bottom: r.bottom,
          alpha,
        });
      }
    }
    if (r.bottom <= stageRect.top || r.top >= stageRect.bottom || r.right <= stageRect.left || r.left >= stageRect.right) continue;
    boxes.push({
      id: i,
      sig: sig(el),
      text,
      left: r.left,
      top: r.top,
      right: r.right,
      bottom: r.bottom,
      alpha,
    });
  }

  // Check for stage release header slice: stage has unpinned (stageRect.top < -4) while still filling
  // >= 48% of the viewport, and visible stage headings/controls slide underneath an obscuring header bar.
  const headerSlices = [];
  if (
    !isZSandwich &&
    obscuringHeaders.length > 0 &&
    stageRect.top < -4 &&
    stageRect.bottom > Math.max(headerBottom + 180, window.innerHeight * 0.48)
  ) {
    const stageSig = sig(stage);
    for (const el of stage.querySelectorAll('h1, h2, h3, button, [role="tab"], [data-rack-step], summary')) {
      if (el.closest('[hidden], template, [aria-hidden="true"], [data-z-sandwich]')) continue;
      const alpha = effectiveAlpha(el);
      if (alpha < 0.55) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 16 || r.height < 12) continue;
      const text = (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 48);
      for (const hdr of obscuringHeaders) {
        const overlapX = Math.min(r.right, hdr.right) - Math.max(r.left, hdr.left);
        if (overlapX < 24) continue;
        if (r.top < hdr.bottom - 4 && r.bottom > hdr.top + 4) {
          const slicePx = Math.min(r.bottom, hdr.bottom) - Math.max(r.top, hdr.top);
          if (slicePx >= 4) {
            headerSlices.push({
              scrollY: window.scrollY,
              target: stageSig,
              stageSig,
              itemSig: sig(el),
              text,
              headerSig: hdr.sig,
              slicePx,
              cause: 'stage-release-slice',
              zSandwich: false,
            });
          }
        }
      }
    }
  }

  return {
    scrollY: window.scrollY,
    pinned,
    visibleTop,
    visibleBottom,
    progress,
    childStates,
    ...(zSandwich ? { zSandwich } : {}),
    boxes,
    clipped,
    headerSlices,
  };
}

function samplePageStopInPage(auditColumns = true) {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const scrollY = window.scrollY;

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

  const hasObscuringFill = (el) => {
    const checkStyle = (node) => {
      const cs = getComputedStyle(node);
      if (cs.backdropFilter && cs.backdropFilter !== 'none') return true;
      if (cs.webkitBackdropFilter && cs.webkitBackdropFilter !== 'none') return true;
      if (cs.backgroundImage && cs.backgroundImage !== 'none') return true;
      const bg = String(cs.backgroundColor || '').trim();
      if (!bg || bg === 'transparent') return false;
      const rgba = /^rgba?\(([^)]+)\)/i.exec(bg);
      if (rgba) {
        const parts = rgba[1].split(/[,/]/).map((s) => s.trim()).filter(Boolean);
        if (parts.length >= 4) return Number.parseFloat(parts[3]) >= 0.2;
        return true;
      }
      if (/^oklch\(/i.test(bg)) {
        const slash = bg.split('/')[1];
        if (slash) return Number.parseFloat(slash) >= 0.2;
        return true;
      }
      return true;
    };
    if (checkStyle(el)) return true;
    const hr = el.getBoundingClientRect();
    for (const child of el.children) {
      const cr = child.getBoundingClientRect();
      if (cr.width >= hr.width * 0.65 && cr.height >= 24 && checkStyle(child)) return true;
    }
    return false;
  };

  let headerBottom = 0;
  const obscuringHeaders = [];
  const headerElements = new Set();
  for (const hdr of document.querySelectorAll('header, [role="banner"], [data-sticky-header]')) {
    const hs = getComputedStyle(hdr);
    if (hs.display === 'none' || hs.visibility === 'hidden') continue;
    if (hs.position !== 'fixed' && hs.position !== 'sticky') continue;
    const hr = hdr.getBoundingClientRect();
    if (hr.top <= 8 && hr.height >= 24 && hr.height < vh * 0.25) {
      headerElements.add(hdr);
      headerBottom = Math.max(headerBottom, hr.bottom);
      if (hr.width >= vw * 0.5 && effectiveAlpha(hdr) >= 0.35 && hasObscuringFill(hdr)) {
        obscuringHeaders.push({
          el: hdr,
          sig: sig(hdr),
          top: Math.max(0, hr.top),
          bottom: hr.bottom,
          left: hr.left,
          right: hr.right,
        });
      }
    }
  }

  // 1. Under-offset position: sticky elements outside stages colliding with obscuring header bars.
  const headerSlices = [];
  if (obscuringHeaders.length > 0) {
    for (const el of document.querySelectorAll('main *')) {
      if (headerElements.has(el)) continue;
      if (el.hasAttribute('data-audit-motion-stage') || el.closest('[data-audit-motion-stage], [data-z-sandwich]')) continue;
      const cs = getComputedStyle(el);
      if (cs.position !== 'sticky') continue;
      const stickyTop = Number.parseFloat(cs.top);
      if (!Number.isFinite(stickyTop)) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 24 || r.height < 16 || r.height >= vh * 0.5) continue;
      // Confirm the element is actively stuck at its sticky top offset.
      if (Math.abs(r.top - stickyTop) > 3) continue;
      if (effectiveAlpha(el) < 0.55) continue;
      for (const hdr of obscuringHeaders) {
        if (stickyTop >= hdr.bottom - 4) continue;
        const overlapX = Math.min(r.right, hdr.right) - Math.max(r.left, hdr.left);
        if (overlapX < 24) continue;
        if (r.top < hdr.bottom - 4 && r.bottom > hdr.top + 4) {
          const slicePx = Math.min(r.bottom, hdr.bottom) - Math.max(r.top, hdr.top);
          if (slicePx >= 4) {
            const text = (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 48);
            headerSlices.push({
              scrollY,
              target: sig(el),
              itemSig: sig(el),
              text,
              headerSig: hdr.sig,
              slicePx,
              cause: 'under-offset-sticky',
              zSandwich: false,
            });
          }
        }
      }
    }
  }

  // 2. Asymmetric column void inspection on desktop widths.
  const containers = [];
  if (auditColumns && vw >= 1024) {
    const EXEMPT_VOID_SEL =
      '[data-z-sandwich], [data-audit-motion-stage], [data-sticky-stage], [data-pinned], .media-stage';
    const hasScopedVoidOk = (el) => {
      for (let cur = el; cur && cur.nodeType === 1; cur = cur.parentElement) {
        const tag = cur.tagName.toLowerCase();
        if (tag === 'main' || tag === 'body' || tag === 'html') break;
        if (cur.hasAttribute('data-audit-void-ok')) return true;
      }
      return false;
    };
    const mergeIntervals = (intervals, minY, maxY) => {
      const span = maxY - minY;
      if (span <= 0 || !intervals.length) return 0;
      const clipped = intervals
        .map(([a, b]) => [Math.max(minY, a), Math.min(maxY, b)])
        .filter(([a, b]) => b > a)
        .sort((x, y) => x[0] - y[0]);
      if (!clipped.length) return 0;
      let covered = 0;
      let [curA, curB] = clipped[0];
      for (let i = 1; i < clipped.length; i += 1) {
        const [na, nb] = clipped[i];
        if (na <= curB + 4) {
          curB = Math.max(curB, nb);
        } else {
          covered += curB - curA;
          curA = na;
          curB = nb;
        }
      }
      covered += curB - curA;
      return covered / span;
    };

    const collectLeafIntervals = (rootEl) => {
      const intervals = [];
      const LEAF_SEL =
        'h1, h2, h3, h4, h5, h6, p, li, dt, dd, blockquote, figcaption, img, picture, video, canvas, svg, table, pre, a, button, input, textarea, select, [role="img"], [data-shader-surface], [data-ambient-video], .ui-specimen';
      const BLOCK_INNER_SEL = 'h1, h2, h3, h4, h5, h6, p, li, dt, dd, blockquote, figcaption, img, video, canvas, svg, table, pre';
      const candidates = [
        ...(rootEl.matches?.(LEAF_SEL) ? [rootEl] : []),
        ...rootEl.querySelectorAll(LEAF_SEL),
      ];
      for (const leaf of candidates) {
        if (leaf.closest('[hidden], template')) continue;
        const tag = leaf.tagName.toLowerCase();
        const isVisualPlate =
          /^(?:img|picture|video|canvas|svg)$/.test(tag) ||
          leaf.matches?.('[role="img"], [data-shader-surface], [data-ambient-video], .ui-specimen');
        if (!isVisualPlate && leaf.closest('[aria-hidden="true"]')) continue;
        const isMediaOrControl = isVisualPlate || /^(?:a|button|input|textarea|select)$/.test(tag);
        if (!isMediaOrControl && leaf.querySelector(BLOCK_INNER_SEL)) continue;
        if (effectiveAlpha(leaf) < 0.2) continue;
        const lr = leaf.getBoundingClientRect();
        if (lr.width < 4 || lr.height < 4) continue;
        intervals.push([lr.top, lr.bottom]);
      }
      if (!intervals.length && getComputedStyle(rootEl).backgroundImage !== 'none' && effectiveAlpha(rootEl) >= 0.2) {
        const rr = rootEl.getBoundingClientRect();
        if (rr.width >= 4 && rr.height >= 4) intervals.push([rr.top, rr.bottom]);
      }
      return intervals;
    };

    const hasFullBandBackdrop = (el, cr) => {
      const sectionHost = el.closest('section, .section') || el;
      for (const media of sectionHost.querySelectorAll('img, video, canvas, [data-shader-surface], [data-ambient-video]')) {
        const mr = media.getBoundingClientRect();
        if (mr.width >= vw * 0.78 && mr.height >= Math.min(cr.height, vh) * 0.75 && effectiveAlpha(media) >= 0.25) {
          return true;
        }
      }
      return false;
    };

    const mainEl = document.querySelector('main');
    if (mainEl) {
      const seenContainers = new Set();
      for (const cand of mainEl.querySelectorAll('.column-grid, .grid, section > div, section')) {
        if (seenContainers.has(cand)) continue;
        if (
          hasScopedVoidOk(cand) ||
          cand.matches(EXEMPT_VOID_SEL) ||
          cand.closest(EXEMPT_VOID_SEL) ||
          cand.querySelector('[data-z-sandwich], [data-audit-motion-stage]')
        ) {
          continue;
        }
        const cs = getComputedStyle(cand);
        if (cs.display !== 'grid' && cs.display !== 'flex') continue;
        const cr = cand.getBoundingClientRect();
        if (cr.width < vw * 0.68 || cr.height < vh * 0.45) continue;
        const visTop = Math.max(headerBottom, 0, cr.top);
        const visBottom = Math.min(vh, cr.bottom);
        const visH = visBottom - visTop;
        if (visH < Math.min(180, vh * 0.2)) continue;

        const cols = [...cand.children].filter((child) => {
          if (child.hidden || child.hasAttribute('hidden')) return false;
          const s = getComputedStyle(child);
          if (s.display === 'none' || s.visibility === 'hidden' || s.position === 'absolute' || s.position === 'fixed') return false;
          const r = child.getBoundingClientRect();
          return r.width >= 80;
        });
        if (cols.length < 2 || cols.length > 4) continue;

        const colBoxes = cols.map((col) => ({ col, rect: col.getBoundingClientRect() })).sort((a, b) => a.rect.left - b.rect.left);
        // Verify columns actually sit side-by-side horizontally rather than stacked rows.
        const firstBox = colBoxes[0].rect;
        const lastBox = colBoxes[colBoxes.length - 1].rect;
        if (lastBox.left < firstBox.right - 12) continue;
        if (hasFullBandBackdrop(cand, cr)) continue;

        seenContainers.add(cand);
        let voidId = cand.dataset.auditVoidId;
        if (!voidId) {
          const seq = Number(document.documentElement.dataset.auditVoidSeq || '0') + 1;
          document.documentElement.dataset.auditVoidSeq = String(seq);
          voidId = `void-${seq}`;
          cand.dataset.auditVoidId = voidId;
        }
        // Evaluate horizontal split seams between adjacent column groups.
        for (let splitIdx = 1; splitIdx < colBoxes.length; splitIdx += 1) {
          const leftGroup = colBoxes.slice(0, splitIdx);
          const rightGroup = colBoxes.slice(splitIdx);
          const leftMaxRight = Math.max(...leftGroup.map((g) => g.rect.right));
          const rightMinLeft = Math.min(...rightGroup.map((g) => g.rect.left));
          if (rightMinLeft < leftMaxRight - 12) continue;
          const seamX = (leftMaxRight + rightMinLeft) / 2;
          const leftShare = seamX / vw;
          const rightShare = (vw - seamX) / vw;
          if (leftShare < 0.55 && rightShare < 0.55) continue;

          const leftCov = mergeIntervals(
            leftGroup.flatMap((g) => collectLeafIntervals(g.col)),
            visTop,
            visBottom,
          );
          const rightCov = mergeIntervals(
            rightGroup.flatMap((g) => collectLeafIntervals(g.col)),
            visTop,
            visBottom,
          );

          if (rightShare >= 0.55) {
            containers.push({
              id: voidId,
              sig: sig(cand),
              voidSide: 'right',
              voidWidthShare: Number(rightShare.toFixed(4)),
              sparseCoverage: Number(rightCov.toFixed(4)),
              denseCoverage: Number(leftCov.toFixed(4)),
              docTop: Math.round(scrollY + visTop),
              docBottom: Math.round(scrollY + visBottom),
            });
          } else if (leftShare >= 0.55) {
            containers.push({
              id: voidId,
              sig: sig(cand),
              voidSide: 'left',
              voidWidthShare: Number(leftShare.toFixed(4)),
              sparseCoverage: Number(leftCov.toFixed(4)),
              denseCoverage: Number(rightCov.toFixed(4)),
              docTop: Math.round(scrollY + visTop),
              docBottom: Math.round(scrollY + visBottom),
            });
          }
        }
      }
    }
  }

  return {
    scrollY,
    headerSlices,
    containers,
  };
}

async function probeInteractiveFilters(page) {
  const groupMeta = await page.evaluate(() => {
    const sig = (el) => {
      const id = el.id ? `#${el.id}` : '';
      const cls = el.classList?.length ? `.${[...el.classList].slice(0, 2).join('.')}` : '';
      return `${el.tagName.toLowerCase()}${id}${cls}`;
    };
    const groups = [...document.querySelectorAll('[data-flip-group]')].slice(0, 3);
    return groups.map((group, gIdx) => {
      group.dataset.auditFlipGroup = String(gIdx);
      const triggers = [...group.querySelectorAll('[data-flip-trigger]')];
      triggers.forEach((btn, tIdx) => { btn.dataset.auditFlipTrigger = String(tIdx); });
      const activeIdx = Math.max(0, triggers.findIndex((b) => b.getAttribute('aria-pressed') === 'true' || b.getAttribute('aria-selected') === 'true'));
      const candidateIndices = triggers
        .map((b, idx) => ({ idx, val: b.dataset.flipTrigger || b.textContent?.trim() || '', sig: sig(b) }))
        .filter((entry) => entry.idx !== activeIdx && entry.val.toLowerCase() !== 'all')
        .slice(0, 2);
      return {
        gIdx,
        groupSig: sig(group),
        activeIdx,
        hasTriggers: triggers.length >= 2,
        candidates: candidateIndices,
      };
    });
  });

  const probes = [];
  for (const g of groupMeta) {
    if (!g.hasTriggers || !g.candidates.length) continue;
    for (const cand of g.candidates) {
      await page.evaluate(({ gIdx, tIdx }) => {
        const group = document.querySelector(`[data-audit-flip-group="${gIdx}"]`);
        const btn = group?.querySelector(`[data-audit-flip-trigger="${tIdx}"]`);
        if (btn instanceof HTMLElement) btn.click();
      }, { gIdx: g.gIdx, tIdx: cand.idx });
      await page.waitForTimeout(560);
      const items = await page.evaluate((gIdx) => {
        const sig = (el) => {
          const id = el.id ? `#${el.id}` : '';
          const cls = el.classList?.length ? `.${[...el.classList].slice(0, 2).join('.')}` : '';
          return `${el.tagName.toLowerCase()}${id}${cls}`;
        };
        const group = document.querySelector(`[data-audit-flip-group="${gIdx}"]`);
        if (!group) return [];
        const matched = [];
        for (const item of group.querySelectorAll('[data-flip-item]')) {
          if (item.hidden || item.hasAttribute('hidden')) continue;
          const is = getComputedStyle(item);
          if (is.display === 'none') continue;
          let opacity = 1;
          let clipped = false;
          for (let node = item; node && node.nodeType === 1; node = node.parentElement) {
            const s = getComputedStyle(node);
            if (s.display === 'none' || s.visibility === 'hidden') {
              opacity = 0;
              break;
            }
            opacity *= parseFloat(s.opacity) || 0;
            if (/^inset\(\s*(?:[5-9]\d|100)%|^circle\(\s*0(?:px|%)?[\s)]/.test(s.clipPath || '')) {
              clipped = true;
            }
          }
          const heading = item.querySelector('h1, h2, h3, h4')?.textContent?.trim() || item.textContent?.trim() || '';
          matched.push({
            sig: sig(item),
            text: heading.replace(/\s+/g, ' ').slice(0, 48),
            opacity,
            clipped,
          });
        }
        return matched;
      }, g.gIdx);
      probes.push({
        groupSig: g.groupSig,
        triggerSig: cand.sig,
        filterValue: cand.val,
        items,
      });
    }
    await page.evaluate(({ gIdx, tIdx }) => {
      const group = document.querySelector(`[data-audit-flip-group="${gIdx}"]`);
      const btn = group?.querySelector(`[data-audit-flip-trigger="${tIdx}"]`);
      if (btn instanceof HTMLElement) btn.click();
    }, { gIdx: g.gIdx, tIdx: g.activeIdx });
    await page.waitForTimeout(180);
  }
  return probes;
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
    const hasExplicitLaptopWidth = options.widths.some((w) => w >= 1024 && w <= 1366);
    for (const route of options.routes) {
      const url = new URL(route, options.base).href;
      for (const width of options.widths) {
        const height = heightForWidth(width);

        // Pass 1: full motion with real wheel profiles + full-page stop sweep.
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

        const blankScreens = [];
        const captureBlankCheck = async (stage) => {
          if (options.blankCheck === false) return;
          const shot = await page.screenshot({ type: 'png', animations: 'allow' }).catch(() => null);
          if (!shot) return;
          const res = await analyzeScreenshotVariance(shot);
          if (res.blank) {
            blankScreens.push({ kind: 'blank-screen', stage, width, maxStdev: res.maxStdev, meanLuma: res.meanLuma, blank: true });
          }
        };
        await captureBlankCheck('opening-0%');

        // Pre-scroll interactive Flip filter check (catches ScrollTrigger.batch() items stuck at opacity: 0).
        const filterProbes = width >= 768 ? await probeInteractiveFilters(page) : [];

        // Discover sticky/pinned tracks and scrub them across real wheel increments,
        // extending into the release window (+ Math.round(height * 0.55)).
        const stages = await page.evaluate(discoverPinnedStagesInPage);
        const stickyStages = [];
        const stageSnapshots = [];
        const headerSlices = [];
        const releaseWindowPx = Math.round(height * 0.55);

        for (const stage of stages) {
          await page.evaluate(() => {
            window.__auditMotion?.setSteady(false);
            window.__auditMotion?.setWheelActive(false);
          });
          await page.evaluate((y) => window.scrollTo({ top: y, left: 0, behavior: 'instant' }), Math.max(0, stage.startY - 40));
          await page.waitForTimeout(120);
          await page.evaluate(() => {
            window.__auditMotion?.setSteady(true);
            window.__auditMotion?.setWheelActive(true);
          });

          const span = Math.max(200, stage.endY - stage.startY + releaseWindowPx);
          const stepsCount = Math.max(30, Math.min(72, Math.ceil(span / 40)));
          const dy = Math.max(12, Math.round(span / stepsCount));
          const samples = [];
          const steps = [];

          for (let s = 0; s <= stepsCount; s += 1) {
            const snap = await page.evaluate(samplePinnedStageInPage, stage.index);
            if (snap) {
              samples.push({
                scrollY: snap.scrollY,
                pinned: snap.pinned,
                progress: snap.progress,
                childStates: snap.childStates,
                ...(snap.zSandwich ? { zSandwich: snap.zSandwich } : {}),
              });
              steps.push({
                scrollY: snap.scrollY,
                pinned: snap.pinned,
                visibleTop: snap.visibleTop,
                visibleBottom: snap.visibleBottom,
                boxes: snap.boxes,
                clipped: snap.clipped,
              });
              if (Array.isArray(snap.headerSlices) && snap.headerSlices.length) {
                headerSlices.push(...snap.headerSlices);
              }
            }
            if (s < stepsCount) {
              await page.mouse.wheel(0, dy);
              await page.waitForTimeout(24);
            }
          }
          await page.evaluate(() => window.__auditMotion?.setWheelActive(false));
          stickyStages.push({
            sig: stage.sig,
            innerHeight: height,
            stageWidth: width,
            pinTravelPx: Math.max(0, stage.endY - stage.startY),
            samples,
          });
          stageSnapshots.push({ stageSig: stage.sig, steps });
        }

        // Scroll profile 1: slow steady wheel scrub from top.
        await page.evaluate(() => {
          window.__auditMotion?.setSteady(false);
          window.__auditMotion?.setWheelActive(false);
          window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
        });
        await page.waitForTimeout(100);
        await page.evaluate(() => {
          window.__auditMotion?.setSteady(true);
          window.__auditMotion?.setWheelActive(true);
        });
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
        await page.evaluate(() => window.__auditMotion?.setWheelActive(false));

        // Full-page 0..maxScroll geometry stop sweep (catches lower-page asymmetric column voids and under-offset sticky slices).
        const columnVoidStops = [];
        if (maxScroll > 0) {
          const stopStepPx = Math.max(72, Math.round(height * 0.085));
          const maxStops = Math.min(84, Math.ceil(maxScroll / stopStepPx) + 1);
          for (let sIdx = 0; sIdx < maxStops; sIdx += 1) {
            const targetY = sIdx === maxStops - 1 ? maxScroll : Math.min(maxScroll, sIdx * stopStepPx);
            await page.evaluate((y) => {
              window.scrollTo({ top: y, left: 0, behavior: 'instant' });
              window.__baselineMotion?.ScrollTrigger?.update?.();
            }, targetY);
            await page.waitForTimeout(18);
            const stopSnap = await page.evaluate(samplePageStopInPage, width >= 1024);
            if (stopSnap) {
              if (Array.isArray(stopSnap.headerSlices) && stopSnap.headerSlices.length) {
                headerSlices.push(...stopSnap.headerSlices);
              }
              if (width >= 1024) {
                columnVoidStops.push({
                  scrollY: stopSnap.scrollY,
                  containers: stopSnap.containers,
                });
              }
            }
            if (targetY >= maxScroll) break;
          }
        }

        const rawTelemetry = await page.evaluate(() => window.__auditMotion?.exportTelemetry?.() || {});
        await captureBlankCheck('sweep-end');
        if (Array.isArray(rawTelemetry.imagePeaks) && rawTelemetry.imagePeaks.length > 0) {
          // Resolve true decoded pixel bounds for srcset/sizes images (DOM img.naturalWidth is density-normalized by sizes).
          rawTelemetry.imagePeaks = await page.evaluate(
            async (peaks) =>
              Promise.all(
                peaks.map((item) => {
                  if (!item?.src || /\.svg(?:[?#]|$)/i.test(item.src) || /^data:image\/svg\+xml/i.test(item.src)) {
                    return item;
                  }
                  return new Promise((resolve) => {
                    const probe = new Image();
                    let done = false;
                    const settle = (val) => {
                      if (done) return;
                      done = true;
                      clearTimeout(timer);
                      resolve(val);
                    };
                    const timer = setTimeout(() => settle(item), 4000);
                    probe.onload = () =>
                      settle({
                        ...item,
                        naturalWidth: probe.naturalWidth || item.naturalWidth,
                        naturalHeight: probe.naturalHeight || item.naturalHeight,
                      });
                    probe.onerror = () => settle(item);
                    probe.src = item.src;
                  });
                }),
              ),
            rawTelemetry.imagePeaks,
          );
        }
        await context.close();

        const rafStats = computeRafStats(rawTelemetry.rafDeltas);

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
            rafStats,
            stickyStages,
            stageSnapshots,
            headerSlices,
            columnVoidStops,
            filterProbes,
            reducedMotionElements,
            blankScreens,
          },
          { route, width, innerHeight: height, maxRafP95: options.maxRafP95 },
        );
        glitches.push(...routeGlitches);
        summaries.push({
          route,
          width,
          stagesAudited: stages.length,
          glitchCount: routeGlitches.length,
          rafP50Ms: rafStats.rafP50Ms,
          rafP95Ms: rafStats.rafP95Ms,
          rafMaxMs: rafStats.rafMaxMs,
          rafSamples: rafStats.rafSamples,
          isSoftwareRenderer: Boolean(rawTelemetry.gpu?.isSoftwareRenderer),
          peakActiveWebglCanvases: Number(rawTelemetry.gpu?.peakActiveWebglCanvases ?? 0),
          peakPlayingVideos: Number(rawTelemetry.gpu?.peakPlayingVideos ?? 0),
          peakConcurrentGpuPlates: Number(rawTelemetry.gpu?.peakConcurrentGpuPlates ?? 0),
        });
        hooks.progress?.(`${route} @ ${width}px: ${routeGlitches.length} glitch${routeGlitches.length === 1 ? '' : 'es'}`);

        // Fast 1280x800 laptop pinned-stage check when desktop stages exist and no laptop width was explicitly requested.
        if (options.laptop !== false && width > 1366 && !hasExplicitLaptopWidth && stages.length > 0) {
          const laptopWidth = 1280;
          const laptopHeight = heightForWidth(laptopWidth);
          const laptopCtx = await browser.newContext({
            viewport: { width: laptopWidth, height: laptopHeight },
            deviceScaleFactor: 1,
            reducedMotion: 'no-preference',
          });
          const laptopPage = await laptopCtx.newPage();
          await laptopPage.addInitScript(installMotionCollector);
          await laptopPage.goto(url, { waitUntil: 'load', timeout: 60000 });
          await laptopPage.waitForTimeout(350);
          await laptopPage.mouse.move(Math.round(laptopWidth / 2), Math.round(laptopHeight / 2));
          const laptopStages = await laptopPage.evaluate(discoverPinnedStagesInPage);
          const laptopSticky = [];
          const laptopSnaps = [];
          const laptopSlices = [];
          const laptopReleasePx = Math.round(laptopHeight * 0.55);
          for (const stage of laptopStages) {
            await laptopPage.evaluate((y) => window.scrollTo({ top: y, left: 0, behavior: 'instant' }), Math.max(0, stage.startY - 40));
            await laptopPage.waitForTimeout(100);
            const span = Math.max(200, stage.endY - stage.startY + laptopReleasePx);
            const stepsCount = Math.max(18, Math.min(44, Math.ceil(span / 55)));
            const dy = Math.max(16, Math.round(span / stepsCount));
            const samples = [];
            const steps = [];
            for (let s = 0; s <= stepsCount; s += 1) {
              const snap = await laptopPage.evaluate(samplePinnedStageInPage, stage.index);
              if (snap) {
                samples.push({
                  scrollY: snap.scrollY,
                  pinned: snap.pinned,
                  progress: snap.progress,
                  childStates: snap.childStates,
                  ...(snap.zSandwich ? { zSandwich: snap.zSandwich } : {}),
                });
                steps.push({
                  scrollY: snap.scrollY,
                  pinned: snap.pinned,
                  visibleTop: snap.visibleTop,
                  visibleBottom: snap.visibleBottom,
                  boxes: snap.boxes,
                  clipped: snap.clipped,
                });
                if (Array.isArray(snap.headerSlices) && snap.headerSlices.length) {
                  laptopSlices.push(...snap.headerSlices);
                }
              }
              if (s < stepsCount) {
                await laptopPage.mouse.wheel(0, dy);
                await laptopPage.waitForTimeout(20);
              }
            }
            laptopSticky.push({
              sig: stage.sig,
              innerHeight: laptopHeight,
              stageWidth: laptopWidth,
              pinTravelPx: Math.max(0, stage.endY - stage.startY),
              samples,
            });
            laptopSnaps.push({ stageSig: stage.sig, steps });
          }
          await laptopCtx.close();
          const laptopGlitches = evaluateMotionTelemetry(
            { stickyStages: laptopSticky, stageSnapshots: laptopSnaps, headerSlices: laptopSlices },
            { route, width: laptopWidth, innerHeight: laptopHeight },
          );
          glitches.push(...laptopGlitches);
          summaries.push({
            route,
            width: laptopWidth,
            stagesAudited: laptopStages.length,
            glitchCount: laptopGlitches.length,
          });
          hooks.progress?.(`${route} @ ${laptopWidth}x${laptopHeight}px (laptop): ${laptopGlitches.length} glitch${laptopGlitches.length === 1 ? '' : 'es'}`);
        }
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
    console.log('Usage: npm run audit:motion -- --base http://127.0.0.1:4321 --routes /,/about [--widths 1440,390] [--no-blank-check] [--max-raf-p95 45] [--json] [--out report.json]');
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
