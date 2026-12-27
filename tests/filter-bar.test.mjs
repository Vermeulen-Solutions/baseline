import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  DEFAULT_FILTER_BAR_LABELS,
  FilterBarController,
  areFilterStatesEqual,
  bindFilterBarLifecycle,
  buildFilterSearchParams,
  buildFilterUrl,
  buildToggleFacetState,
  compareSortValues,
  doesItemMatchFilters,
  formatFilterCount,
  getFilterBarController,
  initFilterBars,
  isFilterStateActive,
  isModifiedOrExternalClick,
  normalizeFacetSelection,
  normalizeFilterBarHistoryMode,
  normalizeFilterBarMatchMode,
  normalizeFilterBarMode,
  normalizeFilterBarSortDirection,
  normalizeFilterBarSortType,
  normalizeFilterState,
  parseFilterStateFromSearch,
  parseItemTokens,
  purgeDisconnectedFilterBars,
  resolveFacetControl,
  resolveFilterBarLabels,
  sanitizeFilterBarId,
  sanitizeFilterHref,
  sanitizeFilterParam,
  searchHasManagedParams,
  sortFilterEntries,
  teardownFilterBars,
} from '../src/lib/filter-bar.ts';
import {
  astroStyleInputs,
  inspectAuthorCSS,
  inspectCssGuardrails,
  inspectMarkupGuardrails,
} from '../scripts/css-contracts.mjs';

function flushMicrotasks() {
  return new Promise((resolve) => queueMicrotask(resolve));
}

class FakeElement {
  constructor(tagName, attrs = {}) {
    this.tagName = tagName.toUpperCase();
    this.attrs = new Map();
    this.children = [];
    this.parentElement = null;
    this.isConnected = true;
    this.listeners = new Map();
    this.textContent = '';
    this.hidden = false;
    this.value = '';
    this.checked = false;
    this.selected = false;
    this.type = '';
    this.name = '';
    this.multiple = false;
    this.dispatchedEvents = [];
    this.focusCalls = [];
    this.ownerDoc = null;
    for (const [k, v] of Object.entries(attrs)) {
      this.setAttribute(k, v);
    }
  }

  get id() {
    return this.attrs.get('id') || '';
  }
  set id(v) {
    this.setAttribute('id', v);
  }

  get options() {
    return this.children.filter((c) => c.tagName === 'OPTION');
  }

  get selectedOptions() {
    return this.options.filter((o) => o.selected || o.value === this.value);
  }

  setAttribute(name, value) {
    const str = String(value);
    this.attrs.set(name, str);
    if (name === 'hidden') this.hidden = true;
    if (name === 'value') this.value = str;
    if (name === 'type') this.type = str;
    if (name === 'name') this.name = str;
    if (name === 'checked') this.checked = true;
    if (name === 'selected') this.selected = true;
    if (name === 'multiple') this.multiple = true;
  }

  getAttribute(name) {
    return this.attrs.has(name) ? this.attrs.get(name) : null;
  }

  hasAttribute(name) {
    if (name === 'hidden') return this.hidden;
    return this.attrs.has(name);
  }

  removeAttribute(name) {
    this.attrs.delete(name);
    if (name === 'hidden') this.hidden = false;
  }

  toggleAttribute(name, force) {
    const next = force === undefined ? !this.hasAttribute(name) : Boolean(force);
    if (next) this.setAttribute(name, '');
    else this.removeAttribute(name);
    return next;
  }

  appendChild(child) {
    if (child.parentElement) {
      const idx = child.parentElement.children.indexOf(child);
      if (idx !== -1) child.parentElement.children.splice(idx, 1);
    }
    child.parentElement = this;
    child.ownerDoc = this.ownerDoc;
    this.children.push(child);
    return child;
  }

  insertBefore(child, refNode) {
    if (!refNode) return this.appendChild(child);
    if (child.parentElement) {
      const oldIdx = child.parentElement.children.indexOf(child);
      if (oldIdx !== -1) child.parentElement.children.splice(oldIdx, 1);
    }
    const idx = this.children.indexOf(refNode);
    child.parentElement = this;
    child.ownerDoc = this.ownerDoc;
    if (idx === -1) this.children.push(child);
    else this.children.splice(idx, 0, child);
    return child;
  }

  remove() {
    if (!this.parentElement) return;
    const idx = this.parentElement.children.indexOf(this);
    if (idx !== -1) this.parentElement.children.splice(idx, 1);
    this.parentElement = null;
  }

  contains(node) {
    if (!node) return false;
    if (node === this) return true;
    for (const child of this.children) {
      if (child.contains(node)) return true;
    }
    return false;
  }

  matchesSingle(part) {
    let rest = part.trim();
    if (!rest) return false;
    const tagMatch = rest.match(/^([a-z][a-z0-9-]*)/i);
    if (tagMatch) {
      if (this.tagName !== tagMatch[1].toUpperCase()) return false;
      rest = rest.slice(tagMatch[0].length);
    }
    const notMatches = [...rest.matchAll(/:not\(([^)]+)\)/g)];
    for (const m of notMatches) {
      if (this.matchesSingle(m[1])) return false;
      rest = rest.replace(m[0], '');
    }
    const attrMatches = [...rest.matchAll(/\[([^\]=]+)(?:="([^"]*)")?\]/g)];
    for (const [, attrName, expected] of attrMatches) {
      if (expected !== undefined) {
        if (this.getAttribute(attrName) !== expected) return false;
      } else if (!this.hasAttribute(attrName)) {
        return false;
      }
    }
    return true;
  }

  matches(selector) {
    return selector
      .split(',')
      .map((s) => s.trim())
      .some((part) => this.matchesSingle(part));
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
    return this.querySelectorAll(selector)[0] || null;
  }

  addEventListener(type, fn, opts) {
    if (opts?.signal?.aborted) return;
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type).add(fn);
    opts?.signal?.addEventListener('abort', () => {
      this.listeners.get(type)?.delete(fn);
    });
  }

  dispatchEvent(event) {
    this.dispatchedEvents.push(event);
    const evt = {
      defaultPrevented: false,
      preventDefault() {
        this.defaultPrevented = true;
      },
      stopPropagation() {},
      target: this,
      ...event,
    };
    let curr = this;
    while (curr) {
      const set = curr.listeners.get(evt.type);
      if (set) {
        for (const fn of [...set]) fn(evt);
      }
      if (!evt.bubbles && curr === this && evt.type === 'submit') break;
      curr = curr.parentElement;
    }
    return !evt.defaultPrevented;
  }

  focus(opts) {
    this.focusCalls.push(opts ?? {});
    if (this.ownerDoc) this.ownerDoc.activeElement = this;
  }
}

function createFakeEnvironment({ initialUrl = '/directory/', withAnnouncer = true } = {}) {
  const prevDoc = globalThis.document;
  const prevWin = globalThis.window;
  const prevCustomEvent = globalThis.CustomEvent;

  const parsedInitial = new URL(initialUrl, 'https://example.test');
  let currentPath = parsedInitial.pathname;
  let currentSearch = parsedInitial.search;
  let currentHash = parsedInitial.hash;

  const historyStack = [{ state: null, url: `${currentPath}${currentSearch}${currentHash}` }];
  let historyIndex = 0;
  const historyCalls = [];

  const body = new FakeElement('body');
  const htmlEl = new FakeElement('html', { lang: 'en' });
  htmlEl.appendChild(body);

  const docListeners = new Map();
  const winListeners = new Map();

  const documentMock = {
    documentElement: htmlEl,
    body,
    activeElement: body,
    createElement(tag) {
      const el = new FakeElement(tag);
      el.ownerDoc = documentMock;
      return el;
    },
    getElementById(id) {
      const walk = (node) => {
        if (node.id === id) return node;
        for (const c of node.children) {
          const hit = walk(c);
          if (hit) return hit;
        }
        return null;
      };
      return walk(htmlEl);
    },
    querySelectorAll(sel) {
      return htmlEl.querySelectorAll(sel);
    },
    querySelector(sel) {
      return htmlEl.querySelector(sel);
    },
    addEventListener(type, fn, opts) {
      if (opts?.signal?.aborted) return;
      if (!docListeners.has(type)) docListeners.set(type, new Set());
      docListeners.get(type).add(fn);
      opts?.signal?.addEventListener('abort', () => docListeners.get(type)?.delete(fn));
    },
    dispatchEvent(evt) {
      for (const fn of [...(docListeners.get(evt.type) ?? [])]) fn(evt);
    },
  };
  htmlEl.ownerDoc = documentMock;
  body.ownerDoc = documentMock;

  let announcerPolite = null;
  if (withAnnouncer) {
    const announcer = new FakeElement('div', { id: 'site-announcer' });
    announcerPolite = new FakeElement('div', { 'data-announcer-polite': '' });
    const announcerAssertive = new FakeElement('div', { 'data-announcer-assertive': '' });
    announcer.appendChild(announcerPolite);
    announcer.appendChild(announcerAssertive);
    body.appendChild(announcer);
  }

  const syncUrlFromString = (raw) => {
    const parsed = new URL(raw, 'https://example.test');
    currentPath = parsed.pathname;
    currentSearch = parsed.search;
    currentHash = parsed.hash;
  };

  const windowMock = {
    location: {
      get pathname() { return currentPath; },
      get search() { return currentSearch; },
      get hash() { return currentHash; },
      get href() { return `https://example.test${currentPath}${currentSearch}${currentHash}`; },
    },
    history: {
      get state() { return historyStack[historyIndex]?.state ?? null; },
      get length() { return historyStack.length; },
      pushState(state, _title, url) {
        const nextUrl = String(url);
        historyStack.splice(historyIndex + 1);
        historyStack.push({ state, url: nextUrl });
        historyIndex = historyStack.length - 1;
        syncUrlFromString(nextUrl);
        historyCalls.push({ method: 'pushState', state, url: nextUrl });
      },
      replaceState(state, _title, url) {
        const nextUrl = String(url);
        historyStack[historyIndex] = { state, url: nextUrl };
        syncUrlFromString(nextUrl);
        historyCalls.push({ method: 'replaceState', state, url: nextUrl });
      },
      back() {
        if (historyIndex <= 0) return;
        historyIndex -= 1;
        syncUrlFromString(historyStack[historyIndex].url);
        windowMock.dispatchEvent({ type: 'popstate', state: historyStack[historyIndex].state });
      },
      forward() {
        if (historyIndex >= historyStack.length - 1) return;
        historyIndex += 1;
        syncUrlFromString(historyStack[historyIndex].url);
        windowMock.dispatchEvent({ type: 'popstate', state: historyStack[historyIndex].state });
      },
    },
    addEventListener(type, fn, opts) {
      if (opts?.signal?.aborted) return;
      if (!winListeners.has(type)) winListeners.set(type, new Set());
      winListeners.get(type).add(fn);
      opts?.signal?.addEventListener('abort', () => winListeners.get(type)?.delete(fn));
    },
    dispatchEvent(evt) {
      for (const fn of [...(winListeners.get(evt.type) ?? [])]) fn(evt);
    },
  };

  globalThis.document = documentMock;
  globalThis.window = windowMock;
  globalThis.CustomEvent = class FakeCustomEvent {
    constructor(type, init = {}) {
      this.type = type;
      this.bubbles = Boolean(init.bubbles);
      this.detail = init.detail;
    }
  };

  return {
    body,
    documentMock,
    windowMock,
    announcerPolite,
    historyCalls,
    historyStack,
    restore() {
      globalThis.document = prevDoc;
      globalThis.window = prevWin;
      globalThis.CustomEvent = prevCustomEvent;
    },
  };
}

function buildFilterBarFixture(env, {
  id = 'dir-filter',
  mode = 'form',
  syncUrl = true,
  historyMode = 'push',
  autoApply = true,
  announcerId = 'site-announcer',
  withItems = true,
  facets = [
    { param: 'category', multiple: false, matchMode: 'any', allValue: 'all', optionValues: ['guides', 'workshops', 'empty'] },
  ],
  sortOptions = [
    { value: 'default', label: 'Featured', direction: 'asc', type: 'text' },
    { value: 'title-asc', label: 'Title A-Z', by: 'title', direction: 'asc', type: 'text' },
    { value: 'price-asc', label: 'Price low to high', by: 'price', direction: 'asc', type: 'number' },
    { value: 'date-desc', label: 'Newest first', by: 'date', direction: 'desc', type: 'date' },
  ],
  sortParam = 'sort',
  defaultSort = 'default',
  controlKind = 'buttons',
} = {}) {
  const targetId = `${id}-list`;
  const config = {
    facets,
    sortOptions,
    sortParam,
    defaultSort,
    labels: {
      count: DEFAULT_FILTER_BAR_LABELS.count,
      countOne: DEFAULT_FILTER_BAR_LABELS.countOne,
      countZero: DEFAULT_FILTER_BAR_LABELS.countZero,
      sortedStatus: DEFAULT_FILTER_BAR_LABELS.sortedStatus,
    },
  };

  const root = new FakeElement('section', {
    id,
    'data-filter-bar': '',
    'data-filter-bar-id': id,
    'data-filter-bar-mode': mode,
    'data-filter-bar-target': targetId,
    'data-filter-bar-announcer': announcerId,
    'data-filter-bar-sync-url': syncUrl ? 'true' : 'false',
    'data-filter-bar-history-mode': historyMode,
    'data-filter-bar-auto-apply': autoApply ? 'true' : 'false',
    'data-filter-bar-action': '/directory/',
    'data-filter-bar-sort-param': sortParam,
    'data-filter-bar-default-sort': defaultSort,
    'data-filter-bar-config': JSON.stringify(config),
  });
  root.ownerDoc = env.documentMock;

  const host = mode === 'form' ? new FakeElement('form', { 'data-filter-bar-form': '' }) : new FakeElement('div');
  root.appendChild(host);

  const controls = {};
  for (const facet of facets) {
    controls[facet.param] = {};
    const values = facet.multiple ? facet.optionValues : [facet.allValue, ...facet.optionValues];
    for (const val of values) {
      if (mode === 'links') {
        const a = new FakeElement('a', {
          href: val === facet.allValue ? '/directory/' : `/directory/?${facet.param}=${val}`,
          'data-filter-bar-option': '',
          'data-filter-facet': facet.param,
          'data-filter-value': val,
        });
        if (!facet.multiple && val === facet.allValue) a.setAttribute('aria-current', 'true');
        host.appendChild(a);
        controls[facet.param][val] = a;
      } else if (controlKind === 'buttons' && !facet.multiple) {
        const btn = new FakeElement('button', {
          type: 'submit',
          name: facet.param,
          value: val === facet.allValue ? '' : val,
          'aria-pressed': val === facet.allValue ? 'true' : 'false',
          'data-filter-bar-option': '',
          'data-filter-facet': facet.param,
          'data-filter-value': val,
        });
        host.appendChild(btn);
        controls[facet.param][val] = btn;
      } else {
        const input = new FakeElement('input', {
          type: facet.multiple ? 'checkbox' : 'radio',
          name: facet.param,
          value: val,
          'data-filter-bar-input': '',
          'data-filter-facet': facet.param,
        });
        if (!facet.multiple && val === facet.allValue) input.checked = true;
        host.appendChild(input);
        controls[facet.param][val] = input;
      }
    }
  }

  let sortSelect = null;
  let sortForm = null;
  if (sortOptions.length > 0) {
    const sortHost = mode === 'links' ? (sortForm = new FakeElement('form', { 'data-filter-bar-sort-form': '' })) : host;
    if (sortForm) host.appendChild(sortForm);
    sortSelect = new FakeElement('select', { name: sortParam, 'data-filter-bar-sort': '' });
    for (const opt of sortOptions) {
      const o = new FakeElement('option', { value: opt.value });
      o.textContent = opt.label;
      if (opt.value === defaultSort) o.selected = true;
      sortSelect.appendChild(o);
    }
    sortSelect.value = defaultSort;
    sortHost.appendChild(sortSelect);
  }

  const submitBtn = new FakeElement('button', { type: 'submit', 'data-filter-bar-submit': '' });
  host.appendChild(submitBtn);

  const countEl = new FakeElement('p', { 'data-filter-bar-count': '' });
  root.appendChild(countEl);

  const barReset = new FakeElement('a', { href: '/directory/', 'data-filter-bar-reset': '' });
  barReset.hidden = true;
  root.appendChild(barReset);

  const emptyEl = new FakeElement('div', { 'data-filter-bar-empty': '' });
  emptyEl.hidden = true;
  const emptyReset = new FakeElement('a', { href: '/directory/', 'data-filter-bar-reset': '' });
  emptyEl.appendChild(emptyReset);
  root.appendChild(emptyEl);

  const fallbackLive = new FakeElement('div', { 'data-filter-bar-live': '' });
  root.appendChild(fallbackLive);

  env.body.appendChild(root);

  const list = new FakeElement('ul', { id: targetId });
  const items = [];
  if (withItems) {
    const rawItems = [
      { id: 'i1', category: 'workshops', topic: 'a11y css', title: 'Zero-JS Layout', price: '95', date: '2026-07-10' },
      { id: 'i2', category: 'guides', topic: 'a11y', title: 'Accessible Forms', price: '0', date: '2026-03-18' },
      { id: 'i3', category: 'workshops', topic: 'security', title: 'Color Tokens', price: '45', date: '2026-09-04' },
      { id: 'i4', category: 'guides', topic: 'css security', title: 'Baseline Perf', price: '15', date: '2026-05-22' },
    ];
    for (const spec of rawItems) {
      const li = new FakeElement('li', {
        id: spec.id,
        'data-filter-bar-item': '',
        'data-facet-category': spec.category,
        'data-facet-topic': spec.topic,
        'data-sort-title': spec.title,
        'data-sort-price': spec.price,
        'data-sort-date': spec.date,
      });
      list.appendChild(li);
      items.push(li);
    }
  }
  env.body.appendChild(list);

  return { root, host, controls, sortSelect, sortForm, submitBtn, countEl, barReset, emptyEl, emptyReset, fallbackLive, list, items };
}

test('pure helpers: ID, param, href sanitization, enum normalization, and control resolution', () => {
  assert.equal(sanitizeFilterBarId('  dir filter #1! '), 'dir-filter-1');
  assert.equal(sanitizeFilterBarId('123'), 'filter-bar-123');
  assert.equal(sanitizeFilterBarId('   '), 'filter-bar');

  assert.equal(sanitizeFilterParam('Category_Name'), 'category_name');
  assert.equal(sanitizeFilterParam('  Tag Group! '), 'tag-group');
  assert.equal(sanitizeFilterParam('---'), '');

  assert.equal(sanitizeFilterHref('/archive/'), '/archive/');
  assert.equal(sanitizeFilterHref('?cat=guides'), '?cat=guides');
  assert.equal(sanitizeFilterHref('#results'), '#results');
  assert.equal(sanitizeFilterHref('./index.html'), './index.html');
  assert.equal(sanitizeFilterHref('https://example.test/archive/'), 'https://example.test/archive/');
  assert.equal(sanitizeFilterHref('javascript:alert(1)'), undefined);
  assert.equal(sanitizeFilterHref('data:text/html,boom'), undefined);
  assert.equal(sanitizeFilterHref('//evil.test/x'), undefined);
  assert.equal(sanitizeFilterHref('https://user:pass@example.test/'), undefined);
  assert.equal(sanitizeFilterHref('/path\nwith-newline'), undefined);

  assert.equal(normalizeFilterBarMode('links'), 'links');
  assert.equal(normalizeFilterBarMode('invalid'), 'form');
  assert.equal(normalizeFilterBarMatchMode('all'), 'all');
  assert.equal(normalizeFilterBarMatchMode('unknown'), 'any');
  assert.equal(normalizeFilterBarHistoryMode('replace'), 'replace');
  assert.equal(normalizeFilterBarHistoryMode('other'), 'push');
  assert.equal(normalizeFilterBarSortDirection('desc'), 'desc');
  assert.equal(normalizeFilterBarSortDirection('sideways'), 'asc');
  assert.equal(normalizeFilterBarSortType('date'), 'date');
  assert.equal(normalizeFilterBarSortType('invalid'), 'text');

  assert.equal(resolveFacetControl({ multiple: false }, 'links', 1), 'link');
  assert.equal(resolveFacetControl({ multiple: false }, 'form', 1), 'buttons');
  assert.equal(resolveFacetControl({ multiple: false }, 'form', 2), 'radios');
  assert.equal(resolveFacetControl({ multiple: true }, 'form', 1), 'checkboxes');
  assert.equal(resolveFacetControl({ multiple: true, control: 'buttons' }, 'form', 1), 'checkboxes');
  assert.equal(resolveFacetControl({ multiple: false, control: 'select' }, 'form', 1), 'select');
});

test('pure helpers: localized labels and count/sort formatting', () => {
  const fr = resolveFilterBarLabels({
    region: 'Filtres',
    count: '{visible} sur {total} résultats',
    countOne: '1 résultat sur {total}',
    countZero: 'Aucun résultat',
    sortedStatus: '{count}, trié par {sort}',
  });
  assert.equal(fr.region, 'Filtres');
  assert.equal(fr.reset, DEFAULT_FILTER_BAR_LABELS.reset);
  assert.equal(formatFilterCount(fr, 4, 10), '4 sur 10 résultats');
  assert.equal(formatFilterCount(fr, 1, 10), '1 résultat sur 10');
  assert.equal(formatFilterCount(fr, 0, 10), 'Aucun résultat');
  assert.equal(formatFilterCount(fr, 4, 10, 'Date'), '4 sur 10 résultats, trié par Date');
});

test('pure helpers: URL parsing, serialization, unrelated param preservation, and multi-facet matching', () => {
  const facets = [
    { param: 'category', multiple: false, matchMode: 'any', allValue: 'all', optionValues: ['guides', 'workshops'] },
    { param: 'topic', multiple: true, matchMode: 'all', allValue: 'all', optionValues: ['a11y', 'css', 'security'] },
  ];
  const sortOptions = [
    { value: 'default', label: 'Default' },
    { value: 'date-desc', label: 'Newest' },
  ];

  assert.equal(searchHasManagedParams('?utm_source=email', facets, 'sort', true), false);
  assert.equal(searchHasManagedParams('?utm_source=email&topic=css', facets, 'sort', true), true);

  const parsed = parseFilterStateFromSearch(
    '?utm_source=email&category=Guides&topic=css&topic=a11y&sort=date-desc',
    facets,
    sortOptions,
    'default',
    'sort',
  );
  assert.deepEqual(parsed, {
    filters: { category: ['guides'], topic: ['css', 'a11y'] },
    sort: 'date-desc',
  });

  // Unknown sort safely falls back to defaultSort; unknown facet value stays active (0 matches -> empty state)
  const malformed = parseFilterStateFromSearch(
    '?category=ghost&sort=broken',
    facets,
    sortOptions,
    'default',
    'sort',
  );
  assert.deepEqual(malformed, {
    filters: { category: ['ghost'], topic: [] },
    sort: 'default',
  });
  assert.equal(isFilterStateActive(malformed, facets, 'default', true), true);

  // URL serialization preserves unrelated params and omits default values
  const nextParams = buildFilterSearchParams(
    '?utm_source=email&category=workshops&sort=date-desc',
    { filters: { category: [], topic: ['a11y', 'css'] }, sort: 'default' },
    facets,
    'default',
    'sort',
    true,
  );
  assert.equal(nextParams.toString(), 'utm_source=email&topic=a11y&topic=css');

  const builtUrl = buildFilterUrl(
    '/directory/',
    '?utm_source=email',
    { filters: { category: ['guides'], topic: [] }, sort: 'date-desc' },
    facets,
    'default',
    'sort',
    true,
    '#results',
  );
  assert.equal(builtUrl, '/directory/?utm_source=email&category=guides&sort=date-desc#results');

  // Toggle canonical ordering for multi-facet
  const t1 = buildToggleFacetState({ filters: { category: [], topic: ['security'] }, sort: 'default' }, facets[1], 'a11y');
  assert.deepEqual(t1.filters.topic, ['a11y', 'security'], 'Canonical option order preserved');
  const t2 = buildToggleFacetState(t1, facets[1], 'security');
  assert.deepEqual(t2.filters.topic, ['a11y']);

  // Token parsing & matching (AND across facets, matchMode: 'all' inside topic)
  assert.deepEqual(parseItemTokens('  A11Y, css  a11y '), ['a11y', 'css']);
  assert.equal(
    doesItemMatchFilters(
      { category: ['guides'], topic: ['a11y', 'css'] },
      { filters: { category: ['guides'], topic: ['a11y', 'css'] }, sort: 'default' },
      facets,
    ),
    true,
  );
  assert.equal(
    doesItemMatchFilters(
      { category: ['guides'], topic: ['a11y'] },
      { filters: { category: ['guides'], topic: ['a11y', 'css'] }, sort: 'default' },
      facets,
    ),
    false,
    'matchMode=all requires every selected token',
  );
  assert.equal(
    doesItemMatchFilters(
      { category: ['guides'], topic: ['a11y'] },
      { filters: { category: ['ghost'], topic: [] }, sort: 'default' },
      facets,
    ),
    false,
    'Unknown active facet value yields 0 matches instead of leaking all items',
  );
});

test('pure helpers: locale/type-aware sorting places missing values last and preserves ties', () => {
  const entries = [
    { item: 'A', initialIndex: 0, sortValue: '100' },
    { item: 'B', initialIndex: 1, sortValue: '' },
    { item: 'C', initialIndex: 2, sortValue: '20' },
    { item: 'D', initialIndex: 3, sortValue: '20' },
    { item: 'E', initialIndex: 4, sortValue: 'not-a-number' },
  ];
  assert.deepEqual(
    sortFilterEntries(entries, { by: 'price', direction: 'asc', type: 'number' }),
    ['C', 'D', 'A', 'B', 'E'],
  );
  assert.deepEqual(
    sortFilterEntries(entries, { by: 'price', direction: 'desc', type: 'number' }),
    ['A', 'C', 'D', 'B', 'E'],
    'Missing/invalid numbers sort last even in descending order',
  );
  assert.deepEqual(
    sortFilterEntries(entries, { by: undefined, direction: 'asc', type: 'number' }),
    ['A', 'B', 'C', 'D', 'E'],
    'Omitted sort key restores exact initialIndex order',
  );

  // Date sorting + missing dates last
  const dateEntries = [
    { item: 'd1', initialIndex: 0, sortValue: '2026-05-01' },
    { item: 'd2', initialIndex: 1, sortValue: null },
    { item: 'd3', initialIndex: 2, sortValue: '2026-10-15' },
    { item: 'd4', initialIndex: 3, sortValue: '2026-01-10' },
  ];
  assert.deepEqual(
    sortFilterEntries(dateEntries, { by: 'date', direction: 'desc', type: 'date' }),
    ['d3', 'd1', 'd4', 'd2'],
  );

  // Natural numeric text collation
  assert.ok(compareSortValues('Item 2', 'Item 10', 'text', 'asc') < 0);
  assert.equal(isModifiedOrExternalClick({ defaultPrevented: false, button: 0, metaKey: true }), true);
  assert.equal(isModifiedOrExternalClick({ defaultPrevented: false, button: 1 }), true);
  assert.equal(isModifiedOrExternalClick({ defaultPrevented: false, button: 0 }), false);
});

test('FilterBarController: form buttons (aria-pressed), sort, URL pushState + popstate Back/Forward, empty state + Reset focus return, and Announcer', async () => {
  const env = createFakeEnvironment({ initialUrl: '/directory/?ref=promo', withAnnouncer: true });
  try {
    const f = buildFilterBarFixture(env, { mode: 'form', controlKind: 'buttons' });
    initFilterBars(env.documentMock);

    const ctrl = getFilterBarController(f.root);
    assert.ok(ctrl instanceof FilterBarController);
    assert.equal(f.root.getAttribute('data-filter-bar-enhanced'), 'true');
    assert.equal(f.submitBtn.hidden, true, 'Zero-JS submit button hides when autoApply is enabled');
    assert.equal(ctrl.visibleCount, 4);
    assert.equal(ctrl.totalCount, 4);
    assert.equal(f.countEl.textContent, 'Showing 4 of 4 items');
    assert.equal(f.barReset.hidden, true);
    assert.equal(f.emptyEl.hidden, true);

    // Click Guides button -> filters to 2, updates aria-pressed, pushes URL preserving ref=promo, announces via Announcer
    f.controls.category.guides.dispatchEvent({ type: 'click', button: 0, bubbles: true });
    await flushMicrotasks();

    assert.equal(ctrl.visibleCount, 2);
    assert.equal(f.controls.category.guides.getAttribute('aria-pressed'), 'true');
    assert.equal(f.controls.category.all.getAttribute('aria-pressed'), 'false');
    assert.equal(f.items[0].hidden, true);
    assert.equal(f.items[1].hidden, false);
    assert.equal(f.items[2].hidden, true);
    assert.equal(f.items[3].hidden, false);
    assert.equal(env.windowMock.location.search, '?ref=promo&category=guides');
    assert.equal(env.historyCalls.at(-1).method, 'pushState');
    assert.equal(env.historyCalls.at(-1).state, null, 'Stateless pushState keeps ClientRouter compatibility');
    assert.equal(f.barReset.hidden, false);
    assert.equal(env.announcerPolite.textContent, 'Showing 2 of 4 items');

    // Change sort select to price-asc -> reorders items in DOM and announces sortedStatus
    f.sortSelect.value = 'price-asc';
    f.sortSelect.dispatchEvent({ type: 'change', bubbles: true });
    await flushMicrotasks();

    assert.equal(env.windowMock.location.search, '?ref=promo&category=guides&sort=price-asc');
    assert.deepEqual(f.list.children.map((c) => c.id), ['i2', 'i4', 'i3', 'i1']);
    assert.equal(env.announcerPolite.textContent, 'Showing 2 of 4 items, sorted by Price low to high');

    // Browser Back restores previous state (guides + default order) via popstate
    env.windowMock.history.back();
    await flushMicrotasks();
    assert.equal(env.windowMock.location.search, '?ref=promo&category=guides');
    assert.equal(ctrl.state.sort, 'default');
    assert.deepEqual(f.list.children.map((c) => c.id), ['i1', 'i2', 'i3', 'i4'], 'Default sort restores initial DOM order');

    // Browser Back again resets to unfiltered ?ref=promo
    env.windowMock.history.back();
    await flushMicrotasks();
    assert.equal(env.windowMock.location.search, '?ref=promo');
    assert.equal(ctrl.visibleCount, 4);
    assert.equal(f.controls.category.all.getAttribute('aria-pressed'), 'true');
    assert.equal(f.barReset.hidden, true);

    // Browser Forward steps back to guides
    env.windowMock.history.forward();
    await flushMicrotasks();
    assert.equal(ctrl.visibleCount, 2);
    assert.equal(f.controls.category.guides.getAttribute('aria-pressed'), 'true');

    // Selecting 'empty' yields 0 matches -> shows empty state; activating empty-state Reset restores all & focuses first control
    f.controls.category.empty.dispatchEvent({ type: 'click', button: 0, bubbles: true });
    await flushMicrotasks();
    assert.equal(ctrl.visibleCount, 0);
    assert.equal(f.emptyEl.hidden, false);
    assert.equal(env.announcerPolite.textContent, 'No items match the current filters');

    env.documentMock.activeElement = f.emptyReset;
    f.emptyReset.dispatchEvent({ type: 'click', button: 0, bubbles: true });
    await flushMicrotasks();
    assert.equal(ctrl.visibleCount, 4);
    assert.equal(f.emptyEl.hidden, true);
    assert.equal(f.barReset.hidden, true);
    assert.equal(env.windowMock.location.search, '?ref=promo');
    assert.equal(env.documentMock.activeElement, f.controls.category.all, 'Focus returns to first filter control after empty-state reset');
  } finally {
    env.restore();
  }
});

test('FilterBarController: links mode (aria-current), dynamic href updates, modified click passthrough, multi-facet checkboxes, and internal live fallback', async () => {
  const env = createFakeEnvironment({
    initialUrl: '/directory/?category=workshops&topic=security',
    withAnnouncer: false,
  });
  try {
    const f = buildFilterBarFixture(env, {
      id: 'links-bar',
      mode: 'links',
      facets: [
        { param: 'category', multiple: false, matchMode: 'any', allValue: 'all', optionValues: ['guides', 'workshops'] },
        { param: 'topic', multiple: true, matchMode: 'any', allValue: 'all', optionValues: ['a11y', 'css', 'security'] },
      ],
      sortOptions: [],
    });

    initFilterBars(env.documentMock);
    const ctrl = getFilterBarController(f.root);

    // Hydrated directly from shared URL
    assert.equal(ctrl.visibleCount, 1);
    assert.equal(f.items[2].hidden, false);
    assert.equal(f.controls.category.workshops.getAttribute('aria-current'), 'true');
    assert.equal(f.controls.category.all.getAttribute('aria-current'), null);
    assert.equal(f.controls.topic.security.getAttribute('aria-current'), 'true');

    // Dynamic hrefs stay up to date for right-click / middle-click copy-link
    assert.equal(
      f.controls.topic.a11y.getAttribute('href'),
      '/directory/?category=workshops&topic=a11y&topic=security',
    );

    // Cmd/Ctrl-click is NOT prevented so users can open filtered link in a new tab
    const modEvt = {
      type: 'click',
      button: 0,
      metaKey: true,
      bubbles: true,
      defaultPrevented: false,
      preventDefault() { this.defaultPrevented = true; },
    };
    f.controls.category.guides.dispatchEvent(modEvt);
    assert.equal(modEvt.defaultPrevented, false);

    // Plain click toggles topic=a11y on (OR matching -> 2 workshops match: i1 and i3)
    f.controls.topic.a11y.dispatchEvent({ type: 'click', button: 0, bubbles: true });
    await flushMicrotasks();
    assert.equal(ctrl.visibleCount, 2);
    assert.equal(f.controls.topic.a11y.getAttribute('aria-current'), 'true');
    assert.equal(f.fallbackLive.textContent, 'Showing 2 of 4 items', 'Falls back to internal polite live region when Announcer is absent');
  } finally {
    env.restore();
  }
});

test('FilterBarController: SSR-only mode without client-tagged items leaves zero-JS links and forms untouched', () => {
  const env = createFakeEnvironment({ initialUrl: '/archive/' });
  try {
    const f = buildFilterBarFixture(env, { id: 'ssr-only', mode: 'links', withItems: false });
    f.root.setAttribute('data-filter-bar-initial-total', '42');
    f.countEl.textContent = 'Showing 10 of 42 items';

    initFilterBars(env.documentMock);
    assert.equal(f.countEl.textContent, 'Showing 10 of 42 items', 'SSR count preserved');

    const clickEvt = {
      type: 'click',
      button: 0,
      bubbles: true,
      defaultPrevented: false,
      preventDefault() { this.defaultPrevented = true; },
    };
    f.controls.category.guides.dispatchEvent(clickEvt);
    assert.equal(clickEvt.defaultPrevented, false, 'Links navigate natively when no client-tagged items exist');
  } finally {
    env.restore();
  }
});

test('FilterBarController: View Transitions teardown (persisted vs transient), BFCache pageshow, and DOM disconnect cleanup', () => {
  const env = createFakeEnvironment({ initialUrl: '/directory/' });
  try {
    const persistedHost = new FakeElement('div', { 'data-astro-transition-persist': 'shared-filters' });
    env.body.appendChild(persistedHost);

    const persisted = buildFilterBarFixture(env, { id: 'persisted-fb', syncUrl: true });
    persistedHost.appendChild(persisted.root);

    const transient = buildFilterBarFixture(env, { id: 'transient-fb', syncUrl: false });

    initFilterBars(env.documentMock);
    const pCtrl = getFilterBarController(persisted.root);
    const tCtrl = getFilterBarController(transient.root);
    assert.ok(pCtrl && tCtrl);

    // Simulate astro:before-swap where shared-filters persists (does not refresh pre-swap)
    persisted.root.dispatchedEvents.length = 0;
    const fakeNewDoc = {
      querySelector: (sel) => (sel.includes('shared-filters') ? {} : null),
    };
    teardownFilterBars(true, fakeNewDoc);
    assert.equal(pCtrl.isDestroyed, false, 'Persisted FilterBar stays alive');
    assert.equal(persisted.root.dispatchedEvents.length, 0, 'Persisted bar waits for after-swap before refreshing');
    assert.equal(tCtrl.isDestroyed, true, 'Transient FilterBar destroys cleanly');
    assert.equal(tCtrl.abortSignal.aborted, true);
    assert.equal(transient.submitBtn.hidden, false, 'Destroy restores submit button visibility');

    // Non-swap initFilterBars is idempotent (no duplicate init events on astro:page-load)
    initFilterBars(env.documentMock);
    assert.equal(persisted.root.dispatchedEvents.length, 0, 'Idempotent initFilterBars skips duplicate init');

    // Swap initFilterBars({ isSwap: true }) refreshes persisted bar and syncs new URL query
    env.windowMock.history.replaceState(null, '', '/directory/?category=workshops');
    initFilterBars(env.documentMock, { isSwap: true });
    assert.equal(pCtrl.visibleCount, 2);
    assert.deepEqual(pCtrl.state.filters.category, ['workshops']);

    // BFCache pageshow(persisted: true) syncs URL state cleanly
    env.windowMock.history.replaceState(null, '', '/directory/?category=guides');
    pCtrl.syncFromUrl('bfcache', false);
    assert.equal(pCtrl.visibleCount, 2);
    assert.deepEqual(pCtrl.state.filters.category, ['guides']);

    // Disconnected root purges cleanly
    persisted.root.isConnected = false;
    purgeDisconnectedFilterBars();
    assert.equal(pCtrl.isDestroyed, true);
    assert.equal(pCtrl.abortSignal.aborted, true);

    // Lifecycle binding is idempotent
    bindFilterBarLifecycle();
    bindFilterBarLifecycle();
  } finally {
    env.restore();
  }
});

test('FilterBarController: multi-instance popstate announcer isolation, sibling href sync, select case/empty matching, autoApply=false buttons, and external emptyId', async () => {
  const env = createFakeEnvironment({ initialUrl: '/directory/?ref=promo', withAnnouncer: true });
  try {
    // Bar A (form, 4 items) and Bar B (links, 4 items) share syncUrl=true on the same page
    const barA = buildFilterBarFixture(env, {
      id: 'multi-a',
      mode: 'form',
      syncUrl: true,
      facets: [{ param: 'acat', multiple: false, matchMode: 'any', allValue: 'all', optionValues: ['guides', 'workshops'] }],
      sortOptions: [],
    });
    for (const item of barA.items) {
      item.setAttribute('data-facet-acat', item.getAttribute('data-facet-category'));
    }

    const barB = buildFilterBarFixture(env, {
      id: 'multi-b',
      mode: 'links',
      syncUrl: true,
      facets: [{ param: 'bcat', multiple: false, matchMode: 'any', allValue: 'all', optionValues: ['guides', 'workshops'] }],
      sortOptions: [],
    });
    for (const item of barB.items) {
      item.setAttribute('data-facet-bcat', item.getAttribute('data-facet-category'));
    }

    initFilterBars(env.documentMock);
    await flushMicrotasks();

    assert.equal(
      areFilterStatesEqual(
        { filters: { acat: ['guides'] }, sort: 'default' },
        { filters: { acat: ['guides'] }, sort: 'default' },
        [{ param: 'acat', multiple: false, matchMode: 'any', allValue: 'all', optionValues: ['guides'] }],
        false,
      ),
      true,
    );

    // Filtering Bar A updates Bar B's dynamic hrefs immediately
    barA.controls.acat.guides.dispatchEvent({ type: 'click', button: 0, bubbles: true });
    await flushMicrotasks();
    assert.equal(
      barB.controls.bcat.workshops.getAttribute('href'),
      '/directory/?ref=promo&acat=guides&bcat=workshops',
      'Sibling syncUrl FilterBar refreshes link hrefs after peer URL update',
    );

    // Filter Bar A again then step Back -> ONLY Bar A should announce & dispatch change
    barA.controls.acat.workshops.dispatchEvent({ type: 'click', button: 0, bubbles: true });
    await flushMicrotasks();
    barA.root.dispatchedEvents.length = 0;
    barB.root.dispatchedEvents.length = 0;
    env.announcerPolite.textContent = '';

    env.windowMock.history.back();
    await flushMicrotasks();
    assert.equal(env.announcerPolite.textContent, 'Showing 2 of 4 items', 'Unchanged sibling does not overwrite Announcer on popstate');
    assert.equal(barA.root.dispatchedEvents.length, 1, 'Changed bar dispatches popstate change event');
    assert.equal(barB.root.dispatchedEvents.length, 0, 'Unchanged sibling skips spurious popstate change event');

    // Select facet with empty "" All option and mixed-case "Guides" option value
    const selRoot = new FakeElement('section', {
      id: 'sel-bar',
      'data-filter-bar': '',
      'data-filter-bar-id': 'sel-bar',
      'data-filter-bar-mode': 'form',
      'data-filter-bar-target': 'sel-bar-list',
      'data-filter-bar-sync-url': 'false',
      'data-filter-bar-config': JSON.stringify({
        facets: [{ param: 'day', multiple: false, matchMode: 'any', allValue: 'all', optionValues: ['mon', 'tue'] }],
        sortOptions: [],
        sortParam: 'sort',
        defaultSort: 'default',
        labels: {
          count: DEFAULT_FILTER_BAR_LABELS.count,
          countOne: DEFAULT_FILTER_BAR_LABELS.countOne,
          countZero: DEFAULT_FILTER_BAR_LABELS.countZero,
          sortedStatus: DEFAULT_FILTER_BAR_LABELS.sortedStatus,
        },
      }),
    });
    const selForm = new FakeElement('form', { 'data-filter-bar-form': '' });
    const selectEl = new FakeElement('select', { name: 'day', 'data-filter-bar-input': '', 'data-filter-facet': 'day' });
    const optAll = new FakeElement('option', { value: '' });
    const optMon = new FakeElement('option', { value: 'Mon' });
    const optTue = new FakeElement('option', { value: 'Tue' });
    selectEl.appendChild(optAll);
    selectEl.appendChild(optMon);
    selectEl.appendChild(optTue);
    selectEl.value = '';
    selForm.appendChild(selectEl);
    selRoot.appendChild(selForm);
    env.body.appendChild(selRoot);
    const selList = new FakeElement('ul', { id: 'sel-bar-list' });
    selList.appendChild(new FakeElement('li', { 'data-filter-bar-item': '', 'data-facet-day': 'mon' }));
    selList.appendChild(new FakeElement('li', { 'data-filter-bar-item': '', 'data-facet-day': 'tue' }));
    env.body.appendChild(selList);

    // autoApply=false form with button facet + sort select preserves pending sort on button click
    const manualBar = buildFilterBarFixture(env, {
      id: 'manual-bar',
      mode: 'form',
      syncUrl: false,
      autoApply: false,
      facets: [{ param: 'category', multiple: false, matchMode: 'any', allValue: 'all', optionValues: ['guides', 'workshops'] }],
    });
    manualBar.root.setAttribute('data-filter-bar-single-button-facet', 'category');

    // External emptyId using data-filter-bar-empty-id
    const extEmpty = new FakeElement('div', { id: 'ext-empty-box' });
    extEmpty.hidden = true;
    const extReset = new FakeElement('button', { type: 'button', 'data-filter-bar-reset': '' });
    extReset.hidden = true;
    extEmpty.appendChild(extReset);
    env.body.appendChild(extEmpty);
    manualBar.root.setAttribute('data-filter-bar-empty-id', 'ext-empty-box');

    initFilterBars(env.documentMock);
    const selCtrl = getFilterBarController(selRoot);
    assert.equal(selectEl.value, '', 'Empty-string All option stays selected on init');
    selCtrl.setState({ filters: { day: 'mon' } }, { updateUrl: false, announce: false });
    assert.equal(selectEl.value, 'Mon', 'Mixed-case option value matched case-insensitively');
    selCtrl.reset({ updateUrl: false, announce: false });
    assert.equal(selectEl.value, '', 'Reset restores empty-string All option');

    const manualCtrl = getFilterBarController(manualBar.root);
    manualBar.sortSelect.value = 'price-asc';
    manualBar.controls.category.guides.dispatchEvent({ type: 'click', button: 0, bubbles: true });
    assert.equal(manualCtrl.state.sort, 'price-asc', 'Button submit inside autoApply=false form preserves pending sort selection');
    assert.equal(manualBar.sortSelect.value, 'price-asc');
    assert.equal(manualBar.submitBtn.getAttribute('name'), 'category', 'Apply button keeps active button facet name synced');
    assert.equal(manualBar.submitBtn.getAttribute('value'), 'guides', 'Apply button keeps active button facet value synced');

    // External emptyId shows & unhides reset button when 0 match, and resets on click
    manualCtrl.setState({ filters: { category: 'ghost' } }, { updateUrl: false, announce: false });
    assert.equal(extEmpty.hidden, false, 'External emptyId unhides on zero matches');
    assert.equal(extReset.hidden, false, 'Reset control inside external emptyId unhides');
    extReset.dispatchEvent({ type: 'click', button: 0, bubbles: true });
    assert.equal(extEmpty.hidden, true, 'Clicking external emptyId reset restores items and hides empty state');
    assert.equal(manualCtrl.visibleCount, 4);
  } finally {
    env.restore();
  }
});

test('FilterBar.astro source satisfies author CSS layer contract and strict guardrails', () => {
  const source = readFileSync(new URL('../src/components/FilterBar.astro', import.meta.url), 'utf8');
  const templateMarkup = source.slice(source.indexOf('\n---', 3) + 4);
  assert.ok(!templateMarkup.includes('role="menu"'), 'FilterBar must not emit role="menu"');
  assert.ok(templateMarkup.includes('aria-pressed'), 'FilterBar must emit aria-pressed on button controls');
  assert.ok(templateMarkup.includes('aria-current'), 'FilterBar must emit aria-current on link controls');

  const markupIssues = inspectMarkupGuardrails(source, 'src/components/FilterBar.astro');
  assert.deepEqual(markupIssues, [], `Unexpected markup guardrail issues: ${JSON.stringify(markupIssues)}`);

  const styles = astroStyleInputs(source, 'src/components/FilterBar.astro');
  assert.ok(styles.length > 0, 'FilterBar.astro must define layered default styles');
  for (const input of styles) {
    const authorIssues = inspectAuthorCSS(input.css, input);
    assert.deepEqual(authorIssues, [], `Unexpected CSS contract issues: ${JSON.stringify(authorIssues)}`);
    const guardrailIssues = inspectCssGuardrails(input.css, input);
    assert.deepEqual(guardrailIssues, [], `Unexpected strict CSS guardrail issues: ${JSON.stringify(guardrailIssues)}`);
  }
});
