import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  USAGE,
  analyzeSiteGraph,
  checkLive,
  expectationFailures,
  pageIndexable,
  parseLiveArguments,
  parseRobots,
  robotsDisallowsAll,
} from '../scripts/check-live.mjs';

test('analyzeSiteGraph computes BFS click depth, orphans and missing sitemap pages without network', () => {
  const base = 'https://site.example';
  const pages = [
    { url: `${base}/`, indexable: true },
    { url: `${base}/d1/`, indexable: true },
    { url: `${base}/d2/`, indexable: true },
    { url: `${base}/d3/`, indexable: true },
    { url: `${base}/d4/`, indexable: true },
    { url: `${base}/noindex/`, indexable: false },
    { url: `${base}/unlisted/`, indexable: true },
    { url: `${base}/orphan/`, indexable: true },
  ];
  const links = [
    { from: `${base}/`, to: `${base}/d1/` },
    { from: `${base}/d1/`, to: `${base}/d2/` },
    { from: `${base}/d2/`, to: `${base}/d3/` },
    { from: `${base}/d3/`, to: `${base}/d4/` },
    { from: `${base}/d4/`, to: `${base}/noindex/` },
    { from: `${base}/`, to: `${base}/unlisted/` },
  ];
  const sitemapUrls = [
    `${base}/`,
    `${base}/d1/`,
    `${base}/d2/`,
    `${base}/d3/`,
    `${base}/d4/`,
    `${base}/orphan/`,
  ];

  const { findings, depth } = analyzeSiteGraph({ home: `${base}/`, pages, links, sitemapUrls });
  assert.equal(depth.get(`${base}/`), 0);
  assert.equal(depth.get(`${base}/d3/`), 3);
  assert.equal(depth.get(`${base}/d4/`), 4);

  // Depth 3 produces no deep-page finding; depth 4 does; non-indexable deep page is skipped.
  assert.deepEqual(
    findings.filter(f => f.type === 'deep-page'),
    [{ type: 'deep-page', url: `${base}/d4/`, depth: 4 }],
  );
  assert.deepEqual(
    findings.filter(f => f.type === 'orphan-page'),
    [{ type: 'orphan-page', url: `${base}/orphan/` }],
  );
  // Non-indexable /noindex/ is excluded from sitemap-missing.
  assert.deepEqual(
    findings.filter(f => f.type === 'sitemap-missing'),
    [{ type: 'sitemap-missing', url: `${base}/unlisted/` }],
  );

  // Incomplete crawls skip deep-page and orphan-page because uncrawled pages may link to them.
  const partial = analyzeSiteGraph({ home: `${base}/`, pages, links, sitemapUrls, complete: false });
  assert.deepEqual(partial.findings, [{ type: 'sitemap-missing', url: `${base}/unlisted/` }]);
});

test('analyzeSiteGraph resolves redirect targets for inbound link and sitemap checks', () => {
  const base = 'https://site.example';
  const { findings } = analyzeSiteGraph({
    pages: [
      { url: `${base}/`, indexable: true },
      { url: `${base}/new/`, indexable: true },
    ],
    links: [{ from: `${base}/`, to: `${base}/old` }],
    sitemapUrls: [`${base}/`, `${base}/old`],
    redirects: new Map([[`${base}/old`, `${base}/new/`]]),
  });
  assert.deepEqual(findings, []);
});

test('pageIndexable checks meta robots, X-Robots-Tag header and canonical target', () => {
  assert.equal(pageIndexable('https://site.example/a/', '<link rel="canonical" href="https://prod.example/a/">', {}), true);
  assert.equal(pageIndexable('https://site.example/a/', '<meta name="robots" content="noindex, follow">', {}), false);
  assert.equal(pageIndexable('https://site.example/a/', '<p>ok</p>', { 'X-Robots-Tag': 'noindex' }), false);
  assert.equal(pageIndexable('https://site.example/a/', '<link rel="canonical" href="https://site.example/b/">', {}), false);
});

test('robotsDisallowsAll parses RFC 9309 groups and warns only on User-agent: * root disallows', () => {
  assert.equal(robotsDisallowsAll('User-agent: *\nDisallow: /\n'), true);
  assert.equal(robotsDisallowsAll('User-agent: *\nDisallow: /*\n'), true);
  assert.equal(robotsDisallowsAll('User-agent: Bot\nUser-agent: *\nDisallow: /\n'), true);
  assert.equal(parseRobots('User-agent: *\nDisallow: /admin\n').length, 1);
  // Negative cases: /admin, empty Disallow, specific bot only, or explicit Allow: /.
  assert.equal(robotsDisallowsAll('User-agent: *\nDisallow: /admin\n'), false);
  assert.equal(robotsDisallowsAll('User-agent: *\nDisallow:\n'), false);
  assert.equal(robotsDisallowsAll('User-agent: BadBot\nDisallow: /\n'), false);
  assert.equal(robotsDisallowsAll('User-agent: *\nDisallow: /\nAllow: /\n'), false);
});

test('checkLive --links uses manual redirects, detects internal-redirect-link once, and checks site graph', async () => {
  const fetches = [];
  const site = {
    '/sitemap.xml': {
      status: 200,
      body: '<urlset>'
        + '<url><loc>https://staging.example/</loc></url>'
        + '<url><loc>https://staging.example/d1/</loc></url>'
        + '<url><loc>https://staging.example/d2/</loc></url>'
        + '<url><loc>https://staging.example/d3/</loc></url>'
        + '<url><loc>https://staging.example/d4/</loc></url>'
        + '<url><loc>https://staging.example/new/</loc></url>'
        + '<url><loc>https://staging.example/orphan/</loc></url>'
        + '</urlset>',
    },
    '/': { status: 200, body: '<a href="/d1/">D1</a><a href="/old">Old</a><a href="/old">Old again</a><a href="/unlisted/">Unlisted</a>' },
    '/d1/': { status: 200, body: '<a href="/d2/">D2</a>' },
    '/d2/': { status: 200, body: '<a href="/d3/">D3</a>' },
    '/d3/': { status: 200, body: '<a href="/d4/">D4</a>' },
    '/d4/': { status: 200, body: '<a href="/noindex/">Noindex</a>' },
    '/noindex/': { status: 200, body: '<meta name="robots" content="noindex">' },
    '/unlisted/': { status: 200, body: '<p>Missing from sitemap</p>' },
    '/old': { status: 301, location: '/new/' },
    '/new/': { status: 200, body: '<p>New</p>' },
    '/orphan/': { status: 200, body: '<p>Orphan</p>' },
    '/llms.txt': { status: 200, body: '' },
    '/robots.txt': { status: 200, body: 'User-agent: *\nDisallow: /admin\n' },
  };
  const fetcher = async (url, opts = {}) => {
    const pathname = new URL(url).pathname;
    fetches.push({ pathname, redirect: opts.redirect ?? 'manual' });
    return site[pathname] ?? { status: 404, body: '' };
  };

  const report = await checkLive({ origin: 'https://staging.example', links: true }, fetcher);
  assert.equal(report.ok, true, 'warnings alone do not fail without --strict-seo');
  assert.equal(fetches.filter(f => f.pathname === '/old').length, 1, 'redirecting internal link is fetched only once');
  assert.equal(fetches.find(f => f.pathname === '/old').redirect, 'manual', 'internal link is fetched with redirect: manual');

  assert.deepEqual(
    report.findings.map(f => [f.type, f.url ?? f.from, f.href ?? f.depth ?? null]),
    [
      ['internal-redirect-link', 'https://staging.example/', '/old'],
      ['orphan-page', 'https://staging.example/orphan/', null],
      ['deep-page', 'https://staging.example/d4/', 4],
      ['sitemap-missing', 'https://staging.example/unlisted/', null],
    ],
  );
  assert.equal(report.findings.some(f => f.type === 'robots-disallow-all'), false, 'Disallow: /admin does not warn');
  assert.equal(report.findings.some(f => f.url?.endsWith('/d3/')), false, 'depth 3 produces no deep-page finding');
  assert.equal(report.findings.some(f => f.url?.endsWith('/noindex/')), false, 'noindex page is excluded');

  const strict = await checkLive({ origin: 'https://staging.example', links: true, strictSeo: true }, fetcher);
  assert.equal(strict.ok, false);
});

test('checkLive warns robots-disallow-all and fails broken redirect target in --links mode', async () => {
  const site = {
    '/sitemap.xml': { status: 200, body: '<urlset><url><loc>https://staging.example/</loc></url></urlset>' },
    '/': { status: 200, body: '<a href="/gone-soon">Link</a>' },
    '/gone-soon': { status: 302, location: '/missing-target/' },
    '/llms.txt': { status: 200, body: '' },
    '/robots.txt': { status: 200, body: 'User-agent: *\nDisallow: /\n' },
  };
  const fetcher = async url => site[new URL(url).pathname] ?? { status: 404, body: '' };
  const report = await checkLive({ origin: 'https://staging.example', links: true }, fetcher);
  assert.equal(report.ok, false);
  assert.ok(report.findings.some(f => f.type === 'internal-redirect-link' && f.href === '/gone-soon' && f.location === '/missing-target/'));
  assert.ok(report.failures.some(f => f.includes('/gone-soon') && f.includes('404')));
  assert.ok(report.findings.some(f => f.type === 'robots-disallow-all'));
  assert.ok(report.warnings.some(w => w.includes('robots-disallow-all')));
});

test('expectationFailures and checkLive validate repeatable --expect-text and --expect-header', async () => {
  const parsed = parseLiveArguments([
    '--origin', 'https://staging.example/fr/',
    '--expect-text', 'build-42',
    '--expect-text=Bienvenue',
    '--expect-header', 'x-build: 42',
    '--expect-header=x-env:prod',
    '--json',
  ]);
  assert.equal(parsed.origin, 'https://staging.example/fr/');
  assert.deepEqual(parsed.expectText, ['build-42', 'Bienvenue']);
  assert.deepEqual(parsed.expectHeaders, [
    { name: 'x-build', value: '42' },
    { name: 'x-env', value: 'prod' },
  ]);
  assert.equal(parsed.json, true);
  assert.throws(() => parseLiveArguments(['--origin', 'https://e.com', '--expect-header', 'badheader']), /name:value/);

  assert.deepEqual(
    expectationFailures(
      { body: 'Hello build-42', headers: { 'X-Build': 'v42-sha' } },
      { texts: ['build-42'], headers: [{ name: 'x-build', value: 'v42' }] },
      'https://staging.example/',
    ),
    [],
  );

  const site = {
    '/sitemap.xml': { status: 200, body: '<urlset><url><loc>https://staging.example/</loc></url></urlset>' },
    '/': { status: 200, body: '<p>Home</p>', headers: {} },
    '/fr/': { status: 200, body: '<p>Bienvenue build-42</p>', headers: { 'X-Build': '42', 'X-Env': 'staging' } },
    '/robots.txt': { status: 200, body: '' },
  };
  const fetcher = async url => site[new URL(url).pathname] ?? { status: 404, body: '', headers: {} };

  const pass = await checkLive({
    origin: 'https://staging.example/fr/',
    expectText: ['Bienvenue', 'build-42'],
    expectHeaders: ['x-build:42'],
  }, fetcher);
  assert.equal(pass.ok, true);

  const fail = await checkLive({
    origin: 'https://staging.example/fr/',
    expectText: ['Bienvenue', 'missing-marker'],
    expectHeaders: ['x-build:42', 'x-env:prod', 'x-absent:1'],
  }, fetcher);
  assert.equal(fail.ok, false);
  assert.deepEqual(
    fail.findings.map(f => f.type),
    ['expect-text-missing', 'expect-header-mismatch', 'expect-header-mismatch'],
  );
  assert.ok(fail.failures.some(f => f.includes('expect-text-missing')));
  assert.ok(fail.failures.some(f => f.includes('expect-header-mismatch')));
});

test('checkLive emits explicit notChecked entries when checks are skipped or truncated', async () => {
  const site = {
    '/sitemap.xml': {
      status: 200,
      body: '<urlset><url><loc>https://staging.example/</loc></url><url><loc>https://staging.example/a/</loc></url><url><loc>https://staging.example/b/</loc></url></urlset>',
    },
    '/': { status: 200, body: '<a href="/c/">C</a><a href="/d/">D</a>' },
    '/a/': { status: 200, body: '' },
    '/b/': { status: 200, body: '' },
    '/c/': { status: 200, body: '' },
    '/d/': { status: 200, body: '' },
    '/llms.txt': { status: 404, body: '' },
  };
  const fetcher = async url => site[new URL(url).pathname] ?? { status: 404, body: '' };

  const noLinks = await checkLive({ origin: 'https://staging.example', maxPages: 2 }, fetcher);
  assert.deepEqual(
    noLinks.notChecked.map(item => item.check),
    ['sitemap-pages', 'links-and-graph', 'robots-rules'],
  );
  assert.match(noLinks.notChecked[0].reason, /1 sitemap URL/);
  assert.match(noLinks.notChecked[2].reason, /404/);

  const truncatedLinks = await checkLive({ origin: 'https://staging.example', links: true, maxPages: 2 }, fetcher);
  assert.deepEqual(
    truncatedLinks.notChecked.map(item => item.check),
    ['sitemap-pages', 'llms-txt', 'link-crawl', 'site-graph', 'robots-rules'],
  );
  assert.match(truncatedLinks.notChecked.find(item => item.check === 'link-crawl').reason, /2 discovered URLs/);
});

test('CLI --help documents new flags, findings and post-deploy rationale', () => {
  const output = execFileSync(process.execPath, ['scripts/check-live.mjs', '--help'], { encoding: 'utf8' });
  assert.equal(USAGE.trim(), output.trim());
  const normalized = output.replace(/\s+/g, ' ');
  for (const token of [
    '--expect-text',
    '--expect-header',
    '--json',
    'internal-redirect-link',
    'deep-page',
    'orphan-page',
    'sitemap-missing',
    'robots-disallow-all',
    'expect-text-missing',
    'expect-header-mismatch',
    'older build',
  ]) {
    assert.ok(normalized.includes(token), `help output should include ${token}`);
  }
});
