import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  DEFAULT_PAGINATION_LABELS,
  buildPaginationModel,
  buildPaginationRange,
  formatPaginationLabel,
  resolvePaginationHref,
  resolvePaginationLabels,
  sanitizePaginationHref,
} from '../src/lib/pagination.ts';
import {
  DEFAULT_BREADCRUMBS_LABELS,
  buildBreadcrumbListGraph,
  normalizeBreadcrumbItems,
  resolveBreadcrumbsLabels,
  sanitizeBreadcrumbHref,
  serializeBreadcrumbJsonLd,
} from '../src/lib/breadcrumbs.ts';
import {
  astroStyleInputs,
  inspectAuthorCSS,
  inspectCssGuardrails,
  inspectMarkupGuardrails,
} from '../scripts/css-contracts.mjs';

/* ------------------------------------------------------------------ */
/* Pagination pure helpers                                            */
/* ------------------------------------------------------------------ */

test('resolvePaginationLabels merges overrides, nav shorthand, and inherits localized page label for currentPage', () => {
  assert.deepEqual(resolvePaginationLabels(), DEFAULT_PAGINATION_LABELS);

  const french = resolvePaginationLabels(
    {
      previous: 'Précédent',
      next: 'Suivant',
      page: 'Page {page} sur {total}',
      ellipsis: 'Autres pages',
    },
    'Pagination des articles',
  );
  assert.equal(french.nav, 'Pagination des articles');
  assert.equal(french.previous, 'Précédent');
  assert.equal(french.next, 'Suivant');
  assert.equal(french.page, 'Page {page} sur {total}');
  assert.equal(french.currentPage, 'Page {page} sur {total}', 'currentPage inherits localized page template');
  assert.equal(french.ellipsis, 'Autres pages');

  const explicit = resolvePaginationLabels(
    { nav: 'Archive nav', currentPage: 'Current page {page}' },
    'Ignored shorthand',
  );
  assert.equal(explicit.nav, 'Archive nav');
  assert.equal(explicit.currentPage, 'Current page {page}');

  // Whitespace-only overrides fall back cleanly
  const whitespace = resolvePaginationLabels({ nav: '   ', previous: '\t', next: '' }, '  ');
  assert.deepEqual(whitespace, DEFAULT_PAGINATION_LABELS);
});

test('formatPaginationLabel substitutes {page} and {total} tokens', () => {
  assert.equal(formatPaginationLabel('Page {page} of {total}', 3, 12), 'Page 3 of 12');
  assert.equal(formatPaginationLabel('{page}/{total} ({page})', 2, 5), '2/5 (2)');
  assert.equal(formatPaginationLabel('   ', 4, 10), 'Page 4');
});

test('sanitizePaginationHref accepts safe navigation URLs and rejects unsafe schemes', () => {
  assert.equal(sanitizePaginationHref('/posts/page/2/'), '/posts/page/2/');
  assert.equal(sanitizePaginationHref('?page=2'), '?page=2');
  assert.equal(sanitizePaginationHref('#page-2'), '#page-2');
  assert.equal(sanitizePaginationHref('https://example.test/posts?page=2'), 'https://example.test/posts?page=2');
  assert.equal(sanitizePaginationHref('http://example.test/p/2'), 'http://example.test/p/2');

  assert.equal(sanitizePaginationHref(''), undefined);
  assert.equal(sanitizePaginationHref('   '), undefined);
  assert.equal(sanitizePaginationHref('//evil.test/page/2'), undefined);
  assert.equal(sanitizePaginationHref('javascript:alert(1)'), undefined);
  assert.equal(sanitizePaginationHref('data:text/html,<script>alert(1)</script>'), undefined);
  assert.equal(sanitizePaginationHref('https://user:pass@example.test/page/2'), undefined);
  assert.equal(sanitizePaginationHref('/posts/2\nheader'), undefined);
  assert.equal(sanitizePaginationHref('/posts\\2'), undefined);
  assert.equal(sanitizePaginationHref(null), undefined);
});

test('resolvePaginationHref supports firstPageUrl, hrefForPage, pageUrls, and urlTemplate', () => {
  assert.equal(
    resolvePaginationHref(1, { firstPageUrl: '/posts/', urlTemplate: '/posts/page/{page}/' }),
    '/posts/',
  );
  assert.equal(
    resolvePaginationHref(3, { firstPageUrl: '/posts/', urlTemplate: '/posts/page/{page}/' }),
    '/posts/page/3/',
  );
  assert.equal(
    resolvePaginationHref(2, { hrefForPage: (p) => `?p=${p}` }),
    '?p=2',
  );
  assert.equal(
    resolvePaginationHref(2, { pageUrls: ['/a/', '/a/2/', '/a/3/'] }),
    '/a/2/',
  );
  assert.equal(resolvePaginationHref(0, { urlTemplate: '?page={page}' }), undefined);
  assert.equal(resolvePaginationHref(1.5, { urlTemplate: '?page={page}' }), undefined);
  assert.equal(
    resolvePaginationHref(2, { hrefForPage: () => 'javascript:void(0)' }),
    undefined,
  );
});

test('buildPaginationRange computes compact windows and never replaces a single page with ellipsis', () => {
  assert.deepEqual(buildPaginationRange(1, 0), []);
  assert.deepEqual(buildPaginationRange(1, 1), [1]);
  assert.deepEqual(buildPaginationRange(1, 5), [1, 2, 'end-ellipsis', 5]);
  assert.deepEqual(buildPaginationRange(3, 5), [1, 2, 3, 4, 5]);

  // Gap of exactly 1 missing page (1..3 -> 2, 5..7 -> 6) must fill the page instead of ellipsis
  assert.deepEqual(buildPaginationRange(4, 7, { siblingCount: 1, boundaryCount: 1 }), [1, 2, 3, 4, 5, 6, 7]);

  // Middle of a large archive: both start and end ellipses
  assert.deepEqual(buildPaginationRange(6, 12, { siblingCount: 1, boundaryCount: 1 }), [
    1,
    'start-ellipsis',
    5,
    6,
    7,
    'end-ellipsis',
    12,
  ]);

  // Wider siblingCount and boundaryCount
  assert.deepEqual(buildPaginationRange(7, 15, { siblingCount: 2, boundaryCount: 2 }), [
    1,
    2,
    'start-ellipsis',
    5,
    6,
    7,
    8,
    9,
    'end-ellipsis',
    14,
    15,
  ]);

  // boundaryCount = 0 shows only the sibling window
  assert.deepEqual(buildPaginationRange(5, 10, { siblingCount: 1, boundaryCount: 0 }), [4, 5, 6]);

  // Out-of-range currentPage clamps to [1, totalPages]
  assert.deepEqual(buildPaginationRange(-3, 4), [1, 2, 3, 4]);
  assert.deepEqual(buildPaginationRange(99, 4), [1, 2, 3, 4]);
});

test('buildPaginationModel disables boundary controls cleanly and handles hideSinglePage', () => {
  const firstPage = buildPaginationModel({
    currentPage: 1,
    totalPages: 5,
    urlTemplate: '?page={page}',
  });
  assert.equal(firstPage.shouldRender, true);
  assert.equal(firstPage.previous.disabled, true);
  assert.equal(firstPage.previous.href, undefined);
  assert.equal(firstPage.next.disabled, false);
  assert.equal(firstPage.next.href, '?page=2');
  const currentItem = firstPage.items.find((item) => item.type === 'page' && item.current);
  assert.deepEqual(currentItem, { type: 'page', page: 1, current: true, href: undefined });

  const lastPage = buildPaginationModel({
    currentPage: 5,
    totalPages: 5,
    urlTemplate: '?page={page}',
  });
  assert.equal(lastPage.previous.disabled, false);
  assert.equal(lastPage.previous.href, '?page=4');
  assert.equal(lastPage.next.disabled, true);
  assert.equal(lastPage.next.href, undefined);

  const singleHidden = buildPaginationModel({
    currentPage: 1,
    totalPages: 1,
    urlTemplate: '?page={page}',
  });
  assert.equal(singleHidden.shouldRender, false);

  const singleShown = buildPaginationModel({
    currentPage: 1,
    totalPages: 1,
    urlTemplate: '?page={page}',
    hideSinglePage: false,
  });
  assert.equal(singleShown.shouldRender, true);
  assert.equal(singleShown.previous.disabled, true);
  assert.equal(singleShown.next.disabled, true);

  // Missing URL disables the corresponding control without emitting a dead link
  const sparse = buildPaginationModel({
    currentPage: 2,
    totalPages: 3,
    pageUrls: ['/1/', '/2/', undefined],
  });
  assert.equal(sparse.previous.disabled, false);
  assert.equal(sparse.previous.href, '/1/');
  assert.equal(sparse.next.disabled, true);
  assert.equal(sparse.next.href, undefined);
});

/* ------------------------------------------------------------------ */
/* Breadcrumbs pure helpers                                           */
/* ------------------------------------------------------------------ */

test('resolveBreadcrumbsLabels merges overrides and nav shorthand', () => {
  assert.deepEqual(resolveBreadcrumbsLabels(), DEFAULT_BREADCRUMBS_LABELS);
  assert.deepEqual(resolveBreadcrumbsLabels(undefined, 'Fil d’Ariane'), { nav: 'Fil d’Ariane' });
  assert.deepEqual(resolveBreadcrumbsLabels({ nav: 'Navigation trail' }, 'Ignored'), { nav: 'Navigation trail' });
  assert.deepEqual(resolveBreadcrumbsLabels({ nav: '   ' }, ''), DEFAULT_BREADCRUMBS_LABELS);
});

test('sanitizeBreadcrumbHref accepts safe URLs and rejects unsafe schemes', () => {
  assert.equal(sanitizeBreadcrumbHref('/'), '/');
  assert.equal(sanitizeBreadcrumbHref('/articles/'), '/articles/');
  assert.equal(sanitizeBreadcrumbHref('?category=guides'), '?category=guides');
  assert.equal(sanitizeBreadcrumbHref('#top'), '#top');
  assert.equal(sanitizeBreadcrumbHref('https://example.test/docs/'), 'https://example.test/docs/');

  assert.equal(sanitizeBreadcrumbHref('javascript:alert(1)'), undefined);
  assert.equal(sanitizeBreadcrumbHref('//evil.test/path'), undefined);
  assert.equal(sanitizeBreadcrumbHref('https://user:pw@example.test/'), undefined);
  assert.equal(sanitizeBreadcrumbHref(''), undefined);
});

test('normalizeBreadcrumbItems trims, drops empty items, sanitizes hrefs, and marks at most one current item', () => {
  const normalized = normalizeBreadcrumbItems([
    { label: '  Home  ', href: '/' },
    { label: '   ', href: '/empty/' },
    { label: 'Articles', href: '/articles/' },
    { label: 'Wayfinding', href: 'javascript:alert(1)' },
  ]);

  assert.deepEqual(normalized, [
    { label: 'Home', href: '/', current: false },
    { label: 'Articles', href: '/articles/', current: false },
    { label: 'Wayfinding', href: undefined, current: true },
  ]);

  // Explicit current: true on an earlier item overrides default last-item marking
  const explicitCurrent = normalizeBreadcrumbItems([
    { label: 'Home', href: '/' },
    { label: 'Section', href: '/section/', current: true },
    { label: 'Detail', href: '/section/detail/' },
  ]);
  assert.deepEqual(
    explicitCurrent.map((c) => c.current),
    [false, true, false],
  );

  // Explicit current: false on the last item produces zero current items
  const noCurrent = normalizeBreadcrumbItems([
    { label: 'Home', href: '/' },
    { label: 'Archive', href: '/archive/', current: false },
  ]);
  assert.deepEqual(
    noCurrent.map((c) => c.current),
    [false, false],
  );

  assert.deepEqual(normalizeBreadcrumbItems([]), []);
});

test('buildBreadcrumbListGraph aligns with structured-data BreadcrumbList contract and serializeBreadcrumbJsonLd escapes XSS', () => {
  const graph = buildBreadcrumbListGraph(
    [
      { label: 'Home', href: '/' },
      { label: 'Articles', href: '/articles/' },
      { label: 'Wayfinding </script><script>alert(1)</script>', href: '/articles/wayfinding/' },
    ],
    { siteUrl: 'https://example.test' },
  );

  assert.deepEqual(graph, {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://example.test/' },
      { '@type': 'ListItem', position: 2, name: 'Articles', item: 'https://example.test/articles/' },
      {
        '@type': 'ListItem',
        position: 3,
        name: 'Wayfinding </script><script>alert(1)</script>',
        item: 'https://example.test/articles/wayfinding/',
      },
    ],
  });

  const serialized = serializeBreadcrumbJsonLd(graph);
  assert.ok(!serialized.includes('</script>'), 'Serialized JSON-LD must escape closing script tags');
  assert.ok(!serialized.includes('<'), 'Serialized JSON-LD must escape <');
  assert.ok(!serialized.includes('>'), 'Serialized JSON-LD must escape >');
  assert.deepEqual(JSON.parse(serialized), graph, 'Serialized JSON-LD must round-trip cleanly');

  // Final item without href uses currentUrl fallback when provided
  const withFallbackUrl = buildBreadcrumbListGraph(
    [
      { label: 'Home', href: '/' },
      { label: 'Current Page' },
    ],
    { siteUrl: 'https://example.test', currentUrl: '/current/' },
  );
  assert.equal(withFallbackUrl?.itemListElement[1].item, 'https://example.test/current/');

  // Final item without href or currentUrl omits `item` cleanly
  const withoutFinalUrl = buildBreadcrumbListGraph(
    [
      { label: 'Home', href: '/' },
      { label: 'Current Page' },
    ],
    { siteUrl: 'https://example.test' },
  );
  assert.equal('item' in withoutFinalUrl.itemListElement[1], false);

  // Refuses single-item trails, missing/invalid siteUrl, or missing ancestor href
  assert.equal(buildBreadcrumbListGraph([{ label: 'Home', href: '/' }], { siteUrl: 'https://example.test' }), undefined);
  assert.equal(
    buildBreadcrumbListGraph([{ label: 'Home', href: '/' }, { label: 'Posts', href: '/posts/' }], { siteUrl: 'javascript:alert(1)' }),
    undefined,
  );
  assert.equal(
    buildBreadcrumbListGraph([{ label: 'Home', href: '/' }, { label: 'Posts', href: '/posts/' }], { siteUrl: 'https://user:pass@example.test' }),
    undefined,
  );
  assert.equal(
    buildBreadcrumbListGraph([{ label: 'Home' }, { label: 'Posts', href: '/posts/' }], { siteUrl: 'https://example.test' }),
    undefined,
  );
});

/* ------------------------------------------------------------------ */
/* Component markup, zero-JS, and strict CSS guardrail contracts      */
/* ------------------------------------------------------------------ */

function astroTemplateBody(source) {
  if (!source.startsWith('---')) return source;
  const close = source.indexOf('\n---', 3);
  return close === -1 ? source : source.slice(close + 4);
}

test('Pagination.astro ships 0 KB client JS, semantic nav/ol markup, and zero strict CSS guardrail findings', () => {
  const source = readFileSync('src/components/Pagination.astro', 'utf8');
  const template = astroTemplateBody(source);

  // Strictly zero client scripts
  assert.equal(/<script\b/i.test(template), false, 'Pagination.astro must ship 0 KB client JavaScript');

  // Semantic accessibility & wayfinding contracts
  assert.ok(template.includes('<nav'), 'Must render semantic <nav>');
  assert.ok(template.includes('aria-label={resolvedLabels.nav}'), 'Must label <nav> via localized labels.nav');
  assert.ok(template.includes('<ol class="pagination__list" role="list">'), 'Must render <ol role="list">');
  assert.ok(template.includes('aria-current="page"'), 'Must mark current page with aria-current="page"');
  assert.ok(template.includes('rel="prev"'), 'Must set rel="prev" on previous link');
  assert.ok(template.includes('rel="next"'), 'Must set rel="next" on next link');
  assert.ok(!template.includes('href="#"'), 'Must never emit dead <a href="#"> links');
  assert.ok(template.includes('{...rest}'), 'Must forward extensible attributes onto <nav>');

  // Strict CSS and markup guardrails: zero findings
  const styleInputs = astroStyleInputs(source, 'src/components/Pagination.astro');
  assert.equal(styleInputs.length, 1);
  assert.deepEqual(inspectAuthorCSS(styleInputs[0].css, styleInputs[0]), []);
  assert.deepEqual(inspectCssGuardrails(styleInputs[0].css, styleInputs[0]), []);
  assert.deepEqual(inspectMarkupGuardrails(source, 'src/components/Pagination.astro'), []);

  const css = styleInputs[0].css;
  assert.ok(css.includes('@layer components'), 'CSS must live in @layer components');
  assert.ok(css.includes(':where(.pagination)'), 'Styles must use zero-specificity :where()');
  assert.ok(css.includes(':dir(rtl)'), 'Directional icons must adapt in RTL');
  assert.ok(css.includes('@media (hover: hover)'), 'Hover styles must be gated on hover: hover');
  assert.ok(css.includes('@media (prefers-reduced-motion: no-preference)'), 'Transitions must respect reduced motion');
  assert.ok(css.includes('@media (forced-colors: active)'), 'Must include forced-colors support');
  assert.ok(css.includes('margin: 0;'), 'Parent owns vertical rhythm');
});

test('Breadcrumbs.astro ships 0 KB client JS, semantic nav/ol markup, opt-in JSON-LD, and zero strict CSS guardrail findings', () => {
  const source = readFileSync('src/components/Breadcrumbs.astro', 'utf8');
  const template = astroTemplateBody(source);

  // Only non-executable application/ld+json script allowed; zero executable client scripts
  const scripts = [...template.matchAll(/<script\b([^>]*)>/gi)];
  assert.equal(scripts.length, 1, 'Only the opt-in JSON-LD script block may exist');
  assert.ok(scripts[0][1].includes('type="application/ld+json"'), 'Script tag must be non-executable application/ld+json');

  // Semantic accessibility & wayfinding contracts
  assert.ok(template.includes('<nav'), 'Must render semantic <nav>');
  assert.ok(template.includes('aria-label={resolvedLabels.nav}'), 'Must label <nav> via localized labels.nav');
  assert.ok(template.includes('<ol class="breadcrumbs__list" role="list">'), 'Must render <ol role="list">');
  assert.ok(template.includes('aria-current="page"'), 'Must mark current crumb with aria-current="page"');
  assert.ok(template.includes('aria-hidden="true"'), 'Must hide separators from assistive technology');
  assert.ok(source.includes('linkCurrent = false'), 'Current crumb must default to plain text');
  assert.ok(source.includes('structuredData = false'), 'JSON-LD emission must be opt-in by default');
  assert.ok(template.includes('{...rest}'), 'Must forward extensible attributes onto <nav>');

  // Strict CSS and markup guardrails: zero findings
  const styleInputs = astroStyleInputs(source, 'src/components/Breadcrumbs.astro');
  assert.equal(styleInputs.length, 1);
  assert.deepEqual(inspectAuthorCSS(styleInputs[0].css, styleInputs[0]), []);
  assert.deepEqual(inspectCssGuardrails(styleInputs[0].css, styleInputs[0]), []);
  assert.deepEqual(inspectMarkupGuardrails(source, 'src/components/Breadcrumbs.astro'), []);

  const css = styleInputs[0].css;
  assert.ok(css.includes('@layer components'), 'CSS must live in @layer components');
  assert.ok(css.includes(':where(.breadcrumbs)'), 'Styles must use zero-specificity :where()');
  assert.ok(css.includes(':dir(rtl)'), 'Directional chevron separator must adapt in RTL');
  assert.ok(css.includes('@media (hover: hover)'), 'Hover styles must be gated on hover: hover');
  assert.ok(css.includes('@media (prefers-reduced-motion: no-preference)'), 'Transitions must respect reduced motion');
  assert.ok(css.includes('@media (forced-colors: active)'), 'Must include forced-colors support');
  assert.ok(css.includes('margin: 0;'), 'Parent owns vertical rhythm');
});

test('capability-routing.md documents the Tier 3 out-of-scope boundary for complex ARIA state machines', () => {
  const content = readFileSync('.agents/skills/site-art-direction/references/capability-routing.md', 'utf8');
  assert.ok(/combobox/i.test(content), 'Must mention combobox');
  assert.ok(/date-range/i.test(content), 'Must mention date-range pickers');
  assert.ok(/drag-and-drop/i.test(content), 'Must mention drag-and-drop / sortable lists / treeviews');
  assert.ok(/data grids/i.test(content), 'Must mention complex interactive data grids');
  assert.ok(content.includes('Zag.js') && content.includes('Ark UI') && content.includes('React Aria'), 'Must name headless accessible library routes');
  assert.ok(content.includes('@cloudflare/kumo'), 'Must name @cloudflare/kumo for EmDash admin UI');
});
