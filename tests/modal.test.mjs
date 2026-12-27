import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  DEFAULT_MODAL_LABELS,
  ModalController,
  VALID_MODAL_CLOSE_BEHAVIORS,
  VALID_MODAL_VARIANTS,
  closeModal,
  getModalController,
  initModals,
  isOutsideDialogRect,
  normalizeModalCloseBehavior,
  normalizeModalVariant,
  openModal,
  purgeDisconnectedModals,
  resolveModalLabels,
  sanitizeModalId,
  syncModalScrollLock,
  teardownModals,
} from '../src/lib/modal.ts';
import {
  astroStyleInputs,
  inspectAuthorCSS,
  inspectCssGuardrails,
  inspectMarkupGuardrails,
} from '../scripts/css-contracts.mjs';

/* ------------------------------------------------------------------ */
/* Minimal fake DOM for browser-free ModalController state-machine    */
/* ------------------------------------------------------------------ */

class FakeElement {
  constructor(tagName = 'div', attrs = {}) {
    this.tagName = tagName.toUpperCase();
    this.attrs = new Map(Object.entries(attrs));
    this.dataset = {};
    for (const [k, v] of Object.entries(attrs)) {
      if (k.startsWith('data-')) {
        const camel = k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
        this.dataset[camel] = String(v);
      }
    }
    this.id = attrs.id || '';
    if (attrs.hidden === false) this.attrs.delete('hidden');
    this.children = [];
    this.parentElement = null;
    this.isConnected = true;
    this.listeners = new Map();
    this.open = false;
    this.returnValue = '';
    this._rect = { left: 100, right: 500, top: 100, bottom: 400 };
    this._styles = new Map();
    this.style = {
      setProperty: (k, v) => this._styles.set(k, v),
      removeProperty: (k) => this._styles.delete(k),
      getPropertyValue: (k) => this._styles.get(k) || '',
    };
    this.focusCalls = [];
  }

  appendChild(child) {
    child.parentElement = this;
    this.children.push(child);
    return child;
  }

  get hidden() {
    return this.hasAttribute('hidden');
  }

  set hidden(value) {
    if (value) {
      this.attrs.set('hidden', '');
    } else {
      this.attrs.delete('hidden');
    }
  }

  setAttribute(name, value) {
    const str = String(value);
    this.attrs.set(name, str);
    if (name === 'id') this.id = str;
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

  focus(options) {
    this.focusCalls.push(options ?? null);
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

  _matchesSimple(part) {
    let rest = part;
    const tagMatch = rest.match(/^([a-z][a-z0-9-]*)/i);
    if (tagMatch) {
      if (this.tagName !== tagMatch[1].toUpperCase()) return false;
      rest = rest.slice(tagMatch[0].length);
    }
    const idMatch = rest.match(/^#([A-Za-z0-9_.:-]+)/);
    if (idMatch) {
      if (this.id !== idMatch[1]) return false;
      rest = rest.slice(idMatch[0].length);
    }
    const attrRegex = /\[([A-Za-z0-9_-]+)(?:="([^"]*)")?\]/g;
    let match;
    let consumed = '';
    while ((match = attrRegex.exec(rest))) {
      consumed += match[0];
      const [, attrName, attrVal] = match;
      if (!this.hasAttribute(attrName)) return false;
      if (attrVal !== undefined && this.getAttribute(attrName) !== attrVal) return false;
    }
    if (consumed.length !== rest.length) return false;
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

  showModal() {
    this.open = true;
    // Simulate native browser behavior: focus first focusable button inside dialog if present
    const firstBtn = this.querySelector('button');
    if (firstBtn && !firstBtn.hidden) firstBtn.focus();
  }

  close(returnValue) {
    if (!this.open) return;
    this.open = false;
    if (returnValue !== undefined) this.returnValue = String(returnValue);
    this.dispatchEvent({ type: 'close' });
  }
}

function createFakeEnvironment({
  scrollbarWidth = 16,
  withNativeClosedBy = false,
} = {}) {
  const prevDocument = globalThis.document;
  const prevWindow = globalThis.window;
  const prevHtmlDialog = globalThis.HTMLDialogElement;
  const prevHtmlButton = globalThis.HTMLButtonElement;

  const docRoot = new FakeElement('html');
  docRoot.clientWidth = 1000;
  const body = new FakeElement('body');
  docRoot.appendChild(body);

  const docListeners = new Map();
  const fakeDoc = {
    documentElement: docRoot,
    body,
    activeElement: body,
    addEventListener(type, fn, opts) {
      if (opts?.signal?.aborted) return;
      if (!docListeners.has(type)) docListeners.set(type, new Set());
      const set = docListeners.get(type);
      set.add(fn);
      if (opts?.signal) {
        opts.signal.addEventListener('abort', () => set.delete(fn), { once: true });
      }
    },
    dispatchEvent(event) {
      const ev = event && typeof event === 'object' ? event : { type: String(event) };
      if (ev.defaultPrevented === undefined) ev.defaultPrevented = false;
      if (typeof ev.preventDefault !== 'function') {
        ev.preventDefault = () => {
          ev.defaultPrevented = true;
        };
      }
      const set = docListeners.get(ev.type);
      if (set) {
        for (const fn of Array.from(set)) fn(ev);
      }
      return !ev.defaultPrevented;
    },
    querySelectorAll(selector) {
      return docRoot.querySelectorAll(selector);
    },
    querySelector(selector) {
      return docRoot.querySelector(selector);
    },
    getElementById(id) {
      return docRoot.querySelectorAll('[id]').find((el) => el.id === id) ?? null;
    },
  };

  const fakeWin = {
    innerWidth: 1000 + scrollbarWidth,
    addEventListener() {},
  };

  globalThis.document = fakeDoc;
  globalThis.window = fakeWin;
  globalThis.HTMLDialogElement = withNativeClosedBy
    ? { prototype: { closedBy: 'any' } }
    : { prototype: {} };
  globalThis.HTMLButtonElement = { prototype: {} };

  function mountModal({
    id = 'demo-modal',
    variant = 'modal',
    closedBy = 'any',
    initialFocus = '',
    withFallback = false,
    persistKey = '',
    withCloseButton = true,
  } = {}) {
    const host = persistKey
      ? new FakeElement('div', { 'data-astro-transition-persist': persistKey })
      : body;
    if (persistKey) body.appendChild(host);

    let fallbackLink = null;
    if (withFallback) {
      fallbackLink = new FakeElement('a', {
        href: '/fallback/',
        'data-modal-fallback': id,
      });
      host.appendChild(fallbackLink);
    }

    const trigger = new FakeElement('button', {
      type: 'button',
      'data-modal-open': id,
      ...(withFallback ? { 'data-modal-trigger-for': id, hidden: true } : {}),
      'aria-haspopup': 'dialog',
      'aria-controls': id,
      'aria-expanded': 'false',
    });
    host.appendChild(trigger);

    const dialog = new FakeElement('dialog', {
      id,
      'data-modal-root': '',
      'data-modal-id': id,
      'data-modal-variant': variant,
      'data-modal-closedby': closedBy,
      closedby: closedBy,
      ...(initialFocus ? { 'data-modal-initial-focus': initialFocus } : {}),
    });

    const panel = new FakeElement('div', { 'data-modal-panel': '', tabindex: '-1' });
    dialog.appendChild(panel);

    const modalBody = new FakeElement('div', { 'data-modal-body': '' });
    modalBody.scrollHeight = 120;
    modalBody.clientHeight = 120;
    panel.appendChild(modalBody);

    let closeBtn = null;
    if (withCloseButton) {
      closeBtn = new FakeElement('button', {
        type: 'button',
        'data-modal-close': '',
      });
      panel.appendChild(closeBtn);
    }

    const confirmBtn = new FakeElement('button', {
      type: 'button',
      id: `${id}-confirm`,
      'data-modal-close': 'confirmed',
    });
    panel.appendChild(confirmBtn);

    const navLink = new FakeElement('a', {
      href: '#target-section',
      'data-modal-close': '',
    });
    panel.appendChild(navLink);

    host.appendChild(dialog);
    return { host, trigger, fallbackLink, dialog, panel, modalBody, closeBtn, confirmBtn, navLink };
  }

  return {
    docRoot,
    body,
    fakeDoc,
    mountModal,
    restore() {
      teardownModals(false);
      syncModalScrollLock();
      globalThis.document = prevDocument;
      globalThis.window = prevWindow;
      globalThis.HTMLDialogElement = prevHtmlDialog;
      globalThis.HTMLButtonElement = prevHtmlButton;
    },
  };
}

/* ------------------------------------------------------------------ */
/* Pure helper tests                                                  */
/* ------------------------------------------------------------------ */

test('resolveModalLabels, sanitizeModalId, and variant/closedBy normalizers handle defaults and edge cases', () => {
  assert.deepEqual(resolveModalLabels(), DEFAULT_MODAL_LABELS);

  const shorthand = resolveModalLabels(undefined, 'Fermer');
  assert.equal(shorthand.close, 'Fermer');
  assert.equal(shorthand.dialog, undefined);

  const localized = resolveModalLabels({ close: '  Schließen  ', dialog: '  Filtermenü  ' }, 'Ignored');
  assert.equal(localized.close, 'Schließen');
  assert.equal(localized.dialog, 'Filtermenü');

  // Whitespace overrides fall back cleanly
  const blank = resolveModalLabels({ close: '   ', dialog: '   ' }, '  Retour  ');
  assert.equal(blank.close, 'Retour');
  assert.equal(blank.dialog, undefined);

  assert.equal(sanitizeModalId('booking-modal'), 'booking-modal');
  assert.equal(sanitizeModalId('123 drawer!'), 'modal-123-drawer');
  assert.equal(sanitizeModalId('   '), 'modal');
  assert.equal(sanitizeModalId('v1.2:sheet'), 'v1.2:sheet');

  for (const variant of VALID_MODAL_VARIANTS) {
    assert.equal(normalizeModalVariant(variant), variant);
  }
  assert.equal(normalizeModalVariant('unknown'), 'modal');
  assert.equal(normalizeModalVariant(undefined), 'modal');
  assert.equal(normalizeModalVariant(null), 'modal');

  for (const behavior of VALID_MODAL_CLOSE_BEHAVIORS) {
    assert.equal(normalizeModalCloseBehavior(behavior), behavior);
  }
  assert.equal(normalizeModalCloseBehavior('invalid'), 'any');
  assert.equal(normalizeModalCloseBehavior(undefined), 'any');
});

test('isOutsideDialogRect classifies interior, boundary, exterior, and degenerate rects accurately', () => {
  const rect = { left: 100, right: 500, top: 80, bottom: 420 };

  assert.equal(isOutsideDialogRect({ clientX: 300, clientY: 200 }, rect), false);
  assert.equal(isOutsideDialogRect({ clientX: 100, clientY: 80 }, rect), false);
  assert.equal(isOutsideDialogRect({ clientX: 500, clientY: 420 }, rect), false);

  assert.equal(isOutsideDialogRect({ clientX: 99, clientY: 200 }, rect), true);
  assert.equal(isOutsideDialogRect({ clientX: 501, clientY: 200 }, rect), true);
  assert.equal(isOutsideDialogRect({ clientX: 300, clientY: 79 }, rect), true);
  assert.equal(isOutsideDialogRect({ clientX: 300, clientY: 421 }, rect), true);

  // Degenerate zero-area rects must never falsely classify a click as outside
  assert.equal(isOutsideDialogRect({ clientX: 10, clientY: 10 }, { left: 0, right: 0, top: 0, bottom: 0 }), false);
  assert.equal(isOutsideDialogRect({ clientX: 10, clientY: 10 }, { left: 50, right: 50, top: 10, bottom: 100 }), false);
});

/* ------------------------------------------------------------------ */
/* Controller state-machine tests                                     */
/* ------------------------------------------------------------------ */

test('ModalController opens via trigger, syncs aria-expanded, hides fallback link, and returns focus on close', () => {
  const env = createFakeEnvironment({ scrollbarWidth: 15, withNativeClosedBy: false });
  try {
    const m = env.mountModal({ id: 'booking', withFallback: true });
    assert.equal(m.fallbackLink.hidden, false);
    assert.equal(m.trigger.hidden, true);

    initModals(env.fakeDoc);
    const ctrl = getModalController('booking');
    assert.ok(ctrl instanceof ModalController);
    assert.equal(m.dialog.getAttribute('data-modal-enhanced'), 'true');
    assert.equal(m.fallbackLink.hidden, true, 'Fallback link hides after JS enhancement');
    assert.equal(m.trigger.hidden, false, 'Enhanced trigger button reveals after JS enhancement');

    const events = [];
    m.dialog.addEventListener('baseline:modal-open', (e) => events.push({ type: 'open', detail: e.detail }));
    m.dialog.addEventListener('baseline:modal-close', (e) => events.push({ type: 'close', detail: e.detail }));

    // Delegated click on trigger opens modal
    env.fakeDoc.dispatchEvent({ type: 'click', target: m.trigger });
    assert.equal(ctrl.isOpen, true);
    assert.equal(m.trigger.getAttribute('aria-expanded'), 'true');
    assert.equal(m.modalBody.hasAttribute('tabindex'), false, 'Non-scrolling body adds no extra tab stop');
    assert.equal(env.docRoot.getAttribute('data-modal-scroll-lock'), 'true');
    assert.equal(env.docRoot.style.getPropertyValue('--modal-scrollbar-compensation'), '15px');
    assert.equal(events[0]?.type, 'open');

    // Click confirm button carrying data-modal-close="confirmed" closes with returnValue and restores focus
    m.dialog.dispatchEvent({ type: 'click', target: m.confirmBtn });
    assert.equal(ctrl.isOpen, false);
    assert.equal(m.dialog.returnValue, 'confirmed');
    assert.equal(m.trigger.getAttribute('aria-expanded'), 'false');
    assert.equal(env.docRoot.hasAttribute('data-modal-scroll-lock'), false);
    assert.equal(env.docRoot.style.getPropertyValue('--modal-scrollbar-compensation'), '');
    assert.equal(env.fakeDoc.activeElement, m.trigger, 'Focus returns to invoker trigger');
    assert.deepEqual(m.trigger.focusCalls.at(-1), { preventScroll: true });
    assert.equal(events[1]?.type, 'close');
    assert.equal(events[1]?.detail?.returnValue, 'confirmed');

    // Scrollable body receives tabindex="0" for WCAG 2.1.1 keyboard scrolling, cleaned up on close
    m.modalBody.scrollHeight = 600;
    m.modalBody.clientHeight = 200;
    ctrl.open(m.trigger);
    assert.equal(m.modalBody.getAttribute('tabindex'), '0', 'Scrollable body must be keyboard-focusable');
    ctrl.close();
    assert.equal(m.modalBody.hasAttribute('tabindex'), false, 'Dynamic body tabindex cleans up on close');

    // Short-viewport panel scroll mode: panel gets tabindex="0" while body drops it, restored to -1 on close
    m.modalBody.style.setProperty('overflow-y', 'visible');
    m.panel.style.setProperty('overflow-y', 'auto');
    m.panel.scrollHeight = 500;
    m.panel.clientHeight = 260;
    ctrl.open(m.trigger);
    assert.equal(m.modalBody.hasAttribute('tabindex'), false, 'Non-scrolling body must not keep tabindex=0');
    assert.equal(m.panel.getAttribute('tabindex'), '0', 'Overflowing panel must become keyboard-focusable');
    ctrl.close();
    assert.equal(m.panel.getAttribute('tabindex'), '-1', 'Panel restores tabindex=-1 on close');
  } finally {
    env.restore();
  }
});

test('ModalController handles form="id" dialog submit, direct showModal toggle, disabled invoker fallback, scrollbar-gutter: stable, and commandfor fallback', () => {
  const env = createFakeEnvironment({ scrollbarWidth: 16, withNativeClosedBy: false });
  try {
    const m = env.mountModal({ id: 'hardened' });
    // Secondary external commandfor trigger (without data-modal-open)
    const cmdTrigger = new FakeElement('button', {
      type: 'button',
      commandfor: 'hardened',
      command: 'show-modal',
      'aria-haspopup': 'dialog',
      'aria-controls': 'hardened',
      'aria-expanded': 'false',
    });
    env.body.appendChild(cmdTrigger);

    // Footer submit button linked via form="hardened-form" to a <form method="dialog"> in the body
    const dialogForm = new FakeElement('form', { id: 'hardened-form', method: 'dialog' });
    m.modalBody.appendChild(dialogForm);
    const footerSubmit = new FakeElement('button', {
      type: 'submit',
      form: 'hardened-form',
      'data-modal-close': 'should-not-bypass',
    });
    m.panel.appendChild(footerSubmit);

    initModals(env.fakeDoc);
    const ctrl = getModalController('hardened');

    // 1. scrollbar-gutter: stable skips redundant padding compensation
    env.docRoot.style.setProperty('scrollbar-gutter', 'stable');
    env.fakeDoc.dispatchEvent({ type: 'click', target: cmdTrigger });
    assert.equal(ctrl.isOpen, true, 'commandfor click fallback must open when native Invoker Commands are absent');
    assert.equal(env.docRoot.style.getPropertyValue('--modal-scrollbar-compensation'), '', 'scrollbar-gutter: stable must not double-compensate');

    // 2. Footer submit button linked via form="id" to method="dialog" is NOT intercepted
    const submitClick = { type: 'click', target: footerSubmit, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
    m.dialog.dispatchEvent(submitClick);
    assert.equal(submitClick.defaultPrevented, false, 'form="id" dialog submit button must not be prevented');
    assert.equal(ctrl.isOpen, true, 'Controller must let native form submission close the dialog');

    // 3. Disabled invoker falls back to remaining enabled trigger on close
    cmdTrigger.setAttribute('disabled', '');
    ctrl.close();
    assert.equal(env.fakeDoc.activeElement, m.trigger, 'Disabled invoker must fall back to an enabled visible trigger');
    cmdTrigger.removeAttribute('disabled');
    env.docRoot.style.removeProperty('scrollbar-gutter');

    // 4. Direct dialog.showModal() reconciled via toggle event syncs scroll focusability and fires baseline:modal-open once
    let openCount = 0;
    m.dialog.addEventListener('baseline:modal-open', () => { openCount += 1; });
    m.modalBody.scrollHeight = 500;
    m.modalBody.clientHeight = 200;
    m.dialog.showModal();
    m.dialog.dispatchEvent({ type: 'toggle', newState: 'open' });
    assert.equal(openCount, 1, 'Direct showModal() + toggle must fire baseline:modal-open once');
    assert.equal(m.modalBody.getAttribute('tabindex'), '0', 'Direct showModal() must sync scrollable body tabindex');
    assert.equal(env.docRoot.getAttribute('data-modal-scroll-lock'), 'true');
    m.dialog.close();

    // 5. Controller open() followed by queued native toggle must NOT double-fire baseline:modal-open
    openCount = 0;
    ctrl.open(m.trigger);
    m.dialog.dispatchEvent({ type: 'toggle', newState: 'open' });
    assert.equal(openCount, 1, 'Controller open() + queued toggle must not double-fire baseline:modal-open');
    ctrl.close();
  } finally {
    env.restore();
  }
});

test('ModalController backdrop-drag guard prevents text-selection drags onto backdrop from dismissing', () => {
  const env = createFakeEnvironment({ withNativeClosedBy: false });
  try {
    const m = env.mountModal({ id: 'drag-guard', closedBy: 'any' });
    initModals(env.fakeDoc);
    const ctrl = getModalController('drag-guard');

    // Open modal
    assert.equal(openModal('drag-guard', m.trigger), true);
    assert.equal(ctrl.isOpen, true);

    // 1. Start drag INSIDE dialog, release OUTSIDE on backdrop -> MUST stay open
    m.dialog.dispatchEvent({ type: 'pointerdown', target: m.panel, pointerType: 'mouse', button: 0, pointerId: 1, clientX: 250, clientY: 200 });
    m.dialog.dispatchEvent({ type: 'pointerup', target: m.dialog, pointerType: 'mouse', button: 0, pointerId: 1, clientX: 20, clientY: 20 });
    assert.equal(ctrl.isOpen, true, 'Text-selection drag ending on backdrop must not close dialog');

    // 2. Start press OUTSIDE on backdrop, drag INSIDE dialog -> MUST stay open
    m.dialog.dispatchEvent({ type: 'pointerdown', target: m.dialog, pointerType: 'mouse', button: 0, pointerId: 2, clientX: 20, clientY: 20 });
    m.dialog.dispatchEvent({ type: 'pointerup', target: m.panel, pointerType: 'mouse', button: 0, pointerId: 2, clientX: 250, clientY: 200 });
    assert.equal(ctrl.isOpen, true, 'Drag starting on backdrop and releasing inside must not close dialog');

    // 3. Right-click on backdrop -> MUST stay open
    m.dialog.dispatchEvent({ type: 'pointerdown', target: m.dialog, pointerType: 'mouse', button: 2, pointerId: 3, clientX: 20, clientY: 20 });
    m.dialog.dispatchEvent({ type: 'pointerup', target: m.dialog, pointerType: 'mouse', button: 2, pointerId: 3, clientX: 20, clientY: 20 });
    assert.equal(ctrl.isOpen, true, 'Right-click on backdrop must not close dialog');

    // 4. Pointercancel clears pending outside press
    m.dialog.dispatchEvent({ type: 'pointerdown', target: m.dialog, pointerType: 'touch', button: 0, pointerId: 4, clientX: 20, clientY: 20 });
    m.dialog.dispatchEvent({ type: 'pointercancel', target: m.dialog, pointerType: 'touch', pointerId: 4 });
    m.dialog.dispatchEvent({ type: 'pointerup', target: m.dialog, pointerType: 'touch', button: 0, pointerId: 4, clientX: 20, clientY: 20 });
    assert.equal(ctrl.isOpen, true, 'Canceled pointer gesture must not close dialog');

    // 5. Mismatched pointerId on release -> MUST stay open
    m.dialog.dispatchEvent({ type: 'pointerdown', target: m.dialog, pointerType: 'touch', button: 0, pointerId: 5, clientX: 20, clientY: 20 });
    m.dialog.dispatchEvent({ type: 'pointerup', target: m.dialog, pointerType: 'touch', button: 0, pointerId: 6, clientX: 20, clientY: 20 });
    assert.equal(ctrl.isOpen, true, 'Different pointerId release must not close dialog');

    // 6. Clean click (press + release outside on backdrop with same pointerId) -> CLOSES
    m.dialog.dispatchEvent({ type: 'pointerdown', target: m.dialog, pointerType: 'mouse', button: 0, pointerId: 7, clientX: 20, clientY: 20 });
    m.dialog.dispatchEvent({ type: 'pointerup', target: m.dialog, pointerType: 'mouse', button: 0, pointerId: 7, clientX: 22, clientY: 22 });
    assert.equal(ctrl.isOpen, false, 'Genuine backdrop click must close dialog');
  } finally {
    env.restore();
  }
});

test('ModalController enforces closedBy="closerequest", closedBy="none", Invoker Commands, and navigational links', () => {
  const env = createFakeEnvironment({ withNativeClosedBy: false });
  try {
    const cr = env.mountModal({ id: 'cr-modal', closedBy: 'closerequest' });
    const locked = env.mountModal({ id: 'locked-modal', closedBy: 'none', initialFocus: '#locked-modal-confirm', withCloseButton: false });
    initModals(env.fakeDoc);

    // closerequest: backdrop click does not dismiss; Escape (cancel) is not prevented
    openModal('cr-modal', cr.trigger);
    cr.dialog.dispatchEvent({ type: 'pointerdown', target: cr.dialog, pointerType: 'mouse', button: 0, pointerId: 1, clientX: 10, clientY: 10 });
    cr.dialog.dispatchEvent({ type: 'pointerup', target: cr.dialog, pointerType: 'mouse', button: 0, pointerId: 1, clientX: 10, clientY: 10 });
    assert.equal(getModalController('cr-modal').isOpen, true);
    const crCancel = { type: 'cancel', defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
    cr.dialog.dispatchEvent(crCancel);
    assert.equal(crCancel.defaultPrevented, false);

    // Navigational link with data-modal-close closes without stealing focus back to trigger
    env.fakeDoc.activeElement = cr.navLink;
    cr.dialog.dispatchEvent({ type: 'click', target: cr.navLink });
    assert.equal(getModalController('cr-modal').isOpen, false);
    assert.equal(env.fakeDoc.activeElement, cr.navLink, 'Navigational close link must not yank focus back to trigger');

    // closedBy="none": initialFocus focuses target; Escape cancel is prevented; request-close ignored; explicit close works
    locked.dialog.dispatchEvent({ type: 'command', command: 'show-modal', source: locked.trigger });
    assert.equal(getModalController('locked-modal').isOpen, true);
    assert.equal(env.fakeDoc.activeElement, locked.confirmBtn, 'initialFocus selector must receive focus on open');

    const lockedCancel = { type: 'cancel', defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
    locked.dialog.dispatchEvent(lockedCancel);
    assert.equal(lockedCancel.defaultPrevented, true, 'closedBy="none" must prevent native cancel event');

    locked.dialog.dispatchEvent({ type: 'command', command: 'request-close' });
    assert.equal(getModalController('locked-modal').isOpen, true, 'request-close must not close closedBy="none"');

    locked.dialog.dispatchEvent({ type: 'command', command: 'close' });
    assert.equal(getModalController('locked-modal').isOpen, false, 'explicit close command must close closedBy="none"');
  } finally {
    env.restore();
  }
});

test('ModalController reference-counts scroll lock across stacked modals and cleans up on teardown/disconnect', () => {
  const env = createFakeEnvironment({ scrollbarWidth: 12 });
  try {
    const outer = env.mountModal({ id: 'outer-drawer', variant: 'drawer-end' });
    const inner = env.mountModal({ id: 'inner-confirm', variant: 'modal' });
    initModals(env.fakeDoc);

    openModal('outer-drawer', outer.trigger);
    assert.equal(env.docRoot.getAttribute('data-modal-scroll-lock'), 'true');

    openModal('inner-confirm', outer.confirmBtn);
    assert.equal(env.docRoot.getAttribute('data-modal-scroll-lock'), 'true');

    // Closing inner keeps scroll lock active because outer is still open
    closeModal('inner-confirm');
    assert.equal(env.docRoot.getAttribute('data-modal-scroll-lock'), 'true');
    assert.equal(env.fakeDoc.activeElement, outer.confirmBtn);

    // Closing outer releases scroll lock
    closeModal('outer-drawer');
    assert.equal(env.docRoot.hasAttribute('data-modal-scroll-lock'), false);

    // Disconnecting an open modal purges controller and releases scroll lock
    openModal('outer-drawer', outer.trigger);
    assert.equal(env.docRoot.getAttribute('data-modal-scroll-lock'), 'true');
    outer.dialog.isConnected = false;
    purgeDisconnectedModals();
    assert.equal(getModalController(outer.dialog), undefined);
    assert.equal(env.docRoot.hasAttribute('data-modal-scroll-lock'), false);
  } finally {
    env.restore();
  }

  // View Transitions teardown: non-persisted destroys, persisted closes cleanly and survives
  const swapEnv = createFakeEnvironment();
  try {
    const normal = swapEnv.mountModal({ id: 'normal-modal' });
    const persisted = swapEnv.mountModal({ id: 'persisted-modal', persistKey: 'cart-drawer' });
    initModals(swapEnv.fakeDoc);

    const normalCtrl = getModalController('normal-modal');
    const persistedCtrl = getModalController('persisted-modal');
    normalCtrl.open(normal.trigger);
    persistedCtrl.open(persisted.trigger);

    teardownModals(true, swapEnv.fakeDoc);

    assert.equal(normalCtrl.isDestroyed, true);
    assert.equal(normalCtrl.abortSignal.aborted, true);
    assert.equal(normalCtrl.isOpen, false);

    assert.equal(persistedCtrl.isDestroyed, false, 'Persisted modal survives swap when key exists in destination');
    assert.equal(persistedCtrl.isOpen, false, 'Persisted modal must close before swap');
    assert.equal(swapEnv.docRoot.hasAttribute('data-modal-scroll-lock'), false, 'Scroll lock must clear across swap');
  } finally {
    swapEnv.restore();
  }
});

test('Modal.astro adheres to native <dialog> accessibility and Baseline strict CSS guardrails', () => {
  const source = readFileSync('src/components/Modal.astro', 'utf8');

  // Native <dialog> + Invoker Commands + accessibility attributes
  assert.ok(source.includes('<dialog'), 'Must render native <dialog>');
  assert.ok(source.includes('closedby={resolvedClosedBy}'), 'Must forward closedby attribute');
  assert.ok(source.includes('aria-labelledby={ariaLabelledBy}'), 'Must wire aria-labelledby');
  assert.ok(source.includes('aria-describedby={ariaDescribedBy}'), 'Must wire aria-describedby');
  assert.ok(source.includes('commandfor='), 'Must emit native commandfor Invoker Commands');
  assert.ok(source.includes('data-modal-fallback='), 'Must support zero-JS fallbackHref link');

  // Strict CSS and markup guardrails: zero findings
  const styleInputs = astroStyleInputs(source, 'src/components/Modal.astro');
  assert.equal(styleInputs.length, 1);
  assert.deepEqual(inspectAuthorCSS(styleInputs[0].css, styleInputs[0]), []);
  assert.deepEqual(inspectCssGuardrails(styleInputs[0].css, styleInputs[0]), []);
  assert.deepEqual(inspectMarkupGuardrails(source, 'src/components/Modal.astro'), []);

  const css = styleInputs[0].css;
  assert.ok(css.includes('@layer components'), 'CSS must live in @layer components');
  assert.ok(css.includes('dialog:where(.modal)'), 'Dialog defaults must use low-specificity dialog:where(.modal)');
  assert.ok(css.includes('drawer-start'), 'Must style drawer-start variant');
  assert.ok(css.includes('drawer-end'), 'Must style drawer-end variant');
  assert.ok(css.includes('sheet-bottom'), 'Must style sheet-bottom variant');
  assert.ok(css.includes(':dir(rtl)'), 'Drawers must adapt slide direction in RTL');
  assert.ok(!css.includes('):dir(rtl)'), ':dir(rtl) must stay inside :where() so open-state transform wins in RTL');
  assert.ok(css.includes('@media (max-height: 28rem)'), 'Short-viewport scroll rule must use valid @media max-height');
  assert.ok(!css.includes('max-block-size: 28rem'), 'Must not use invalid @media max-block-size query');
  assert.ok(css.includes('@media (hover: hover)'), 'Hover styles must be gated on hover: hover');
  assert.ok(css.includes('@media (prefers-reduced-motion: no-preference)'), 'Transitions must respect reduced motion');
  assert.ok(css.includes('@media (prefers-reduced-transparency: reduce)'), 'Backdrop must respect reduced transparency');
  assert.ok(css.includes('@media (forced-colors: active)'), 'Must include forced-colors support');
  assert.ok(css.includes('@media print'), 'Must include print contract');
  assert.ok(css.includes('allow-discrete'), 'Dialog transitions must use allow-discrete');
  assert.ok(css.includes('transform-origin: center'), 'Scaling dialog must declare transform-origin');
  assert.ok(css.includes('env(safe-area-inset-bottom'), 'Bottom sheet must respect mobile safe-area inset');
  assert.ok(css.includes('data-modal-scroll-lock'), 'Must include controller scroll-lock hook');
  assert.ok(css.includes(':has(dialog.modal[open])'), 'Must include pure-CSS :has() scroll-lock fallback');
});
