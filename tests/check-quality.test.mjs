// Portable: argument, budget, scoring and reporting logic; the fixture-page browser run is opt-in
// (BASELINE_UI_BROWSER_TESTS=1, needs npx playwright install chromium).
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_LIMITS, IMPRESSION_SCRIPT_BUDGET_KB, IMPRESSION_WEBGL_SCRIPT_BUDGET_KB, resolveEffectiveBudget,
  SERP_TITLE_MAX_PX, SERP_DESCRIPTION_MAX_PX, parseArgs, parseBudget, normalRoute,
  limitsFor, largestShiftWindow, jsonLdTypes, crowdedTargets, weightIssues, initBudget, budgetIssues,
  advisoryCopyIssues, formatCopyOutlines, measureResponseSizes, summarizeTransferBytes,
  formatIssue, parseCopyRules, copyMatches, parseCopyTerms, glossaryIssues, jsonLdGraphIssues, metadataIssues, duplicateIssues,
  artifactTextIssues, serpPixelIssues, titleSuffixIssues, previewHostIssues, canonicalOgUrlIssues, hasNoindexMeta, runtimeGlitchMatches,
  runtimeGlitchIssues, isControlNamed, emptyControlIssues, headingOutlineIssues, shareImageIssues,
} from '../scripts/check-quality.mjs';

test('JSON-LD graphs: ids defined once, references resolved, no rating on the site\'s own organization', () => {
  const org = { '@type': 'Organization', '@id': 'https://example.test/#org', name: 'Example' };
  const page = { '@context': 'https://schema.org', '@type': 'WebPage', '@id': 'https://example.test/#page', publisher: { '@id': 'https://example.test/#org' } };
  assert.deepEqual(jsonLdGraphIssues([{ '@context': 'https://schema.org', '@graph': [org, page] }]), []);
  assert.deepEqual(jsonLdGraphIssues([page]), ['reference https://example.test/#org is not defined on the page']);
  assert.deepEqual(jsonLdGraphIssues([org, { ...org }]), ['https://example.test/#org is defined 2 times']);
  assert.deepEqual(jsonLdGraphIssues([{ '@type': 'Dentist', name: 'X', aggregateRating: { ratingValue: 5 } }]), [], 'not every LocalBusiness subtype is named; only the common business types are flagged');
  assert.deepEqual(jsonLdGraphIssues([{ '@type': ['ProfessionalService', 'LocalBusiness'], name: 'X', aggregateRating: { ratingValue: 5 } }]), ['self-serving aggregateRating on ProfessionalService/LocalBusiness']);
  assert.deepEqual(jsonLdGraphIssues([{ '@type': 'Product', name: 'X', review: { reviewRating: 5 } }]), [], 'reviews of a product are fine');
});

test('titles and descriptions are sized for search results; noindex pages need only a title', () => {
  const limits = { titleChars: 60, descriptionMinChars: 70, descriptionMaxChars: 160 };
  const ok = { route: '/', title: 'Home | Example', description: 'x'.repeat(100) };
  assert.deepEqual(metadataIssues(ok, limits), []);
  assert.deepEqual(metadataIssues({ ...ok, title: '' }, limits).map(i => [i.kind, i.value]), [['title', 'missing']]);
  assert.deepEqual(metadataIssues({ ...ok, title: 'x'.repeat(61) }, limits).map(i => [i.kind, i.value, i.limit]), [['title', 61, 60]]);
  assert.deepEqual(metadataIssues({ ...ok, description: 'Short.' }, limits).map(i => i.kind), ['description']);
  assert.deepEqual(metadataIssues({ ...ok, description: 'x'.repeat(161) }, limits).map(i => i.limit), [160]);
  assert.deepEqual(metadataIssues({ ...ok, description: '', noindex: true }, limits), []);
});

test('shareImageIssues falls back to loopback preview origin on DNS/404 for undeployed site URLs while keeping production strict', async () => {
  const makeResp = (status, contentType = 'image/jpeg', bytes = 1024) => ({
    ok: () => status >= 200 && status < 300,
    status: () => status,
    headers: () => ({ 'content-type': contentType }),
    body: async () => Buffer.alloc(bytes),
  });
  const calls = [];
  const localOkPage = {
    request: {
      get: async (url) => {
        calls.push(url);
        if (url.startsWith('https://undeployed.example')) throw new Error('getaddrinfo ENOTFOUND undeployed.example');
        if (url === 'http://127.0.0.1:4321/og-cover.jpg') return makeResp(200, 'image/jpeg', 4096);
        return makeResp(404, 'text/html', 12);
      },
    },
  };
  assert.deepEqual(await shareImageIssues(localOkPage, 'http://127.0.0.1:4321/', 'https://undeployed.example/og-cover.jpg'), []);
  assert.deepEqual(calls, ['https://undeployed.example/og-cover.jpg', 'http://127.0.0.1:4321/og-cover.jpg']);

  // Oversized local fallback still fails.
  const localBigPage = {
    request: {
      get: async (url) => {
        if (url.startsWith('https://undeployed.example')) throw new Error('ENOTFOUND');
        return makeResp(200, 'image/jpeg', 700 * 1024);
      },
    },
  };
  const bigIssues = await shareImageIssues(localBigPage, 'http://localhost:4321/', 'https://undeployed.example/huge.jpg');
  assert.equal(bigIssues.length, 1);
  assert.equal(bigIssues[0].kind, 'share-image');
  assert.equal(bigIssues[0].limit, 600);

  // Pre-deploy 404 on a live domain falls back to local preview when the new image exists locally.
  const preDeployPage = {
    request: {
      get: async (url) => {
        if (url === 'https://live.example/og-new.jpg') return makeResp(404, 'text/html', 10);
        if (url === 'http://127.0.0.1:4321/og-new.jpg') return makeResp(200, 'image/jpeg', 2048);
        return makeResp(404);
      },
    },
  };
  assert.deepEqual(await shareImageIssues(preDeployPage, 'http://127.0.0.1:4321/', 'https://live.example/og-new.jpg'), []);

  // Production non-loopback origin never falls back.
  const prodCalls = [];
  const prodPage = {
    request: {
      get: async (url) => {
        prodCalls.push(url);
        throw new Error('ENOTFOUND');
      },
    },
  };
  const prodIssues = await shareImageIssues(prodPage, 'https://live.example/', 'https://cdn.example/og.jpg');
  assert.equal(prodIssues[0].value, 'unreachable');
  assert.deepEqual(prodCalls, ['https://cdn.example/og.jpg']);
});

test('metadataIssues flags raw markdown in meta descriptions without false positives on benign punctuation', () => {
  const limits = { titleChars: 60, descriptionMinChars: 70, descriptionMaxChars: 160 };
  const clean = [
    'Rated #1 bakery in Geneva since 1998, baking fresh sourdough loaves every morning for local homes.',
    'Studio note [sic] covering acoustic treatment, lighting layout, and timber acoustics for small rooms.',
    'Clear pricing (CHF 120/hour) with zero surprise fees* and written estimates before work begins.',
  ];
  for (const description of clean) {
    assert.deepEqual(metadataIssues({ route: '/', title: 'Home', description }, limits), [], description);
  }
  const bold = metadataIssues({ route: '/', title: 'Home', description: 'Learn about **custom joinery** and solid oak tables crafted in our workshop for family dining rooms.' }, limits);
  assert.deepEqual(bold.map(i => [i.kind, i.value]), [['description-markdown', 'bold']]);
  const heading = metadataIssues({ route: '/h', title: 'Home', description: '# Welcome to our studio, specializing in architectural lighting and bespoke timber installations.' }, limits);
  assert.deepEqual(heading.map(i => [i.kind, i.value]), [['description-markdown', 'heading']]);
  const subheading = metadataIssues({ route: '/h2', title: 'Home', description: '## Architectural lighting and bespoke timber installations designed for public civic spaces.' }, limits);
  assert.deepEqual(subheading.map(i => [i.kind, i.value]), [['description-markdown', 'heading']]);
  const link = metadataIssues({ route: '/l', title: 'Home', description: 'Discover our workshop services and [book a visit](https://example.test/contact) with our team today.' }, limits);
  assert.deepEqual(link.map(i => [i.kind, i.value]), [['description-markdown', 'link']]);
  const relLink = metadataIssues({ route: '/rl', title: 'Home', description: 'Discover our workshop services and [view projects](/projects) crafted across Switzerland.' }, limits);
  assert.deepEqual(relLink.map(i => [i.kind, i.value]), [['description-markdown', 'link']]);
  const noindex = metadataIssues({ route: '/404', title: 'Missing', description: '**ignored** on noindex', noindex: true }, limits);
  assert.deepEqual(noindex, []);
});

test('the same title or description on two indexable routes is reported once with every route', () => {
  const m = (route, title, description, noindex = false) => ({ route, title, description, noindex });
  const issues = duplicateIssues([m('/', 'Home', 'Same words'), m('/about', 'About', 'Same words'), m('/contact', 'Contact', 'Same words'), m('/404', 'Home', 'Gone', true)]);
  assert.deepEqual(issues.map(i => [i.kind, i.value]), [['duplicate-description', '3 routes']]);
  assert.match(issues[0].detail, /^\/, \/about, \/contact: "Same words"$/);
});

test('arguments need an origin and routes, and refuse Git Bash path conversion', () => {
  assert.deepEqual(parseArgs(['--base', 'http://127.0.0.1:4321', '--routes', '/,/about']).routes, ['/', '/about']);
  assert.throws(() => parseArgs(['--routes', '/']), /--base must be an http\(s\) origin/);
  assert.throws(() => parseArgs(['--base', 'http://127.0.0.1:4321/about', '--routes', '/']), /--base must be an http\(s\) origin/);
  assert.throws(() => parseArgs(['--base', 'http://127.0.0.1:4321']), /Give --routes/);
  // --only names the kinds to report: the first-screen checks at Stage 5, before the rest of the page is ready.
  assert.deepEqual(parseArgs(['--base', 'http://127.0.0.1:4321', '--routes', '/', '--only', 'first-viewport-hidden, first-viewport-scroll-motion']).only, ['first-viewport-hidden', 'first-viewport-scroll-motion']);
  assert.throws(() => parseArgs(['--base', 'http://127.0.0.1:4321', '--routes', '/', '--only', 'First Screen']), /--only takes issue kinds/);
  assert.throws(() => parseArgs(['--base', 'http://127.0.0.1:4321', '--routes', '/', '--only', 'axe', '--init']), /run --init without it/);
  assert.deepEqual(parseArgs(['--base', 'http://127.0.0.1:4321', '--routes', 'C:/Program Files/Git/']).routes, ['/'], 'Git Bash rewrites are undone');
  assert.throws(() => parseArgs(['--base', 'http://127.0.0.1:4321', '--routes', 'D:/sites/page']), /MSYS_NO_PATHCONV/);
  assert.throws(() => parseArgs(['--base', 'http://127.0.0.1:4321', '--routes', '/', '--tabs', '-1']), /--tabs/);
  assert.equal(parseArgs(['--base', 'https://example.test', '--sitemap', '--init']).init, true);
  const compliance = parseArgs(['--base', 'https://example.test', '--routes', '/', '--compliance', '--allow-origin', 'https://beacon.example/js', '--allow-cookie', 'cf_clearance,sid']);
  assert.equal(compliance.compliance, true);
  assert.deepEqual(compliance.allowOrigins, ['https://beacon.example']);
  assert.deepEqual(compliance.allowCookies, ['cf_clearance', 'sid']);
  assert.throws(() => parseArgs(['--base', 'https://example.test', '--routes', '/', '--allow-origin', 'not-a-url']), /--allow-origin/);
  assert.throws(() => parseArgs(['--base', 'https://example.test', '--routes', '/', '--compliance', '--init']), /--compliance/);
});

test('a budget refuses unknown keys and bad values instead of falling back to a default', () => {
  const budget = parseBudget(JSON.stringify({
    _comment: 'ignored',
    limits: { htmlKB: 200, _note: 'comments are fine' },
    pages: { '/gallery/': { _why: 'photos are the page', imagesKB: 2400 } },
    jsonLd: { '/': ['Organization'] },
    islands: ['/search/'],
  }));
  assert.deepEqual(budget.limits, { htmlKB: 200 });
  assert.deepEqual(budget.pages, { '/gallery': { imagesKB: 2400 } });
  assert.deepEqual(budget.islands, ['/search']);
  assert.throws(() => parseBudget('{"limits":{"htmlKb":200}}'), /htmlKb is not a known limit/);
  assert.throws(() => parseBudget('{"limits":{"htmlKB":"200"}}'), /must be a non-negative number/);
  assert.throws(() => parseBudget('{"limit":{}}'), /unknown key "limit"/);
  assert.throws(() => parseBudget('{"pages":{"gallery":{}}}'), /must start with \//);
  assert.throws(() => parseBudget('{"jsonLd":{"/":"Organization"}}'), /list of type names/);
  assert.throws(() => parseBudget('not json', 'page-budget.json'), /page-budget.json is not valid JSON/);
});

test('copyTerms and glossary alias enforce one term per concept across languages', () => {
  const budget = parseBudget(JSON.stringify({
    glossary: {
      'sign in': ['log in', 'login'],
      'se connecter': ['connexion'],
    },
  }));
  assert.deepEqual(budget.copyTerms, {
    'sign in': ['log in', 'login'],
    'se connecter': ['connexion'],
  });
  assert.throws(() => parseBudget(JSON.stringify({ copyTerms: { a: ['b'] }, glossary: { c: ['d'] } })), /not both/);
  assert.throws(() => parseCopyTerms({ 'sign in': 'log in' }), /list of non-empty synonyms/);
  const hits = glossaryIssues('Please log in to check your login details, not blogging.', budget.copyTerms);
  assert.deepEqual(hits.map(h => [h.avoided, h.preferred, h.count]), [
    ['log in', 'sign in', 1],
    ['login', 'sign in', 1],
  ]);
  const issues = budgetIssues({
    route: '/account',
    copyText: 'Cliquez sur Connexion pour ouvrir votre compte.',
    copyLang: 'fr',
  }, budget);
  assert.ok(issues.some(i => i.kind === 'copy-glossary' && i.value.includes('se connecter')));
});

test('limits layer defaults, site limits and one route, with or without a trailing slash', () => {
  const budget = parseBudget(JSON.stringify({ limits: { htmlKB: 200 }, pages: { '/gallery': { imagesKB: 2400 } } }));
  assert.equal(normalRoute('/gallery/'), '/gallery');
  assert.equal(normalRoute('/'), '/');
  assert.equal(normalRoute('/a/?x=1#y'), '/a');
  assert.equal(limitsFor(budget, '/gallery/').imagesKB, 2400);
  assert.equal(limitsFor(budget, '/gallery/').htmlKB, 200);
  assert.equal(limitsFor(budget, '/about').imagesKB, DEFAULT_LIMITS.imagesKB);
  assert.deepEqual(limitsFor(null, '/'), { ...DEFAULT_LIMITS });
});

test('resolveEffectiveBudget raises scriptKB to 260 on impression and 300 with ogl while keeping 120 on editorial/task', () => {
  assert.equal(IMPRESSION_SCRIPT_BUDGET_KB, 260);
  assert.equal(IMPRESSION_WEBGL_SCRIPT_BUDGET_KB, 300);
  assert.equal(limitsFor(resolveEffectiveBudget(null, { tier: 'editorial', hasOgl: false }), '/').scriptKB, 120);
  assert.equal(limitsFor(resolveEffectiveBudget(null, { tier: 'task', hasOgl: true }), '/').scriptKB, 120);
  assert.equal(limitsFor(resolveEffectiveBudget(null, { tier: 'impression', hasOgl: false }), '/').scriptKB, 260);
  assert.equal(limitsFor(resolveEffectiveBudget(null, { tier: 'impression', hasOgl: true }), '/').scriptKB, 300);

  const legacy200 = parseBudget(JSON.stringify({ limits: { scriptKB: 200, htmlKB: 140 } }));
  const upgraded = resolveEffectiveBudget(legacy200, { tier: 'impression', hasOgl: false });
  assert.equal(limitsFor(upgraded, '/').scriptKB, 260);
  assert.equal(limitsFor(upgraded, '/').htmlKB, 140);
  assert.equal(limitsFor(resolveEffectiveBudget(upgraded, { tier: 'impression', hasOgl: true }), '/').scriptKB, 300);

  const legacy240 = parseBudget(JSON.stringify({ limits: { scriptKB: 240 } }));
  assert.equal(limitsFor(resolveEffectiveBudget(legacy240, { tier: 'impression', hasOgl: false }), '/').scriptKB, 260);

  const customTighter = parseBudget(JSON.stringify({ limits: { scriptKB: 180 } }));
  assert.equal(limitsFor(resolveEffectiveBudget(customTighter, { tier: 'impression', hasOgl: false }), '/').scriptKB, 180);

  const explicitHigher = parseBudget(JSON.stringify({ limits: { scriptKB: 320 } }));
  assert.equal(limitsFor(resolveEffectiveBudget(explicitHigher, { tier: 'impression', hasOgl: false }), '/').scriptKB, 320);
});

test('layout shift is the largest session window, ignoring shifts after input', () => {
  assert.equal(largestShiftWindow([]), 0);
  // Two bursts more than a second apart: the larger burst counts, not the total.
  assert.equal(largestShiftWindow([{ value: 0.03, startTime: 100 }, { value: 0.02, startTime: 400 }, { value: 0.04, startTime: 3000 }]), 0.05);
  // A window closes after five seconds even when shifts keep coming.
  const drip = Array.from({ length: 12 }, (_, i) => ({ value: 0.01, startTime: i * 900 }));
  assert.equal(largestShiftWindow(drip), 0.06);
  assert.equal(largestShiftWindow([{ value: 0.3, startTime: 10, hadRecentInput: true }, { value: 0.01, startTime: 20 }]), 0.01);
});

test('JSON-LD types are found in graphs, lists and nested objects', () => {
  const types = jsonLdTypes({ '@context': 'https://schema.org', '@graph': [{ '@type': 'WebPage', breadcrumb: { '@type': 'BreadcrumbList' } }, { '@type': ['Organization', 'https://schema.org/LocalBusiness'] }] });
  assert.deepEqual([...types].sort(), ['BreadcrumbList', 'LocalBusiness', 'Organization', 'WebPage']);
});

test('an undersized target fails only when its 24px circle reaches another target', () => {
  const box = (sig, x, y, width = 16, height = 16) => ({ sig, x, y, width, height });
  assert.deepEqual(crowdedTargets([box('a.big', 0, 0, 44, 44), box('a.far', 200, 0)]), []);
  assert.deepEqual(crowdedTargets([box('a.one', 0, 0), box('a.two', 18, 0)]).map(t => [t.sig, t.neighbour]), [['a.one', 'a.two'], ['a.two', 'a.one']]);
  // 16px icons 30px apart: circles centred 30px apart do not meet.
  assert.deepEqual(crowdedTargets([box('a.one', 0, 0), box('a.two', 30, 0)]), []);
  // A small target right beside a large one fails; the large one does not.
  assert.deepEqual(crowdedTargets([box('a.icon', 0, 0), box('a.button', 18, 0, 120, 44)]).map(t => t.sig), ['a.icon']);
  // A circle that only touches the neighbour (12px from the centre) passes.
  assert.deepEqual(crowdedTargets([box('a.icon', 0, 0), box('a.button', 20, 0, 120, 44)]), []);
});

test('weight issues name the measure, the value and the limit', () => {
  const m = { htmlKB: 160, inlineCssKB: 10, scriptKB: 20, imagesKB: 100, largestImage: { url: '/a.jpg', kb: 450 }, lcpImage: { url: '/a.jpg', kb: 450 }, fontPreloads: [{ url: '/f.ttf', kb: 200 }] };
  const kinds = weightIssues('/', m, DEFAULT_LIMITS).map(i => i.kind);
  assert.deepEqual(kinds, ['html-weight', 'image-weight', 'lcp-image-weight', 'font-preload-format', 'font-preload-weight']);
  assert.match(formatIssue({ kind: 'html-weight', route: '/', value: 160, limit: 150, detail: 'HTML document, decoded KB' }), /html-weight\s+\/ 160 > 150/);
  assert.match(formatIssue({ kind: 'target-size', route: '/', width: 390, value: 'a.x 16x16' }), /\/ @390 a\.x 16x16/);
});

test('firstScreenKB ceiling defaults to 1000 KB, flags first-screen-kb when exceeded, and preserves legacy budgets without firstScreenKB', () => {
  assert.equal(DEFAULT_LIMITS.firstScreenKB, 1000);
  const legacyBudget = parseBudget(JSON.stringify({ limits: { htmlKB: 180 } }));
  assert.equal(limitsFor(legacyBudget, '/').firstScreenKB, 1000);

  const over = weightIssues('/', { htmlKB: 20, inlineCssKB: 1, scriptKB: 10, imagesKB: 100, firstScreenKB: 1250, fontPreloads: [] }, limitsFor(legacyBudget, '/'));
  assert.deepEqual(over.map(i => [i.kind, i.value, i.limit]), [['first-screen-kb', 1250, 1000]]);

  // initBudget excludes firstScreenKB when synthetic measurements omit it, and derives it when present.
  const withoutFirstScreen = initBudget([{ route: '/', htmlKB: 10, inlineCssKB: 1, scriptKB: 1, imagesKB: 10, largestImage: null, lcpImage: null, fontPreloads: [] }]);
  assert.equal('firstScreenKB' in withoutFirstScreen.limits, false);
  const withFirstScreen = initBudget([{ route: '/', htmlKB: 10, inlineCssKB: 1, scriptKB: 1, imagesKB: 10, firstScreenKB: 900, largestImage: null, lcpImage: null, fontPreloads: [] }]);
  assert.equal(withFirstScreen.limits.firstScreenKB, 1150);
});

test('measureResponseSizes and summarizeTransferBytes split pre-scroll vs post-scroll bytes safely', async () => {
  const mkResp = (url, status, bytes, fail = false) => ({
    url: () => url,
    request: () => ({ resourceType: () => 'image' }),
    status: () => status,
    body: async () => {
      if (fail) throw new Error('Response body unavailable for 304/aborted');
      return Buffer.alloc(bytes);
    },
  });
  const preSizes = await measureResponseSizes([
    mkResp('http://127.0.0.1:4321/', 200, 10240),
    mkResp('http://127.0.0.1:4321/cached.js', 304, 0, true),
    mkResp('data:image/png;base64,AAAA', 200, 4096),
  ]);
  const postSizes = await measureResponseSizes([
    mkResp('http://127.0.0.1:4321/lazy.webp', 200, 51200),
    mkResp('http://127.0.0.1:4321/aborted.webp', 200, 0, true),
  ]);
  const split = summarizeTransferBytes(preSizes, postSizes);
  assert.equal(split.firstScreenKB, 10);
  assert.equal(split.scrolledKB, 50);
  assert.equal(split.totalTransferredKB, 60);
});

test('--copy-outline, --strict-claims, formatCopyOutlines, and pure advisoryCopyIssues work cleanly', () => {
  const outlineOpts = parseArgs(['--base', 'http://127.0.0.1:4321', '--routes', '/', '--copy-outline', '--only', 'copy-outline', '--strict-claims']);
  assert.equal(outlineOpts.copyOutline, true);
  assert.equal(outlineOpts.strictClaims, true);
  assert.deepEqual(outlineOpts.only, ['copy-outline']);

  const formatted = formatCopyOutlines([
    { route: '/', lang: 'en', headings: [{ level: 1, text: 'Home' }, { level: 2, text: 'Craft' }, { level: 3, text: 'Details' }] },
    { route: '/empty', lang: '', headings: [] },
  ]);
  assert.match(formatted, /Copy outline: \/ \(lang: en\)/);
  assert.match(formatted, /  - H1: Home/);
  assert.match(formatted, /    - H2: Craft/);
  assert.match(formatted, /      - H3: Details/);
  assert.match(formatted, /\(no headings\)/);

  const measurement = {
    route: '/',
    copyText: 'Rated #1 studio with zero downtime and 50% faster delivery.',
    copyLang: 'en',
    copyHeadings: [],
    jsonLdTypes: [],
  };
  const blocking = budgetIssues(measurement, null);
  assert.equal(blocking.some(i => i.kind === 'unverified-claim'), false);
  const advisories = advisoryCopyIssues(measurement, null);
  assert.ok(advisories.length >= 2);
  assert.ok(advisories.every(a => a.kind === 'unverified-claim' && a.advisory === true));
  assert.equal('advisories' in measurement, false, 'advisoryCopyIssues does not mutate measurement');
});

test('budget issues cover layout shift, islands and required JSON-LD types', () => {
  const m = { route: '/', title: 'Home', description: 'A description long enough for search results, about what this page offers.', htmlKB: 10, inlineCssKB: 1, scriptKB: 1, imagesKB: 0, largestImage: null, lcpImage: null, fontPreloads: [], islands: 2, jsonLdTypes: ['WebPage'], layoutShiftPhone: 0.08, layoutShiftDesktop: 0.01 };
  const budget = parseBudget(JSON.stringify({ jsonLd: { '/': ['WebPage', 'Organization'] } }));
  assert.deepEqual(budgetIssues(m, budget).map(i => [i.kind, i.width ?? null]), [['layout-shift', 390], ['island', null], ['json-ld', null]]);
  const allowed = parseBudget(JSON.stringify({ islands: ['/'], limits: { layoutShift: 0.1 } }));
  assert.deepEqual(budgetIssues(m, allowed), []);
});

test('copy rules are validated, matched case-insensitively by default and reported once per rule', () => {
  assert.deepEqual(parseCopyRules(undefined), []);
  assert.deepEqual(parseCopyRules([{ pattern: '\\bwe\\b', why: 'one person' }]), [{ pattern: '\\bwe\\b', flags: 'i', why: 'one person' }]);
  assert.throws(() => parseCopyRules({}), /copy must be a list/);
  assert.throws(() => parseCopyRules([{ why: 'x' }]), /copy\[0\] needs a pattern/);
  assert.throws(() => parseCopyRules([{ pattern: '(' }]), /not a regular expression/);
  assert.throws(() => parseCopyRules([{ pattern: 'x', flags: 'g' }]), /may only use i, m, s and u/);
  const rules = parseCopyRules([{ pattern: '\\bwe\\b', why: 'one person: say I' }, { pattern: 'world-class' }]);
  const found = copyMatches('Hello.\nWe build sites, and we answer fast.\nNothing else.', rules);
  assert.deepEqual(found.map(f => [f.match, f.count]), [['We', 2]]);
  assert.match(found[0].context, /We build sites/);
  const budget = parseBudget(JSON.stringify({ copy: [{ pattern: '\\bwe\\b', why: 'one person: say I' }] }));
  const issues = budgetIssues({ route: '/about', copyText: 'We build sites.', jsonLdTypes: [] }, budget);
  assert.deepEqual(issues.map(i => [i.kind, i.value]), [['copy-rule', '"We"']]);
  assert.match(issues[0].detail, /^one person: say I: …We build sites\.…$/);
  assert.deepEqual(budgetIssues({ route: '/', copyText: 'I build sites.', jsonLdTypes: [] }, budget), []);
});

test('copy tells are reported on the page language, unless the site allows the word or turns them off', () => {
  const page = { route: '/', copyText: 'Une table sur mesure, un écrin pour vos repas. Plongez dans le bois.', copyLang: 'fr', copyHeadings: [], jsonLdTypes: [] };
  assert.deepEqual(budgetIssues(page, null).map(i => [i.kind, i.value]), [['copy-tell', 'slop word "écrin"'], ['copy-tell', 'slop word "plongez"']]);
  assert.deepEqual(budgetIssues(page, parseBudget(JSON.stringify({ copyAllow: ['écrin', 'Plongez'] }))), []);
  assert.deepEqual(budgetIssues(page, parseBudget(JSON.stringify({ copyTells: false }))), []);
  assert.throws(() => parseBudget(JSON.stringify({ copyAllow: 'écrin' })), /copyAllow must be a list/);
  assert.throws(() => parseBudget(JSON.stringify({ copyTells: 'no' })), /copyTells must be true or false/);
  const written = initBudget([{ route: '/', htmlKB: 10, inlineCssKB: 1, scriptKB: 1, imageKB: 10, largestImageKB: 5, lcpImageKB: 5, fontPreloads: 0 }], { copyAllow: ['écrin'], copyTells: false });
  assert.deepEqual([written.copyAllow, written.copyTells], [['écrin'], false], '--init keeps the copy settings');
});

test('--init writes the median route plus 25%, and gives heavy routes their own entry', () => {
  const route = (r, htmlKB, imagesKB) => ({ route: r, htmlKB, inlineCssKB: 2, scriptKB: 30, imagesKB, largestImage: null, lcpImage: null, fontPreloads: [] });
  const written = initBudget([route('/', 180, 100), route('/about', 170, 120), route('/gallery', 175, 3000)], { jsonLd: { '/': ['Organization'] }, islands: ['/search'], copy: [{ pattern: 'x', flags: 'i', why: '' }] });
  assert.deepEqual(written.copy, [{ pattern: 'x', flags: 'i' }], 'existing copy rules are kept');
  assert.equal(written.limits.htmlKB, 220, 'median 175 plus 25% rounded up to 10');
  assert.equal(written.limits.imagesKB, DEFAULT_LIMITS.imagesKB, 'never below the default');
  assert.equal(written.pages['/gallery'].imagesKB, 3750);
  assert.match(written.pages['/gallery']._why, /imagesKB 3000/);
  assert.deepEqual(written.jsonLd, { '/': ['Organization'] }, 'existing jsonLd is kept');
  assert.deepEqual(written.islands, ['/search']);
  assert.doesNotThrow(() => parseBudget(JSON.stringify(written)), 'what --init writes is a valid budget');
});

test('artifactTextIssues flags unresolved template tokens and double-encoded HTML entities', () => {
  assert.deepEqual(artifactTextIssues({ route: '/', title: 'Example & Co', description: '50% savings on services & planning.', copyText: 'Plain text with & symbols.' }), []);
  const issues = artifactTextIssues({
    route: '/services',
    title: '%%title%% &#8217; Co',
    description: 'Overview for %sitename% &amp; partners.',
    copyText: 'Price {{post_meta key:price}} and repeated {{post_meta key:price}}.',
  });
  assert.deepEqual(
    issues.map(i => [i.kind, i.value, i.detail]),
    [
      ['template-token', '"%%title%%"', 'unresolved template token in title'],
      ['raw-entity', '"&#8217;"', 'double-encoded HTML entity in title'],
      ['template-token', '"%sitename%"', 'unresolved template token in description'],
      ['raw-entity', '"&amp;"', 'double-encoded HTML entity in description'],
      ['template-token', '"{{post_meta key:price}}"', 'unresolved template token in copy'],
    ],
  );
  const viaBudget = budgetIssues({ route: '/services', title: 'Services &amp; More', description: 'A'.repeat(80), copyText: 'Contact {{post_title}}', jsonLdTypes: [] }, { copyTells: false });
  assert.deepEqual(viaBudget.map(i => i.kind).sort(), ['raw-entity', 'template-token']);
});

test('serpPixelIssues measures title in 20px Arial and description in 14px Arial', () => {
  const seenFonts = [];
  const measure = (text, font) => {
    seenFonts.push(font);
    return font.startsWith('20px') ? text.length * 12 : text.length * 8;
  };
  assert.deepEqual(serpPixelIssues({ route: '/', title: 'Short Title', description: 'Short description.' }, measure), []);
  assert.deepEqual(seenFonts, ['20px Arial', '14px Arial']);
  const over = serpPixelIssues(
    { route: '/long', title: 'x'.repeat(51), description: 'y'.repeat(116) },
    measure,
  );
  assert.deepEqual(over.map(i => [i.kind, i.value, i.limit]), [
    ['title-pixels', 612, SERP_TITLE_MAX_PX],
    ['description-pixels', 928, SERP_DESCRIPTION_MAX_PX],
  ]);
  assert.deepEqual(
    serpPixelIssues({ route: '/hidden', title: 'x'.repeat(20), description: 'y'.repeat(200), noindex: true }, measure),
    [],
    'noindex pages skip description-pixels',
  );
});

test('titleSuffixIssues flags missing, different and doubled suffixes when most routes agree', () => {
  assert.deepEqual(titleSuffixIssues([
    { route: '/', title: 'Home | Atelier' },
    { route: '/about', title: 'About | Atelier' },
    { route: '/contact', title: 'Contact | Atelier' },
  ]), []);
  assert.deepEqual(titleSuffixIssues([
    { route: '/', title: 'Home — Studio' },
    { route: '/work', title: 'Work — Studio' },
    { route: '/journal', title: 'Journal — Studio' },
  ]), []);
  const issues = titleSuffixIssues([
    { route: '/', title: 'Home · Brand' },
    { route: '/about', title: 'About · Brand' },
    { route: '/services', title: 'Services · Brand' },
    { route: '/pricing', title: 'Pricing' },
    { route: '/faq', title: 'FAQ - Brand' },
    { route: '/team', title: 'Team · Brand · Brand' },
    { route: '/404', title: 'Not Found', noindex: true },
  ]);
  assert.deepEqual(issues.map(i => [i.route, i.value]), [
    ['/team', 'doubled suffix'],
    ['/pricing', 'missing suffix'],
    ['/faq', 'different suffix'],
  ]);
  assert.deepEqual(titleSuffixIssues([
    { route: '/', title: 'Alpha' },
    { route: '/b', title: 'Beta | Site' },
    { route: '/c', title: 'Gamma - Other' },
  ]), [], 'no dominant suffix when no majority agrees');
  assert.deepEqual(titleSuffixIssues([
    { route: '/about', title: 'About | Site | Site' },
  ]).map(i => [i.kind, i.value]), [['title-suffix', 'doubled suffix']]);
});

test('previewHostIssues flags workers.dev and pages.dev canonical or og:url links', () => {
  assert.deepEqual(previewHostIssues({ route: '/', canonical: 'https://example.com/', ogUrl: 'https://example.com/' }), []);
  assert.deepEqual(previewHostIssues({ route: '/', canonical: '/relative', ogUrl: '' }), []);
  assert.deepEqual(
    previewHostIssues({
      route: '/about',
      canonical: 'https://my-site.workers.dev/about',
      ogUrl: 'https://preview.my-site.pages.dev/about',
    }).map(i => [i.kind, i.value]),
    [
      ['canonical-preview-host', 'canonical -> my-site.workers.dev'],
      ['canonical-preview-host', 'og:url -> preview.my-site.pages.dev'],
    ],
  );
});

test('canonicalOgUrlIssues compares normalized canonical and og:url values', () => {
  assert.deepEqual(canonicalOgUrlIssues({ route: '/', canonical: 'https://Example.COM/about/', ogUrl: 'https://example.com/about/#top' }), []);
  assert.deepEqual(canonicalOgUrlIssues({ route: '/', canonical: 'https://example.com', ogUrl: 'https://example.com/' }), []);
  assert.deepEqual(canonicalOgUrlIssues({ route: '/', canonical: '', ogUrl: 'https://example.com/' }), []);
  assert.deepEqual(canonicalOgUrlIssues({ route: '/', canonical: 'https://example.com/', ogUrl: '' }), []);
  const slashMismatch = canonicalOgUrlIssues({ route: '/about', canonical: 'https://example.com/about/', ogUrl: 'https://example.com/about' });
  assert.deepEqual(slashMismatch.map(i => [i.kind, i.value]), [['og-url-mismatch', 'og:url != canonical']]);
  const hostMismatch = canonicalOgUrlIssues({ route: '/about', canonical: 'https://example.com/about/', ogUrl: 'https://other.example/about/' });
  assert.deepEqual(hostMismatch.map(i => [i.kind, i.value]), [['og-url-mismatch', 'og:url != canonical']]);
});

test('hasNoindexMeta inspects every robots meta tag instead of only the first', () => {
  assert.equal(hasNoindexMeta([]), false);
  assert.equal(hasNoindexMeta(['index, follow']), false);
  assert.equal(hasNoindexMeta(['index, follow', 'noindex, nofollow']), true);
  assert.equal(hasNoindexMeta(['NOINDEX']), true);
});

test('runtimeGlitchMatches and runtimeGlitchIssues catch JS glitches with Unicode word boundaries', () => {
  assert.deepEqual(runtimeGlitchMatches('A financial report cannot nullify Nancy or café_null or NaNcy.'), []);
  assert.deepEqual(
    runtimeGlitchMatches('Hello undefined, value is null, [object Object], price NaN!').map(m => m.token),
    ['undefined', 'null', '[object Object]', 'NaN'],
  );
  assert.deepEqual(runtimeGlitchMatches('item[object Object]end').map(m => m.token), ['[object Object]']);
  const issues = runtimeGlitchIssues({
    route: '/team',
    title: 'undefined | Team',
    text: 'Price: NaN CHF. Financial plan for Nancy.',
    attributes: [
      { where: 'meta[description]', value: 'About [object Object]' },
      { where: 'img.hero[alt]', value: 'Portrait of null' },
      { where: 'input#email[placeholder]', value: 'nullify@example.org' },
    ],
  });
  assert.deepEqual(issues.map(i => [i.kind, i.value]), [
    ['runtime-glitch', '"undefined" in title'],
    ['runtime-glitch', '"NaN" in text'],
    ['runtime-glitch', '"[object Object]" in meta[description]'],
    ['runtime-glitch', '"null" in img.hero[alt]'],
  ]);
});

test('emptyControlIssues flags links and buttons with no visible text or accessible name', () => {
  assert.equal(isControlNamed({ text: 'Read more' }), true);
  assert.equal(isControlNamed({ ariaLabel: 'Close dialog' }), true);
  assert.equal(isControlNamed({ labelledByTexts: ['', 'Menu'] }), true);
  assert.equal(isControlNamed({ title: 'Open settings' }), true);
  assert.equal(isControlNamed({ imgAlts: ['Company logo'] }), true);
  assert.equal(isControlNamed({ svgTitles: ['Search'] }), true);
  assert.equal(isControlNamed({ text: '   ', ariaLabel: '', labelledByTexts: ['  '], title: '', imgAlts: [''], svgTitles: [''] }), false);

  const issues = emptyControlIssues('/nav', [
    { sig: 'a.logo', tag: 'a', imgAlts: ['Home'] },
    { sig: 'button.icon', tag: 'button', text: '', ariaLabel: '', labelledByTexts: [], title: '', imgAlts: [], svgTitles: [] },
    { sig: 'a.empty', tag: 'a', text: '', labelledByTexts: [''] },
  ]);
  assert.deepEqual(issues.map(i => [i.kind, i.value]), [
    ['empty-control', 'button.icon'],
    ['empty-control', 'a.empty'],
  ]);
});

test('headingOutlineIssues flags empty headings and non-editorial skipped heading levels', () => {
  assert.deepEqual(headingOutlineIssues('/', [
    { level: 1, sig: 'h1', name: 'Home', visible: true, inEditorial: false },
    { level: 2, sig: 'h2', name: 'Brand logo', visible: true, inEditorial: false },
    { level: 3, sig: 'h3', name: 'Details', visible: true, inEditorial: false },
    { level: 2, sig: 'h2', name: 'Next', visible: true, inEditorial: false },
  ]), []);

  const issues = headingOutlineIssues('/installations/', [
    { level: 1, sig: 'h1', name: 'Installations', visible: true, inEditorial: false },
    { level: 2, sig: 'h2.empty', name: '   ', visible: true, inEditorial: false },
    { level: 2, sig: 'h2.hidden-empty', name: '', visible: false, inEditorial: false },
    { level: 3, sig: 'h3', name: 'Vault', visible: true, inEditorial: false },
  ]);
  assert.deepEqual(issues.map(i => [i.kind, i.value]), [
    ['empty-heading', 'h2.empty'],
    ['empty-heading', 'h2.hidden-empty'],
    ['heading-skip', 'h1 → h3 "Vault"'],
  ]);

  const editorialAndHidden = headingOutlineIssues('/post', [
    { level: 1, sig: 'h1', name: 'Post', visible: true, inEditorial: false },
    { level: 2, sig: 'h2.sr-hidden', name: 'Hidden label', visible: false, inEditorial: false },
    { level: 4, sig: 'h4', name: 'In body', visible: true, inEditorial: true },
    { level: 2, sig: 'h2', name: 'After body', visible: true, inEditorial: false },
  ]);
  assert.deepEqual(editorialAndHidden, [], 'editorial skips belong to content-heading-skip and hidden named headings do not skew outline');
});

if (process.env.BASELINE_UI_BROWSER_TESTS === '1') {
  test('a real browser run finds each defect class on a fixture site', { timeout: 300000 }, async () => {
    const { createServer } = await import('node:http');
    const { checkQuality } = await import('../scripts/check-quality.mjs');
    const fs = await import('node:fs');
    const os = await import('node:os');
    const path = await import('node:path');
    const big = 'x'.repeat(60 * 1024);
    const clean = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Clean</title>
      <meta name="description" content="A clean fixture page that passes every quality gate, with a description of a sensible length.">
      <meta property="og:image" content="/og.png">
      <style>body { margin: 0; font: 16px/1.5 sans-serif } a { display: inline-block; padding: 12px }</style>
      <script type="application/ld+json">{"@context":"https://schema.org","@type":"Organization","name":"Fixture"}</script>
      </head><body><main><h1>Clean</h1><p>Text with an <a href="/a">inline link</a> in it.</p><a href="/b">Big enough</a>
      <blockquote>We loved working with them.</blockquote><p data-copy-ignore>Our family, as we say.</p><code>we()</code>
      <div data-editorial-content><h2>Section</h2><h3>Detail</h3><img src="/og.png" alt="A described picture" width="1" height="1"><h2>Next</h2></div></main></body></html>`;
    const broken = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Broken</title>
      <style>/* ${big} */
        body { margin: 0; font: 16px/1.5 sans-serif }
        header { position: fixed; inset: 0 0 auto 0; height: 120px; background: #fff; z-index: 2 }
        .under { position: absolute; top: 40px; left: 20px }
        .fade { opacity: 0; transition: opacity 2s }
        .icons a { display: inline-block; width: 16px; height: 16px; background: #333 }
        .late { height: 300px; background: #ccc }
        .enter { height: 200px; background: #ddd; animation: tilt linear both; animation-timeline: view() }
        @keyframes tilt { from { rotate: -2deg; opacity: .4 } }
      </style>
      <script type="application/ld+json">{ not json }</script>
      </head><body><header>Sticky header</header><a class="under" href="/hidden">Under the header</a>
      <main style="padding-top: 140px"><div class="enter"></div><h1 class="fade">Hidden heading</h1><p>We build seamless websites.</p>
      <p>[[placeholder: opening hours]]</p><h1>A second heading</h1><button onclick="go()">Go</button>
      <a href="javascript:void(0)">Nowhere</a><form action="#"><button>Send</button></form><a href="mailto:hello@example.com">Mail</a>
      <div class="icons"><a href="/1" aria-label="One"></a><a href="/2" aria-label="Two"></a></div>
      <astro-island></astro-island><div id="slot"></div><p>Below</p><p style="height:2000px">Tall</p>
      <div data-editorial-content><h4>Skipped two levels</h4><figure><img src="/photo.png" alt=""><figcaption>Our team</figcaption></figure></div></main>
      <script>setTimeout(() => { const d = document.createElement('div'); d.className = 'late'; document.getElementById('slot').append(d); }, 300);</script>
      </body></html>`;
    // A 1×1 PNG share image for the clean page.
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
    const server = createServer((req, res) => {
      if (req.url === '/og.png') { res.writeHead(200, { 'content-type': 'image/png' }); res.end(png); return; }
      const html = req.url.startsWith('/broken') ? broken : clean;
      const headers = { 'content-type': 'text/html' };
      // Report-only: the broken page's inline script would be blocked, and nothing is.
      if (req.url === '/broken') headers['content-security-policy-report-only'] = "script-src 'self'";
      res.writeHead(['/', '/broken'].includes(req.url) ? 200 : 404, headers);
      res.end(html);
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    try {
      const base = `http://127.0.0.1:${server.address().port}`;
      const budgetFile = path.join(os.tmpdir(), `check-quality-budget-${process.pid}.json`);
      fs.writeFileSync(budgetFile, JSON.stringify({ copy: [{ pattern: '\\bwe\\b', why: 'one person: say I' }] }));
      const options = { ...parseArgs(['--base', base, '--routes', '/,/broken', '--tabs', '10']), budget: budgetFile };
      const { issues, measurements } = await checkQuality(options);
      const on = route => [...new Set(issues.filter(i => i.route === route).map(i => i.kind))].sort();
      assert.deepEqual(on('/'), [], 'the clean page passes');
      assert.deepEqual(on('/broken'), ['axe', 'content-heading-skip', 'content-image-no-alt', 'copy-rule', 'copy-tell', 'csp-violation', 'default-identity', 'description', 'first-viewport-hidden', 'first-viewport-scroll-motion', 'focus-obscured', 'form-no-destination', 'inline-css-weight', 'inline-handler', 'island', 'javascript-url', 'json-ld', 'layout-shift', 'multiple-h1', 'placeholder', 'share-image', 'target-size']);
      assert.ok(measurements.find(m => m.route === '/').jsonLdTypes.includes('Organization'));
      assert.ok(issues.some(i => i.kind === 'csp-violation' && /script-src-elem inline/.test(i.value) && /report-only/.test(i.detail)), 'report-only violations are reported');
      assert.ok(issues.some(i => i.kind === 'focus-obscured' && /Under the header/.test(i.value) && /header/.test(i.detail)));
    } finally { server.close(); }
  });

  test('browser run detects SERP pixels, title-suffix, preview hosts, runtime glitches, empty controls and notChecked', { timeout: 300000 }, async () => {
    const { createServer } = await import('node:http');
    const { checkQuality } = await import('../scripts/check-quality.mjs');
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
    const pageHtml = (title, desc, extraHead, body) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${title}</title>
      <meta name="description" content="${desc}">
      <meta property="og:image" content="/og.png">${extraHead}
      <style>body{margin:0;font:16px/1.5 sans-serif} a,button{display:inline-block;padding:12px}</style>
      </head><body><main>${body}</main></body></html>`;
    const wideDesc = 'Wide summary '.repeat(12).trim();
    const pages = {
      '/': pageHtml('Home | Studio', 'Home page fixture with a unique description that fits cleanly inside the search snippet limit.', '', '<h1>Home</h1><a href="/a"><svg><title>About</title></svg></a><button aria-labelledby="lbl"></button><span id="lbl">Menu</span>'),
      '/a': pageHtml('About | Studio', 'About page fixture with a unique description that fits cleanly inside the search snippet limit.', '', '<h1>About</h1><a href="/b"><img src="/og.png" alt="Next"></a>'),
      '/b': pageHtml('Work | Studio', 'Work page fixture with a unique description that fits cleanly inside the search snippet limit.', '', '<h1>Work</h1>'),
      '/glitches': pageHtml(
        'Wide Title That Exceeds Six Hundred Pixels In Twenty Pixel Arial | Studio | Studio',
        wideDesc,
        `<link rel="canonical" href="https://demo.workers.dev/glitches"><meta property="og:url" content="https://demo.pages.dev/glitches">`,
        '<h1>Glitches</h1><h2></h2><h4>Skipped heading</h4><p>Result is undefined and [object Object] for Nancy financial.</p><img src="/og.png" alt="Photo of null" width="1" height="1"><button class="bare"><svg aria-hidden="true"><path d="M0 0h10v10z"/></svg></button><a href="/empty"></a>',
      ),
    };
    const server = createServer((req, res) => {
      if (req.url === '/og.png') { res.writeHead(200, { 'content-type': 'image/png' }); res.end(png); return; }
      const html = pages[req.url];
      res.writeHead(html ? 200 : 404, { 'content-type': 'text/html' });
      res.end(html ?? 'Not found');
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    try {
      const base = `http://127.0.0.1:${server.address().port}`;
      const result = await checkQuality(parseArgs(['--base', base, '--routes', '/,/a,/b,/glitches', '--tabs', '5', '--no-axe']));
      const kindsOn = r => [...new Set(result.issues.filter(i => i.route === r).map(i => i.kind))].sort();
      assert.deepEqual(kindsOn('/'), []);
      assert.deepEqual(kindsOn('/a'), []);
      assert.deepEqual(kindsOn('/b'), []);
      for (const expected of ['canonical-preview-host', 'description-pixels', 'empty-control', 'empty-heading', 'heading-skip', 'runtime-glitch', 'title-pixels', 'title-suffix']) {
        assert.ok(kindsOn('/glitches').includes(expected), `expected ${expected} on /glitches, got ${kindsOn('/glitches')}`);
      }
      assert.ok(result.notChecked.some(n => n.check === 'axe' && /--no-axe/.test(n.reason)));
      const limited = await checkQuality(parseArgs(['--base', base, '--routes', '/', '--tabs', '0', '--only', 'title-pixels']));
      assert.ok(limited.notChecked.some(n => n.check === 'other-checks' && /--only/.test(n.reason)));
      assert.ok(limited.notChecked.some(n => n.check === 'focus-obscured' && /--tabs 0/.test(n.reason)));

      // --copy-outline and --only copy-outline + firstScreenKB/scrolledKB split + advisories vs --strict-claims
      const outlineRes = await checkQuality(parseArgs(['--base', base, '--routes', '/,/glitches', '--only', 'copy-outline']));
      assert.equal(outlineRes.issues.length, 0);
      assert.equal(outlineRes.outlines.length, 2);
      assert.deepEqual(outlineRes.outlines[0].headings, [{ level: 1, text: 'Home' }]);
      assert.deepEqual(outlineRes.outlines[1].headings, [{ level: 1, text: 'Glitches' }, { level: 4, text: 'Skipped heading' }]);
    } finally { server.close(); }
  });

  test('browser run splits pre-scroll vs post-scroll bytes and separates advisory unverified-claim unless --strict-claims', { timeout: 120000 }, async () => {
    const { createServer } = await import('node:http');
    const { checkQuality } = await import('../scripts/check-quality.mjs');
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
    const lazyPayload = Buffer.alloc(40 * 1024, 65);
    const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Split Test</title>
      <meta name="description" content="A clean page testing pre-scroll versus post-scroll decoded transfer weight and advisory claims.">
      <meta property="og:image" content="/og.png">
      <style>body{margin:0;font:16px/1.5 sans-serif}</style></head>
      <body><main><h1>Split test</h1><p>Rated #1 studio with zero downtime.</p><div style="height:2600px"></div>
      <img id="lazy" alt="Lazy plate" width="100" height="100"></main>
      <script>
        let loaded = false;
        addEventListener('scroll', () => {
          if (!loaded && scrollY > 400) { loaded = true; fetch('/lazy.bin').catch(() => {}); }
        });
      </script></body></html>`;
    const server = createServer((req, res) => {
      if (req.url === '/og.png') { res.writeHead(200, { 'content-type': 'image/png' }); res.end(png); return; }
      if (req.url === '/lazy.bin') { res.writeHead(200, { 'content-type': 'application/octet-stream' }); res.end(lazyPayload); return; }
      res.writeHead(200, { 'content-type': 'text/html' });
      res.end(html);
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    try {
      const base = `http://127.0.0.1:${server.address().port}`;
      const advisoryRun = await checkQuality(parseArgs(['--base', base, '--routes', '/', '--tabs', '0', '--no-axe', '--copy-outline']));
      const m = advisoryRun.measurements[0];
      assert.ok(m.firstScreenKB > 0 && m.firstScreenKB < 10, `expected small firstScreenKB, got ${m.firstScreenKB}`);
      assert.ok(m.scrolledKB >= 39, `expected lazy fetch in scrolledKB, got ${m.scrolledKB}`);
      assert.equal(Math.round((m.firstScreenKB + m.scrolledKB) * 10) / 10, m.totalTransferredKB);
      assert.equal(advisoryRun.issues.some(i => i.kind === 'unverified-claim'), false);
      assert.ok(advisoryRun.advisories.some(a => a.kind === 'unverified-claim'));
      assert.deepEqual(advisoryRun.outlines[0].headings, [{ level: 1, text: 'Split test' }]);

      const strictRun = await checkQuality(parseArgs(['--base', base, '--routes', '/', '--tabs', '0', '--no-axe', '--strict-claims']));
      assert.ok(strictRun.issues.some(i => i.kind === 'unverified-claim'));
      assert.equal(strictRun.advisories.length, 0);
    } finally { server.close(); }
  });
}

test('budgetIssues preserves heading levels from outlineHeadings so h3 entity titles are not false-flagged', () => {
  const issues = budgetIssues({
    route: '/',
    copyLang: 'en',
    copyText: 'Welcome to our clinic programme.',
    copyHeadings: ['St. Jude & Sons', 'Smith & Wesson (Geneva)'],
    outlineHeadings: [
      { level: 3, text: 'St. Jude & Sons' },
      { level: 3, text: 'Smith & Wesson (Geneva)' },
    ],
    copyControls: [],
  }, null);
  assert.equal(issues.some(i => i.kind === 'copy-tell' && i.value.includes('title-case-heading')), false);
});

test('resolveFirstViewportHidden grants opening settle window when html.motion-prep is active before data-motion-ready stamps', async () => {
  const { resolveFirstViewportHidden } = await import('../scripts/check-quality.mjs');
  let settledMs = 0;
  let callCount = 0;
  const fakePage = {
    evaluate(fn) {
      const src = String(fn);
      if (src.includes('motion-prep')) {
        // Simulate load-time race: motion-prep class is present while dataset.motionReady is not yet 'true'.
        return Promise.resolve(true);
      }
      callCount += 1;
      return Promise.resolve(callCount === 1 ? ['h1#hero'] : []);
    },
  };
  const res = await resolveFirstViewportHidden(fakePage, {
    settlePage: async (ms) => { settledMs = ms; },
    openingSettleMs: 1800,
  });
  assert.equal(res.settledOpening, true);
  assert.equal(settledMs, 1800);
  assert.deepEqual(res.hidden, []);
});
