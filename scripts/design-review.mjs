#!/usr/bin/env node
// Local browser-native element-pinned review server and CLI for Baseline HTML concepts and local Astro routes.
//
//   npm run design:review -- serve --dir audit/visual-concepts/round-1 [--port 4410] [--store <file>] [--open]
//   npm run design:review -- serve --proxy http://127.0.0.1:4321 [--port 4410] [--store audit/review-comments.json] [--open]
//   npm run design:review -- list [--store <file> | --dir <folder>] [--all] [--json]
//   npm run design:review -- ack <id...> [--store <file> | --dir <folder>] [--note "<text>"]
//   npm run design:review -- resolve <id...> [--store <file> | --dir <folder>] [--note "<text>"]
//   npm run design:review -- dismiss <id...> [--store <file> | --dir <folder>] [--note "<text>"]
//   npm run design:review -- reopen <id...> [--store <file> | --dir <folder>]
//   npm run design:review -- reply <id> "<text>" [--store <file> | --dir <folder>]
//   npm run design:review -- snapshot --id <comment-id> [--url <loopback-url>] [--store <file> | --dir <folder>]
//   npm run design:review -- wait [--store <file> | --dir <folder>] [--timeout <seconds>]
import { spawn } from 'node:child_process';
import { createReadStream, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, unlinkSync, watch, writeFileSync } from 'node:fs';
import { createServer, request as httpRequest } from 'node:http';
import { connect as netConnect } from 'node:net';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { CAPTURE_DIR_NAME, STRESS_PRESETS, captureCommentCrop, captureRouteThumbnail, normalizeStressPreset, sanitizeCapturePath } from './lib/review-capture.mjs';
import {
  REMIX_INTENT_TAGS,
  cleanVariants,
  isValidRemixId,
  isValidVariantKey,
  listVariantManifests,
  publishVariant,
  readVariantBundle,
  recordVariantDecision,
  variantsRootFor,
  verifyVariantRendered,
} from './lib/review-variants.mjs';
import { safeShellPath, renderReviewShell } from './lib/review-shell.mjs';
export { safeShellPath, renderReviewShell, STRESS_PRESETS };

export const QUICK_TAGS = Object.freeze([
  { id: 'keep', label: 'Keep / On track' },
  { id: 'too-generic', label: 'Too generic' },
  { id: 'too-busy', label: 'Too busy' },
  { id: 'too-wordy', label: 'Too wordy' },
  { id: 'wrong-tone', label: 'Wrong tone' },
  { id: 'off-brand', label: 'Off-brand' },
  { id: 'too-much-motion', label: 'Too much motion' },
  { id: 'spacing-off', label: 'Spacing off' },
]);
const ALLOWED_TAGS = new Set(QUICK_TAGS.map((item) => item.id));
const ALLOWED_DIRECTIONS = new Set(['approve', 'on_track', 'refine', 'rethink']);
const OVERLAY_URL = '/__review/overlay.js';
const OVERLAY_TAG = `<script src="${OVERLAY_URL}" defer></script>`;
const OVERLAY_PATH = fileURLToPath(new URL('./lib/review-overlay.js', import.meta.url));
const MAX_BODY_BYTES = 256 * 1024;
const ALLOWED_STATUSES = new Set(['open', 'acknowledged', 'resolved', 'dismissed']);
const ALLOWED_INTERACTION_STATES = new Set([':hover', ':focus', ':focus-visible', ':active']);

export function isActiveStatus(status) {
  return status !== 'resolved' && status !== 'dismissed';
}

export const TYPES = Object.freeze({
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.avif': 'image/avif', '.gif': 'image/gif', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff', '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml', '.ics': 'text/calendar; charset=utf-8', '.mp4': 'video/mp4', '.webm': 'video/webm',
});

export function isLoopbackProxyUrl(value) {
  let url;
  try { url = new URL(String(value)); } catch { return false; }
  if (url.protocol !== 'http:') return false;
  const host = url.hostname.toLowerCase();
  return host === '127.0.0.1' || host === 'localhost' || host === '[::1]' || host === '::1';
}

export function isLoopbackHost(hostHeader, port) {
  if (!hostHeader || !Number.isInteger(port)) return false;
  const normalized = String(hostHeader).trim().toLowerCase();
  return normalized === `127.0.0.1:${port}` || normalized === `localhost:${port}` || normalized === `[::1]:${port}`;
}

export function isLoopbackOrigin(originHeader, port) {
  if (!originHeader || !Number.isInteger(port)) return false;
  let url;
  try { url = new URL(String(originHeader)); } catch { return false; }
  if (url.protocol !== 'http:') return false;
  return isLoopbackHost(url.host, port);
}

export function parseArgs(argv) {
  if (!argv.length || argv.includes('--help') || argv.includes('-h')) return { help: true };
  const [command, ...rest] = argv;
  if (!['serve', 'list', 'ack', 'resolve', 'dismiss', 'reopen', 'reply', 'snapshot', 'variants', 'variant-publish', 'variant-clean', 'apply-token', 'wait'].includes(command)) {
    throw Error(`Unknown subcommand "${command}". Use serve, list, ack, resolve, dismiss, reopen, reply, snapshot, variants, variant-publish, variant-clean, apply-token or wait.`);
  }
  const out = { command, port: 4410, strictPort: false, noCapture: false, all: false, json: false, open: false, positional: [] };
  for (let i = 0; i < rest.length; i++) {
    const flag = rest[i];
    const value = () => {
      const next = rest[++i];
      if (next === undefined || next.startsWith('--')) throw Error(`Missing value for ${flag}`);
      return next;
    };
    if (flag === '--dir') out.dir = value();
    else if (flag === '--proxy') out.proxy = value();
    else if (flag === '--routes') out.routes = normalizeRoutesList(value());
    else if (flag === '--compare-url') out.compareUrl = value();
    else if (flag === '--port') out.port = Number(value());
    else if (flag === '--strict-port') out.strictPort = true;
    else if (flag === '--no-capture') out.noCapture = true;
    else if (flag === '--id') out.id = value();
    else if (flag === '--key') out.key = value();
    else if (flag === '--label') out.label = value();
    else if (flag === '--summary') out.summary = value();
    else if (flag === '--route') out.route = value();
    else if (flag === '--section') out.section = value();
    else if (flag === '--section-label') out.sectionLabel = value();
    else if (flag === '--mode') out.mode = value();
    else if (flag === '--position') out.position = value();
    else if (flag === '--html') out.html = value();
    else if (flag === '--css') out.css = value();
    else if (flag === '--url') out.url = value();
    else if (flag === '--store') out.store = value();
    else if (flag === '--var') out.varName = value();
    else if (flag === '--value') out.value = value();
    else if (flag === '--file') out.file = value();
    else if (flag === '--write') out.write = true;
    else if (flag === '--note') out.note = value();
    else if (flag === '--timeout') out.timeout = Number(value());
    else if (flag === '--open') out.open = true;
    else if (flag === '--all') out.all = true;
    else if (flag === '--json') out.json = true;
    else if (flag === '--verify') out.verify = true;
    else if (flag === '--strict') out.strict = true;
    else if (!flag.startsWith('--')) out.positional.push(flag);
    else throw Error(`Unknown option "${flag}" for ${command}.` + (command === 'reply' ? ' Usage: reply <id> "<text>" (or --note "<text>").' : ''));
  }
  if (out.open && command !== 'serve') throw Error('--open is only supported with serve.');
  if (out.strictPort && command !== 'serve') throw Error('--strict-port is only supported with serve.');
  if (out.dir && out.store === undefined && command !== 'serve') out.store = path.join(out.dir, 'review-comments.json');
  if (command === 'serve') {
    if (Boolean(out.dir) === Boolean(out.proxy)) throw Error('serve requires exactly one of --dir <folder> or --proxy <loopback-url>.');
    if (out.proxy && !isLoopbackProxyUrl(out.proxy)) throw Error('--proxy must be a loopback http:// URL (127.0.0.1, localhost or [::1]).');
    if (out.compareUrl && !/^https?:\/\//i.test(out.compareUrl)) throw Error('--compare-url must be an http:// or https:// URL.');
    if (!Number.isInteger(out.port) || out.port < 1024 || out.port > 65535) throw Error('--port must be an integer between 1024 and 65535.');
    out.store = out.store ?? (out.dir ? path.join(out.dir, 'review-comments.json') : path.join('audit', 'review-comments.json'));
  } else {
    out.store = out.store ?? path.join('audit', 'review-comments.json');
  }
  if ((command === 'resolve' || command === 'reopen' || command === 'ack' || command === 'dismiss') && out.positional.length === 0) {
    throw Error(`${command} requires one or more comment ids.`);
  }
  if (command === 'reply') {
    if (out.note && out.positional.length >= 1) {
      out.id = out.positional[0];
      out.text = out.note.trim();
    } else if (out.positional.length >= 2) {
      out.id = out.positional[0];
      out.text = out.positional.slice(1).join(' ').trim();
    } else {
      throw Error('reply requires <id> and <text> (or --note "<text>").');
    }
    if (!out.text) throw Error('reply text cannot be empty.');
  }
  if (command === 'snapshot') {
    if (!out.id && out.positional.length > 0) out.id = out.positional[0];
    if (!out.id) throw Error('snapshot requires --id <comment-id>.');
    if (out.url && !isLoopbackProxyUrl(out.url)) throw Error('--url must be a loopback http:// URL (127.0.0.1, localhost or [::1]).');
  }
  if (command === 'variant-publish') {
    if (!out.id || !isValidRemixId(out.id)) throw Error('variant-publish requires a valid --id <remix-id>.');
    if (!out.key || !isValidVariantKey(out.key)) throw Error('variant-publish requires --key <a-z>.');
    if (!out.html) throw Error('variant-publish requires --html <file>.');
    if (out.mode && out.mode !== 'replace' && out.mode !== 'insert') throw Error('--mode must be replace or insert.');
    if (out.position && out.position !== 'before' && out.position !== 'after') throw Error('--position must be before or after.');
    if (out.url && !isLoopbackProxyUrl(out.url)) throw Error('--url must be a loopback http:// URL (127.0.0.1, localhost or [::1]).');
  }
  if (command === 'variant-clean' && !out.all && (!out.id || !isValidRemixId(out.id))) {
    throw Error('variant-clean requires --id <remix-id> or --all.');
  }
  if (command === 'apply-token') {
    if (!out.varName || !/^--[a-z0-9-]+$/i.test(out.varName)) throw Error('apply-token requires --var <--token-name>.');
    if (out.value === undefined || !String(out.value).trim()) throw Error('apply-token requires --value "<css-value>".');
    if (!out.file) throw Error('apply-token requires --file <path-to-css>.');
  }
  if (command === 'wait' && out.timeout !== undefined && (!Number.isFinite(out.timeout) || out.timeout <= 0)) {
    throw Error('--timeout must be a positive number of seconds.');
  }
  return out;
}

export function resolveRequest(root, urlPath) {
  let decoded;
  try { decoded = decodeURIComponent(String(urlPath).split('?')[0].split('#')[0]); } catch { return null; }
  if (decoded.includes('\0')) return null;
  const base = path.resolve(root);
  const target = path.resolve(base, '.' + path.posix.normalize('/' + decoded.replace(/\\/g, '/')));
  if (target !== base && !target.startsWith(base + path.sep)) return null;
  return target;
}

export function stripAstroDevToolbar(html) {
  return String(html)
    .replace(/<script\b[^>]*\bsrc=["'][^"']*dev-toolbar\/entrypoint\.js[^"']*["'][^>]*>\s*<\/script>/gi, '')
    .replace(/<astro-dev-toolbar\b[^>]*>[\s\S]*?<\/astro-dev-toolbar>/gi, '');
}

export function injectOverlay(html) {
  const source = String(html);
  if (source.includes(OVERLAY_URL)) return source;
  const lower = source.toLowerCase();
  const bodyIdx = lower.lastIndexOf('</body>');
  if (bodyIdx !== -1) return source.slice(0, bodyIdx) + OVERLAY_TAG + source.slice(bodyIdx);
  const headIdx = lower.lastIndexOf('</head>');
  if (headIdx !== -1) return source.slice(0, headIdx) + OVERLAY_TAG + source.slice(headIdx);
  return source + OVERLAY_TAG;
}

export function relaxLoopbackCsp(cspHeader) {
  if (!cspHeader || typeof cspHeader !== 'string') return cspHeader;
  const directives = new Map();
  for (const part of cspHeader.split(';')) {
    const tokens = part.trim().split(/\s+/).filter(Boolean);
    if (!tokens.length) continue;
    const name = tokens[0].toLowerCase();
    directives.set(name, tokens.slice(1));
  }
  const ensureSelf = (name, extra = []) => {
    const base = directives.get(name) ?? (directives.get('default-src') ? [...directives.get('default-src')] : ["'self'"]);
    const next = base.filter((src) => src !== "'none'");
    if (!next.includes("'self'")) next.unshift("'self'");
    for (const token of extra) {
      if (!next.includes(token)) next.push(token);
    }
    directives.set(name, next);
  };
  if (directives.has('script-src') || directives.has('default-src')) ensureSelf('script-src');
  if (directives.has('connect-src') || directives.has('default-src')) ensureSelf('connect-src', ['ws://127.0.0.1:*', 'ws://localhost:*']);
  return [...directives.entries()].map(([name, sources]) => `${name} ${sources.join(' ')}`).join('; ');
}

export function emptyStore() {
  return { version: 1, nextId: 1, revision: 0, lastSentAt: null, direction: null, mark: null, sendNote: '', comments: [] };
}

function normalizeMarkValue(raw) {
  if (raw === undefined || raw === null || raw === '') return null;
  const num = Number(raw);
  if (!Number.isFinite(num) || num < 0 || num > 10) return null;
  return Math.round(num * 10) / 10;
}

const RETRYABLE_FS_CODES = new Set(['EPERM', 'EBUSY', 'EACCES']);
const SLEEP_BUF = new Int32Array(new SharedArrayBuffer(4));
function sleepSync(ms) {
  try { Atomics.wait(SLEEP_BUF, 0, 0, ms); } catch {}
}

export function readStore(storePath) {
  if (!existsSync(storePath)) return emptyStore();
  const delays = [15, 30, 60, 100];
  for (let attempt = 0; attempt <= delays.length; attempt++) {
    try {
      if (!existsSync(storePath)) return emptyStore();
      const raw = readFileSync(storePath, 'utf8');
      if (!raw.trim()) return emptyStore();
      const parsed = JSON.parse(raw);
      return {
        version: 1,
        nextId: Number.isInteger(parsed.nextId) && parsed.nextId > 0 ? parsed.nextId : 1,
        revision: Number.isInteger(parsed.revision) && parsed.revision >= 0 ? parsed.revision : 0,
        lastSentAt: typeof parsed.lastSentAt === 'string' ? parsed.lastSentAt : null,
        direction: ALLOWED_DIRECTIONS.has(parsed.direction) ? parsed.direction : null,
        mark: normalizeMarkValue(parsed.mark),
        sendNote: typeof parsed.sendNote === 'string' ? parsed.sendNote : '',
        comments: Array.isArray(parsed.comments) ? parsed.comments : [],
      };
    } catch (error) {
      if (error?.code === 'ENOENT') return emptyStore();
      const retryable = RETRYABLE_FS_CODES.has(error?.code) || error?.name === 'SyntaxError';
      if (!retryable || attempt === delays.length) throw error;
      sleepSync(delays[attempt]);
    }
  }
  return emptyStore();
}

export function writeStore(storePath, store) {
  const dir = path.dirname(path.resolve(storePath));
  mkdirSync(dir, { recursive: true });
  const tmp = path.join(dir, `.review-comments.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}.tmp`);
  writeFileSync(tmp, JSON.stringify(store, null, 2) + '\n', 'utf8');
  const delays = [15, 30, 60, 100, 150];
  try {
    for (let attempt = 0; attempt <= delays.length; attempt++) {
      try {
        renameSync(tmp, storePath);
        return;
      } catch (error) {
        if (!RETRYABLE_FS_CODES.has(error?.code) || attempt === delays.length) throw error;
        sleepSync(delays[attempt]);
      }
    }
  } catch (error) {
    try { unlinkSync(tmp); } catch {}
    throw error;
  }
}

export function listHtmlPages(dir) {
  if (!dir || !existsSync(dir)) return [];
  const pages = readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.html?$/i.test(entry.name))
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b));
  const idx = pages.indexOf('index.html');
  if (idx > 0) {
    pages.splice(idx, 1);
    pages.unshift('index.html');
  }
  return pages;
}

const SKIP_ROUTE_PREFIX_RE = /^\/(?:_emdash|_astro|_image|api|__review)\b/i;
const SKIP_ROUTE_EXT_RE = /\.(?:png|jpe?g|webp|avif|gif|svg|ico|css|js|mjs|json|xml|pdf|txt|woff2?|ttf|map|mp4|webm)$/i;
const MAX_ROUTE_FETCH_BYTES = 256 * 1024;
const MAX_DISCOVERED_ROUTES = 60;
export const MAX_OVERVIEW_ROUTES = 36;

export function normalizeRoutesList(raw) {
  const items = Array.isArray(raw) ? raw : String(raw ?? '').split(',');
  const out = [];
  const seen = new Set();
  for (const item of items) {
    const clean = String(item ?? '').trim().split('#')[0].split('?')[0];
    if (!clean) continue;
    if (clean.startsWith('//') || /^[a-z][a-z0-9+.-]*:/i.test(clean)) continue;
    const withSlash = clean.startsWith('/') ? clean : `/${clean}`;
    const norm = /^\/(?:index\.html?)?$/i.test(withSlash) ? '/' : withSlash;
    if (!seen.has(norm)) {
      seen.add(norm);
      out.push(norm);
    }
    if (out.length >= MAX_DISCOVERED_ROUTES) break;
  }
  return out;
}

export function routeToUrlPath(raw, source = 'proxy') {
  const s = String(raw ?? '/').trim();
  if (!s) return '/';
  if (source === 'dir') {
    if (/^\/?(?:index\.html?)?$/i.test(s)) return '/';
    return s.startsWith('/') ? s : `/${s}`;
  }
  const withSlash = s.startsWith('/') ? s : `/${s}`;
  return /^\/(?:index\.html?)?$/i.test(withSlash) ? '/' : withSlash;
}

export function filterOverviewCards(cards, filter = 'all') {
  const list = Array.isArray(cards) ? cards : [];
  const mode = String(filter ?? 'all').trim().toLowerCase();
  if (mode === 'notes' || mode === 'with-notes') {
    return list.filter((c) => Number(c.openNotes) > 0);
  }
  if (mode === 'issues' || mode === 'with-issues') {
    return list.filter((c) => {
      const status = Number(c.status);
      return (Number.isFinite(status) && (status === 0 || status >= 400))
        || Number(c.errorCount) > 0
        || Number(c.warnCount) > 0;
    });
  }
  return list;
}

function extractHtmlTitle(html) {
  const m = /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(String(html || ''));
  if (!m) return '';
  return m[1].replace(/\s+/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim().slice(0, 80);
}

export async function probeRouteStatuses(routes, { dir = null, proxy = null, source = 'proxy', timeoutMs = 2000, concurrency = 4 } = {}) {
  const list = Array.isArray(routes) ? routes.slice(0, MAX_OVERVIEW_ROUTES) : [];
  const results = new Array(list.length);
  let cursor = 0;
  const worker = async () => {
    while (cursor < list.length) {
      const idx = cursor++;
      const raw = list[idx];
      const urlPath = routeToUrlPath(raw, source);
      const canonical = normalizeRoute(urlPath);
      if (dir) {
        let file = resolveRequest(dir, urlPath);
        if (file && existsSync(file) && statSync(file).isDirectory()) file = path.join(file, 'index.html');
        if (!file || !existsSync(file) || !statSync(file).isFile()) {
          results[idx] = { path: canonical, url: urlPath, status: 404, title: '' };
          continue;
        }
        let title = '';
        try {
          const rawHtml = readFileSync(file, 'utf8').slice(0, 16384);
          title = extractHtmlTitle(rawHtml);
        } catch {}
        results[idx] = { path: canonical, url: urlPath, status: 200, title };
      } else if (proxy) {
        const res = await fetchLoopbackText(proxy, urlPath, timeoutMs);
        results[idx] = {
          path: canonical,
          url: urlPath,
          status: res.status,
          title: res.status >= 200 && res.status < 300 ? extractHtmlTitle(res.body.slice(0, 16384)) : '',
        };
      } else {
        results[idx] = { path: canonical, url: urlPath, status: 0, title: '' };
      }
    }
  };
  const workers = Array.from({ length: Math.min(Math.max(1, concurrency), list.length || 1) }, () => worker());
  await Promise.all(workers);
  return results;
}

function normalizeDiscoveredPath(raw, allowedOrigin) {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.startsWith('#') || /^(?:mailto|tel|javascript|data|blob):/i.test(trimmed)) return null;
  try {
    const u = new URL(trimmed, allowedOrigin);
    if (u.origin !== new URL(allowedOrigin).origin) return null;
    const pathname = u.pathname || '/';
    if (SKIP_ROUTE_PREFIX_RE.test(pathname) || SKIP_ROUTE_EXT_RE.test(pathname)) return null;
    return /^\/(?:index\.html?)?$/i.test(pathname) ? '/' : pathname;
  } catch {
    return null;
  }
}

export function extractSitemapPaths(xml, allowedOrigin = 'http://127.0.0.1') {
  const out = [];
  const seen = new Set();
  const re = /<loc>\s*([^<\s]+)\s*<\/loc>/gi;
  let m;
  while ((m = re.exec(String(xml || ''))) !== null) {
    const loc = m[1].replace(/&amp;/g, '&').trim();
    try {
      const u = new URL(loc);
      const pathname = u.pathname || '/';
      if (SKIP_ROUTE_PREFIX_RE.test(pathname) || SKIP_ROUTE_EXT_RE.test(pathname)) continue;
      const norm = /^\/(?:index\.html?)?$/i.test(pathname) ? '/' : pathname;
      if (!seen.has(norm)) { seen.add(norm); out.push(norm); }
    } catch {
      const norm = normalizeDiscoveredPath(loc, allowedOrigin);
      if (norm && !seen.has(norm)) { seen.add(norm); out.push(norm); }
    }
    if (out.length >= MAX_DISCOVERED_ROUTES) break;
  }
  return out;
}

export function extractNavPaths(html, allowedOrigin = 'http://127.0.0.1') {
  const out = [];
  const seen = new Set();
  const re = /<a\b[^>]*\bhref\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/gi;
  let m;
  while ((m = re.exec(String(html || ''))) !== null) {
    const href = (m[1] ?? m[2] ?? m[3] ?? '').replace(/&amp;/g, '&');
    const norm = normalizeDiscoveredPath(href, allowedOrigin);
    if (norm && !seen.has(norm)) { seen.add(norm); out.push(norm); }
    if (out.length >= MAX_DISCOVERED_ROUTES) break;
  }
  return out;
}

function fetchLoopbackText(targetOrigin, reqPath, timeoutMs = 2000) {
  return new Promise((resolve) => {
    const target = new URL(reqPath, targetOrigin);
    const req = httpRequest(target, { method: 'GET', timeout: timeoutMs, headers: { host: target.host } }, (res) => {
      if ((res.statusCode ?? 500) < 200 || (res.statusCode ?? 500) >= 300) {
        res.resume();
        resolve({ status: res.statusCode ?? 500, body: '' });
        return;
      }
      const chunks = [];
      let total = 0;
      res.on('data', (chunk) => {
        total += chunk.length;
        if (total <= MAX_ROUTE_FETCH_BYTES) chunks.push(chunk);
      });
      res.on('end', () => resolve({ status: res.statusCode ?? 200, body: Buffer.concat(chunks).toString('utf8') }));
    });
    req.on('timeout', () => { req.destroy(); resolve({ status: 0, body: '' }); });
    req.on('error', () => resolve({ status: 0, body: '' }));
    req.end();
  });
}

function sortRoutes(routes) {
  const unique = Array.from(new Set(routes)).slice(0, MAX_DISCOVERED_ROUTES);
  unique.sort((a, b) => a.localeCompare(b));
  const idx = unique.indexOf('/');
  if (idx > 0) { unique.splice(idx, 1); unique.unshift('/'); }
  return unique;
}

export async function discoverProxyPages(targetOrigin) {
  const found = ['/'];
  const [sm, smIdx, home, sg] = await Promise.all([
    fetchLoopbackText(targetOrigin, '/sitemap.xml'),
    fetchLoopbackText(targetOrigin, '/sitemap-index.xml'),
    fetchLoopbackText(targetOrigin, '/'),
    fetchLoopbackText(targetOrigin, '/_styleguide'),
  ]);
  if (sm.status === 200 && sm.body) found.push(...extractSitemapPaths(sm.body, targetOrigin));
  if (smIdx.status === 200 && smIdx.body) {
    const childRe = /<loc>\s*([^<\s]+)\s*<\/loc>/gi;
    const children = [];
    let cm;
    while ((cm = childRe.exec(smIdx.body)) !== null && children.length < 3) {
      try {
        const u = new URL(cm[1].trim());
        if (u.origin === new URL(targetOrigin).origin || /^https?:\/\/(127\.0\.0\.1|localhost)/i.test(u.origin)) {
          children.push(u.pathname + u.search);
        } else {
          children.push(u.pathname);
        }
      } catch {}
    }
    const childRes = await Promise.all(children.map((cp) => fetchLoopbackText(targetOrigin, cp)));
    for (const cr of childRes) {
      if (cr.status === 200 && cr.body) found.push(...extractSitemapPaths(cr.body, targetOrigin));
    }
  }
  if (home.status === 200 && home.body) found.push(...extractNavPaths(home.body, targetOrigin));
  if (sg.status === 200) found.push('/_styleguide');
  return sortRoutes(found);
}

export function openBrowserCommand(url, platform = process.platform) {
  if (platform === 'win32') return { command: 'cmd.exe', args: ['/c', 'start', '', url] };
  if (platform === 'darwin') return { command: 'open', args: [url] };
  return { command: 'xdg-open', args: [url] };
}

export function formatText(comments, label = 'review store', storeMeta = null) {
  const headerLines = [];
  if (storeMeta && typeof storeMeta === 'object') {
    const verdictParts = [];
    if (storeMeta.mark !== null && storeMeta.mark !== undefined) verdictParts.push(`mark ${storeMeta.mark}/10`);
    if (storeMeta.direction) {
      const hint = storeMeta.direction === 'rethink'
        ? ' (rethink from scratch: do not polish current layout)'
        : storeMeta.direction === 'approve'
          ? ' (approved / settled: lock this direction and carry it forward)'
          : '';
      verdictParts.push(`direction ${storeMeta.direction}${hint}`);
    }
    if (verdictParts.length) headerLines.push(`Verdict: ${verdictParts.join(' | ')}`);
    if (storeMeta.sendNote) headerLines.push(`Overall note: ${storeMeta.sendNote}`);
  }
  const header = headerLines.join('\n');

  const hiddenCount = Array.isArray(storeMeta?.comments)
    ? storeMeta.comments.filter((c) => !isActiveStatus(c.status)).length
    : 0;
  if (!comments.length) {
    if (hiddenCount > 0) {
      const hint = `${hiddenCount} resolved/dismissed; pass --all to view`;
      return header
        ? `${header}\n\n(No open comments; ${hint}.)`
        : `No comments to act on in ${label} (${hint}).`;
    }
    return header ? `${header}\n\n(No element comments.)` : `No comments to act on in ${label}.`;
  }
  const body = comments.map((comment, index) => {
    const vp = comment.viewport ? ` @ ${comment.viewport.width}×${comment.viewport.height}` : '';
    const paneTag = comment.pane ? ` [${comment.pane}]` : '';
    const scopeTag = comment.kind === 'site' || comment.scope === 'shared' ? ' [shared]' : '';
    const scrollTag = Number.isFinite(comment.scrollY) && comment.scrollY > 0 ? ` scrollY=${comment.scrollY}` : '';
    const box = comment.box ? `${comment.box.width}×${comment.box.height} at ${comment.box.x},${comment.box.y}` : null;
    const region = comment.region ? `${comment.region.width}×${comment.region.height} at ${comment.region.x},${comment.region.y}` : null;
    const nearbyList = Array.isArray(comment.nearby) && comment.nearby.length
      ? comment.nearby.map((item) => item.selector || item.label).filter(Boolean).join(', ')
      : '';
    const groupList = Array.isArray(comment.group) && comment.group.length > 1
      ? comment.group.map((item) => item.selector).filter(Boolean).join(', ')
      : '';
    const styleObj = comment.styles || (Array.isArray(comment.group) ? comment.group[0]?.styles : null);
    const stylesList = styleObj && typeof styleObj === 'object'
      ? Object.entries(styleObj).map(([k, v]) => `${k}=${v}`).join(', ')
      : '';
    const tagsList = Array.isArray(comment.tags) && comment.tags.length
      ? comment.tags.join(', ')
      : '';
    const remixLine = comment.kind === 'remix'
      ? `  remix:   ${comment.variantCount || 3} variants${Array.isArray(comment.intentTags) && comment.intentTags.length ? ` [${comment.intentTags.join(', ')}]` : ''}\n  guide:   read AGENTS.md Art Direction Record + target .astro source + .agents/skills/site-art-direction/references/section-remix.md; check A/B/C in Dual (1440 + 390) before handing off`
      : null;
    const mediaLine = Array.isArray(comment.mediaAssets) && comment.mediaAssets.length
      ? `  media:   ${comment.mediaAssets.join(' | ')}`
      : null;
    const orderLine = Array.isArray(comment.sectionOrder) && comment.sectionOrder.length
      ? `  order:   ${comment.sectionOrder.map((s, i) => `${i + 1}. ${s.label || s.selector}`).join(' -> ')}`
      : null;
    const insertLine = comment.kind === 'insert' && comment.insertSpec
      ? `  insert:  ${comment.insertSpec.sectionType} (${comment.variantCount || 3} variants) ${comment.insertSpec.position} ${comment.insertSpec.anchorSelector}${comment.insertSpec.anchorLabel ? ` (${comment.insertSpec.anchorLabel})` : ''}\n  guide:   publish previews with variant-publish --mode insert --position ${comment.insertSpec.position} --section "${comment.insertSpec.anchorSelector}" --id <id> --key a|b|c; check in Dual (1440 + 390)`
      : null;
    const sourceLine = (() => {
      const s = comment.source;
      if (!s || typeof s !== 'object') return null;
      const loc = s.file ? `${s.file}${s.line ? `:${s.line}${s.column ? `:${s.column}` : ''}` : ''}` : '';
      const island = s.island ? `${s.exportName ? `${s.exportName} @ ` : ''}${s.island}` : '';
      if (loc && island) return `  source:  ${loc} (island: ${island})`;
      if (loc) return `  source:  ${loc}`;
      if (island) return `  source:  island ${island}`;
      return null;
    })();
    const rt = comment.runtime && typeof comment.runtime === 'object' ? comment.runtime : null;
    const stateParts = [];
    if (Array.isArray(rt?.interactionState) && rt.interactionState.length) stateParts.push(rt.interactionState.join(' '));
    if (rt?.mediaState?.colorScheme) stateParts.push(rt.mediaState.colorScheme);
    if (rt?.mediaState?.reducedMotion) stateParts.push('reduced-motion');
    const stateLine = stateParts.length ? `  state:   ${stateParts.join(', ')}` : null;
    const a11yParts = [];
    if (rt?.a11y?.role) a11yParts.push(`role=${rt.a11y.role}`);
    if (rt?.a11y?.ariaLabel) a11yParts.push(`aria-label="${rt.a11y.ariaLabel}"`);
    if (rt?.a11y?.tabindex !== undefined && rt?.a11y?.tabindex !== '') a11yParts.push(`tabindex=${rt.a11y.tabindex}`);
    const a11yLine = a11yParts.length ? `  a11y:    ${a11yParts.join(' ')}` : null;
    const brokenLine = Array.isArray(rt?.brokenImages) && rt.brokenImages.length
      ? `  broken:  ${rt.brokenImages.join('; ')}`
      : null;
    const errorsLine = Array.isArray(rt?.recentErrors) && rt.recentErrors.length
      ? `  errors:  ${rt.recentErrors.join(' | ')}`
      : null;
    const tunerLines = Array.isArray(comment.tunerChanges) && comment.tunerChanges.length
      ? comment.tunerChanges.map((item) => `  change:  ${item.target} { ${item.property}: ${item.before} -> ${item.after} }`)
      : [];
    const copyLines = Array.isArray(comment.copyChanges) && comment.copyChanges.length
      ? comment.copyChanges.map((item) => `  copy:    ${item.selector}: "${item.before}" -> "${item.after}"`)
      : [];
    const lines = [
      `#${index + 1} ${comment.id} [${comment.status}] ${comment.page}${vp}${paneTag}${scopeTag}${scrollTag}`,
      `  element: ${comment.selector}${comment.label ? ` (${comment.label})` : ''}`,
      comment.sectionSelector ? `  section: ${comment.sectionSelector}${comment.sectionLabel ? ` (${comment.sectionLabel})` : ''}` : null,
      comment.stressPreset ? `  stress:  ${comment.stressPreset}` : null,
      comment.capture ? `  capture: ${comment.capture}` : null,
      sourceLine,
      comment.elementText ? `  text:    ${comment.elementText}` : null,
      box ? `  box:     ${box}` : null,
      region ? `  region:  ${region}` : null,
      nearbyList ? `  nearby:  ${nearbyList}` : null,
      groupList ? `  group:   ${groupList}` : null,
      stylesList ? `  styles:  ${stylesList}` : null,
      stateLine,
      a11yLine,
      brokenLine,
      errorsLine,
      tagsList ? `  tags:    ${tagsList}` : null,
      remixLine,
      mediaLine,
      orderLine,
      insertLine,
      ...tunerLines,
      ...copyLines,
      comment.text ? `  note:    ${comment.text}` : null,
    ];
    for (const reply of comment.replies ?? []) {
      lines.push(`  reply:   [${reply.author || 'agent'}] ${reply.text}`);
    }
    return lines.filter(Boolean).join('\n');
  }).join('\n\n');
  return header ? `${header}\n\n${body}` : body;
}

function sendJson(res, status, payload) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(JSON.stringify(payload));
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    let settled = false;
    req.on('data', (chunk) => {
      if (settled) return;
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        settled = true;
        req.resume();
        const err = Error('Payload too large');
        err.status = 413;
        reject(err);
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (settled) return;
      settled = true;
      const text = Buffer.concat(chunks).toString('utf8');
      if (!text.trim()) return resolve({});
      try { resolve(JSON.parse(text)); } catch {
        const err = Error('Invalid JSON');
        err.status = 400;
        reject(err);
      }
    });
    req.on('error', (err) => {
      if (settled) return;
      settled = true;
      reject(err);
    });
  });
}

function normalizeRoute(page) {
  const raw = String(page ?? '/').trim().slice(0, 300) || '/';
  if (raw === '*') return '*';
  return /^\/(?:index\.html?)?$/i.test(raw) ? '/' : raw;
}

const ALLOWED_KINDS = new Set(['element', 'group', 'region', 'tune', 'copy', 'remix', 'reorder', 'insert', 'site']);
const ALLOWED_STRESS_PRESETS = new Set(STRESS_PRESETS);
export const SECTION_TYPES = Object.freeze([
  'Testimonials', 'Pricing', 'FAQ', 'Proof / Stats', 'Feature split', 'Process',
  'Team', 'Gallery', 'CTA', 'Logo strip', 'Contact', 'Custom',
]);
const ALLOWED_SECTION_TYPES = new Set(SECTION_TYPES);
const ALLOWED_INTENT_TAGS = new Set(REMIX_INTENT_TAGS);
const STYLE_ALLOWLIST = ['fontSize', 'lineHeight', 'fontWeight', 'color', 'backgroundColor', 'padding', 'gap', 'borderRadius'];

export function sanitizeStyles(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const out = {};
  for (const key of STYLE_ALLOWLIST) {
    if (raw[key] === undefined || raw[key] === null) continue;
    const val = String(raw[key]).trim().slice(0, 80);
    if (val) out[key] = val;
  }
  return Object.keys(out).length ? out : undefined;
}

function sanitizeBox(raw) {
  if (!raw || !['x', 'y', 'width', 'height'].every((k) => Number.isFinite(Number(raw[k])))) return undefined;
  return { x: Math.round(Number(raw.x)), y: Math.round(Number(raw.y)), width: Math.round(Number(raw.width)), height: Math.round(Number(raw.height)) };
}

export function normalizeSourcePath(raw) {
  const str = String(raw ?? '').trim().replace(/\\/g, '/');
  if (!str) return '';
  const marker = /(?:^|\/)((?:profiles\/[^/]+\/project\/)?src\/.+)$/.exec(str);
  if (marker) return marker[1].slice(0, 260);
  if (/^[A-Za-z]:\//.test(str) || /^\/(?:Users|home|var|tmp|opt|mnt)\//i.test(str)) {
    const parts = str.split('/').filter(Boolean);
    return parts.slice(-3).join('/').slice(0, 260);
  }
  return str.slice(0, 260);
}

function sanitizeSource(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const file = normalizeSourcePath(raw.file);
  const island = normalizeSourcePath(raw.island);
  const exportName = raw.exportName ? String(raw.exportName).trim().slice(0, 80) : '';
  const line = Number.isInteger(Number(raw.line)) && Number(raw.line) > 0 ? Number(raw.line) : undefined;
  const column = Number.isInteger(Number(raw.column)) && Number(raw.column) > 0 ? Number(raw.column) : undefined;
  if (!file && !island) return undefined;
  return {
    ...(file ? { file } : {}),
    ...(line ? { line } : {}),
    ...(column ? { column } : {}),
    ...(island ? { island } : {}),
    ...(exportName ? { exportName } : {}),
  };
}

function sanitizeRuntime(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const interactionState = Array.isArray(raw.interactionState)
    ? Array.from(new Set(raw.interactionState.map((s) => String(s ?? '').trim()).filter((s) => ALLOWED_INTERACTION_STATES.has(s))))
    : undefined;
  let mediaState;
  if (raw.mediaState && typeof raw.mediaState === 'object' && !Array.isArray(raw.mediaState)) {
    const scheme = raw.mediaState.colorScheme === 'dark' || raw.mediaState.colorScheme === 'light' ? raw.mediaState.colorScheme : undefined;
    const reduced = typeof raw.mediaState.reducedMotion === 'boolean' ? raw.mediaState.reducedMotion : undefined;
    const dprNum = Number(raw.mediaState.dpr);
    const dpr = Number.isFinite(dprNum) && dprNum >= 0.5 && dprNum <= 6 ? Math.round(dprNum * 100) / 100 : undefined;
    if (scheme || reduced !== undefined || dpr !== undefined) {
      mediaState = { ...(scheme ? { colorScheme: scheme } : {}), ...(reduced !== undefined ? { reducedMotion: reduced } : {}), ...(dpr !== undefined ? { dpr } : {}) };
    }
  }
  let a11y;
  if (raw.a11y && typeof raw.a11y === 'object' && !Array.isArray(raw.a11y)) {
    const role = raw.a11y.role ? String(raw.a11y.role).trim().slice(0, 60) : '';
    const ariaLabel = raw.a11y.ariaLabel ? String(raw.a11y.ariaLabel).trim().slice(0, 120) : '';
    const tabindex = raw.a11y.tabindex !== undefined && raw.a11y.tabindex !== null && String(raw.a11y.tabindex).trim() !== ''
      ? String(raw.a11y.tabindex).trim().slice(0, 12)
      : '';
    if (role || ariaLabel || tabindex) {
      a11y = { ...(role ? { role } : {}), ...(ariaLabel ? { ariaLabel } : {}), ...(tabindex ? { tabindex } : {}) };
    }
  }
  const brokenImages = Array.isArray(raw.brokenImages)
    ? raw.brokenImages.slice(0, 5).map((item) => String(item ?? '').trim().slice(0, 200)).filter(Boolean)
    : undefined;
  const recentErrors = Array.isArray(raw.recentErrors)
    ? raw.recentErrors.slice(0, 5).map((item) => String(item ?? '').trim().slice(0, 200)).filter(Boolean)
    : undefined;
  const out = {
    ...(interactionState?.length ? { interactionState } : {}),
    ...(mediaState ? { mediaState } : {}),
    ...(a11y ? { a11y } : {}),
    ...(brokenImages?.length ? { brokenImages } : {}),
    ...(recentErrors?.length ? { recentErrors } : {}),
  };
  return Object.keys(out).length ? out : undefined;
}

export function sanitizeSendInput(body = {}) {
  const rawDirection = body.direction;
  let direction = null;
  if (rawDirection !== undefined && rawDirection !== null && rawDirection !== '') {
    const candidate = String(rawDirection).trim();
    if (!ALLOWED_DIRECTIONS.has(candidate)) return { error: 'Invalid direction.' };
    direction = candidate;
  }

  const rawMark = body.mark;
  let mark = null;
  if (rawMark !== undefined && rawMark !== null && rawMark !== '') {
    const parsed = Number(rawMark);
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > 10) {
      return { error: 'Mark must be a number between 0 and 10.' };
    }
    mark = Math.round(parsed * 10) / 10;
  }

  const rawNote = body.note !== undefined ? body.note : body.sendNote;
  const sendNote = typeof rawNote === 'string' ? rawNote.trim().slice(0, 600) : '';
  return { direction, mark, sendNote };
}

export function sanitizeCommentInput(body) {
  const text = String(body.text ?? '').trim();
  const tags = Array.isArray(body.tags)
    ? Array.from(new Set(body.tags.map((item) => String(item ?? '').trim()).filter((tag) => ALLOWED_TAGS.has(tag)))).slice(0, QUICK_TAGS.length)
    : undefined;
  const copyChanges = Array.isArray(body.copyChanges)
    ? body.copyChanges.slice(0, 40).map((item) => ({
      selector: String(item?.selector ?? '').trim().slice(0, 400),
      label: item?.label ? String(item.label).trim().slice(0, 120) : '',
      before: String(item?.before ?? '').trim().slice(0, 1000),
      after: String(item?.after ?? '').trim().slice(0, 1000),
    })).filter((item) => item.selector && item.before !== item.after)
    : undefined;
  const isSiteKind = body.kind === 'site' || body.scope === 'shared';
  const page = isSiteKind && (!body.page || body.page === '*') ? '*' : normalizeRoute(body.page);
  const scope = isSiteKind ? 'shared' : undefined;
  const rawStress = typeof body.stressPreset === 'string' ? body.stressPreset.trim().toLowerCase() : '';
  const stressPreset = rawStress && ALLOWED_STRESS_PRESETS.has(rawStress) && rawStress !== 'real' ? rawStress : undefined;
  const selector = String(body.selector ?? (isSiteKind ? 'site' : 'body')).slice(0, 400) || (isSiteKind ? 'site' : 'body');
  const label = body.label ? String(body.label).slice(0, 120) : '';
  const elementText = body.elementText ? String(body.elementText).slice(0, 200) : '';
  const viewport = body.viewport && Number.isFinite(Number(body.viewport.width)) && Number.isFinite(Number(body.viewport.height))
    ? { width: Math.round(Number(body.viewport.width)), height: Math.round(Number(body.viewport.height)) }
    : undefined;
  const box = sanitizeBox(body.box);
  const styles = sanitizeStyles(body.styles);
  const region = sanitizeBox(body.region);
  const nearby = Array.isArray(body.nearby)
    ? body.nearby.slice(0, 6).map((item) => ({
      selector: String(item?.selector ?? '').trim().slice(0, 400),
      label: item?.label ? String(item.label).trim().slice(0, 120) : '',
      elementText: item?.elementText ? String(item.elementText).trim().slice(0, 200) : '',
    })).filter((item) => item.selector)
    : undefined;
  const source = sanitizeSource(body.source);
  const runtime = sanitizeRuntime(body.runtime);
  const pane = ['desktop', 'phone', 'single'].includes(body.pane) ? body.pane : undefined;
  const sectionSelector = typeof body.sectionSelector === 'string' && body.sectionSelector.trim()
    ? body.sectionSelector.trim().slice(0, 260)
    : undefined;
  const sectionLabel = typeof body.sectionLabel === 'string' && body.sectionLabel.trim()
    ? body.sectionLabel.trim().slice(0, 80)
    : undefined;
  const scrollY = body.scrollY !== undefined && Number.isFinite(Number(body.scrollY)) && Number(body.scrollY) >= 0
    ? Math.min(200000, Math.round(Number(body.scrollY)))
    : undefined;
  const capture = sanitizeCapturePath(body.capture);
  const intentTags = Array.isArray(body.intentTags)
    ? Array.from(new Set(body.intentTags.map((item) => String(item ?? '').trim()).filter((tag) => ALLOWED_INTENT_TAGS.has(tag)))).slice(0, REMIX_INTENT_TAGS.length)
    : undefined;
  const variantCount = body.variantCount !== undefined
    ? (Number(body.variantCount) === 2 ? 2 : 3)
    : undefined;
  const mediaAssets = Array.isArray(body.mediaAssets)
    ? body.mediaAssets.slice(0, 8).map((u) => String(u ?? '').trim().slice(0, 320)).filter((u) => u && (/^\//.test(u) || /^https?:\/\//i.test(u)))
    : undefined;
  const sectionOrder = Array.isArray(body.sectionOrder)
    ? body.sectionOrder.slice(0, 40).map((s) => ({
      selector: String(s?.selector ?? '').trim().slice(0, 260),
      label: String(s?.label ?? '').trim().slice(0, 80),
    })).filter((s) => s.selector)
    : undefined;
  const insertSpec = body.insertSpec && typeof body.insertSpec === 'object'
    ? (() => {
      const anchorSelector = String(body.insertSpec.anchorSelector ?? '').trim().slice(0, 260);
      if (!anchorSelector) return undefined;
      const position = body.insertSpec.position === 'before' ? 'before' : 'after';
      const anchorLabel = String(body.insertSpec.anchorLabel ?? '').trim().slice(0, 80);
      const rawType = String(body.insertSpec.sectionType ?? '').trim();
      const sectionType = ALLOWED_SECTION_TYPES.has(rawType) ? rawType : 'Custom';
      return { position, anchorSelector, anchorLabel, sectionType };
    })()
    : undefined;
  const group = Array.isArray(body.group) && body.group.length > 1
    ? body.group.slice(0, 20).map((item) => {
      const itemStyles = sanitizeStyles(item?.styles);
      return {
        selector: String(item?.selector ?? '').slice(0, 400),
        label: item?.label ? String(item.label).slice(0, 120) : '',
        elementText: item?.elementText ? String(item.elementText).slice(0, 200) : '',
        box: sanitizeBox(item?.box),
        ...(itemStyles ? { styles: itemStyles } : {}),
      };
    }).filter((item) => item.selector)
    : undefined;
  const tunerChanges = Array.isArray(body.tunerChanges)
    ? body.tunerChanges.slice(0, 40).map((item) => ({
      target: String(item?.target ?? '').trim().slice(0, 200),
      property: String(item?.property ?? '').trim().slice(0, 120),
      before: String(item?.before ?? '').trim().slice(0, 120),
      after: String(item?.after ?? '').trim().slice(0, 120),
    })).filter((item) => item.target && item.property)
    : undefined;
  if (!text && !tags?.length && !intentTags?.length && !copyChanges?.length && !tunerChanges?.length && !sectionOrder?.length && !insertSpec) {
    return { error: 'Comment text is required.' };
  }
  const kind = ALLOWED_KINDS.has(body.kind)
    ? body.kind
    : (copyChanges?.length ? 'copy' : (group?.length > 1 ? 'group' : (region ? 'region' : (tunerChanges?.length ? 'tune' : 'element'))));
  return {
    kind,
    ...(scope ? { scope } : {}),
    ...(stressPreset ? { stressPreset } : {}),
    page,
    selector,
    label,
    elementText,
    viewport,
    box,
    ...(styles ? { styles } : {}),
    ...(source ? { source } : {}),
    ...(runtime ? { runtime } : {}),
    ...(pane ? { pane } : {}),
    ...(sectionSelector ? { sectionSelector } : {}),
    ...(sectionLabel ? { sectionLabel } : {}),
    ...(scrollY !== undefined ? { scrollY } : {}),
    ...(capture ? { capture } : {}),
    ...(intentTags?.length ? { intentTags } : {}),
    ...(variantCount ? { variantCount } : {}),
    ...(mediaAssets?.length ? { mediaAssets } : {}),
    ...(sectionOrder?.length ? { sectionOrder } : {}),
    ...(insertSpec ? { insertSpec } : {}),
    ...(region ? { region } : {}),
    ...(nearby?.length ? { nearby } : {}),
    ...(group?.length > 1 ? { group } : {}),
    ...(tags?.length ? { tags } : {}),
    ...(tunerChanges?.length ? { tunerChanges } : {}),
    ...(copyChanges?.length ? { copyChanges } : {}),
    text,
  };
}

function proxyRequest(req, res, targetOrigin) {
  const target = new URL(req.url || '/', targetOrigin);
  const headers = { ...req.headers, host: target.host };
  delete headers['accept-encoding'];
  delete headers.connection;

  const upstream = httpRequest(target, { method: req.method, headers }, (upstreamRes) => {
    const contentType = String(upstreamRes.headers['content-type'] ?? '');
    const isHtml = /\btext\/html\b/i.test(contentType);
    const outHeaders = { ...upstreamRes.headers, 'cache-control': 'no-store' };
    for (const cspKey of ['content-security-policy', 'content-security-policy-report-only']) {
      if (typeof outHeaders[cspKey] === 'string') outHeaders[cspKey] = relaxLoopbackCsp(outHeaders[cspKey]);
    }
    if (!isHtml || req.method === 'HEAD') {
      if (isHtml) delete outHeaders['content-length'];
      res.writeHead(upstreamRes.statusCode ?? 502, outHeaders);
      upstreamRes.pipe(res);
      return;
    }
    const chunks = [];
    upstreamRes.on('data', (chunk) => chunks.push(chunk));
    upstreamRes.on('end', () => {
      const injected = injectOverlay(stripAstroDevToolbar(Buffer.concat(chunks).toString('utf8')));
      delete outHeaders['content-length'];
      delete outHeaders['content-encoding'];
      res.writeHead(upstreamRes.statusCode ?? 200, outHeaders);
      res.end(injected);
    });
  });

  upstream.on('error', (error) => {
    if (!res.headersSent) {
      res.writeHead(502, { 'content-type': 'text/plain; charset=utf-8' });
      res.end(`Upstream proxy error: ${error.message}`);
    }
  });

  req.pipe(upstream);
}

export function createReviewServer({ dir = null, proxy = null, routes = null, compareUrl = '', port = 4410, store: storePath, noCapture = false, fallbackPort = false, maxPortOffset = 20 }) {
  if (Boolean(dir) === Boolean(proxy)) throw Error('Specify exactly one of dir or proxy.');
  if (proxy && !isLoopbackProxyUrl(proxy)) throw Error('Proxy target must be a loopback http:// URL.');
  const root = dir ? path.resolve(dir) : null;
  const explicitRoutes = Array.isArray(routes) && routes.length ? normalizeRoutesList(routes) : null;
  const resolvedStore = path.resolve(storePath);
  const storeDir = path.dirname(resolvedStore);
  const sseClients = new Set();
  let pageCache = { at: 0, pages: [] };
  let captureQueue = Promise.resolve();
  let thumbQueue = Promise.resolve();
  const scheduleCapture = (comment, boundPort) => {
    if (noCapture || !comment || !['element', 'group', 'region'].includes(comment.kind)) return;
    const baseUrl = `http://127.0.0.1:${boundPort}`;
    captureQueue = captureQueue.then(async () => {
      const result = await captureCommentCrop({ baseUrl, comment, storeDir });
      if (!result?.ok || !result.capture) return;
      const latest = readStore(resolvedStore);
      const target = latest.comments.find((item) => item.id === comment.id);
      if (!target) return;
      target.capture = result.capture;
      target.updatedAt = new Date().toISOString();
      latest.revision += 1;
      writeStore(resolvedStore, latest);
      broadcastStore(latest);
    }).catch(() => {});
  };
  let lastBroadcastRevision = readStore(resolvedStore).revision;
  const broadcastStore = (store) => {
    lastBroadcastRevision = store.revision;
    const payload = `event: store\ndata: ${JSON.stringify(store)}\n\n`;
    for (const client of sseClients) {
      if (client.writableEnded || client.destroyed) {
        sseClients.delete(client);
        continue;
      }
      try { client.write(payload); } catch { sseClients.delete(client); }
    }
  };
  const broadcastVariants = () => {
    const payload = `event: variants\ndata: ${JSON.stringify({ variants: listVariantManifests(storeDir) })}\n\n`;
    for (const client of sseClients) {
      if (client.writableEnded || client.destroyed) {
        sseClients.delete(client);
        continue;
      }
      try { client.write(payload); } catch { sseClients.delete(client); }
    }
  };
  const storeName = path.basename(resolvedStore);
  const variantsDir = variantsRootFor(storeDir);
  let storeWatcher = null;
  let variantWatcher = null;
  let watchTimer = null;
  let variantWatchTimer = null;
  try {
    mkdirSync(storeDir, { recursive: true });
    storeWatcher = watch(storeDir, (_eventType, filename) => {
      const changed = filename ? String(filename) : '';
      if (changed && changed === path.basename(variantsDir)) {
        clearTimeout(variantWatchTimer);
        variantWatchTimer = setTimeout(broadcastVariants, 80);
        return;
      }
      if (changed && changed !== storeName && !changed.startsWith('.review-comments.')) return;
      clearTimeout(watchTimer);
      watchTimer = setTimeout(() => {
        try {
          const latest = readStore(resolvedStore);
          if (latest.revision !== lastBroadcastRevision) broadcastStore(latest);
        } catch {}
      }, 60);
    });
    storeWatcher.unref?.();
    if (existsSync(variantsDir)) {
      variantWatcher = watch(variantsDir, { recursive: true }, () => {
        clearTimeout(variantWatchTimer);
        variantWatchTimer = setTimeout(broadcastVariants, 80);
      });
      variantWatcher.unref?.();
    }
  } catch {
    storeWatcher = null;
  }
  const sseKeepalive = setInterval(() => {
    for (const client of sseClients) {
      if (client.writableEnded || client.destroyed) {
        sseClients.delete(client);
        continue;
      }
      try { client.write(': keepalive\n\n'); } catch { sseClients.delete(client); }
    }
  }, 20_000);
  sseKeepalive.unref?.();

  let server;
  const handleApi = async (req, res, url, boundPort) => {
    const pathname = url.pathname;
    if (!isLoopbackHost(req.headers.host, boundPort)) return sendJson(res, 403, { error: 'Forbidden host' });
    if (req.method === 'GET' && pathname === '/__review/events') {
      res.writeHead(200, {
        'content-type': 'text/event-stream; charset=utf-8',
        'cache-control': 'no-cache, no-transform',
        connection: 'keep-alive',
        'x-content-type-options': 'nosniff',
      });
      res.write(`: connected\n\nevent: store\ndata: ${JSON.stringify(readStore(resolvedStore))}\n\nevent: variants\ndata: ${JSON.stringify({ variants: listVariantManifests(storeDir) })}\n\n`);
      sseClients.add(res);
      req.on('close', () => sseClients.delete(res));
      res.on('close', () => sseClients.delete(res));
      return;
    }
    if (req.method === 'GET' && pathname === '/__review/shell') {
      const html = renderReviewShell({
        path: url.searchParams.get('path') ?? '/',
        width: url.searchParams.get('w') ?? 390,
        dual: url.searchParams.get('dual') === '1',
        view: url.searchParams.get('view') === 'site' ? 'site' : 'page',
        density: ['1440', '390', 'both'].includes(url.searchParams.get('density')) ? url.searchParams.get('density') : '1440',
        stress: normalizeStressPreset(url.searchParams.get('stress') ?? 'real'),
        compareUrl,
      });
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      res.end(html);
      return;
    }
    if (req.method === 'GET' && pathname === OVERLAY_URL) {
      const script = readFileSync(OVERLAY_PATH, 'utf8');
      res.writeHead(200, { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-store' });
      res.end(script);
      return;
    }
    if (req.method === 'GET' && pathname === '/__review/pages') {
      if (explicitRoutes) return sendJson(res, 200, { pages: explicitRoutes, source: 'flag' });
      if (root) return sendJson(res, 200, { pages: listHtmlPages(root), source: 'dir' });
      const now = Date.now();
      if (now - pageCache.at > 10000 || !pageCache.pages.length) {
        pageCache = { at: now, pages: await discoverProxyPages(proxy) };
      }
      return sendJson(res, 200, { pages: pageCache.pages, source: 'proxy' });
    }
    if (req.method === 'GET' && pathname === '/__review/overview') {
      let pages = [];
      let source = 'proxy';
      if (explicitRoutes) {
        pages = explicitRoutes;
        source = 'flag';
      } else if (root) {
        pages = listHtmlPages(root);
        source = 'dir';
      } else {
        const now = Date.now();
        if (now - pageCache.at > 10000 || !pageCache.pages.length) {
          pageCache = { at: now, pages: await discoverProxyPages(proxy) };
        }
        pages = pageCache.pages;
      }
      const totalRoutes = pages.length;
      const truncated = totalRoutes > MAX_OVERVIEW_ROUTES;
      const sliced = pages.slice(0, MAX_OVERVIEW_ROUTES);
      const probed = await probeRouteStatuses(sliced, { dir: root, proxy, source });
      const store = readStore(resolvedStore);
      const activeComments = store.comments.filter((c) => isActiveStatus(c.status));
      const sharedNotes = activeComments.filter((c) => c.kind === 'site' || c.scope === 'shared').length;
      const routeCounts = new Map();
      for (const c of activeComments) {
        if (c.kind === 'site' || c.scope === 'shared') continue;
        const p = normalizeRoute(c.page);
        routeCounts.set(p, (routeCounts.get(p) || 0) + 1);
      }
      const routeItems = probed.map((item) => ({
        ...item,
        openNotes: routeCounts.get(item.path) || 0,
        sharedNotes,
      }));
      return sendJson(res, 200, {
        source,
        totalRoutes,
        truncated,
        sharedNotes,
        routes: routeItems,
      });
    }
    if (req.method === 'GET' && pathname === '/__review/thumb') {
      const rawPath = url.searchParams.get('path') ?? '/';
      const safePath = safeShellPath(rawPath);
      const width = Number(url.searchParams.get('w')) === 390 ? 390 : 1440;
      const stressPreset = normalizeStressPreset(url.searchParams.get('stress') ?? 'real');
      const force = url.searchParams.get('refresh') === '1';
      if (noCapture) return sendJson(res, 503, { error: 'Thumbnails disabled (--no-capture)' });
      const baseUrl = `http://127.0.0.1:${boundPort}`;
      const result = await new Promise((resolve) => {
        thumbQueue = thumbQueue.then(async () => {
          resolve(await captureRouteThumbnail({ baseUrl, routePath: safePath, width, stressPreset, storeDir, force }));
        }).catch((err) => resolve({ ok: false, reason: err?.message || 'thumb-failed' }));
      });
      if (!result?.ok || !result.file || !existsSync(result.file)) {
        return sendJson(res, result?.reason === 'playwright-unavailable' ? 503 : 500, { error: result?.reason || 'Thumbnail capture failed' });
      }
      res.writeHead(200, {
        'content-type': 'image/png',
        'cache-control': 'no-store',
        'x-content-type-options': 'nosniff',
        'x-br-thumb-cached': result.cached ? '1' : '0',
      });
      createReadStream(result.file).pipe(res);
      return;
    }
    if (req.method === 'GET' && pathname.startsWith('/__review/captures/')) {
      const file = path.basename(pathname);
      if (!/^[a-zA-Z0-9_-]{1,64}\.png$/.test(file)) return sendJson(res, 400, { error: 'Invalid capture name' });
      const fullPath = path.join(storeDir, CAPTURE_DIR_NAME, file);
      if (!existsSync(fullPath)) return sendJson(res, 404, { error: 'Capture not found' });
      res.writeHead(200, { 'content-type': 'image/png', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
      createReadStream(fullPath).pipe(res);
      return;
    }
    if (req.method === 'GET' && pathname === '/__review/variants') {
      return sendJson(res, 200, { variants: listVariantManifests(storeDir) });
    }
    const varMatch = /^\/__review\/variants\/([^/]+)\/([^/]+)$/.exec(pathname);
    if (req.method === 'GET' && varMatch) {
      const id = decodeURIComponent(varMatch[1]);
      const key = decodeURIComponent(varMatch[2]);
      if (!isValidRemixId(id) || !isValidVariantKey(key)) return sendJson(res, 400, { error: 'Invalid variant identifier' });
      const bundle = readVariantBundle(storeDir, id, key);
      if (!bundle) return sendJson(res, 404, { error: 'Variant not found' });
      return sendJson(res, 200, bundle);
    }
    if (req.method === 'GET' && pathname === '/__review/status') {
      return sendJson(res, 200, { sseClients: sseClients.size, revision: readStore(resolvedStore).revision });
    }
    if (req.method === 'GET' && pathname === '/__review/comments') {
      return sendJson(res, 200, readStore(resolvedStore));
    }

    if (!['POST', 'PATCH', 'DELETE'].includes(req.method ?? '')) return sendJson(res, 405, { error: 'Method not allowed' });
    if (!isLoopbackOrigin(req.headers.origin, boundPort)) return sendJson(res, 403, { error: 'Forbidden origin' });
    if (!/^application\/json\b/i.test(String(req.headers['content-type'] ?? ''))) {
      return sendJson(res, 403, { error: 'Content-Type must be application/json' });
    }

    let body = {};
    try { body = await readJsonBody(req); } catch (error) {
      return sendJson(res, error.status || 400, { error: error.message });
    }

    const store = readStore(resolvedStore);

    if (req.method === 'POST' && pathname === '/__review/comments') {
      const clean = sanitizeCommentInput(body);
      if (clean.error) return sendJson(res, 400, { error: clean.error });
      const now = new Date().toISOString();
      const comment = {
        id: `c-${store.nextId}`,
        status: 'open',
        createdAt: now,
        updatedAt: now,
        replies: [],
        ...clean,
      };
      store.nextId += 1;
      store.revision += 1;
      store.comments.push(comment);
      writeStore(resolvedStore, store);
      broadcastStore(store);
      scheduleCapture(comment, boundPort);
      return sendJson(res, 201, { comment, store });
    }

    if (req.method === 'POST' && pathname === '/__review/send') {
      const sendClean = sanitizeSendInput(body);
      if (sendClean.error) return sendJson(res, 400, { error: sendClean.error });
      if ('direction' in body) store.direction = sendClean.direction;
      if ('mark' in body) store.mark = sendClean.mark;
      if ('note' in body || 'sendNote' in body) store.sendNote = sendClean.sendNote;
      store.lastSentAt = new Date().toISOString();
      store.revision += 1;
      writeStore(resolvedStore, store);
      broadcastStore(store);
      return sendJson(res, 200, { ok: true, store });
    }

    const decMatch = /^\/__review\/variants\/([^/]+)\/decision$/.exec(pathname);
    if (req.method === 'POST' && decMatch) {
      const id = decodeURIComponent(decMatch[1]);
      let manifest;
      try {
        manifest = recordVariantDecision({ storeDir, id, action: body.action, key: body.key ?? null, note: body.note ?? '' });
      } catch (error) {
        return sendJson(res, 400, { error: error.message });
      }
      const now = new Date().toISOString();
      const summary = body.action === 'keep'
        ? `Keep variant ${String(body.key || '').toUpperCase()} for remix ${id} (${manifest.sectionLabel || manifest.sectionSelector || 'section'})`
        : body.action === 'iterate'
          ? `Iterate on remix ${id}${body.key ? ` from ${String(body.key).toUpperCase()}` : ''}`
          : `Discard remix ${id}`;
      store.comments.push({
        id: `c-${store.nextId}`,
        kind: 'remix',
        status: body.action === 'discard' ? 'dismissed' : 'open',
        createdAt: now,
        updatedAt: now,
        replies: [],
        page: manifest.route || '/',
        selector: manifest.sectionSelector || 'body',
        sectionSelector: manifest.sectionSelector || undefined,
        sectionLabel: manifest.sectionLabel || undefined,
        text: body.note ? `${summary}: ${String(body.note).trim()}` : summary,
      });
      store.nextId += 1;
      store.lastSentAt = now;
      store.revision += 1;
      writeStore(resolvedStore, store);
      broadcastStore(store);
      broadcastVariants();
      return sendJson(res, 200, { ok: true, manifest, variants: listVariantManifests(storeDir), store });
    }

    const match = /^\/__review\/comments\/([^/]+)$/.exec(pathname);
    if (!match) return sendJson(res, 404, { error: 'Unknown review endpoint' });
    const id = decodeURIComponent(match[1]);
    const index = store.comments.findIndex((item) => item.id === id);
    if (index === -1) return sendJson(res, 404, { error: `Unknown comment ${id}` });

    if (req.method === 'PATCH') {
      const target = store.comments[index];
      if (body.status !== undefined) {
        if (!ALLOWED_STATUSES.has(body.status)) return sendJson(res, 400, { error: 'Invalid status' });
        target.status = body.status;
      }
      if (body.text !== undefined) {
        const text = String(body.text).trim();
        if (!text && !(Array.isArray(target.tags) && target.tags.length) && !(Array.isArray(target.copyChanges) && target.copyChanges.length)) {
          return sendJson(res, 400, { error: 'Comment text cannot be empty' });
        }
        target.text = text;
      }
      if (body.reply !== undefined) {
        const replyText = String(body.reply).trim();
        if (!replyText) return sendJson(res, 400, { error: 'Reply text cannot be empty' });
        target.replies = Array.isArray(target.replies) ? target.replies : [];
        target.replies.push({ author: 'owner', text: replyText, createdAt: new Date().toISOString() });
      }
      target.updatedAt = new Date().toISOString();
      store.revision += 1;
      writeStore(resolvedStore, store);
      broadcastStore(store);
      return sendJson(res, 200, { comment: target, store });
    }

    if (req.method === 'DELETE') {
      store.comments.splice(index, 1);
      store.revision += 1;
      writeStore(resolvedStore, store);
      broadcastStore(store);
      return sendJson(res, 200, { deleted: id, store });
    }

    return sendJson(res, 404, { error: 'Not found' });
  };

  server = createServer(async (req, res) => {
    const url = new URL(req.url || '/', 'http://127.0.0.1');
    const boundPort = server.address()?.port ?? port;

    if (url.pathname.startsWith('/__review/')) {
      try { await handleApi(req, res, url, boundPort); } catch (error) {
        if (!res.headersSent) sendJson(res, 500, { error: error.message });
      }
      return;
    }

    if (proxy) return proxyRequest(req, res, proxy);

    let file = resolveRequest(root, url.pathname);
    if (file && existsSync(file) && statSync(file).isDirectory()) file = path.join(file, 'index.html');
    if (!file || !existsSync(file) || !statSync(file).isFile()) {
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }
    const ext = path.extname(file).toLowerCase();
    const contentType = TYPES[ext] ?? 'application/octet-stream';
    if (ext === '.html' || ext === '.htm') {
      const html = injectOverlay(readFileSync(file, 'utf8'));
      res.writeHead(200, { 'content-type': contentType, 'cache-control': 'no-store' });
      res.end(html);
      return;
    }
    res.writeHead(200, { 'content-type': contentType, 'cache-control': 'no-store' });
    createReadStream(file).pipe(res);
  });

  server.on('close', () => {
    try { storeWatcher?.close(); } catch {}
    try { variantWatcher?.close(); } catch {}
    clearTimeout(watchTimer);
    clearTimeout(variantWatchTimer);
  });

  if (proxy) {
    const upstreamTarget = new URL(proxy);
    const upgradeSockets = new Set();
    server.on('close', () => {
      for (const s of upgradeSockets) s.destroy();
      upgradeSockets.clear();
    });
    server.on('upgrade', (req, socket, head) => {
      const boundPort = server.address()?.port ?? port;
      if (!isLoopbackHost(req.headers.host, boundPort)) {
        socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
        socket.destroy();
        return;
      }
      upgradeSockets.add(socket);
      const upstreamSocket = netConnect(Number(upstreamTarget.port) || 80, upstreamTarget.hostname, () => {
        let raw = `${req.method || 'GET'} ${req.url || '/'} HTTP/${req.httpVersion || '1.1'}\r\n`;
        for (let i = 0; i < req.rawHeaders.length; i += 2) {
          const name = req.rawHeaders[i];
          const val = name.toLowerCase() === 'host' ? upstreamTarget.host : req.rawHeaders[i + 1];
          raw += `${name}: ${val}\r\n`;
        }
        raw += '\r\n';
        upstreamSocket.write(raw);
        if (head && head.length) upstreamSocket.write(head);
        socket.pipe(upstreamSocket);
        upstreamSocket.pipe(socket);
      });
      upgradeSockets.add(upstreamSocket);
      const cleanup = () => {
        upgradeSockets.delete(socket);
        upgradeSockets.delete(upstreamSocket);
        if (!socket.destroyed) socket.destroy();
        if (!upstreamSocket.destroyed) upstreamSocket.destroy();
      };
      socket.on('error', cleanup);
      socket.on('close', cleanup);
      upstreamSocket.on('error', cleanup);
      upstreamSocket.on('close', cleanup);
    });
  }

  server.on('close', () => {
    clearInterval(sseKeepalive);
    clearTimeout(watchTimer);
    try { storeWatcher?.close(); } catch {}
    for (const client of sseClients) {
      try { client.end(); } catch {}
    }
    sseClients.clear();
  });

  server.getSseClientCount = () => sseClients.size;

  let attemptPort = port;
  const maxPort = Math.min(65535, port + Math.max(0, maxPortOffset));
  const rawEmit = server.emit.bind(server);
  server.emit = function emitWithPortFallback(event, ...args) {
    if (event === 'error' && fallbackPort && port > 0 && args[0]?.code === 'EADDRINUSE' && attemptPort < maxPort) {
      attemptPort += 1;
      server.listen(attemptPort, '127.0.0.1');
      return true;
    }
    return rawEmit(event, ...args);
  };

  server.listen(attemptPort, '127.0.0.1');
  return server;
}

function updateComments(storePath, updater) {
  const store = readStore(storePath);
  const result = updater(store);
  store.revision += 1;
  writeStore(storePath, store);
  return result;
}

async function waitCommand(options) {
  const start = readStore(options.store);
  const startSent = start.lastSentAt;
  const deadline = options.timeout ? Date.now() + options.timeout * 1000 : Infinity;

  while (Date.now() <= deadline) {
    const current = readStore(options.store);
    const hasNewSend = current.lastSentAt !== startSent;
    if (hasNewSend) {
      const open = current.comments.filter((c) => isActiveStatus(c.status));
      console.log(formatText(open, options.store, current));
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw Error(`Timed out after ${options.timeout}s waiting for review feedback in ${options.store}.`);
}

export function applyTokenToCssFile({ filePath, varName, value, write = false }) {
  if (!/^--[a-z0-9-]+$/i.test(String(varName || ''))) {
    throw Error(`Invalid CSS custom property name: ${varName}`);
  }
  const cleanVal = String(value ?? '').trim();
  if (!cleanVal || /[\r\n;{}]/.test(cleanVal)) {
    throw Error(`Invalid CSS value for ${varName}`);
  }
  const abs = path.resolve(filePath);
  if (!existsSync(abs)) throw Error(`CSS file not found: ${abs}`);
  const source = readFileSync(abs, 'utf8');
  const escaped = varName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`(${escaped}\\s*:\\s*)([^;\\r\\n}]+)(;)`, 'g');
  const matches = [...source.matchAll(re)];
  if (!matches.length) throw Error(`Token ${varName} not found in ${filePath}`);
  if (matches.length > 1) throw Error(`Token ${varName} appears ${matches.length} times in ${filePath}; edit manually to avoid ambiguity.`);
  const before = matches[0][2].trim();
  const next = source.replace(re, `$1${cleanVal}$3`);
  if (write && next !== source) {
    writeFileSync(abs, next, 'utf8');
  }
  return { file: abs, varName, before, after: cleanVal, changed: next !== source, wrote: Boolean(write && next !== source) };
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    console.log([
      'Usage:',
      '  npm run design:review -- serve --dir <folder> [--port 4410] [--routes /,/about] [--strict-port] [--store <file>] [--open]',
      '  npm run design:review -- serve --proxy <loopback-url> [--port 4410] [--routes /,/about] [--strict-port] [--store <file>] [--open]',
      '  npm run design:review -- list [--store <file> | --dir <folder>] [--all] [--json]',
      '  npm run design:review -- ack <id...> [--store <file> | --dir <folder>] [--note "<text>"]',
      '  npm run design:review -- resolve <id...> [--store <file> | --dir <folder>] [--note "<text>"]',
      '  npm run design:review -- dismiss <id...> [--store <file> | --dir <folder>] [--note "<text>"]',
      '  npm run design:review -- reopen <id...> [--store <file> | --dir <folder>]',
      '  npm run design:review -- reply <id> "<text>" [--store <file> | --dir <folder>]',
      '  npm run design:review -- snapshot --id <comment-id> [--url <loopback-url>] [--store <file> | --dir <folder>]',
      '  npm run design:review -- variants [--store <file> | --dir <folder>] [--json]',
      '  npm run design:review -- variant-publish --id <remix-id> --key <a-z> --html <file> [--css <file>] [--label "..."] [--summary "..."] [--route "/"] [--section "<selector>"] [--section-label "..."] [--mode replace|insert] [--position before|after] [--verify] [--strict] [--url http://127.0.0.1:<port>/] [--store <file> | --dir <folder>]',
      '  npm run design:review -- variant-clean (--id <remix-id> | --all) [--store <file> | --dir <folder>]',
      '  npm run design:review -- apply-token --var <--token> --value "<css-value>" --file <path> [--write]',
      '  npm run design:review -- wait [--store <file> | --dir <folder>] [--timeout <seconds>]',
    ].join('\n'));
    return;
  }

  if (options.command === 'serve') {
    if (options.dir && (!existsSync(options.dir) || !statSync(options.dir).isDirectory())) {
      throw Error(`--dir ${options.dir} is not a folder.`);
    }
    const server = createReviewServer({ ...options, fallbackPort: !options.strictPort });
    const shutdown = () => {
      server.close(() => process.exit(0));
      setTimeout(() => process.exit(0), 1500).unref();
    };
    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
    server.on('listening', () => {
      const boundPort = server.address()?.port ?? options.port;
      const target = options.dir ? path.resolve(options.dir) : options.proxy;
      const reviewUrl = `http://127.0.0.1:${boundPort}/`;
      const portNote = boundPort !== options.port ? ` (requested ${options.port} was busy)` : '';
      console.log(`Serving review for ${target} on ${reviewUrl}${portNote} (store: ${path.resolve(options.store)}, pid: ${process.pid})`);
      if (options.open && server.getSseClientCount() === 0) {
        const { command, args } = openBrowserCommand(reviewUrl);
        spawn(command, args, { stdio: 'ignore', detached: true }).unref();
      }
    });
    server.on('error', (error) => {
      console.error(error.code === 'EADDRINUSE' ? `Port ${options.port} is in use: pick another with --port.` : error.message);
      process.exitCode = 1;
    });
    return;
  }

  if (options.command === 'list') {
    const store = readStore(options.store);
    const shown = store.comments.filter((c) => options.all || isActiveStatus(c.status));
    console.log(options.json ? JSON.stringify({ store: options.store, ...store, comments: shown }, null, 2) : formatText(shown, options.store, store));
    return;
  }

  if (options.command === 'resolve' || options.command === 'reopen' || options.command === 'ack' || options.command === 'dismiss') {
    const statusMap = { resolve: 'resolved', reopen: 'open', ack: 'acknowledged', dismiss: 'dismissed' };
    const nextStatus = statusMap[options.command];
    const changes = updateComments(options.store, (store) => {
      const updated = [];
      for (const id of options.positional) {
        const comment = store.comments.find((item) => item.id === id);
        if (!comment) throw Error(`No comment ${id} in ${options.store}`);
        const prev = comment.status;
        comment.status = nextStatus;
        comment.updatedAt = new Date().toISOString();
        if (options.note) {
          comment.replies = Array.isArray(comment.replies) ? comment.replies : [];
          comment.replies.push({ author: 'agent', text: options.note, createdAt: comment.updatedAt });
        }
        updated.push(`${id}: ${prev} -> ${nextStatus}`);
      }
      return updated;
    });
    for (const line of changes) console.log(line);
    return;
  }

  if (options.command === 'reply') {
    updateComments(options.store, (store) => {
      const comment = store.comments.find((item) => item.id === options.id);
      if (!comment) throw Error(`No comment ${options.id} in ${options.store}`);
      comment.replies = Array.isArray(comment.replies) ? comment.replies : [];
      const now = new Date().toISOString();
      comment.replies.push({ author: 'agent', text: options.text, createdAt: now });
      comment.updatedAt = now;
    });
    console.log(`${options.id}: reply added`);
    return;
  }

  if (options.command === 'snapshot') {
    const store = readStore(options.store);
    const comment = store.comments.find((item) => item.id === options.id);
    if (!comment) throw Error(`No comment ${options.id} in ${options.store}`);
    const baseUrl = options.url || `http://127.0.0.1:${options.port}`;
    const result = await captureCommentCrop({ baseUrl, comment, storeDir: path.dirname(path.resolve(options.store)) });
    if (!result.ok) throw Error(`Snapshot failed (${result.reason}).`);
    updateComments(options.store, (latest) => {
      const target = latest.comments.find((item) => item.id === options.id);
      if (target) {
        target.capture = result.capture;
        target.updatedAt = new Date().toISOString();
      }
    });
    console.log(`${options.id}: saved ${result.capture}`);
    return;
  }

  if (options.command === 'variants') {
    const list = listVariantManifests(path.dirname(path.resolve(options.store)));
    if (options.json) {
      console.log(JSON.stringify({ variants: list }, null, 2));
    } else if (!list.length) {
      console.log('No active section remixes.');
    } else {
      for (const m of list) {
        const chosen = m.chosen ? ` chosen=${m.chosen}` : '';
        console.log(`${m.id} [${m.status}] ${m.route} ${m.sectionLabel || m.sectionSelector}${chosen}`);
        for (const v of m.variants || []) console.log(`  ${v.key}: ${v.label}${v.summary ? ` - ${v.summary}` : ''}`);
      }
    }
    return;
  }

  if (options.command === 'variant-publish') {
    const html = readFileSync(path.resolve(options.html), 'utf8');
    const css = options.css ? readFileSync(path.resolve(options.css), 'utf8') : '';
    const manifest = publishVariant({
      storeDir: path.dirname(path.resolve(options.store)),
      id: options.id,
      key: options.key,
      label: options.label,
      summary: options.summary,
      route: options.route || '/',
      sectionSelector: options.section || '',
      sectionLabel: options.sectionLabel || '',
      mode: options.mode || 'replace',
      insertPosition: options.position || 'after',
      html,
      css,
    });
    const published = manifest.variants.find((v) => v.key === options.key);
    const allWarnings = [...(published?.warnings || [])];
    if (options.verify || options.strict) {
      const renderCheck = await verifyVariantRendered({
        html,
        css,
        remixId: options.id,
        key: options.key,
        url: options.url || null,
        sectionSelector: options.section || '',
      });
      if (renderCheck.skipped) allWarnings.push(`Rendered check skipped (${renderCheck.reason}).`);
      else allWarnings.push(...renderCheck.warnings);
    }
    console.log(`${manifest.id}:${options.key} published (${manifest.variants.length} variant(s))`);
    if (options.verify) {
      console.log(`Verified rendered variant at 390px and 1440px (${allWarnings.length} warning(s)).`);
    }
    for (const w of allWarnings) console.warn(`Warning: ${w}`);
    if (options.strict && allWarnings.length > 0) {
      throw Error(`variant-publish --strict failed with ${allWarnings.length} warning(s).`);
    }
    return;
  }

  if (options.command === 'variant-clean') {
    const res = cleanVariants({
      storeDir: path.dirname(path.resolve(options.store)),
      id: options.id || null,
      all: Boolean(options.all),
    });
    console.log(`Cleaned variants: ${res.removed}`);
    return;
  }

  if (options.command === 'apply-token') {
    const res = applyTokenToCssFile({
      filePath: options.file,
      varName: options.varName,
      value: options.value,
      write: Boolean(options.write),
    });
    const mode = res.wrote ? 'UPDATED' : 'DRY-RUN';
    console.log(`[${mode}] ${res.file}: ${res.varName}: ${res.before} -> ${res.after}`);
    return;
  }

  if (options.command === 'wait') {
    await waitCommand(options);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((error) => { console.error(`design:review: ${error.message}`); process.exitCode = 1; });
}
