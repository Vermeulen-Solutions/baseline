import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  DEFAULT_POPOVER_MENU_LABELS,
  PopoverMenuController,
  VALID_POPOVER_ALIGNS,
  VALID_POPOVER_PLACEMENTS,
  buildPopoverAnchorIdent,
  closeAllPopoverMenus,
  closePopoverMenu,
  computePopoverPosition,
  getPopoverMenuController,
  initPopoverMenus,
  isAnchoredRectAligned,
  isRectWithinViewport,
  normalizePopoverAlign,
  normalizePopoverPlacement,
  openPopoverMenu,
  purgeDisconnectedPopoverMenus,
  resolvePopoverMenuLabels,
  sanitizePopoverHref,
  sanitizePopoverMenuId,
  teardownPopoverMenus,
  togglePopoverMenu,
} from '../src/lib/popover-menu.ts';
import {
  astroStyleInputs,
  inspectAuthorCSS,
  inspectCssGuardrails,
  inspectMarkupGuardrails,
} from '../scripts/css-contracts.mjs';

/* ------------------------------------------------------------------ */
/* Minimal fake DOM for browser-free PopoverMenuController testing    */
/* ------------------------------------------------------------------ */

class FakeElement {
  constructor(tagName = 'div', attrs = {}) {
    this.tagName = tagName.toUpperCase();
    this.attrs = new Map(Object.entries(attrs));
    this.id = attrs.id || '';
    if (attrs.hidden === false) this.attrs.delete('hidden');
    this.children = [];
    this.parentElement = null;
    this.isConnected = true;
    this.listeners = new Map();
    this.open = false;
    this._popoverOpen = false;
    this._rect = { left: 40, top: 60, right: 160, bottom: 104, width: 120, height: 44 };
    this.offsetWidth = 0;
    this.offsetHeight = 0;
    this._styles = new Map();
    this.style = {
      setProperty: (k, v) => this._styles.set(k, v),
      removeProperty: (k) => this._styles.delete(k),
      getPropertyValue: (k) => this._styles.get(k) || '',
    };
    this.focusCalls = [];
    this.dispatchedEvents = [];
  }

  get childNodes() {
    return this.children;
  }

  get hidden() {
    return this.attrs.has('hidden');
  }

  set hidden(val) {
    if (val) this.attrs.set('hidden', '');
    else this.attrs.delete('hidden');
  }

  appendChild(child) {
    if (child.parentElement) {
      const idx = child.parentElement.children.indexOf(child);
      if (idx !== -1) child.parentElement.children.splice(idx, 1);
    }
    child.parentElement = this;
    this.children.push(child);
    return child;
  }

  insertBefore(child, ref) {
    if (child.parentElement) {
      const idx = child.parentElement.children.indexOf(child);
      if (idx !== -1) child.parentElement.children.splice(idx, 1);
    }
    child.parentElement = this;
    const refIdx = ref ? this.children.indexOf(ref) : -1;
    if (refIdx === -1) this.children.push(child);
    else this.children.splice(refIdx, 0, child);
    return child;
  }

  getAttribute(name) {
    if (name === 'id' && this.id) return this.id;
    return this.attrs.has(name) ? String(this.attrs.get(name)) : null;
  }

  setAttribute(name, value) {
    if (name === 'id') this.id = String(value);
    this.attrs.set(name, String(value));
  }

  removeAttribute(name) {
    if (name === 'id') this.id = '';
    this.attrs.delete(name);
  }

  hasAttribute(name) {
    return this.attrs.has(name);
  }

  contains(target) {
    if (!target) return false;
    if (target === this) return true;
    return this.children.some((c) => typeof c.contains === 'function' && c.contains(target));
  }

  matches(selector) {
    const trimmed = selector.trim();
    if (trimmed === ':popover-open') {
      return this.hasAttribute('popover') && this._popoverOpen;
    }
    for (const part of trimmed.split(',').map((s) => s.trim())) {
      if (this._matchesSimple(part)) return true;
    }
    return false;
  }

  _matchesSimple(part) {
    if (part.startsWith(':scope > ')) return false;
    const cleaned = part.replace(/:not\([^)]*\)/g, '');
    const notMatches = [...part.matchAll(/:not\(([^)]+)\)/g)].map((m) => m[1]);
    for (const neg of notMatches) {
      if (this._matchesSimple(neg)) return false;
    }
    const tagMatch = cleaned.match(/^([a-zA-Z0-9-]+)/);
    if (tagMatch && this.tagName !== tagMatch[1].toUpperCase()) return false;
    for (const m of cleaned.matchAll(/\[([^=\]]+)(?:="([^"]*)")?\]/g)) {
      const [, attr, expected] = m;
      if (!this.hasAttribute(attr)) return false;
      if (expected !== undefined && this.getAttribute(attr) !== expected) return false;
    }
    return true;
  }

  closest(selector) {
    let curr = this;
    while (curr) {
      if (curr.matches(selector)) return curr;
      curr = curr.parentElement;
    }
    return null;
  }

  querySelectorAll(selector) {
    const parts = selector.split(',').map((s) => s.trim());
    const results = [];
    const check = (el, directOnly, sel) => {
      if (directOnly) {
        for (const child of el.children) {
          if (child.matches(sel) && !results.includes(child)) results.push(child);
        }
      } else {
        const walk = (node) => {
          for (const child of node.children) {
            if (child.matches(sel) && !results.includes(child)) results.push(child);
            walk(child);
          }
        };
        walk(el);
      }
    };
    for (const part of parts) {
      if (part.startsWith(':scope > ')) {
        check(this, true, part.slice(':scope > '.length));
      } else {
        check(this, false, part);
      }
    }
    return results;
  }

  querySelector(selector) {
    return this.querySelectorAll(selector)[0] ?? null;
  }

  getBoundingClientRect() {
    return { ...this._rect };
  }

  addEventListener(type, fn, opts) {
    const signal = typeof opts === 'object' && opts ? opts.signal : undefined;
    if (signal?.aborted) return;
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type).add(fn);
    if (signal) {
      signal.addEventListener('abort', () => {
        this.listeners.get(type)?.delete(fn);
      });
    }
  }

  removeEventListener(type, fn) {
    this.listeners.get(type)?.delete(fn);
  }

  dispatchEvent(event) {
    this.dispatchedEvents.push(event);
    const fns = this.listeners.get(event.type);
    if (fns) {
      for (const fn of Array.from(fns)) fn(event);
    }
    return !event.defaultPrevented;
  }

  focus(options) {
    this.focusCalls.push(options ?? {});
    if (globalThis.document) {
      globalThis.document.activeElement = this;
    }
  }
}

class FakeEventTarget {
  constructor() {
    this.listeners = new Map();
  }
  addEventListener(type, fn, opts) {
    const signal = typeof opts === 'object' && opts ? opts.signal : undefined;
    if (signal?.aborted) return;
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type).add(fn);
    if (signal) {
      signal.addEventListener('abort', () => {
        this.listeners.get(type)?.delete(fn);
      });
    }
  }
  removeEventListener(type, fn) {
    this.listeners.get(type)?.delete(fn);
  }
  dispatchEvent(event) {
    const fns = this.listeners.get(event.type);
    if (fns) {
      for (const fn of Array.from(fns)) fn(event);
    }
    return !event.defaultPrevented;
  }
}

function createFakeEnvironment({
  nativePopover = true,
  cssAnchor = false,
  viewportWidth = 1280,
  viewportHeight = 800,
  dir = 'ltr',
} = {}) {
  const prevWindow = globalThis.window;
  const prevDocument = globalThis.document;
  const prevCSS = globalThis.CSS;
  const prevCustomEvent = globalThis.CustomEvent;

  const docTarget = new FakeEventTarget();
  const winTarget = new FakeEventTarget();
  const body = new FakeElement('body');
  const docEl = new FakeElement('html', { dir });
  docEl.appendChild(body);

  const documentMock = {
    documentElement: docEl,
    body,
    activeElement: body,
    addEventListener: docTarget.addEventListener.bind(docTarget),
    removeEventListener: docTarget.removeEventListener.bind(docTarget),
    dispatchEvent: docTarget.dispatchEvent.bind(docTarget),
    querySelectorAll: (sel) => docEl.querySelectorAll(sel),
    querySelector: (sel) => docEl.querySelector(sel),
    getElementById: (id) => {
      const walk = (n) => {
        if (n.id === id) return n;
        for (const c of n.children) {
          const found = walk(c);
          if (found) return found;
        }
        return null;
      };
      return walk(docEl);
    },
  };

  const windowMock = {
    innerWidth: viewportWidth,
    innerHeight: viewportHeight,
    addEventListener: winTarget.addEventListener.bind(winTarget),
    removeEventListener: winTarget.removeEventListener.bind(winTarget),
    dispatchEvent: winTarget.dispatchEvent.bind(winTarget),
    getComputedStyle: (el) => ({
      direction: el.closest?.('[dir]')?.getAttribute('dir') || dir,
      display: el.hidden ? 'none' : 'block',
      visibility: 'visible',
    }),
  };

  globalThis.document = documentMock;
  globalThis.window = windowMock;
  globalThis.CSS = {
    supports: () => cssAnchor,
  };
  if (typeof globalThis.CustomEvent !== 'function') {
    globalThis.CustomEvent = class CustomEvent {
      constructor(type, init = {}) {
        this.type = type;
        this.bubbles = Boolean(init.bubbles);
        this.detail = init.detail;
        this.defaultPrevented = false;
      }
      preventDefault() {
        this.defaultPrevented = true;
      }
      stopPropagation() {}
    };
  }

  function buildPopoverDom({
    id = 'menu-1',
    placement = 'bottom',
    align = 'start',
    closeOnSelect = true,
    fallbackMode = 'details',
    withCustomSlot = false,
    triggerRect = { left: 40, top: 60, right: 160, bottom: 104, width: 120, height: 44 },
    panelWidth = 220,
    panelHeight = 140,
  } = {}) {
    const root = new FakeElement('div', {
      id,
      'data-popover-menu': '',
      'data-popover-menu-id': id,
      'data-popover-placement': placement,
      'data-popover-align': align,
      'data-popover-close-on-select': String(closeOnSelect),
      'data-popover-fallback-mode': fallbackMode,
    });

    let fallbackLink = null;
    if (fallbackMode === 'link') {
      fallbackLink = new FakeElement('a', {
        href: '/languages/',
        'data-popover-fallback': id,
      });
      if (withCustomSlot) {
        const slotWrap = new FakeElement('span', { 'data-popover-fallback-slot': '' });
        slotWrap.appendChild(new FakeElement('span', { 'data-custom-icon': 'true' }));
        fallbackLink.appendChild(slotWrap);
      }
      root.appendChild(fallbackLink);
    }

    const trigger = new FakeElement('button', {
      id: `${id}-trigger`,
      type: 'button',
      'aria-expanded': 'false',
      'aria-controls': `${id}-panel`,
      'data-popover-trigger': '',
      hidden: '',
    });
    trigger._rect = { ...triggerRect };
    const triggerSlot = new FakeElement('span', { 'data-popover-trigger-slot': '' });
    trigger.appendChild(triggerSlot);
    root.appendChild(trigger);

    const panel = new FakeElement('div', {
      id: `${id}-panel`,
      'data-popover-panel': '',
    });
    panel.offsetWidth = panelWidth;
    panel.offsetHeight = panelHeight;
    panel._rect = {
      left: triggerRect.left,
      top: triggerRect.bottom + 6,
      right: triggerRect.left + panelWidth,
      bottom: triggerRect.bottom + 6 + panelHeight,
      width: panelWidth,
      height: panelHeight,
    };

    if (nativePopover) {
      panel.showPopover = function showPopover() {
        if (this._popoverOpen) return;
        this._popoverOpen = true;
        this.dispatchEvent({ type: 'beforetoggle', newState: 'open', oldState: 'closed' });
        this.dispatchEvent({ type: 'toggle', newState: 'open', oldState: 'closed' });
      };
      panel.hidePopover = function hidePopover() {
        if (!this._popoverOpen) return;
        this._popoverOpen = false;
        this.dispatchEvent({ type: 'beforetoggle', newState: 'closed', oldState: 'open' });
        this.dispatchEvent({ type: 'toggle', newState: 'closed', oldState: 'open' });
      };
    }

    const linkItem = new FakeElement('a', { href: '#one', id: `${id}-link` });
    const btnItem = new FakeElement('button', { type: 'button', id: `${id}-btn` });
    const keepOpenBtn = new FakeElement('button', {
      type: 'button',
      id: `${id}-keep`,
      'data-popover-keep-open': '',
    });
    panel.appendChild(linkItem);
    panel.appendChild(btnItem);
    panel.appendChild(keepOpenBtn);

    let disclosure = null;
    if (fallbackMode === 'details') {
      disclosure = new FakeElement('details', { 'data-popover-disclosure': '' });
      const summary = new FakeElement('summary', { 'data-popover-summary': '' });
      if (withCustomSlot) {
        const slotWrap = new FakeElement('span', { 'data-popover-fallback-slot': '' });
        slotWrap.appendChild(new FakeElement('span', { 'data-custom-icon': 'true' }));
        summary.appendChild(slotWrap);
      }
      disclosure.appendChild(summary);
      disclosure.appendChild(panel);
      root.appendChild(disclosure);
    } else {
      panel.hidden = true;
      root.appendChild(panel);
    }

    body.appendChild(root);
    return {
      root,
      trigger,
      triggerSlot,
      panel,
      disclosure,
      fallbackLink,
      linkItem,
      btnItem,
      keepOpenBtn,
    };
  }

  function restore() {
    teardownPopoverMenus(false);
    globalThis.window = prevWindow;
    globalThis.document = prevDocument;
    globalThis.CSS = prevCSS;
    globalThis.CustomEvent = prevCustomEvent;
  }

  return { documentMock, windowMock, body, buildPopoverDom, restore };
}

/* ------------------------------------------------------------------ */
/* Pure helper tests                                                  */
/* ------------------------------------------------------------------ */

test('resolvePopoverMenuLabels applies localized overrides, shorthands, and defaults', () => {
  assert.deepEqual(resolvePopoverMenuLabels(), { trigger: DEFAULT_POPOVER_MENU_LABELS.trigger });
  assert.deepEqual(
    resolvePopoverMenuLabels(undefined, '  Share  ', '  Share options  '),
    { trigger: 'Share', panel: 'Share options' },
  );
  assert.deepEqual(
    resolvePopoverMenuLabels(
      { trigger: 'Partager', panel: 'Options de partage', triggerAriaLabel: 'Ouvrir le partage' },
      'Ignored shorthand',
      'Ignored panel',
    ),
    {
      trigger: 'Partager',
      panel: 'Options de partage',
      triggerAriaLabel: 'Ouvrir le partage',
    },
  );
  assert.deepEqual(resolvePopoverMenuLabels({ trigger: '   ', panel: '  ' }), {
    trigger: 'Options',
  });
});

test('sanitizePopoverMenuId and buildPopoverAnchorIdent produce safe HTML IDs and CSS dashed-idents', () => {
  assert.equal(sanitizePopoverMenuId('locale-switcher'), 'locale-switcher');
  assert.equal(sanitizePopoverMenuId('  123 bad id!  '), 'popover-menu-123-bad-id');
  assert.equal(sanitizePopoverMenuId(''), 'popover-menu');
  assert.equal(buildPopoverAnchorIdent('locale-switcher'), '--pm-locale-switcher');
  assert.equal(buildPopoverAnchorIdent('my.menu:1'), '--pm-my-menu-1');
  assert.equal(buildPopoverAnchorIdent(''), '--pm-popover');
});

test('normalizePopoverPlacement and normalizePopoverAlign enforce allowlists', () => {
  assert.deepEqual([...VALID_POPOVER_PLACEMENTS], ['bottom', 'top']);
  assert.deepEqual([...VALID_POPOVER_ALIGNS], ['start', 'end', 'center']);
  assert.equal(normalizePopoverPlacement('top'), 'top');
  assert.equal(normalizePopoverPlacement('bottom'), 'bottom');
  assert.equal(normalizePopoverPlacement('left'), 'bottom');
  assert.equal(normalizePopoverPlacement(undefined), 'bottom');
  assert.equal(normalizePopoverAlign('end'), 'end');
  assert.equal(normalizePopoverAlign('center'), 'center');
  assert.equal(normalizePopoverAlign('invalid'), 'start');
});

test('sanitizePopoverHref accepts safe relative and http/https URLs and rejects unsafe schemes', () => {
  assert.equal(sanitizePopoverHref('/languages/'), '/languages/');
  assert.equal(sanitizePopoverHref('#calendar'), '#calendar');
  assert.equal(sanitizePopoverHref('?lang=fr'), '?lang=fr');
  assert.equal(sanitizePopoverHref('./share/'), './share/');
  assert.equal(sanitizePopoverHref('../archive/'), '../archive/');
  assert.equal(sanitizePopoverHref('https://example.test/share'), 'https://example.test/share');
  assert.equal(sanitizePopoverHref('http://example.test/feed'), 'http://example.test/feed');

  assert.equal(sanitizePopoverHref('javascript:alert(1)'), undefined);
  assert.equal(sanitizePopoverHref('JAVASCRIPT:void(0)'), undefined);
  assert.equal(sanitizePopoverHref('data:text/html,<script>'), undefined);
  assert.equal(sanitizePopoverHref('vbscript:msgbox(1)'), undefined);
  assert.equal(sanitizePopoverHref('//evil.example/path'), undefined);
  assert.equal(sanitizePopoverHref('https://user:pass@example.test/'), undefined);
  assert.equal(sanitizePopoverHref('   '), undefined);
  assert.equal(sanitizePopoverHref('/safe\nheader'), undefined);
});

test('isRectWithinViewport checks all four edges with gutter and subpixel tolerance', () => {
  assert.equal(
    isRectWithinViewport({ left: 8, top: 8, right: 382, bottom: 300, width: 374, height: 292 }, 390, 800, 8),
    true,
  );
  assert.equal(
    isRectWithinViewport({ left: 2, top: 8, right: 200, bottom: 200, width: 198, height: 192 }, 390, 800, 8),
    false,
  );
  assert.equal(
    isRectWithinViewport({ left: 200, top: 8, right: 388, bottom: 200, width: 188, height: 192 }, 390, 800, 8),
    false,
  );
  assert.equal(
    isRectWithinViewport({ left: 10, top: 10, right: 10, bottom: 10, width: 0, height: 0 }, 390, 800, 8),
    false,
  );
});

test('computePopoverPosition handles LTR, RTL, 390px collision clamping, and vertical flipping', () => {
  // LTR start alignment with ample space
  const ltrStart = computePopoverPosition({
    triggerRect: { left: 40, top: 60, right: 140, bottom: 104, width: 100, height: 44 },
    panelWidth: 220,
    panelHeight: 160,
    viewportWidth: 1280,
    viewportHeight: 800,
    placement: 'bottom',
    align: 'start',
    dir: 'ltr',
  });
  assert.equal(ltrStart.left, 40);
  assert.equal(ltrStart.top, 110);
  assert.equal(ltrStart.placement, 'bottom');

  // LTR end alignment aligns panel right edge to trigger right edge
  const ltrEnd = computePopoverPosition({
    triggerRect: { left: 900, top: 60, right: 1000, bottom: 104, width: 100, height: 44 },
    panelWidth: 220,
    panelHeight: 160,
    viewportWidth: 1280,
    viewportHeight: 800,
    placement: 'bottom',
    align: 'end',
    dir: 'ltr',
  });
  assert.equal(ltrEnd.left, 780);
  assert.equal(ltrEnd.placement, 'bottom');

  // RTL start alignment mirrors to trigger right edge
  const rtlStart = computePopoverPosition({
    triggerRect: { left: 900, top: 60, right: 1000, bottom: 104, width: 100, height: 44 },
    panelWidth: 220,
    panelHeight: 160,
    viewportWidth: 1280,
    viewportHeight: 800,
    placement: 'bottom',
    align: 'start',
    dir: 'rtl',
  });
  assert.equal(rtlStart.left, 780);

  // RTL end alignment mirrors to trigger left edge
  const rtlEnd = computePopoverPosition({
    triggerRect: { left: 100, top: 60, right: 200, bottom: 104, width: 100, height: 44 },
    panelWidth: 220,
    panelHeight: 160,
    viewportWidth: 1280,
    viewportHeight: 800,
    placement: 'bottom',
    align: 'end',
    dir: 'rtl',
  });
  assert.equal(rtlEnd.left, 100);

  // 390px right-edge collision: align="start" clamps inside [8, 382]
  const clamped390 = computePopoverPosition({
    triggerRect: { left: 300, top: 80, right: 382, bottom: 124, width: 82, height: 44 },
    panelWidth: 260,
    panelHeight: 150,
    viewportWidth: 390,
    viewportHeight: 844,
    placement: 'bottom',
    align: 'start',
    dir: 'ltr',
  });
  assert.equal(clamped390.left, 122);
  assert.ok(clamped390.left >= 8);
  assert.ok(clamped390.left + 260 <= 382);
  assert.equal(clamped390.maxWidth, 374);

  // Near bottom of viewport: bottom placement flips to top
  const flippedTop = computePopoverPosition({
    triggerRect: { left: 40, top: 720, right: 140, bottom: 764, width: 100, height: 44 },
    panelWidth: 220,
    panelHeight: 180,
    viewportWidth: 1280,
    viewportHeight: 800,
    placement: 'bottom',
    align: 'start',
    dir: 'ltr',
  });
  assert.equal(flippedTop.placement, 'top');
  assert.equal(flippedTop.top, 720 - 6 - 180);

  // Near top of viewport: top placement flips to bottom
  const flippedBottom = computePopoverPosition({
    triggerRect: { left: 40, top: 20, right: 140, bottom: 64, width: 100, height: 44 },
    panelWidth: 220,
    panelHeight: 180,
    viewportWidth: 1280,
    viewportHeight: 800,
    placement: 'top',
    align: 'start',
    dir: 'ltr',
  });
  assert.equal(flippedBottom.placement, 'bottom');
  assert.equal(flippedBottom.top, 70);
});

/* ------------------------------------------------------------------ */
/* Controller state-machine, fallback, keyboard & lifecycle tests     */
/* ------------------------------------------------------------------ */

test('PopoverMenuController upgrades <details> in place to popover="auto", syncs ARIA, and handles keyboard + Escape', () => {
  const env = createFakeEnvironment({ nativePopover: true, cssAnchor: false });
  try {
    const { root, trigger, panel, disclosure, linkItem, btnItem, keepOpenBtn } = env.buildPopoverDom({
      id: 'share-menu',
      fallbackMode: 'details',
      withCustomSlot: true,
    });

    initPopoverMenus(env.documentMock);
    const controller = getPopoverMenuController(root);
    assert.ok(controller instanceof PopoverMenuController);
    assert.equal(root.getAttribute('data-popover-enhanced'), 'true');
    assert.equal(disclosure.hidden, true);
    assert.equal(trigger.hidden, false);
    assert.equal(panel.parentElement, root);
    assert.equal(panel.getAttribute('popover'), 'auto');
    assert.equal(trigger.getAttribute('popovertarget'), 'share-menu-panel');
    assert.equal(trigger.querySelector('[data-custom-icon]') !== null, true);

    // ArrowDown on closed trigger opens panel and focuses first item
    trigger.dispatchEvent({
      type: 'keydown',
      key: 'ArrowDown',
      defaultPrevented: false,
      preventDefault() { this.defaultPrevented = true; },
    });
    assert.equal(controller.isOpen, true);
    assert.equal(trigger.getAttribute('aria-expanded'), 'true');
    assert.equal(panel.getAttribute('data-open'), 'true');
    assert.equal(env.documentMock.activeElement, linkItem);

    // ArrowDown inside panel moves to next item; End moves to last; Home returns to first
    const keyEvent = (key, target) => ({
      type: 'keydown',
      key,
      target,
      defaultPrevented: false,
      preventDefault() { this.defaultPrevented = true; },
      stopPropagation() {},
    });
    panel.dispatchEvent(keyEvent('ArrowDown', linkItem));
    assert.equal(env.documentMock.activeElement, btnItem);
    panel.dispatchEvent(keyEvent('End', btnItem));
    assert.equal(env.documentMock.activeElement, keepOpenBtn);
    panel.dispatchEvent(keyEvent('Home', keepOpenBtn));
    assert.equal(env.documentMock.activeElement, linkItem);

    // Clicking a data-popover-keep-open button keeps the panel open
    panel.dispatchEvent({ type: 'click', target: keepOpenBtn });
    assert.equal(controller.isOpen, true);

    // Pressing Escape closes panel and restores focus to trigger
    panel.dispatchEvent(keyEvent('Escape', linkItem));
    assert.equal(controller.isOpen, false);
    assert.equal(trigger.getAttribute('aria-expanded'), 'false');
    assert.equal(env.documentMock.activeElement, trigger);
    assert.equal(trigger.focusCalls.length > 0, true);

    // Clicking a link inside an open panel closes it without stealing focus back
    openPopoverMenu('share-menu');
    assert.equal(controller.isOpen, true);
    const focusBeforeLink = trigger.focusCalls.length;
    panel.dispatchEvent({ type: 'click', target: linkItem });
    assert.equal(controller.isOpen, false);
    assert.equal(trigger.focusCalls.length, focusBeforeLink);
  } finally {
    env.restore();
  }
});

test('PopoverMenuController supports fallbackHref link mode, non-Popover-API fallback, outside click, and mutual exclusivity', () => {
  const env = createFakeEnvironment({ nativePopover: false, cssAnchor: false });
  try {
    const first = env.buildPopoverDom({ id: 'first-menu', fallbackMode: 'link' });
    const second = env.buildPopoverDom({ id: 'second-menu', fallbackMode: 'details' });

    initPopoverMenus(env.documentMock);
    assert.equal(first.fallbackLink.hidden, true);
    assert.equal(first.trigger.hidden, false);
    assert.equal(first.panel.hasAttribute('popover'), false);
    assert.equal(first.panel.hidden, true);
    assert.equal(first.trigger.hasAttribute('popovertarget'), false);

    // Trigger click opens first menu in non-popover fallback
    first.trigger.dispatchEvent({ type: 'click', preventDefault() {} });
    assert.equal(getPopoverMenuController('first-menu').isOpen, true);
    assert.equal(first.panel.hidden, false);
    assert.equal(first.panel.getAttribute('data-popover-positioning'), 'fallback');

    // Opening second menu closes first menu (mutual exclusivity)
    togglePopoverMenu('second-menu');
    assert.equal(getPopoverMenuController('second-menu').isOpen, true);
    assert.equal(getPopoverMenuController('first-menu').isOpen, false);
    assert.equal(first.panel.hidden, true);

    // Outside pointerdown closes open fallback popover
    env.documentMock.dispatchEvent({ type: 'pointerdown', target: env.body });
    assert.equal(getPopoverMenuController('second-menu').isOpen, false);
    assert.equal(second.panel.hidden, true);

    // Programmatic closePopoverMenu and closeAllPopoverMenus
    openPopoverMenu('first-menu');
    assert.equal(closePopoverMenu('first-menu'), true);
    assert.equal(getPopoverMenuController('first-menu').isOpen, false);
    openPopoverMenu('second-menu');
    closeAllPopoverMenus();
    assert.equal(getPopoverMenuController('second-menu').isOpen, false);
  } finally {
    env.restore();
  }
});

test('PopoverMenuController uses CSS Anchor Positioning when supported and falls back when rect overflows viewport or detaches from trigger', () => {
  const env = createFakeEnvironment({
    nativePopover: true,
    cssAnchor: true,
    viewportWidth: 390,
    viewportHeight: 800,
  });
  try {
    const { root, panel } = env.buildPopoverDom({
      id: 'anchor-menu',
      triggerRect: { left: 20, top: 60, right: 120, bottom: 104, width: 100, height: 44 },
      panelWidth: 200,
      panelHeight: 120,
    });
    initPopoverMenus(env.documentMock);
    const controller = getPopoverMenuController(root);

    // Fits comfortably inside 390px viewport and aligns with trigger -> keeps anchor mode
    controller.open();
    assert.equal(controller.currentPositioningMode, 'anchor');
    assert.equal(panel.getAttribute('data-popover-positioning'), 'anchor');

    // Simulate panel overflowing right edge on 390px viewport -> promotes to clamped fallback
    panel._rect = { left: 220, top: 110, right: 420, bottom: 230, width: 200, height: 120 };
    controller.reposition();
    assert.equal(controller.currentPositioningMode, 'fallback');
    assert.equal(panel.getAttribute('data-popover-positioning'), 'fallback');
    assert.ok(Number.parseInt(panel.style.getPropertyValue('--popover-menu-left'), 10) <= 182);

    // Scrolling while already in fallback mode updates coordinates without thrashing back to anchor
    const positioningWrites = [];
    const origSetAttr = panel.setAttribute.bind(panel);
    panel.setAttribute = (name, value) => {
      if (name === 'data-popover-positioning') positioningWrites.push(value);
      return origSetAttr(name, value);
    };
    env.windowMock.dispatchEvent({ type: 'scroll', target: env.documentMock });
    assert.deepEqual(positioningWrites, ['fallback']);
    panel.setAttribute = origSetAttr;

    // Detached CSS Anchor Positioning (e.g. ancestor transform quirk) falls back to trigger-aligned coordinates
    panel._rect = { left: 80, top: 110, right: 280, bottom: 230, width: 200, height: 120 };
    controller.reposition();
    assert.equal(controller.currentPositioningMode, 'fallback');
    assert.equal(panel.style.getPropertyValue('--popover-menu-left'), '20px');
  } finally {
    env.restore();
  }
});

test('isAnchoredRectAligned validates vertical adjacency, edge/center alignment, span-all, and catches detached anchors', () => {
  const trigger = { left: 72, top: 100, right: 192, bottom: 144, width: 120, height: 44 };
  // Properly aligned start panel below trigger
  assert.equal(
    isAnchoredRectAligned({ left: 72, top: 150, right: 272, bottom: 270, width: 200, height: 120 }, trigger, 'start', 1280),
    true,
  );
  // Properly flip-inline aligned panel (right edge matches trigger right)
  assert.equal(
    isAnchoredRectAligned({ left: -8, top: 150, right: 192, bottom: 270, width: 200, height: 120 }, trigger, 'start', 1280),
    true,
  );
  // Detached by ancestor transform (-40px horizontal shift with ample viewport room)
  assert.equal(
    isAnchoredRectAligned({ left: 32, top: 150, right: 232, bottom: 270, width: 200, height: 120 }, trigger, 'start', 1280),
    false,
  );
  // Vertically detached from trigger
  assert.equal(
    isAnchoredRectAligned({ left: 72, top: 260, right: 272, bottom: 380, width: 200, height: 120 }, trigger, 'start', 1280),
    false,
  );
  // Narrow viewport span-all fallback is accepted when neither inline side fits
  const narrowTrigger = { left: 100, top: 100, right: 200, bottom: 144, width: 100, height: 44 };
  assert.equal(
    isAnchoredRectAligned({ left: 12, top: 150, right: 352, bottom: 270, width: 340, height: 120 }, narrowTrigger, 'start', 390),
    true,
  );
});

test('PopoverMenuController preserves contenteditable keys, restores focus on Escape from non-interactive host, and measures clamped scrollHeight', () => {
  const env = createFakeEnvironment({
    nativePopover: true,
    cssAnchor: false,
    viewportWidth: 390,
    viewportHeight: 500,
  });
  try {
    const { root, trigger, panel } = env.buildPopoverDom({
      id: 'edge-behaviors',
      triggerRect: { left: 20, top: 340, right: 140, bottom: 384, width: 120, height: 44 },
      panelWidth: 220,
      panelHeight: 100,
    });
    // Simulate a tall scrollable panel previously clamped to 100px offsetHeight with 320px scrollHeight
    panel.offsetHeight = 100;
    panel.clientHeight = 98;
    panel.scrollHeight = 320;

    const editable = new FakeElement('div', { id: 'editable-box', contenteditable: '' });
    panel.appendChild(editable);

    initPopoverMenus(env.documentMock);
    const controller = getPopoverMenuController(root);
    controller.open();

    // Because scrollHeight (320) > spaceBelow (102) and spaceAbove (326) > spaceBelow, panel flips to top
    assert.equal(panel.getAttribute('data-placement'), 'top');

    // ArrowDown inside <div contenteditable> (empty attribute) must NOT hijack focus
    editable.focus();
    const arrowEvt = {
      type: 'keydown',
      key: 'ArrowDown',
      target: editable,
      defaultPrevented: false,
      preventDefault() { this.defaultPrevented = true; },
      stopPropagation() {},
    };
    panel.dispatchEvent(arrowEvt);
    assert.equal(arrowEvt.defaultPrevented, false);
    assert.equal(env.documentMock.activeElement, editable);

    // Document Escape restores focus to trigger when activeElement is body or non-interactive <main tabindex="-1"> (Safari/WebKit behavior)
    const mainHost = new FakeElement('main', { id: 'main-content', tabindex: '-1' });
    env.body.appendChild(mainHost);
    env.documentMock.activeElement = mainHost;
    env.documentMock.dispatchEvent({
      type: 'keydown',
      key: 'Escape',
      defaultPrevented: false,
      preventDefault() { this.defaultPrevented = true; },
      stopPropagation() {},
    });
    assert.equal(controller.isOpen, false);
    assert.equal(env.documentMock.activeElement, trigger);

    // Document Escape does NOT steal focus from an unrelated external interactive input
    const externalInput = new FakeElement('input', { id: 'external-search', type: 'text' });
    env.body.appendChild(externalInput);
    controller.open();
    env.documentMock.activeElement = externalInput;
    env.documentMock.dispatchEvent({
      type: 'keydown',
      key: 'Escape',
      defaultPrevented: false,
      preventDefault() { this.defaultPrevented = true; },
      stopPropagation() {},
    });
    assert.equal(controller.isOpen, false);
    assert.equal(env.documentMock.activeElement, externalInput);
  } finally {
    env.restore();
  }
});

test('PopoverMenuController applies fallback max-width before measuring so enlarged root gutters never push right edge past viewport', () => {
  const env = createFakeEnvironment({
    nativePopover: true,
    cssAnchor: false,
    viewportWidth: 390,
    viewportHeight: 740,
  });
  try {
    const { root, panel } = env.buildPopoverDom({
      id: 'enlarged-root-edge',
      triggerRect: { left: 260, top: 400, right: 374, bottom: 480, width: 114, height: 80 },
      panelWidth: 342,
      panelHeight: 220,
    });
    // Simulate a max-content panel whose rendered width follows --popover-menu-computed-max-width:
    // without it, rem-scaled gutters clamp it to 342px; once set to 374px, it widens to 374px.
    Object.defineProperty(panel, 'offsetWidth', {
      configurable: true,
      get() {
        const computedMax = parseFloat(panel.style.getPropertyValue('--popover-menu-computed-max-width'));
        return Number.isFinite(computedMax) && computedMax > 0 ? Math.min(450, computedMax) : 342;
      },
    });

    initPopoverMenus(env.documentMock);
    const controller = getPopoverMenuController(root);
    controller.open();

    const left = parseFloat(panel.style.getPropertyValue('--popover-menu-left'));
    const maxWidth = parseFloat(panel.style.getPropertyValue('--popover-menu-computed-max-width'));
    assert.equal(maxWidth, 374);
    assert.equal(left, 8);
    assert.ok(left + panel.offsetWidth <= 390, `Expected left (${left}) + width (${panel.offsetWidth}) <= 390`);

    // Also verify the Chromium @position-try deferred-reflow case: if offsetWidth stays locked
    // at 342px synchronously during toggle so left resolves to 40px, --popover-menu-computed-max-width
    // must be clamped to vw - gutter - left (342px) so next-frame reflow cannot push right past 390px.
    const locked = env.buildPopoverDom({
      id: 'enlarged-root-locked',
      triggerRect: { left: 260, top: 400, right: 374, bottom: 480, width: 114, height: 80 },
      panelWidth: 342,
      panelHeight: 220,
    });
    locked.panel.offsetWidth = 342;
    initPopoverMenus(env.documentMock);
    const lockedCtrl = getPopoverMenuController(locked.root);
    lockedCtrl.open();

    const lockedLeft = parseFloat(locked.panel.style.getPropertyValue('--popover-menu-left'));
    const lockedMaxWidth = parseFloat(locked.panel.style.getPropertyValue('--popover-menu-computed-max-width'));
    assert.equal(lockedLeft, 40);
    assert.equal(lockedMaxWidth, 342);
    assert.ok(lockedLeft + lockedMaxWidth <= 390, `Expected ${lockedLeft} + ${lockedMaxWidth} <= 390`);
  } finally {
    env.restore();
  }
});

test('PopoverMenuController cleans up on View Transitions teardown (persisted vs transient), DOM removal, and BFCache', () => {
  const env = createFakeEnvironment({ nativePopover: true, cssAnchor: false });
  try {
    const persistedHost = new FakeElement('header', { 'data-astro-transition-persist': 'site-hdr' });
    env.body.appendChild(persistedHost);

    const persisted = env.buildPopoverDom({ id: 'persisted-locale' });
    persistedHost.appendChild(persisted.root);

    const transient = env.buildPopoverDom({ id: 'transient-share' });

    initPopoverMenus(env.documentMock);
    const persistedCtrl = getPopoverMenuController(persisted.root);
    const transientCtrl = getPopoverMenuController(transient.root);

    persistedCtrl.open();
    assert.equal(persistedCtrl.isOpen, true);

    // BFCache pagehide closes open popovers without destroying controllers
    env.windowMock.dispatchEvent({ type: 'pagehide' });
    assert.equal(persistedCtrl.isOpen, false);
    assert.equal(persistedCtrl.isDestroyed, false);

    // BFCache pageshow(persisted: true) closes any stale open popover
    transientCtrl.open();
    assert.equal(transientCtrl.isOpen, true);
    env.windowMock.dispatchEvent({ type: 'pageshow', persisted: true });
    assert.equal(transientCtrl.isOpen, false);

    // Reopen persisted popover and simulate astro:before-swap where site-hdr persists in newDocument
    persistedCtrl.open();
    const fakeNewDoc = {
      querySelector: (sel) => (sel.includes('site-hdr') ? {} : null),
    };
    teardownPopoverMenus(true, fakeNewDoc);

    assert.equal(persistedCtrl.isOpen, false, 'Persisted popover closes across swap');
    assert.equal(persistedCtrl.isDestroyed, false, 'Persisted controller remains alive');
    assert.equal(transientCtrl.isDestroyed, true, 'Non-persisted controller aborts and destroys');
    assert.equal(transientCtrl.abortSignal.aborted, true);

    // Disconnecting a node triggers cleanup via purgeDisconnectedPopoverMenus
    persisted.root.isConnected = false;
    purgeDisconnectedPopoverMenus();
    assert.equal(persistedCtrl.isDestroyed, true);
  } finally {
    env.restore();
  }
});

test('PopoverMenu.astro source satisfies author CSS layer contract and strict guardrails', () => {
  const source = readFileSync(new URL('../src/components/PopoverMenu.astro', import.meta.url), 'utf8');
  const templateMarkup = source.slice(source.indexOf('\n---', 3) + 4);
  assert.ok(!templateMarkup.includes('role="menu"'), 'PopoverMenu must follow Disclosure Popover pattern, never role="menu"');
  assert.ok(!templateMarkup.includes('role="menuitem"'), 'PopoverMenu must never emit role="menuitem"');

  const markupIssues = inspectMarkupGuardrails(source, 'src/components/PopoverMenu.astro');
  assert.deepEqual(markupIssues, [], `Unexpected markup guardrail issues: ${JSON.stringify(markupIssues)}`);

  const styles = astroStyleInputs(source, 'src/components/PopoverMenu.astro');
  assert.ok(styles.length > 0, 'PopoverMenu.astro must define layered default styles');
  for (const input of styles) {
    const authorIssues = inspectAuthorCSS(input.css, input);
    assert.deepEqual(authorIssues, [], `Unexpected CSS contract issues: ${JSON.stringify(authorIssues)}`);
    const guardrailIssues = inspectCssGuardrails(input.css, input);
    assert.deepEqual(guardrailIssues, [], `Unexpected strict CSS guardrail issues: ${JSON.stringify(guardrailIssues)}`);
  }
});
