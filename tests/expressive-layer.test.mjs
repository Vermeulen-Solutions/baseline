import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const css = read('src/styles/expressive.css');
const shell = read('src/layouts/SiteShell.astro');
const stage = read('src/components/MediaStage.astro');
const index = read('src/components/IndexList.astro');
const scriptSource = read('src/lib/page-transition-script.ts');

/** Text of the block that opens at `start` (balanced braces). */
function block(source, start) {
  const open = source.indexOf('{', start);
  let depth = 0;
  for (let i = open; i < source.length; i++) {
    if (source[i] === '{') depth++;
    else if (source[i] === '}' && --depth === 0) return source.slice(open, i + 1);
  }
  return '';
}

test('every scroll-driven effect sits inside reduced-motion and feature guards', () => {
  const guarded = block(css, css.indexOf('@media (prefers-reduced-motion: no-preference)'));
  assert.match(guarded, /@supports \(animation-timeline: view\(\)\)/);
  for (const selector of [
    '[data-reveal="frame"]',
    '[data-reveal="mask"]',
    '[data-scroll="open"]',
    '[data-scroll="recede"]',
    '[data-scroll="rise"]',
    '.aperture-expand',
    '[data-aperture-expand]',
    '.ground-shift',
    '[data-ground-shift]',
  ]) {
    assert.ok(guarded.includes(selector), `${selector} is guarded`);
  }
  assert.match(
    guarded,
    /:where\(:root:not\(\.motion-prep\):not\(\[data-motion-ready="true"\]\)\) :where\(\.aperture-expand, \[data-aperture-expand\]\)/,
    'impression routes gate off pre-hydration CSS view() clip snap',
  );
  const outside = css.replace(guarded, '');
  assert.doesNotMatch(outside, /animation-timeline/, 'no scroll timeline outside the guard');
  assert.match(guarded, /:root:has\(#emdash-toolbar\)\) :where\(\[data-reveal="frame"\][^)]*\) \{\s*animation: none;/, 'the visual editor keeps everything at rest');
});

test('the layer is opt-in: every rule needs an attribute or class a page adds', () => {
  const rules = [...css.matchAll(/^\t([^@\s/}][^{}]*)\{/gm)].map((match) => match[1].trim());
  const optIn = /\.bleed|\.display-fit|\.curtain-stack|data-curtain-stack|\.aperture-expand|data-aperture-expand|\.ground-shift|data-ground-shift|data-shader-surface|data-shape|data-tone|data-reveal|data-scroll|data-transition-style|data-arrive|\.arrive|^:root$|:root:has\(\.bleed\)/;
  for (const selector of rules) {
    if (/^(from|to|\d)/.test(selector)) continue;
    assert.match(selector, optIn, `rule "${selector}" applies only after a page opts in`);
  }
  assert.doesNotMatch(css, /^\t[^\t@]*\b(?:img|section|h[1-6]|main|body)\s*\{/m, 'no bare element rules');
  assert.match(css, /--curtain-overlap:\s*calc\(var\(--curtain-radius\)\s*\+\s*var\(--spacing-2xs\)\);/);
  assert.match(block(css, css.indexOf(':where(.curtain-stack, [data-curtain-stack])')), /overflow:\s*clip;/);
});

test('page-transition styles and arrival choreography stand down for reduced motion', () => {
  const reduce = block(css, css.indexOf('@media (prefers-reduced-motion: reduce)'));
  assert.match(reduce, /html\[data-transition-style\]::view-transition-old\(root\)/);
  assert.match(reduce, /::view-transition-new\(\*\.arrive\)/);
  assert.match(reduce, /animation: none !important/);
  assert.match(css, /:where\(html\[data-transition-style\]:active-view-transition\) :where\(\[data-arrive\]\) \{\s*view-transition-name: match-element;/, 'arrival names exist only during a transition');
});

test('colours and motion values come from tokens', () => {
  const declarations = css.split('\n').filter((line) => /^\s+[a-z-]+:/.test(line) && !/^\s+--/.test(line));
  for (const line of declarations) assert.doesNotMatch(line, /#[0-9a-f]{3,8}\b|rgb\(|hsl\(|oklch\(/i, line.trim());
  for (const duration of css.matchAll(/var\(--duration-([a-z]+)\)/g)) assert.ok(['fast', 'base', 'slow', 'slower', 'stage'].includes(duration[1]), duration[0]);
  for (const ease of css.matchAll(/var\(--ease-([a-z]+)\)/g)) assert.ok(['smooth', 'snappy', 'spring', 'exit'].includes(ease[1]), ease[0]);
  assert.match(css, /--duration-stage: 560ms;/);
  assert.match(css, /--radius-shape: clamp\(/);
});

test('photograph treatments apply only where a frame or image asks for one, and duotone inks come from tokens', () => {
  assert.match(css, /:where\(\[data-tone="warm"\]\) :where\(img\),\s*:where\(img\[data-tone="warm"\]\) \{\s*filter: sepia\(0\.28\)/);
  assert.match(css, /:where\(\[data-tone="mono"\]\) :where\(img\)/);
  assert.match(css, /:where\(\[data-tone="duotone"\]\)::before \{\s*background-color: var\(--tone-ink\);\s*mix-blend-mode: color;/);
  assert.match(css, /:where\(\[data-tone="duotone"\]\)::after \{\s*background-color: var\(--tone-paper\);\s*mix-blend-mode: multiply;/);
  assert.match(css, /--tone-ink: var\(--color-action\);/);
  assert.match(stage, /data-tone=\{tone === 'warm' \|\| tone === 'mono' \|\| tone === 'duotone' \? tone : undefined\}/);
});

test('the fitted line stays between a rem floor and 2.5 times it by default while exposing --display-fit-max for showcase monuments', () => {
  assert.match(css, /font-size: clamp\(var\(--display-fit-min, 3rem\), calc\(100cqi \/ var\(--fit, 6\)\), var\(--display-fit-max, calc\(var\(--display-fit-min, 3rem\) \* 2\.5\)\)\);/);
  assert.match(css, /text-wrap: balance;/);
  assert.doesNotMatch(block(css, css.indexOf('.display-fit > :where(*)')), /white-space: nowrap/);
});

test('SiteShell writes the style only when a site sets it, and the script only for cross-document navigation', async () => {
  const { TRANSITION_STYLES } = await import(new URL('../src/lib/page-transition-script.ts', import.meta.url));
  assert.deepEqual([...TRANSITION_STYLES], ['fade', 'lift', 'curtain', 'wipe', 'iris', 'blinds', 'slide', 'stack']);
  for (const style of TRANSITION_STYLES.slice(1)) assert.match(css, new RegExp('html\\[data-transition-style="' + style + '"\\]::view-transition-new\\(root\\)'), style + ' is drawn');
  assert.match(shell, /transitionStyle\?: TransitionStyle;/);
  assert.match(shell, /const transitionStyle = TRANSITION_STYLES\.includes\(rawTransitionStyle as TransitionStyle\) \? rawTransitionStyle : undefined;/);
  assert.match(shell, /const transitionScript = transitionStyle && pageTransitions === 'cross-document' \? pageTransitionScript\(\) : undefined;/);
  assert.match(shell, /data-transition-style=\{transitionStyle\}/);
  assert.match(shell, /\{transitionScript && <script is:inline set:html=\{transitionScript\}><\/script>\}/);
});

/**
 * A small fake page: elements with attributes, a parent, children, closest() and the two query methods,
 * enough for the head script. Selectors are the simple ones the script uses: [attr], [attr="v"],
 * .class and a[href], joined with commas.
 */
function fakePage(build) {
  const all = [];
  const el = (tag, attrs = {}, children = []) => {
    const node = { tag, attrs: { ...attrs }, children, parent: null, style: { viewTransitionName: '', viewTransitionClass: '' } };
    if ('href' in node.attrs) node.href = node.attrs.href;
    node.getAttribute = (k) => (k in node.attrs ? node.attrs[k] : null);
    node.hasAttribute = (k) => k in node.attrs;
    node.matches = (selector) => selector.split(',').map((part) => part.trim()).some((one) => {
      if (one === 'a[href]') return tag === 'a' && 'href' in node.attrs;
      const cls = one.match(/^\.([\w-]+)$/);
      if (cls) return (node.attrs.class || '').split(/\s+/).includes(cls[1]);
      const attrSub = one.match(/^\[([\w-]+)\*="([^"]*)"\]$/);
      if (attrSub) return attrSub[1] in node.attrs && String(node.attrs[attrSub[1]]).includes(attrSub[2]);
      const attr = one.match(/^\[([\w-]+)(?:="([^"]*)")?\]$/);
      if (attr) return attr[1] in node.attrs && (attr[2] === undefined || node.attrs[attr[1]] === attr[2]);
      throw Error('selector not supported by the fake: ' + one);
    });
    node.closest = (selector) => { for (let n = node; n; n = n.parent) if (n.matches(selector)) return n; return null; };
    const descendants = () => node.children.flatMap((child) => [child, ...child.descendants()]);
    node.descendants = descendants;
    node.querySelectorAll = (selector) => descendants().filter((n) => n.matches(selector));
    node.querySelector = (selector) => node.querySelectorAll(selector)[0] ?? null;
    for (const child of children) child.parent = node;
    all.push(node);
    return node;
  };
  const body = build(el);
  return { body, all };
}

/** Runs the head script on a fake page and returns its listeners and state. */
async function runScript({ href = 'https://site.test/works/', page = () => [], transitionStyle = 'lift' } = {}) {
  const { pageTransitionScript } = await import(new URL('../src/lib/page-transition-script.ts', import.meta.url));
  const listeners = {};
  const attributes = new Map(transitionStyle ? [['data-transition-style', transitionStyle]] : []);
  const rootStyle = new Map();
  const storage = new Map();
  const { body } = fakePage((el) => el('body', {}, page(el)));
  const location = new URL(href);
  const context = {
    URL,
    JSON,
    Boolean,
    Number,
    Math,
    Array,
    location,
    innerWidth: 1000,
    innerHeight: 800,
    sessionStorage: { getItem: (k) => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, v), removeItem: (k) => storage.delete(k) },
    addEventListener: (name, fn) => { listeners[name] = fn; },
    document: {
      documentElement: {
        setAttribute: (k, v) => attributes.set(k, v),
        removeAttribute: (k) => attributes.delete(k),
        getAttribute: (k) => attributes.get(k) ?? null,
        hasAttribute: (k) => attributes.has(k),
        style: { setProperty: (k, v) => rootStyle.set(k, v), removeProperty: (k) => rootStyle.delete(k) },
      },
      querySelector: (selector) => body.querySelector(selector),
      querySelectorAll: (selector) => body.querySelectorAll(selector),
    },
    HTMLElement: Object,
    Element: Object,
  };
  context.window = context;
  context.onpagereveal = null;
  vm.createContext(context);
  vm.runInContext(pageTransitionScript(), context);
  const find = (selector) => body.querySelector(selector);
  return { listeners, attributes, rootStyle, storage, context, find };
}

const swap = (page, to, type = 'push') => page.listeners.pageswap({ viewTransition: {}, activation: { navigationType: type, entry: { url: to } } });
const reveal = (page) => {
  let finish;
  const finished = new Promise((resolve) => { finish = resolve; });
  page.listeners.pagereveal({ viewTransition: { finished } });
  return async () => { finish(); await finished; await new Promise((resolve) => setImmediate(resolve)); };
};

// A works list: two cards, each with a photograph, a title, a year and a link.
const list = (el) => [
  el('article', { class: 'card' }, [
    el('div', { class: 'card-media' }),
    el('h3', { class: 'card-title', 'data-vt-title': '' }, [el('a', { href: 'https://site.test/works/dusk/' })]),
    el('span', { 'data-vt-part': 'year' }),
  ]),
  el('article', { class: 'card' }, [
    el('div', { class: 'card-media' }),
    el('h3', { class: 'card-title' }, [el('a', { href: 'https://site.test/works/dawn/' })]),
    el('span', { 'data-vt-part': 'year' }),
  ]),
];
// A work's page: its photograph, title and year as hero parts, and two arriving lines.
const detail = (el) => [
  el('figure', { 'data-vt-hero-media': '' }),
  el('h1', { 'data-vt-hero-title': '', 'data-arrive': '' }),
  el('p', { 'data-vt-hero-part': 'year' }),
  el('p', { 'data-arrive': '2' }),
  el('p', { 'data-arrive': '3' }),
];

test('the page being left records the direction by path depth, and a link can override it', async () => {
  const page = await runScript({ href: 'https://site.test/works/valley/', page: (el) => [el('nav', { 'data-vt-direction': 'back' }, [el('a', { href: 'https://site.test/works/valley/detail/' })]), el('a', { href: 'https://site.test/works/' })] });
  page.listeners.click({ target: page.find('[href="https://site.test/works/"]') ?? { closest: () => null }, clientX: 0, clientY: 0 });
  swap(page, 'https://site.test/works/');
  assert.equal(JSON.parse(page.storage.get('baseline:page-transition')).dir, 'back');

  const deeper = page.find('[data-vt-direction]').querySelector('a[href]');
  page.listeners.click({ target: deeper, clientX: 0, clientY: 0 });
  swap(page, 'https://site.test/works/valley/detail/');
  assert.equal(JSON.parse(page.storage.get('baseline:page-transition')).dir, 'back', 'data-vt-direction="back" wins over depth');
});

test('only the picked card names its parts, and the arriving page names its hero parts to match', async () => {
  const left = await runScript({ href: 'https://site.test/works/', page: list });
  const link = left.find('[href="https://site.test/works/dusk/"]');
  left.listeners.click({ target: link, clientX: 250, clientY: 200 });
  swap(left, 'https://site.test/works/dusk/');
  const [picked, other] = [link.closest('.card'), left.find('[href="https://site.test/works/dawn/"]').closest('.card')];
  assert.equal(picked.querySelector('.card-media').style.viewTransitionName, 'hero-media');
  assert.equal(picked.querySelector('.card-media').style.viewTransitionClass, 'vt-media');
  assert.equal(picked.querySelector('.card-title').style.viewTransitionName, 'hero-title');
  assert.equal(picked.querySelector('.card-title').style.viewTransitionClass, 'vt-part');
  assert.equal(picked.querySelector('[data-vt-part]').style.viewTransitionName, 'hero-year');
  assert.equal(other.querySelector('.card-media').style.viewTransitionName, '', 'other cards stay unnamed');
  const note = JSON.parse(left.storage.get('baseline:page-transition'));
  assert.deepEqual(note, { to: '/works/dusk', dir: 'forward', parts: ['media', 'title', 'year'], from: '', x: 25, y: 25 });

  const arriving = await runScript({ href: 'https://site.test/works/dusk/', page: detail });
  arriving.storage.set('baseline:page-transition', left.storage.get('baseline:page-transition'));
  const end = reveal(arriving);
  assert.equal(arriving.attributes.get('data-vt-direction'), 'forward');
  assert.equal(arriving.rootStyle.get('--vt-x'), '25%', 'the click point is the origin of an iris');
  assert.equal(arriving.find('[data-vt-hero-media]').style.viewTransitionName, 'hero-media');
  assert.equal(arriving.find('[data-vt-hero-title]').style.viewTransitionName, 'hero-title', 'a part is named once, as the hero, even when it also arrives');
  assert.equal(arriving.find('[data-vt-hero-part]').style.viewTransitionName, 'hero-year');
  const arrive = arriving.find('[data-arrive="2"]');
  assert.equal(arrive.style.viewTransitionName, 'arrive-2', 'arriving lines get their own names, which every browser pairs');
  assert.equal(arrive.style.viewTransitionClass, 'arrive arrive-2');
  assert.equal(arriving.find('[data-arrive="3"]').style.viewTransitionClass, 'arrive arrive-3');
  await end();
  assert.equal(arriving.attributes.has('data-vt-direction'), false, 'direction is cleared when the transition ends');
  assert.equal(arriving.rootStyle.size, 0, 'the click point is cleared');
  assert.equal(arriving.find('[data-vt-hero-media]').style.viewTransitionName, '', 'the hero names are cleared');
  assert.equal(arrive.style.viewTransitionName, '', 'the arrival names are cleared');
});

test('going back, the detail page names its hero parts and the list names the card that links to it', async () => {
  const leaving = await runScript({ href: 'https://site.test/works/dusk/', page: detail });
  leaving.listeners.click({ target: { closest: () => null }, clientX: 0, clientY: 0 });
  swap(leaving, 'https://site.test/');
  assert.equal(leaving.find('[data-vt-hero-media]').style.viewTransitionName, '', 'going up to the home page by a plain link names nothing');
  leaving.listeners.pageswap({ viewTransition: {}, activation: { navigationType: 'traverse', from: { index: 4 }, entry: { index: 3, url: 'https://site.test/works/' } } });
  assert.equal(leaving.find('[data-vt-hero-media]').style.viewTransitionName, 'hero-media');
  assert.equal(leaving.find('[data-vt-hero-part]').style.viewTransitionName, 'hero-year');
  const note = JSON.parse(leaving.storage.get('baseline:page-transition'));
  assert.equal(note.dir, 'back');
  assert.equal(note.from, '/works/dusk');

  const list2 = await runScript({ href: 'https://site.test/works/', page: list });
  list2.storage.set('baseline:page-transition', leaving.storage.get('baseline:page-transition'));
  reveal(list2);
  const card = list2.find('[href="https://site.test/works/dusk/"]').closest('.card');
  assert.equal(card.querySelector('.card-media').style.viewTransitionName, 'hero-media');
  assert.equal(card.querySelector('[data-vt-part]').style.viewTransitionName, 'hero-year');
  assert.equal(list2.find('[href="https://site.test/works/dawn/"]').closest('.card').querySelector('.card-media').style.viewTransitionName, '');
  assert.equal(list2.attributes.get('data-vt-direction'), 'back');
});

test('history traversal compares entry indexes; no transition leaves the page untouched', async () => {
  const page = await runScript({ href: 'https://site.test/works/dusk/', page: detail });
  page.context.navigation = { activation: { navigationType: 'traverse', from: { index: 4 }, entry: { index: 3 } } };
  page.listeners.pagereveal({ viewTransition: { finished: new Promise(() => {}) } });
  assert.equal(page.attributes.get('data-vt-direction'), 'back');
  assert.equal(page.rootStyle.get('--vt-x'), '50%', 'without a click the origin is the centre');

  const still = await runScript({ href: 'https://site.test/works/', page: detail });
  still.listeners.pagereveal({ viewTransition: null });
  assert.equal(still.attributes.get('data-vt-direction'), undefined, 'reduced motion or no support: nothing is set');
  assert.equal(still.find('[data-vt-hero-media]').style.viewTransitionName, '');
  assert.equal(still.find('[data-arrive]').style.viewTransitionName, '');

  const plain = await runScript({ href: 'https://site.test/works/dusk/', page: detail, transitionStyle: null });
  reveal(plain);
  assert.equal(plain.find('[data-arrive="2"]').style.viewTransitionName, '', 'arrival names only with a transition style');
});

test('a card\'s plain title is not a part: only a title marked at both ends travels', async () => {
  const left = await runScript({ href: 'https://site.test/works/', page: list });
  const link = left.find('[href="https://site.test/works/dawn/"]');
  left.listeners.click({ target: link, clientX: 1, clientY: 1 });
  swap(left, 'https://site.test/works/dawn/');
  assert.equal(link.closest('.card').querySelector('.card-title').style.viewTransitionName, '');
  assert.deepEqual(JSON.parse(left.storage.get('baseline:page-transition')).parts, ['media', 'year']);
});

test('a part name is a short lower-case word; anything else is never written into a name', async () => {
  const left = await runScript({ href: 'https://site.test/works/', page: (el) => [el('article', { class: 'card' }, [el('a', { href: 'https://site.test/works/x/' }), el('span', { 'data-vt-part': 'Year; color: red' }), el('span', { 'data-vt-part': '9lives' })])] });
  left.listeners.click({ target: left.find('a[href]'), clientX: 1, clientY: 1 });
  swap(left, 'https://site.test/works/x/');
  for (const span of left.find('.card').querySelectorAll('[data-vt-part]')) assert.equal(span.style.viewTransitionName, '');
});

test('MediaStage keeps words readable: below the picture on a narrow stage, on a token scrim on a wide one', () => {
  assert.match(stage, /container: media-stage \/ inline-size;/);
  assert.match(stage, /\.media-stage__layout \{\s*display: grid;\s*grid-template-areas: "picture" "words" "caption";/);
  assert.match(stage, /@container media-stage \(min-width: 40rem\)/);
  assert.match(stage, /\.media-stage\[data-words\]\[data-stage="screen"\] \.media-stage__picture \{ block-size: min\(52svh, 56rem\); \}/, 'the heading stays on the first screen of a phone');
  assert.match(stage, /--stage-scrim: var\(--surface-dark-bg, /);
  assert.match(stage, /--color-text: var\(--surface-dark-text, /);
  assert.match(stage, /loading=\{priority \? 'eager' : 'lazy'\}/);
  assert.match(stage, /fetchpriority=\{priority \? 'high' : undefined\}/);
  assert.match(stage, /@media \(forced-colors: active\)/);
});

test('IndexList rows are a real list with one stretched link, and the preview is decoration for fine pointers only', () => {
  assert.match(index, /<List \{\.\.\.attributes\} class:list=\{\['index-list', className\]\} role="list"/);
  assert.match(index, /<a class="clickable-parent" href=\{item\.href\}>\{item\.title\}<\/a>/);
  assert.match(index, /<span class="index-list__preview" aria-hidden="true" data-vt-media>/);
  assert.match(index, /<ResponsiveImage src=\{item\.image\} alt=""/);
  assert.match(index, /grid-template-columns: minmax\(var\(--index-lead-size, 3ch\), max-content\) minmax\(0, 1fr\) minmax\(0, 14rem\);/);
  assert.match(index, /inline-size: var\(--index-preview-size, 14rem\);/);
  assert.match(index, /@media \(hover: hover\) and \(pointer: fine\) \{\s*:where\(\.index-list__preview\) \{ display: block; \}/);
  assert.match(index, /:where\(\.index-list\[data-preview\] \.index-list__row:has\(\.index-list__preview\)\) \{\s*padding-inline-end: calc\(var\(--index-preview-size, 14rem\) \+ var\(--spacing-grid\)\);/);
  assert.doesNotMatch(index, /:where\(\.index-list__title\) \{[^}]*translate/, 'the title never moves under the pointer');
});

test('PhotoSet fits the photographs it is given, crops by design and moves a linked picture only for a fine pointer', () => {
  const set = read('src/components/PhotoSet.astro');
  assert.match(set, /const counts = \{ pair: \[2, 2\], trio: \[3, 3\], strip: \[3, 6\], tallSmall: \[2, 2\] \} as const;/);
  // Content changes: a count that does not suit the layout takes the arrangement that fits, and the build goes on.
  assert.doesNotMatch(set, /throw new Error\(`PhotoSet: layout "\$\{[a-z]+\}" takes/, 'a changed number of photographs never stops the build');
  assert.match(set, /throw new Error\(`PhotoSet: unknown layout/, 'a misspelt layout is still a build error');
  assert.match(set, /const items = given\.filter\(\(item\) => item && item\.image\);/, 'an item without a picture is left out');
  assert.match(set, /count >= range\[0\] && count <= range\[1\] \? wanted\s*: count <= 1 \? 'single'\s*: count === 2 \? 'pair'\s*: count === 3 \? 'trio'\s*: 'strip';/);
  assert.match(set, /Math\.ceil\(count \/ Math\.ceil\(count \/ 6\)\)/, 'a long strip wraps into rows of equal length');
  assert.match(set, /\{\(count > 0 \|\| hasWords\) && <div/, 'nothing is rendered for an empty set without words');
  assert.match(set, /import\.meta\.env\.DEV\) \{\s*console\.warn\(`PhotoSet: layout/, 'the mismatch is said once, while developing');
  assert.doesNotMatch(set, /:has\(\.photo-set__item:nth-of-type/, 'the strip takes its row length from the count, not from a selector per count');
  assert.match(set, /container: photo-set \/ inline-size;/);
  assert.match(set, /@container photo-set \(min-width: 40rem\)/);
  assert.match(set, /class="photo-set__frame" data-tone=\{toneValue\} data-audit-crop-ok/, 'audit:ui knows the frame crops on purpose');
  assert.match(set, /@media \(hover: hover\) and \(pointer: fine\) and \(prefers-reduced-motion: no-preference\)/);
  assert.match(set, /<figure class="photo-set__item"/);
  assert.doesNotMatch(set, /#[0-9a-f]{3,8}\b|\d+ms/i, 'colours and durations come from tokens');
});

test('a cross-document site ships no client-router code', () => {
  assert.match(shell, /const routerSupport = pageTransitions !== 'cross-document';/);
  assert.match(shell, /\{routerSupport && \(\s*<script is:inline>/);
  const core = shell.slice(shell.indexOf("const STORAGE_KEY = 'baseline:surface';"), shell.indexOf('{routerSupport && ('));
  for (const routerOnly of ['astro:before-preparation', 'astro:before-swap', 'astro:after-swap', 'warmPage', 'cleanupMorphNames']) assert.ok(!core.includes(routerOnly), routerOnly + ' is only in the router script');
  assert.match(core, /window\.__baseline_applySurface = applySurface;/);
  assert.doesNotMatch(shell, /^\s*import \{ swapFunctions \} from 'astro:transitions\/client';/m, 'the swap helpers are not a static import');
  assert.match(shell, /if \(document\.querySelector\('meta\[name="astro-view-transitions-enabled"\]'\)\) \{\s*import\('astro:transitions\/client'\)/);
});

test('the transition script is a classic inline script with no module syntax', () => {
  assert.doesNotMatch(scriptSource.slice(scriptSource.indexOf('return `')), /\bimport\b|\bexport\b/);
  assert.match(scriptSource, /if \(!\('onpagereveal' in window\)\) return;/);
});

test('the transition script guards UA visual transitions, skips slow fresh reveals, preserves BFCache reveals, and handles invalid URLs', async () => {
  // 1. Slow first cross-document reveal (> 1000ms) skips the view transition and absorbs skip rejections.
  const slow = await runScript({ href: 'https://site.test/works/dusk/', page: detail });
  slow.context.performance = { getEntriesByType: () => [{ startTime: 0, responseStart: 1500 }], now: () => 1500 };
  let skipped = 0;
  slow.listeners.pagereveal({
    viewTransition: {
      ready: Promise.reject(new Error('skipped')),
      finished: Promise.reject(new Error('skipped')),
      updateCallbackDone: Promise.reject(new Error('skipped')),
      skipTransition: () => { skipped++; },
    },
  });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(skipped, 1, 'slow fresh cross-document reveal skips transition');
  assert.equal(slow.attributes.get('data-vt-direction'), undefined);

  // 2. Subsequent BFCache reveal (after first reveal) is never skipped even when performance.now() > 1000.
  slow.listeners.pageshow({ persisted: true });
  let bfcacheSkipped = 0;
  slow.listeners.pagereveal({ viewTransition: { finished: new Promise(() => {}), skipTransition: () => { bfcacheSkipped++; } } });
  assert.equal(bfcacheSkipped, 0, 'BFCache restore reveal is never skipped by the MPA budget');
  assert.equal(slow.attributes.get('data-vt-direction'), 'forward');

  // 3. Fast first reveal (<= 1000ms) runs normally.
  const fast = await runScript({ href: 'https://site.test/works/dusk/', page: detail });
  fast.context.performance = { getEntriesByType: () => [{ startTime: 0, responseStart: 250 }], now: () => 250 };
  let fastSkipped = 0;
  fast.listeners.pagereveal({ viewTransition: { finished: new Promise(() => {}), skipTransition: () => { fastSkipped++; } } });
  assert.equal(fastSkipped, 0);
  assert.equal(fast.attributes.get('data-vt-direction'), 'forward');

  // 4. hasUAVisualTransition on popstate/pagereveal skips the scripted transition to prevent double animation.
  const swipe = await runScript({ href: 'https://site.test/works/dusk/', page: detail });
  let swipeSkipped = 0;
  swipe.listeners.popstate({ hasUAVisualTransition: true });
  swipe.listeners.pagereveal({ viewTransition: { finished: new Promise(() => {}), skipTransition: () => { swipeSkipped++; } } });
  assert.equal(swipeSkipped, 1, 'Safari swipe-back UA visual transition skips scripted transition');
  assert.equal(swipe.attributes.get('data-vt-direction'), undefined);

  const eventUa = await runScript({ href: 'https://site.test/works/dusk/', page: detail });
  let eventUaSkipped = 0;
  eventUa.listeners.pagereveal({ hasUAVisualTransition: true, viewTransition: { finished: new Promise(() => {}), skipTransition: () => { eventUaSkipped++; } } });
  assert.equal(eventUaSkipped, 1);

  // 5. Malformed URL in pageswap does not throw inside depth().
  const safe = await runScript({ href: 'https://site.test/works/', page: list });
  assert.doesNotThrow(() => {
    safe.listeners.pageswap({ viewTransition: {}, activation: { navigationType: 'push', entry: { url: 'http://[::1' } } });
  });
});

test('IndexList rows, single-entry editorial wrappers without .card, and data-vt-morphed lifecycle pair cleanly', async () => {
  const withAttrMutators = (node) => {
    node.setAttribute = (k, v) => { node.attrs[k] = String(v); };
    node.removeAttribute = (k) => { delete node.attrs[k]; };
    for (const child of node.children) withAttrMutators(child);
    return node;
  };

  const indexAndEditorial = (el) => [
    withAttrMutators(el('ul', { class: 'index-list' }, [
      el('li', { class: 'index-list__row' }, [
        el('span', { class: 'index-list__title', 'data-vt-title': '' }, [el('a', { href: 'https://site.test/works/dusk/' })]),
        el('span', { class: 'index-list__preview', 'data-vt-media': '' }),
      ]),
      el('li', { class: 'index-list__row' }, [
        el('span', { class: 'index-list__title' }, [el('a', { href: 'https://site.test/works/dawn/' })]),
        el('span', { class: 'index-list__preview', 'data-vt-media': '' }),
      ]),
    ])),
    withAttrMutators(el('section', { class: 'editorial-list' }, [
      el('article', {}, [
        el('figure', { 'data-vt-media': '' }),
        el('h2', { 'data-vt-title': '' }, [el('a', { href: 'https://site.test/works/solo/' })]),
      ]),
      el('article', {}, [
        el('figure', { 'data-vt-media': '' }),
        el('h2', { 'data-vt-title': '' }, [el('a', { href: 'https://site.test/works/duo/' })]),
      ]),
    ])),
  ];

  // 1. Clicking an IndexList row names its preview and opted-in title, leaving sibling rows unnamed.
  const indexPage = await runScript({ href: 'https://site.test/works/', page: indexAndEditorial });
  const rowLink = indexPage.find('[href="https://site.test/works/dusk/"]');
  indexPage.listeners.click({ target: rowLink, clientX: 120, clientY: 160 });
  swap(indexPage, 'https://site.test/works/dusk/');
  const pickedRow = rowLink.closest('.index-list__row');
  const otherRow = indexPage.find('[href="https://site.test/works/dawn/"]').closest('.index-list__row');
  assert.equal(pickedRow.querySelector('.index-list__preview').style.viewTransitionName, 'hero-media');
  assert.equal(pickedRow.querySelector('[data-vt-title]').style.viewTransitionName, 'hero-title');
  assert.equal(otherRow.querySelector('.index-list__preview').style.viewTransitionName, '');

  // 2. Clicking a single-entry editorial <article> without .card or [data-vt-card] pairs its parts without leaking to the outer section.
  const soloPage = await runScript({ href: 'https://site.test/works/', page: indexAndEditorial });
  const soloLink = soloPage.find('[href="https://site.test/works/solo/"]');
  soloPage.listeners.click({ target: soloLink, clientX: 80, clientY: 90 });
  swap(soloPage, 'https://site.test/works/solo/');
  const duoLink = soloPage.find('[href="https://site.test/works/duo/"]');
  assert.equal(soloLink.parent.parent.querySelector('[data-vt-media]').style.viewTransitionName, 'hero-media');
  assert.equal(soloLink.parent.style.viewTransitionName, 'hero-title');
  assert.equal(duoLink.parent.parent.querySelector('[data-vt-media]').style.viewTransitionName, '');

  // 3. Arriving page sets data-vt-morphed during pagereveal (shielding MotionHead opacity: 0) and removes it when finished.
  const arriving = await runScript({
    href: 'https://site.test/works/solo/',
    page: (el) => detail(el).map(withAttrMutators),
  });
  arriving.storage.set('baseline:page-transition', soloPage.storage.get('baseline:page-transition'));
  const finishReveal = reveal(arriving);
  assert.equal(arriving.find('[data-vt-hero-media]').hasAttribute('data-vt-morphed'), true);
  assert.equal(arriving.find('[data-vt-hero-title]').hasAttribute('data-vt-morphed'), true);
  await finishReveal();
  assert.equal(arriving.find('[data-vt-hero-media]').hasAttribute('data-vt-morphed'), false);
  assert.equal(arriving.find('[data-vt-hero-title]').hasAttribute('data-vt-morphed'), false);
});

test('WebKit detached entry.index === -1 traverse recovery, Firefox ViewTransition rejection silencing, and dynamic documentElement lookup work cleanly', async () => {
  // 1. WebKit 27.2 pageswap detached entry (entry.index === -1) on flat routes (/catalog/ <-> /foundry/) recovers both back and forward via navigation.entries().
  const flatBack = await runScript({ href: 'https://site.test/foundry/', page: detail });
  flatBack.context.navigation = {
    entries: () => [{ url: 'https://site.test/catalog/' }, { url: 'https://site.test/foundry/' }],
  };
  flatBack.listeners.pageswap({
    viewTransition: {
      ready: Promise.reject(new Error('InvalidStateError: Skipped ViewTransition')),
      finished: Promise.reject(new Error('InvalidStateError: Skipped ViewTransition')),
      updateCallbackDone: Promise.reject(new Error('InvalidStateError: Skipped ViewTransition')),
    },
    activation: {
      navigationType: 'traverse',
      from: { index: 1, url: 'https://site.test/foundry/' },
      entry: { index: -1, url: 'https://site.test/catalog/' },
    },
  });
  const backNote = JSON.parse(flatBack.storage.get('baseline:page-transition'));
  assert.equal(backNote.dir, 'back', 'WebKit detached entry.index === -1 recovers back direction from navigation.entries()');
  assert.equal(backNote.from, '/foundry', 'flat-route reverse morph records source path when recovered direction is back');

  const flatForward = await runScript({ href: 'https://site.test/catalog/', page: list });
  flatForward.context.navigation = {
    entries: () => [{ url: 'https://site.test/catalog/' }, { url: 'https://site.test/foundry/' }],
  };
  flatForward.listeners.pageswap({
    viewTransition: {},
    activation: {
      navigationType: 'traverse',
      from: { index: 0, url: 'https://site.test/catalog/' },
      entry: { index: -1, url: 'https://site.test/foundry/' },
    },
  });
  assert.equal(
    JSON.parse(flatForward.storage.get('baseline:page-transition')).dir,
    'forward',
    'WebKit detached entry.index === -1 never misclassifies history.forward() as back',
  );

  // 2. Firefox rejected viewTransition.finished during pagereveal still clears attributes and absorbs rejections, using live documentElement.
  const replacedAttrs = new Map([['data-transition-style', 'curtain']]);
  const replacedStyle = new Map();
  const arriving = await runScript({ href: 'https://site.test/foundry/', page: detail });
  arriving.context.document.documentElement = {
    setAttribute: (k, v) => replacedAttrs.set(k, v),
    removeAttribute: (k) => replacedAttrs.delete(k),
    getAttribute: (k) => replacedAttrs.get(k) ?? null,
    hasAttribute: (k) => replacedAttrs.has(k),
    style: { setProperty: (k, v) => replacedStyle.set(k, v), removeProperty: (k) => replacedStyle.delete(k) },
  };
  arriving.storage.set('baseline:page-transition', JSON.stringify({ to: '/foundry', dir: 'forward', parts: ['media'], from: '', x: 40, y: 60 }));
  let rejectFinished;
  const finished = new Promise((_res, rej) => { rejectFinished = rej; });
  arriving.listeners.pagereveal({
    viewTransition: {
      ready: Promise.reject(new Error('InvalidStateError: document hidden')),
      updateCallbackDone: Promise.reject(new Error('InvalidStateError: document hidden')),
      finished,
    },
  });
  assert.equal(replacedAttrs.get('data-vt-direction'), 'forward', 'getRoot() writes to live documentElement');
  rejectFinished(new Error('InvalidStateError: Skipped ViewTransition due to document being hidden'));
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(replacedAttrs.has('data-vt-direction'), false, '.then(clear, clear) cleans up even when finished rejects');
  assert.equal(replacedStyle.size, 0);
});

if (process.env.BASELINE_UI_BROWSER_TESTS === '1') {
  test('Multi-engine runtime (Chromium, Firefox, WebKit): .curtain-stack corner overlap + descendant sticky preservation & pageTransitionScript rejection safety', async () => {
    const fs = await import('node:fs');
    const pw = await import('@playwright/test');
    const { pageTransitionScript } = await import('../src/lib/page-transition-script.ts');
    const inlineTransitionJs = pageTransitionScript();

    let ranEngines = 0;
    for (const [engineName, engine] of [['chromium', pw.chromium], ['firefox', pw.firefox], ['webkit', pw.webkit]]) {
      if (!fs.existsSync(engine.executablePath())) continue;
      ranEngines += 1;
      const browser = await engine.launch();
      try {
        const page = await browser.newPage({ viewport: { width: 768, height: 800 } });
        const errors = [];
        page.on('pageerror', (err) => errors.push(`${engineName} pageerror: ${err.message}`));
        page.on('console', (msg) => {
          if (msg.type() === 'error') errors.push(`${engineName} console.error: ${msg.text()}`);
        });

        await page.setContent(`<!doctype html>
          <html data-transition-style="curtain">
            <head>
              <style>
                :root {
                  --spacing-2xs: 0.5rem;
                  --spacing-section: 4rem;
                  --z-layer-1: 1;
                  --z-layer-2: 2;
                  --shadow-lg: 0 12px 24px rgba(0,0,0,0.25);
                  --color-action: #4466aa;
                  --color-page: #111115;
                  --color-surface: #1b1b22;
                  --font-display: system-ui, sans-serif;
                  --duration-fast: 150ms;
                  --duration-base: 200ms;
                  --ease-smooth: ease;
                  --ease-exit: ease-in;
                  --z-raised: 1;
                  --radius-card: 12px;
                }
                body { margin: 0; background: #ff00ff; }
                ${css}
              </style>
              <script>${inlineTransitionJs}</script>
            </head>
            <body>
              <main>
                <section id="under" data-hero-stage style="min-height: 720px; background: #16161d;"></section>
                <section id="over" class="curtain-stack" style="background: #24221e;">
                  <div id="sticky-track" style="height: 1800px; position: relative;">
                    <div id="sticky-stage" style="position: sticky; top: 0; height: 600px; background: #2d2a24;">Stage</div>
                  </div>
                </section>
              </main>
            </body>
          </html>`);

        const res = await page.evaluate(async () => {
          const under = document.getElementById('under');
          const over = document.getElementById('over');
          const stage = document.getElementById('sticky-stage');
          const overStyle = getComputedStyle(over);
          const radiusPx = parseFloat(overStyle.borderStartStartRadius) || 0;
          const marginStartPx = parseFloat(overStyle.marginBlockStart) || 0;
          const underBottom = under.getBoundingClientRect().bottom;
          const overTop = over.getBoundingClientRect().top;
          const overlapPx = underBottom - overTop;

          // Scroll deep into #sticky-track inside .curtain-stack (overflow: clip) and verify sticky stage stays pinned at top = 0!
          const trackDocTop = document.getElementById('sticky-track').getBoundingClientRect().top + window.scrollY;
          window.scrollTo(0, Math.round(trackDocTop + 450));
          await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
          const stickyTopWhileScrolled = Math.round(stage.getBoundingClientRect().top);

          // Simulate Firefox hidden-document ViewTransition rejection + WebKit detached entry.index === -1 traverse event.
          window.dispatchEvent(
            Object.assign(new Event('pagereveal'), {
              viewTransition: {
                ready: Promise.reject(new DOMException('Skipped ViewTransition due to document being hidden', 'InvalidStateError')),
                updateCallbackDone: Promise.reject(new DOMException('Skipped ViewTransition', 'InvalidStateError')),
                finished: Promise.reject(new DOMException('Skipped ViewTransition', 'InvalidStateError')),
              },
            }),
          );
          await new Promise((r) => setTimeout(r, 40));
          const dirCleared = !document.documentElement.hasAttribute('data-vt-direction');

          return {
            radiusPx,
            marginStartPx,
            overlapPx,
            stickyTopWhileScrolled,
            dirCleared,
          };
        });

        assert.ok(res.overlapPx > res.radiusPx + 4, `${engineName}: --curtain-overlap (${res.overlapPx}px) exceeds --curtain-radius (${res.radiusPx}px) at 768px`);
        assert.ok(res.marginStartPx < -res.radiusPx, `${engineName}: negative margin-block-start (${res.marginStartPx}px) pulls curtain above radius arc`);
        assert.equal(res.stickyTopWhileScrolled, 0, `${engineName}: overflow: clip on .curtain-stack preserves descendant position: sticky`);
        assert.equal(res.dirCleared, true, `${engineName}: rejected ViewTransition still cleans up data-vt-direction`);
        assert.deepEqual(errors, [], `${engineName} produced unexpected runtime errors: ${errors.join('; ')}`);
      } finally {
        await browser.close();
      }
    }
    assert.ok(ranEngines >= 1, 'at least Chromium must execute multi-engine runtime checks');
  });
}
