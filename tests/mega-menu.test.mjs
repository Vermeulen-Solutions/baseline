import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  DEFAULT_MEGA_MENU_LABELS,
  MegaMenuController,
  computePanelPosition,
  formatExpandLabel,
  getMegaMenuController,
  initMegaMenus,
  isPointInSafeTriangle,
  purgeDisconnectedMegaMenus,
  resolveMegaMenuLabels,
  sanitizeMegaMenuId,
  teardownMegaMenus,
} from '../src/lib/mega-menu.ts';
import {
  astroStyleInputs,
  inspectAuthorCSS,
  inspectCssGuardrails,
  inspectMarkupGuardrails,
} from '../scripts/css-contracts.mjs';

test('resolveMegaMenuLabels, formatExpandLabel, and sanitizeMegaMenuId handle defaults and edge cases', () => {
  const defaults = resolveMegaMenuLabels();
  assert.deepEqual(defaults, DEFAULT_MEGA_MENU_LABELS);

  const shorthand = resolveMegaMenuLabels(undefined, 'Navigation principale');
  assert.equal(shorthand.nav, 'Navigation principale');
  assert.equal(shorthand.menuToggle, 'Menu');

  const localized = resolveMegaMenuLabels({
    nav: '  Navigation du site  ',
    menuToggle: 'Ouvrir le menu',
    closeMenu: 'Fermer le menu',
    expandSubmenu: 'Déplier {label}',
  });
  assert.equal(localized.nav, 'Navigation du site');
  assert.equal(localized.menuToggle, 'Ouvrir le menu');
  assert.equal(localized.closeMenu, 'Fermer le menu');
  assert.equal(localized.expandSubmenu, 'Déplier {label}');

  // Blank overrides fall back cleanly
  const blank = resolveMegaMenuLabels({ nav: '   ', menuToggle: '' }, 'Fallback nav');
  assert.equal(blank.nav, 'Fallback nav');
  assert.equal(blank.menuToggle, DEFAULT_MEGA_MENU_LABELS.menuToggle);

  assert.equal(formatExpandLabel('Toggle {label} submenu', 'Products'), 'Toggle Products submenu');
  assert.equal(formatExpandLabel('Open submenu', 'Docs'), 'Open submenu Docs');
  assert.equal(formatExpandLabel('', 'Docs'), 'Toggle Docs submenu');

  assert.equal(sanitizeMegaMenuId('site-nav'), 'site-nav');
  assert.equal(sanitizeMegaMenuId('123 menu!'), 'mega-menu-123-menu');
  assert.equal(sanitizeMegaMenuId('   '), 'mega-menu');
  assert.equal(sanitizeMegaMenuId('v1.2:panel'), 'v1.2:panel');
});

test('isPointInSafeTriangle protects diagonal aim toward panel while rejecting horizontal and upward moves', () => {
  const panelBelow = { left: 100, top: 80, right: 700, bottom: 320, width: 600, height: 240 };
  const origin = { x: 180, y: 40 };

  // Directly down toward the panel
  assert.equal(isPointInSafeTriangle({ x: 180, y: 60 }, origin, panelBelow), true);
  // Diagonal down-right across adjacent trigger toward the right side of the panel
  assert.equal(isPointInSafeTriangle({ x: 350, y: 65 }, origin, panelBelow), true);
  // Diagonal down-left within horizontal tolerance
  assert.equal(isPointInSafeTriangle({ x: 110, y: 78 }, origin, panelBelow), true);

  // Pure horizontal movement at origin.y along top nav bar -> outside triangle (switch immediately)
  assert.equal(isPointInSafeTriangle({ x: 320, y: 40 }, origin, panelBelow), false);
  // Upward movement away from panel -> outside
  assert.equal(isPointInSafeTriangle({ x: 180, y: 20 }, origin, panelBelow), false);
  // Far right outside triangle slope -> outside
  assert.equal(isPointInSafeTriangle({ x: 760, y: 50 }, origin, panelBelow), false);
  // Degenerate zero-size panel -> false
  assert.equal(isPointInSafeTriangle({ x: 180, y: 60 }, origin, { left: 0, top: 80, right: 0, bottom: 80, width: 0, height: 0 }), false);

  // Panel above origin works symmetrically
  const panelAbove = { left: 100, top: 20, right: 500, bottom: 100, width: 400, height: 80 };
  assert.equal(isPointInSafeTriangle({ x: 260, y: 120 }, { x: 200, y: 140 }, panelAbove), true);
  assert.equal(isPointInSafeTriangle({ x: 260, y: 160 }, { x: 200, y: 140 }, panelAbove), false);
});

test('computePanelPosition clamps panels to viewport bounds in LTR, RTL, container, and trigger modes', () => {
  const containerRect = { left: 40, top: 0, right: 1240, bottom: 64, width: 1200, height: 64 };
  const triggerRect = { left: 100, top: 12, right: 220, bottom: 56, width: 120, height: 44 };

  const containerPos = computePanelPosition({
    triggerRect,
    containerRect,
    listRect: { left: 100, top: 12, right: 600, bottom: 56, width: 500, height: 44 },
    panelWidth: 0,
    viewportWidth: 1440,
    viewportHeight: 900,
    align: 'container',
    dir: 'ltr',
  });
  assert.equal(containerPos.top, 64);
  assert.equal(containerPos.left, 40);
  assert.equal(containerPos.inlineSize, 1200);
  assert.equal(containerPos.maxWidth, 1408);
  assert.equal(containerPos.maxHeight, 820);

  // Trigger near right edge in LTR clamps left so panel never overflows viewport
  const edgeRightTrigger = { left: 1180, top: 12, right: 1260, bottom: 56, width: 80, height: 44 };
  const triggerLtrPos = computePanelPosition({
    triggerRect: edgeRightTrigger,
    containerRect,
    panelWidth: 360,
    viewportWidth: 1280,
    viewportHeight: 800,
    align: 'trigger',
    dir: 'ltr',
  });
  assert.equal(triggerLtrPos.left, 1280 - 16 - 360);
  assert.equal(triggerLtrPos.inlineSize, null);

  // Trigger near left edge in RTL aligns from trigger.right and clamps to left gutter
  const edgeLeftTrigger = { left: 20, top: 12, right: 120, bottom: 56, width: 100, height: 44 };
  const triggerRtlPos = computePanelPosition({
    triggerRect: edgeLeftTrigger,
    containerRect,
    panelWidth: 320,
    viewportWidth: 1000,
    viewportHeight: 800,
    align: 'trigger',
    dir: 'rtl',
  });
  assert.equal(triggerRtlPos.left, 16);

  // Normal RTL trigger aligns panel right edge with trigger right edge
  const midRtlTrigger = { left: 600, top: 12, right: 720, bottom: 56, width: 120, height: 44 };
  const midRtlPos = computePanelPosition({
    triggerRect: midRtlTrigger,
    containerRect,
    panelWidth: 300,
    viewportWidth: 1000,
    viewportHeight: 800,
    align: 'trigger',
    dir: 'rtl',
  });
  assert.equal(midRtlPos.left, 420);
  assert.equal(midRtlPos.placement, 'bottom');

  // Trigger near bottom of viewport flips above trigger instead of clipping below viewport
  const bottomTrigger = { left: 100, top: 820, right: 220, bottom: 864, width: 120, height: 44 };
  const flippedPos = computePanelPosition({
    triggerRect: bottomTrigger,
    containerRect: { left: 40, top: 812, right: 1240, bottom: 872, width: 1200, height: 60 },
    panelWidth: 600,
    panelHeight: 200,
    viewportWidth: 1440,
    viewportHeight: 900,
    align: 'container',
    dir: 'ltr',
  });
  assert.equal(flippedPos.placement, 'top');
  assert.equal(flippedPos.top, 820 - 8 - 200);
  assert.ok(flippedPos.top >= 16);
  assert.ok(flippedPos.top + 200 <= bottomTrigger.top);
  assert.equal(flippedPos.maxHeight, 820 - 8 - 16);
});

// Minimal DOM harness for controller state-machine and lifecycle unit verification.
class FakeElement {
  constructor(tagName, attrs = {}) {
    this.tagName = tagName.toUpperCase();
    this.attributes = new Map(Object.entries(attrs));
    this.children = [];
    this.parentElement = null;
    this.hidden = false;
    this.open = false;
    this.isConnected = true;
    this._listeners = new Map();
    this._rect = { left: 0, top: 0, right: 120, bottom: 48, width: 120, height: 48 };
    this._popoverOpen = false;
    this.style = {
      _props: new Map(),
      setProperty(k, v) { this._props.set(k, v); },
      removeProperty(k) { this._props.delete(k); },
      getPropertyValue(k) { return this._props.get(k) ?? ''; },
    };
  }
  get id() { return this.attributes.get('id') || ''; }
  set id(v) { this.attributes.set('id', v); }
  getAttribute(k) { return this.attributes.has(k) ? this.attributes.get(k) : null; }
  setAttribute(k, v) { this.attributes.set(k, String(v)); }
  removeAttribute(k) { this.attributes.delete(k); }
  hasAttribute(k) { return this.attributes.has(k); }
  appendChild(child) {
    if (child.parentElement) child.parentElement.removeChild(child);
    child.parentElement = this;
    this.children.push(child);
    return child;
  }
  removeChild(child) {
    const idx = this.children.indexOf(child);
    if (idx !== -1) this.children.splice(idx, 1);
    child.parentElement = null;
    return child;
  }
  insertBefore(child, ref) {
    if (child.parentElement) child.parentElement.removeChild(child);
    child.parentElement = this;
    const idx = ref ? this.children.indexOf(ref) : -1;
    if (idx === -1) this.children.push(child);
    else this.children.splice(idx, 0, child);
    return child;
  }
  contains(node) {
    if (!node) return false;
    if (node === this) return true;
    return this.children.some((c) => c.contains(node));
  }
  closest(selector) {
    let cur = this;
    while (cur) {
      if (cur._matchesSimple(selector)) return cur;
      cur = cur.parentElement;
    }
    return null;
  }
  _matchesSimple(selector) {
    return selector.split(',').some((part) => {
      const s = part.trim();
      if (s === '[hidden]') return this.hidden;
      const attrMatch = s.match(/^\[([a-z0-9-]+)(?:="([^"]*)")?\]$/i);
      if (attrMatch) {
        if (!this.hasAttribute(attrMatch[1])) return false;
        return attrMatch[2] === undefined || this.getAttribute(attrMatch[1]) === attrMatch[2];
      }
      if (s.startsWith('.')) return (this.getAttribute('class') || '').split(/\s+/).includes(s.slice(1));
      return this.tagName === s.toUpperCase();
    });
  }
  matches(selector) {
    if (selector === ':popover-open') return this._popoverOpen;
    return this._matchesSimple(selector);
  }
  querySelectorAll(selector) {
    const scopeOnly = selector.trim().startsWith(':scope >');
    const clean = selector.replace(/:scope\s*>\s*/g, '').trim();
    const out = [];
    const walk = (node, depth) => {
      for (const child of node.children) {
        if (child._matchesSimple(clean)) out.push(child);
        if (!scopeOnly || depth < 0) walk(child, depth + 1);
      }
    };
    walk(this, 0);
    return out;
  }
  querySelector(selector) {
    return this.querySelectorAll(selector)[0] ?? null;
  }
  addEventListener(type, fn, opts) {
    if (opts?.signal?.aborted) return;
    if (!this._listeners.has(type)) this._listeners.set(type, new Set());
    this._listeners.get(type).add(fn);
    if (opts?.signal) {
      opts.signal.addEventListener('abort', () => {
        this._listeners.get(type)?.delete(fn);
      }, { once: true });
    }
  }
  dispatchEvent(event) {
    if (!event.target) event.target = this;
    const set = this._listeners.get(event.type);
    if (set) {
      for (const fn of Array.from(set)) fn(event);
    }
    if (event.bubbles && this.parentElement) {
      this.parentElement.dispatchEvent(event);
    }
    return !event.defaultPrevented;
  }
  focus() {
    globalThis.document.activeElement = this;
  }
  getBoundingClientRect() {
    return this._rect;
  }
}

function createFakeMegaMenu({ desktop = true, withPopoverApi = true, persistKey = null } = {}) {
  const docListeners = new Map();
  const winListeners = new Map();
  let mediaMatches = desktop;
  const mediaListeners = new Set();

  const addMapListener = (map, type, fn, opts) => {
    if (opts?.signal?.aborted) return;
    if (!map.has(type)) map.set(type, new Set());
    map.get(type).add(fn);
    if (opts?.signal) {
      opts.signal.addEventListener('abort', () => map.get(type)?.delete(fn), { once: true });
    }
  };
  const fireMap = (map, event) => {
    const set = map.get(event.type);
    if (set) for (const fn of Array.from(set)) fn(event);
  };

  const root = new FakeElement('nav', {
    id: 'test-mm',
    'data-mega-menu': 'test-mm',
    'data-align': 'container',
    'data-open-on-hover': 'true',
    'data-hover-open-delay': '0',
    'data-hover-close-delay': '10',
  });
  if (persistKey) root.setAttribute('data-astro-transition-persist', persistKey);
  root._rect = { left: 0, top: 0, right: 1000, bottom: 56, width: 1000, height: 56 };

  const drawer = new FakeElement('details', { 'data-mega-drawer': '' });
  const mobileToggle = new FakeElement('summary', { 'data-mega-mobile-toggle': '' });
  const drawerBody = new FakeElement('div', { 'data-mega-drawer-body': '' });
  const mobileClose = new FakeElement('button', { 'data-mega-mobile-close': '' });
  const list = new FakeElement('ul', { 'data-mega-list': '' });
  list._rect = { left: 0, top: 0, right: 600, bottom: 48, width: 600, height: 48 };

  const makePanelItem = (value, left) => {
    const li = new FakeElement('li', { 'data-mega-item': value });
    const trigger = new FakeElement('button', {
      id: `test-mm-trigger-${value}`,
      'data-mega-trigger': value,
      'aria-expanded': 'false',
      'aria-controls': `test-mm-panel-${value}`,
    });
    trigger.hidden = true;
    trigger._rect = { left, top: 4, right: left + 100, bottom: 48, width: 100, height: 44 };

    const disclosure = new FakeElement('details', { 'data-mega-disclosure': value, name: 'test-mm-group' });
    const summary = new FakeElement('summary', { 'data-mega-summary': value });
    const panel = new FakeElement('div', { id: `test-mm-panel-${value}`, 'data-mega-panel': value });
    panel._rect = { left: 0, top: 56, right: 800, bottom: 260, width: 800, height: 204 };
    const link = new FakeElement('a', { href: `#${value}-link` });
    panel.appendChild(link);

    if (withPopoverApi) {
      panel.showPopover = () => {
        if (panel._popoverOpen) return;
        panel.dispatchEvent({ type: 'beforetoggle', newState: 'open', oldState: 'closed' });
        panel._popoverOpen = true;
        panel.dispatchEvent({ type: 'toggle', newState: 'open', oldState: 'closed' });
      };
      panel.hidePopover = () => {
        if (!panel._popoverOpen) return;
        panel.dispatchEvent({ type: 'beforetoggle', newState: 'closed', oldState: 'open' });
        panel._popoverOpen = false;
        panel.dispatchEvent({ type: 'toggle', newState: 'closed', oldState: 'open' });
      };
    }

    disclosure.appendChild(summary);
    disclosure.appendChild(panel);
    li.appendChild(trigger);
    li.appendChild(disclosure);
    list.appendChild(li);
    return { li, trigger, disclosure, summary, panel, link };
  };

  const products = makePanelItem('products', 20);
  const resources = makePanelItem('resources', 140);

  drawerBody.appendChild(mobileClose);
  drawerBody.appendChild(list);
  drawer.appendChild(mobileToggle);
  drawer.appendChild(drawerBody);
  root.appendChild(drawer);

  const prevDoc = globalThis.document;
  const prevWin = globalThis.window;

  globalThis.document = {
    activeElement: null,
    addEventListener: (t, fn, opts) => addMapListener(docListeners, t, fn, opts),
    querySelectorAll: (sel) => (sel === '[data-mega-menu]' ? [root] : []),
    querySelector: (sel) => (persistKey && sel.includes(persistKey) ? root : null),
    dispatchDocEvent: (ev) => fireMap(docListeners, ev),
  };
  globalThis.window = {
    innerWidth: 1280,
    innerHeight: 800,
    addEventListener: (t, fn, opts) => addMapListener(winListeners, t, fn, opts),
    matchMedia: (query) => ({
      get matches() {
        if (query.includes('hover: hover')) return true;
        return mediaMatches;
      },
      addEventListener: (_t, fn, opts) => {
        if (opts?.signal?.aborted) return;
        mediaListeners.add(fn);
        if (opts?.signal) opts.signal.addEventListener('abort', () => mediaListeners.delete(fn), { once: true });
      },
    }),
    dispatchWinEvent: (ev) => fireMap(winListeners, ev),
  };

  return {
    root,
    drawer,
    mobileToggle,
    mobileClose,
    products,
    resources,
    setDesktop(v) {
      mediaMatches = v;
      for (const fn of mediaListeners) fn();
    },
    fireDoc(ev) {
      fireMap(docListeners, ev);
    },
    fireWin(ev) {
      fireMap(winListeners, ev);
    },
    restore() {
      globalThis.document = prevDoc;
      globalThis.window = prevWin;
    },
  };
}

test('MegaMenuController desktop popover mode: mutual exclusivity, Escape focus return, focus-leave, and touch vs hover', async () => {
  const env = createFakeMegaMenu({ desktop: true, withPopoverApi: true });
  try {
    initMegaMenus(globalThis.document);
    const ctrl = getMegaMenuController(env.root);
    assert.ok(ctrl);
    assert.equal(ctrl.currentMode, 'desktop');

    // Desktop moves panels out of <details> and promotes them to popover="auto"
    assert.equal(env.products.panel.parentElement, env.products.li);
    assert.equal(env.products.panel.getAttribute('popover'), 'auto');
    assert.equal(env.products.trigger.getAttribute('popovertarget'), env.products.panel.id);
    assert.equal(env.products.trigger.hidden, false);
    assert.equal(env.products.disclosure.hidden, true);

    // Open products, then open resources -> mutual exclusivity closes products
    ctrl.openPanel('products', 'click');
    assert.equal(ctrl.activePanelValue, 'products');
    assert.equal(env.products.trigger.getAttribute('aria-expanded'), 'true');
    assert.equal(env.products.panel.getAttribute('data-open'), 'true');

    ctrl.openPanel('resources', 'click');
    assert.equal(ctrl.activePanelValue, 'resources');
    assert.equal(env.products.trigger.getAttribute('aria-expanded'), 'false');
    assert.equal(env.resources.trigger.getAttribute('aria-expanded'), 'true');

    // Escape while focus is inside panel closes it and restores focus to trigger
    env.resources.link.focus();
    let prevented = false;
    env.fireDoc({ type: 'keydown', key: 'Escape', preventDefault() { prevented = true; } });
    assert.equal(prevented, true);
    assert.equal(ctrl.activePanelValue, null);
    assert.equal(globalThis.document.activeElement, env.resources.trigger);

    // Escape while focus is outside menu dismisses panel WITHOUT stealing focus
    const outside = new FakeElement('button');
    outside.focus();
    ctrl.openPanel('products', 'hover');
    assert.equal(ctrl.activePanelValue, 'products');
    env.fireDoc({ type: 'keydown', key: 'Escape', preventDefault() {} });
    assert.equal(ctrl.activePanelValue, null);
    assert.equal(globalThis.document.activeElement, outside);

    // Focus-leave closes open panel when focus moves to an outside element
    ctrl.openPanel('products', 'keyboard');
    env.products.li.dispatchEvent({ type: 'focusout', relatedTarget: outside });
    assert.equal(ctrl.activePanelValue, null);

    // Focus moving between trigger and panel inside item does NOT close
    ctrl.openPanel('products', 'keyboard');
    env.products.li.dispatchEvent({ type: 'focusout', relatedTarget: env.products.link });
    assert.equal(ctrl.activePanelValue, 'products');
    ctrl.closeAll();

    // Touch pointerenter MUST NOT open panel on hover
    env.products.trigger.dispatchEvent({ type: 'pointerenter', pointerType: 'touch', clientX: 50, clientY: 20 });
    assert.equal(ctrl.activePanelValue, null);

    // Mouse pointerenter opens panel (delay = 0 in fixture)
    env.products.trigger.dispatchEvent({ type: 'pointerenter', pointerType: 'mouse', clientX: 50, clientY: 20 });
    assert.equal(ctrl.activePanelValue, 'products');

    // Diagonal move across safe triangle onto resources trigger keeps products open
    env.products.trigger.dispatchEvent({ type: 'pointerleave', pointerType: 'mouse', clientX: 95, clientY: 36, relatedTarget: env.resources.trigger });
    env.resources.trigger.dispatchEvent({ type: 'pointerenter', pointerType: 'mouse', clientX: 160, clientY: 46 });
    assert.equal(ctrl.activePanelValue, 'products', 'Safe triangle must defer switching on diagonal aim toward open panel');

    // Moving horizontally outside the safe triangle switches to resources immediately
    env.fireDoc({ type: 'pointermove', pointerType: 'mouse', clientX: 200, clientY: 20, target: env.resources.trigger });
    assert.equal(ctrl.activePanelValue, 'resources');

    // Hover-then-click promotion within 300ms prevents immediate snap-shut AND keeps panel open on pointerleave
    let clickPrevented = false;
    env.resources.trigger.dispatchEvent({
      type: 'click',
      detail: 1,
      preventDefault() { clickPrevented = true; },
    });
    assert.equal(clickPrevented, true, 'Click immediately after hover-open must keep panel open');
    assert.equal(ctrl.activePanelValue, 'resources');

    // Moving mouse off click-promoted panel must NOT auto-close it or let hover hijack to sibling
    env.resources.trigger.dispatchEvent({ type: 'pointerleave', pointerType: 'mouse', clientX: 10, clientY: 10, relatedTarget: outside });
    env.products.trigger.dispatchEvent({ type: 'pointerenter', pointerType: 'mouse', clientX: 50, clientY: 20 });
    await new Promise((r) => setTimeout(r, 30));
    assert.equal(ctrl.activePanelValue, 'resources', 'Click-opened panel must survive mouse leave and sibling hover');

    // Clicking non-focusable content inside panel (pointerdown -> microtask flush -> mousedown -> focusout) stays open
    env.resources.panel.dispatchEvent({ type: 'pointerdown' });
    await Promise.resolve();
    env.resources.panel.dispatchEvent({ type: 'mousedown' });
    env.resources.li.dispatchEvent({ type: 'focusout', relatedTarget: null });
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(ctrl.activePanelValue, 'resources', 'Clicking non-focusable panel content must not trigger focus-leave');

    // Escape respects event.defaultPrevented
    env.fireDoc({ type: 'keydown', key: 'Escape', defaultPrevented: true, preventDefault() {} });
    assert.equal(ctrl.activePanelValue, 'resources', 'Pre-handled Escape must not close MegaMenu');

    // Hover-opened panel with keyboard focus inside stays open on mouse leave (WCAG 1.4.13)
    ctrl.closeAll();
    env.products.trigger.dispatchEvent({ type: 'pointerenter', pointerType: 'mouse', clientX: 50, clientY: 20 });
    assert.equal(ctrl.activePanelValue, 'products');
    env.products.link.focus();
    env.products.panel.dispatchEvent({ type: 'focusin' });
    env.products.panel.dispatchEvent({ type: 'pointerleave', pointerType: 'mouse', clientX: 10, clientY: 10, relatedTarget: outside });
    await new Promise((r) => setTimeout(r, 30));
    assert.equal(ctrl.activePanelValue, 'products', 'Hover-opened panel with keyboard focus inside must stay open on mouse leave');

    // Scrolling non-sticky menu completely offscreen closes open panel
    env.products.trigger._rect = { left: 20, top: -80, right: 120, bottom: -36, width: 100, height: 44 };
    env.fireWin({ type: 'scroll' });
    assert.equal(ctrl.activePanelValue, null, 'Offscreen scroll must close detached non-sticky panel');
    env.products.trigger._rect = { left: 20, top: 4, right: 120, bottom: 48, width: 100, height: 44 };

    // BFCache pageshow persisted closes open panels
    ctrl.openPanel('resources', 'click');
    env.fireWin({ type: 'pageshow', persisted: true });
    assert.equal(ctrl.activePanelValue, null);

    ctrl.destroy();
  } finally {
    env.restore();
  }
});

test('MegaMenuController openOnHover=false and sibling instance mutual exclusivity in fallback mode', () => {
  const env = createFakeMegaMenu({ desktop: true, withPopoverApi: false });
  try {
    env.root.setAttribute('data-open-on-hover', 'false');
    const ctrl1 = new MegaMenuController(env.root);

    // openOnHover=false ignores mouse pointerenter
    env.products.trigger.dispatchEvent({ type: 'pointerenter', pointerType: 'mouse', clientX: 50, clientY: 20 });
    assert.equal(ctrl1.activePanelValue, null);

    // Click opens ctrl1
    ctrl1.openPanel('products', 'click');
    assert.equal(ctrl1.activePanelValue, 'products');

    // Second MegaMenu instance in non-popover fallback mode closes ctrl1 when opened
    const root2 = new FakeElement('nav', {
      id: 'test-mm-2',
      'data-mega-menu': 'test-mm-2',
      'data-open-on-hover': 'false',
    });
    const drawer2 = new FakeElement('details', { 'data-mega-drawer': '' });
    const list2 = new FakeElement('ul', { 'data-mega-list': '' });
    const li2 = new FakeElement('li', { 'data-mega-item': 'help' });
    const trigger2 = new FakeElement('button', { id: 'test-mm-2-trigger-help', 'data-mega-trigger': 'help' });
    const disclosure2 = new FakeElement('details', { 'data-mega-disclosure': 'help' });
    const summary2 = new FakeElement('summary', { 'data-mega-summary': 'help' });
    const panel2 = new FakeElement('div', { id: 'test-mm-2-panel-help', 'data-mega-panel': 'help' });
    disclosure2.appendChild(summary2);
    disclosure2.appendChild(panel2);
    li2.appendChild(trigger2);
    li2.appendChild(disclosure2);
    list2.appendChild(li2);
    drawer2.appendChild(list2);
    root2.appendChild(drawer2);

    const ctrl2 = new MegaMenuController(root2);
    ctrl2.openPanel('help', 'click');
    assert.equal(ctrl2.activePanelValue, 'help');
    assert.equal(ctrl1.activePanelValue, null, 'Opening sibling MegaMenu must close first instance');

    ctrl1.destroy();
    ctrl2.destroy();
  } finally {
    env.restore();
  }
});

test('MegaMenuController non-popover fallback and mobile responsive transition + Escape hierarchy', () => {
  const env = createFakeMegaMenu({ desktop: true, withPopoverApi: false });
  try {
    const ctrl = new MegaMenuController(env.root);
    assert.equal(env.products.panel.hasAttribute('popover'), false);
    assert.equal(env.products.panel.hidden, true);

    // Click trigger opens via fallback
    env.products.trigger.dispatchEvent({ type: 'click', detail: 1, preventDefault() {} });
    assert.equal(ctrl.activePanelValue, 'products');
    assert.equal(env.products.panel.hidden, false);

    // Outside pointerdown dismisses fallback panel
    const outside = new FakeElement('div');
    env.fireDoc({ type: 'pointerdown', target: outside });
    assert.equal(ctrl.activePanelValue, null);
    assert.equal(env.products.panel.hidden, true);

    // Responsive transition to mobile (< 48rem) restores panels inside <details>
    env.setDesktop(false);
    assert.equal(ctrl.currentMode, 'mobile');
    assert.equal(env.products.panel.parentElement, env.products.disclosure);
    assert.equal(env.products.trigger.hidden, true);
    assert.equal(env.products.disclosure.hidden, false);
    assert.equal(env.drawer.open, false);

    // Open mobile drawer and nested disclosure; first Escape closes nested disclosure, second closes drawer
    env.drawer.open = true;
    env.products.disclosure.open = true;
    env.products.link.focus();
    env.root.dispatchEvent({ type: 'keydown', key: 'Escape', preventDefault() {} });
    assert.equal(env.products.disclosure.open, false);
    assert.equal(env.drawer.open, true);
    assert.equal(globalThis.document.activeElement, env.products.summary);

    env.root.dispatchEvent({ type: 'keydown', key: 'Escape', preventDefault() {} });
    assert.equal(env.drawer.open, false);
    assert.equal(globalThis.document.activeElement, env.mobileToggle);

    ctrl.destroy();
  } finally {
    env.restore();
  }
});

test('MegaMenuController View Transitions teardown and disconnect purge abort signals cleanly', () => {
  const env = createFakeMegaMenu({ desktop: true, withPopoverApi: true });
  try {
    const ctrl = new MegaMenuController(env.root);
    ctrl.openPanel('products', 'click');
    assert.equal(ctrl.isDestroyed, false);

    teardownMegaMenus(true, globalThis.document);
    assert.equal(ctrl.isDestroyed, true);
    assert.equal(ctrl.abortSignal.aborted, true);
    assert.equal(ctrl.activePanelValue, null);
  } finally {
    env.restore();
  }

  // Persisted menu survives swap if matching persist key exists in destination document, but closes open panels
  const persistedEnv = createFakeMegaMenu({ desktop: true, withPopoverApi: true, persistKey: 'main-nav' });
  try {
    const ctrl = new MegaMenuController(persistedEnv.root);
    ctrl.openPanel('products', 'click');
    teardownMegaMenus(true, globalThis.document);
    assert.equal(ctrl.isDestroyed, false);
    assert.equal(ctrl.activePanelValue, null, 'Open panel must close even when persisted header survives swap');

    // Disconnecting root purges controller
    persistedEnv.root.isConnected = false;
    purgeDisconnectedMegaMenus();
    assert.equal(ctrl.isDestroyed, true);
    assert.equal(ctrl.abortSignal.aborted, true);
  } finally {
    persistedEnv.restore();
  }
});

test('MegaMenu.astro adheres to WAI-ARIA Disclosure Navigation and Baseline strict CSS guardrails', () => {
  const source = readFileSync('src/components/MegaMenu.astro', 'utf8');
  const templateBody = source.replace(/^---[\s\S]*?\n---\r?\n/, '');

  // WAI-ARIA Disclosure Navigation pattern: never role="menu" / role="menuitem" in rendered markup
  assert.ok(!/role=["']menu["']/.test(templateBody), 'MegaMenu template must not use role="menu"');
  assert.ok(!/role=["']menuitem["']/.test(templateBody), 'MegaMenu template must not use role="menuitem"');
  assert.ok(!/aria-haspopup=["']menu["']/.test(templateBody), 'MegaMenu template must not use aria-haspopup="menu"');

  // Native progressive disclosure + popover contract
  assert.ok(source.includes('<details'), 'Must render native <details> fallback');
  assert.ok(source.includes('name={disclosureGroup}'), 'Must group disclosures with native name attribute');
  assert.ok(source.includes('aria-expanded="false"'), 'Triggers must expose aria-expanded');
  assert.ok(source.includes('aria-controls={item.panelId}'), 'Triggers must point to panel via aria-controls');

  // Strict CSS contract and token guardrails: zero findings
  const styleInputs = astroStyleInputs(source, 'src/components/MegaMenu.astro');
  assert.equal(styleInputs.length, 1);
  assert.deepEqual(inspectAuthorCSS(styleInputs[0].css, styleInputs[0]), []);
  assert.deepEqual(inspectCssGuardrails(styleInputs[0].css, styleInputs[0]), []);
  assert.deepEqual(inspectMarkupGuardrails(source, 'src/components/MegaMenu.astro'), []);

  // Zero-specificity defaults, reduced-motion, forced-colors, hover gating, print
  const css = styleInputs[0].css;
  assert.ok(css.includes('@layer components'), 'CSS must live in @layer components');
  assert.ok(css.includes(':where(.mega-menu)'), 'Defaults must use zero-specificity :where()');
  assert.ok(css.includes('@media (hover: hover)'), 'Hover styles must be gated on hover: hover');
  assert.ok(css.includes('@media (prefers-reduced-motion: no-preference)'), 'Transitions must respect reduced motion');
  assert.ok(css.includes('@media (forced-colors: active)'), 'Must include forced-colors support');
  assert.ok(css.includes('@media print'), 'Must include print contract');
  assert.ok(css.includes('allow-discrete'), 'Popover transitions must use allow-discrete');
  assert.ok(css.includes('transform-origin:'), 'Scaling popover must declare transform-origin');
  assert.ok(css.includes('@supports selector(::details-content)'), 'Zero-JS desktop drawer expansion must guard on ::details-content');
  assert.ok(source.includes("role={item.trimmedPanelLabel ? 'group' : undefined}"), 'Labeled panel must set role="group" per ARIA 1.2');
});
