#!/usr/bin/env node
/**
 * Scaffold for Motion Tier: impression (GSAP Astro runtime, FOUC-free head gate,
 * ticker-coupled Lenis smooth scroll by default, plus opt-in zero-clone PageCurtain
 * transitions, external Interlude transitions, WebGL budget tier, and CSS-only PinnedScene).
 * Dry-run by default; pass --apply to write files. Never modifies package.json or runs npm install.
 *
 * Usage:
 *   node scripts/setup-impression.mjs --target . [--no-lenis] [--transitions] [--transition curtain] [--webgl] [--css-scene] [--interlude-src ../interlude-src] [--force] [--apply] [--json]
 */

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const PINNED_LENIS = 'lenis@1.3.28';
export const PINNED_GSAP = 'gsap@3.15.1';
export const PINNED_OGL = 'ogl@1.0.11';
export const TESTED_INTERLUDE_COMMIT = '9754ce545a1528fdb73f7e10fdcceb29527d094f';
export const IMPRESSION_SCRIPT_BUDGET_KB = 260;
export const IMPRESSION_WEBGL_SCRIPT_BUDGET_KB = 300;

const VALID_TRANSITION_RE = /^[a-z0-9-]+$/;

export const MOTION_HEAD_ASTRO = `---
/**
 * FOUC-free opening gate for Motion Tier: impression.
 * Place inside <head> (slot="head" of SiteShell) before stylesheets or scripts.
 * Adds html.motion-prep synchronously only when motion is allowed and not in _edit mode,
 * exempts incoming Cross-Document View Transition shared-element morph plates so pagereveal
 * never snapshots opacity: 0, and provides a 2200ms CSS safety fallback for theatrical
 * 1.2s-1.8s arrivals if JS fails.
 */
---
<script is:inline>
  (() => {
    try {
      const root = document.documentElement;
      if (root.dataset.motionReady === 'true') return;
      const reduced =
        root.dataset.baselineReducedMotion === 'true' ||
        (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
      const editing = new URLSearchParams(location.search).has('_edit');
      if (!reduced && !editing) root.classList.add('motion-prep');
    } catch {}
  })();
</script>
<style is:global>
  @layer components {
    @media (prefers-reduced-motion: no-preference) {
      html.motion-prep:not([data-motion-ready="true"])
        [data-motion-opening]:not(
          [data-vt-morphed],
          [style*="view-transition-name"],
          [style*="view-transition-name"] *
        ):not(:has([style*="view-transition-name"])) {
        opacity: 0;
        animation: baseline-motion-reveal 0.01s linear 2200ms forwards;
      }

      @keyframes baseline-motion-reveal {
        to {
          opacity: 1;
          visibility: visible;
        }
      }
    }
  }
</style>
`;

export const MOTION_RUNTIME_TS = `/**
 * GSAP Astro runtime for Motion Tier: impression.
 * Registers ScrollTrigger, SplitText, CustomEase, and Flip inside gsap.context() and gsap.matchMedia(),
 * locks ticker lagSmoothing(0) for deterministic Lenis coupling, exposes scroll velocity, pointer quickTo,
 * and live --motion-* CSS token tuning, cleans up on astro:before-swap / BFCache pageshow, bypasses
 * EmDash _edit mode, and exposes window.__baselineMotion for design:review and audit:motion.
 */
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import { CustomEase } from 'gsap/CustomEase';
import { Flip } from 'gsap/Flip';

gsap.registerPlugin(ScrollTrigger, SplitText, CustomEase, Flip);
gsap.ticker.lagSmoothing(0);

export interface ScrollVelocityState {
  velocity: number;
  direction: -1 | 0 | 1;
  progress: number;
}

export interface MotionTuningState {
  scrub: number;
  parallax: number;
  lenisLerp: number;
}

export interface MagneticOptions {
  strengthX?: number;
  strengthY?: number;
  duration?: number;
  ease?: string;
  inner?: HTMLElement | null;
  innerFactor?: number;
}

export interface CursorFollowerOptions {
  scope?: HTMLElement | Document | Window | null;
  activeSelector?: string;
  offsetX?: number;
  offsetY?: number;
  duration?: number;
  ease?: string;
}

export interface CurtainStackOptions {
  under?: HTMLElement | string | null;
  underTarget?: HTMLElement | string | null;
  start?: string;
  end?: string;
  scrub?: number | boolean;
  recedeYPercent?: number;
  recedeScale?: number;
  flattenRadius?: boolean;
}

export interface ApertureExpandOptions {
  trigger?: HTMLElement | string | null;
  media?: HTMLElement | string | null | false;
  mediaFromScale?: number;
  insetBlock?: string;
  insetInline?: string;
  radius?: string;
  start?: string;
  end?: string;
  scrub?: number | boolean;
}

export interface GroundShiftOptions {
  insetBlock?: string;
  insetInline?: string;
  radius?: string;
  enterShare?: number;
  exitShare?: number;
  exitTuck?: boolean;
  start?: string;
  end?: string;
  scrub?: number | boolean;
}

export interface ZSandwichOptions {
  trigger?: HTMLElement | string | null;
  back?: HTMLElement | string | null;
  subject?: HTMLElement | string | null;
  front?: HTMLElement | string | null;
  minMedia?: string | false;
  start?: string;
  end?: string;
  scrub?: number | boolean;
  holdShare?: number;
  backX?: [number, number];
  backY?: [number, number];
  subjectX?: [number, number];
  subjectY?: [number, number];
  subjectScale?: [number, number];
  frontY?: [number, number];
}

export interface StageBeat {
  weight?: number;
  caption?: HTMLElement | string | null;
  enter?: (tl: gsap.core.Timeline, beatStart: number, beatDuration: number) => void;
}

export interface StageBeatsOptions {
  trigger?: HTMLElement | string | null;
  minMedia?: string | false;
  start?: string;
  end?: string;
  scrub?: number | boolean;
  holdShare?: number;
  captionShiftY?: number;
}

export interface MotionKit {
  gsap: typeof gsap;
  ScrollTrigger: typeof ScrollTrigger;
  SplitText: typeof SplitText;
  CustomEase: typeof CustomEase;
  Flip: typeof Flip;
  reducedMotion: boolean;
  scrollState: ScrollVelocityState;
  tuning: MotionTuningState;
  onScrollVelocity: (listener: (state: ScrollVelocityState) => void) => () => void;
  pointerTo: (target: gsap.TweenTarget, prop: string, varsOrDuration?: gsap.TweenVars | number, ease?: string) => gsap.QuickToFunc;
  magnetic: (el: HTMLElement | null, options?: MagneticOptions) => () => void;
  cursorFollower: (follower: HTMLElement | null, options?: CursorFollowerOptions) => () => void;
  curtainStack: (over: HTMLElement | string | null, options?: CurtainStackOptions) => () => void;
  apertureExpand: (target: HTMLElement | string | null, options?: ApertureExpandOptions) => () => void;
  groundShift: (section: HTMLElement | string | null, options?: GroundShiftOptions) => () => void;
  zSandwich: (stage: HTMLElement | string | null, options?: ZSandwichOptions) => () => void;
  stageBeats: (stage: HTMLElement | string | null, beats: readonly StageBeat[], options?: StageBeatsOptions) => () => void;
  scrubValue: (base?: number) => number;
  parallaxValue: (base: number) => number;
  isIncomingMorph: (element: Element | null) => boolean;
}

export type MotionRegistrar = (kit: MotionKit) => void | (() => void);

export interface BaselineMotionHandle {
  gsap: typeof gsap;
  ScrollTrigger: typeof ScrollTrigger;
  SplitText: typeof SplitText;
  CustomEase: typeof CustomEase;
  Flip: typeof Flip;
  scrollState: ScrollVelocityState;
  tuning: MotionTuningState;
  reinit: () => void;
  teardown: () => void;
  refresh: () => void;
}

declare global {
  interface Window {
    __baselineMotion?: BaselineMotionHandle;
    smoothScroll?: {
      options?: { lerp?: number };
      raf?: (time: number) => void;
      scrollTo?: (target: number | string | HTMLElement, options?: { immediate?: boolean; force?: boolean }) => void;
      stop?: () => void;
      start?: () => void;
      isStopped?: boolean;
    };
  }
}

export const scrollState: ScrollVelocityState = {
  velocity: 0,
  direction: 0,
  progress: 0,
};

export const tuning: MotionTuningState = {
  scrub: 1,
  parallax: 1,
  lenisLerp: 0.095,
};

const registrars = new Set<MotionRegistrar>();
const velocityListeners = new Set<(state: ScrollVelocityState) => void>();
let activeMatchMedia: gsap.MatchMedia | null = null;
let activeContext: gsap.Context | null = null;
let lenisListener: ((event: Event) => void) | null = null;
let nativeScrollListener: (() => void) | null = null;
let tuneListener: ((event: Event) => void) | null = null;
let listenersBound = false;
let currentDocumentMounted = false;
let retuneRafId = 0;
let lastScrollY = 0;
let lastScrollTs = 0;

function readNumericToken(style: CSSStyleDeclaration, name: string, fallback: number, min: number, max: number): number {
  const raw = Number.parseFloat(style.getPropertyValue(name).trim());
  if (!Number.isFinite(raw)) return fallback;
  return Math.min(max, Math.max(min, raw));
}

export function syncMotionTuning(): MotionTuningState {
  if (typeof window === 'undefined' || typeof document === 'undefined') return tuning;
  const style = window.getComputedStyle(document.documentElement);
  tuning.scrub = readNumericToken(style, '--motion-scrub', 1, 0, 4);
  tuning.parallax = readNumericToken(style, '--motion-parallax', 1, 0, 3);
  tuning.lenisLerp = readNumericToken(style, '--lenis-lerp', 0.095, 0.02, 0.35);
  if (window.smoothScroll?.options) {
    window.smoothScroll.options.lerp = tuning.lenisLerp;
  }
  return tuning;
}

function notifyVelocity(): void {
  for (const listener of velocityListeners) listener(scrollState);
}

export function onScrollVelocity(listener: (state: ScrollVelocityState) => void): () => void {
  velocityListeners.add(listener);
  return () => {
    velocityListeners.delete(listener);
  };
}

export function pointerTo(
  target: gsap.TweenTarget,
  prop: string,
  varsOrDuration: gsap.TweenVars | number = {},
  ease = 'power3.out',
): gsap.QuickToFunc {
  const opts: gsap.TweenVars =
    typeof varsOrDuration === 'number'
      ? { duration: varsOrDuration, ease }
      : { duration: 0.35, ease, ...varsOrDuration };
  return gsap.quickTo(target, prop, opts);
}

export function scrubValue(base = 1): number {
  return Number((base * tuning.scrub).toFixed(3));
}

export function parallaxValue(base: number): number {
  return Number((base * tuning.parallax).toFixed(3));
}

export function isIncomingMorph(element: Element | null): boolean {
  if (!element) return false;
  if (element.hasAttribute('data-vt-morphed') || element.closest('[data-vt-morphed]')) return true;
  const inlineStyle = element.getAttribute('style') || '';
  if (inlineStyle.includes('view-transition-name')) return true;
  return Boolean(
    element.closest('[style*="view-transition-name"]') ||
      element.querySelector('[data-vt-morphed], [style*="view-transition-name"]'),
  );
}

export function isEditMode(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  return new URLSearchParams(window.location.search).has('_edit') || Boolean(document.getElementById('emdash-toolbar'));
}

function isShellReducedMotion(): boolean {
  return typeof document !== 'undefined' && document.documentElement.dataset.baselineReducedMotion === 'true';
}

function canTrackFinePointer(reduced = false): boolean {
  if (reduced || isShellReducedMotion() || typeof window === 'undefined' || isEditMode()) return false;
  if (typeof window.matchMedia !== 'function') return false;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  return window.matchMedia('(hover: hover) and (pointer: fine)').matches;
}

export function magnetic(
  el: HTMLElement | null,
  options: MagneticOptions = {},
  reduced = false,
): () => void {
  if (!el || !canTrackFinePointer(reduced)) return () => {};
  const strengthX = Number.isFinite(options.strengthX) ? Number(options.strengthX) : 14;
  const strengthY = Number.isFinite(options.strengthY) ? Number(options.strengthY) : 10;
  const duration = Number.isFinite(options.duration) ? Number(options.duration) : 0.38;
  const ease = options.ease || 'power3.out';
  const inner = options.inner ?? null;
  const innerFactor = Number.isFinite(options.innerFactor) ? Number(options.innerFactor) : 0.45;

  const xTo = gsap.quickTo(el, 'x', { duration, ease });
  const yTo = gsap.quickTo(el, 'y', { duration, ease });
  const innerXTo = inner ? gsap.quickTo(inner, 'x', { duration, ease }) : null;
  const innerYTo = inner ? gsap.quickTo(inner, 'y', { duration, ease }) : null;

  let cachedRect: DOMRect | null = null;
  const invalidateRect = () => {
    cachedRect = null;
  };
  const controller = new AbortController();
  const { signal } = controller;

  el.addEventListener(
    'pointerenter',
    () => {
      cachedRect = el.getBoundingClientRect();
    },
    { passive: true, signal },
  );

  el.addEventListener(
    'pointermove',
    (event: PointerEvent) => {
      const rect = cachedRect ?? (cachedRect = el.getBoundingClientRect());
      if (rect.width <= 0 || rect.height <= 0) return;
      const nx = (event.clientX - rect.left) / rect.width - 0.5;
      const ny = (event.clientY - rect.top) / rect.height - 0.5;
      const dx = Math.max(-strengthX, Math.min(strengthX, nx * 2 * strengthX));
      const dy = Math.max(-strengthY, Math.min(strengthY, ny * 2 * strengthY));
      xTo(dx);
      yTo(dy);
      if (innerXTo && innerYTo) {
        innerXTo(dx * innerFactor);
        innerYTo(dy * innerFactor);
      }
    },
    { passive: true, signal },
  );

  const resetPosition = () => {
    cachedRect = null;
    xTo(0);
    yTo(0);
    if (innerXTo && innerYTo) {
      innerXTo(0);
      innerYTo(0);
    }
  };

  el.addEventListener('pointerleave', resetPosition, { passive: true, signal });
  el.addEventListener('pointercancel', resetPosition, { passive: true, signal });
  window.addEventListener('scroll', invalidateRect, { passive: true, signal });
  window.addEventListener('resize', invalidateRect, { passive: true, signal });

  return () => {
    controller.abort();
    gsap.killTweensOf(el);
    gsap.set(el, { clearProps: 'x,y' });
    if (inner) {
      gsap.killTweensOf(inner);
      gsap.set(inner, { clearProps: 'x,y' });
    }
  };
}

export function cursorFollower(
  follower: HTMLElement | null,
  options: CursorFollowerOptions = {},
  reduced = false,
): () => void {
  if (!follower || !canTrackFinePointer(reduced)) return () => {};
  const scopeEl = options.scope instanceof HTMLElement ? options.scope : null;
  const listenTarget: EventTarget = options.scope ?? window;
  const activeSelector = options.activeSelector || '[data-cursor], a[href], button';
  const offsetX = Number.isFinite(options.offsetX) ? Number(options.offsetX) : 0;
  const offsetY = Number.isFinite(options.offsetY) ? Number(options.offsetY) : 0;
  const duration = Number.isFinite(options.duration) ? Number(options.duration) : 0.28;
  const ease = options.ease || 'power3.out';

  const xTo = gsap.quickTo(follower, 'x', { duration, ease });
  const yTo = gsap.quickTo(follower, 'y', { duration, ease });
  const labelNode = follower.querySelector<HTMLElement>('[data-cursor-text]');
  const defaultLabel = labelNode?.textContent ?? '';
  let isFixed = window.getComputedStyle(follower).position === 'fixed';
  let cachedScopeRect: DOMRect | null = null;
  let visible = false;
  let lastLabel = defaultLabel;

  const invalidateRect = () => {
    cachedScopeRect = null;
  };
  const controller = new AbortController();
  const { signal } = controller;

  if (scopeEl) {
    scopeEl.addEventListener(
      'pointerenter',
      () => {
        isFixed = window.getComputedStyle(follower).position === 'fixed';
        cachedScopeRect = scopeEl.getBoundingClientRect();
      },
      { passive: true, signal },
    );
  }

  listenTarget.addEventListener(
    'pointermove',
    (rawEvent: Event) => {
      const event = rawEvent as PointerEvent;
      let tx = event.clientX + offsetX;
      let ty = event.clientY + offsetY;
      if (!isFixed && scopeEl) {
        const rect = cachedScopeRect ?? (cachedScopeRect = scopeEl.getBoundingClientRect());
        tx = event.clientX - rect.left + offsetX;
        ty = event.clientY - rect.top + offsetY;
      }
      if (!visible) {
        visible = true;
        gsap.set(follower, { x: tx, y: ty });
        follower.dataset.visible = 'true';
      } else {
        xTo(tx);
        yTo(ty);
      }
      const targetEl = event.target instanceof Element ? event.target.closest<HTMLElement>(activeSelector) : null;
      follower.dataset.active = targetEl ? 'true' : 'false';
      if (labelNode) {
        const labeledEl =
          event.target instanceof Element ? event.target.closest<HTMLElement>('[data-cursor-label]') : null;
        const scopedLabeledEl = labeledEl && (!scopeEl || scopeEl.contains(labeledEl)) ? labeledEl : null;
        const rawLabel =
          scopedLabeledEl?.dataset?.cursorLabel !== undefined
            ? scopedLabeledEl.dataset.cursorLabel
            : targetEl?.dataset?.cursorLabel;
        const nextLabel = rawLabel !== undefined ? rawLabel : defaultLabel;
        if (nextLabel !== lastLabel) {
          lastLabel = nextLabel;
          labelNode.textContent = nextLabel;
        }
      }
    },
    { passive: true, signal },
  );

  const hideTarget: EventTarget = scopeEl ?? document.documentElement;
  const onLeave = () => {
    visible = false;
    cachedScopeRect = null;
    follower.dataset.visible = 'false';
    follower.dataset.active = 'false';
  };
  hideTarget.addEventListener('pointerleave', onLeave, { passive: true, signal });
  window.addEventListener('scroll', invalidateRect, { passive: true, signal });
  window.addEventListener('resize', invalidateRect, { passive: true, signal });

  return () => {
    controller.abort();
    gsap.killTweensOf(follower);
    if (labelNode) {
      labelNode.textContent = defaultLabel;
    }
    delete follower.dataset.visible;
    delete follower.dataset.active;
  };
}

function resolveTarget(
  target: HTMLElement | Element | string | null | undefined,
  scope?: ParentNode | null,
): HTMLElement | null {
  if (!target) return null;
  if (typeof target === 'string') {
    const root = scope ?? (typeof document !== 'undefined' ? document : null);
    return root && typeof root.querySelector === 'function' ? root.querySelector<HTMLElement>(target) : null;
  }
  return typeof target === 'object' ? (target as HTMLElement) : null;
}

function canRunScrollMotion(reduced = false): boolean {
  if (reduced || isShellReducedMotion() || typeof window === 'undefined' || typeof document === 'undefined' || isEditMode()) return false;
  if (typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return false;
  }
  return true;
}

function resolveStageTrigger(
  el: HTMLElement,
  explicit?: HTMLElement | string | null,
): { triggerEl: HTMLElement; isTallTrack: boolean } {
  if (explicit) {
    const resolved = resolveTarget(explicit) ?? el;
    const isTall = resolved !== el || (resolved.offsetHeight || 0) > window.innerHeight * 1.3;
    return { triggerEl: resolved, isTallTrack: isTall };
  }
  let cand =
    (typeof el.closest === 'function' ? el.closest<HTMLElement>('[data-z-track], [data-sticky-stage]') : null) ?? el;
  if (
    typeof window.getComputedStyle === 'function' &&
    window.getComputedStyle(cand).position === 'sticky' &&
    cand.parentElement &&
    (cand.parentElement.offsetHeight || 0) > (cand.offsetHeight || 0) * 1.2
  ) {
    cand = cand.parentElement;
  }
  const isTall = cand !== el || (cand.offsetHeight || 0) > window.innerHeight * 1.3;
  return { triggerEl: cand, isTallTrack: isTall };
}

export function curtainStack(
  over: HTMLElement | string | null,
  options: CurtainStackOptions = {},
  reduced = false,
): () => void {
  const el = resolveTarget(over);
  if (!el || !canRunScrollMotion(reduced)) return () => {};
  const underEl = resolveTarget(options.under) ?? (el.previousElementSibling as HTMLElement | null);
  const plane =
    resolveTarget(options.underTarget, underEl) ??
    (underEl && typeof underEl.querySelector === 'function'
      ? underEl.querySelector<HTMLElement>('[data-curtain-under-plane]')
      : null);

  const tl = gsap.timeline({
    scrollTrigger: {
      trigger: el,
      start: options.start || 'clamp(top bottom)',
      end: options.end || 'clamp(top top)',
      scrub: options.scrub ?? scrubValue(0.35),
      invalidateOnRefresh: true,
    },
  });

  if (plane) {
    const yPct = options.recedeYPercent ?? 12;
    const scaleTo = options.recedeScale ?? 0.972;
    tl.to(
      plane,
      {
        yPercent: () => parallaxValue(yPct),
        scale: scaleTo,
        transformOrigin: '50% 50%',
        ease: 'none',
        duration: 1,
      },
      0,
    );
  }

  if (options.flattenRadius !== false) {
    tl.to(
      el,
      {
        borderStartStartRadius: '0px',
        borderStartEndRadius: '0px',
        ease: 'none',
        duration: 0.42,
      },
      0.58,
    );
  }

  return () => {
    tl.scrollTrigger?.kill();
    tl.kill();
    if (plane) gsap.set(plane, { clearProps: 'transform,transformOrigin' });
    if (options.flattenRadius !== false) {
      gsap.set(el, { clearProps: 'borderStartStartRadius,borderStartEndRadius' });
    }
  };
}

export function apertureExpand(
  target: HTMLElement | string | null,
  options: ApertureExpandOptions = {},
  reduced = false,
): () => void {
  const el = resolveTarget(target);
  if (!el || !canRunScrollMotion(reduced)) return () => {};
  const triggerEl = resolveTarget(options.trigger) ?? el;
  const docTop = triggerEl.getBoundingClientRect().top + window.scrollY;
  if (docTop < window.innerHeight * 0.85 && !options.start) {
    gsap.set(el, { clearProps: 'clipPath' });
    return () => {};
  }

  const insetBlock = options.insetBlock ?? '3.5%';
  const insetInline = options.insetInline ?? '3.8%';
  const radius = options.radius ?? '2.5rem';
  const fromClip = 'inset(' + insetBlock + ' ' + insetInline + ' round ' + radius + ')';
  const toClip = 'inset(0% 0% 0% 0% round 0px)';
  const mediaEl =
    options.media === false
      ? null
      : resolveTarget(options.media, el) ??
        (typeof el.querySelector === 'function'
          ? el.querySelector<HTMLElement>(
              options.mediaFromScale !== undefined
                ? '[data-aperture-media], picture, video, canvas, img'
                : '[data-aperture-media]',
            )
          : null);

  const tl = gsap.timeline({
    scrollTrigger: {
      trigger: triggerEl,
      start: options.start || 'clamp(top 94%)',
      end: options.end || 'clamp(top 26%)',
      scrub: options.scrub ?? scrubValue(0.4),
      invalidateOnRefresh: true,
    },
  });

  tl.fromTo(el, { clipPath: fromClip }, { clipPath: toClip, ease: 'none', duration: 1 }, 0);
  if (mediaEl) {
    const fromScale = Math.min(1.08, Math.max(1, options.mediaFromScale ?? 1.06));
    tl.fromTo(mediaEl, { scale: fromScale }, { scale: 1, ease: 'none', duration: 1 }, 0);
  }

  return () => {
    tl.scrollTrigger?.kill();
    tl.kill();
    gsap.set(el, { clearProps: 'clipPath' });
    if (mediaEl) gsap.set(mediaEl, { clearProps: 'transform' });
  };
}

export function groundShift(
  section: HTMLElement | string | null,
  options: GroundShiftOptions = {},
  reduced = false,
): () => void {
  const el = resolveTarget(section);
  if (!el || !canRunScrollMotion(reduced)) return () => {};
  const docTop = el.getBoundingClientRect().top + window.scrollY;
  const naturalShare = Math.min(
    0.32,
    Math.max(0.1, (window.innerHeight * 0.56) / Math.max(1, (el.offsetHeight || 0) + window.innerHeight * 0.88)),
  );
  const rawEnter =
    docTop < window.innerHeight * 0.85 && options.enterShare === undefined ? 0 : (options.enterShare ?? naturalShare);
  const rawExit = options.exitTuck === false ? 0 : (options.exitShare ?? naturalShare);
  const eShare = Number(Math.min(0.45, Math.max(0, rawEnter)).toFixed(4));
  const xShare = Number(Math.min(0.45, Math.max(0, rawExit)).toFixed(4));

  if (eShare === 0 && xShare === 0) {
    gsap.set(el, { clearProps: 'clipPath' });
    return () => {};
  }

  const insetBlock = options.insetBlock ?? '0%';
  const insetInline = options.insetInline ?? '3.6%';
  const radius = options.radius ?? '2.5rem';
  const closedClip = 'inset(' + insetBlock + ' ' + insetInline + ' round ' + radius + ')';
  const openClip = 'inset(0% 0% 0% 0% round 0px)';
  const holdDur = Number(Math.max(0, 1 - eShare - xShare).toFixed(4));

  const tl = gsap.timeline({
    scrollTrigger: {
      trigger: el,
      start: options.start || 'clamp(top 94%)',
      end: options.end || 'clamp(bottom 6%)',
      scrub: options.scrub ?? scrubValue(0.35),
      invalidateOnRefresh: true,
    },
  });

  if (eShare > 0) {
    tl.fromTo(el, { clipPath: closedClip }, { clipPath: openClip, ease: 'none', duration: eShare }, 0);
    if (holdDur > 0) {
      tl.to(el, { clipPath: openClip, ease: 'none', duration: holdDur }, eShare);
    }
  } else {
    gsap.set(el, { clipPath: openClip });
    if (holdDur > 0) {
      tl.fromTo(el, { clipPath: openClip }, { clipPath: openClip, ease: 'none', duration: holdDur }, 0);
    }
  }

  if (xShare > 0) {
    tl.to(el, { clipPath: closedClip, ease: 'none', duration: xShare }, Number((1 - xShare).toFixed(4)));
  }

  return () => {
    tl.scrollTrigger?.kill();
    tl.kill();
    gsap.set(el, { clearProps: 'clipPath' });
  };
}

export function zSandwich(
  stage: HTMLElement | string | null,
  options: ZSandwichOptions = {},
  reduced = false,
): () => void {
  const el = resolveTarget(stage);
  if (!el || !canRunScrollMotion(reduced)) return () => {};
  const minMedia = options.minMedia === undefined ? '(min-width: 64rem)' : options.minMedia;
  if (minMedia && typeof window.matchMedia === 'function' && !window.matchMedia(minMedia).matches) {
    return () => {};
  }

  const { triggerEl, isTallTrack } = resolveStageTrigger(el, options.trigger);
  const backEl =
    resolveTarget(options.back, el) ??
    (typeof el.querySelector === 'function' ? el.querySelector<HTMLElement>('[data-z-plane="back"]') : null);
  const subjectEl =
    resolveTarget(options.subject, el) ??
    (typeof el.querySelector === 'function' ? el.querySelector<HTMLElement>('[data-z-plane="subject"]') : null);
  const frontEl =
    resolveTarget(options.front, el) ??
    (typeof el.querySelector === 'function' ? el.querySelector<HTMLElement>('[data-z-plane="front"]') : null);

  const hold = Math.min(0.3, Math.max(0.08, options.holdShare ?? 0.18));
  const activeSpan = Number((1 - hold).toFixed(4));
  const settleDur = Number((1 - activeSpan).toFixed(4));

  const [backX0, backX1] = options.backX ?? [-12, 16];
  const [backY0, backY1] = options.backY ?? [10, -8];
  const [subX0, subX1] = options.subjectX ?? [10, -14];
  const [subY0, subY1] = options.subjectY ?? [14, -8];
  const [subS0, subS1] = options.subjectScale ?? [0.91, 1.05];
  const [frontY0, frontY1] = options.frontY ?? [14, 0];

  const tl = gsap.timeline({
    scrollTrigger: {
      trigger: triggerEl,
      start: options.start || (isTallTrack ? 'clamp(top top)' : 'clamp(top bottom)'),
      end: options.end || (isTallTrack ? 'clamp(bottom bottom)' : 'clamp(bottom top)'),
      scrub: options.scrub ?? scrubValue(0.45),
      invalidateOnRefresh: true,
    },
  });

  if (backEl) {
    const driftX = backX1 + (backX1 >= backX0 ? 1.5 : -1.5);
    const driftY = backY1 + (backY1 >= backY0 ? 1.5 : -1.5);
    tl.fromTo(
      backEl,
      { xPercent: () => parallaxValue(backX0), yPercent: () => parallaxValue(backY0) },
      { xPercent: () => parallaxValue(backX1), yPercent: () => parallaxValue(backY1), ease: 'none', duration: activeSpan },
      0,
    );
    tl.to(
      backEl,
      { xPercent: () => parallaxValue(driftX), yPercent: () => parallaxValue(driftY), ease: 'none', duration: settleDur },
      activeSpan,
    );
  }

  if (subjectEl) {
    const driftX = subX1 + (subX1 >= subX0 ? 1.5 : -1.5);
    const driftY = subY1 + (subY1 >= subY0 ? 1.5 : -1.5);
    const driftS = Number((subS1 + (subS1 >= subS0 ? 0.01 : -0.01)).toFixed(3));
    tl.fromTo(
      subjectEl,
      { xPercent: () => parallaxValue(subX0), yPercent: () => parallaxValue(subY0), scale: subS0 },
      {
        xPercent: () => parallaxValue(subX1),
        yPercent: () => parallaxValue(subY1),
        scale: subS1,
        ease: 'none',
        duration: activeSpan,
      },
      0,
    );
    tl.to(
      subjectEl,
      {
        xPercent: () => parallaxValue(driftX),
        yPercent: () => parallaxValue(driftY),
        scale: driftS,
        ease: 'none',
        duration: settleDur,
      },
      activeSpan,
    );
  }

  if (frontEl) {
    const driftY = frontY1 - 1.5;
    tl.fromTo(
      frontEl,
      { yPercent: () => parallaxValue(frontY0) },
      { yPercent: () => parallaxValue(frontY1), ease: 'none', duration: activeSpan },
      0,
    );
    tl.to(frontEl, { yPercent: () => parallaxValue(driftY), ease: 'none', duration: settleDur }, activeSpan);
  }

  return () => {
    tl.scrollTrigger?.kill();
    tl.kill();
    for (const node of [backEl, subjectEl, frontEl]) {
      if (node) gsap.set(node, { clearProps: 'transform' });
    }
  };
}

export function stageBeats(
  stage: HTMLElement | string | null,
  beats: readonly StageBeat[],
  options: StageBeatsOptions = {},
  reduced = false,
): () => void {
  const el = resolveTarget(stage);
  if (!el || !Array.isArray(beats) || beats.length === 0 || !canRunScrollMotion(reduced)) return () => {};
  const minMedia = options.minMedia === undefined ? '(min-width: 64rem)' : options.minMedia;
  if (minMedia && typeof window.matchMedia === 'function' && !window.matchMedia(minMedia).matches) {
    return () => {};
  }

  const { triggerEl, isTallTrack } = resolveStageTrigger(el, options.trigger);
  const hold = Math.min(0.3, Math.max(0.08, options.holdShare ?? 0.18));
  const activeSpan = Number((1 - hold).toFixed(4));
  const shiftY = options.captionShiftY ?? 12;

  const weights = beats.map((b) => (Number.isFinite(b?.weight) && Number(b.weight) > 0 ? Number(b.weight) : 1));
  const totalWeight = weights.reduce((acc, w) => acc + w, 0) || 1;
  const captions = beats.map((b) => resolveTarget(b?.caption, el));

  captions.forEach((cap, idx) => {
    if (!cap) return;
    if (idx === 0) {
      gsap.set(cap, { opacity: 1, y: 0, pointerEvents: 'auto', visibility: 'visible' });
    } else {
      gsap.set(cap, { opacity: 0, y: shiftY, pointerEvents: 'none', visibility: 'hidden' });
    }
  });

  const tl = gsap.timeline({
    scrollTrigger: {
      trigger: triggerEl,
      start: options.start || (isTallTrack ? 'clamp(top top)' : 'clamp(top bottom)'),
      end: options.end || (isTallTrack ? 'clamp(bottom bottom)' : 'clamp(bottom top)'),
      scrub: options.scrub ?? scrubValue(0.42),
      invalidateOnRefresh: true,
    },
  });

  let cursor = 0;
  const spans: Array<{ start: number; dur: number; end: number }> = [];
  for (let i = 0; i < beats.length; i += 1) {
    const dur = Number(((weights[i] / totalWeight) * activeSpan).toFixed(4));
    const start = Number(cursor.toFixed(4));
    const end = i === beats.length - 1 ? activeSpan : Number((start + dur).toFixed(4));
    spans.push({ start, dur: Number((end - start).toFixed(4)), end });
    cursor = end;
  }

  for (let i = 0; i < beats.length; i += 1) {
    const { start, dur, end } = spans[i];
    beats[i]?.enter?.(tl, start, dur);
    if (i < beats.length - 1) {
      const boundary = end;
      const minAdjDur = Math.min(dur, spans[i + 1].dur);
      const fadeHalf = Number(Math.min(0.028, minAdjDur * 0.16).toFixed(4));
      const outCap = captions[i];
      const inCap = captions[i + 1];
      if (outCap && fadeHalf > 0) {
        tl.fromTo(
          outCap,
          { opacity: 1, y: 0, pointerEvents: 'auto', visibility: 'visible' },
          { opacity: 0, y: -shiftY, pointerEvents: 'none', visibility: 'hidden', ease: 'none', duration: fadeHalf, immediateRender: false },
          Number(Math.max(0, boundary - fadeHalf).toFixed(4)),
        );
      }
      if (inCap && fadeHalf > 0) {
        tl.fromTo(
          inCap,
          { opacity: 0, y: shiftY, pointerEvents: 'none', visibility: 'hidden' },
          { opacity: 1, y: 0, pointerEvents: 'auto', visibility: 'visible', ease: 'none', duration: fadeHalf, immediateRender: false },
          boundary,
        );
      }
    }
  }

  if (tl.duration() < 1) {
    tl.to({}, { duration: Number((1 - tl.duration()).toFixed(4)) }, tl.duration());
  }

  return () => {
    tl.scrollTrigger?.kill();
    tl.kill();
    for (const cap of captions) {
      if (cap) gsap.set(cap, { clearProps: 'opacity,transform,pointerEvents,visibility' });
    }
  };
}

function markMotionReady(): void {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.motionReady = 'true';
  document.documentElement.classList.remove('motion-prep');
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('baseline:motion-ready'));
  }
}

export function teardownMotion(): void {
  currentDocumentMounted = false;
  if (retuneRafId && typeof window !== 'undefined') {
    window.cancelAnimationFrame(retuneRafId);
    retuneRafId = 0;
  }
  if (lenisListener && typeof window !== 'undefined') {
    window.removeEventListener('baseline:lenis', lenisListener);
    lenisListener = null;
  }
  if (nativeScrollListener && typeof window !== 'undefined') {
    window.removeEventListener('scroll', nativeScrollListener);
    nativeScrollListener = null;
  }
  if (tuneListener && typeof window !== 'undefined') {
    window.removeEventListener('baseline:tune', tuneListener);
    tuneListener = null;
  }
  velocityListeners.clear();
  if (activeMatchMedia) {
    activeMatchMedia.revert();
    activeMatchMedia = null;
  }
  if (activeContext) {
    activeContext.revert();
    activeContext = null;
  }
  for (const trigger of ScrollTrigger.getAll()) {
    trigger.kill();
  }
}

export function initMotion(options: { retune?: boolean } = {}): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const isRetune = Boolean(options.retune);
  const savedScrollY = isRetune ? window.scrollY : 0;
  const wasPaused = isRetune && gsap.globalTimeline.paused();
  syncMotionTuning();
  window.__baselineMotion = { gsap, ScrollTrigger, SplitText, CustomEase, Flip, scrollState, tuning, reinit: () => initMotion({ retune: true }), teardown: () => teardownMotion(), refresh: () => { ScrollTrigger.refresh(); ScrollTrigger.update(); } };

  teardownMotion();

  if (isEditMode()) {
    currentDocumentMounted = true;
    markMotionReady();
    return;
  }

  const priorTimelineChildren = isRetune
    ? new Set(gsap.globalTimeline.getChildren(false, true, true))
    : null;

  activeContext = gsap.context(() => {
    activeMatchMedia = gsap.matchMedia();
    activeMatchMedia.add(
      {
        full: '(prefers-reduced-motion: no-preference)',
        reduce: '(prefers-reduced-motion: reduce)',
      },
      (context: gsap.Context) => {
        const reducedMotion = Boolean(context.conditions?.reduce) || isShellReducedMotion();
        const cleanups: Array<() => void> = [];

        const beforeReducedChildren = reducedMotion
          ? new Set(gsap.globalTimeline.getChildren(false, true, true))
          : null;

        if (reducedMotion) {
          gsap.set('[data-motion-opening]', { clearProps: 'opacity,transform,visibility,clipPath' });
        }

        const kit: MotionKit = {
          gsap,
          ScrollTrigger,
          SplitText,
          CustomEase,
          Flip,
          reducedMotion,
          scrollState,
          tuning,
          onScrollVelocity,
          pointerTo,
          magnetic: (el, opts) => {
            const stop = magnetic(el, opts, reducedMotion);
            cleanups.push(stop);
            return stop;
          },
          cursorFollower: (follower, opts) => {
            const stop = cursorFollower(follower, opts, reducedMotion);
            cleanups.push(stop);
            return stop;
          },
          curtainStack: (over, opts) => {
            const stop = curtainStack(over, opts, reducedMotion);
            cleanups.push(stop);
            return stop;
          },
          apertureExpand: (target, opts) => {
            const stop = apertureExpand(target, opts, reducedMotion);
            cleanups.push(stop);
            return stop;
          },
          groundShift: (section, opts) => {
            const stop = groundShift(section, opts, reducedMotion);
            cleanups.push(stop);
            return stop;
          },
          zSandwich: (stage, opts) => {
            const stop = zSandwich(stage, opts, reducedMotion);
            cleanups.push(stop);
            return stop;
          },
          stageBeats: (stage, beats, opts) => {
            const stop = stageBeats(stage, beats, opts, reducedMotion);
            cleanups.push(stop);
            return stop;
          },
          scrubValue,
          parallaxValue,
          isIncomingMorph,
        };

        for (const setup of registrars) {
          const cleanup = setup(kit);
          if (typeof cleanup === 'function') cleanups.push(cleanup);
        }

        if (reducedMotion && beforeReducedChildren) {
          for (const st of ScrollTrigger.getAll()) {
            st.kill();
          }
          for (const child of gsap.globalTimeline.getChildren(false, true, true)) {
            if (!beforeReducedChildren.has(child)) {
              const anim = child as gsap.core.Animation & { repeat?: () => number };
              if (typeof anim.repeat === 'function' && anim.repeat() === -1) {
                anim.pause(0);
              } else {
                anim.progress(1);
                anim.pause();
              }
            }
          }
          gsap.set('[data-motion-opening]', { clearProps: 'opacity,transform,visibility,clipPath' });
        }

        return () => {
          for (const cleanup of cleanups) cleanup();
        };
      },
    );
  });

  let sawLenis = false;
  lenisListener = (event: Event) => {
    sawLenis = true;
    const detail = (event as CustomEvent<{ velocity?: number; direction?: number; progress?: number }>).detail;
    if (detail && typeof detail === 'object') {
      const v = Number(detail.velocity ?? 0);
      scrollState.velocity = Number.isFinite(v) ? v : 0;
      const d = Number(detail.direction ?? 0);
      scrollState.direction = d > 0 ? 1 : d < 0 ? -1 : 0;
      const p = Number(detail.progress ?? scrollState.progress);
      scrollState.progress = Number.isFinite(p) ? p : 0;
      notifyVelocity();
    }
    ScrollTrigger.update();
  };
  window.addEventListener('baseline:lenis', lenisListener);

  lastScrollY = window.scrollY;
  lastScrollTs = performance.now();
  nativeScrollListener = () => {
    const smooth = (window as Window & { smoothScroll?: { isStopped?: boolean } }).smoothScroll;
    if (sawLenis && smooth && !smooth.isStopped) return;
    const now = performance.now();
    const dt = Math.max(1, now - lastScrollTs);
    const dy = window.scrollY - lastScrollY;
    lastScrollY = window.scrollY;
    lastScrollTs = now;
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    scrollState.velocity = (dy / dt) * 16.67;
    scrollState.direction = dy > 0 ? 1 : dy < 0 ? -1 : 0;
    scrollState.progress = Math.min(1, Math.max(0, window.scrollY / maxScroll));
    notifyVelocity();
  };
  window.addEventListener('scroll', nativeScrollListener, { passive: true });

  tuneListener = (rawEvent: Event) => {
    const detail = (rawEvent as CustomEvent<{ property?: string; reset?: boolean }>).detail;
    const prevScrub = tuning.scrub;
    const prevParallax = tuning.parallax;
    syncMotionTuning();
    if (detail?.property === '--lenis-lerp' && !detail?.reset) {
      return;
    }
    if (tuning.scrub !== prevScrub || tuning.parallax !== prevParallax || detail?.reset) {
      if (!retuneRafId) {
        retuneRafId = window.requestAnimationFrame(() => {
          retuneRafId = 0;
          initMotion({ retune: true });
        });
      }
      return;
    }
    ScrollTrigger.refresh();
  };
  window.addEventListener('baseline:tune', tuneListener);

  currentDocumentMounted = true;
  if (isRetune && priorTimelineChildren) {
    const retuneReduced =
      isShellReducedMotion() ||
      (typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    if (wasPaused) gsap.globalTimeline.paused(false);
    if (!retuneReduced) {
      for (const child of gsap.globalTimeline.getChildren(false, true, true)) {
        const anim = child as gsap.core.Animation & { scrollTrigger?: unknown; repeat?: () => number };
        if (!priorTimelineChildren.has(child) && !anim.scrollTrigger) {
          if (typeof anim.repeat === 'function' && anim.repeat() === -1) continue;
          child.progress(1);
        }
      }
    }
    window.smoothScroll?.scrollTo?.(savedScrollY, { immediate: true, force: true });
    window.scrollTo({ top: savedScrollY, behavior: 'instant' });
    ScrollTrigger.refresh();
    ScrollTrigger.update();
    for (const opening of document.querySelectorAll<HTMLElement>('[data-motion-opening]')) {
      if (window.getComputedStyle(opening).opacity === '0') {
        gsap.set(opening, { opacity: 1, clearProps: 'visibility' });
      }
    }
    if (wasPaused) {
      for (const st of ScrollTrigger.getAll()) {
        const scrubTween = (st as unknown as { getTween?: () => gsap.core.Tween | undefined }).getTween?.();
        if (scrubTween) scrubTween.progress(1);
      }
      gsap.globalTimeline.paused(true);
    }
  }
  markMotionReady();
  if (!isRetune) {
    document.fonts?.ready?.then(() => ScrollTrigger.refresh()).catch(() => {});
  }
}

export function registerMotion(setup: MotionRegistrar): () => void {
  registrars.add(setup);
  if (typeof document !== 'undefined' && document.documentElement.dataset.motionReady === 'true') {
    initMotion();
  }
  return () => {
    registrars.delete(setup);
  };
}

function bindLifecycle(): void {
  if (listenersBound || typeof window === 'undefined' || typeof document === 'undefined') return;
  listenersBound = true;
  document.addEventListener('astro:before-swap', (rawEvent: Event) => {
    // Detach CSS Scroll-Driven Animations (e.g. PinnedScene view-timeline-name) before
    // ClientRouter DOM replacement so WebKit's compositor never dereferences a torn-down ViewTimeline.
    for (const el of document.querySelectorAll<HTMLElement>('.impression-scene, .impression-scene__title, .impression-scene__plate')) {
      el.style.animation = 'none';
      el.style.setProperty('view-timeline-name', 'none');
    }
    try {
      for (const anim of document.getAnimations?.() ?? []) {
        const tl = (anim as Animation & { timeline?: { subject?: Element; source?: Element } }).timeline;
        if (tl && ('subject' in tl || 'source' in tl)) {
          const target = (anim.effect as KeyframeEffect | null)?.target;
          if (target instanceof HTMLElement) target.style.animation = 'none';
          if (tl.subject instanceof HTMLElement) tl.subject.style.setProperty('view-timeline-name', 'none');
        }
      }
    } catch { /* ignore unsupported getAnimations/ViewTimeline inspection */ }
    teardownMotion();
    const newDoc = (rawEvent as Event & { newDocument?: Document }).newDocument;
    if (newDoc?.documentElement) {
      const reduced =
        isShellReducedMotion() ||
        Boolean(newDoc.documentElement.dataset.baselineReducedMotion === 'true') ||
        (typeof window.matchMedia === 'function' &&
          window.matchMedia('(prefers-reduced-motion: reduce)').matches);
      if (!reduced && !isEditMode()) {
        delete newDoc.documentElement.dataset.motionReady;
        newDoc.documentElement.classList.add('motion-prep');
      }
    }
  });
  window.addEventListener('baseline:reduced-motion', () => {
    initMotion({ retune: true });
  });
  document.addEventListener('astro:page-load', () => {
    if (currentDocumentMounted) {
      ScrollTrigger.refresh();
      return;
    }
    initMotion();
  });
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) initMotion();
  });
  window.addEventListener('pagehide', teardownMotion);
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => initMotion(), { once: true });
  } else {
    initMotion();
  }
}

bindLifecycle();

export { gsap, ScrollTrigger, SplitText, CustomEase, Flip };
`;

export const SMOOTH_SCROLL_ASTRO = `---
/**
 * Ticker-coupled Lenis smooth scrolling for Motion Tier: impression.
 * Driven by gsap.ticker with autoRaf: false and lagSmoothing(0) so ScrollTrigger pins,
 * scrubs, and momentum never fight a second requestAnimationFrame loop.
 */
---
<script>
  import Lenis from 'lenis';
  import 'lenis/dist/lenis.css';

  type GsapTicker = {
    add: (fn: (time: number) => void) => void;
    remove: (fn: (time: number) => void) => void;
    lagSmoothing: (threshold: number, adjustedLag?: number) => void;
  };

  const w = window as unknown as Window & {
    smoothScroll?: Lenis;
    __baselineMotion?: { gsap?: { ticker?: GsapTicker } };
  };
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const isReducedMotion = () =>
    reducedMotion.matches || document.documentElement.dataset.baselineReducedMotion === 'true';

  const readLerp = () => {
    const raw = Number.parseFloat(
      window.getComputedStyle(document.documentElement).getPropertyValue('--lenis-lerp').trim(),
    );
    if (!Number.isFinite(raw)) return 0.095;
    return Math.min(0.35, Math.max(0.02, raw));
  };

  // With PageCurtain or Interlude transitions: pause inertia while the curtain covers the viewport.
  const covered = () => {
    const layer = document.querySelector<HTMLElement>('[data-interlude], [data-page-curtain]');
    return Boolean(layer && layer.dataset.state && layer.dataset.state !== 'idle');
  };

  let detachTicker: (() => void) | null = null;

  function stopInstance() {
    if (detachTicker) {
      detachTicker();
      detachTicker = null;
    }
    w.smoothScroll?.destroy();
    w.smoothScroll = undefined;
  }

  function bindDriver(lenis: Lenis) {
    let rafId = 0;
    let activeTicker: GsapTicker | null = null;
    const driveTicker = (time: number) => {
      lenis.raf(time * 1000);
    };

    const promoteToGsapTicker = () => {
      const ticker = w.__baselineMotion?.gsap?.ticker;
      if (!ticker || activeTicker === ticker) return false;
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      activeTicker = ticker;
      ticker.lagSmoothing(0);
      ticker.add(driveTicker);
      return true;
    };

    const onMotionReady = () => {
      promoteToGsapTicker();
    };

    if (!promoteToGsapTicker()) {
      window.addEventListener('baseline:motion-ready', onMotionReady, { once: true });
      const loop = (now: number) => {
        if (activeTicker) return;
        lenis.raf(now);
        rafId = requestAnimationFrame(loop);
      };
      rafId = requestAnimationFrame(loop);
    }

    detachTicker = () => {
      window.removeEventListener('baseline:motion-ready', onMotionReady);
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      if (activeTicker) {
        activeTicker.remove(driveTicker);
        activeTicker = null;
      }
    };
  }

  function start() {
    if (reducedMotion.matches) return;
    if (document.documentElement.dataset.baselineReducedMotion === 'true') return;
    // The visual editor scrolls natively (check _edit client-side too, because Astro.cache ignores query strings).
    if (new URLSearchParams(location.search).has('_edit') || document.getElementById('emdash-toolbar')) return;
    stopInstance();
    const lenis = new Lenis({
      autoRaf: false,
      lerp: readLerp(),
      anchors: true,
      allowNestedScroll: true,
      stopInertiaOnNavigate: true,
    });
    lenis.on('scroll', (event: unknown) => {
      window.dispatchEvent(new CustomEvent('baseline:lenis', { detail: event }));
    });
    w.smoothScroll = lenis;
    bindDriver(lenis);
    if (covered()) {
      w.smoothScroll.stop();
      // Keep Lenis inertia paused without applying html.lenis-stopped (overflow: clip),
      // which crashes WebKit's ViewTransition root snapshot inside iframes.
      document.documentElement.classList.remove('lenis-stopped');
    }
  }

  const isExternallyPaused = () => document.documentElement.dataset.baselineMotionPaused === 'true';
  const syncReducedMotion = () => {
    stopInstance();
    if (!isReducedMotion()) {
      start();
      if (isExternallyPaused()) w.smoothScroll?.stop();
    }
  };

  start();
  reducedMotion.addEventListener?.('change', syncReducedMotion);
  window.addEventListener('baseline:reduced-motion', syncReducedMotion);
  window.addEventListener('baseline:tune', () => {
    if (w.smoothScroll?.options) {
      w.smoothScroll.options.lerp = readLerp();
    }
  });
  document.addEventListener('astro:before-preparation', (rawEvent) => {
    w.smoothScroll?.stop();
    document.documentElement.classList.remove('lenis-stopped');
    const signal = (rawEvent as Event & { signal?: AbortSignal }).signal;
    signal?.addEventListener(
      'abort',
      () => {
        queueMicrotask(() => {
          if (!covered() && !isExternallyPaused()) w.smoothScroll?.start();
        });
      },
      { once: true },
    );
  });
  document.addEventListener('astro:before-swap', stopInstance);
  document.addEventListener('astro:after-swap', () => {
    stopInstance();
    start();
    if (isExternallyPaused()) w.smoothScroll?.stop();
  });
  window.addEventListener('pagehide', stopInstance);
  window.addEventListener('pageshow', (event) => {
    if (event.persisted && !isReducedMotion()) {
      if (!w.smoothScroll) start();
      if (!covered() && !isExternallyPaused()) w.smoothScroll?.start();
      else if (isExternallyPaused()) w.smoothScroll?.stop();
    }
  });
  document.addEventListener('interlude:idle', () => {
    if (!isExternallyPaused()) w.smoothScroll?.start();
  });
  document.addEventListener('page-curtain:idle', () => {
    if (!isExternallyPaused()) w.smoothScroll?.start();
  });
</script>
`;

export function renderPageCurtainAstro(defaultMode = 'curtain') {
  if (!VALID_TRANSITION_RE.test(defaultMode)) {
    throw new Error(`Invalid transition name: ${defaultMode}`);
  }
  return `---
/**
 * Self-contained GSAP PageCurtain for Astro <ClientRouter /> on Motion Tier: impression.
 * Zero external clone required. Preserves persistent surfaces (transition:persist) and
 * cross-route continuity while bypassing EmDash ?_edit mode, reduced-motion preferences,
 * and shared-element [data-vt-card] morph clicks.
 */
interface Props {
  mode?: 'curtain' | 'wipe' | 'fade' | string;
  duration?: number;
}

const { mode = '${defaultMode}', duration = 0.46 } = Astro.props;
---
<div
  class="page-curtain"
  data-page-curtain
  data-mode={mode}
  data-duration={String(duration)}
  data-state="idle"
  aria-hidden="true"
  transition:persist="baseline-page-curtain"
></div>

<style is:global>
  @layer components {
    .page-curtain {
      position: fixed;
      inset: 0;
      z-index: var(--z-overlay, 9999);
      pointer-events: none;
      background: var(--page-curtain-color, var(--interlude-color, var(--color-surface-emphasis, var(--color-text))));
      opacity: 0;
      transform: scaleY(0);
      transform-origin: bottom center;
      will-change: transform, opacity;
    }

    html:has(.page-curtain:not([data-state="idle"]))::view-transition-old(root),
    html:has(.page-curtain:not([data-state="idle"]))::view-transition-new(root) {
      animation: none;
      mix-blend-mode: normal;
    }

    html:has(.page-curtain:not([data-state="idle"])) :is([data-sticky-header][data-vt-header], [data-astro-transition-scope]) {
      view-transition-name: none !important;
    }

    html[data-astro-transition-fallback]:has(.page-curtain:not([data-state="idle"])),
    html[data-astro-transition-fallback]:has(.page-curtain:not([data-state="idle"])) body {
      animation: none !important;
      opacity: 1 !important;
      transform: none !important;
    }

    html[data-astro-transition-fallback]:has(.page-curtain:not([data-state="idle"])) [data-astro-transition-scope] {
      animation: none !important;
    }

    @media (prefers-reduced-motion: reduce) {
      .page-curtain {
        display: none !important;
      }
    }

    html[data-baseline-reduced-motion="true"] .page-curtain {
      display: none !important;
    }
  }
</style>

<script>
  type CurtainWindow = typeof window & {
    __baselinePageCurtainBound?: boolean;
    __baselineMotion?: {
      gsap?: {
        killTweensOf: (target: Element) => void;
        set: (target: Element, vars: Record<string, unknown>) => void;
        to: (target: Element, vars: Record<string, unknown>) => unknown;
      };
    };
  };

  const w = window as CurtainWindow;

  if (!w.__baselinePageCurtainBound) {
    w.__baselinePageCurtainBound = true;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const isReducedMotion = () =>
      reducedMotion.matches || document.documentElement.dataset.baselineReducedMotion === 'true';
    let activeNavId = 0;
    let activeTweenController: AbortController | null = null;

    const inEditMode = () =>
      new URLSearchParams(location.search).has('_edit') || Boolean(document.getElementById('emdash-toolbar'));

    const getLayer = () => document.querySelector<HTMLElement>('[data-page-curtain]');

    const cancelActiveTween = (layer: HTMLElement | null) => {
      if (activeTweenController) {
        activeTweenController.abort();
        activeTweenController = null;
      }
      if (layer) {
        w.__baselineMotion?.gsap?.killTweensOf(layer);
      }
    };

    const resetLayer = (layer: HTMLElement | null) => {
      cancelActiveTween(layer);
      if (!layer) return;
      layer.style.opacity = '0';
      layer.style.transform = 'scaleY(0)';
      layer.dataset.state = 'idle';
      document.dispatchEvent(new CustomEvent('page-curtain:idle'));
    };

    const samePath = (a: string, b: string): boolean => {
      try {
        const ua = new URL(a, location.href);
        const ub = new URL(b, location.href);
        return ua.origin === ub.origin && ua.pathname === ub.pathname;
      } catch {
        return false;
      }
    };

    const isMorphSource = (source: Element | null | undefined): boolean => {
      if (!source) return false;
      const direct = source.closest('[data-vt-card], .card, .index-list__row');
      if (direct) {
        return Boolean(
          direct.querySelector('[data-vt-media], .card-media, .index-list__preview, [data-vt-title], [data-vt-part]'),
        );
      }
      const anchor = source instanceof HTMLAnchorElement ? source : source.closest<HTMLAnchorElement>('a[href]');
      if (!anchor) return false;
      let cur = anchor.parentElement;
      for (let step = 0; cur && step < 3; step += 1, cur = cur.parentElement) {
        if (!cur.querySelector('[data-vt-media], .card-media, .index-list__preview, [data-vt-title], [data-vt-part]')) {
          continue;
        }
        const anchors = Array.from(cur.querySelectorAll<HTMLAnchorElement>('a[href]'));
        if (anchors.length > 0 && anchors.every((el) => samePath(el.href, anchor.href))) return true;
      }
      return false;
    };

    const isReverseMorphNavigation = (event: {
      direction?: string;
      navigationType?: string;
      sourceElement?: Element | null;
    }): boolean => {
      if (!document.querySelector('[data-vt-hero-media], [data-vt-hero-title], [data-vt-hero-part]')) {
        return false;
      }
      const isTraverseBack =
        event.navigationType === 'traverse' && (event.direction === 'back' || event.direction === 'backward');
      const overrideDir = event.sourceElement?.closest('[data-vt-direction]')?.getAttribute('data-vt-direction');
      const isOverrideBack = overrideDir === 'back' || overrideDir === 'backward';
      return isTraverseBack || isOverrideBack;
    };

    const runTween = (
      layer: HTMLElement,
      fromVars: Record<string, unknown> | null,
      toVars: Record<string, unknown>,
      durationSec: number,
      externalSignal?: AbortSignal,
    ) =>
      new Promise<void>((resolve) => {
        if (externalSignal?.aborted) {
          resolve();
          return;
        }
        cancelActiveTween(layer);
        const tweenController = new AbortController();
        activeTweenController = tweenController;
        const gsapInstance = w.__baselineMotion?.gsap;
        let timerId = 0;
        let settled = false;

        const finish = () => {
          if (settled) return;
          settled = true;
          if (timerId) {
            window.clearTimeout(timerId);
            timerId = 0;
          }
          if (activeTweenController === tweenController) {
            activeTweenController = null;
          }
          externalSignal?.removeEventListener('abort', onAbort);
          tweenController.signal.removeEventListener('abort', onAbort);
          resolve();
        };

        const onAbort = () => {
          gsapInstance?.killTweensOf(layer);
          finish();
        };

        externalSignal?.addEventListener('abort', onAbort, { once: true });
        tweenController.signal.addEventListener('abort', onAbort, { once: true });

        if (gsapInstance) {
          // force3D: false prevents WebKit's compositor from crashing when reparenting a
          // transition:persist fixed 3D-promoted layer across a ClientRouter swap alongside Lenis.
          if (fromVars) {
            gsapInstance.set(layer, { ...fromVars, force3D: false });
          } else if (typeof toVars.transformOrigin === 'string') {
            gsapInstance.set(layer, { transformOrigin: toVars.transformOrigin, force3D: false });
          }
          gsapInstance.to(layer, {
            ...toVars,
            force3D: false,
            duration: durationSec,
            ease: 'power3.inOut',
            onComplete: finish,
            onInterrupt: finish,
          });
          return;
        }

        if (typeof toVars.transformOrigin === 'string') {
          layer.style.transformOrigin = toVars.transformOrigin;
        }
        Object.assign(layer.style, {
          opacity: String(toVars.opacity ?? 1),
          transform:
            toVars.scaleX !== undefined && toVars.scaleY !== undefined
              ? \`scale(\${toVars.scaleX}, \${toVars.scaleY})\`
              : toVars.scaleX !== undefined
                ? \`scaleX(\${toVars.scaleX})\`
                : toVars.scaleY !== undefined
                  ? \`scaleY(\${toVars.scaleY})\`
                  : 'none',
        });
        timerId = window.setTimeout(finish, Math.round(durationSec * 1000));
      });

    document.addEventListener('astro:before-preparation', (rawEvent) => {
      const event = rawEvent as Event & {
        direction?: string;
        loader?: () => Promise<void>;
        navigationType?: string;
        signal?: AbortSignal;
        sourceElement?: Element | null;
      };
      for (const dialog of document.querySelectorAll<HTMLDialogElement>('dialog[open]')) {
        try {
          dialog.close();
        } catch {}
      }
      const navId = ++activeNavId;
      const layer = getLayer();
      if (
        !layer ||
        !event.loader ||
        event.defaultPrevented ||
        inEditMode() ||
        isReducedMotion() ||
        isMorphSource(event.sourceElement) ||
        isReverseMorphNavigation(event)
      ) {
        resetLayer(layer);
        return;
      }
      const mode = layer.dataset.mode || 'curtain';
      const dur = Math.min(1.2, Math.max(0.16, Number.parseFloat(layer.dataset.duration || '0.46') || 0.46));
      const originalLoader = event.loader;
      const wasIdle = !layer.dataset.state || layer.dataset.state === 'idle';
      layer.dataset.state = 'covering';

      // Defer abort cleanup by one microtask so a superseding navigation (which aborts the prior
      // controller right before dispatching its own astro:before-preparation) advances activeNavId
      // first and keeps the curtain continuous without snapping back to idle.
      event.signal?.addEventListener(
        'abort',
        () => {
          queueMicrotask(() => {
            if (navId === activeNavId) {
              resetLayer(getLayer());
            }
          });
        },
        { once: true },
      );

      event.loader = async () => {
        const coverPromise =
          mode === 'fade'
            ? runTween(
                layer,
                wasIdle ? { opacity: 0, scaleX: 1, scaleY: 1 } : null,
                { opacity: 1, scaleX: 1, scaleY: 1 },
                dur * 0.55,
                event.signal,
              )
            : mode === 'wipe'
              ? runTween(
                  layer,
                  wasIdle ? { opacity: 1, scaleX: 0, scaleY: 1, transformOrigin: 'left center' } : null,
                  { opacity: 1, scaleX: 1, scaleY: 1, transformOrigin: 'left center' },
                  dur * 0.55,
                  event.signal,
                )
              : runTween(
                  layer,
                  wasIdle ? { opacity: 1, scaleX: 1, scaleY: 0, transformOrigin: 'bottom center' } : null,
                  { opacity: 1, scaleX: 1, scaleY: 1, transformOrigin: 'bottom center' },
                  dur * 0.55,
                  event.signal,
                );

        try {
          await Promise.all([coverPromise, originalLoader()]);
        } catch (err) {
          if (navId === activeNavId) {
            resetLayer(getLayer());
          }
          throw err;
        }
        if (navId !== activeNavId) return;
        if (event.signal?.aborted || event.defaultPrevented) {
          resetLayer(getLayer());
          return;
        }
        const activeLayer = getLayer();
        if (activeLayer) activeLayer.dataset.state = 'covered';
      };
    });

    document.addEventListener('astro:before-swap', (rawEvent) => {
      const layer = getLayer();
      if (!layer || !layer.dataset.state || layer.dataset.state === 'idle') return;
      const event = rawEvent as Event & {
        newDocument?: Document;
        viewTransition?: {
          ready?: Promise<unknown>;
          updateCallbackDone?: Promise<unknown>;
          finished?: Promise<unknown>;
          skipTransition?: () => void;
        };
      };
      const vt = event.viewTransition;
      if (vt) {
        vt.ready?.catch?.(() => {});
        vt.updateCallbackDone?.catch?.(() => {});
        vt.finished?.catch?.(() => {});
        try {
          vt.skipTransition?.();
        } catch {}
      }
      document.documentElement.removeAttribute('data-astro-transition-fallback');
      event.newDocument?.documentElement?.removeAttribute('data-astro-transition-fallback');
    });

    document.addEventListener('astro:after-swap', () => {
      const swapNavId = activeNavId;
      const layer = getLayer();
      if (!layer || layer.dataset.state === 'idle' || inEditMode() || isReducedMotion()) {
        resetLayer(layer);
        return;
      }
      document.documentElement.removeAttribute('data-astro-transition-fallback');
      const mode = layer.dataset.mode || 'curtain';
      const dur = Math.min(1.2, Math.max(0.16, Number.parseFloat(layer.dataset.duration || '0.46') || 0.46));
      layer.dataset.state = 'uncovering';
      const uncoverPromise =
        mode === 'fade'
          ? runTween(layer, { opacity: 1, scaleX: 1, scaleY: 1 }, { opacity: 0, scaleX: 1, scaleY: 1 }, dur * 0.55)
          : mode === 'wipe'
            ? runTween(
                layer,
                { opacity: 1, scaleX: 1, scaleY: 1, transformOrigin: 'right center' },
                { opacity: 1, scaleX: 0, scaleY: 1, transformOrigin: 'right center' },
                dur * 0.55,
              )
            : runTween(
                layer,
                { opacity: 1, scaleX: 1, scaleY: 1, transformOrigin: 'top center' },
                { opacity: 1, scaleX: 1, scaleY: 0, transformOrigin: 'top center' },
                dur * 0.55,
              );
      uncoverPromise.finally(() => {
        if (swapNavId === activeNavId) {
          resetLayer(getLayer());
        }
      });
    });

    const abortIfReduced = () => {
      if (isReducedMotion()) {
        activeNavId += 1;
        resetLayer(getLayer());
      }
    };
    reducedMotion.addEventListener?.('change', abortIfReduced);
    window.addEventListener('baseline:reduced-motion', abortIfReduced);

    window.addEventListener('pageshow', (event) => {
      if (event.persisted) {
        activeNavId += 1;
        resetLayer(getLayer());
      }
    });
  }
</script>
`;
}

export const PAGE_CURTAIN_ASTRO = renderPageCurtainAstro('curtain');

const PINNED_SCENE_ASTRO = `---
/**
 * Progressive-enhancement CSS sticky pinned scene (no JS required).
 * Works on both Motion Tier: editorial (CSS-only) and Motion Tier: impression.
 * Pass 3+ slots: slot="plate-1", slot="plate-2", slot="plate-3" (plus optional title).
 */
interface Props {
  id?: string;
  title?: string;
}

const { id = 'pinned-scene', title = '' } = Astro.props;
const titleId = \`\${id}-title\`;
---
<section class="impression-scene bleed" id={id} aria-labelledby={title ? titleId : undefined}>
  <div class="impression-scene__stage">
    {title && <h2 class="impression-scene__title" id={titleId}>{title}</h2>}
    <div class="impression-scene__plate" data-plate="1">
      <slot name="plate-1" />
    </div>
    <div class="impression-scene__plate" data-plate="2">
      <slot name="plate-2" />
    </div>
    <div class="impression-scene__plate" data-plate="3">
      <slot name="plate-3" />
    </div>
  </div>
</section>

<style>
  @layer components {
    /* Stacked readable fallback when scroll-driven animations are unsupported, reduced motion is on, or EmDash editor is active. */
    .impression-scene__stage {
      display: grid;
      gap: var(--spacing-content);
      padding: var(--spacing-section) var(--spacing-container);
      background: var(--color-page, var(--color-surface, Canvas));
    }

    .impression-scene__title {
      margin: 0;
    }

    .impression-scene__plate {
      position: relative;
      background: var(--color-page, var(--color-surface, Canvas));
    }

    @media (prefers-reduced-motion: no-preference) {
      @supports (animation-timeline: view()) {
        :root:not(:has(#emdash-toolbar)):not([data-baseline-reduced-motion="true"]) .impression-scene {
          block-size: 300svh;
          view-timeline-name: --impression-scene;
          view-timeline-axis: block;
        }

        :root:not(:has(#emdash-toolbar)):not([data-baseline-reduced-motion="true"]) .impression-scene__stage {
          position: sticky;
          inset-block-start: 0;
          block-size: 100svh;
          overflow: clip;
          padding: 0;
          gap: 0;
        }

        :root:not(:has(#emdash-toolbar)):not([data-baseline-reduced-motion="true"]) .impression-scene__title {
          position: absolute;
          inset-block-start: calc(var(--header-height, 0px) + var(--spacing-content, 1.5rem));
          inset-inline-start: var(--spacing-container);
          z-index: var(--z-layer-10, 10);
          animation-name: impression-scene-title;
          animation-timing-function: linear;
          animation-fill-mode: both;
          animation-timeline: --impression-scene;
          animation-range: contain 82% contain 100%;
        }

        :root:not(:has(#emdash-toolbar)):not([data-baseline-reduced-motion="true"]) .impression-scene__plate {
          grid-area: 1 / 1;
          inline-size: 100%;
          block-size: 100%;
          display: grid;
          align-content: end;
          animation-timing-function: linear;
          animation-fill-mode: both;
          animation-timeline: --impression-scene;
        }

        :root:not(:has(#emdash-toolbar)):not([data-baseline-reduced-motion="true"]) .impression-scene__plate[data-plate="1"] {
          z-index: var(--z-layer-1, 1);
          animation-name: impression-plate-first;
          animation-range: contain 0% contain 26%;
        }

        :root:not(:has(#emdash-toolbar)):not([data-baseline-reduced-motion="true"]) .impression-scene__plate[data-plate="2"] {
          z-index: var(--z-layer-2, 2);
          animation-name: impression-plate-mid;
          animation-range: contain 28% contain 54%;
        }

        /* Non-overlapping ranges prevent brief double-caption collisions; plate 3 holds past 74%. */
        :root:not(:has(#emdash-toolbar)):not([data-baseline-reduced-motion="true"]) .impression-scene__plate[data-plate="3"] {
          z-index: var(--z-layer-3, 3);
          animation-name: impression-plate-last;
          animation-range: contain 56% contain 74%;
        }
      }
    }

    @keyframes impression-scene-title {
      0% { opacity: 1; visibility: visible; }
      100% { opacity: 0; visibility: hidden; }
    }

    @keyframes impression-plate-first {
      0% { opacity: 1; visibility: visible; transform: scale(1); }
      75% { opacity: 1; visibility: visible; transform: scale(1.03); }
      100% { opacity: 0; visibility: hidden; transform: scale(1.05); }
    }

    @keyframes impression-plate-mid {
      0% { opacity: 0; visibility: hidden; transform: translateY(var(--spacing-xl)); }
      18% { opacity: 1; visibility: visible; transform: translateY(0); }
      82% { opacity: 1; visibility: visible; transform: translateY(0); }
      100% { opacity: 0; visibility: hidden; transform: translateY(calc(-1 * var(--spacing-l))); }
    }

    @keyframes impression-plate-last {
      0% { opacity: 0; visibility: hidden; transform: translateY(var(--spacing-xl)); }
      18% { visibility: visible; }
      100% { opacity: 1; visibility: visible; transform: translateY(0); }
    }
  }
</style>
`;

export function mergePageBudget(existingText, { scriptKB = IMPRESSION_SCRIPT_BUDGET_KB, force = false } = {}) {
  if (existingText === null || existingText === undefined) {
    const fresh = {
      _note:
        scriptKB >= IMPRESSION_WEBGL_SCRIPT_BUDGET_KB
          ? 'Motion Tier: impression + ogl WebGL script budget (GSAP core + plugins + Lenis + ogl).'
          : 'Motion Tier: impression script budget (GSAP core + plugins + Lenis).',
      limits: { scriptKB },
    };
    return { action: 'write', content: JSON.stringify(fresh, null, 2) + '\n' };
  }
  let parsed;
  try {
    parsed = JSON.parse(existingText);
  } catch (err) {
    throw new Error(`Existing page-budget.json is not valid JSON: ${err.message}`);
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Existing page-budget.json must contain a JSON object');
  }
  const limits = parsed.limits && typeof parsed.limits === 'object' && !Array.isArray(parsed.limits)
    ? { ...parsed.limits }
    : {};
  const current = limits.scriptKB;
  if (!force && typeof current === 'number' && Number.isFinite(current) && current >= scriptKB) {
    return { action: 'skip-existing', content: existingText };
  }
  const merged = {
    ...parsed,
    limits: {
      ...limits,
      scriptKB: force ? scriptKB : Math.max(scriptKB, Number.isFinite(current) ? current : 0),
    },
  };
  return { action: force ? 'overwrite' : 'merge', content: JSON.stringify(merged, null, 2) + '\n' };
}

export function patchInterludeConfig(source, transition) {
  if (!VALID_TRANSITION_RE.test(transition)) {
    throw new Error(`Invalid transition name: ${transition}`);
  }
  if (/defaultTransition\s*:\s*['"][^'"]+['"]/.test(source)) {
    return source.replace(/defaultTransition\s*:\s*['"][^'"]+['"]/, `defaultTransition: '${transition}'`);
  }
  return source;
}

export function patchInterludeComponent(source) {
  let out = source;
  if (!out.includes('@layer components')) {
    out = out.replace(
      /(<style\s+is:global[^>]*>)([\s\S]*?)(<\/style>)/,
      (_, open, body, close) => `${open}\n@layer components {\n${body.trim()}\n}\n${close}`,
    );
  }
  // Guard client-side against EmDash visual editor (Astro.cache can serve cached HTML on ?_edit=1).
  if (!out.includes('emdash-toolbar') && /^\s*startInterlude\(\);/m.test(out)) {
    out = out.replace(
      /^(\s*)startInterlude\(\);/m,
      "$1const inEditMode = () => new URLSearchParams(location.search).has('_edit') || Boolean(document.getElementById('emdash-toolbar'));\n$1if (!inEditMode()) startInterlude();",
    );
  }
  return out;
}

/**
 * Avoid DOM ParentNode.append() collisions with @cloudflare/workers-types' HTMLRewriter Element type
 * on EmDash Cloudflare Workers sites.
 */
export function patchInterludeForWorkers(fileName, source) {
  if (fileName === 'helpers.ts') {
    return source.replace(/\bcontext\.root\.append\(/g, 'context.root.appendChild(');
  }
  if (fileName === 'old-page.ts') {
    return source.replace(/\b(kept|copy)\.append\(/g, '$1.appendChild(');
  }
  if (fileName === 'media.ts') {
    return source.replace(/\bscope:\s*ParentNode\b/g, 'scope: HTMLElement | Document');
  }
  return source;
}

function writeOrPlan(actions, targetRoot, relPath, content, { apply, force }) {
  const dest = path.resolve(targetRoot, relPath);
  if (!dest.startsWith(path.resolve(targetRoot) + path.sep)) {
    throw new Error(`Refusing to write outside target directory: ${relPath}`);
  }
  const exists = fs.existsSync(dest);
  if (exists && !force) {
    actions.push({ path: relPath, action: 'skip-existing' });
    return;
  }
  actions.push({ path: relPath, action: exists ? 'overwrite' : 'write' });
  if (apply) {
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, content, 'utf8');
  }
}

export function setupImpression(options = {}) {
  const target = path.resolve(options.target || process.cwd());
  const apply = Boolean(options.apply);
  const force = Boolean(options.force);
  const withLenis = options.lenis !== undefined ? Boolean(options.lenis) : true;
  const withTransitions = Boolean(options.transitions);
  const withWebgl = Boolean(options.webgl);
  const withCssScene = Boolean(options.cssScene);
  const transition = String(options.transition || 'curtain');
  const interludeSrc = options.interludeSrc ? path.resolve(options.interludeSrc) : null;
  const scriptBudgetKB = withWebgl ? IMPRESSION_WEBGL_SCRIPT_BUDGET_KB : IMPRESSION_SCRIPT_BUDGET_KB;

  if (!VALID_TRANSITION_RE.test(transition)) {
    throw new Error(`Invalid transition name "${transition}". Use lowercase letters, digits, and hyphens only.`);
  }
  if (!fs.existsSync(target) || !fs.statSync(target).isDirectory()) {
    throw new Error(`Target directory does not exist: ${target}`);
  }

  const actions = [];
  const warnings = [];

  // Default scaffold: GSAP Astro runtime, FOUC-free head gate, and page-budget.json (scriptKB: 260, or 300 with --webgl).
  writeOrPlan(actions, target, 'src/lib/motion.ts', MOTION_RUNTIME_TS, { apply, force });
  writeOrPlan(actions, target, 'src/components/MotionHead.astro', MOTION_HEAD_ASTRO, { apply, force });

  const budgetDest = path.resolve(target, 'page-budget.json');
  const existingBudget = fs.existsSync(budgetDest) ? fs.readFileSync(budgetDest, 'utf8') : null;
  const budgetPlan = mergePageBudget(existingBudget, { scriptKB: scriptBudgetKB, force });
  actions.push({ path: 'page-budget.json', action: budgetPlan.action });
  if (apply && budgetPlan.action !== 'skip-existing') {
    fs.writeFileSync(budgetDest, budgetPlan.content, 'utf8');
  }

  // Default smooth scrolling (ticker-coupled Lenis dispatching baseline:lenis); pass --no-lenis to opt out.
  if (withLenis) {
    writeOrPlan(actions, target, 'src/components/SmoothScroll.astro', SMOOTH_SCROLL_ASTRO, { apply, force });
  }

  // Self-contained zero-clone PageCurtain for <ClientRouter /> when --transitions is passed without --interlude-src.
  if (withTransitions && !interludeSrc) {
    writeOrPlan(actions, target, 'src/components/PageCurtain.astro', renderPageCurtainAstro(transition), {
      apply,
      force,
    });
  }

  // Opt-in CSS-only PinnedScene.
  if (withCssScene) {
    writeOrPlan(actions, target, 'src/components/PinnedScene.astro', PINNED_SCENE_ASTRO, { apply, force });
  }

  // Opt-in external Interlude page transitions (omitting --interlude-src emits no warning).
  if (interludeSrc) {
    const libDir = path.join(interludeSrc, 'src/lib/interlude');
    const compFile = path.join(interludeSrc, 'src/components/Interlude.astro');
    const cfgFile = path.join(interludeSrc, 'src/interlude.config.ts');
    const transDir = path.join(interludeSrc, 'src/transitions');
    const licenseFile = path.join(interludeSrc, 'LICENSE');

    for (const req of [libDir, compFile, cfgFile, transDir]) {
      if (!fs.existsSync(req)) {
        throw new Error(`Interlude source is missing required path: ${req}`);
      }
    }

    const libFiles = fs.readdirSync(libDir).filter((f) => f.endsWith('.ts') && f !== 'webgl.ts').sort();
    for (const f of libFiles) {
      const content = patchInterludeForWorkers(f, fs.readFileSync(path.join(libDir, f), 'utf8'));
      writeOrPlan(actions, target, `src/lib/interlude/${f}`, content, { apply, force });
    }
    if (fs.existsSync(licenseFile)) {
      writeOrPlan(actions, target, 'src/lib/interlude/LICENSE', fs.readFileSync(licenseFile, 'utf8'), { apply, force });
    }

    const patchedComp = patchInterludeComponent(fs.readFileSync(compFile, 'utf8'));
    writeOrPlan(actions, target, 'src/components/Interlude.astro', patchedComp, { apply, force });

    const wantedTransitions = [...new Set(['curtain', 'wipe', transition])];
    for (const name of wantedTransitions) {
      const srcTrans = path.join(transDir, `${name}.ts`);
      if (!fs.existsSync(srcTrans)) {
        if (name === transition) {
          throw new Error(`Requested transition not found in Interlude source: ${srcTrans}`);
        }
        warnings.push(`Optional transition not found: ${name}.ts`);
        continue;
      }
      writeOrPlan(actions, target, `src/transitions/${name}.ts`, fs.readFileSync(srcTrans, 'utf8'), { apply, force });
    }

    const patchedCfg = patchInterludeConfig(fs.readFileSync(cfgFile, 'utf8'), transition);
    writeOrPlan(actions, target, 'src/interlude.config.ts', patchedCfg, { apply, force });
  }

  const installPkgs = [PINNED_GSAP, ...(withLenis ? [PINNED_LENIS] : []), ...(withWebgl ? [PINNED_OGL] : [])];
  const nextSteps = [
    `npm install --save-exact ${installPkgs.join(' ')}`,
    'In src/layouts/Base.astro: place <MotionHead slot="head" /> before stylesheets/scripts and import "../lib/motion" in a client <script>.',
    'Mark opening arrival targets with data-motion-opening and register timelines via registerMotion() from src/lib/motion.ts.',
    ...(withLenis
      ? ['Import SmoothScroll from "../components/SmoothScroll.astro" and render <SmoothScroll slot="body-end" /> (coupled to gsap.ticker and baseline:lenis).']
      : []),
    ...(withTransitions && !interludeSrc
      ? [
          'In src/layouts/Base.astro: import { ClientRouter } from "astro:transitions" and PageCurtain from "../components/PageCurtain.astro", set pageTransitions="none" and prefetch="off" on <SiteShell>, place <ClientRouter /> inside slot="head", and <PageCurtain slot="body-start" /> before header.',
        ]
      : []),
    ...(interludeSrc
      ? [
          'In src/layouts/Base.astro: import ClientRouter from "astro:transitions" and Interlude from "../components/Interlude.astro", set pageTransitions="none" and prefetch="off" on <SiteShell>, place <ClientRouter /> inside slot="head", and <Interlude slot="body-start" /> before header.',
          'In src/styles/global.css: add --interlude-color inside the existing :root block, keep body { overflow-x: clip; }, and add main:focus:not(:focus-visible) { outline: none; } inside @layer components.',
        ]
      : []),
    'Verify motion timing and zero glitches with npm run audit:motion and npm run audit:composition.',
  ];

  return {
    target,
    apply,
    transition,
    lenis: withLenis,
    transitions: withTransitions,
    webgl: withWebgl,
    scriptBudgetKB,
    cssScene: withCssScene,
    withScene: withCssScene,
    actions,
    warnings,
    nextSteps,
  };
}

export function parseArgs(argv) {
  const opts = {
    apply: false,
    force: false,
    lenis: true,
    transitions: false,
    webgl: false,
    cssScene: false,
    json: false,
    transition: 'curtain',
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--apply') opts.apply = true;
    else if (arg === '--force') opts.force = true;
    else if (arg === '--lenis') opts.lenis = true;
    else if (arg === '--no-lenis') opts.lenis = false;
    else if (arg === '--transitions') opts.transitions = true;
    else if (arg === '--no-transitions') opts.transitions = false;
    else if (arg === '--webgl') opts.webgl = true;
    else if (arg === '--no-webgl') opts.webgl = false;
    else if (arg === '--css-scene') opts.cssScene = true;
    else if (arg === '--no-scene') opts.cssScene = false;
    else if (arg === '--json') opts.json = true;
    else if (arg === '--target') opts.target = argv[++i];
    else if (arg === '--interlude-src') opts.interludeSrc = argv[++i];
    else if (arg === '--transition') opts.transition = argv[++i];
    else if (arg === '--help' || arg === '-h') opts.help = true;
    else throw new Error(`Unknown flag: ${arg}`);
  }
  return opts;
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (isMain) {
  try {
    const opts = parseArgs(process.argv.slice(2));
    if (opts.help) {
      console.log('Usage: node scripts/setup-impression.mjs --target <dir> [--no-lenis] [--transitions] [--transition curtain] [--webgl] [--css-scene] [--interlude-src <dir>] [--no-scene] [--force] [--apply] [--json]');
      process.exit(0);
    }
    const result = setupImpression(opts);
    if (opts.json) {
      console.log(JSON.stringify(result, null, 2));
    } else {
      console.log(`${result.apply ? 'Applied' : 'Dry run'} for ${result.target}`);
      for (const a of result.actions) console.log(`  [${a.action}] ${a.path}`);
      for (const w of result.warnings) console.log(`  [note] ${w}`);
      console.log('\nNext steps:');
      for (const step of result.nextSteps) console.log(`  - ${step}`);
    }
  } catch (err) {
    console.error(`setup-impression failed: ${err.message}`);
    process.exit(1);
  }
}
