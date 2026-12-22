import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { resolvePublicCapabilities } from '../src/lib/capabilities.ts';
import { resolveLocale, getLocaleDirection } from '../src/lib/locale.ts';
import {
  resolveTheme,
  getPageThemeDefault,
  resolveEffectiveTheme,
  getStoredThemePreference,
  setStoredThemePreference,
  clearStoredThemePreference,
  applyTheme,
} from '../src/lib/theme.ts';
import { extractCopyableText, copyText } from '../src/lib/clipboard.ts';
import { announce } from '../src/lib/announce.ts';
import { TabsController, teardownTabs, getActiveSyncCount } from '../src/lib/tabs.ts';

test('resolvePublicCapabilities derives authoritative profile, normalizes base, and excludes secrets', () => {
  // Test explicit profile enforcement and trailing slash stripping on base
  const staticCaps = resolvePublicCapabilities({}, { base: 'blog/' }, 'static');
  assert.equal(staticCaps.profile, 'static');
  assert.equal(staticCaps.base, '/blog');
  assert.equal(staticCaps.trailingSlash, 'ignore');
  assert.equal(staticCaps.headingLinks, false);
  assert.equal(staticCaps.callouts, false);
  assert.equal(staticCaps.search, false);

  // Test root base normalization and empty base
  const rootCaps = resolvePublicCapabilities({}, { base: '/' }, 'emdash');
  assert.equal(rootCaps.base, '/');
  assert.equal(rootCaps.profile, 'emdash');

  const emptyBase = resolvePublicCapabilities({}, { base: '' }, 'static');
  assert.equal(emptyBase.base, '/');

  // Test feature flags and search bundle path normalization
  const searchCaps = resolvePublicCapabilities(
    {
      headingLinks: true,
      callouts: true,
      search: { engine: 'pagefind', bundlePath: '\\assets\\pagefind\\' },
    },
    { base: '/docs', trailingSlash: 'always' },
    'static-sveltia'
  );
  assert.equal(searchCaps.profile, 'static-sveltia');
  assert.equal(searchCaps.headingLinks, true);
  assert.equal(searchCaps.callouts, true);
  assert.equal(searchCaps.trailingSlash, 'always');
  assert.ok(searchCaps.search);
  assert.equal(searchCaps.search.engine, 'pagefind');
  assert.equal(searchCaps.search.bundlePath, 'assets/pagefind');

  // Test that Windows filesystem bundle paths or directory traversal throw
  assert.throws(() => resolvePublicCapabilities({ search: { engine: 'pagefind', bundlePath: 'C:\\dist\\pagefind' } }));
  assert.throws(() => resolvePublicCapabilities({ search: { engine: 'pagefind', bundlePath: '../secret/pagefind' } }));

  // Verify no server secrets or filesystem paths exist in returned object
  const keys = Object.keys(searchCaps);
  assert.deepEqual(keys.sort(), ['base', 'callouts', 'headingLinks', 'profile', 'search', 'trailingSlash'].sort());
  assert.ok(!('database' in searchCaps));
  assert.ok(!('storage' in searchCaps));
  assert.ok(!('outDir' in searchCaps));
});

test('resolveLocale canonicalizes tags, resolves script subtags for RTL, and keeps keys distinct', () => {
  // Standard LTR language
  const en = resolveLocale({ key: 'primary', lang: 'en-US', label: 'English (US)' });
  assert.equal(en.key, 'primary');
  assert.equal(en.lang, 'en-US');
  assert.equal(en.dir, 'ltr');

  // Standard RTL language
  const ar = resolveLocale({ key: 'arabic', lang: 'ar-EG', label: 'Arabic' });
  assert.equal(ar.key, 'arabic');
  assert.equal(ar.dir, 'rtl');

  const he = resolveLocale({ key: 'hebrew', lang: 'he', label: 'Hebrew' });
  assert.equal(he.dir, 'rtl');

  // Critical script subtag test: az-Arab is RTL, az-Latn is LTR
  const azArab = resolveLocale({ key: 'az-south', lang: 'az-Arab', label: 'South Azerbaijani' });
  assert.equal(azArab.dir, 'rtl', 'az-Arab must resolve to rtl because of Arab script subtag');

  const azLatn = resolveLocale({ key: 'az-north', lang: 'az-Latn', label: 'North Azerbaijani' });
  assert.equal(azLatn.dir, 'ltr', 'az-Latn must resolve to ltr because of Latn script subtag');

  // Explicit dir override takes precedence
  const override = resolveLocale({ key: 'custom', lang: 'en', label: 'Custom', dir: 'rtl' });
  assert.equal(override.dir, 'rtl');

  // Gracefully handles invalid/fallback inputs
  const invalid = resolveLocale({ key: 'bad', lang: 'not a valid locale !@#$', label: 'Bad' });
  assert.equal(invalid.dir, 'ltr');

  // Test getLocaleDirection directly
  assert.equal(getLocaleDirection('fa'), 'rtl');
  assert.equal(getLocaleDirection('ur'), 'rtl');
  assert.equal(getLocaleDirection('fr'), 'ltr');
  assert.equal(getLocaleDirection('ar-Latn'), 'ltr');
});

test('resolveTheme resolves light/dark and handles system dark mode accurately', () => {
  // Explicit preference overrides system state
  assert.equal(resolveTheme('light', true), 'light');
  assert.equal(resolveTheme('light', false), 'light');
  assert.equal(resolveTheme('dark', true), 'dark');
  assert.equal(resolveTheme('dark', false), 'dark');

  // System preference follows systemDark boolean
  assert.equal(resolveTheme('system', true), 'dark');
  assert.equal(resolveTheme('system', false), 'light');
});

test('CSS contracts enforce forced-colors, print contracts, and code block RTL isolation', () => {
  const css = readFileSync('src/styles/global.css', 'utf8');

  // Forced-colors active contracts
  assert.ok(css.includes('@media (forced-colors: active)'), 'Must include forced-colors: active query');
  assert.ok(css.includes('Highlight'), 'Must use system Highlight for focus rings');
  assert.ok(css.includes('ButtonBorder'), 'Must use system ButtonBorder for buttons/controls');
  assert.ok(css.includes('GrayText'), 'Must use system GrayText for disabled states');

  // Print media contracts
  assert.ok(css.includes('@media print'), 'Must include print media query');
  assert.ok(css.includes('[data-print-content]'), 'Must support opt-in [data-print-content]');
  assert.ok(css.includes('.tabs__panel'), 'Print contract must reveal component-managed tabpanels');

  // RTL code block isolation
  assert.ok(css.includes(':where(pre)'), 'Must target pre for code isolation');
  assert.ok(css.includes('direction: ltr !important'), 'Pre elements must enforce direction: ltr');
  assert.ok(css.includes('text-align: start !important'), 'Pre elements must enforce text-align: start');
  assert.ok(!css.includes('direction: auto'), 'CSS direction: auto is invalid and must not be present');
});

test('Announcer routes messages to polite and assertive channels, inspects DOM updates, and handles cancellation', async () => {
  let politeText = '';
  let assertiveText = '';

  const mockAnnouncer = {
    querySelector(selector) {
      if (selector === '[data-announcer-polite]') {
        return {
          get textContent() { return politeText; },
          set textContent(v) { politeText = v; },
        };
      }
      if (selector === '[data-announcer-assertive]') {
        return {
          get textContent() { return assertiveText; },
          set textContent(v) { assertiveText = v; },
        };
      }
      return null;
    },
  };

  globalThis.document = {
    getElementById(id) {
      if (id === 'test-announcer') return mockAnnouncer;
      return null;
    },
  };

  // Test polite announcement: region is cleared synchronously and populated via microtask
  const ok1 = announce('test-announcer', 'Action succeeded');
  assert.equal(ok1, true);
  assert.equal(politeText, '', 'Polite region must be cleared synchronously before announcement');

  await new Promise((resolve) => queueMicrotask(resolve));
  assert.equal(politeText, 'Action succeeded', 'Polite region must receive announcement after microtask');

  // Test repeated announcement with identical message
  const okRepeat = announce('test-announcer', 'Action succeeded');
  assert.equal(okRepeat, true);
  assert.equal(politeText, '', 'Repeated message must clear region synchronously to trigger screen readers');

  await new Promise((resolve) => queueMicrotask(resolve));
  assert.equal(politeText, 'Action succeeded');

  // Test cancellation during queued microtask
  const acQueue = new AbortController();
  announce('test-announcer', 'Cancelled in flight', { signal: acQueue.signal });
  assert.equal(politeText, '');
  acQueue.abort();
  await new Promise((resolve) => queueMicrotask(resolve));
  assert.equal(politeText, '', 'Aborted signal must prevent queued microtask from populating region');

  // Test assertive announcement
  const ok2 = announce('test-announcer', 'Critical error occurred', { priority: 'assertive' });
  assert.equal(ok2, true);
  await new Promise((resolve) => queueMicrotask(resolve));
  assert.equal(assertiveText, 'Critical error occurred');

  // Test missing container returns false
  const okMissing = announce('non-existent', 'Hello');
  assert.equal(okMissing, false);

  // Test already-aborted signal returns false
  const ac = new AbortController();
  ac.abort();
  const okAborted = announce('test-announcer', 'Cancelled', { signal: ac.signal });
  assert.equal(okAborted, false);
});

test('extractCopyableText excludes designated decorations while preserving legitimate code operators', () => {
  // Mock element with prompt decoration and line numbers alongside real code operators
  const mockContainer = {
    cloneNode() {
      const removed = [];
      return {
        querySelectorAll(selector) {
          assert.ok(selector.includes('[data-copy-exclude]') && selector.includes('.prompt'));
          return [
            { remove() { removed.push('prompt'); } },
            { remove() { removed.push('line-number'); } },
          ];
        },
        get textContent() {
          return 'npm install @baseline/core';
        },
      };
    },
  };

  const text = extractCopyableText(mockContainer);
  assert.equal(text, 'npm install @baseline/core');

  // Test value extraction
  const inputEl = {
    value: 'git checkout main',
  };
  const val = extractCopyableText(inputEl, 'value');
  assert.equal(val, 'git checkout main');
});

test('TabsController registers and tears down cleanly with AbortController', () => {
  const root = {
    getAttribute(attr) {
      if (attr === 'data-tabs-id') return 'mock-tabs';
      if (attr === 'data-sync-key') return 'mock-sync';
      return null;
    },
    setAttribute() {},
    children: [],
    querySelector() { return null; },
  };

  const ctrl = new TabsController(root);
  assert.equal(ctrl.id, 'mock-tabs');
  assert.equal(ctrl.syncKey, 'mock-sync');
  assert.equal(ctrl.isDestroyed, false);

  ctrl.destroy();
  assert.equal(ctrl.isDestroyed, true);
});

test('TabsController supports opt-in URL query-param sync without clobbering unrelated params or hashes', () => {
  const prevWindow = globalThis.window;
  let currentHref = 'https://example.test/schedule/?region=west&view=specs#top';
  const replacedUrls = [];

  globalThis.window = {
    location: {
      get href() { return currentHref; },
      get search() { return new URL(currentHref).search; },
    },
    history: {
      state: { key: 1 },
      replaceState(_state, _title, nextUrl) {
        currentHref = new URL(nextUrl, 'https://example.test').href;
        replacedUrls.push(nextUrl);
      },
    },
    addEventListener() {},
    removeEventListener() {},
  };

  const makeEl = (attrs) => {
    const map = new Map(Object.entries(attrs));
    return {
      isConnected: true,
      getAttribute(k) { return map.has(k) ? map.get(k) : null; },
      setAttribute(k, v) { map.set(k, String(v)); },
      removeAttribute(k) { map.delete(k); },
      addEventListener() {},
      focus() {},
    };
  };

  const tabOverview = makeEl({ role: 'tab', 'data-tab-value': 'overview' });
  const tabSpecs = makeEl({ role: 'tab', 'data-tab-value': 'specs' });
  const panelOverview = makeEl({ 'data-tab-panel': 'prod', 'data-tab-value': 'overview' });
  const panelSpecs = makeEl({ 'data-tab-panel': 'prod', 'data-tab-value': 'specs' });

  const tablist = {
    getAttribute(k) { return k === 'data-tabs-list' ? 'prod' : null; },
    classList: { contains: () => false },
    querySelectorAll() { return [tabOverview, tabSpecs]; },
  };
  const panels = {
    getAttribute(k) { return k === 'data-tabs-panels' ? 'prod' : null; },
    classList: { contains: () => false },
    querySelectorAll() { return [panelOverview, panelSpecs]; },
  };
  const root = {
    isConnected: true,
    getAttribute(k) {
      if (k === 'data-tabs-id') return 'prod';
      if (k === 'data-default-value') return 'overview';
      if (k === 'data-url-param') return 'view';
      return null;
    },
    setAttribute() {},
    children: [tablist, panels],
    querySelector() { return null; },
  };

  try {
    const ctrl = new TabsController(root);
    // Initial selection reads ?view=specs from URL without mutating history.
    assert.equal(tabSpecs.getAttribute('aria-selected'), 'true');
    assert.equal(panelSpecs.getAttribute('hidden'), null);
    assert.equal(panelOverview.getAttribute('hidden'), '');
    assert.deepEqual(replacedUrls, []);

    // Selecting the default tab removes the param while preserving ?region=west and #top.
    ctrl.select('overview');
    assert.equal(replacedUrls.at(-1), '/schedule/?region=west#top');

    // Selecting a non-default tab writes the param back while keeping ?region=west and #top.
    ctrl.select('specs');
    assert.equal(replacedUrls.at(-1), '/schedule/?region=west&view=specs#top');

    // Tabs.astro forwards urlParam prop and SiteShell.astro wires data-filter-param URL sync.
    const tabsSource = readFileSync(new URL('../src/components/Tabs.astro', import.meta.url), 'utf8');
    assert.match(tabsSource, /urlParam\?:\s*string;/);
    assert.match(tabsSource, /data-url-param=\{urlParam\}/);
    const shellSource = readFileSync(new URL('../src/layouts/SiteShell.astro', import.meta.url), 'utf8');
    assert.match(shellSource, /data-filter-param/);
    assert.match(shellSource, /syncUrlFilters/);

    ctrl.destroy();
  } finally {
    globalThis.window = prevWindow;
  }
});

test('theme controller preserves page-declared and unset defaults when storage is empty', () => {
  const storageMap = new Map();
  globalThis.window = {
    localStorage: {
      getItem(key) { return storageMap.get(key) ?? null; },
      setItem(key, val) { storageMap.set(key, String(val)); },
      removeItem(key) { storageMap.delete(key); },
    },
    matchMedia() {
      return { matches: false, addEventListener() {} };
    },
  };

  // Clear any storage state
  clearStoredThemePreference();
  assert.equal(getStoredThemePreference(), null);

  // 1. Page declared surface="light" (data-surface-default="light")
  const mockLightRoot = {
    getAttribute(attr) {
      if (attr === 'data-surface-default') return 'light';
      return null;
    },
    setAttribute() {},
    removeAttribute() {},
  };
  assert.equal(getPageThemeDefault(mockLightRoot), 'light');
  const lightResolved = resolveEffectiveTheme(mockLightRoot);
  assert.equal(lightResolved.preference, 'light');
  assert.equal(lightResolved.surface, 'light');

  // 2. Page declared surface="dark" (data-surface-default="dark")
  const mockDarkRoot = {
    getAttribute(attr) {
      if (attr === 'data-surface-default') return 'dark';
      return null;
    },
    setAttribute() {},
    removeAttribute() {},
  };
  assert.equal(getPageThemeDefault(mockDarkRoot), 'dark');
  const darkResolved = resolveEffectiveTheme(mockDarkRoot);
  assert.equal(darkResolved.preference, 'dark');
  assert.equal(darkResolved.surface, 'dark');

  // 3. Page with unset surface (neither data-surface nor data-surface-mode)
  const mockUnsetRoot = {
    getAttribute() {
      return null;
    },
    setAttribute() {},
    removeAttribute() {},
  };
  assert.equal(getPageThemeDefault(mockUnsetRoot), null);
  const unsetResolved = resolveEffectiveTheme(mockUnsetRoot);
  assert.equal(unsetResolved.preference, null);
  assert.equal(unsetResolved.surface, null);

  // 4. Page with system surface
  const mockSystemRoot = {
    getAttribute(attr) {
      if (attr === 'data-surface-default') return 'system';
      return null;
    },
    setAttribute() {},
    removeAttribute() {},
  };
  assert.equal(getPageThemeDefault(mockSystemRoot), 'system');
  const systemResolved = resolveEffectiveTheme(mockSystemRoot);
  assert.equal(systemResolved.preference, 'system');
  assert.ok(systemResolved.surface === 'dark' || systemResolved.surface === 'light');

  // Verify mutable data-surface-mode="system" is NOT treated as an author default
  const mockMutableSystemRoot = {
    getAttribute(attr) {
      if (attr === 'data-surface-mode') return 'system';
      return null;
    },
    setAttribute() {},
    removeAttribute() {},
  };
  assert.equal(getPageThemeDefault(mockMutableSystemRoot), null, 'Mutable data-surface-mode must not be treated as author default');

  // 5. Explicit theme selection with persist: false applies preference independently of storage
  const appliedNoPersist = applyTheme('dark', { persist: false, root: mockUnsetRoot });
  assert.equal(appliedNoPersist.preference, 'dark');
  assert.equal(appliedNoPersist.surface, 'dark');
  assert.equal(getStoredThemePreference(), null, 'Storage must not be written when persist: false');

  // 6. Clearing preference with applyTheme(null) restores unset author default
  const resetToUnset = applyTheme(null, { root: mockUnsetRoot });
  assert.equal(resetToUnset.preference, null);
  assert.equal(resetToUnset.surface, null);

  // 7. Stored preference overrides page default when a toggle control exists (or no DOM body yet)
  setStoredThemePreference('dark');
  const overridden = resolveEffectiveTheme(mockLightRoot);
  assert.equal(overridden.preference, 'dark');
  assert.equal(overridden.surface, 'dark');

  // 8. Fixed-surface pages without any surface toggle ignore stale localStorage from another site
  const prevDoc = globalThis.document;
  try {
    setStoredThemePreference('light');
    globalThis.document = {
      body: {},
      documentElement: mockDarkRoot,
      querySelector(sel) {
        if (sel.includes('darkreader-lock')) return {};
        return null;
      },
    };
    const lockedDark = resolveEffectiveTheme(mockDarkRoot);
    assert.equal(lockedDark.preference, 'dark');
    assert.equal(lockedDark.surface, 'dark');

    setStoredThemePreference('dark');
    globalThis.document = {
      body: {},
      documentElement: mockLightRoot,
      querySelector() {
        return null;
      },
    };
    const fixedLight = resolveEffectiveTheme(mockLightRoot);
    assert.equal(fixedLight.preference, 'light');
    assert.equal(fixedLight.surface, 'light');

    // Control present -> stored preference applies normally
    globalThis.document = {
      body: {},
      documentElement: mockDarkRoot,
      querySelector(sel) {
        if (sel.includes('data-surface-toggle')) return {};
        return null;
      },
    };
    setStoredThemePreference('light');
    const toggled = resolveEffectiveTheme(mockDarkRoot);
    assert.equal(toggled.preference, 'light');
    assert.equal(toggled.surface, 'light');
  } finally {
    globalThis.document = prevDoc;
  }

  clearStoredThemePreference();
  applyTheme(null, { root: mockUnsetRoot });
});

test('copyText aborts immediately and does not invoke legacy execCommand fallback', async () => {
  let execCommandCalled = false;
  globalThis.document = {
    activeElement: null,
    body: {
      appendChild() {},
      removeChild() {},
    },
    createElement() {
      return {
        setAttribute() {},
        style: {},
        select() {},
        setSelectionRange() {},
        parentNode: { removeChild() {} },
      };
    },
    execCommand() {
      execCommandCalled = true;
      return true;
    },
  };

  const ac = new AbortController();
  ac.abort();

  await assert.rejects(
    () => copyText('abort test', { signal: ac.signal }),
    (err) => err.name === 'AbortError'
  );
  assert.equal(execCommandCalled, false, 'execCommand must not be called when operation is aborted');
});


test('Disclosure: the default look has no specificity, so a site stylesheet restyles it with a plain selector', () => {
  const source = readFileSync(new URL('../src/components/Disclosure.astro', import.meta.url), 'utf8');
  const style = /<style is:global>([\s\S]*?)<\/style>/.exec(source)?.[1];
  assert.ok(style, 'Disclosure styles must be global: a scoped rule carries the component attribute and wins over a one-class rule');
  assert.match(style, /@layer components \{/);
  const selectors = [...style.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/^\s*([^@{}\n][^{}\n]*?)\s*\{/gm)].map((m) => m[1]);
  assert.deepEqual(selectors, [':where(.disclosure)', ':where(.disclosure) > :where(summary)', ':where(.disclosure__body)']);
});

test('Tabs: the default look has no specificity and token-bound motion, so a site stylesheet restyles active tabs cleanly', () => {
  const source = readFileSync(new URL('../src/components/Tabs.astro', import.meta.url), 'utf8');
  const style = /<style is:global>([\s\S]*?)<\/style>/.exec(source)?.[1];
  assert.ok(style, 'Tabs styles must be global: scoped rules carry [data-astro-cid-*] and beat site restyles in @layer components');
  assert.match(style, /@layer components \{/);
  assert.match(style, /:where\(\.tabs__tab\[aria-selected="true"\]\)/);
  assert.match(style, /@media \(prefers-reduced-motion: no-preference\)[\s\S]*var\(--duration-fast\)/);
  const selectors = [...style.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/^\s*([^\s@{}\n][^{}\n]*?)\s*\{/gm)].map((m) => m[1].trim());
  assert.ok(selectors.length >= 8);
  assert.ok(selectors.every((sel) => sel.startsWith(':where(')), `Every Tabs default selector must be zero-specificity :where(), found: ${selectors.join(', ')}`);
});

test('Card, Callout, Steps, IndexList, Cluster, and Sidebar: default styles use global zero-specificity :where() in @layer components without Astro :global() leftovers', () => {
  for (const name of ['Card', 'Callout', 'Steps', 'IndexList', 'Cluster', 'Sidebar']) {
    const source = readFileSync(new URL(`../src/components/${name}.astro`, import.meta.url), 'utf8');
    const style = /<style is:global>([\s\S]*?)<\/style>/.exec(source)?.[1];
    assert.ok(style, `${name}.astro styles must use <style is:global> so [data-astro-cid-*] never traps site @layer components overrides`);
    assert.doesNotMatch(source, /<style>\s*@layer/, `${name}.astro must not retain scoped <style> blocks`);
    assert.doesNotMatch(style, /:global\(/, `${name}.astro <style is:global> must not emit literal Astro :global() pseudo-classes`);
    assert.match(style, /@layer components \{/);
    const selectors = [...style.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/^\s*([^\s@{}\n][^{}\n]*?)\s*\{/gm)]
      .map((m) => m[1].trim())
      .flatMap((group) => {
        const parts = [];
        let depth = 0, start = 0;
        for (let i = 0; i < group.length; i++) {
          if (group[i] === '(') depth++;
          else if (group[i] === ')') depth--;
          else if (group[i] === ',' && depth === 0) { parts.push(group.slice(start, i).trim()); start = i + 1; }
        }
        parts.push(group.slice(start).trim());
        return parts.filter(Boolean);
      });
    const minRules = name === 'Cluster' ? 2 : name === 'Sidebar' ? 4 : 5;
    assert.ok(selectors.length >= minRules, `${name}.astro expected component rules`);
    for (const sel of selectors) {
      const stripped = sel.replace(/::(?:before|after)$/, '').trim();
      assert.ok(stripped.startsWith(':where('), `${name}.astro selector "${sel}" must use zero-specificity :where()`);
      // Strip top-level :where(...) balanced groups and verify no bare class/attribute/type specificity remains outside :where()
      let rest = '', depth = 0;
      for (let i = 0; i < stripped.length; i++) {
        if (stripped.startsWith(':where(', i) && depth === 0) { depth = 1; i += 6; continue; }
        if (depth > 0) {
          if (stripped[i] === '(') depth++;
          else if (stripped[i] === ')') depth--;
          continue;
        }
        rest += stripped[i];
      }
      assert.doesNotMatch(rest, /[.#[\]A-Za-z]/, `${name}.astro selector "${sel}" leaked specificity outside :where(): "${rest}"`);
    }
  }
});

test('layout and content primitives align on gap tokens, readonly data props, criticalFonts forwarding, and wrapped button clearance', () => {
  const cluster = readFileSync(new URL('../src/components/Cluster.astro', import.meta.url), 'utf8');
  const sidebar = readFileSync(new URL('../src/components/Sidebar.astro', import.meta.url), 'utf8');
  assert.match(cluster, /layoutStyle\(style,\s*'--cluster-gap',\s*gap\)/);
  assert.match(sidebar, /layoutStyle\(style,\s*'--sidebar-gap',\s*gap\)/);

  const indexList = readFileSync(new URL('../src/components/IndexList.astro', import.meta.url), 'utf8');
  assert.match(indexList, /meta\?:\s*readonly string\[\];/);
  assert.match(indexList, /items:\s*readonly IndexListItem\[\];/);

  for (const rel of ['../src/layouts/Base.astro', '../profiles/static/project/src/layouts/Base.astro']) {
    const url = new URL(rel, import.meta.url);
    if (!existsSync(url)) continue;
    const base = readFileSync(url, 'utf8');
    assert.match(base, /criticalFonts\?:\s*string\[\]/, `${rel} must accept criticalFonts`);
    assert.match(base, /criticalFonts=\{criticalFonts\}/, `${rel} must forward criticalFonts to SiteShell`);
  }

  const css = readFileSync(new URL('../src/styles/global.css', import.meta.url), 'utf8');
  const btnBlock = /:where\(\.btn\)\s*\{([\s\S]*?)\}/.exec(css)?.[1] ?? '';
  assert.match(btnBlock, /padding-block:\s*0\.5rem;/, '.btn must include block padding so wrapped two-line labels keep edge clearance');
  assert.match(btnBlock, /max-inline-size:\s*100%;/, '.btn must constrain inline size under 200% text zoom');
  assert.match(btnBlock, /overflow-wrap:\s*break-word;/, '.btn must wrap long words or addresses under 200% text zoom');
});
