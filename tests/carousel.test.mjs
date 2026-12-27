import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  CarouselController,
  DEFAULT_CAROUSEL_LABELS,
  SCROLL_EPSILON,
  VALID_CAROUSEL_ALIGNS,
  VALID_CAROUSEL_CONTROLS_POSITIONS,
  VALID_CAROUSEL_LAYOUTS,
  computeCarouselBoundary,
  computeSlideLogicalPosition,
  findNearestSlideIndex,
  findNextStepTarget,
  findPageStepTarget,
  formatCarouselLabel,
  fromLogicalScrollLeft,
  getCarouselController,
  initCarousels,
  normalizeCarouselAlign,
  normalizeCarouselControlsPosition,
  normalizeCarouselLayout,
  purgeDisconnectedCarousels,
  resolveCarouselLabels,
  sanitizeCarouselId,
  teardownCarousels,
  toLogicalScrollLeft,
} from '../src/lib/carousel.ts';
import {
  astroStyleInputs,
  inspectAuthorCSS,
  inspectCssGuardrails,
  inspectMarkupGuardrails,
} from '../scripts/css-contracts.mjs';

/* ------------------------------------------------------------------ */
/* Minimal fake DOM for browser-free CarouselController state machine */
/* ------------------------------------------------------------------ */

class FakeElement {
  constructor(tagName = 'div', attrs = {}, ownerDocument = null) {
    this.tagName = tagName.toUpperCase();
    this.nodeType = 1;
    this.attrs = new Map();
    this.dataset = {};
    this.ownerDocument = ownerDocument;
    this.children = [];
    this.parentElement = null;
    this.isConnected = true;
    this.listeners = new Map();
    this.textContent = '';
    this.id = '';
    this.className = '';
    this.type = '';
    this.scrollLeft = 0;
    this.scrollWidth = 0;
    this.clientWidth = 0;
    this._rect = { left: 0, right: 0, top: 0, bottom: 0 };
    this.focusCalls = 0;
    this.scrollToCalls = [];
    this._styles = new Map();
    this.style = {
      cssText: '',
      setProperty: (k, v) => this._styles.set(k, v),
      removeProperty: (k) => this._styles.delete(k),
      getPropertyValue: (k) => this._styles.get(k) || '',
    };
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'hidden' && v === false) continue;
      this.setAttribute(k, v === true ? '' : String(v));
    }
  }

  appendChild(child) {
    child.parentElement = this;
    child.ownerDocument = this.ownerDocument;
    this.children.push(child);
    return child;
  }

  replaceChildren(...nodes) {
    for (const c of this.children) c.parentElement = null;
    this.children = [];
    for (const n of nodes) this.appendChild(n);
  }

  remove() {
    if (!this.parentElement) return;
    const idx = this.parentElement.children.indexOf(this);
    if (idx >= 0) this.parentElement.children.splice(idx, 1);
    this.parentElement = null;
    this.isConnected = false;
  }

  get hidden() {
    return this.hasAttribute('hidden');
  }

  set hidden(value) {
    if (value) this.attrs.set('hidden', '');
    else this.attrs.delete('hidden');
  }

  setAttribute(name, value) {
    const str = String(value);
    this.attrs.set(name, str);
    if (name === 'id') this.id = str;
    if (name === 'class') this.className = str;
    if (name.startsWith('data-')) {
      const camel = name.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
      this.dataset[camel] = str;
    }
  }

  getAttribute(name) {
    return this.attrs.has(name) ? this.attrs.get(name) : null;
  }

  hasAttribute(name) {
    return this.attrs.has(name);
  }

  removeAttribute(name) {
    this.attrs.delete(name);
    if (name.startsWith('data-')) {
      const camel = name.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
      delete this.dataset[camel];
    }
  }

  addEventListener(type, fn, opts) {
    if (opts?.signal?.aborted) return;
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    const set = this.listeners.get(type);
    set.add(fn);
    if (opts?.signal) {
      opts.signal.addEventListener('abort', () => set.delete(fn), { once: true });
    }
  }

  dispatchEvent(event) {
    const ev = event && typeof event === 'object' ? event : { type: String(event) };
    if (ev.target === undefined) ev.target = this;
    if (ev.defaultPrevented === undefined) ev.defaultPrevented = false;
    if (typeof ev.preventDefault !== 'function') {
      ev.preventDefault = () => {
        ev.defaultPrevented = true;
      };
    }
    const set = this.listeners.get(ev.type);
    if (set) {
      for (const fn of Array.from(set)) fn(ev);
    }
    return !ev.defaultPrevented;
  }

  getBoundingClientRect() {
    return this._rect;
  }

  scrollTo(arg) {
    const left = typeof arg === 'object' && arg !== null ? Number(arg.left ?? 0) : Number(arg ?? 0);
    const behavior = typeof arg === 'object' && arg !== null ? arg.behavior : undefined;
    this.scrollToCalls.push({ left, behavior });
    this.scrollLeft = left;
  }

  focus() {
    this.focusCalls += 1;
    if (globalThis.document) {
      globalThis.document.activeElement = this;
    }
  }

  contains(node) {
    let cur = node;
    while (cur) {
      if (cur === this) return true;
      cur = cur.parentElement;
    }
    return false;
  }

  matches(selector) {
    for (const raw of selector.split(',')) {
      const part = raw.trim();
      if (!part) continue;
      if (this._matchesSimple(part)) return true;
    }
    return false;
  }

  _matchesSimple(selector) {
    let rem = selector;
    const tagMatch = rem.match(/^([a-z][a-z0-9-]*)/i);
    if (tagMatch) {
      if (this.tagName !== tagMatch[1].toUpperCase()) return false;
      rem = rem.slice(tagMatch[0].length);
    }
    for (const attrMatch of rem.matchAll(/\[([^\]=]+)(?:="([^"]*)")?\]/g)) {
      const [, name, val] = attrMatch;
      if (val === undefined) {
        if (!this.hasAttribute(name)) return false;
      } else if (this.getAttribute(name) !== val) {
        return false;
      }
    }
    for (const clsMatch of rem.matchAll(/\.([a-z0-9_-]+)/gi)) {
      const classes = (this.className || this.getAttribute('class') || '').split(/\s+/);
      if (!classes.includes(clsMatch[1])) return false;
    }
    return true;
  }

  closest(selector) {
    let cur = this;
    while (cur) {
      if (cur.matches(selector)) return cur;
      cur = cur.parentElement;
    }
    return null;
  }

  querySelectorAll(selector) {
    const out = [];
    const walk = (node) => {
      for (const child of node.children) {
        if (child.matches(selector)) out.push(child);
        walk(child);
      }
    };
    walk(this);
    return out;
  }

  querySelector(selector) {
    return this.querySelectorAll(selector)[0] ?? null;
  }
}

class FakeDocument {
  constructor() {
    this.documentElement = new FakeElement('html', {}, this);
    this.body = new FakeElement('body', {}, this);
    this.documentElement.appendChild(this.body);
    this.activeElement = null;
  }

  createElement(tag) {
    return new FakeElement(tag, {}, this);
  }

  getElementById(id) {
    return this.querySelectorAll(`[id="${id}"]`)[0] ?? null;
  }

  querySelectorAll(selector) {
    return this.documentElement.querySelectorAll(selector);
  }

  querySelector(selector) {
    return this.documentElement.querySelector(selector);
  }
}

/**
 * Builds a synthetic carousel DOM tree whose slide rects update dynamically
 * with `track.scrollLeft` in either LTR or RTL (`negative` model).
 */
function buildCarouselFixture(doc, options = {}) {
  const {
    id = 'test-carousel',
    slideCount = 4,
    slideWidth = 300,
    gap = 20,
    clientWidth = 300,
    isRtl = false,
    showIndicators = true,
    announcerId = 'site-announcer',
    mountAnnouncer = true,
    slideTag = 'div',
    align = 'start',
    persistKey = null,
  } = options;

  let host = doc.body;
  if (persistKey) {
    const persistWrap = new FakeElement('div', { 'data-astro-transition-persist': persistKey }, doc);
    doc.body.appendChild(persistWrap);
    host = persistWrap;
  }

  if (mountAnnouncer && !doc.getElementById(announcerId)) {
    const announcer = new FakeElement('div', { id: announcerId }, doc);
    const polite = new FakeElement('div', { 'data-announcer-polite': '' }, doc);
    const assertive = new FakeElement('div', { 'data-announcer-assertive': '' }, doc);
    announcer.appendChild(polite);
    announcer.appendChild(assertive);
    doc.body.appendChild(announcer);
  }

  const rootAttrs = {
    id,
    'data-carousel-root': '',
    'data-carousel-id': id,
    'data-carousel-align': align,
    'data-carousel-indicators': showIndicators ? 'true' : 'false',
    'data-carousel-announcer': announcerId,
    'data-carousel-label-slide-role': 'slide',
    'data-carousel-label-go-to': 'Go to slide {current} of {total}',
    'data-carousel-label-status': 'Slide {current} of {total}',
    'data-carousel-label-counter': '{current} / {total}',
  };
  if (isRtl) rootAttrs.dir = 'rtl';

  const root = new FakeElement('section', rootAttrs, doc);
  const track = new FakeElement('div', { id: `${id}-track`, tabindex: '0', 'data-carousel-track': '' }, doc);
  track.clientWidth = clientWidth;
  const totalWidth = slideCount > 0 ? slideCount * slideWidth + Math.max(0, slideCount - 1) * gap : 0;
  track.scrollWidth = Math.max(clientWidth, totalWidth);
  track.getBoundingClientRect = () => ({ left: 0, right: clientWidth, top: 0, bottom: 200 });

  const slides = [];
  for (let i = 0; i < slideCount; i += 1) {
    const slide = new FakeElement(slideTag, { id: `${id}-slide-${i}` }, doc);
    slide.getBoundingClientRect = () => {
      const logical = isRtl ? -track.scrollLeft : track.scrollLeft;
      const offsetFromStart = i * (slideWidth + gap) - logical;
      if (isRtl) {
        const right = clientWidth - offsetFromStart;
        return { left: right - slideWidth, right, top: 0, bottom: 200 };
      }
      return { left: offsetFromStart, right: offsetFromStart + slideWidth, top: 0, bottom: 200 };
    };
    track.appendChild(slide);
    slides.push(slide);
  }

  const controls = new FakeElement('div', { 'data-carousel-controls': '', hidden: true }, doc);
  const prevBtn = new FakeElement('button', { type: 'button', 'data-carousel-prev': '', 'aria-disabled': 'true' }, doc);
  const nextBtn = new FakeElement('button', { type: 'button', 'data-carousel-next': '' }, doc);
  const indicatorsEl = new FakeElement('div', { 'data-carousel-indicators-list': '', hidden: true }, doc);
  const counterEl = new FakeElement('p', { 'data-carousel-counter': '' }, doc);
  const liveEl = new FakeElement('div', { 'data-carousel-live': '' }, doc);

  controls.appendChild(prevBtn);
  controls.appendChild(nextBtn);
  controls.appendChild(indicatorsEl);
  controls.appendChild(counterEl);

  root.appendChild(track);
  root.appendChild(controls);
  root.appendChild(liveEl);
  host.appendChild(root);

  return { root, track, slides, controls, prevBtn, nextBtn, indicatorsEl, counterEl, liveEl };
}

async function withFakeBrowser(fn, { reducedMotion = false } = {}) {
  const prevDoc = globalThis.document;
  const prevWin = globalThis.window;
  const prevMatchMedia = globalThis.window?.matchMedia;
  const doc = new FakeDocument();
  globalThis.document = doc;
  globalThis.window = {
    matchMedia: (query) => ({
      matches: query.includes('prefers-reduced-motion: reduce') ? reducedMotion : false,
    }),
    addEventListener: () => {},
  };
  try {
    return await fn(doc);
  } finally {
    teardownCarousels(false);
    globalThis.document = prevDoc;
    globalThis.window = prevWin;
    if (globalThis.window && prevMatchMedia) {
      globalThis.window.matchMedia = prevMatchMedia;
    }
  }
}

/* ------------------------------------------------------------------ */
/* Pure helper tests                                                  */
/* ------------------------------------------------------------------ */

test('resolveCarouselLabels and formatCarouselLabel handle defaults, overrides, and $ safety', () => {
  const defaults = resolveCarouselLabels();
  assert.deepEqual(defaults, DEFAULT_CAROUSEL_LABELS);

  const custom = resolveCarouselLabels(
    {
      carousel: '  Œuvres en vedette ',
      roleDescription: 'carrousel',
      slideRoleDescription: 'diapositive',
      previous: 'Diapositive précédente',
      next: 'Diapositive suivante',
      indicators: 'Choisir une diapositive',
      goToSlide: 'Aller à la diapositive {current} sur {total}',
      status: 'Diapositive {current} sur {total}',
      counter: '{current} / {total}',
    },
    'Ignored shorthand',
  );
  assert.equal(custom.carousel, 'Œuvres en vedette');
  assert.equal(custom.roleDescription, 'carrousel');
  assert.equal(custom.previous, 'Diapositive précédente');

  const fallbackShorthand = resolveCarouselLabels({ previous: '   ' }, 'Gallery');
  assert.equal(fallbackShorthand.carousel, 'Gallery');
  assert.equal(fallbackShorthand.previous, DEFAULT_CAROUSEL_LABELS.previous);

  assert.equal(formatCarouselLabel('Slide {current} of {total} ($&)', 2, 5), 'Slide 2 of 5 ($&)');
});

test('sanitizeCarouselId and normalizers reject invalid inputs safely', () => {
  assert.equal(sanitizeCarouselId('  hero reel! 2  '), 'hero-reel-2');
  assert.equal(sanitizeCarouselId('123-works'), 'carousel-123-works');
  assert.equal(sanitizeCarouselId('   ', 'gallery'), 'gallery');

  assert.deepEqual(VALID_CAROUSEL_ALIGNS, ['start', 'center']);
  assert.deepEqual(VALID_CAROUSEL_LAYOUTS, ['reel', 'single']);
  assert.deepEqual(VALID_CAROUSEL_CONTROLS_POSITIONS, ['bottom', 'top']);

  assert.equal(normalizeCarouselAlign('center'), 'center');
  assert.equal(normalizeCarouselAlign('invalid'), 'start');
  assert.equal(normalizeCarouselLayout('single'), 'single');
  assert.equal(normalizeCarouselLayout('grid'), 'reel');
  assert.equal(normalizeCarouselControlsPosition('top'), 'top');
  assert.equal(normalizeCarouselControlsPosition('left'), 'bottom');
});

test('RTL scrollLeft conversions normalize negative, reverse, and default browser models', () => {
  // LTR
  assert.equal(toLogicalScrollLeft(240, 600, false), 240);
  assert.equal(fromLogicalScrollLeft(240, 600, false), 240);
  assert.equal(toLogicalScrollLeft(-50, 600, false), 0);

  // RTL negative (modern Chromium, Firefox, WebKit)
  assert.equal(toLogicalScrollLeft(0, 600, true, 'negative'), 0);
  assert.equal(toLogicalScrollLeft(-240, 600, true, 'negative'), 240);
  assert.equal(toLogicalScrollLeft(-600, 600, true, 'negative'), 600);
  assert.equal(Object.is(fromLogicalScrollLeft(0, 600, true, 'negative'), 0), true, 'Avoids -0');
  assert.equal(fromLogicalScrollLeft(240, 600, true, 'negative'), -240);
  assert.equal(fromLogicalScrollLeft(600, 600, true, 'negative'), -600);

  // RTL reverse (0 at right, +maxScroll at left)
  assert.equal(toLogicalScrollLeft(0, 600, true, 'reverse'), 0);
  assert.equal(toLogicalScrollLeft(240, 600, true, 'reverse'), 240);
  assert.equal(fromLogicalScrollLeft(240, 600, true, 'reverse'), 240);

  // RTL default (maxScroll at right/start, 0 at left/end)
  assert.equal(toLogicalScrollLeft(600, 600, true, 'default'), 0);
  assert.equal(toLogicalScrollLeft(360, 600, true, 'default'), 240);
  assert.equal(toLogicalScrollLeft(0, 600, true, 'default'), 600);
  assert.equal(fromLogicalScrollLeft(0, 600, true, 'default'), 600);
  assert.equal(fromLogicalScrollLeft(240, 600, true, 'default'), 360);
  assert.equal(fromLogicalScrollLeft(600, 600, true, 'default'), 0);
});

test('boundary, snap-anchor, nearest-slide, and multi-card clamped step math stay exact', () => {
  assert.deepEqual(computeCarouselBoundary(0, 0), {
    atStart: true,
    atEnd: true,
    canPrev: false,
    canNext: false,
    isScrollable: false,
  });

  // Subpixel tolerance at boundaries
  assert.equal(computeCarouselBoundary(1.5, 600, SCROLL_EPSILON).canPrev, false);
  assert.equal(computeCarouselBoundary(598.6, 600, SCROLL_EPSILON).canNext, false);
  assert.equal(computeCarouselBoundary(150, 600).canPrev, true);
  assert.equal(computeCarouselBoundary(150, 600).canNext, true);

  // Snap position in LTR start, RTL start (with scroll-padding), and center
  assert.equal(
    computeSlideLogicalPosition({ left: 320, right: 620 }, { left: 20, right: 420 }, 0, {
      isRtl: false,
      align: 'start',
      scrollPaddingStart: 20,
    }),
    280,
  );
  assert.equal(
    computeSlideLogicalPosition({ left: -20, right: 180 }, { left: 0, right: 400 }, 0, {
      isRtl: true,
      align: 'start',
      scrollPaddingStart: 0,
    }),
    220,
  );
  assert.equal(
    computeSlideLogicalPosition({ left: 350, right: 550 }, { left: 0, right: 400 }, 100, {
      isRtl: false,
      align: 'center',
    }),
    350,
  );
  // Track borders and asymmetric scroll-padding-inline-end adjust snapport geometry
  assert.equal(
    computeSlideLogicalPosition({ left: 320, right: 620 }, { left: 10, right: 410 }, 0, {
      isRtl: false,
      align: 'start',
      scrollPaddingStart: 20,
      borderLeft: 4,
      borderRight: 4,
    }),
    286,
  );
  assert.equal(
    computeSlideLogicalPosition({ left: 200, right: 400 }, { left: 0, right: 600 }, 0, {
      isRtl: false,
      align: 'center',
      scrollPaddingStart: 40,
      scrollPaddingEnd: 0,
    }),
    -20,
  );

  // Multi-card reel where trailing slides 2, 3, 4 clamp to maxScroll = 464
  const rawPositions = [0, 276, 552, 828, 1104];
  const clamped = [0, 276, 464, 464, 464];
  assert.equal(findNearestSlideIndex(rawPositions, 464), 2);
  assert.equal(findNearestSlideIndex(clamped, 464), 2);
  assert.deepEqual(findNextStepTarget(clamped, 0, 1), { index: 1, target: 276 });
  assert.deepEqual(findNextStepTarget(clamped, 276, 1), { index: 2, target: 464 });
  assert.equal(findNextStepTarget(clamped, 464, 1), null);
  // Stepping backward from clamped end jumps cleanly to slide 1 (276), never stuck on clamped 3 or 4
  assert.deepEqual(findNextStepTarget(clamped, 464, -1), { index: 1, target: 276 });
  assert.deepEqual(findNextStepTarget(clamped, 276, -1), { index: 0, target: 0 });
  assert.equal(findNextStepTarget(clamped, 0, -1), null);

  // Leading tied clamped targets (align="center" reel) step backward to canonical first index 0
  const centerClamped = [0, 0, 290, 580, 580];
  assert.equal(findNearestSlideIndex(centerClamped, 0), 0);
  assert.deepEqual(findNextStepTarget(centerClamped, 290, -1), { index: 0, target: 0 });

  // Page step advances roughly a viewport while snapping to a slide boundary
  const singleTargets = [0, 320, 640, 960, 1280];
  assert.deepEqual(findPageStepTarget(singleTargets, 0, 700, 1280, 1), { index: 2, target: 640 });
  assert.deepEqual(findPageStepTarget(singleTargets, 1280, 700, 1280, -1), { index: 2, target: 640 });
});

/* ------------------------------------------------------------------ */
/* Controller state machine, keyboard, RTL, Announcer, and teardown   */
/* ------------------------------------------------------------------ */

test('CarouselController enhances slides, handles prev/next boundaries, rapid chaining, and Announcer', async () => {
  await withFakeBrowser(async (doc) => {
    const fx = buildCarouselFixture(doc, {
      id: 'hero-reel',
      slideCount: 4,
      slideWidth: 300,
      gap: 20,
      clientWidth: 300,
      slideTag: 'div',
    });

    const changeEvents = [];
    fx.root.addEventListener('baseline:carousel-change', (ev) => changeEvents.push(ev.detail));

    initCarousels(doc);
    const ctrl = getCarouselController('hero-reel');
    assert.ok(ctrl instanceof CarouselController);
    assert.equal(fx.root.getAttribute('data-carousel-enhanced'), 'true');
    assert.equal(fx.controls.hidden, false);
    assert.equal(fx.prevBtn.getAttribute('aria-disabled'), 'true');
    assert.equal(fx.nextBtn.getAttribute('aria-disabled'), null);
    assert.equal(fx.counterEl.textContent, '1 / 4');

    // Non-semantic <div> slides receive role="group", aria-roledescription, and localized aria-label
    assert.equal(fx.slides[0].getAttribute('role'), 'group');
    assert.equal(fx.slides[0].getAttribute('aria-roledescription'), 'slide');
    assert.equal(fx.slides[0].getAttribute('aria-label'), 'Slide 1 of 4');

    // Indicators built dynamically with aria-current="true" on first item
    const indicators = fx.indicatorsEl.querySelectorAll('[data-carousel-indicator]');
    assert.equal(indicators.length, 4);
    assert.equal(indicators[0].getAttribute('aria-current'), 'true');
    assert.equal(indicators[1].getAttribute('aria-current'), null);

    // No announcement fired on initial mount
    const politeRegion = doc.getElementById('site-announcer').querySelector('[data-announcer-polite]');
    await Promise.resolve();
    assert.equal(politeRegion.textContent, '');

    // Rapid double-click Next while smooth scroll is in flight chains from slide 0 -> 1 -> 2
    fx.nextBtn.dispatchEvent({ type: 'click' });
    assert.equal(ctrl.activeIndex, 1);
    assert.equal(fx.track.scrollToCalls[0].left, 320);
    assert.equal(fx.track.scrollToCalls[0].behavior, 'smooth');

    // Simulate mid-flight scrollLeft still near slide 0 before second click
    fx.track.scrollLeft = 40;
    fx.nextBtn.dispatchEvent({ type: 'click' });
    assert.equal(ctrl.activeIndex, 2);
    assert.equal(fx.track.scrollToCalls[1].left, 640);

    // Reach end boundary: nextBtn gets aria-disabled="true", clicking again is a no-op
    fx.nextBtn.dispatchEvent({ type: 'click' });
    assert.equal(ctrl.activeIndex, 3);
    assert.equal(fx.nextBtn.getAttribute('aria-disabled'), 'true');
    assert.equal(fx.prevBtn.getAttribute('aria-disabled'), null);
    assert.equal(fx.counterEl.textContent, '4 / 4');
    assert.equal(indicators[3].getAttribute('aria-current'), 'true');

    await Promise.resolve();
    assert.equal(politeRegion.textContent, 'Slide 4 of 4');
    assert.equal(fx.liveEl.textContent, '', 'Internal fallback live region stays quiet when Announcer is mounted');

    const callCountBeforeDisabledClick = fx.track.scrollToCalls.length;
    fx.nextBtn.dispatchEvent({ type: 'click' });
    assert.equal(fx.track.scrollToCalls.length, callCountBeforeDisabledClick);

    assert.equal(changeEvents.length, 3);
    assert.deepEqual(changeEvents[2], {
      id: 'hero-reel',
      index: 3,
      total: 4,
      canPrev: true,
      canNext: false,
    });

    // Manual scroll + scrollend reconciles activeIndex, boundary states, counter, indicators, and Announcer
    fx.track.dispatchEvent({ type: 'wheel' });
    fx.track.scrollLeft = 320;
    fx.track.dispatchEvent({ type: 'scroll' });
    fx.track.dispatchEvent({ type: 'scrollend' });
    assert.equal(ctrl.activeIndex, 1);
    assert.equal(fx.counterEl.textContent, '2 / 4');
    assert.equal(fx.prevBtn.getAttribute('aria-disabled'), null);
    assert.equal(fx.nextBtn.getAttribute('aria-disabled'), null);
    assert.equal(indicators[1].getAttribute('aria-current'), 'true');
    await Promise.resolve();
    assert.equal(politeRegion.textContent, 'Slide 2 of 4');
  });
});

test('CarouselController supports reduced-motion instant scroll, RTL keyboard arrows, editable guards, and fallback live region', async () => {
  await withFakeBrowser(
    async (doc) => {
      const fx = buildCarouselFixture(doc, {
        id: 'rtl-reel',
        slideCount: 3,
        slideWidth: 400,
        gap: 0,
        clientWidth: 400,
        isRtl: true,
        slideTag: 'article',
        mountAnnouncer: false,
      });

      initCarousels(doc);
      const ctrl = getCarouselController('rtl-reel');

      // Semantic <article> slides preserve implicit article role (no role="group" override)
      assert.equal(fx.slides[0].getAttribute('role'), null);
      assert.equal(fx.slides[0].getAttribute('aria-roledescription'), 'slide');

      // In RTL, ArrowLeft moves forward (next), ArrowRight moves backward (prev)
      fx.track.dispatchEvent({ type: 'keydown', key: 'ArrowLeft', target: fx.track });
      assert.equal(ctrl.activeIndex, 1);
      assert.equal(fx.track.scrollToCalls[0].left, -400);
      assert.equal(fx.track.scrollToCalls[0].behavior, 'instant');

      await Promise.resolve();
      assert.equal(fx.liveEl.textContent, 'Slide 2 of 3', 'Fallback live region announces when Announcer is absent');

      // Home / End keys jump directly to boundaries
      fx.track.dispatchEvent({ type: 'keydown', key: 'End', target: fx.track });
      assert.equal(ctrl.activeIndex, 2);
      assert.equal(fx.track.scrollLeft, -800);

      fx.track.dispatchEvent({ type: 'keydown', key: 'ArrowRight', target: fx.track });
      assert.equal(ctrl.activeIndex, 1);
      assert.equal(fx.track.scrollLeft, -400);

      fx.track.dispatchEvent({ type: 'keydown', key: 'Home', target: fx.track });
      assert.equal(ctrl.activeIndex, 0);
      assert.equal(fx.track.scrollLeft, 0);

      // Editable inputs inside a slide never get hijacked by track keydown
      const input = new FakeElement('input', {}, doc);
      fx.slides[0].appendChild(input);
      const ev = { type: 'keydown', key: 'ArrowLeft', target: input, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
      fx.track.dispatchEvent(ev);
      assert.equal(ev.defaultPrevented, false);
      assert.equal(ctrl.activeIndex, 0);

      // Indicator arrow keys mirror in RTL
      const indButtons = fx.indicatorsEl.querySelectorAll('[data-carousel-indicator]');
      fx.indicatorsEl.dispatchEvent({ type: 'keydown', key: 'ArrowLeft', target: indButtons[0] });
      assert.equal(indButtons[1].focusCalls, 1);
      fx.indicatorsEl.dispatchEvent({ type: 'keydown', key: 'End', target: indButtons[1] });
      assert.equal(indButtons[2].focusCalls, 1);
      fx.indicatorsEl.dispatchEvent({ type: 'keydown', key: 'Home', target: indButtons[2] });
      assert.equal(indButtons[0].focusCalls, 1);
    },
    { reducedMotion: true },
  );
});

test('CarouselController hides controls when single-item or non-scrollable and refuses goTo', async () => {
  await withFakeBrowser((doc) => {
    const single = buildCarouselFixture(doc, { id: 'one-item', slideCount: 1, slideWidth: 300, clientWidth: 300 });
    const fitsAll = buildCarouselFixture(doc, { id: 'fits-all', slideCount: 2, slideWidth: 200, gap: 20, clientWidth: 900 });

    initCarousels(doc);
    const fitsCtrl = getCarouselController('fits-all');

    assert.equal(single.controls.hidden, true);
    assert.equal(single.track.hasAttribute('tabindex'), false);

    assert.equal(fitsAll.controls.hidden, true, 'Non-scrollable reel hides dead controls');
    assert.equal(fitsAll.prevBtn.getAttribute('aria-disabled'), 'true');
    assert.equal(fitsAll.nextBtn.getAttribute('aria-disabled'), 'true');
    assert.equal(fitsAll.track.hasAttribute('tabindex'), false);
    assert.equal(fitsCtrl.goTo(1), false, 'goTo is a no-op when non-scrollable');

    // Narrowing the container reveals controls automatically on refresh()
    fitsAll.track.clientWidth = 300;
    fitsCtrl.refresh();
    assert.equal(fitsAll.controls.hidden, false);
    assert.equal(fitsAll.nextBtn.getAttribute('aria-disabled'), null);
    assert.equal(fitsAll.track.getAttribute('tabindex'), '0');
  });
});

test('CarouselController prevents reel end bounce-back and handles align=center start/end clamping', async () => {
  await withFakeBrowser((doc) => {
    // 4 slides of 320px + 36px gap = 1388px inside 1344px track -> maxScroll = 44px
    const tightReel = buildCarouselFixture(doc, {
      id: 'tight-reel',
      slideCount: 4,
      slideWidth: 320,
      gap: 36,
      clientWidth: 1344,
    });
    const events = [];
    tightReel.root.addEventListener('baseline:carousel-change', (ev) => events.push(ev.detail));

    initCarousels(doc);
    const tightCtrl = getCarouselController('tight-reel');
    assert.equal(tightCtrl.activeIndex, 0);
    assert.equal(tightReel.counterEl.textContent, '1 / 4');

    tightReel.nextBtn.dispatchEvent({ type: 'click' });
    assert.equal(tightCtrl.activeIndex, 1);
    assert.equal(tightReel.counterEl.textContent, '2 / 4');
    assert.equal(tightReel.nextBtn.getAttribute('aria-disabled'), 'true');

    // Settling scrollend at maxScroll=44 must NOT bounce activeIndex back to 0
    tightReel.track.dispatchEvent({ type: 'scrollend' });
    assert.equal(tightCtrl.activeIndex, 1);
    assert.equal(tightReel.counterEl.textContent, '2 / 4');
    assert.equal(events.length, 1, 'No duplicate bounce-back change event after scrollend');

    // align="center" reel starts at slide 0 (1 / 5), steps forward and back to 0, and pins start ties
    const center = buildCarouselFixture(doc, {
      id: 'center-reel',
      slideCount: 5,
      slideWidth: 300,
      gap: 20,
      clientWidth: 1000,
      align: 'center',
    });
    initCarousels(doc);
    const centerCtrl = getCarouselController('center-reel');
    assert.equal(centerCtrl.activeIndex, 0, 'align=center starts on slide 0, not slide 1');
    assert.equal(center.counterEl.textContent, '1 / 5');
    assert.equal(center.prevBtn.getAttribute('aria-disabled'), 'true');

    centerCtrl.next({ behavior: 'instant' });
    assert.equal(centerCtrl.activeIndex, 2);
    centerCtrl.prev({ behavior: 'instant' });
    assert.equal(centerCtrl.activeIndex, 0, 'prev() from slide 2 returns to canonical slide 0');
    center.track.dispatchEvent({ type: 'scrollend' });
    assert.equal(centerCtrl.activeIndex, 0);

    // Clicking indicator 1 (tied at clamped target 0) stays pinned across scrollend/refresh
    centerCtrl.goTo(1, { behavior: 'instant' });
    assert.equal(centerCtrl.activeIndex, 1);
    center.track.dispatchEvent({ type: 'scrollend' });
    centerCtrl.refresh();
    assert.equal(centerCtrl.activeIndex, 1);
  });
});

test('CarouselController preserves indicator focus on slide mutations, respects modifier keys, and avoids clobbering interactive slides', async () => {
  await withFakeBrowser((doc) => {
    const fx = buildCarouselFixture(doc, {
      id: 'interactive-reel',
      slideCount: 3,
      slideWidth: 300,
      gap: 20,
      clientWidth: 300,
      slideTag: 'a',
    });

    initCarousels(doc);
    const ctrl = getCarouselController('interactive-reel');

    // Direct <a> slides must keep native link semantics (no role="group" or overwritten aria-label)
    assert.equal(fx.slides[0].getAttribute('role'), null);
    assert.equal(fx.slides[0].getAttribute('aria-label'), null);
    assert.equal(fx.slides[0].getAttribute('aria-roledescription'), null);
    assert.equal(fx.slides[0].getAttribute('data-carousel-slide'), '');

    // Modifier-key arrow presses (Alt+ArrowRight, Ctrl+ArrowRight) on indicators are never hijacked
    const initialIndicators = fx.indicatorsEl.querySelectorAll('[data-carousel-indicator]');
    initialIndicators[0].focus();
    const altEv = {
      type: 'keydown',
      key: 'ArrowRight',
      altKey: true,
      target: initialIndicators[0],
      defaultPrevented: false,
      preventDefault() {
        this.defaultPrevented = true;
      },
    };
    fx.indicatorsEl.dispatchEvent(altEv);
    assert.equal(altEv.defaultPrevented, false);
    assert.equal(doc.activeElement, initialIndicators[0]);

    // Appending a slide updates indicator labels in place without detaching the focused indicator
    initialIndicators[1].focus();
    const extraSlide = doc.createElement('div');
    extraSlide.getBoundingClientRect = () => ({ left: 960, right: 1260, top: 0, bottom: 200 });
    fx.track.appendChild(extraSlide);
    fx.track.scrollWidth = 1260;
    ctrl.refresh();
    assert.equal(doc.activeElement, initialIndicators[1], 'Focused indicator button stays intact when a slide is appended');
    assert.equal(initialIndicators[1].getAttribute('aria-label'), 'Go to slide 2 of 4');

    // Removing the slide whose indicator is focused moves focus to the new last indicator
    const fourIndicators = fx.indicatorsEl.querySelectorAll('[data-carousel-indicator]');
    fourIndicators[3].focus();
    extraSlide.remove();
    fx.track.scrollWidth = 940;
    ctrl.refresh();
    const threeIndicators = fx.indicatorsEl.querySelectorAll('[data-carousel-indicator]');
    assert.equal(threeIndicators.length, 3);
    assert.equal(doc.activeElement, threeIndicators[2], 'Focus moves to new last indicator when focused indicator is removed');

    // Hiding a slide before destroy() still gets cleaned up on teardown
    fx.slides[2].hidden = true;
    ctrl.destroy();
    assert.equal(fx.slides[2].hasAttribute('data-carousel-slide'), false);
    assert.equal(fx.slides[2].hasAttribute('data-carousel-index'), false);
  });
});

test('View Transitions teardown cleans up non-persisted carousels while keeping persisted carousels alive', async () => {
  await withFakeBrowser((doc) => {
    const normal = buildCarouselFixture(doc, { id: 'swap-normal', slideCount: 3 });
    const persisted = buildCarouselFixture(doc, { id: 'swap-persisted', slideCount: 3, persistKey: 'keep-carousel' });

    initCarousels(doc);
    const normalCtrl = getCarouselController('swap-normal');
    const persistedCtrl = getCarouselController('swap-persisted');
    assert.ok(normalCtrl && !normalCtrl.isDestroyed);
    assert.ok(persistedCtrl && !persistedCtrl.isDestroyed);

    // Simulate incoming document retaining [data-astro-transition-persist="keep-carousel"]
    const nextDoc = new FakeDocument();
    nextDoc.body.appendChild(new FakeElement('div', { 'data-astro-transition-persist': 'keep-carousel' }, nextDoc));

    teardownCarousels(true, nextDoc);

    assert.equal(normalCtrl.isDestroyed, true);
    assert.equal(normal.root.hasAttribute('data-carousel-enhanced'), false);
    assert.equal(normal.controls.hidden, true);
    assert.equal(normal.track.getAttribute('tabindex'), '0', 'Restores zero-JS focusable track on teardown');
    assert.equal(normal.slides[0].hasAttribute('role'), false, 'Removes auto-applied slide role on teardown');

    assert.equal(persistedCtrl.isDestroyed, false);
    assert.equal(persisted.root.getAttribute('data-carousel-enhanced'), 'true');

    // Detaching persisted root triggers purgeDisconnectedCarousels cleanup
    persisted.root.isConnected = false;
    purgeDisconnectedCarousels();
    assert.equal(persistedCtrl.isDestroyed, true);
  });
});

/* ------------------------------------------------------------------ */
/* Strict CSS and markup guardrail verification                       */
/* ------------------------------------------------------------------ */

test('Carousel.astro satisfies Baseline CSS layer contracts and strict token/markup guardrails', () => {
  const source = readFileSync(new URL('../src/components/Carousel.astro', import.meta.url), 'utf8');
  const styleInputs = astroStyleInputs(source, 'src/components/Carousel.astro');
  assert.ok(styleInputs.length > 0, 'Carousel.astro should define component styles');

  for (const input of styleInputs) {
    assert.deepEqual(inspectAuthorCSS(input.css, input), []);
    assert.deepEqual(inspectCssGuardrails(input.css, input), []);
  }
  assert.deepEqual(inspectMarkupGuardrails(source, 'src/components/Carousel.astro'), []);
});
