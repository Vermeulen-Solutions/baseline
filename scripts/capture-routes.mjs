#!/usr/bin/env node
// Before/after route evidence for updates and visual work (found in a real-site rehearsal).
//
//   npm run capture:routes -- --base http://127.0.0.1:4321 --routes /,/contact --out ../evidence/before
//   npm run capture:routes -- --base http://127.0.0.1:4321 --routes /,/contact --out ../evidence/after
//   npm run capture:routes -- --compare ../evidence/before ../evidence/after
//
// Each capture walks the page so lazy media loads, waits for fonts and decoded images, uses
// reduced motion, and saves a full page plus viewport frames at scroll positions (fixed
// backgrounds and sticky layers only render truthfully in viewport frames). Every route is
// captured twice; a route whose two captures differ is reported as non-deterministic so a
// comparison does not mistake random content for a regression. Keep evidence outside Git.
// Git Bash on Windows rewrites a lone "/" argument into a Windows path: set MSYS_NO_PATHCONV=1.
// That also stops Git Bash converting directory arguments, so /c/... directories are translated
// to C:/... here. Concept overlays for a refinement: --css <file[,file]> injects stylesheets into
// every capture (use one --out per variant) and --click <selector[,selector]> clicks controls
// such as a rotation's pause button first. --compare reports the bounding box of differing pixels.
// For other people's sites (reference research): --decline-consent clicks a banner's reject or
// necessary-only button first, so the page is judged without it; a page behind a bot wall, or one
// that does not load, is reported as SKIPPED and the run goes on. A page waits for "load", then up
// to 15 seconds for the network to settle (busy commerce sites never settle), and a full-page
// capture that takes over 45 seconds is skipped while its viewport frames are kept.
// Captures use reduced motion and then finish every animation, so they never show motion at load.
// --motion captures with full motion instead and adds a `load` frame: the first screen as it paints,
// taken before any animation is forced to its end (a scroll-driven entrance caught part-way shows
// there; `check:quality` reports the same as first-viewport-scroll-motion).
// --record-requests also writes requests.json next to summary.json: per route, the unique hosts and
// URLs requested for images, fonts, media, scripts and stylesheets (every width and repeat together).
// A source capture lists the hosts a migration must replace or approve; a target capture shows
// whether any of them is still requested. Requests are recorded when issued, so a blocked or failed
// load still counts.
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const DEFAULT_WIDTHS = [390, 768, 1440];

// Git Bash with MSYS_NO_PATHCONV=1 leaves "/c/Users/..." untouched, and Node on Windows would
// write it to C:\c\Users\... Translate MSYS drive paths for directory arguments.
export function msysToNative(p, platform = process.platform) {
  const match = platform === 'win32' && /^\/([A-Za-z])(\/|$)(.*)$/.exec(p);
  return match ? `${match[1].toUpperCase()}:/${match[3]}` : p;
}

// Git Bash rewrites a route argument such as "/" or "/about" into a path under its own install
// directory ("C:/Program Files/Git/about") before Node sees it. Undo that, so a route works with or
// without MSYS_NO_PATHCONV=1. A Windows path outside the Git install is returned unchanged.
export function restoreGitBashRoute(route, env = process.env) {
  if (typeof route !== 'string' || !/^[A-Za-z]:[\\/]/.test(route)) return route;
  const path = route.replace(/\\/g, '/');
  const roots = [env.EXEPATH, env.MSYS_ROOT, 'C:/Program Files/Git', 'C:/Program Files (x86)/Git']
    .filter(Boolean)
    .map((root) => root.replace(/\\/g, '/').replace(/\/(?:usr\/)?bin\/?$/i, '').replace(/\/+$/, ''));
  for (const root of roots) {
    const lower = path.toLowerCase();
    if (lower === root.toLowerCase()) return '/';
    if (lower.startsWith(root.toLowerCase() + '/')) return path.slice(root.length) || '/';
  }
  return route;
}

const LOOPBACK = ['127.0.0.1', 'localhost', '[::1]'];

async function answers(origin) {
  try { await fetch(origin, { redirect: 'manual', signal: AbortSignal.timeout(5000) }); return true; }
  // A slow first answer (a dev server compiling) is a server that is there.
  catch (error) { return error?.name === 'TimeoutError' || error?.name === 'AbortError'; }
}

// A server started on "localhost" listens on ::1 on some machines and on 127.0.0.1 on others, so one
// of the two names refuses the connection while the site is up (`astro dev` on Windows answers
// localhost and refuses 127.0.0.1). When the given origin is a loopback name that does not answer,
// the other names are tried and the one that answers is used. Any other origin is returned as given.
export async function reachableBase(base, { probe = answers, log = (line) => console.error(line) } = {}) {
  let url;
  try { url = new URL(base); } catch { return base; }
  if (!LOOPBACK.includes(url.hostname)) return base;
  if (await probe(base)) return base;
  for (const host of LOOPBACK.filter((name) => name !== url.hostname)) {
    const other = new URL(base);
    other.hostname = host;
    const candidate = other.href.replace(/\/+$/, '');
    if (await probe(candidate)) { log(`Nothing answers at ${base}; the site answers at ${candidate}, which is used instead.`); return candidate; }
  }
  log(`Nothing answers at ${base}, nor under the other names of this computer (${LOOPBACK.join(', ')}) on port ${url.port || '80'}. Start the site first, for example \`npm run serve:static -- --dir dist --port ${url.port || '4321'}\`, then run this again.`);
  return base;
}

export function parseArgs(argv) {
  const out = { widths: DEFAULT_WIDTHS, frames: [0, 900, 1800], repeat: 2, hide: [], css: [], click: [], routeTimeout: 180000 };
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i], value = () => { const v = argv[++i]; if (v === undefined || v.startsWith('--')) throw Error('Missing value for ' + flag); return v; };
    if (flag === '--help' || flag === '-h') out.help = true;
    else if (flag === '--base') out.base = value();
    else if (flag === '--routes') out.routes = value().split(',').map(r => r.trim()).filter(Boolean);
    else if (flag === '--widths') out.widths = value().split(',').map(Number);
    else if (flag === '--frames') out.frames = value().split(',').map(Number);
    else if (flag === '--repeat') out.repeat = Number(value());
    else if (flag === '--hide') out.hide = value().split(',').map(s => s.trim()).filter(Boolean);
    else if (flag === '--css') out.css = value().split(',').map(s => msysToNative(s.trim())).filter(Boolean);
    else if (flag === '--click') out.click = value().split(',').map(s => s.trim()).filter(Boolean);
    else if (flag === '--decline-consent') out.declineConsent = true;
    else if (flag === '--motion') out.motion = true;
    else if (flag === '--mobile-emulation') out.mobileEmulation = true;
    else if (flag === '--dpr') out.dpr = Number(value());
    else if (flag === '--record-requests') out.recordRequests = true;
    else if (flag === '--wait') out.wait = Number(value());
    else if (flag === '--route-timeout') out.routeTimeout = Number(value()) * 1000;
    else if (flag === '--out') out.out = msysToNative(value());
    else if (flag === '--compare') { out.compare = [msysToNative(value()), msysToNative(value())]; }
    else throw Error('Unknown option: ' + flag);
  }
  if (out.help || out.compare) return out;
  if (!out.base || !/^https?:\/\//.test(out.base)) throw Error('--base must be an http(s) origin, for example http://127.0.0.1:4321');
  if (!out.routes?.length) throw Error('--routes needs a comma-separated list such as /,/contact');
  out.routes = out.routes.map(r => restoreGitBashRoute(r));
  for (const r of out.routes) {
    if (/^[A-Za-z]:[\\/]/.test(r)) throw Error(`Route "${r}" looks like a Windows path: Git Bash converted it. Re-run with MSYS_NO_PATHCONV=1.`);
    if (!r.startsWith('/')) throw Error(`Route "${r}" must start with /`);
  }
  if (!out.out) throw Error('--out <directory> is required (keep evidence outside the repository or gitignore it)');
  for (const file of out.css) if (!existsSync(file)) throw Error(`--css file not found: ${file}`);
  if (out.widths.some(w => !Number.isInteger(w) || w < 200 || w > 3840)) throw Error('--widths must be integers between 200 and 3840');
  if (out.frames.some(y => !Number.isInteger(y) || y < 0)) throw Error('--frames must be non-negative integers');
  if (!Number.isInteger(out.repeat) || out.repeat < 1 || out.repeat > 3) throw Error('--repeat must be 1, 2 or 3');
  if (!(Number.isInteger(out.routeTimeout) && out.routeTimeout >= 10000 && out.routeTimeout <= 900000)) throw Error('--route-timeout must be seconds between 10 and 900');
  if (out.wait !== undefined && !(Number.isInteger(out.wait) && out.wait >= 0 && out.wait <= 30000)) throw Error('--wait must be milliseconds between 0 and 30000');
  if (out.dpr !== undefined && !(Number.isFinite(out.dpr) && out.dpr >= 1 && out.dpr <= 4)) throw Error('--dpr must be a number between 1 and 4');
  return out;
}

/** Build Playwright context options for a capture width, keeping 1x desktop defaults unless opted in. */
export function contextOptionsForWidth(width, options = {}) {
  const ctx = {
    viewport: { width, height: width < 500 ? 844 : 900 },
    reducedMotion: options.motion ? 'no-preference' : 'reduce',
  };
  const isMobileWidth = Boolean(options.mobileEmulation) && width < 500;
  if (isMobileWidth) {
    ctx.isMobile = true;
    ctx.hasTouch = true;
  }
  const dpr = options.dpr ?? (isMobileWidth ? 2 : undefined);
  if (dpr !== undefined) ctx.deviceScaleFactor = dpr;
  return ctx;
}

// The privacy-preserving answer on a consent banner, in the languages Baseline sites are built in.
export const DECLINE = /^\s*(tout refuser|refuser( tout| et fermer| les (cookies )?non[ -]essentiels)?|continuer sans accepter|reject( all)?|decline( all)?|deny( all)?|only (necessary|essential)|(use )?necessary (cookies )?only|alle ablehnen|ablehnen|nur (notwendige|erforderliche)( cookies)?|rifiuta( tutto)?|rechazar( todo)?|alles weigeren|weigeren)\s*$/i;
// A challenge page instead of the site: never captured as if it were the site.
export const BOT_WALL = /just a moment|attention required|verify you are (a )?human|are you a robot|checking your browser|access denied|request unsuccessful|enable javascript and cookies to continue/i;
export const isBotWall = (title, text) => BOT_WALL.test(`${title}\n${String(text).slice(0, 2000)}`);

export const routeSlug = route => route === '/' ? 'home' : route.replace(/^\/|\/$/g, '').replace(/[^A-Za-z0-9._-]+/g, '_') || 'home';
export const shotName = (route, width, kind) => `${routeSlug(route)}-${width}-${kind}.png`;
export const sha = buffer => createHash('sha256').update(buffer).digest('hex');

// Resource types recorded by --record-requests (Playwright's request.resourceType() names).
export const REQUEST_TYPES = ['image', 'font', 'media', 'script', 'stylesheet'];
const MAX_URLS_PER_TYPE = 1000;

// Pure aggregation of { route, resourceType, url } events into requests.json. Only http(s) URLs
// count (data: and blob: have no host); fragments are dropped, queries kept. Hosts and URLs are
// sorted and unique, so two captures of the same site compare line by line. `externalHosts` leaves
// out the captured origin's own host, which is what a forbidden-host inventory starts from.
export function aggregateRequests(events, { base } = {}) {
  let own = null;
  try { own = base ? new URL(base).host : null; } catch { own = null; }
  const routes = new Map();
  const all = Object.fromEntries(REQUEST_TYPES.map(type => [type, new Set()]));
  for (const event of events ?? []) {
    if (!event || typeof event.route !== 'string' || !REQUEST_TYPES.includes(event.resourceType)) continue;
    let url;
    try { url = new URL(event.url); } catch { continue; }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') continue;
    url.hash = '';
    let entry = routes.get(event.route);
    if (!entry) routes.set(event.route, entry = Object.fromEntries(REQUEST_TYPES.map(type => [type, { hosts: new Set(), urls: new Set(), truncated: false }])));
    const bucket = entry[event.resourceType];
    bucket.hosts.add(url.host);
    all[event.resourceType].add(url.host);
    if (bucket.urls.size < MAX_URLS_PER_TYPE) bucket.urls.add(url.href);
    else if (!bucket.urls.has(url.href)) bucket.truncated = true;
  }
  const sorted = set => [...set].sort();
  const hosts = Object.fromEntries(REQUEST_TYPES.map(type => [type, sorted(all[type])]));
  const every = new Set(REQUEST_TYPES.flatMap(type => hosts[type]));
  return {
    version: 1,
    base: base ?? null,
    types: REQUEST_TYPES,
    hosts,
    externalHosts: sorted(every).filter(host => host !== own),
    routes: [...routes].sort(([a], [b]) => a.localeCompare(b)).map(([route, entry]) => ({
      route,
      hosts: sorted(new Set(REQUEST_TYPES.flatMap(type => [...entry[type].hosts]))),
      byType: Object.fromEntries(REQUEST_TYPES.map(type => [type, { hosts: sorted(entry[type].hosts), urls: sorted(entry[type].urls), ...(entry[type].truncated ? { truncated: true } : {}) }])),
    })),
  };
}

// A route is deterministic when every repeated capture of every shot has the same hash.
export function summarize(records) {
  const byKey = new Map();
  for (const r of records) { const key = `${r.route}|${r.width}|${r.kind}`; (byKey.get(key) ?? byKey.set(key, []).get(key)).push(r); }
  return [...byKey.values()].map(group => ({ ...group[0], sha: group[0].sha, deterministic: group.every(r => r.sha === group[0].sha) }));
}

// Bounding box of pixels that differ between two PNGs (sizes may differ: the extra area counts).
export async function diffBox(fileA, fileB, threshold = 16) {
  const { default: sharp } = await import('sharp');
  const [a, b] = await Promise.all([fileA, fileB].map(file => sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true })));
  const w = Math.max(a.info.width, b.info.width), h = Math.max(a.info.height, b.info.height);
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  const px = (img, x, y) => x < img.info.width && y < img.info.height ? (y * img.info.width + x) * 4 : -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = px(a, x, y), j = px(b, x, y);
    const differs = i < 0 || j < 0 || Math.abs(a.data[i] - b.data[j]) > threshold || Math.abs(a.data[i + 1] - b.data[j + 1]) > threshold || Math.abs(a.data[i + 2] - b.data[j + 2]) > threshold;
    if (differs) { if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; }
  }
  return x1 < 0 ? null : { x: x0, y: y0, width: x1 - x0 + 1, height: y1 - y0 + 1, sizes: [`${a.info.width}x${a.info.height}`, `${b.info.width}x${b.info.height}`] };
}

// Compares two summary.json files: identical, changed, non-deterministic (either side), missing.
export function compareSummaries(before, after) {
  const key = r => `${r.route}|${r.width}|${r.kind}`, a = new Map(before.map(r => [key(r), r])), b = new Map(after.map(r => [key(r), r]));
  const result = { identical: [], changed: [], nondeterministic: [], missing: [] };
  for (const k of new Set([...a.keys(), ...b.keys()])) {
    const x = a.get(k), y = b.get(k);
    if (!x || !y) result.missing.push(k);
    else if (!x.deterministic || !y.deterministic) result.nondeterministic.push(k);
    else (x.sha === y.sha ? result.identical : result.changed).push(k);
  }
  return result;
}

async function capture(options) {
  const { createRequire } = await import('node:module');
  // Prefer the target site's Playwright; fall back to this tooling checkout's (run from Baseline against any site).
  let chromium;
  for (const base of [path.join(process.cwd(), 'package.json'), import.meta.url]) { try { ({ chromium } = createRequire(base)('@playwright/test')); break; } catch {} }
  if (!chromium) throw Error('capture:routes needs @playwright/test and an installed Chromium (npx playwright install chromium).');
  mkdirSync(options.out, { recursive: true });
  const browser = await chromium.launch(), records = [], skipped = [], requestEvents = [];
  let currentRoute = null;
  try {
    for (const width of options.widths) {
      const context = await browser.newContext(contextOptionsForWidth(width, options));
      // On the context, so a page reopened after a skipped route is still recorded.
      if (options.recordRequests) context.on('request', request => { if (currentRoute) requestEvents.push({ route: currentRoute, resourceType: request.resourceType(), url: request.url() }); });
      let page = await context.newPage();
      for (const route of options.routes) for (let run = 0; run < options.repeat; run++) {
      currentRoute = route;
      // A watchdog per route: some pages never settle (an intro that loops, a script that blocks), and the
      // run hung with empty logs. Closing the page makes every pending step throw, so the route is SKIPPED.
      let timedOut = false;
      const watchdog = setTimeout(() => { timedOut = true; page.close().catch(() => {}); }, options.routeTimeout);
      try {
        const response = await page.goto(new URL(route, options.base).href, { waitUntil: 'load', timeout: 60000 });
        await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
        if (response && response.status() >= 400) throw Error(`HTTP ${response.status()}: the route answered with an error page`);
        if (isBotWall(await page.title(), await page.evaluate(() => document.body?.innerText ?? ''))) throw Error('a bot wall answered instead of the site');
        // A site that opens on a preloader or an intro is captured once it has settled.
        if (options.wait) await page.waitForTimeout(options.wait);
        // The first screen as it paints, before the walk below scrolls the page and the end-state step finishes
        // every animation. Time-based entrances get a moment to run; scroll-driven ones keep their load progress.
        let loadShot = null;
        if (options.motion) { await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(1500); loadShot = await page.screenshot(); }
        if (options.declineConsent) {
          for (const frame of page.frames()) {
            const button = frame.locator('button, [role="button"], a, input[type="button"], input[type="submit"]').filter({ hasText: DECLINE }).first();
            if (await button.count().catch(() => 0) && await button.isVisible().catch(() => false)) { await button.click({ timeout: 3000 }).catch(() => {}); await page.waitForTimeout(600); break; }
          }
        }
        if (options.hide.length) await page.addStyleTag({ content: `${options.hide.join(',')}{display:none!important}` });
        for (const file of options.css) await page.addStyleTag({ content: readFileSync(file, 'utf8') });
        for (const selector of options.click) { const target = page.locator(selector).first(); if (await target.count()) await target.click(); }
        await page.evaluate(async () => {
          await document.fonts.ready;
          // Slow enough for pages that load their pictures when they come into view (studio case studies).
          for (let y = 0; y < document.documentElement.scrollHeight; y += 400) { window.scrollTo({ top: y, left: 0, behavior: 'instant' }); await new Promise(r => setTimeout(r, 220)); }
          // Only images still waiting are made eager. An image with sizes="auto, …" must stay lazy: turning it eager
          // makes "auto" invalid, the browser picks another source, and a full-page capture paints the photograph blank.
          document.querySelectorAll('img[loading="lazy"]').forEach(img => { if (!img.complete && !/^\s*auto\b/i.test(img.getAttribute('sizes') ?? '')) img.loading = 'eager'; });
          await Promise.all([...document.images].map(img => img.complete ? null : new Promise(r => { img.onload = img.onerror = r; setTimeout(r, 8000); })));
          // A lazy image kept lazy (sizes="auto, …") that is not near the screen never decodes: wait four seconds at most.
          await Promise.all([...document.images].map(img => Promise.race([img.decode().catch(() => null), new Promise(r => setTimeout(r, 4000))])));
          window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
        });
        await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {});
        // Scroll-driven entrances are measured against the viewport at scroll 0, so a full-page shot shows
        // every object below the first screen in its start pose (invisible rows, flat drawings). Show the
        // page as a visitor sees it after scrolling: each finite animation at its end.
        await page.addStyleTag({ content: '*,*::before,*::after{animation-timeline:auto!important;animation-delay:0s!important}' });
        await page.evaluate(() => { for (const a of document.getAnimations()) { try { if (Number.isFinite(a.effect?.getComputedTiming().endTime)) a.finish(); } catch {} } });
        await page.waitForTimeout(500);
        const height = await page.evaluate(() => document.documentElement.scrollHeight);
        // Wider than the screen, even when `overflow-x: hidden` on html hides it from the visitor: the full-page
        // capture would show a wider, shifted page than anyone sees, so it is clipped to the viewport width.
        const viewportWidth = page.viewportSize().width;
        const overflowX = await page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body?.scrollWidth ?? 0) > document.documentElement.clientWidth + 1);
        // Which element reaches furthest past the right edge, so the warning says where to look.
        const overflowBy = overflowX ? await page.evaluate(() => {
          const edge = document.documentElement.clientWidth; let worst = null;
          for (const el of document.querySelectorAll('body *')) { const r = el.getBoundingClientRect(); if (r.width && r.right > edge + 1 && (!worst || r.right > worst.right)) worst = { right: r.right, el }; }
          if (!worst) return null;
          const el = worst.el; const cls = typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : '';
          return `${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}${cls} reaches ${Math.round(worst.right - edge)}px past the right edge`;
        }) : null;
        const shots = [['full', () => page.screenshot({ fullPage: true, timeout: 45000, clip: { x: 0, y: 0, width: viewportWidth, height } })]];
        if (loadShot) shots.unshift(['load', async () => loadShot]);
        for (const y of options.frames) if (y === 0 || y < height) shots.push([`frame-${y}`, async () => { await page.evaluate(v => window.scrollTo({ top: v, left: 0, behavior: 'instant' }), y); await page.waitForTimeout(250); return page.screenshot(); }]);
        for (const [kind, take] of shots) {
          let buffer;
          try { buffer = await take(); } catch (error) {
            if (kind !== 'full') throw error;
            if (run === 0) skipped.push({ route, width, kind, reason: 'the full-page capture took too long; the viewport frames are kept' });
            continue;
          }
          const first = records.find(r => r.route === route && r.width === width && r.kind === kind);
          if (run === 0) writeFileSync(path.join(options.out, shotName(route, width, kind)), buffer);
          // Keep a differing repeat so --compare can show where a non-deterministic page changes.
          else if (first && first.sha !== sha(buffer)) writeFileSync(path.join(options.out, shotName(route, width, kind).replace(/\.png$/, `-run${run + 1}.png`)), buffer);
          records.push({ route, width, kind, status: response?.status() ?? null, height, overflowX, overflowBy, sha: sha(buffer) });
        }
      } catch (error) {
        if (run === 0) skipped.push({ route, width, kind: 'page', reason: timedOut ? `no result within ${options.routeTimeout / 1000}s (--route-timeout)` : error.message.split('\n')[0] });
        if (page.isClosed()) page = await context.newPage();
        break;
      } finally { clearTimeout(watchdog); }
      }
      await context.close();
    }
  } finally { await browser.close(); }
  const summary = summarize(records);
  writeFileSync(path.join(options.out, 'summary.json'), JSON.stringify(summary, null, 1) + '\n');
  const requests = options.recordRequests ? aggregateRequests(requestEvents, { base: options.base }) : null;
  if (requests) writeFileSync(path.join(options.out, 'requests.json'), JSON.stringify(requests, null, 1) + '\n');
  return { summary, skipped, requests };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try {
    const options = parseArgs(process.argv.slice(2));
    if (!options.help && options.base) options.base = await reachableBase(options.base);
    if (options.help) {
      console.log('Usage: capture:routes -- --base <origin> --routes /,/contact --out <dir> [--widths 390,768,1440] [--frames 0,900,1800] [--repeat 2] [--hide "#dev-panel"] [--css overlay.css] [--click "[data-pause]"] [--decline-consent] [--wait 8000] [--route-timeout 180] [--motion] [--mobile-emulation] [--dpr 2] [--record-requests]\n       capture:routes -- --compare <before-dir> <after-dir>\n--record-requests writes requests.json: hosts and URLs requested per route for images, fonts, media, scripts and stylesheets.\nGit Bash: prefix with MSYS_NO_PATHCONV=1 when a route is "/".');
    } else if (options.compare) {
      const [a, b] = options.compare.map(dir => { const file = path.join(dir, 'summary.json'); if (!existsSync(file)) throw Error('No summary.json in ' + dir); return JSON.parse(readFileSync(file, 'utf8')); });
      const result = compareSummaries(a, b);
      console.log(`identical ${result.identical.length} · changed ${result.changed.length} · non-deterministic ${result.nondeterministic.length} · missing ${result.missing.length}`);
      const fileFor = (dir, key, suffix = '') => { const [route, width, kind] = key.split('|'); return path.join(dir, shotName(route, Number(width), kind).replace(/\.png$/, `${suffix}.png`)); };
      const describe = box => box ? ` (differs at x=${box.x} y=${box.y}, ${box.width}x${box.height}; sizes ${box.sizes.join(' → ')})` : '';
      for (const k of ['changed', 'nondeterministic', 'missing']) for (const item of result[k]) {
        let box = null;
        try {
          if (k === 'changed') box = await diffBox(fileFor(options.compare[0], item), fileFor(options.compare[1], item));
          if (k === 'nondeterministic') for (const dir of options.compare) { const second = fileFor(dir, item, '-run2'); if (existsSync(second)) { box = await diffBox(fileFor(dir, item), second); break; } }
        } catch { box = null; }
        console.log(`${k}: ${item}${describe(box)}`);
      }
      if (result.changed.length || result.missing.length) process.exitCode = 2;
    } else {
      const { summary, skipped, requests } = await capture(options);
      for (const r of summary) console.log(`${r.width} ${r.status} ${r.route} ${r.kind}${r.overflowX ? ` OVERFLOW-X${r.overflowBy ? ` (${r.overflowBy})` : ''}` : ''}${r.deterministic ? '' : ' NON-DETERMINISTIC'}`);
      for (const s of skipped) console.log(`${s.width} SKIPPED ${s.route} ${s.kind}: ${s.reason}`);
      if (requests) console.log(`requests.json: ${requests.routes.length} routes, external hosts: ${requests.externalHosts.join(', ') || 'none'}`);
      if (!summary.length || skipped.some(s => s.kind === 'page')) process.exitCode = 1;
    }
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
