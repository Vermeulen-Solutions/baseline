// Post-deploy check of a live site: every sitemap page and every stylesheet those pages use.
// Read-only GET requests; nothing is sent to the CMS.
//
//   npm run check:live -- --origin https://example.com [--max-pages 300] [--strict-seo] [--links]
//     [--expect-text <text>]... [--expect-header <name:value>]... [--json] [--timing]
//
// Run with --help for the flags. Each finding carries a name (`internal-redirect-link`,
// `deep-page`, ...) in report.findings, and every check the run could not complete is listed
// in report.notChecked ({ check, reason }), so a short run never reads as a clean one.
//
// A page counts when it answers 200, or redirects to a page that answers 200 (reported). Every
// stylesheet the pages reference must answer 200: after a deploy, a cache that still serves the
// previous build's HTML points at stylesheets the new deploy no longer has, and pages render
// unstyled. The sitemap's own host is ignored, so a staging or workers.dev origin is checked even
// when the sitemap names the production domain. Exit code 1 when anything fails.
//
// Search-facing warnings (exit code 1 only with --strict-seo): a sitemap URL that redirects; a page
// without exactly one canonical naming itself, or without exactly one meta description; a repeated
// hreflang; and hreflang links in the page head that differ from the sitemap's alternates for that
// URL. Paths are compared, not hosts, for the same reason as above.
//
// --timing [--samples 3] [--timing-pages 20] also measures response time per page from this
// machine: warm (repeat requests, which a route or edge cache can answer) and cold (each request
// carries a unique query string, so no page cache can answer and the server renders). It reports
// medians, the slowest cold pages and the cache and placement headers seen. Timing is time to
// response headers, including the network to this machine; compare runs from the same place.
// Run it locally: Cloudflare bot protection answers data-centre runners (GitHub Actions) with a
// challenge, which would be measured instead of the site.
import { argumentsOf, isMain } from './infrastructure-io.mjs';
import { anchorExempt, scanHTML } from './html-tags.mjs';

const TIMEOUT_MS = 20_000;
export const MAX_CLICK_DEPTH = 3;

export const USAGE = `Usage: npm run check:live -- --origin <https://site> [options]

Checks every sitemap page and the stylesheets they use on a deployed site (read-only GETs).

  --origin <url>              Site to check. A path (https://site/fr/) is the page that
                              --expect-text and --expect-header are checked against.
  --max-pages <n>             Pages to fetch (default 300, or 200 with --links). Pages left
                              over are listed under "Not checked".
  --strict-seo                Search-facing warnings fail the check (exit code 1).
  --links                     Also crawl internal links, images, scripts, icons, anchors and
                              llms.txt, and check the link graph:
                                internal-redirect-link  an internal link answers 3xx (link the
                                                        final address instead)
                                deep-page               an indexable page is more than ${MAX_CLICK_DEPTH} clicks
                                                        from /, or not reachable from / at all
                                orphan-page             a sitemap URL no crawled page links to
                                sitemap-missing         an indexable 200 page the sitemap omits
  --expect-text <text>        The checked page must contain this text (repeatable).
  --expect-header <name:value>
                              The checked page must send this header, its value containing
                              <value> (repeatable; "name:" checks presence only).
                              An HTTP 200 alone does not prove a deploy went live: an older
                              build whose assets are still retained can keep answering 200.
                              Expect a build marker, new copy or a version header instead.
                              Failures: expect-text-missing, expect-header-mismatch.
  --json                      Print the whole report (findings, notChecked) as JSON.
  --timing [--samples 3] [--timing-pages 20]
                              Also time cold and warm responses from this machine.
  --help                      Show this help.

Always checked: /robots.txt answers 200 and its "User-agent: *" group does not disallow the
whole site (robots-disallow-all), and a missing page does not answer 5xx.`;

export function parseSitemap(xml) {
  const locs = [...String(xml).matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)].map(match => match[1].replaceAll('&amp;', '&'));
  return { index: /<sitemapindex[\s>]/i.test(xml), locs };
}

// hreflang alternates the sitemap declares for each <loc>, keyed by that loc as written.
export function sitemapAlternates(xml) {
  const result = new Map();
  for (const [, block] of String(xml).matchAll(/<url>([\s\S]*?)<\/url>/gi)) {
    const loc = block.match(/<loc>\s*([^<\s]+)\s*<\/loc>/i)?.[1]?.replaceAll('&amp;', '&');
    if (!loc) continue;
    const links = [...block.matchAll(/<xhtml:link\b[^>]*>/gi)].map(([tag]) => ({
      hreflang: attribute(tag, 'hreflang') ?? '',
      href: attribute(tag, 'href') ?? '',
    })).filter(link => link.hreflang && link.href);
    if (links.length) result.set(loc, links);
  }
  return result;
}

function attribute(tag, name) {
  return tag.match(new RegExp(`\\b${name}\\s*=\\s*["']([^"']*)["']`, 'i'))?.[1]?.replaceAll('&amp;', '&');
}

// Canonical links, meta descriptions and hreflang alternates a page's HTML declares.
export function headSignals(html, pageUrl) {
  const canonicals = [], alternates = [];
  for (const tag of String(html).match(/<link\b[^>]*>/gi) ?? []) {
    const rel = (attribute(tag, 'rel') ?? '').toLowerCase().split(/\s+/);
    const href = attribute(tag, 'href');
    if (!href) continue;
    if (rel.includes('canonical')) canonicals.push(new URL(href, pageUrl).href);
    const hreflang = attribute(tag, 'hreflang');
    if (rel.includes('alternate') && hreflang) alternates.push({ hreflang, href: new URL(href, pageUrl).href });
  }
  const descriptions = (String(html).match(/<meta\b[^>]*\bname\s*=\s*["']description["'][^>]*>/gi) ?? []).length;
  return { canonicals, descriptions, alternates };
}

const pathOf = href => { const url = new URL(href); return url.pathname + url.search; };
const alternateSet = links => links.map(link => `${link.hreflang.toLowerCase()}=${pathOf(link.href)}`).sort();

// Search-facing problems for one sitemap page that answered 200 at its own address. The page's
// sitemap alternates are compared only when the sitemap declares some.
export function seoWarnings(page, html, sitemapLinks = []) {
  const warnings = [];
  const { canonicals, descriptions, alternates } = headSignals(html, page);
  if (canonicals.length !== 1) warnings.push(`${page} has ${canonicals.length} canonical links`);
  else if (pathOf(canonicals[0]) !== pathOf(page)) warnings.push(`${page} names ${canonicals[0]} as canonical`);
  if (descriptions !== 1) warnings.push(`${page} has ${descriptions} meta descriptions`);
  const languages = alternates.map(link => link.hreflang.toLowerCase());
  const repeated = [...new Set(languages.filter((language, index) => languages.indexOf(language) !== index))];
  if (repeated.length) warnings.push(`${page} repeats hreflang ${repeated.join(', ')}`);
  if (sitemapLinks.length && alternateSet(alternates).join() !== alternateSet(sitemapLinks).join()) {
    warnings.push(`${page} declares hreflang ${alternateSet(alternates).join(' ') || '(none)'}; the sitemap lists ${alternateSet(sitemapLinks).join(' ')}`);
  }
  return warnings;
}

// The path of a sitemap URL, served from the origin being checked.
export function reroot(loc, origin) {
  const url = new URL(loc, origin);
  return new URL(url.pathname + url.search, origin).href;
}

export function stylesheetHrefs(html, pageUrl) {
  const hrefs = new Set();
  for (const tag of String(html).match(/<link\b[^>]*>/gi) ?? []) {
    if (!/\brel\s*=\s*["']?[^"'>]*\bstylesheet\b/i.test(tag)) continue;
    const href = tag.match(/\bhref\s*=\s*["']([^"']+)["']/i)?.[1];
    if (href) hrefs.add(new URL(href.replaceAll('&amp;', '&'), pageUrl).href);
  }
  return [...hrefs];
}

async function get(url, { redirect = 'manual', method = 'GET' } = {}) {
  const response = await fetch(url, { method, redirect, signal: AbortSignal.timeout(TIMEOUT_MS), headers: { 'User-Agent': 'baseline-check-live' } });
  return {
    status: response.status,
    location: response.headers.get('location'),
    url: response.url || url,
    headers: Object.fromEntries(response.headers.entries()),
    body: method === 'GET' && response.status === 200 ? await response.text() : (await response.arrayBuffer(), ''),
  };
}

// A response header by name, whatever the case of the stub or the runtime.
export function headerOf(headers, name) {
  if (!headers) return null;
  if (typeof headers.get === 'function') return headers.get(name);
  const key = Object.keys(headers).find(item => item.toLowerCase() === name.toLowerCase());
  return key === undefined ? null : String(headers[key]);
}

// The URL as the crawl keys it: no fragment.
export function pageKey(href, base) {
  const url = new URL(href, base);
  return url.origin + url.pathname + url.search;
}

// RFC 9309 groups: consecutive User-agent lines share the rules that follow them.
export function parseRobots(text) {
  const groups = [];
  let current = null;
  for (const raw of String(text).split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, '').trim();
    const match = line.match(/^([A-Za-z-]+)\s*:\s*(.*)$/);
    if (!match) continue;
    const field = match[1].toLowerCase();
    const value = match[2].trim();
    if (field === 'user-agent') {
      if (!current || current.rules.length) { current = { agents: [], rules: [] }; groups.push(current); }
      current.agents.push(value.toLowerCase());
    } else if ((field === 'allow' || field === 'disallow') && current) {
      current.rules.push({ type: field, path: value });
    }
  }
  return groups;
}

// True when the group every crawler without its own group follows blocks the whole site. Only
// the root counts (`/`, `/*`); `Disallow: /admin` or an empty `Disallow:` blocks nothing global,
// and an `Allow: /` in the same group wins the tie.
export function robotsDisallowsAll(text) {
  const rules = parseRobots(text).filter(group => group.agents.includes('*')).flatMap(group => group.rules);
  const root = path => path === '/' || path === '/*' || path === '/$';
  return rules.some(rule => rule.type === 'disallow' && root(rule.path)) && !rules.some(rule => rule.type === 'allow' && root(rule.path));
}

// A page search engines may index under its own address: no noindex in a robots meta tag or the
// X-Robots-Tag header, and no canonical naming another page (a missing canonical counts as self).
export function pageIndexable(pageUrl, html, headers) {
  const robotsHeader = headerOf(headers, 'x-robots-tag') ?? '';
  if (/\bnoindex\b|\bnone\b/i.test(robotsHeader)) return false;
  for (const tag of String(html).match(/<meta\b[^>]*>/gi) ?? []) {
    if ((attribute(tag, 'name') ?? '').toLowerCase() !== 'robots') continue;
    if (/\bnoindex\b|\bnone\b/i.test(attribute(tag, 'content') ?? '')) return false;
  }
  const { canonicals } = headSignals(html, pageUrl);
  return canonicals.every(canonical => pathOf(canonical) === pathOf(pageUrl));
}

// Link-graph findings from a finished crawl, without network. `pages` are the crawled pages that
// answered 200 ({ url, indexable }), `links` the internal <a href> edges ({ from, to }) between
// fragment-free URLs, `redirects` maps a redirecting URL to where it lands. Click depth is a
// breadth-first search from the home page. An incomplete crawl (truncated at --max-pages) cannot
// prove a page unlinked or deep, so `complete: false` skips those two and reports only pages
// missing from the sitemap.
export function analyzeSiteGraph({ home, pages = [], links = [], sitemapUrls = [], redirects = new Map(), maxDepth = MAX_CLICK_DEPTH, complete = true }) {
  const resolve = url => {
    const seen = new Set();
    while (redirects.has(url) && !seen.has(url)) { seen.add(url); url = redirects.get(url); }
    return url;
  };
  const normalizedPages = pages.map(page => (typeof page === 'string' ? { url: page, indexable: true } : { url: page.url, indexable: page.indexable !== false }));
  const sampleUrl = normalizedPages[0]?.url ?? sitemapUrls[0] ?? links[0]?.from;
  const fallbackHome = sampleUrl && /^https?:\/\//i.test(sampleUrl) ? new URL('/', sampleUrl).href : '/';
  const edges = new Map();
  const inbound = new Map();
  for (const link of links) {
    const from = resolve(link.from), to = resolve(link.to);
    if (from === to) continue;
    if (!edges.has(from)) edges.set(from, new Set());
    edges.get(from).add(to);
    if (!inbound.has(to)) inbound.set(to, new Set());
    inbound.get(to).add(from);
  }
  const start = resolve(home ?? fallbackHome);
  const depth = new Map([[start, 0]]);
  const queue = [start];
  while (queue.length) {
    const node = queue.shift();
    for (const next of edges.get(node) ?? []) {
      if (!depth.has(next)) { depth.set(next, depth.get(node) + 1); queue.push(next); }
    }
  }
  const findings = [];
  const listed = new Set(sitemapUrls.map(resolve));
  const orphans = new Set();
  if (complete) {
    for (const url of new Set(sitemapUrls)) {
      const target = resolve(url);
      if (target === start || inbound.get(target)?.size) continue;
      if (orphans.has(target)) continue;
      orphans.add(target);
      findings.push({ type: 'orphan-page', url: target });
    }
    for (const page of normalizedPages) {
      if (!page.indexable || orphans.has(page.url)) continue;
      const clicks = depth.get(page.url);
      if (clicks === undefined) {
        if (inbound.get(page.url)?.size) findings.push({ type: 'deep-page', url: page.url, depth: null });
      } else if (clicks > maxDepth) {
        findings.push({ type: 'deep-page', url: page.url, depth: clicks });
      }
    }
  }
  for (const page of normalizedPages) {
    if (page.indexable && !listed.has(page.url)) findings.push({ type: 'sitemap-missing', url: page.url });
  }
  return { findings, depth };
}

// What the checked page must show to prove the new build is the one answering.
export function expectationFailures(response, { texts = [], headers = [] } = {}, url = '') {
  const findings = [];
  for (const text of texts) {
    if (!String(response.body ?? '').includes(text)) findings.push({ type: 'expect-text-missing', url, expected: text });
  }
  for (const { name, value } of headers) {
    const actual = headerOf(response.headers, name);
    if (actual === null || !actual.includes(value)) findings.push({ type: 'expect-header-mismatch', url, header: name, expected: value, actual });
  }
  return findings;
}

// One readable line per finding, led by its name.
export function describeFinding(finding) {
  switch (finding.type) {
    case 'internal-redirect-link': return `internal-redirect-link: ${finding.from} links to ${finding.href}, which redirects (${finding.status}) to ${finding.location}`;
    case 'deep-page': return finding.depth === null ? `deep-page: ${finding.url} is not reachable from / through internal links` : `deep-page: ${finding.url} is ${finding.depth} clicks from / (more than ${MAX_CLICK_DEPTH})`;
    case 'orphan-page': return `orphan-page: the sitemap lists ${finding.url}, but no crawled page links to it`;
    case 'sitemap-missing': return `sitemap-missing: ${finding.url} is indexable and answers 200, but the sitemap does not list it`;
    case 'robots-disallow-all': return `robots-disallow-all: ${finding.url} disallows / for User-agent: *, which keeps the whole site out of search`;
    case 'expect-text-missing': return `expect-text-missing: ${finding.url} does not contain "${finding.expected}"`;
    case 'expect-header-mismatch': return `expect-header-mismatch: ${finding.url} sends ${finding.header}: ${finding.actual ?? '(absent)'}; expected it to contain "${finding.expected}"`;
    default: return `${finding.type}: ${JSON.stringify(finding)}`;
  }
}

// Command-line flags. --expect-text and --expect-header may repeat; everything else once.
export function parseLiveArguments(argv) {
  const booleans = ['--strict-seo', '--timing', '--links', '--json', '--help'];
  const repeatable = { '--expect-text': [], '--expect-header': [] };
  const rest = [];
  for (let index = 0; index < argv.length; index++) {
    const [flag, ...tail] = argv[index].split('=');
    if (flag in repeatable) {
      const value = tail.length ? tail.join('=') : argv[++index];
      if (value === undefined || value === '' || value.startsWith('--')) throw new Error(`${flag} needs a value`);
      repeatable[flag].push(value);
    } else rest.push(argv[index] === '-h' ? '--help' : argv[index]);
  }
  const args = argumentsOf(rest, ['--origin', '--max-pages', '--samples', '--timing-pages'], booleans);
  const expectHeaders = repeatable['--expect-header'].map(item => {
    const colon = item.indexOf(':');
    const name = colon > 0 ? item.slice(0, colon).trim() : '';
    if (!name || /\s/.test(name)) throw new Error(`--expect-header takes name:value, got "${item}"`);
    return { name, value: item.slice(colon + 1).trim() };
  });
  return {
    origin: args.origin,
    maxPages: args['max-pages'] ? Number(args['max-pages']) : undefined,
    samples: args.samples,
    timingPages: args['timing-pages'],
    strictSeo: Boolean(args['strict-seo']),
    timing: Boolean(args.timing),
    links: Boolean(args.links),
    json: Boolean(args.json),
    help: Boolean(args.help),
    expectText: repeatable['--expect-text'],
    expectHeaders,
  };
}

// Every page the sitemap (or its index) lists, rerooted on the checked origin, with the hreflang
// alternates declared for each.
export async function sitemapEntries(origin, fetcher = get) {
  const pages = new Set();
  const alternates = new Map();
  const queue = [new URL('/sitemap.xml', origin).href];
  const seen = new Set();
  while (queue.length) {
    const url = queue.shift();
    if (seen.has(url)) continue;
    seen.add(url);
    const response = await fetcher(url, { redirect: 'follow' });
    if (response.status !== 200) throw new Error(`${url} answered ${response.status}`);
    const { index, locs } = parseSitemap(response.body);
    const declared = index ? new Map() : sitemapAlternates(response.body);
    for (const loc of locs) {
      if (index) { queue.push(reroot(loc, origin)); continue; }
      const page = reroot(loc, origin);
      pages.add(page);
      if (declared.has(loc)) alternates.set(page, declared.get(loc));
    }
  }
  return { pages: [...pages], alternates };
}

export async function sitemapPages(origin, fetcher = get) {
  return (await sitemapEntries(origin, fetcher)).pages;
}

// Time to response headers for one GET, with the cache and placement headers that explain it.
async function timeRequest(url) {
  const started = performance.now();
  const response = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(TIMEOUT_MS), headers: { 'User-Agent': 'baseline-check-live' } });
  const ms = performance.now() - started;
  await response.arrayBuffer();
  const header = name => response.headers.get(name);
  return { ms, status: response.status, cache: header('cf-cache-status') ?? header('x-astro-cache'), placement: header('cf-placement') };
}

export function median(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

// A unique query string per request keeps every page cache out of the cold sample.
export function coldUrl(page, token) {
  const url = new URL(page);
  url.searchParams.set('check-live-cold', token);
  return url.href;
}

// Cold and warm medians per page, then across pages. A sample that does not answer 200 is
// reported and left out of the medians, so a challenge or an error page is never timed as the site.
export async function measureTiming(pages, { samples = 3, timer = timeRequest, token = () => Math.random().toString(36).slice(2) } = {}) {
  const results = [];
  const problems = [];
  for (const page of pages) {
    const cold = [], warm = [], caches = new Set(), placements = new Set();
    for (let index = 0; index < samples; index++) {
      const sample = await timer(coldUrl(page, token()));
      if (sample.status === 200) cold.push(sample.ms); else problems.push(`${page} cold sample answered ${sample.status}`);
    }
    await timer(page);
    for (let index = 0; index < samples; index++) {
      const sample = await timer(page);
      if (sample.status === 200) warm.push(sample.ms); else problems.push(`${page} warm sample answered ${sample.status}`);
      if (sample.cache) caches.add(sample.cache);
      if (sample.placement) placements.add(sample.placement);
    }
    results.push({ url: page, coldMs: median(cold), warmMs: median(warm), cache: [...caches], placement: [...placements] });
  }
  const timed = results.filter(item => item.coldMs !== null && item.warmMs !== null);
  return {
    samples,
    pages: results,
    problems,
    coldMedianMs: median(timed.map(item => item.coldMs)),
    warmMedianMs: median(timed.map(item => item.warmMs)),
    slowestCold: [...timed].sort((a, b) => b.coldMs - a.coldMs).slice(0, 5),
  };
}

function normalizeExpectedHeaders(items = []) {
  return items.map(item => {
    if (typeof item !== 'string') return item;
    const colon = item.indexOf(':');
    const name = colon > 0 ? item.slice(0, colon).trim() : '';
    if (!name || /\s/.test(name)) throw new Error(`--expect-header takes name:value, got "${item}"`);
    return { name, value: item.slice(colon + 1).trim() };
  });
}

export async function checkLive(
  { origin, maxPages, strictSeo = false, links = false, expectText = [], expectHeaders = [] },
  fetcher = get,
) {
  const pageLimit = maxPages ?? (links ? 200 : 300);
  const originUrl = new URL(origin);
  const base = originUrl.origin;
  const checkedUrl = originUrl.origin + originUrl.pathname + originUrl.search;
  const homeUrl = new URL('/', base).href;
  const expectedHeaders = normalizeExpectedHeaders(expectHeaders);
  const report = {
    origin: base,
    checkedUrl,
    health: null,
    pages: [],
    redirects: [],
    findings: [],
    failures: [],
    warnings: [],
    notChecked: [],
    stylesheets: [],
    extra: {},
  };
  const recordFinding = (finding, severity = 'warning') => {
    const entry = { ...finding, severity };
    report.findings.push(entry);
    const message = describeFinding(entry);
    if (severity === 'failure') report.failures.push(message);
    else report.warnings.push(message);
  };
  const health = await fetcher(new URL('/_emdash/api/health', base).href, { redirect: 'follow' });
  if (health.status === 200) { try { report.health = JSON.parse(health.body).data ?? null; } catch {} }
  const listed = await sitemapEntries(base, fetcher);
  const inSitemap = new Set(listed.pages);
  const pages = listed.pages.slice(0, pageLimit);
  if (!pages.includes(checkedUrl)) pages.unshift(checkedUrl);
  if (!pages.includes(homeUrl)) pages.unshift(homeUrl);
  const skippedSitemap = listed.pages.filter(url => !pages.includes(url)).length;
  if (skippedSitemap > 0) {
    report.notChecked.push({
      check: 'sitemap-pages',
      reason: `--max-pages (${pageLimit}) reached; ${skippedSitemap} sitemap URL${skippedSitemap === 1 ? '' : 's'} left uncrawled`,
    });
  }
  const sheets = new Map();
  const crawledPages = new Map();
  const sitemapRedirects = new Map();
  let checkedResponse = null;
  let checkedFinalUrl = checkedUrl;
  for (const page of pages) {
    let response = await fetcher(page);
    let final = page;
    if (response.status >= 300 && response.status < 400 && response.location) {
      final = new URL(response.location, page).href;
      const target = await fetcher(final, { redirect: 'follow' });
      report.redirects.push({ from: page, status: response.status, to: final, targetStatus: target.status });
      sitemapRedirects.set(page, { status: response.status, location: response.location, final, targetStatus: target.status, targetResponse: target });
      if (inSitemap.has(page)) report.warnings.push(`The sitemap lists ${page}, which redirects (${response.status}) to ${final}`);
      response = target;
    }
    if (page === checkedUrl) { checkedResponse = response; checkedFinalUrl = final; }
    report.pages.push({ url: page, status: response.status });
    if (response.status !== 200) { report.failures.push(`${page} answered ${response.status}${final !== page ? ` (after a redirect to ${final})` : ''}`); continue; }
    crawledPages.set(final, { html: response.body, headers: response.headers });
    if (final === page && inSitemap.has(page)) report.warnings.push(...seoWarnings(page, response.body, listed.alternates.get(page)));
    for (const href of stylesheetHrefs(response.body, final)) if (!sheets.has(href)) sheets.set(href, page);
  }
  if (expectText.length || expectedHeaders.length) {
    const missing = expectationFailures(checkedResponse ?? { status: 0, body: '', headers: {} }, { texts: expectText, headers: expectedHeaders }, checkedFinalUrl);
    for (const finding of missing) recordFinding(finding, 'failure');
  }
  for (const [href, page] of sheets) {
    const response = await fetcher(href, { redirect: 'follow' });
    report.stylesheets.push({ url: href, status: response.status, firstSeenOn: page });
    if (response.status !== 200) report.failures.push(`Stylesheet ${href} (used by ${page}) answered ${response.status}`);
  }
  if (links) {
    const pageKeys = new Map();
    const pageMeta = new Map();
    const linkEdges = [];
    const linkRedirects = new Map(sitemapRedirects);
    const redirectMap = new Map();
    for (const [fromUrl, info] of sitemapRedirects) {
      if (info.targetStatus === 200 && new URL(info.final).origin === base) redirectMap.set(fromUrl, pageKey(info.final, base));
    }
    const assetChecks = new Map();
    const anchorChecks = [];
    const queue = [];
    const queued = new Set();
    const enqueuePage = href => {
      const u = new URL(href, base);
      if (u.origin !== base) return;
      const key = u.origin + u.pathname + u.search;
      if (!queued.has(key)) { queued.add(key); queue.push(key); }
    };
    const recordHtmlLinks = (pageUrl, html, headers) => {
      const tags = scanHTML(html);
      const anchors = new Set(tags.flatMap(({ name, attrs }) => [attrs.id, ...(name === 'a' ? [attrs.name] : [])]).filter(Boolean));
      pageKeys.set(pageUrl, anchors);
      pageMeta.set(pageUrl, { url: pageUrl, indexable: pageIndexable(pageUrl, html, headers) });
      for (const { name, attrs } of tags) {
        if (name === 'a' && attrs.href !== undefined) {
          const rawHref = attrs.href.trim();
          let u;
          try { u = new URL(rawHref, pageUrl); } catch { continue; }
          if (!['http:', 'https:'].includes(u.protocol) || u.origin !== base) continue;
          const dest = u.origin + u.pathname + u.search;
          linkEdges.push({ from: pageUrl, to: dest, rawHref });
          enqueuePage(dest);
          if (u.hash) {
            const frag = decodeURIComponent(u.hash.slice(1));
            if (frag && !anchorExempt(frag)) anchorChecks.push({ from: pageUrl, to: dest, frag, raw: rawHref });
          }
        } else if ((name === 'img' || name === 'script') && attrs.src) {
          let u;
          try { u = new URL(attrs.src.trim(), pageUrl); } catch { continue; }
          if (u.origin === base && !assetChecks.has(u.href)) assetChecks.set(u.href, pageUrl);
        } else if (name === 'link' && attrs.href) {
          const rels = (attrs.rel ?? '').toLowerCase().split(/\s+/);
          if (rels.some(r => ['icon', 'apple-touch-icon', 'manifest'].includes(r))) {
            let u;
            try { u = new URL(attrs.href.trim(), pageUrl); } catch { continue; }
            if (u.origin === base && !assetChecks.has(u.href)) assetChecks.set(u.href, pageUrl);
          }
        }
      }
    };
    for (const [pageUrl, entry] of crawledPages) {
      queued.add(pageUrl);
      recordHtmlLinks(pageUrl, entry.html, entry.headers);
    }
    const llms = await fetcher(new URL('/llms.txt', base).href, { redirect: 'follow' });
    if (llms.status === 200 && llms.body) {
      for (const match of llms.body.matchAll(/\[[^\]]+\]\(([^)\s]+)\)/g)) {
        try {
          const u = new URL(match[1], base);
          if (['http:', 'https:'].includes(u.protocol) && u.origin === base) enqueuePage(u.href);
        } catch {}
      }
    } else if (llms.status !== 200) {
      report.notChecked.push({ check: 'llms-txt', reason: `/llms.txt answered ${llms.status}; any links in it were not checked` });
    }
    let cursor = 0;
    let truncated = false;
    while (cursor < queue.length) {
      if (pageKeys.size >= pageLimit && !pageKeys.has(queue[cursor])) { truncated = true; break; }
      const batch = [];
      while (cursor < queue.length && batch.length < 6) {
        const nextUrl = queue[cursor++];
        if (!pageKeys.has(nextUrl)) {
          if (sitemapRedirects.has(nextUrl)) {
            const cached = sitemapRedirects.get(nextUrl);
            const finalKey = cached.targetStatus === 200 && new URL(cached.final).origin === base ? pageKey(cached.final, base) : null;
            pageKeys.set(nextUrl, finalKey ? pageKeys.get(finalKey) ?? null : null);
            continue;
          }
          if (pageKeys.size + batch.length >= pageLimit) { truncated = true; break; }
          batch.push(nextUrl);
        }
      }
      if (!batch.length) continue;
      const responses = await Promise.all(batch.map(async url => ({ url, res: await fetcher(url, { redirect: 'manual' }) })));
      for (const { url, res } of responses) {
        if (res.status >= 300 && res.status < 400 && res.location) {
          const resolved = new URL(res.location, url).href;
          const sameOrigin = new URL(resolved).origin === base;
          const finalUrl = sameOrigin ? pageKey(resolved, base) : resolved;
          const target = await fetcher(finalUrl, { redirect: 'follow' });
          linkRedirects.set(url, { status: res.status, location: res.location, final: finalUrl, targetStatus: target.status });
          if (target.status !== 200) {
            pageKeys.set(url, null);
            report.failures.push(`Linked page ${url} answered ${target.status} (after ${res.status} redirect to ${finalUrl})`);
          } else if (sameOrigin) {
            redirectMap.set(url, finalUrl);
            if (!pageMeta.has(finalUrl)) recordHtmlLinks(finalUrl, target.body, target.headers);
            pageKeys.set(url, pageKeys.get(finalUrl) ?? null);
          } else {
            pageKeys.set(url, null);
          }
        } else if (res.status !== 200) {
          pageKeys.set(url, null);
          report.failures.push(`Linked page ${url} answered ${res.status}`);
        } else {
          recordHtmlLinks(url, res.body, res.headers);
        }
      }
      if (truncated) break;
    }
    if (truncated) {
      report.failures.push(`Crawl truncated at --max-pages (${pageLimit})`);
      const uncrawled = queue.filter(url => !pageKeys.has(url)).length;
      report.notChecked.push({
        check: 'link-crawl',
        reason: `--max-pages (${pageLimit}) reached; ${uncrawled} discovered URL${uncrawled === 1 ? '' : 's'} left uncrawled`,
      });
    }
    if (truncated || skippedSitemap > 0) {
      report.notChecked.push({
        check: 'site-graph',
        reason: `Crawl truncated at --max-pages (${pageLimit}); deep-page and orphan-page were skipped because uncrawled pages may hold inbound links`,
      });
    }
    const seenRedirectLinks = new Set();
    for (const edge of linkEdges) {
      const redirect = linkRedirects.get(edge.to);
      if (!redirect) continue;
      const dedupeKey = `${edge.from}\0${edge.rawHref}`;
      if (seenRedirectLinks.has(dedupeKey)) continue;
      seenRedirectLinks.add(dedupeKey);
      recordFinding({
        type: 'internal-redirect-link',
        from: edge.from,
        href: edge.rawHref,
        location: redirect.location,
        resolvedLocation: redirect.final,
        status: redirect.status,
      }, 'warning');
    }
    const resolveHome = redirectMap.get(homeUrl) ?? homeUrl;
    const hasHome = pageMeta.has(resolveHome);
    if (!hasHome) {
      report.notChecked.push({
        check: 'click-depth',
        reason: '/ did not answer 200; BFS click depth from / was skipped',
      });
    }
    const graph = analyzeSiteGraph({
      home: homeUrl,
      pages: [...pageMeta.values()],
      links: linkEdges,
      sitemapUrls: listed.pages,
      redirects: redirectMap,
      complete: !truncated && skippedSitemap === 0,
    });
    for (const finding of graph.findings) {
      if (finding.type === 'deep-page' && !hasHome) continue;
      recordFinding(finding, 'warning');
    }
    const assetEntries = [...assetChecks.entries()];
    for (let i = 0; i < assetEntries.length; i += 6) {
      await Promise.all(assetEntries.slice(i, i + 6).map(async ([assetUrl, seenOn]) => {
        let res = await fetcher(assetUrl, { redirect: 'follow', method: 'HEAD' });
        if (res.status === 405 || res.status === 501) res = await fetcher(assetUrl, { redirect: 'follow', method: 'GET' });
        if (res.status !== 200) report.failures.push(`Asset ${assetUrl} (used by ${seenOn}) answered ${res.status}`);
      }));
    }
    for (const check of anchorChecks) {
      const targetAnchors = pageKeys.get(check.to);
      if (targetAnchors && !targetAnchors.has(check.frag)) {
        report.failures.push(`Missing anchor ${check.raw} (linked from ${check.from})`);
      }
    }
  } else {
    report.notChecked.push({
      check: 'links-and-graph',
      reason: '--links was not passed; internal links, assets, anchors, click depth, orphan-page and sitemap-missing were not checked',
    });
  }
  const robotsUrl = new URL('/robots.txt', base).href;
  const robotsResponse = await fetcher(robotsUrl);
  report.extra.robots = { status: robotsResponse.status, location: robotsResponse.location };
  const missingResponse = await fetcher(new URL(`/check-live-missing-${Date.now()}`, base).href);
  report.extra.missingPage = { status: missingResponse.status, location: missingResponse.location };
  if (report.extra.robots.status !== 200) {
    report.failures.push(`/robots.txt answered ${report.extra.robots.status}`);
    report.notChecked.push({
      check: 'robots-rules',
      reason: `/robots.txt answered ${report.extra.robots.status}; User-agent: * disallow rules were not checked`,
    });
  } else if (robotsDisallowsAll(robotsResponse.body)) {
    recordFinding({ type: 'robots-disallow-all', url: robotsUrl }, 'warning');
  }
  if (report.extra.missingPage.status >= 500) report.failures.push(`A missing page answered ${report.extra.missingPage.status}`);
  report.ok = report.failures.length === 0 && (!strictSeo || report.warnings.length === 0);
  return report;
}

if (isMain(import.meta.url)) {
  try {
    const options = parseLiveArguments(process.argv.slice(2));
    if (options.help) {
      console.log(USAGE);
    } else {
      if (!options.origin) throw new Error('Specify --origin <https://site>');
      const report = await checkLive({
        origin: options.origin,
        maxPages: options.maxPages,
        strictSeo: options.strictSeo,
        links: options.links,
        expectText: options.expectText,
        expectHeaders: options.expectHeaders,
      });
      if (options.timing) {
        const samples = Math.max(1, Math.min(10, Number(options.samples ?? 3) || 3));
        const limit = Math.max(1, Number(options.timingPages ?? 20) || 20);
        const timed = report.pages.filter(page => page.status === 200).slice(0, limit).map(page => page.url);
        report.timing = await measureTiming(timed, { samples });
      }
      if (options.json) {
        console.log(JSON.stringify(report, null, 2));
      } else {
        const ok200 = report.pages.filter(page => page.status === 200).length;
        console.log(`[check:live] ${report.origin}${report.health?.version ? ` (EmDash ${report.health.version})` : ''}`);
        console.log(`[check:live] Pages: ${ok200} of ${report.pages.length} answer 200${report.redirects.length ? `; ${report.redirects.length} redirect (${report.redirects.slice(0, 5).map(item => `${new URL(item.from).pathname} -> ${new URL(item.to).pathname} ${item.targetStatus}`).join(', ')}${report.redirects.length > 5 ? `, and ${report.redirects.length - 5} more` : ''})` : ''}.`);
        console.log(`[check:live] Stylesheets: ${report.stylesheets.filter(item => item.status === 200).length} of ${report.stylesheets.length} answer 200.`);
        console.log(`[check:live] robots.txt ${report.extra.robots.status}; a missing page answers ${report.extra.missingPage.status}${report.extra.missingPage.location ? ` -> ${report.extra.missingPage.location}` : ''}.`);
        console.log(`[check:live] Search-facing warnings: ${report.warnings.length}${options.strictSeo ? ' (--strict-seo: each one fails the check)' : ''}.`);
        for (const warning of report.warnings.slice(0, 40)) console.log(`[check:live] WARN ${warning}`);
        if (report.warnings.length > 40) console.log(`[check:live] WARN and ${report.warnings.length - 40} more`);
        for (const failure of report.failures) console.log(`[check:live] FAIL ${failure}`);
        if (report.notChecked.length) {
          console.log(`[check:live] Not checked (${report.notChecked.length}):`);
          for (const item of report.notChecked) console.log(`[check:live]   SKIP ${item.check}: ${item.reason}`);
        }
        if (report.timing) {
          const result = report.timing;
          const ms = value => (value === null ? 'n/a' : `${Math.round(value)} ms`);
          console.log(`[check:live] Timing (${result.pages.length} pages, ${result.samples} samples each, time to response headers from this machine):`);
          console.log(`[check:live]   cold (cache bypassed) median ${ms(result.coldMedianMs)}; warm (repeat) median ${ms(result.warmMedianMs)}.`);
          for (const page of result.slowestCold) console.log(`[check:live]   slowest cold ${new URL(page.url).pathname}: ${ms(page.coldMs)} cold, ${ms(page.warmMs)} warm${page.cache.length ? `, cache ${page.cache.join('/')}` : ''}${page.placement.length ? `, placement ${page.placement.join('/')}` : ''}`);
          for (const problem of result.problems.slice(0, 10)) console.log(`[check:live]   WARN ${problem}`);
        }
      }
      if (!report.ok) process.exitCode = 1;
    }
  } catch (err) {
    console.error(`[check:live] Error: ${err.message}`);
    process.exitCode = 1;
  }
}
