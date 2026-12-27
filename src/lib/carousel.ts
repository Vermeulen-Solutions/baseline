/**
 * Progressive-enhancement controller and pure helpers for the opt-in Baseline
 * Carousel primitive (`src/components/Carousel.astro`).
 *
 * - Framework-free; zero runtime npm dependencies.
 * - Upgrades CSS `scroll-snap` (`.reel-snap` heritage) with WCAG 2.5.1 / 2.5.7
 *   single-press previous/next buttons with `aria-disabled` boundary states
 *   (preserving keyboard focus at both ends), track and indicator keyboard
 *   navigation, RTL-safe horizontal scrolling across Chromium, Firefox, and
 *   WebKit (`negative`, `reverse`, and `default` scrollLeft models), optional
 *   slide counter and indicators announced via `Announcer` (with an internal
 *   polite live-region fallback), `prefers-reduced-motion` instant scrolling,
 *   and `AbortSignal` teardown across Astro View Transitions and BFCache
 *   `pageshow` restoration.
 */

import { announce } from './announce.ts';

export type CarouselAlign = 'start' | 'center';
export type CarouselLayout = 'reel' | 'single';
export type CarouselControlsPosition = 'bottom' | 'top';
export type RtlScrollType = 'negative' | 'reverse' | 'default';

export interface CarouselLabels {
  /** Fallback `aria-label` when neither `label` nor `labelledBy` is provided. */
  carousel?: string;
  /** Localized `aria-roledescription` for the carousel region (default `'carousel'`). */
  roleDescription: string;
  /** Localized `aria-roledescription` for each slide (default `'slide'`). */
  slideRoleDescription: string;
  /** Accessible name for the previous slide button (default `'Previous slide'`). */
  previous: string;
  /** Accessible name for the next slide button (default `'Next slide'`). */
  next: string;
  /** Accessible label for the slide indicator group (default `'Choose a slide'`). */
  indicators: string;
  /** Accessible label template for each indicator button (`{current}`, `{total}`). */
  goToSlide: string;
  /** Live-region announcement and fallback slide label template (`{current}`, `{total}`). */
  status: string;
  /** Compact visual counter template (`{current}`, `{total}`). */
  counter: string;
}

export interface HorizontalRectLike {
  left: number;
  right: number;
}

export interface CarouselBoundary {
  atStart: boolean;
  atEnd: boolean;
  canPrev: boolean;
  canNext: boolean;
  isScrollable: boolean;
}

export interface CarouselStepTarget {
  index: number;
  target: number;
}

export interface CarouselMoveOptions {
  behavior?: ScrollBehavior;
  announce?: boolean;
}

export const SCROLL_EPSILON = 2;

export const VALID_CAROUSEL_ALIGNS: readonly CarouselAlign[] = Object.freeze(['start', 'center']);
export const VALID_CAROUSEL_LAYOUTS: readonly CarouselLayout[] = Object.freeze(['reel', 'single']);
export const VALID_CAROUSEL_CONTROLS_POSITIONS: readonly CarouselControlsPosition[] = Object.freeze([
  'bottom',
  'top',
]);

export const DEFAULT_CAROUSEL_LABELS: Readonly<CarouselLabels> = Object.freeze({
  roleDescription: 'carousel',
  slideRoleDescription: 'slide',
  previous: 'Previous slide',
  next: 'Next slide',
  indicators: 'Choose a slide',
  goToSlide: 'Go to slide {current} of {total}',
  status: 'Slide {current} of {total}',
  counter: '{current} / {total}',
});

function nonEmpty(value?: string | null): string {
  return typeof value === 'string' ? value.trim() : '';
}

/**
 * Resolves localized carousel labels, falling back to English defaults when any
 * override is omitted or whitespace-only.
 */
export function resolveCarouselLabels(
  overrides?: Partial<CarouselLabels>,
  labelShorthand?: string,
): CarouselLabels {
  const carouselName = nonEmpty(overrides?.carousel) || nonEmpty(labelShorthand);
  const resolved: CarouselLabels = {
    roleDescription: nonEmpty(overrides?.roleDescription) || DEFAULT_CAROUSEL_LABELS.roleDescription,
    slideRoleDescription:
      nonEmpty(overrides?.slideRoleDescription) || DEFAULT_CAROUSEL_LABELS.slideRoleDescription,
    previous: nonEmpty(overrides?.previous) || DEFAULT_CAROUSEL_LABELS.previous,
    next: nonEmpty(overrides?.next) || DEFAULT_CAROUSEL_LABELS.next,
    indicators: nonEmpty(overrides?.indicators) || DEFAULT_CAROUSEL_LABELS.indicators,
    goToSlide: nonEmpty(overrides?.goToSlide) || DEFAULT_CAROUSEL_LABELS.goToSlide,
    status: nonEmpty(overrides?.status) || DEFAULT_CAROUSEL_LABELS.status,
    counter: nonEmpty(overrides?.counter) || DEFAULT_CAROUSEL_LABELS.counter,
  };
  if (carouselName) {
    resolved.carousel = carouselName;
  }
  return resolved;
}

/**
 * Replaces `{current}` and `{total}` placeholders in a carousel label template.
 */
export function formatCarouselLabel(template: string, current: number, total: number): string {
  return String(template ?? '')
    .split('{current}')
    .join(String(current))
    .split('{total}')
    .join(String(total));
}

/**
 * Normalizes a string into an HTML-safe, CSS-selector-safe element ID.
 */
export function sanitizeCarouselId(value: string, fallback = 'carousel'): string {
  const cleaned = String(value ?? '')
    .trim()
    .replace(/[^A-Za-z0-9_.:-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (!cleaned) return fallback;
  return /^[A-Za-z]/.test(cleaned) ? cleaned : `${fallback}-${cleaned}`;
}

export function normalizeCarouselAlign(value?: string | null): CarouselAlign {
  if (value && (VALID_CAROUSEL_ALIGNS as readonly string[]).includes(value)) {
    return value as CarouselAlign;
  }
  return 'start';
}

export function normalizeCarouselLayout(value?: string | null): CarouselLayout {
  if (value && (VALID_CAROUSEL_LAYOUTS as readonly string[]).includes(value)) {
    return value as CarouselLayout;
  }
  return 'reel';
}

export function normalizeCarouselControlsPosition(
  value?: string | null,
): CarouselControlsPosition {
  if (value && (VALID_CAROUSEL_CONTROLS_POSITIONS as readonly string[]).includes(value)) {
    return value as CarouselControlsPosition;
  }
  return 'bottom';
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  if (max < min) return min;
  return Math.min(max, Math.max(min, value));
}

/**
 * Converts a browser's raw `scrollLeft` into a direction-independent logical
 * scroll offset in `[0, maxScroll]`, where `0` is always inline-start and
 * `maxScroll` is always inline-end (regardless of LTR/RTL or engine model).
 */
export function toLogicalScrollLeft(
  rawScrollLeft: number,
  maxScroll: number,
  isRtl: boolean,
  rtlScrollType: RtlScrollType = 'negative',
): number {
  const bound = Number.isFinite(maxScroll) ? Math.max(0, maxScroll) : 0;
  if (bound <= 0 || !Number.isFinite(rawScrollLeft)) return 0;
  if (!isRtl) return clamp(rawScrollLeft, 0, bound);
  if (rtlScrollType === 'negative') return clamp(-rawScrollLeft, 0, bound);
  if (rtlScrollType === 'reverse') return clamp(rawScrollLeft, 0, bound);
  return clamp(bound - rawScrollLeft, 0, bound);
}

/**
 * Converts a logical scroll offset in `[0, maxScroll]` back to the raw
 * `scrollLeft` coordinate expected by `element.scrollTo({ left })`.
 */
export function fromLogicalScrollLeft(
  logicalScrollLeft: number,
  maxScroll: number,
  isRtl: boolean,
  rtlScrollType: RtlScrollType = 'negative',
): number {
  const bound = Number.isFinite(maxScroll) ? Math.max(0, maxScroll) : 0;
  const logical = clamp(logicalScrollLeft, 0, bound);
  if (!isRtl) return logical;
  if (rtlScrollType === 'negative') return logical === 0 ? 0 : -logical;
  if (rtlScrollType === 'reverse') return logical;
  return bound - logical;
}

/**
 * Computes start/end boundary and prev/next enablement states with subpixel
 * tolerance so fractional devicePixelRatio values never leave boundary buttons
 * stuck enabled.
 */
export function computeCarouselBoundary(
  logicalScrollLeft: number,
  maxScroll: number,
  epsilon = SCROLL_EPSILON,
): CarouselBoundary {
  const bound = Number.isFinite(maxScroll) ? Math.max(0, maxScroll) : 0;
  const tol = Number.isFinite(epsilon) ? Math.max(0, epsilon) : SCROLL_EPSILON;
  const isScrollable = bound > tol;
  if (!isScrollable) {
    return { atStart: true, atEnd: true, canPrev: false, canNext: false, isScrollable: false };
  }
  const logical = clamp(logicalScrollLeft, 0, bound);
  const atStart = logical <= tol;
  const atEnd = logical >= bound - tol;
  return {
    atStart,
    atEnd,
    canPrev: !atStart,
    canNext: !atEnd,
    isScrollable: true,
  };
}

/**
 * Computes the unclamped logical scroll position that aligns `slideRect` with
 * `trackRect`'s snapport anchor (`start` or `center`) in either LTR or RTL,
 * accounting for optional track borders and `scroll-padding-inline-*`.
 */
export function computeSlideLogicalPosition(
  slideRect: HorizontalRectLike,
  trackRect: HorizontalRectLike,
  currentLogical: number,
  options: {
    isRtl: boolean;
    align: CarouselAlign;
    scrollPaddingStart?: number;
    scrollPaddingEnd?: number;
    borderLeft?: number;
    borderRight?: number;
  },
): number {
  const paddingStart = Number.isFinite(options.scrollPaddingStart)
    ? Math.max(0, options.scrollPaddingStart!)
    : 0;
  const paddingEnd = Number.isFinite(options.scrollPaddingEnd)
    ? Math.max(0, options.scrollPaddingEnd!)
    : paddingStart;
  const borderLeft = Number.isFinite(options.borderLeft) ? Math.max(0, options.borderLeft!) : 0;
  const borderRight = Number.isFinite(options.borderRight) ? Math.max(0, options.borderRight!) : 0;
  const portLeft = trackRect.left + borderLeft;
  const portRight = trackRect.right - borderRight;
  let delta: number;
  if (options.align === 'center') {
    const slideCenter = (slideRect.left + slideRect.right) / 2;
    const snapLeft = portLeft + (options.isRtl ? paddingEnd : paddingStart);
    const snapRight = portRight - (options.isRtl ? paddingStart : paddingEnd);
    const trackCenter = (snapLeft + snapRight) / 2;
    delta = options.isRtl ? trackCenter - slideCenter : slideCenter - trackCenter;
  } else if (options.isRtl) {
    delta = portRight - paddingStart - slideRect.right;
  } else {
    delta = slideRect.left - (portLeft + paddingStart);
  }
  return currentLogical + delta;
}

/**
 * Finds the index of the slide whose unclamped logical anchor position is
 * closest to `currentLogical`.
 */
export function findNearestSlideIndex(
  rawSlidePositions: readonly number[],
  currentLogical: number,
): number {
  if (rawSlidePositions.length === 0) return 0;
  let bestIndex = 0;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (let i = 0; i < rawSlidePositions.length; i += 1) {
    const dist = Math.abs(rawSlidePositions[i] - currentLogical);
    if (dist < bestDistance) {
      bestDistance = dist;
      bestIndex = i;
    }
  }
  return bestIndex;
}

/**
 * Finds the next distinct reachable snap target in `direction` (`+1` forward,
 * `-1` backward). Avoids dead clicks when multiple trailing slides clamp to
 * `maxScroll` on multi-slide reels.
 */
export function findNextStepTarget(
  clampedTargets: readonly number[],
  currentLogical: number,
  direction: 1 | -1,
  epsilon = SCROLL_EPSILON,
): CarouselStepTarget | null {
  if (clampedTargets.length === 0) return null;
  const tol = Number.isFinite(epsilon) ? Math.max(0, epsilon) : SCROLL_EPSILON;
  if (direction > 0) {
    for (let i = 0; i < clampedTargets.length; i += 1) {
      if (clampedTargets[i] > currentLogical + tol) {
        return { index: i, target: clampedTargets[i] };
      }
    }
    return null;
  }
  for (let i = clampedTargets.length - 1; i >= 0; i -= 1) {
    if (clampedTargets[i] < currentLogical - tol) {
      const target = clampedTargets[i];
      let firstIdx = i;
      while (firstIdx > 0 && Math.abs(clampedTargets[firstIdx - 1] - target) <= tol) {
        firstIdx -= 1;
      }
      return { index: firstIdx, target: clampedTargets[firstIdx] };
    }
  }
  return null;
}

/**
 * Finds a page-sized step target (~85% of the track viewport) in `direction`,
 * snapping to a slide boundary while guaranteeing at least one slide of
 * movement whenever the boundary has not been reached.
 */
export function findPageStepTarget(
  clampedTargets: readonly number[],
  currentLogical: number,
  viewportWidth: number,
  maxScroll: number,
  direction: 1 | -1,
  epsilon = SCROLL_EPSILON,
): CarouselStepTarget | null {
  const fallback = findNextStepTarget(clampedTargets, currentLogical, direction, epsilon);
  if (!fallback) return null;
  const stepSize = Math.max(1, viewportWidth * 0.85);
  const desired = clamp(currentLogical + direction * stepSize, 0, Math.max(0, maxScroll));
  const tol = Number.isFinite(epsilon) ? Math.max(0, epsilon) : SCROLL_EPSILON;

  let best: CarouselStepTarget | null = null;
  let bestDist = Number.POSITIVE_INFINITY;
  for (let i = 0; i < clampedTargets.length; i += 1) {
    const t = clampedTargets[i];
    if (direction > 0 && t <= currentLogical + tol) continue;
    if (direction < 0 && t >= currentLogical - tol) continue;
    const dist = Math.abs(t - desired);
    if (dist < bestDist) {
      bestDist = dist;
      best = { index: i, target: t };
    }
  }
  return best ?? fallback;
}

/* ------------------------------------------------------------------ */
/* Browser feature detection & utilities                              */
/* ------------------------------------------------------------------ */

const rtlScrollTypeCache = new WeakMap<Document, RtlScrollType>();

/**
 * Detects how the current browser engine encodes `scrollLeft` on RTL scroll
 * containers (`'negative'` in modern Chromium/Firefox/WebKit, `'reverse'` or
 * `'default'` in older engines). Cached per document.
 */
export function detectRtlScrollType(doc?: Document | null): RtlScrollType {
  const targetDoc = doc ?? (typeof document !== 'undefined' ? document : null);
  if (!targetDoc || typeof targetDoc.createElement !== 'function') return 'negative';
  const cached = rtlScrollTypeCache.get(targetDoc);
  if (cached) return cached;

  const host = targetDoc.body || targetDoc.documentElement;
  if (!host || typeof host.appendChild !== 'function') return 'negative';

  let detected: RtlScrollType = 'negative';
  const probe = targetDoc.createElement('div');
  const inner = targetDoc.createElement('div');
  try {
    probe.dir = 'rtl';
    probe.setAttribute('aria-hidden', 'true');
    probe.style.cssText =
      'position:fixed;top:-9999px;left:0;width:4px;height:1px;overflow:scroll;visibility:hidden;pointer-events:none;';
    inner.style.cssText = 'width:8px;height:1px;';
    probe.appendChild(inner);
    host.appendChild(probe);

    if (probe.scrollWidth <= probe.clientWidth) {
      return 'negative';
    }

    if (probe.scrollLeft > 0) {
      detected = 'default';
    } else {
      probe.scrollLeft = 1;
      detected = probe.scrollLeft === 0 ? 'negative' : 'reverse';
    }
  } catch {
    return 'negative';
  } finally {
    probe.remove?.();
  }

  rtlScrollTypeCache.set(targetDoc, detected);
  return detected;
}

export function isRtlElement(element: Element): boolean {
  if (typeof getComputedStyle === 'function' && 'nodeType' in element && element.nodeType === 1) {
    try {
      const dir = getComputedStyle(element).direction;
      if (dir === 'rtl') return true;
      if (dir === 'ltr') return false;
    } catch {
      // Fall back to DOM dir attribute lookup
    }
  }
  const dirHost = element.closest?.('[dir]');
  const attrDir = dirHost?.getAttribute?.('dir')?.toLowerCase();
  if (attrDir === 'rtl') return true;
  if (attrDir === 'ltr') return false;
  return false;
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

function escapeSelectorValue(value: string): string {
  if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') {
    return CSS.escape(value);
  }
  return String(value).replace(/["\\]/g, '\\$&');
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== 'object') return false;
  const el = target as HTMLElement;
  const tag = el.tagName?.toUpperCase();
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (el.isContentEditable) return true;
  return Boolean(el.closest?.('input, textarea, select, [contenteditable=""], [contenteditable="true"]'));
}

function parsePositivePx(raw?: string | null): number {
  const parsed = parseFloat(raw || '0');
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

function readTrackScrollInsets(
  track: HTMLElement,
  isRtl: boolean,
): {
  scrollPaddingStart: number;
  scrollPaddingEnd: number;
  borderLeft: number;
  borderRight: number;
} {
  if (typeof getComputedStyle !== 'function' || !('nodeType' in track) || track.nodeType !== 1) {
    return { scrollPaddingStart: 0, scrollPaddingEnd: 0, borderLeft: 0, borderRight: 0 };
  }
  try {
    const style = getComputedStyle(track) as CSSStyleDeclaration & {
      scrollPaddingInlineStart?: string;
      scrollPaddingInlineEnd?: string;
    };
    const startRaw =
      style.scrollPaddingInlineStart || (isRtl ? style.scrollPaddingRight : style.scrollPaddingLeft);
    const endRaw =
      style.scrollPaddingInlineEnd || (isRtl ? style.scrollPaddingLeft : style.scrollPaddingRight);
    return {
      scrollPaddingStart: parsePositivePx(startRaw),
      scrollPaddingEnd: parsePositivePx(endRaw),
      borderLeft: parsePositivePx(style.borderLeftWidth),
      borderRight: parsePositivePx(style.borderRightWidth),
    };
  } catch {
    return { scrollPaddingStart: 0, scrollPaddingEnd: 0, borderLeft: 0, borderRight: 0 };
  }
}

const SLIDE_IGNORED_TAGS = new Set(['SCRIPT', 'STYLE', 'TEMPLATE']);
const IMPLICIT_SLIDE_ROLES = new Set(['ARTICLE', 'FIGURE', 'LI']);
const INTERACTIVE_SLIDE_TAGS = new Set(['A', 'BUTTON', 'DETAILS', 'INPUT', 'SELECT', 'TEXTAREA']);
const INTERACTIVE_SLIDE_ROLES = new Set([
  'link',
  'button',
  'tab',
  'menuitem',
  'option',
  'checkbox',
  'radio',
  'switch',
]);

function isInteractiveSlide(slide: HTMLElement): boolean {
  const tag = slide.tagName?.toUpperCase() || '';
  if (INTERACTIVE_SLIDE_TAGS.has(tag)) return true;
  const role = slide.getAttribute('role')?.trim().toLowerCase() || '';
  return INTERACTIVE_SLIDE_ROLES.has(role);
}

function isDisabledButton(button: HTMLElement | null): boolean {
  if (!button) return true;
  return button.hasAttribute('disabled') || button.getAttribute('aria-disabled') === 'true';
}

/* ------------------------------------------------------------------ */
/* Browser controller & lifecycle registry                            */
/* ------------------------------------------------------------------ */

const liveControllers = new Set<CarouselController>();
const activeControllers = new WeakMap<HTMLElement, CarouselController>();

export class CarouselController {
  readonly root: HTMLElement;
  readonly id: string;
  readonly align: CarouselAlign;
  readonly announcerId: string;
  readonly showIndicators: boolean;

  private readonly track: HTMLElement | null;
  private readonly controls: HTMLElement | null;
  private readonly prevBtn: HTMLButtonElement | null;
  private readonly nextBtn: HTMLButtonElement | null;
  private readonly counterEl: HTMLElement | null;
  private readonly indicatorsEl: HTMLElement | null;
  private readonly fallbackLiveEl: HTMLElement | null;

  private readonly slideRoleDescription: string;
  private readonly goToSlideTemplate: string;
  private readonly statusTemplate: string;
  private readonly counterTemplate: string;

  private readonly lifetime = new AbortController();
  private resizeObserver: ResizeObserver | null = null;
  private mutationObserver: MutationObserver | null = null;
  private readonly observedSlides = new Set<HTMLElement>();

  private _activeIndex = 0;
  private _slideCount = 0;
  private _boundary: CarouselBoundary = {
    atStart: true,
    atEnd: true,
    canPrev: false,
    canNext: false,
    isScrollable: false,
  };
  private lastAnnouncedIndex = 0;
  private lastDispatchedIndex = 0;
  private pendingTargetLogical: number | null = null;
  private pinnedIndex: number | null = null;
  private rafId: number | null = null;
  private settleTimer: ReturnType<typeof setTimeout> | null = null;
  private pendingClearTimer: ReturnType<typeof setTimeout> | null = null;
  private indicatorSlideCount = -1;

  constructor(root: HTMLElement) {
    this.root = root;
    this.id = root.getAttribute('data-carousel-id') || root.id || 'carousel';
    this.align = normalizeCarouselAlign(root.getAttribute('data-carousel-align'));
    this.announcerId = root.getAttribute('data-carousel-announcer') ?? 'site-announcer';
    this.showIndicators = root.getAttribute('data-carousel-indicators') === 'true';

    this.slideRoleDescription =
      nonEmpty(root.getAttribute('data-carousel-label-slide-role')) ||
      DEFAULT_CAROUSEL_LABELS.slideRoleDescription;
    this.goToSlideTemplate =
      nonEmpty(root.getAttribute('data-carousel-label-go-to')) ||
      DEFAULT_CAROUSEL_LABELS.goToSlide;
    this.statusTemplate =
      nonEmpty(root.getAttribute('data-carousel-label-status')) || DEFAULT_CAROUSEL_LABELS.status;
    this.counterTemplate =
      nonEmpty(root.getAttribute('data-carousel-label-counter')) || DEFAULT_CAROUSEL_LABELS.counter;

    this.track = root.querySelector<HTMLElement>('[data-carousel-track]');
    this.controls = root.querySelector<HTMLElement>('[data-carousel-controls]');
    this.prevBtn = root.querySelector<HTMLButtonElement>('[data-carousel-prev]');
    this.nextBtn = root.querySelector<HTMLButtonElement>('[data-carousel-next]');
    this.counterEl = root.querySelector<HTMLElement>('[data-carousel-counter]');
    this.indicatorsEl = root.querySelector<HTMLElement>('[data-carousel-indicators-list]');
    this.fallbackLiveEl = root.querySelector<HTMLElement>('[data-carousel-live]');

    liveControllers.add(this);
    this.mount();
  }

  get isDestroyed(): boolean {
    return this.lifetime.signal.aborted;
  }

  get activeIndex(): number {
    return this._activeIndex;
  }

  get slideCount(): number {
    return this._slideCount;
  }

  get canPrev(): boolean {
    return this._boundary.canPrev;
  }

  get canNext(): boolean {
    return this._boundary.canNext;
  }

  private getSlides(): HTMLElement[] {
    if (!this.track) return [];
    const slides: HTMLElement[] = [];
    for (const child of Array.from(this.track.children)) {
      const el = child as HTMLElement;
      const tag = el.tagName?.toUpperCase();
      if (!tag || SLIDE_IGNORED_TAGS.has(tag)) continue;
      if (el.hidden || el.hasAttribute('hidden')) continue;
      slides.push(el);
    }
    return slides;
  }

  private getRtlContext(): { isRtl: boolean; rtlType: RtlScrollType } {
    if (!this.track) return { isRtl: false, rtlType: 'negative' };
    const isRtl = isRtlElement(this.track);
    const rtlType = isRtl ? detectRtlScrollType(this.track.ownerDocument) : 'negative';
    return { isRtl, rtlType };
  }

  private measure(): {
    slides: HTMLElement[];
    maxScroll: number;
    clientWidth: number;
    currentLogical: number;
    rawPositions: number[];
    clampedTargets: number[];
    isRtl: boolean;
    rtlType: RtlScrollType;
  } {
    const slides = this.getSlides();
    if (!this.track) {
      return {
        slides,
        maxScroll: 0,
        clientWidth: 0,
        currentLogical: 0,
        rawPositions: [],
        clampedTargets: [],
        isRtl: false,
        rtlType: 'negative',
      };
    }

    const { isRtl, rtlType } = this.getRtlContext();
    const clientWidth = Math.max(0, Number(this.track.clientWidth) || 0);
    const scrollWidth = Math.max(clientWidth, Number(this.track.scrollWidth) || 0);
    const maxScroll = Math.max(0, scrollWidth - clientWidth);
    const currentLogical = toLogicalScrollLeft(
      Number(this.track.scrollLeft) || 0,
      maxScroll,
      isRtl,
      rtlType,
    );

    const trackRect = this.track.getBoundingClientRect?.() ?? { left: 0, right: clientWidth };
    const insets = readTrackScrollInsets(this.track, isRtl);

    const rawPositions: number[] = [];
    const clampedTargets: number[] = [];
    for (let i = 0; i < slides.length; i += 1) {
      const slideRect = slides[i].getBoundingClientRect?.() ?? {
        left: i * clientWidth,
        right: (i + 1) * clientWidth,
      };
      const rawPos = computeSlideLogicalPosition(slideRect, trackRect, currentLogical, {
        isRtl,
        align: this.align,
        scrollPaddingStart: insets.scrollPaddingStart,
        scrollPaddingEnd: insets.scrollPaddingEnd,
        borderLeft: insets.borderLeft,
        borderRight: insets.borderRight,
      });
      rawPositions.push(rawPos);
      clampedTargets.push(clamp(rawPos, 0, maxScroll));
    }

    return {
      slides,
      maxScroll,
      clientWidth,
      currentLogical,
      rawPositions,
      clampedTargets,
      isRtl,
      rtlType,
    };
  }

  private mount(): void {
    const { signal } = this.lifetime;

    this.prevBtn?.addEventListener(
      'click',
      (event) => {
        if (isDisabledButton(this.prevBtn)) {
          event.preventDefault();
          return;
        }
        this.prev();
      },
      { signal },
    );

    this.nextBtn?.addEventListener(
      'click',
      (event) => {
        if (isDisabledButton(this.nextBtn)) {
          event.preventDefault();
          return;
        }
        this.next();
      },
      { signal },
    );

    this.indicatorsEl?.addEventListener(
      'click',
      (event) => {
        const target = (event.target as HTMLElement | null)?.closest?.<HTMLButtonElement>(
          '[data-carousel-indicator]',
        );
        if (!target || !this.indicatorsEl?.contains(target)) return;
        const idx = Number.parseInt(target.getAttribute('data-carousel-indicator') || '', 10);
        if (Number.isInteger(idx)) {
          this.goTo(idx);
        }
      },
      { signal },
    );

    this.indicatorsEl?.addEventListener(
      'keydown',
      (event) => {
        const kbEvent = event as KeyboardEvent;
        if (kbEvent.altKey || kbEvent.ctrlKey || kbEvent.metaKey) return;
        const target = (kbEvent.target as HTMLElement | null)?.closest?.<HTMLButtonElement>(
          '[data-carousel-indicator]',
        );
        if (!target || !this.indicatorsEl?.contains(target)) return;
        const buttons = Array.from(
          this.indicatorsEl.querySelectorAll<HTMLButtonElement>('[data-carousel-indicator]'),
        );
        const currentIdx = buttons.indexOf(target);
        if (currentIdx < 0 || buttons.length <= 1) return;

        const isRtl = this.track ? isRtlElement(this.track) : false;
        let nextIdx: number | null = null;
        if (kbEvent.key === 'ArrowRight') {
          nextIdx = isRtl
            ? Math.max(0, currentIdx - 1)
            : Math.min(buttons.length - 1, currentIdx + 1);
        } else if (kbEvent.key === 'ArrowLeft') {
          nextIdx = isRtl
            ? Math.min(buttons.length - 1, currentIdx + 1)
            : Math.max(0, currentIdx - 1);
        } else if (kbEvent.key === 'Home') {
          nextIdx = 0;
        } else if (kbEvent.key === 'End') {
          nextIdx = buttons.length - 1;
        }

        if (nextIdx !== null && nextIdx !== currentIdx) {
          kbEvent.preventDefault();
          buttons[nextIdx]?.focus();
        }
      },
      { signal },
    );

    if (this.track) {
      this.track.addEventListener(
        'keydown',
        (event) => {
          const kbEvent = event as KeyboardEvent;
          if (kbEvent.altKey || kbEvent.ctrlKey || kbEvent.metaKey) return;
          if (isEditableTarget(kbEvent.target)) return;
          if (kbEvent.target !== this.track) return;

          const isRtl = isRtlElement(this.track!);
          switch (kbEvent.key) {
            case 'ArrowRight':
              kbEvent.preventDefault();
              if (isRtl) this.prev();
              else this.next();
              break;
            case 'ArrowLeft':
              kbEvent.preventDefault();
              if (isRtl) this.next();
              else this.prev();
              break;
            case 'Home':
              kbEvent.preventDefault();
              this.goTo(0);
              break;
            case 'End':
              kbEvent.preventDefault();
              if (this._slideCount > 0) this.goTo(this._slideCount - 1);
              break;
            case 'PageDown':
              kbEvent.preventDefault();
              this.stepPage(1);
              break;
            case 'PageUp':
              kbEvent.preventDefault();
              this.stepPage(-1);
              break;
            default:
              break;
          }
        },
        { signal },
      );

      const clearProgrammaticIntent = () => {
        this.clearPendingTarget();
        this.pinnedIndex = null;
      };
      this.track.addEventListener('pointerdown', clearProgrammaticIntent, {
        passive: true,
        signal,
      });
      this.track.addEventListener('touchstart', clearProgrammaticIntent, {
        passive: true,
        signal,
      });
      this.track.addEventListener('wheel', clearProgrammaticIntent, { passive: true, signal });

      this.track.addEventListener(
        'scroll',
        () => {
          this.scheduleScrollSync();
        },
        { passive: true, signal },
      );

      this.track.addEventListener(
        'scrollend',
        () => {
          this.finalizeScroll();
        },
        { passive: true, signal },
      );

      if (typeof ResizeObserver !== 'undefined') {
        try {
          this.resizeObserver = new ResizeObserver(() => {
            if (!this.isDestroyed) this.refresh();
          });
          this.resizeObserver.observe(this.track);
        } catch {
          this.resizeObserver = null;
        }
      } else if (typeof window !== 'undefined') {
        window.addEventListener('resize', () => this.refresh(), { passive: true, signal });
      }

      if (typeof MutationObserver !== 'undefined') {
        try {
          this.mutationObserver = new MutationObserver((records) => {
            if (this.isDestroyed || !this.track) return;
            const relevant = records.some(
              (record) =>
                (record.type === 'childList' && record.target === this.track) ||
                (record.type === 'attributes' &&
                  record.attributeName === 'hidden' &&
                  (record.target as Element | null)?.parentElement === this.track),
            );
            if (relevant) this.refresh();
          });
          this.mutationObserver.observe(this.track, {
            childList: true,
            attributes: true,
            attributeFilter: ['hidden'],
            subtree: true,
          });
        } catch {
          this.mutationObserver = null;
        }
      }
    }

    this.root.setAttribute('data-carousel-enhanced', 'true');
    this.refresh();
    this.lastAnnouncedIndex = this._activeIndex;
    this.lastDispatchedIndex = this._activeIndex;
  }

  private clearPendingTarget(): void {
    this.pendingTargetLogical = null;
    if (this.pendingClearTimer !== null) {
      clearTimeout(this.pendingClearTimer);
      this.pendingClearTimer = null;
    }
  }

  private scheduleScrollSync(): void {
    if (this.isDestroyed) return;
    if (this.settleTimer !== null) clearTimeout(this.settleTimer);
    this.settleTimer = setTimeout(() => {
      this.settleTimer = null;
      this.finalizeScroll();
    }, 150);

    if (typeof requestAnimationFrame === 'function') {
      if (this.rafId !== null) return;
      this.rafId = requestAnimationFrame(() => {
        this.rafId = null;
        if (!this.isDestroyed) this.syncFromScroll(false);
      });
    } else {
      this.syncFromScroll(false);
    }
  }

  private finalizeScroll(): void {
    if (this.isDestroyed) return;
    if (this.settleTimer !== null) {
      clearTimeout(this.settleTimer);
      this.settleTimer = null;
    }
    this.clearPendingTarget();
    this.syncFromScroll(true);
  }

  private syncObservedSlides(slides: HTMLElement[]): void {
    if (!this.resizeObserver) return;
    const current = new Set<HTMLElement>(slides);
    for (const prev of Array.from(this.observedSlides)) {
      if (!current.has(prev)) {
        try {
          this.resizeObserver.unobserve(prev);
        } catch {
          // Ignore unobserve failures on detached nodes
        }
        this.observedSlides.delete(prev);
      }
    }
    for (const slide of slides) {
      if (!this.observedSlides.has(slide)) {
        try {
          this.resizeObserver.observe(slide);
          this.observedSlides.add(slide);
        } catch {
          // Ignore observe failures
        }
      }
    }
  }

  private syncSlideSemantics(slides: HTMLElement[]): void {
    const total = slides.length;
    slides.forEach((slide, i) => {
      slide.setAttribute('data-carousel-slide', '');
      slide.setAttribute('data-carousel-index', String(i));
      if (isInteractiveSlide(slide)) return;
      const tag = slide.tagName?.toUpperCase() || '';
      if (!slide.hasAttribute('role') && !IMPLICIT_SLIDE_ROLES.has(tag)) {
        slide.setAttribute('role', 'group');
        slide.setAttribute('data-carousel-auto-role', 'true');
      }
      if (!slide.hasAttribute('aria-roledescription')) {
        slide.setAttribute('aria-roledescription', this.slideRoleDescription);
        slide.setAttribute('data-carousel-auto-roledescription', 'true');
      }
      if (
        (!slide.hasAttribute('aria-label') && !slide.hasAttribute('aria-labelledby')) ||
        slide.hasAttribute('data-carousel-auto-label')
      ) {
        slide.setAttribute('aria-label', formatCarouselLabel(this.statusTemplate, i + 1, total));
        slide.setAttribute('data-carousel-auto-label', 'true');
      }
    });
  }

  private syncIndicatorElements(total: number): void {
    if (!this.indicatorsEl) return;
    if (!this.showIndicators || total <= 1) {
      this.indicatorsEl.hidden = true;
      if (this.indicatorSlideCount !== 0) {
        this.indicatorsEl.replaceChildren?.();
        this.indicatorSlideCount = 0;
      }
      return;
    }

    this.indicatorsEl.hidden = false;
    const existing = Array.from(
      this.indicatorsEl.querySelectorAll<HTMLButtonElement>('[data-carousel-indicator]'),
    );
    if (this.indicatorSlideCount === total && existing.length === total) return;

    const doc = this.root.ownerDocument || (typeof document !== 'undefined' ? document : null);
    if (!doc || typeof doc.createElement !== 'function') return;

    const activeEl = doc.activeElement as HTMLElement | null;
    const focusedBtn = activeEl?.closest?.<HTMLButtonElement>('[data-carousel-indicator]') ?? null;
    const hadFocusInside = Boolean(focusedBtn && this.indicatorsEl.contains(focusedBtn));
    const focusedIdx = hadFocusInside
      ? Number.parseInt(focusedBtn?.getAttribute('data-carousel-indicator') || '', 10)
      : -1;

    const shared = Math.min(existing.length, total);
    for (let i = 0; i < shared; i += 1) {
      const btn = existing[i];
      btn.setAttribute('data-carousel-indicator', String(i));
      btn.setAttribute('aria-label', formatCarouselLabel(this.goToSlideTemplate, i + 1, total));
    }

    for (let i = existing.length; i < total; i += 1) {
      const btn = doc.createElement('button');
      btn.type = 'button';
      btn.className = 'carousel__indicator';
      btn.setAttribute('data-carousel-indicator', String(i));
      btn.setAttribute('aria-label', formatCarouselLabel(this.goToSlideTemplate, i + 1, total));
      const dot = doc.createElement('span');
      dot.className = 'carousel__indicator-dot';
      dot.setAttribute('aria-hidden', 'true');
      btn.appendChild(dot);
      this.indicatorsEl.appendChild(btn);
    }

    for (let i = existing.length - 1; i >= total; i -= 1) {
      existing[i].remove?.();
    }

    if (hadFocusInside && Number.isInteger(focusedIdx) && focusedIdx >= total && total > 0) {
      const surviving = this.indicatorsEl.querySelectorAll<HTMLButtonElement>(
        '[data-carousel-indicator]',
      );
      surviving[total - 1]?.focus();
    }

    this.indicatorSlideCount = total;
  }

  private applyUiState(activeIndex: number, total: number, boundary: CarouselBoundary): void {
    this._activeIndex = total > 0 ? clamp(activeIndex, 0, total - 1) : 0;
    this._slideCount = total;
    this._boundary = boundary;

    if (this.controls) {
      this.controls.hidden = total <= 1 || !boundary.isScrollable;
    }

    if (this.track) {
      if (boundary.isScrollable) {
        this.track.setAttribute('tabindex', '0');
      } else {
        this.track.removeAttribute('tabindex');
      }
    }

    if (this.prevBtn) {
      if (boundary.canPrev) {
        this.prevBtn.removeAttribute('aria-disabled');
      } else {
        this.prevBtn.setAttribute('aria-disabled', 'true');
      }
    }

    if (this.nextBtn) {
      if (boundary.canNext) {
        this.nextBtn.removeAttribute('aria-disabled');
      } else {
        this.nextBtn.setAttribute('aria-disabled', 'true');
      }
    }

    if (this.counterEl) {
      this.counterEl.textContent =
        total > 0 ? formatCarouselLabel(this.counterTemplate, this._activeIndex + 1, total) : '';
    }

    if (this.indicatorsEl && this.showIndicators && total > 1) {
      const buttons = this.indicatorsEl.querySelectorAll<HTMLButtonElement>(
        '[data-carousel-indicator]',
      );
      buttons.forEach((btn, idx) => {
        if (idx === this._activeIndex) {
          btn.setAttribute('aria-current', 'true');
        } else {
          btn.removeAttribute('aria-current');
        }
      });
    }
  }

  private syncFromScroll(settled: boolean): void {
    const m = this.measure();
    const total = m.slides.length;
    const boundary = computeCarouselBoundary(m.currentLogical, m.maxScroll);

    if (this.pendingTargetLogical !== null) {
      if (Math.abs(m.currentLogical - this.pendingTargetLogical) <= SCROLL_EPSILON) {
        this.clearPendingTarget();
      } else if (!settled) {
        return;
      }
    }

    const nearest = findNearestSlideIndex(m.clampedTargets, m.currentLogical);
    let resolvedIndex = nearest;
    if (this.pinnedIndex !== null) {
      const pinnedTarget = m.clampedTargets[this.pinnedIndex];
      if (
        this.pinnedIndex >= 0 &&
        this.pinnedIndex < total &&
        pinnedTarget !== undefined &&
        Math.abs(pinnedTarget - m.currentLogical) <= SCROLL_EPSILON
      ) {
        resolvedIndex = this.pinnedIndex;
      } else {
        this.pinnedIndex = null;
      }
    }

    this.applyUiState(resolvedIndex, total, boundary);

    if (settled && total > 0) {
      if (this._activeIndex !== this.lastDispatchedIndex) {
        this.lastDispatchedIndex = this._activeIndex;
        this.dispatchChangeEvent();
      }
      if (this._activeIndex !== this.lastAnnouncedIndex) {
        this.announceSlide(this._activeIndex, total);
      }
    }
  }

  /**
   * Re-scans slides, rebuilds indicators if slide count changed, and refreshes
   * boundary states and track focusability.
   */
  refresh(): void {
    if (this.isDestroyed) return;
    const m = this.measure();
    this.syncObservedSlides(m.slides);
    this.syncSlideSemantics(m.slides);
    this.syncIndicatorElements(m.slides.length);
    const boundary = computeCarouselBoundary(m.currentLogical, m.maxScroll);
    const nearest = findNearestSlideIndex(m.clampedTargets, m.currentLogical);
    const pinnedTarget =
      this.pinnedIndex !== null ? m.clampedTargets[this.pinnedIndex] : undefined;
    const keepPinned =
      this.pinnedIndex !== null &&
      this.pinnedIndex >= 0 &&
      this.pinnedIndex < m.slides.length &&
      pinnedTarget !== undefined &&
      Math.abs(pinnedTarget - m.currentLogical) <= SCROLL_EPSILON;
    if (!keepPinned) this.pinnedIndex = null;
    const resolvedIndex = keepPinned ? this.pinnedIndex! : nearest;
    this.applyUiState(resolvedIndex, m.slides.length, boundary);
  }

  private scrollToTarget(
    targetIndex: number,
    targetLogical: number,
    total: number,
    maxScroll: number,
    isRtl: boolean,
    rtlType: RtlScrollType,
    options?: CarouselMoveOptions,
  ): boolean {
    if (!this.track || this.isDestroyed) return false;

    const behavior: ScrollBehavior =
      options?.behavior ?? (prefersReducedMotion() ? 'instant' : 'smooth');
    const clampedTarget = clamp(targetLogical, 0, maxScroll);
    const rawLeft = fromLogicalScrollLeft(clampedTarget, maxScroll, isRtl, rtlType);

    const targetBoundary = computeCarouselBoundary(clampedTarget, maxScroll);

    if (behavior === 'instant') {
      this.clearPendingTarget();
    } else {
      this.pendingTargetLogical = clampedTarget;
      if (this.pendingClearTimer !== null) clearTimeout(this.pendingClearTimer);
      this.pendingClearTimer = setTimeout(() => {
        this.pendingClearTimer = null;
        this.finalizeScroll();
      }, 650);
    }

    if (typeof this.track.scrollTo === 'function') {
      try {
        this.track.scrollTo({ left: rawLeft, behavior });
      } catch {
        this.track.scrollLeft = rawLeft;
      }
    } else {
      this.track.scrollLeft = rawLeft;
    }

    const previousIndex = this._activeIndex;
    this.applyUiState(targetIndex, total, targetBoundary);

    if (this._activeIndex !== previousIndex || this._activeIndex !== this.lastDispatchedIndex) {
      this.lastDispatchedIndex = this._activeIndex;
      this.dispatchChangeEvent();
    }

    if (options?.announce !== false) {
      this.announceSlide(this._activeIndex, total);
    } else {
      this.lastAnnouncedIndex = this._activeIndex;
    }

    return true;
  }

  next(options?: CarouselMoveOptions): boolean {
    if (this.isDestroyed || !this.track) return false;
    this.pinnedIndex = null;
    const m = this.measure();
    if (m.slides.length <= 1) return false;
    const originLogical = this.pendingTargetLogical ?? m.currentLogical;
    const step = findNextStepTarget(m.clampedTargets, originLogical, 1);
    if (!step) return false;
    return this.scrollToTarget(
      step.index,
      step.target,
      m.slides.length,
      m.maxScroll,
      m.isRtl,
      m.rtlType,
      options,
    );
  }

  prev(options?: CarouselMoveOptions): boolean {
    if (this.isDestroyed || !this.track) return false;
    this.pinnedIndex = null;
    const m = this.measure();
    if (m.slides.length <= 1) return false;
    const originLogical = this.pendingTargetLogical ?? m.currentLogical;
    const step = findNextStepTarget(m.clampedTargets, originLogical, -1);
    if (!step) return false;
    return this.scrollToTarget(
      step.index,
      step.target,
      m.slides.length,
      m.maxScroll,
      m.isRtl,
      m.rtlType,
      options,
    );
  }

  stepPage(direction: 1 | -1, options?: CarouselMoveOptions): boolean {
    if (this.isDestroyed || !this.track) return false;
    this.pinnedIndex = null;
    const m = this.measure();
    if (m.slides.length <= 1) return false;
    const originLogical = this.pendingTargetLogical ?? m.currentLogical;
    const step = findPageStepTarget(
      m.clampedTargets,
      originLogical,
      m.clientWidth,
      m.maxScroll,
      direction,
    );
    if (!step) return false;
    return this.scrollToTarget(
      step.index,
      step.target,
      m.slides.length,
      m.maxScroll,
      m.isRtl,
      m.rtlType,
      options,
    );
  }

  goTo(index: number, options?: CarouselMoveOptions): boolean {
    if (this.isDestroyed || !this.track) return false;
    const m = this.measure();
    if (m.slides.length === 0) return false;
    if (!computeCarouselBoundary(m.currentLogical, m.maxScroll).isScrollable) return false;
    const targetIndex = clamp(Math.trunc(index), 0, m.slides.length - 1);
    const targetLogical = m.clampedTargets[targetIndex] ?? 0;
    const sharesClampedTarget = m.clampedTargets.some(
      (t, i) => i !== targetIndex && Math.abs(t - targetLogical) <= SCROLL_EPSILON,
    );
    this.pinnedIndex = sharesClampedTarget ? targetIndex : null;
    return this.scrollToTarget(
      targetIndex,
      targetLogical,
      m.slides.length,
      m.maxScroll,
      m.isRtl,
      m.rtlType,
      options,
    );
  }

  private announceSlide(index: number, total: number): void {
    if (this.isDestroyed || total <= 0) return;
    this.lastAnnouncedIndex = index;
    const message = formatCarouselLabel(this.statusTemplate, index + 1, total);

    const routed =
      this.announcerId && typeof document !== 'undefined'
        ? announce(this.announcerId, message, {
            priority: 'polite',
            signal: this.lifetime.signal,
          })
        : false;

    if (!routed && this.fallbackLiveEl) {
      const liveEl = this.fallbackLiveEl;
      const { signal } = this.lifetime;
      liveEl.textContent = '';
      queueMicrotask(() => {
        if (signal.aborted) return;
        liveEl.textContent = message;
      });
    }
  }

  private dispatchChangeEvent(): void {
    if (typeof CustomEvent === 'undefined' || typeof this.root.dispatchEvent !== 'function') return;
    try {
      this.root.dispatchEvent(
        new CustomEvent('baseline:carousel-change', {
          bubbles: true,
          detail: {
            id: this.id,
            index: this._activeIndex,
            total: this._slideCount,
            canPrev: this._boundary.canPrev,
            canNext: this._boundary.canNext,
          },
        }),
      );
    } catch {
      // CustomEvent unavailable in minimal test harness
    }
  }

  destroy(): void {
    if (this.isDestroyed) return;
    this.lifetime.abort();
    this.clearPendingTarget();
    if (this.settleTimer !== null) {
      clearTimeout(this.settleTimer);
      this.settleTimer = null;
    }
    if (this.rafId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.observedSlides.clear();
    this.mutationObserver?.disconnect();
    this.mutationObserver = null;

    for (const child of Array.from(this.track?.children ?? [])) {
      const slide = child as HTMLElement;
      slide.removeAttribute('data-carousel-slide');
      slide.removeAttribute('data-carousel-index');
      if (slide.hasAttribute('data-carousel-auto-role')) {
        slide.removeAttribute('role');
        slide.removeAttribute('data-carousel-auto-role');
      }
      if (slide.hasAttribute('data-carousel-auto-roledescription')) {
        slide.removeAttribute('aria-roledescription');
        slide.removeAttribute('data-carousel-auto-roledescription');
      }
      if (slide.hasAttribute('data-carousel-auto-label')) {
        slide.removeAttribute('aria-label');
        slide.removeAttribute('data-carousel-auto-label');
      }
    }

    if (this.controls) {
      this.controls.hidden = true;
    }
    if (this.indicatorsEl) {
      this.indicatorsEl.replaceChildren?.();
      this.indicatorsEl.hidden = true;
      this.indicatorSlideCount = -1;
    }
    if (this.track) {
      this.track.setAttribute('tabindex', '0');
    }

    this.root.removeAttribute('data-carousel-enhanced');
    liveControllers.delete(this);
    activeControllers.delete(this.root);
  }
}

export function getCarouselController(
  rootOrId: HTMLElement | string,
): CarouselController | undefined {
  if (typeof rootOrId === 'string') {
    if (typeof document === 'undefined') return undefined;
    const element = document.getElementById(rootOrId);
    if (!element) return undefined;
    return activeControllers.get(element);
  }
  return activeControllers.get(rootOrId);
}

export function purgeDisconnectedCarousels(): void {
  for (const controller of Array.from(liveControllers)) {
    if (!controller.root.isConnected) {
      controller.destroy();
    }
  }
}

/**
 * Tears down carousel controllers during View Transitions swaps. Persisted
 * carousels that survive into `newDocument` stay alive and refresh their
 * measurements rather than losing listeners.
 */
export function teardownCarousels(isSwap = false, newDocument?: Document): void {
  for (const controller of Array.from(liveControllers)) {
    const persistKey = controller.root
      .closest?.('[data-astro-transition-persist]')
      ?.getAttribute('data-astro-transition-persist');
    const survives =
      isSwap &&
      Boolean(persistKey) &&
      controller.root.isConnected &&
      Boolean(
        newDocument?.querySelector(
          `[data-astro-transition-persist="${escapeSelectorValue(persistKey!)}"]`,
        ),
      );
    if (survives) {
      controller.refresh();
    } else {
      controller.destroy();
    }
  }
}

export function initCarousels(container: Document | HTMLElement = document): void {
  purgeDisconnectedCarousels();
  container.querySelectorAll<HTMLElement>('[data-carousel-root]').forEach((root) => {
    const existing = activeControllers.get(root);
    if (existing && !existing.isDestroyed) {
      existing.refresh();
      return;
    }
    activeControllers.set(root, new CarouselController(root));
  });
}

let lifecycleBound = false;
let disconnectObserver: MutationObserver | null = null;

/**
 * Binds Astro View Transitions, BFCache, and DOM-disconnect teardown hooks once
 * per document. Safe to call repeatedly.
 */
export function bindCarouselLifecycle(): void {
  if (lifecycleBound || typeof document === 'undefined') return;
  lifecycleBound = true;

  document.addEventListener('astro:before-swap', (event) => {
    teardownCarousels(true, (event as unknown as { newDocument?: Document }).newDocument);
  });

  document.addEventListener('astro:after-swap', () => {
    initCarousels(document);
  });

  document.addEventListener('astro:page-load', () => {
    initCarousels(document);
  });

  if (typeof window !== 'undefined') {
    window.addEventListener('pageshow', (event) => {
      if ((event as PageTransitionEvent).persisted) {
        initCarousels(document);
      }
    });
  }

  try {
    if (typeof MutationObserver !== 'undefined' && document.documentElement) {
      disconnectObserver = new MutationObserver(() => {
        for (const controller of liveControllers) {
          if (!controller.root.isConnected) {
            purgeDisconnectedCarousels();
            break;
          }
        }
      });
      disconnectObserver.observe(document.documentElement, { childList: true, subtree: true });
    }
  } catch {
    // MutationObserver unavailable: ClientRouter hooks still own teardown.
  }
}
