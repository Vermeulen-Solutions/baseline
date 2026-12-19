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
import { CAPTURE_DIR_NAME, captureCommentCrop, sanitizeCapturePath } from './lib/review-capture.mjs';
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
} from './lib/review-variants.mjs';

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
    else if (!flag.startsWith('--')) out.positional.push(flag);
    else throw Error(`Unknown option: ${flag}`);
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
    if (out.positional.length < 2) throw Error('reply requires <id> and <text>.');
    out.id = out.positional[0];
    out.text = out.positional.slice(1).join(' ').trim();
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

export function safeShellPath(value) {
  const raw = String(value ?? '/').trim();
  if (!raw || raw.startsWith('//') || /^[a-z][a-z0-9+.-]*:/i.test(raw)) return '/';
  const noHash = raw.split('#')[0];
  const normalized = noHash.startsWith('/') ? noHash : `/${noHash}`;
  return /^\/(?:index\.html?)?$/i.test(normalized) ? '/' : normalized;
}

const escHtml = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function renderReviewShell({ path: rawPath = '/', width = 390, dual = false, compareUrl = '' } = {}) {
  const targetPath = safeShellPath(rawPath);
  const hasWidth = width !== undefined && width !== null && String(width).trim() !== '';
  const parsedWidth = hasWidth ? Number(width) : NaN;
  const w = Number.isFinite(parsedWidth) ? Math.min(1600, Math.max(320, Math.round(parsedWidth))) : 390;
  const safeCompare = compareUrl && /^https?:\/\//i.test(String(compareUrl)) ? String(compareUrl).trim() : '';
  const isDual = Boolean(dual);
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Baseline Review · ${escHtml(targetPath)}</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      height: 100dvh;
      background: #111113;
      color: #f4f4f5;
      font: 400 13px/1.4 system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      display: flex;
      flex-direction: column;
      overflow: hidden;
    }
    .bar {
      position: sticky;
      top: 0;
      z-index: 20;
      min-height: 48px;
      height: auto;
      padding: 8px 16px;
      background: rgba(24, 24, 27, 0.96);
      border-bottom: 1px solid rgba(255, 255, 255, 0.12);
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 10px 16px;
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 10px;
      min-width: 0;
      max-width: 100%;
    }
    .dot {
      width: 8px;
      height: 8px;
      border-radius: 999px;
      background: #f59e0b;
      box-shadow: 0 0 0 3px rgba(245, 158, 11, 0.22);
      flex: 0 0 auto;
    }
    .brand-title { font-weight: 600; color: #e4e4e7; white-space: nowrap; }
    .route {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 12px;
      color: #d4d4d8;
      background: rgba(255, 255, 255, 0.06);
      border: 1px solid rgba(255, 255, 255, 0.12);
      padding: 3px 10px;
      border-radius: 999px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      max-width: min(36vw, 340px);
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    .route:hover { background: rgba(255, 255, 255, 0.12); color: #fff; }
    .route:focus-visible { outline: 2px solid #f59e0b; outline-offset: 2px; }
    .route-pop {
      position: fixed;
      top: 56px;
      left: 16px;
      z-index: 45;
      width: min(340px, calc(100vw - 32px));
      max-height: min(420px, calc(100dvh - 120px));
      display: flex;
      flex-direction: column;
      gap: 8px;
      background: #18181b;
      border: 1px solid rgba(255, 255, 255, 0.16);
      border-radius: 12px;
      padding: 10px;
      box-shadow: 0 18px 48px rgba(0, 0, 0, 0.55);
    }
    .route-pop[hidden] { display: none; }
    .route-search {
      width: 100%;
      height: 30px;
      padding: 0 10px;
      border-radius: 8px;
      border: 1px solid rgba(255, 255, 255, 0.14);
      background: rgba(255, 255, 255, 0.06);
      color: #f4f4f5;
      font: inherit;
      font-size: 12px;
    }
    .route-list {
      list-style: none;
      margin: 0;
      padding: 0;
      overflow-y: auto;
      display: grid;
      gap: 2px;
    }
    .route-item {
      width: 100%;
      text-align: left;
      padding: 6px 9px;
      border-radius: 7px;
      border: 0;
      background: transparent;
      color: #e4e4e7;
      font: 400 12px/1.3 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      cursor: pointer;
    }
    .route-item:hover { background: rgba(255, 255, 255, 0.1); }
    .route-item[aria-current="page"] { background: rgba(245, 158, 11, 0.18); color: #fcd34d; }
    .route-custom { display: flex; gap: 6px; border-top: 1px solid rgba(255, 255, 255, 0.1); padding-top: 8px; }
    .controls { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
    .size {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-variant-numeric: tabular-nums;
      font-size: 11px;
      color: #a1a1aa;
    }
    .widths {
      display: inline-flex;
      align-items: center;
      gap: 2px;
      padding: 3px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.06);
      border: 1px solid rgba(255, 255, 255, 0.12);
    }
    .wbtn {
      height: 26px;
      padding: 0 11px;
      border-radius: 999px;
      border: 0;
      background: transparent;
      color: #d4d4d8;
      font: inherit;
      font-size: 12px;
      cursor: pointer;
      white-space: nowrap;
      display: inline-flex;
      align-items: center;
      gap: 5px;
    }
    .wbtn:hover { background: rgba(255, 255, 255, 0.1); color: #ffffff; }
    .wbtn:focus-visible { outline: 2px solid #f59e0b; outline-offset: 2px; }
    .wbtn[aria-pressed="true"] { background: #f59e0b; color: #18181b; font-weight: 600; }
    .diag-pill { border: 1px solid rgba(255, 255, 255, 0.14); background: rgba(255, 255, 255, 0.05); }
    .diag-pill[data-level="ok"] { color: #86efac; border-color: rgba(74, 222, 128, 0.35); }
    .diag-pill[data-level="warn"] { color: #fde68a; border-color: rgba(245, 158, 11, 0.55); background: rgba(245, 158, 11, 0.12); }
    .diag-pop {
      position: fixed;
      top: 56px;
      right: 16px;
      z-index: 40;
      width: min(360px, calc(100vw - 32px));
      background: #18181b;
      border: 1px solid rgba(255, 255, 255, 0.16);
      border-radius: 12px;
      padding: 12px;
      box-shadow: 0 18px 48px rgba(0, 0, 0, 0.55);
    }
    .diag-pop[hidden] { display: none; }
    .diag-pop h3 { margin: 0 0 8px; font-size: 12px; text-transform: uppercase; letter-spacing: 0.05em; color: #a1a1aa; }
    .diag-list { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; font-size: 12px; }
    .diag-list li { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 6px 8px; border-radius: 7px; background: rgba(255, 255, 255, 0.05); }
    .diag-list .ok { color: #86efac; }
    .diag-meta { margin-top: 8px; font-size: 11px; color: #a1a1aa; font-family: ui-monospace, monospace; }
    .stage {
      flex: 1;
      overflow: auto;
      padding: 16px;
      display: block;
      position: relative;
    }
    .stage-fit { margin-inline: auto; width: max-content; }
    .stage-fit[hidden] { display: none; }
    .stage[data-full="true"] { padding: 0; overflow: hidden; }
    .stage[data-full="true"] .stage-fit { width: 100% !important; height: 100% !important; margin: 0; }
    .stage[data-full="true"] .frame-wrap { width: 100%; height: 100%; transform: none !important; }
    .stage[data-full="true"] #review-frame { width: 100% !important; height: 100% !important; border-radius: 0; outline: 0; box-shadow: none; }
    .stage[data-full="true"] #resize-handle { display: none; }
    .frame-wrap {
      width: max-content;
      position: relative;
      display: flex;
      align-items: stretch;
      transform-origin: top left;
    }
    iframe {
      display: block;
      flex: 0 0 auto;
      margin-inline: auto;
      box-sizing: content-box;
      width: ${w}px;
      max-width: none;
      height: calc(100dvh - 140px);
      min-height: 360px;
      border: 0;
      outline: 1px solid rgba(255, 255, 255, 0.16);
      border-radius: 12px;
      background: #111113;
      box-shadow: 0 18px 48px rgba(0, 0, 0, 0.5);
    }
    .dual-stage {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      gap: 20px;
      align-items: start;
      width: 100%;
      height: 100%;
    }
    .dual-stage[hidden] { display: none; }
    .dual-pane { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
    .dual-pane__head { display: flex; align-items: center; justify-content: space-between; font-size: 11px; color: #a1a1aa; font-family: ui-monospace, monospace; padding: 0 4px; }
    .dual-pane[data-active="true"] .dual-pane__head { color: #f59e0b; }
    .dual-pane[data-active="true"] iframe { outline: 2px solid #f59e0b; }
    .dual-desktop-fit { width: 100%; overflow: hidden; }
    .dual-desktop-inner { width: 1440px; transform-origin: top left; }
    .dual-desktop-inner iframe { width: 1440px; }
    .dual-phone iframe { width: 390px; }
    .compare-stage {
      position: relative;
      width: 100%;
      height: calc(100dvh - 140px);
      min-height: 360px;
      border-radius: 12px;
      overflow: hidden;
      outline: 1px solid rgba(255, 255, 255, 0.16);
    }
    .compare-stage[hidden] { display: none; }
    .compare-stage iframe {
      position: absolute;
      inset: 0;
      width: 100% !important;
      height: 100% !important;
      border-radius: 0;
      outline: 0;
      box-shadow: none;
    }
    .compare-top {
      position: absolute;
      inset: 0;
      clip-path: inset(0 50% 0 0);
      z-index: 2;
    }
    .compare-divider {
      position: absolute;
      top: 0;
      bottom: 0;
      left: 50%;
      width: 4px;
      margin-left: -2px;
      background: #f59e0b;
      z-index: 5;
      cursor: ew-resize;
      touch-action: none;
    }
    .compare-divider::after {
      content: "⇄";
      position: absolute;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      width: 30px;
      height: 30px;
      border-radius: 999px;
      background: #f59e0b;
      color: #18181b;
      font-weight: 700;
      display: grid;
      place-items: center;
      box-shadow: 0 4px 14px rgba(0, 0, 0, 0.45);
    }
    .compare-badge {
      position: absolute;
      top: 10px;
      z-index: 6;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 600;
      background: rgba(24, 24, 27, 0.88);
      border: 1px solid rgba(255, 255, 255, 0.16);
      pointer-events: none;
    }
    .compare-badge--left { left: 10px; color: #f59e0b; }
    .compare-badge--right { right: 10px; color: #d4d4d8; }
    .resize-handle {
      width: 14px;
      margin-left: 4px;
      flex: 0 0 auto;
      cursor: ew-resize;
      display: grid;
      place-items: center;
      border-radius: 999px;
      touch-action: none;
    }
    .resize-grip { width: 4px; height: 44px; border-radius: 999px; background: rgba(255, 255, 255, 0.24); }
    .resize-handle:hover .resize-grip,
    .resize-handle:focus-visible .resize-grip,
    .resize-handle[data-dragging="true"] .resize-grip { background: #f59e0b; }
    .resize-handle:focus-visible { outline: 2px solid #f59e0b; outline-offset: 2px; }
    /* Outer full-size review dock: never shrinks or wraps with the mobile iframe! */
    .dock {
      flex: 0 0 auto;
      z-index: 30;
      padding: 8px 16px;
      background: rgba(24, 24, 27, 0.98);
      border-top: 1px solid rgba(255, 255, 255, 0.12);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      flex-wrap: wrap;
    }
    .dock-group { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
    .sse-dot { width: 8px; height: 8px; border-radius: 999px; background: #71717a; flex: 0 0 auto; }
    .sse-dot[data-sse="live"] { background: #4ade80; }
    .sse-dot[data-sse="reconnecting"] { background: #f59e0b; }
    .sse-dot[data-sse="offline"] { background: #f87171; }
    .pane-chip { font-size: 11px; color: #fcd34d; background: rgba(245, 158, 11, 0.12); border: 1px solid rgba(245, 158, 11, 0.35); border-radius: 999px; padding: 2px 8px; font-family: ui-monospace, monospace; }
    .pane-chip[hidden] { display: none; }
    .dbtn {
      height: 30px;
      padding: 0 11px;
      border-radius: 8px;
      border: 1px solid rgba(255, 255, 255, 0.12);
      background: rgba(255, 255, 255, 0.05);
      color: #e4e4e7;
      font: inherit;
      font-size: 12px;
      font-weight: 500;
      cursor: pointer;
      white-space: nowrap;
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    .dbtn:hover { background: rgba(255, 255, 255, 0.11); color: #fff; }
    .dbtn[hidden] { display: none; }
    .dbtn:focus-visible { outline: 2px solid #f59e0b; outline-offset: 2px; }
    .dbtn[aria-pressed="true"] { background: #f59e0b; color: #18181b; border-color: #f59e0b; font-weight: 600; }
    .dbtn--send[data-has-unsent="true"] { background: #f59e0b; color: #18181b; border-color: #f59e0b; font-weight: 600; }
    .dbadge { min-width: 18px; height: 18px; padding: 0 5px; border-radius: 999px; background: rgba(255, 255, 255, 0.14); font-size: 11px; display: inline-grid; place-items: center; font-variant-numeric: tabular-nums; }
    .dbtn[aria-pressed="true"] .dbadge, .dbtn--send[data-has-unsent="true"] .dbadge { background: rgba(24, 24, 27, 0.25); color: #18181b; }
    .dbadge[hidden] { display: none; }
    .variant-bar {
      z-index: 25;
      padding: 8px 14px;
      background: rgba(28, 25, 38, 0.98);
      border-top: 1px solid rgba(167, 139, 250, 0.35);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px 14px;
      flex-wrap: wrap;
    }
    .variant-bar[hidden] { display: none; }
    .variant-group { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; min-width: 0; }
    .variant-title { font-size: 11px; font-weight: 600; color: #ddd6fe; letter-spacing: 0.03em; text-transform: uppercase; white-space: nowrap; }
    .variant-select {
      height: 28px;
      line-height: 26px;
      padding: 0 10px 0 11px;
      border-radius: 999px;
      border: 1px solid rgba(167, 139, 250, 0.45);
      background-color: rgba(167, 139, 250, 0.16);
      color: #ede9fe;
      font: 600 12px/26px system-ui, -apple-system, sans-serif;
      vertical-align: middle;
      cursor: pointer;
    }
    .variant-select[hidden] { display: none; }
    .variant-select option { background: #18181b; color: #f4f4f5; }
    .mood-drawer {
      position: fixed;
      right: 16px;
      bottom: var(--br-bottom-offset, 62px);
      z-index: 46;
      width: min(360px, calc(100vw - 32px));
      max-height: min(68dvh, calc(100dvh - var(--br-bottom-offset, 62px) - 68px));
      overflow-y: auto;
      background: #18181b;
      border: 1px solid rgba(255, 255, 255, 0.16);
      border-radius: 14px;
      padding: 14px;
      box-shadow: 0 22px 60px rgba(0, 0, 0, 0.65);
      display: grid;
      gap: 12px;
    }
    .order-drawer, .state-pop, .remix-shell {
      position: fixed;
      z-index: 47;
      background: #18181b;
      border: 1px solid rgba(255, 255, 255, 0.16);
      border-radius: 14px;
      padding: 14px;
      box-shadow: 0 22px 60px rgba(0, 0, 0, 0.65);
      display: grid;
      gap: 10px;
      color: #f4f4f5;
    }
    .order-drawer { right: 16px; bottom: var(--br-bottom-offset, 62px); width: min(340px, calc(100vw - 32px)); max-height: min(68dvh, calc(100dvh - var(--br-bottom-offset, 62px) - 68px)); overflow-y: auto; }
    .state-pop { left: 16px; bottom: var(--br-bottom-offset, 62px); width: min(280px, calc(100vw - 32px)); }
    .remix-shell { left: 50%; transform: translateX(-50%); bottom: var(--br-bottom-offset, 62px); width: min(520px, calc(100vw - 24px)); border-color: rgba(167, 139, 250, 0.5); }
    .order-drawer[hidden], .state-pop[hidden], .remix-shell[hidden] { display: none; }
    .order-list { list-style: none; margin: 0; padding: 0; display: grid; gap: 5px; }
    .order-item { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 6px 8px; border-radius: 8px; background: rgba(255, 255, 255, 0.04); border: 1px solid rgba(255, 255, 255, 0.08); font-size: 12px; }
    .order-item__label { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .order-item__btns { display: flex; gap: 4px; flex: 0 0 auto; }
    .remix-scope { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; padding: 6px 8px; border-radius: 9px; background: rgba(255, 255, 255, 0.04); border: 1px solid rgba(255, 255, 255, 0.08); }
    .remix-chips { display: flex; flex-wrap: wrap; gap: 6px; }
    .remix-chip { border: 1px solid rgba(167, 139, 250, 0.35); background: rgba(255, 255, 255, 0.05); color: #ddd6fe; border-radius: 999px; padding: 4px 10px; font: inherit; font-size: 12px; cursor: pointer; }
    .remix-chip[aria-pressed="true"] { background: #a78bfa; color: #18181b; border-color: #a78bfa; font-weight: 600; }
    .remix-note { width: 100%; box-sizing: border-box; border-radius: 9px; border: 1px solid rgba(255, 255, 255, 0.16); background: #0f0f12; color: #f4f4f5; padding: 8px 10px; font: inherit; font-size: 12px; resize: vertical; }
    .remix-foot { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    .state-row { display: flex; gap: 6px; flex-wrap: wrap; }
    .mood-drawer[hidden] { display: none; }
    .mood-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    .mood-head h3 { margin: 0; font-size: 13px; color: #f4f4f5; }
    .mood-sec { display: grid; gap: 7px; border-top: 1px solid rgba(255, 255, 255, 0.08); padding-top: 10px; }
    .mood-sec h4 { margin: 0; font-size: 11px; text-transform: uppercase; letter-spacing: 0.06em; color: #a1a1aa; }
    .mood-colors { display: grid; gap: 6px; }
    .mood-color-row { display: grid; grid-template-columns: 28px minmax(0, 1fr) auto; align-items: center; gap: 8px; font-size: 12px; }
    .mood-color-row input[type="color"] { width: 28px; height: 24px; border: 1px solid rgba(255, 255, 255, 0.2); border-radius: 6px; padding: 0; background: transparent; cursor: pointer; }
    .mood-color-name { font-family: ui-monospace, monospace; font-size: 11px; color: #e4e4e7; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .mood-color-hex { font-family: ui-monospace, monospace; font-size: 11px; color: #a1a1aa; }
    .mood-contrast { display: grid; gap: 4px; font-size: 11px; }
    .mood-pair { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 4px 7px; border-radius: 6px; background: rgba(255, 255, 255, 0.04); }
    .mood-pair span:first-child { color: #d4d4d8; font-family: ui-monospace, monospace; font-size: 10.5px; }
    .wcag-pill { font-family: ui-monospace, monospace; font-size: 10.5px; font-weight: 700; padding: 1px 6px; border-radius: 999px; }
    .wcag-pill[data-grade="aaa"], .wcag-pill[data-grade="aa"] { background: rgba(74, 222, 128, 0.16); color: #86efac; }
    .wcag-pill[data-grade="large"] { background: rgba(245, 158, 11, 0.2); color: #fde68a; }
    .wcag-pill[data-grade="fail"] { background: rgba(248, 113, 113, 0.2); color: #fca5a5; }
    .mood-dial { display: grid; gap: 3px; font-size: 12px; }
    .mood-dial-top { display: flex; justify-content: space-between; align-items: center; color: #e4e4e7; }
    .mood-dial-val { font-family: ui-monospace, monospace; font-size: 11px; color: #fde68a; font-variant-numeric: tabular-nums; }
    .mood-dial input[type="range"] { width: 100%; accent-color: #f59e0b; }
    .mood-select { width: 100%; height: 30px; border-radius: 8px; border: 1px solid rgba(255, 255, 255, 0.16); background: #0f0f12; color: #f4f4f5; padding: 0 8px; font: inherit; font-size: 12px; }
    .mood-foot { display: flex; align-items: center; justify-content: space-between; gap: 8px; border-top: 1px solid rgba(255, 255, 255, 0.1); padding-top: 10px; }
    .remix-pending {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      height: 28px;
      padding: 0 10px;
      border-radius: 999px;
      border: 1px solid rgba(167, 139, 250, 0.45);
      background: rgba(167, 139, 250, 0.14);
      color: #ede9fe;
      font-size: 12px;
      white-space: nowrap;
      font-variant-numeric: tabular-nums;
    }
    .remix-pending[hidden] { display: none; }
    .remix-pulse {
      width: 7px;
      height: 7px;
      border-radius: 999px;
      background: #c4b5fd;
      animation: brPulse 1.4s ease-in-out infinite;
    }
    @keyframes brPulse {
      0%, 100% { opacity: 0.35; transform: scale(0.85); }
      50% { opacity: 1; transform: scale(1.15); }
    }
    @media (prefers-reduced-motion: reduce) { .remix-pulse { animation: none; } }
    .variant-summary { font-size: 12px; color: #c4b5fd; max-width: min(44vw, 460px); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .variant-warn { font-size: 11px; color: #fda4af; font-family: ui-monospace, monospace; }
    .variant-warn[hidden] { display: none; }
    .vbtn {
      height: 28px;
      padding: 0 11px;
      border-radius: 999px;
      border: 1px solid rgba(167, 139, 250, 0.28);
      background: rgba(255, 255, 255, 0.05);
      color: #ede9fe;
      font: inherit;
      font-size: 12px;
      font-weight: 500;
      cursor: pointer;
      white-space: nowrap;
    }
    .vbtn:hover { background: rgba(167, 139, 250, 0.2); }
    .vbtn[aria-pressed="true"] { background: #a78bfa; color: #18181b; border-color: #a78bfa; font-weight: 700; }
    .vbtn--keep { background: #4ade80; color: #052e16; border-color: #4ade80; font-weight: 700; }
    .vbtn--keep:hover { background: #86efac; }
    .vbtn--keep[disabled] { opacity: 0.4; cursor: not-allowed; }
    .vbtn--discard { border-color: rgba(248, 113, 113, 0.4); color: #fca5a5; }
    .vbtn--discard:hover { background: rgba(248, 113, 113, 0.16); }
    .dbtn--remix[aria-pressed="true"] { background: #a78bfa; color: #18181b; border-color: #a78bfa; }
  </style>
</head>
<body>
  <header class="bar">
    <div class="brand">
      <span class="dot" aria-hidden="true"></span>
      <span class="brand-title">Baseline Review</span>
      <button type="button" class="route" id="route-label" aria-expanded="false" aria-controls="route-pop" title="Switch route">${escHtml(targetPath)}</button>
      <button type="button" class="wbtn diag-pill" id="diag-btn" data-level="ok" aria-expanded="false" title="Live viewport diagnostics">Checks OK</button>
    </div>
    <div class="controls">
      <span class="size" id="size-label">${w}px</span>
      <button type="button" class="wbtn" id="replay-btn" title="Reload preview to replay motion">Replay</button>
      <button type="button" class="wbtn" id="dual-btn" aria-pressed="${isDual}" title="Show 1440px Desktop and 390px Phone side by side">Dual</button>
      ${safeCompare ? `<button type="button" class="wbtn" id="compare-btn" aria-pressed="false" title="Compare local branch against ${escHtml(safeCompare)}">Compare</button>` : ''}
      <div class="widths" role="group" aria-label="Viewport width">
        <button type="button" class="wbtn" data-full="1">Full</button>
        <button type="button" class="wbtn" data-w="1440" aria-pressed="${!isDual && w === 1440}">1440</button>
        <button type="button" class="wbtn" data-w="768" aria-pressed="${!isDual && w === 768}">768</button>
        <button type="button" class="wbtn" data-w="390" aria-pressed="${!isDual && w === 390}">390</button>
      </div>
    </div>
  </header>

  <div class="route-pop" id="route-pop" hidden>
    <input type="search" class="route-search" id="route-search" placeholder="Filter routes…" aria-label="Filter routes" hidden>
    <ul class="route-list" id="route-list"><li><span class="size">Loading routes…</span></li></ul>
    <form class="route-custom" id="route-form">
      <input type="text" class="route-search" id="route-input" placeholder="/custom-path" aria-label="Custom route path">
      <button type="submit" class="wbtn">Go</button>
    </form>
  </div>

  <div class="diag-pop" id="diag-pop" hidden>
    <h3>Live checks</h3>
    <ul class="diag-list" id="diag-list"><li><span class="ok">Waiting for preview…</span></li></ul>
    <p class="diag-meta" id="diag-meta"></p>
  </div>

  <main class="stage" id="stage">
    <div class="stage-fit" id="stage-fit" ${isDual ? 'hidden' : ''}>
      <div class="frame-wrap" id="frame-wrap">
        <iframe id="review-frame" title="Review viewport" src="${isDual ? 'about:blank' : escHtml(targetPath)}"></iframe>
        <div class="resize-handle" id="resize-handle" role="separator" aria-orientation="vertical" aria-label="Resize viewport width" aria-valuemin="320" aria-valuemax="1600" aria-valuenow="${w}" tabindex="0">
          <span class="resize-grip" aria-hidden="true"></span>
        </div>
      </div>
    </div>

    <div class="dual-stage" id="dual-stage" ${isDual ? '' : 'hidden'}>
      <div class="dual-pane" id="pane-desktop" data-active="true">
        <div class="dual-pane__head"><span>Desktop · 1440px</span><span id="dual-desk-scale"></span></div>
        <div class="dual-desktop-fit" id="dual-desktop-fit">
          <div class="dual-desktop-inner" id="dual-desktop-inner">
            <iframe id="dual-frame-desktop" title="Desktop preview 1440px" src="${isDual ? escHtml(targetPath) : 'about:blank'}"></iframe>
          </div>
        </div>
      </div>
      <div class="dual-pane dual-phone" id="pane-phone" data-active="false">
        <div class="dual-pane__head"><span>Phone · 390px</span></div>
        <iframe id="dual-frame-phone" title="Phone preview 390px" src="${isDual ? escHtml(targetPath) : 'about:blank'}"></iframe>
      </div>
    </div>

    ${safeCompare ? `<div class="compare-stage" id="compare-stage" hidden>
      <span class="compare-badge compare-badge--left">Local branch</span>
      <span class="compare-badge compare-badge--right">Compare</span>
      <iframe id="compare-frame-right" title="Compare target" src="about:blank"></iframe>
      <div class="compare-top" id="compare-top">
        <iframe id="compare-frame-left" title="Local branch preview" src="about:blank"></iframe>
      </div>
      <div class="compare-divider" id="compare-divider" role="separator" aria-orientation="vertical" aria-label="Drag to compare" tabindex="0"></div>
    </div>` : ''}
  </main>

  <div class="variant-bar" id="variant-bar" role="region" aria-label="Section remix variants" hidden>
    <div class="variant-group">
      <span class="variant-title" id="variant-title">Remix</span>
      <select class="variant-select" id="variant-select" aria-label="Choose active section remix" hidden></select>
      <div class="variant-group" id="variant-pills"></div>
      <span class="variant-summary" id="variant-summary"></span>
      <span class="variant-warn" id="variant-warn" hidden>Selector missing</span>
    </div>
    <div class="variant-group">
      <button type="button" class="vbtn vbtn--keep" id="variant-keep" disabled>Keep</button>
      <button type="button" class="vbtn" id="variant-iterate">Iterate</button>
      <button type="button" class="vbtn vbtn--discard" id="variant-discard">Discard</button>
    </div>
  </div>

  <aside class="mood-drawer" id="mood-drawer" role="region" aria-label="Mood and token studio" hidden>
    <div class="mood-head">
      <h3>Mood &amp; Token Studio</h3>
      <button type="button" class="wbtn" id="mood-close">Close</button>
    </div>
    <div class="mood-sec">
      <h4>Macro dials</h4>
      <label class="mood-dial">
        <span class="mood-dial-top"><span>Display scale</span><span class="mood-dial-val" id="mood-display-val">1.00×</span></span>
        <input type="range" id="mood-display" min="0.8" max="1.25" step="0.02" value="1">
      </label>
      <label class="mood-dial">
        <span class="mood-dial-top"><span>Vertical airiness</span><span class="mood-dial-val" id="mood-rhythm-val">1.00×</span></span>
        <input type="range" id="mood-rhythm" min="0.7" max="1.35" step="0.05" value="1">
      </label>
      <label class="mood-dial">
        <span class="mood-dial-top"><span>Card radius</span><span class="mood-dial-val" id="mood-radius-val">default</span></span>
        <input type="range" id="mood-radius" min="0" max="36" step="2" value="16">
      </label>
    </div>
    <div class="mood-sec">
      <h4>Type pairing preview</h4>
      <select class="mood-select" id="mood-font" aria-label="Preview font pairing">
        <option value="">Keep site fonts</option>
        <option value="space-inter">Space Grotesk + Inter</option>
        <option value="instrument-inter">Instrument Serif + Inter</option>
        <option value="syne-dm">Syne + DM Sans</option>
        <option value="fraunces-jakarta">Fraunces + Plus Jakarta Sans</option>
        <option value="jakarta-inter">Plus Jakarta Sans + Inter</option>
      </select>
    </div>
    <div class="mood-sec">
      <h4>Palette tokens</h4>
      <div class="mood-colors" id="mood-colors"><span class="size">Loading tokens…</span></div>
    </div>
    <div class="mood-sec">
      <h4>Live WCAG contrast</h4>
      <div class="mood-contrast" id="mood-contrast"><span class="size">Waiting for palette…</span></div>
    </div>
    <div class="mood-foot">
      <button type="button" class="dbtn" id="mood-reset">Reset</button>
      <button type="button" class="dbtn dbtn--send" id="mood-send" data-has-unsent="true">Send to agent</button>
    </div>
  </aside>

  <aside class="order-drawer" id="order-drawer" role="region" aria-label="Section order preview" hidden>
    <div class="mood-head">
      <h3>Section Order</h3>
      <button type="button" class="wbtn" id="order-close">Close</button>
    </div>
    <ul class="order-list" id="order-list"><li><span class="size">Loading sections…</span></li></ul>
    <div class="mood-foot">
      <button type="button" class="dbtn" id="order-reset">Reset</button>
      <button type="button" class="dbtn dbtn--send" id="order-send" data-has-unsent="true">Send order</button>
    </div>
  </aside>

  <aside class="state-pop" id="state-pop" role="region" aria-label="UI state pinning" hidden>
    <div class="mood-head">
      <h3>UI State Preview</h3>
      <button type="button" class="wbtn" id="state-close">Close</button>
    </div>
    <div class="state-row">
      <button type="button" class="dbtn" id="state-focus" aria-pressed="false">Focus rings</button>
      <button type="button" class="dbtn" id="state-details-open">Open details</button>
      <button type="button" class="dbtn" id="state-details-close">Close details</button>
      <button type="button" class="dbtn" id="state-clear">Clear</button>
    </div>
  </aside>

  <aside class="remix-shell" id="remix-composer" role="region" aria-label="Request section or block remix" hidden>
    <div class="mood-head">
      <h3 id="remix-title">Remix section</h3>
      <button type="button" class="wbtn" id="remix-close">Close</button>
    </div>
    <div class="remix-scope">
      <div class="variant-group">
        <button type="button" class="vbtn" id="remix-scope-sec" aria-pressed="true">Section</button>
        <button type="button" class="vbtn" id="remix-scope-blk" aria-pressed="false">Block</button>
      </div>
      <div class="variant-group">
        <button type="button" class="vbtn" id="remix-parent">↑ Parent</button>
        <button type="button" class="vbtn" id="remix-inner">↓ Inner</button>
      </div>
    </div>
    <div class="remix-chips" id="remix-chips"></div>
    <textarea class="remix-note" id="remix-note" rows="2" placeholder="Optional direction (e.g. split headline left, stacked proof right)…"></textarea>
    <div class="remix-foot">
      <div class="variant-group">
        <span class="size">Variants:</span>
        <button type="button" class="vbtn" id="remix-n2" aria-pressed="false">2</button>
        <button type="button" class="vbtn" id="remix-n3" aria-pressed="true">3</button>
      </div>
      <button type="button" class="dbtn dbtn--send" id="remix-submit" data-has-unsent="true">Request variants</button>
    </div>
  </aside>

  <footer class="dock" role="region" aria-label="Review controls">
    <div class="dock-group">
      <span class="sse-dot" id="sse-dot" data-sse="live" title="Live sync"></span>
      <span class="pane-chip" id="pane-chip" ${isDual ? '' : 'hidden'}>Desktop 1440</span>
      <button type="button" class="dbtn" id="sync-btn" aria-pressed="true" ${isDual ? '' : 'hidden'}>Sync scroll</button>
      <button type="button" class="dbtn" data-cmd="pick" aria-pressed="false" title="Click element or drag region (c)">Comment</button>
      <button type="button" class="dbtn dbtn--remix" data-cmd="remix" aria-pressed="false" title="Pick a section to request A/B/C layout variants (r)">Remix</button>
      <button type="button" class="dbtn" id="mood-btn" aria-pressed="false" aria-controls="mood-drawer" title="Macro Mood & Token Studio with live WCAG contrast">Mood</button>
      <button type="button" class="dbtn" id="order-btn" aria-pressed="false" aria-controls="order-drawer" title="Preview section reordering across both panes">Order</button>
      <button type="button" class="dbtn" id="state-btn" aria-pressed="false" aria-controls="state-pop" title="Pin focus rings and open or close details elements">State</button>
      <button type="button" class="dbtn" data-cmd="tune" aria-pressed="false" title="Live tuner (t)">Tune</button>
      <button type="button" class="dbtn" data-cmd="copy-edit" aria-pressed="false" title="Edit copy inline (e)">Edit text</button>
      <button type="button" class="dbtn" data-cmd="pause-motion" aria-pressed="false" title="Pause motion (p)">Pause</button>
      <button type="button" class="dbtn" data-cmd="reduced-motion" aria-pressed="false" title="Emulate prefers-reduced-motion">Reduced</button>
      <button type="button" class="dbtn" data-cmd="guides" aria-pressed="false" title="Show read-only section and container guides">Guides</button>
    </div>
    <div class="dock-group">
      <button type="button" class="dbtn" data-cmd="drawer" aria-pressed="false">Notes <span class="dbadge" id="dock-count">0</span></button>
      <span class="remix-pending" id="remix-pending" hidden><span class="remix-pulse" aria-hidden="true"></span><span id="remix-pending-text">Agent working…</span></span>
      <button type="button" class="dbtn" data-cmd="copy">Copy</button>
      <button type="button" class="dbtn dbtn--send" data-cmd="send" id="dock-send" data-has-unsent="false">Send <span class="dbadge" id="dock-unsent" hidden>0</span></button>
    </div>
  </footer>

  <script>
    (() => {
      const stage = document.getElementById('stage');
      const stageFit = document.getElementById('stage-fit');
      const frameWrap = document.getElementById('frame-wrap');
      const frame = document.getElementById('review-frame');
      const handle = document.getElementById('resize-handle');
      const label = document.getElementById('route-label');
      const routePop = document.getElementById('route-pop');
      const routeSearch = document.getElementById('route-search');
      const routeList = document.getElementById('route-list');
      const routeForm = document.getElementById('route-form');
      const routeInput = document.getElementById('route-input');
      const sizeLabel = document.getElementById('size-label');
      const dualStage = document.getElementById('dual-stage');
      const dualBtn = document.getElementById('dual-btn');
      const dualDeskFit = document.getElementById('dual-desktop-fit');
      const dualDeskInner = document.getElementById('dual-desktop-inner');
      const dualDeskScale = document.getElementById('dual-desk-scale');
      const dualDeskFrame = document.getElementById('dual-frame-desktop');
      const dualPhoneFrame = document.getElementById('dual-frame-phone');
      const paneDesktop = document.getElementById('pane-desktop');
      const panePhone = document.getElementById('pane-phone');
      const paneChip = document.getElementById('pane-chip');
      const syncBtn = document.getElementById('sync-btn');
      const diagBtn = document.getElementById('diag-btn');
      const diagPop = document.getElementById('diag-pop');
      const diagList = document.getElementById('diag-list');
      const diagMeta = document.getElementById('diag-meta');
      const compareStage = document.getElementById('compare-stage');
      const compareBtn = document.getElementById('compare-btn');
      const compareLeft = document.getElementById('compare-frame-left');
      const compareRight = document.getElementById('compare-frame-right');
      const compareTop = document.getElementById('compare-top');
      const compareDivider = document.getElementById('compare-divider');
      const compareUrl = ${JSON.stringify(safeCompare)};
      const btns = Array.from(document.querySelectorAll('[data-w]'));
      const fullBtn = document.querySelector('[data-full]');

      let curWidth = ${w};
      let curScale = 1;
      let fullMode = new URLSearchParams(window.location.search).get('full') === '1';
      let dualMode = ${isDual};
      let compareMode = false;
      let activePane = 'desktop';
      let syncScroll = true;
      let lastPath = ${JSON.stringify(targetPath)};
      const diagByFrame = new Map();

      const clampWidth = (val) => Math.min(1600, Math.max(320, Math.round(val)));
      const activeFrame = () => dualMode ? (activePane === 'phone' ? dualPhoneFrame : dualDeskFrame) : frame;
      const allPreviewFrames = () => [frame, dualDeskFrame, dualPhoneFrame].filter(Boolean);

      const postToFrame = (f, msg) => {
        try { if (f && f.contentWindow) f.contentWindow.postMessage(msg, window.location.origin); } catch {}
      };

      const currentPath = () => {
        try {
          const p = activeFrame().contentWindow.location.pathname;
          if (!p || p === 'blank' || !p.startsWith('/')) return lastPath;
          return p;
        } catch { return lastPath; }
      };

      const syncFit = () => {
        stage.dataset.full = String(fullMode && !dualMode && !compareMode);
        if (fullBtn) fullBtn.setAttribute('aria-pressed', String(fullMode && !dualMode && !compareMode));
        if (fullMode && !dualMode && !compareMode) {
          curScale = 1;
          frame.style.height = '';
          frameWrap.style.transform = '';
          stageFit.style.width = '';
          stageFit.style.height = '';
          return;
        }
        const availWidth = Math.max(320, (stage ? stage.clientWidth : window.innerWidth) - 32);
        const availHeight = Math.max(360, (stage ? stage.clientHeight : window.innerHeight - 120) - 32);
        if (dualMode) {
          const phoneW = 390;
          const deskAvail = Math.max(360, availWidth - phoneW - 28);
          const dScale = Math.min(1, deskAvail / 1440);
          dualDeskInner.style.transform = 'scale(' + dScale.toFixed(4) + ')';
          dualDeskFrame.style.height = Math.round(availHeight / dScale) + 'px';
          dualDeskFit.style.height = availHeight + 'px';
          dualPhoneFrame.style.height = availHeight + 'px';
          dualDeskScale.textContent = Math.round(dScale * 100) + '%';
          sizeLabel.textContent = 'Dual · 1440 + 390';
          return;
        }
        const naturalWidth = curWidth + 18;
        curScale = naturalWidth > availWidth ? Math.max(0.25, availWidth / naturalWidth) : 1;
        if (curScale < 1) {
          frame.style.height = Math.round(availHeight / curScale) + 'px';
          frameWrap.style.transform = 'scale(' + curScale.toFixed(4) + ')';
          stageFit.style.width = Math.round(naturalWidth * curScale) + 'px';
          stageFit.style.height = Math.round(availHeight) + 'px';
        } else {
          frame.style.height = '';
          frameWrap.style.transform = '';
          stageFit.style.width = '';
          stageFit.style.height = '';
        }
      };

      const syncSize = () => {
        if (dualMode) { sizeLabel.textContent = 'Dual · 1440 + 390'; return; }
        if (fullMode && !compareMode) {
          let fw = stage.clientWidth;
          let fh = stage.clientHeight;
          try { if (frame.contentWindow && frame.contentWindow.innerWidth) { fw = frame.contentWindow.innerWidth; fh = frame.contentWindow.innerHeight; } } catch {}
          sizeLabel.textContent = 'Full · ' + fw + ' × ' + fh;
          return;
        }
        let h = Math.round(frame.getBoundingClientRect().height / curScale);
        try { if (frame.contentWindow && frame.contentWindow.innerHeight) h = frame.contentWindow.innerHeight; } catch {}
        const pct = curScale < 1 ? ' (' + Math.round(curScale * 100) + '%)' : '';
        sizeLabel.textContent = curWidth + ' × ' + h + pct;
      };

      const syncUrl = () => {
        const p = currentPath();
        lastPath = p;
        label.textContent = p;
        syncSize();
        const extra = dualMode ? '&dual=1' : (fullMode && !compareMode ? '&full=1' : '');
        history.replaceState(null, '', '/__review/shell?path=' + encodeURIComponent(p) + '&w=' + curWidth + extra);
      };

      const setMode = ({ dual = false, compare = false, full = false } = {}) => {
        dualMode = dual;
        compareMode = compare;
        fullMode = full;
        stageFit.hidden = dualMode || compareMode;
        dualStage.hidden = !dualMode;
        if (compareStage) compareStage.hidden = !compareMode;
        dualBtn.setAttribute('aria-pressed', String(dualMode));
        if (compareBtn) compareBtn.setAttribute('aria-pressed', String(compareMode));
        if (fullBtn) fullBtn.setAttribute('aria-pressed', String(fullMode && !dualMode && !compareMode));
        paneChip.hidden = !dualMode;
        syncBtn.hidden = !dualMode;
        for (const b of btns) b.setAttribute('aria-pressed', String(!fullMode && !dualMode && !compareMode && Number(b.dataset.w) === curWidth));
        if (!dualMode && !compareMode) {
          const p = lastPath || '/';
          if (frame.getAttribute('src') === 'about:blank') frame.src = p;
        }
        if (dualMode) {
          const p = lastPath || '/';
          if (dualDeskFrame.getAttribute('src') === 'about:blank') dualDeskFrame.src = p;
          if (dualPhoneFrame.getAttribute('src') === 'about:blank') dualPhoneFrame.src = p;
        }
        if (compareMode && compareStage && compareUrl) {
          const p = lastPath || '/';
          compareLeft.src = p;
          compareRight.src = compareUrl.replace(/\\/$/, '') + p;
        }
        syncFit();
        syncUrl();
        renderDiagnostics();
      };

      const setActivePane = (pane) => {
        activePane = pane;
        paneDesktop.dataset.active = String(pane === 'desktop');
        panePhone.dataset.active = String(pane === 'phone');
        paneChip.textContent = pane === 'phone' ? 'Phone 390' : 'Desktop 1440';
        postToFrame(activeFrame(), { type: 'baseline-review:cmd', action: 'run-diagnostics' });
      };

      const applyWidth = (next) => {
        curWidth = clampWidth(next);
        frame.style.width = curWidth + 'px';
        handle.setAttribute('aria-valuenow', String(curWidth));
        if (fullMode || dualMode || compareMode) setMode({ dual: false, compare: false, full: false });
        else for (const b of btns) b.setAttribute('aria-pressed', String(Number(b.dataset.w) === curWidth));
        syncFit();
        syncUrl();
      };

      const renderDiagnostics = () => {
        const allIssues = [];
        let fontsTotal = 0;
        const visibleKeys = dualMode ? new Set(['desktop', 'phone']) : (compareMode ? new Set() : new Set(['single']));
        for (const [key, info] of diagByFrame.entries()) {
          if (!visibleKeys.has(key)) continue;
          if (info.loadedFonts > fontsTotal) fontsTotal = info.loadedFonts;
          for (const iss of info.issues || []) allIssues.push({ ...iss, from: info.frameName });
        }
        if (!allIssues.length) {
          diagBtn.dataset.level = 'ok';
          diagBtn.textContent = 'Checks OK';
          diagList.innerHTML = '<li><span class="ok">No overflow, clip, dead hero gap, or font errors.</span></li>';
        } else {
          diagBtn.dataset.level = 'warn';
          diagBtn.textContent = allIssues.length + (allIssues.length === 1 ? ' hint' : ' hints');
          diagList.innerHTML = '';
          for (const iss of allIssues) {
            const li = document.createElement('li');
            const span = document.createElement('span');
            span.textContent = iss.label;
            li.appendChild(span);
            if (iss.action) {
              const act = document.createElement('button');
              act.type = 'button';
              act.className = 'wbtn';
              act.textContent = 'Highlight';
              act.addEventListener('click', () => postToFrame(iss.from === 'phone' ? dualPhoneFrame : (iss.from === 'desktop' ? dualDeskFrame : frame), { type: 'baseline-review:cmd', action: iss.action }));
              li.appendChild(act);
            }
            diagList.appendChild(li);
          }
        }
        diagMeta.textContent = 'Loaded font faces: ' + fontsTotal;
      };

      const normalizePagePath = (raw) => {
        const s = String(raw || '/').trim();
        if (!s || s.startsWith('//') || /^[a-z][a-z0-9+.-]*:/i.test(s)) return '/';
        return s.startsWith('/') ? s : '/' + s;
      };
      let knownPages = [];
      const renderRouteList = (filter = '') => {
        const q = filter.trim().toLowerCase();
        const shown = knownPages.filter((p) => !q || p.toLowerCase().includes(q));
        routeList.innerHTML = '';
        if (!shown.length) {
          const li = document.createElement('li');
          li.className = 'size';
          li.textContent = 'No matching routes.';
          routeList.appendChild(li);
          return;
        }
        for (const p of shown) {
          const li = document.createElement('li');
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'route-item';
          b.textContent = p;
          if (p === lastPath) b.setAttribute('aria-current', 'page');
          b.addEventListener('click', () => navigateRoute(p));
          li.appendChild(b);
          routeList.appendChild(li);
        }
      };
      const loadRoutes = async () => {
        try {
          const res = await fetch('/__review/pages', { cache: 'no-store' });
          if (!res.ok) return;
          const data = await res.json();
          knownPages = (Array.isArray(data.pages) ? data.pages : []).map((p) => {
            const norm = normalizePagePath(p);
            return /^\\/(?:index\\.html?)?$/i.test(norm) ? '/' : norm;
          });
          routeSearch.hidden = knownPages.length <= 8;
          renderRouteList(routeSearch.value);
        } catch {}
      };
      const navigateRoute = (nextPath) => {
        const p = normalizePagePath(nextPath);
        lastPath = p;
        label.textContent = p;
        routePop.hidden = true;
        label.setAttribute('aria-expanded', 'false');
        if (dualMode) {
          dualDeskFrame.src = p;
          dualPhoneFrame.src = p;
        } else if (compareMode && compareStage && compareUrl) {
          compareLeft.src = p;
          compareRight.src = compareUrl.replace(/\\/$/, '') + p;
        } else {
          frame.src = p;
        }
        syncUrl();
        renderVariantBar();
      };
      const variantBar = document.getElementById('variant-bar');
      const variantTitle = document.getElementById('variant-title');
      const variantSelect = document.getElementById('variant-select');
      const variantPills = document.getElementById('variant-pills');
      const variantSummary = document.getElementById('variant-summary');
      const variantWarn = document.getElementById('variant-warn');
      const variantKeep = document.getElementById('variant-keep');
      const variantIterate = document.getElementById('variant-iterate');
      const variantDiscard = document.getElementById('variant-discard');
      const remixPending = document.getElementById('remix-pending');
      const remixPendingText = document.getElementById('remix-pending-text');
      let allRemixes = [];
      let activeRemixId = null;
      let activeVariantKey = null;
      let lastStoreComments = [];
      let pendingSinceMs = 0;
      let pendingLabel = '';
      let pendingTimer = 0;
      const selectedByRemix = new Map();
      const seenRemixIds = new Set();
      let variantsInitialized = false;

      const formatElapsed = (ms) => {
        const total = Math.max(0, Math.floor((Date.now() - ms) / 1000));
        return Math.floor(total / 60) + ':' + String(total % 60).padStart(2, '0');
      };

      const syncPendingIndicator = () => {
        const activeRemixComments = lastStoreComments.filter((c) => {
          if (!c || c.kind !== 'remix' || (c.status !== 'open' && c.status !== 'acknowledged')) return false;
          if (/^(?:Keep variant|Iterate on remix|Discard remix)\b/i.test(String(c.text || ''))) return false;
          const reqTime = String(c.createdAt || '');
          const fulfilled = allRemixes.some((m) => (
            m && m.status === 'ready' &&
            (m.route === c.page || (!m.route && c.page === '/')) &&
            (m.sectionSelector === c.sectionSelector || (c.sectionLabel && m.sectionLabel === c.sectionLabel)) &&
            String(m.updatedAt || m.createdAt || '') > reqTime
          ));
          return !fulfilled;
        });
        if (!activeRemixComments.length) {
          remixPending.hidden = true;
          if (pendingTimer) { clearInterval(pendingTimer); pendingTimer = 0; }
          return;
        }
        const latest = activeRemixComments[activeRemixComments.length - 1];
        pendingSinceMs = Date.parse(latest.createdAt || '') || Date.now();
        const rawSec = String(latest.sectionLabel || latest.sectionSelector || 'section');
        pendingLabel = rawSec.length > 22 ? rawSec.slice(0, 21) + '…' : rawSec;
        const paint = () => {
          remixPendingText.textContent = 'Working on ' + pendingLabel + ' · ' + formatElapsed(pendingSinceMs);
        };
        paint();
        remixPending.hidden = false;
        if (!pendingTimer) pendingTimer = setInterval(paint, 1000);
      };

      const readyRemixesForRoute = () => allRemixes.filter((m) => m.status === 'ready' && (m.route === lastPath || (!m.route && lastPath === '/')));

      const activeManifest = () => {
        const routeMatches = readyRemixesForRoute();
        if (!routeMatches.length) return null;
        return routeMatches.find((m) => m.id === activeRemixId) || routeMatches[0];
      };

      const applyVariantList = (nextList, fromSse = false) => {
        if (!Array.isArray(nextList)) return;
        const newlyReady = [];
        for (const m of nextList) {
          if (m && m.status === 'ready' && !seenRemixIds.has(m.id)) {
            newlyReady.push(m);
            seenRemixIds.add(m.id);
          }
        }
        allRemixes = nextList;
        if (fromSse && variantsInitialized) {
          const matchNew = newlyReady.find((m) => m.route === lastPath || (!m.route && lastPath === '/'));
          if (matchNew) {
            activeRemixId = matchNew.id;
            activeVariantKey = selectedByRemix.get(matchNew.id) ?? null;
          }
        }
        variantsInitialized = true;
        renderVariantBar();
        syncPendingIndicator();
      };

      variantSelect.addEventListener('change', () => {
        activeRemixId = variantSelect.value || null;
        activeVariantKey = activeRemixId ? (selectedByRemix.get(activeRemixId) ?? null) : null;
        renderVariantBar();
      });

      const broadcastVariant = (remixId, key) => {
        const targets = dualMode ? [dualDeskFrame, dualPhoneFrame] : [frame];
        for (const f of targets) {
          postToFrame(f, { type: 'baseline-review:cmd', action: 'set-variant', remixId, key });
        }
      };

      const dockEl = document.querySelector('.dock');
      const syncBottomOffset = () => {
        const dockH = dockEl ? Math.ceil(dockEl.getBoundingClientRect().height) : 48;
        const varH = variantBar && !variantBar.hidden ? Math.ceil(variantBar.getBoundingClientRect().height) : 0;
        document.documentElement.style.setProperty('--br-bottom-offset', (dockH + varH + 12) + 'px');
      };
      if (typeof ResizeObserver !== 'undefined') {
        const ro = new ResizeObserver(syncBottomOffset);
        if (dockEl) ro.observe(dockEl);
        if (variantBar) ro.observe(variantBar);
      }
      window.addEventListener('resize', syncBottomOffset);
      syncBottomOffset();
      const renderVariantBar = () => {
        const routeMatches = readyRemixesForRoute();
        const m = activeManifest();
        if (!m || !Array.isArray(m.variants) || !m.variants.length) {
          variantBar.hidden = true;
          document.body.dataset.variantBar = 'false';
          variantSelect.hidden = true;
          activeRemixId = null;
          activeVariantKey = null;
          syncBottomOffset();
          return;
        }
        activeRemixId = m.id;
        activeVariantKey = selectedByRemix.get(m.id) ?? null;
        variantBar.hidden = false;
        document.body.dataset.variantBar = 'true';
        syncBottomOffset();
        variantWarn.hidden = true;
        if (routeMatches.length > 1) {
          variantTitle.textContent = 'Remix';
          variantSelect.hidden = false;
          variantSelect.innerHTML = '';
          for (const rm of routeMatches) {
            const opt = document.createElement('option');
            opt.value = rm.id;
            opt.textContent = (rm.sectionLabel || rm.id) + ' (' + rm.variants.length + ')';
            opt.selected = rm.id === m.id;
            variantSelect.appendChild(opt);
          }
        } else {
          variantSelect.hidden = true;
          variantTitle.textContent = 'Remix · ' + (m.sectionLabel || m.id);
        }
        variantPills.innerHTML = '';
        const makePill = (labelText, keyVal) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'vbtn';
          b.textContent = labelText;
          b.setAttribute('aria-pressed', String(activeVariantKey === keyVal));
          b.addEventListener('click', () => {
            activeVariantKey = keyVal;
            selectedByRemix.set(m.id, keyVal);
            broadcastVariant(m.id, keyVal);
            renderVariantBar();
          });
          variantPills.appendChild(b);
        };
        makePill('Current', null);
        for (const v of m.variants) {
          makePill(v.label || v.key.toUpperCase(), v.key);
        }
        const chosenEntry = m.variants.find((v) => v.key === activeVariantKey);
        variantSummary.textContent = chosenEntry ? (chosenEntry.summary || '') : 'Comparing original section';
        variantKeep.disabled = !chosenEntry;
        variantKeep.textContent = chosenEntry ? ('Keep ' + chosenEntry.key.toUpperCase()) : 'Keep';
      };

      const sendVariantDecision = async (action) => {
        const m = activeManifest();
        if (!m) return;
        let note = '';
        if (action === 'iterate') {
          note = window.prompt('What should the next round change?', '') ?? '';
          if (!note.trim()) return;
        }
        try {
          const res = await fetch('/__review/variants/' + encodeURIComponent(m.id) + '/decision', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ action, key: activeVariantKey, note }),
          });
          if (!res.ok) return;
          if (action === 'discard') {
            selectedByRemix.delete(m.id);
            activeVariantKey = null;
            broadcastVariant(m.id, null);
          }
          const data = await res.json();
          if (Array.isArray(data.variants)) {
            applyVariantList(data.variants, false);
          }
        } catch {}
      };

      variantKeep.addEventListener('click', () => sendVariantDecision('keep'));
      variantIterate.addEventListener('click', () => sendVariantDecision('iterate'));
      variantDiscard.addEventListener('click', () => sendVariantDecision('discard'));

      const loadVariants = async () => {
        try {
          const res = await fetch('/__review/variants', { cache: 'no-store' });
          if (!res.ok) return;
          const data = await res.json();
          if (Array.isArray(data.variants)) {
            applyVariantList(data.variants, false);
          }
        } catch {}
      };

      if (typeof EventSource === 'function') {
        try {
          const shellEs = new EventSource('/__review/events');
          shellEs.addEventListener('variants', (ev) => {
            try {
              const payload = JSON.parse(ev.data);
              if (Array.isArray(payload.variants)) {
                applyVariantList(payload.variants, true);
              }
            } catch {}
          });
          shellEs.addEventListener('store', (ev) => {
            try {
              const payload = JSON.parse(ev.data);
              if (payload && Array.isArray(payload.comments)) {
                lastStoreComments = payload.comments;
                syncPendingIndicator();
              }
            } catch {}
          });
        } catch {}
      }

      const moodBtn = document.getElementById('mood-btn');
      const moodDrawer = document.getElementById('mood-drawer');
      const moodClose = document.getElementById('mood-close');
      const moodColorsEl = document.getElementById('mood-colors');
      const moodContrastEl = document.getElementById('mood-contrast');
      const moodDisplay = document.getElementById('mood-display');
      const moodDisplayVal = document.getElementById('mood-display-val');
      const moodRhythm = document.getElementById('mood-rhythm');
      const moodRhythmVal = document.getElementById('mood-rhythm-val');
      const moodRadius = document.getElementById('mood-radius');
      const moodRadiusVal = document.getElementById('mood-radius-val');
      const moodFont = document.getElementById('mood-font');
      const moodReset = document.getElementById('mood-reset');
      const moodSend = document.getElementById('mood-send');

      let moodBaseline = { colors: {}, radiusPx: null };
      let moodState = { colors: {}, displayScale: 1, rhythmScale: 1, radiusPx: null, fontPair: '' };

      const hexToRgb = (hex) => {
        const m = /^#([0-9a-f]{6})$/i.exec(String(hex || '').trim());
        if (!m) return null;
        const n = parseInt(m[1], 16);
        return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
      };
      const relLum = (rgb) => {
        const ch = rgb.map((v) => {
          const s = v / 255;
          return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
        });
        return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
      };
      const contrastRatio = (a, b) => {
        const ra = hexToRgb(a);
        const rb = hexToRgb(b);
        if (!ra || !rb) return null;
        const l1 = relLum(ra);
        const l2 = relLum(rb);
        return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
      };

      const CONTRAST_PAIRS = [
        ['--color-text', '--color-page', 'text / page', 4.5],
        ['--color-text', '--color-surface', 'text / surface', 4.5],
        ['--color-muted', '--color-page', 'muted / page', 4.5],
        ['--color-on-action', '--color-action', 'on-action / action', 4.5],
        ['--color-action', '--color-page', 'action / page', 3.0],
      ];

      const renderMoodContrast = () => {
        moodContrastEl.innerHTML = '';
        let rendered = 0;
        for (const [fgVar, bgVar, labelText, minRatio] of CONTRAST_PAIRS) {
          const fg = moodState.colors[fgVar] || moodBaseline.colors[fgVar];
          const bg = moodState.colors[bgVar] || moodBaseline.colors[bgVar];
          if (!fg || !bg) continue;
          const ratio = contrastRatio(fg, bg);
          if (ratio === null) continue;
          rendered += 1;
          const grade = ratio >= 7 ? 'aaa' : (ratio >= minRatio ? 'aa' : (ratio >= 3 ? 'large' : 'fail'));
          const badgeText = ratio.toFixed(2) + ':1 ' + (grade === 'aaa' ? 'AAA' : (grade === 'aa' ? 'AA' : (grade === 'large' ? 'AA Lg' : 'FAIL')));
          const row = document.createElement('div');
          row.className = 'mood-pair';
          const lbl = document.createElement('span');
          lbl.textContent = labelText;
          const pill = document.createElement('span');
          pill.className = 'wcag-pill';
          pill.dataset.grade = grade;
          pill.textContent = badgeText;
          row.append(lbl, pill);
          moodContrastEl.appendChild(row);
        }
        if (!rendered) moodContrastEl.innerHTML = '<span class="size">No standard --color-* pairs found.</span>';
      };

      const broadcastMood = () => {
        const targets = dualMode ? [dualDeskFrame, dualPhoneFrame] : [frame];
        for (const f of targets) {
          postToFrame(f, { type: 'baseline-review:cmd', action: 'apply-mood', mood: moodState });
        }
      };

      const renderMoodColors = () => {
        moodColorsEl.innerHTML = '';
        const entries = Object.entries(moodBaseline.colors);
        if (!entries.length) {
          moodColorsEl.innerHTML = '<span class="size">No --color-* tokens discovered.</span>';
          return;
        }
        for (const [name, origHex] of entries) {
          const curHex = moodState.colors[name] || origHex;
          const row = document.createElement('label');
          row.className = 'mood-color-row';
          const picker = document.createElement('input');
          picker.type = 'color';
          picker.value = curHex;
          picker.dataset.token = name;
          const nm = document.createElement('span');
          nm.className = 'mood-color-name';
          nm.textContent = name;
          const hx = document.createElement('span');
          hx.className = 'mood-color-hex';
          hx.textContent = curHex;
          picker.addEventListener('input', () => {
            moodState.colors[name] = picker.value;
            hx.textContent = picker.value;
            renderMoodContrast();
            broadcastMood();
          });
          row.append(picker, nm, hx);
          moodColorsEl.appendChild(row);
        }
      };

      const setMoodOpen = (open) => {
        moodDrawer.hidden = !open;
        moodBtn.setAttribute('aria-pressed', String(open));
        if (open) {
          routePop.hidden = true;
          label.setAttribute('aria-expanded', 'false');
          diagPop.hidden = true;
          diagBtn.setAttribute('aria-expanded', 'false');
          if (orderDrawer) { orderDrawer.hidden = true; orderBtn.setAttribute('aria-pressed', 'false'); }
          if (statePop) { statePop.hidden = true; stateBtn.setAttribute('aria-pressed', 'false'); }
          postToFrame(activeFrame(), { type: 'baseline-review:cmd', action: 'read-mood' });
        }
      };
      const orderBtn = document.getElementById('order-btn');
      const orderDrawer = document.getElementById('order-drawer');
      const orderClose = document.getElementById('order-close');
      const orderList = document.getElementById('order-list');
      const orderReset = document.getElementById('order-reset');
      const orderSend = document.getElementById('order-send');
      const stateBtn = document.getElementById('state-btn');
      const statePop = document.getElementById('state-pop');
      const stateClose = document.getElementById('state-close');
      const stateFocus = document.getElementById('state-focus');
      const stateDetailsOpen = document.getElementById('state-details-open');
      const stateDetailsClose = document.getElementById('state-details-close');
      const stateClear = document.getElementById('state-clear');
      const remixComposer = document.getElementById('remix-composer');
      const remixTitle = document.getElementById('remix-title');
      const remixClose = document.getElementById('remix-close');
      const remixScopeSec = document.getElementById('remix-scope-sec');
      const remixScopeBlk = document.getElementById('remix-scope-blk');
      const remixParent = document.getElementById('remix-parent');
      const remixInner = document.getElementById('remix-inner');
      const remixChipsEl = document.getElementById('remix-chips');
      const remixNote = document.getElementById('remix-note');
      const remixN2 = document.getElementById('remix-n2');
      const remixN3 = document.getElementById('remix-n3');
      const remixSubmit = document.getElementById('remix-submit');

      let orderBaseline = [];
      let orderCurrent = [];
      let stateFocusOn = false;
      let remixTarget = null;
      let remixSourceFrame = null;
      let remixCount = 3;
      const remixChosen = new Set();
      const REMIX_INTENTS = ['Bolder', 'Calmer', 'Asymmetric', 'Editorial', 'Tighter', 'More spacious', 'High contrast', 'Cardless'];
      for (const name of REMIX_INTENTS) {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'remix-chip';
        chip.textContent = name;
        chip.setAttribute('aria-pressed', 'false');
        chip.addEventListener('click', () => {
          const on = !remixChosen.has(name);
          if (on) remixChosen.add(name); else remixChosen.delete(name);
          chip.setAttribute('aria-pressed', String(on));
        });
        remixChipsEl.appendChild(chip);
      }
      const syncRemixCount = () => {
        remixN2.setAttribute('aria-pressed', String(remixCount === 2));
        remixN3.setAttribute('aria-pressed', String(remixCount === 3));
      };
      remixN2.addEventListener('click', () => { remixCount = 2; syncRemixCount(); });
      remixN3.addEventListener('click', () => { remixCount = 3; syncRemixCount(); });
      const closeRemixShell = (clearOverlay = true) => {
        remixComposer.hidden = true;
        if (clearOverlay && remixSourceFrame) postToFrame(remixSourceFrame, { type: 'baseline-review:cmd', action: 'remix-clear' });
        remixTarget = null;
      };
      remixClose.addEventListener('click', () => closeRemixShell(true));
      for (const [el, op] of [[remixScopeSec, 'section'], [remixScopeBlk, 'block'], [remixParent, 'parent'], [remixInner, 'inner']]) {
        el.addEventListener('click', () => {
          if (remixSourceFrame) postToFrame(remixSourceFrame, { type: 'baseline-review:cmd', action: 'remix-step', op });
        });
      }
      remixSubmit.addEventListener('click', async () => {
        if (!remixTarget) return;
        const text = remixNote.value.trim();
        const intentTags = Array.from(remixChosen);
        if (!text && !intentTags.length) intentTags.push('Bolder');
        remixSubmit.disabled = true;
        remixSubmit.textContent = 'Sending…';
        try {
          const res = await fetch('/__review/comments', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              kind: 'remix',
              page: remixTarget.route || lastPath || '/',
              selector: remixTarget.selector,
              label: remixTarget.label,
              sectionSelector: remixTarget.selector,
              sectionLabel: remixTarget.label,
              intentTags,
              variantCount: remixCount,
              mediaAssets: remixTarget.mediaAssets || [],
              viewport: remixTarget.viewport,
              pane: remixTarget.pane,
              scrollY: remixTarget.scrollY,
              box: remixTarget.box,
              text: text || ('Remix ' + (remixTarget.scopeMode || 'section') + ' ' + remixTarget.label + ' (' + intentTags.join(', ') + ')'),
            }),
          });
          if (res.ok) {
            await fetch('/__review/send', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ note: 'Remix requested for ' + remixTarget.label }),
            });
            remixNote.value = '';
            remixChosen.clear();
            for (const c of remixChipsEl.querySelectorAll('.remix-chip')) c.setAttribute('aria-pressed', 'false');
            if (remixSourceFrame) postToFrame(remixSourceFrame, { type: 'baseline-review:cmd', action: 'remix' });
            closeRemixShell(true);
            loadVariants();
          }
        } finally {
          remixSubmit.disabled = false;
          remixSubmit.textContent = 'Request variants';
        }
      });

      const broadcastOrder = () => {
        const targets = dualMode ? [dualDeskFrame, dualPhoneFrame] : [frame];
        const selectors = orderCurrent.map((s) => s.selector);
        for (const f of targets) postToFrame(f, { type: 'baseline-review:cmd', action: 'apply-order', order: selectors });
      };
      const renderOrderList = () => {
        orderList.innerHTML = '';
        if (!orderCurrent.length) {
          orderList.innerHTML = '<li><span class="size">No sections found on this route.</span></li>';
          return;
        }
        orderCurrent.forEach((item, idx) => {
          const li = document.createElement('li');
          li.className = 'order-item';
          const lbl = document.createElement('span');
          lbl.className = 'order-item__label';
          lbl.textContent = (idx + 1) + '. ' + item.label;
          const btnsWrap = document.createElement('div');
          btnsWrap.className = 'order-item__btns';
          const up = document.createElement('button');
          up.type = 'button';
          up.className = 'vbtn';
          up.textContent = '↑';
          up.disabled = idx === 0;
          up.addEventListener('click', () => {
            if (idx === 0) return;
            const copy = orderCurrent.slice();
            const tmp = copy[idx - 1]; copy[idx - 1] = copy[idx]; copy[idx] = tmp;
            orderCurrent = copy;
            renderOrderList();
            broadcastOrder();
          });
          const down = document.createElement('button');
          down.type = 'button';
          down.className = 'vbtn';
          down.textContent = '↓';
          down.disabled = idx === orderCurrent.length - 1;
          down.addEventListener('click', () => {
            if (idx === orderCurrent.length - 1) return;
            const copy = orderCurrent.slice();
            const tmp = copy[idx + 1]; copy[idx + 1] = copy[idx]; copy[idx] = tmp;
            orderCurrent = copy;
            renderOrderList();
            broadcastOrder();
          });
          btnsWrap.append(up, down);
          li.append(lbl, btnsWrap);
          orderList.appendChild(li);
        });
      };
      const setOrderOpen = (open) => {
        orderDrawer.hidden = !open;
        orderBtn.setAttribute('aria-pressed', String(open));
        if (open) {
          moodDrawer.hidden = true; moodBtn.setAttribute('aria-pressed', 'false');
          statePop.hidden = true; stateBtn.setAttribute('aria-pressed', 'false');
          routePop.hidden = true; label.setAttribute('aria-expanded', 'false');
          diagPop.hidden = true; diagBtn.setAttribute('aria-expanded', 'false');
          postToFrame(activeFrame(), { type: 'baseline-review:cmd', action: 'read-sections' });
        }
      };
      orderBtn.addEventListener('click', () => setOrderOpen(orderDrawer.hidden));
      orderClose.addEventListener('click', () => setOrderOpen(false));
      orderReset.addEventListener('click', () => {
        orderCurrent = orderBaseline.slice();
        renderOrderList();
        const targets = dualMode ? [dualDeskFrame, dualPhoneFrame] : [frame];
        for (const f of targets) postToFrame(f, { type: 'baseline-review:cmd', action: 'reset-order' });
      });
      orderSend.addEventListener('click', async () => {
        if (!orderCurrent.length) return;
        orderSend.disabled = true;
        orderSend.textContent = 'Sending…';
        try {
          const res = await fetch('/__review/comments', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              kind: 'reorder',
              page: lastPath || '/',
              selector: 'main',
              label: 'Section Order',
              sectionOrder: orderCurrent,
              text: 'Reorder sections: ' + orderCurrent.map((s) => s.label).join(' -> '),
            }),
          });
          if (res.ok) {
            await fetch('/__review/send', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ note: 'Section order update sent' }),
            });
            orderSend.textContent = 'Sent!';
            setTimeout(() => { orderSend.textContent = 'Send order'; orderSend.disabled = false; }, 1400);
          } else {
            orderSend.textContent = 'Send failed';
            setTimeout(() => { orderSend.textContent = 'Send order'; orderSend.disabled = false; }, 1400);
          }
        } catch {
          orderSend.textContent = 'Send failed';
          setTimeout(() => { orderSend.textContent = 'Send order'; orderSend.disabled = false; }, 1400);
        }
      });

      const broadcastState = (patch) => {
        const targets = dualMode ? [dualDeskFrame, dualPhoneFrame] : [frame];
        for (const f of targets) postToFrame(f, { type: 'baseline-review:cmd', action: 'state-preview', state: patch });
      };
      const setStateOpen = (open) => {
        statePop.hidden = !open;
        stateBtn.setAttribute('aria-pressed', String(open));
        if (open) {
          moodDrawer.hidden = true; moodBtn.setAttribute('aria-pressed', 'false');
          orderDrawer.hidden = true; orderBtn.setAttribute('aria-pressed', 'false');
          routePop.hidden = true; label.setAttribute('aria-expanded', 'false');
          diagPop.hidden = true; diagBtn.setAttribute('aria-expanded', 'false');
        }
      };
      stateBtn.addEventListener('click', () => setStateOpen(statePop.hidden));
      stateClose.addEventListener('click', () => setStateOpen(false));
      stateFocus.addEventListener('click', () => {
        stateFocusOn = !stateFocusOn;
        stateFocus.setAttribute('aria-pressed', String(stateFocusOn));
        broadcastState({ focusRings: stateFocusOn });
      });
      stateDetailsOpen.addEventListener('click', () => broadcastState({ details: 'open' }));
      stateDetailsClose.addEventListener('click', () => broadcastState({ details: 'close' }));
      stateClear.addEventListener('click', () => {
        stateFocusOn = false;
        stateFocus.setAttribute('aria-pressed', 'false');
        broadcastState({ focusRings: false, details: 'close' });
      });
      moodBtn.addEventListener('click', () => setMoodOpen(moodDrawer.hidden));
      moodClose.addEventListener('click', () => setMoodOpen(false));
      moodDisplay.addEventListener('input', () => {
        moodState.displayScale = Number(moodDisplay.value);
        moodDisplayVal.textContent = moodState.displayScale.toFixed(2) + '×';
        broadcastMood();
      });
      moodRhythm.addEventListener('input', () => {
        moodState.rhythmScale = Number(moodRhythm.value);
        moodRhythmVal.textContent = moodState.rhythmScale.toFixed(2) + '×';
        broadcastMood();
      });
      moodRadius.addEventListener('input', () => {
        moodState.radiusPx = Number(moodRadius.value);
        moodRadiusVal.textContent = moodState.radiusPx + 'px';
        broadcastMood();
      });
      moodFont.addEventListener('change', () => {
        moodState.fontPair = moodFont.value;
        broadcastMood();
      });
      moodReset.addEventListener('click', () => {
        moodState = { colors: {}, displayScale: 1, rhythmScale: 1, radiusPx: null, fontPair: '' };
        moodDisplay.value = '1';
        moodDisplayVal.textContent = '1.00×';
        moodRhythm.value = '1';
        moodRhythmVal.textContent = '1.00×';
        if (moodBaseline.radiusPx !== null) {
          moodRadius.value = String(moodBaseline.radiusPx);
          moodRadiusVal.textContent = moodBaseline.radiusPx + 'px';
        } else {
          moodRadiusVal.textContent = 'default';
        }
        moodFont.value = '';
        renderMoodColors();
        renderMoodContrast();
        const targets = dualMode ? [dualDeskFrame, dualPhoneFrame] : [frame];
        for (const f of targets) postToFrame(f, { type: 'baseline-review:cmd', action: 'reset-mood' });
      });
      moodSend.addEventListener('click', async () => {
        const changes = [];
        for (const [name, after] of Object.entries(moodState.colors)) {
          const before = moodBaseline.colors[name] || '';
          if (before && after && before.toLowerCase() !== after.toLowerCase()) {
            changes.push({ target: ':root', property: name, before, after });
          }
        }
        if (moodState.displayScale !== 1) changes.push({ target: ':root', property: 'display-scale', before: '1.00×', after: moodState.displayScale.toFixed(2) + '×' });
        if (moodState.rhythmScale !== 1) changes.push({ target: ':root', property: 'vertical-rhythm', before: '1.00×', after: moodState.rhythmScale.toFixed(2) + '×' });
        if (moodState.radiusPx !== null && moodState.radiusPx !== moodBaseline.radiusPx) {
          changes.push({ target: ':root', property: '--radius-card', before: moodBaseline.radiusPx !== null ? moodBaseline.radiusPx + 'px' : 'default', after: moodState.radiusPx + 'px' });
        }
        if (moodState.fontPair) changes.push({ target: ':root', property: 'font-pairing', before: 'site-default', after: moodState.fontPair });
        if (!changes.length) {
          moodSend.textContent = 'No changes yet';
          setTimeout(() => { moodSend.textContent = 'Send to agent'; }, 1400);
          return;
        }
        moodSend.disabled = true;
        moodSend.textContent = 'Sending…';
        try {
          const res = await fetch('/__review/comments', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              kind: 'tune',
              page: lastPath || '/',
              selector: ':root',
              label: 'Mood & Token Studio',
              tunerChanges: changes,
              text: 'Mood & Token Studio direction update (' + changes.length + ' change' + (changes.length === 1 ? '' : 's') + ')',
            }),
          });
          if (res.ok) {
            await fetch('/__review/send', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ note: 'Mood & Token Studio changes sent' }),
            });
            moodSend.textContent = 'Sent!';
            setTimeout(() => { moodSend.textContent = 'Send to agent'; moodSend.disabled = false; }, 1400);
          } else {
            moodSend.textContent = 'Send failed';
            setTimeout(() => { moodSend.textContent = 'Send to agent'; moodSend.disabled = false; }, 1400);
          }
        } catch {
          moodSend.textContent = 'Send failed';
          setTimeout(() => { moodSend.textContent = 'Send to agent'; moodSend.disabled = false; }, 1400);
        }
      });

      const applyDockState = (s) => {
        if (!s || typeof s !== 'object') return;
        const sseDot = document.getElementById('sse-dot');
        if (sseDot && s.sseStatus) sseDot.dataset.sse = s.sseStatus;
        for (const [cmd, key] of [['pick', 'pickMode'], ['remix', 'remixMode'], ['tune', 'tunerOpen'], ['copy-edit', 'copyMode'], ['pause-motion', 'motionPaused'], ['reduced-motion', 'reducedMotion'], ['guides', 'guidesOn'], ['drawer', 'drawerOpen']]) {
          const btn = document.querySelector('[data-cmd="' + cmd + '"]');
          if (btn && key in s) btn.setAttribute('aria-pressed', String(Boolean(s[key])));
        }
        const countEl = document.getElementById('dock-count');
        if (countEl && typeof s.openCount === 'number') countEl.textContent = String(s.openCount);
        const unsentEl = document.getElementById('dock-unsent');
        const sendBtn = document.getElementById('dock-send');
        if (unsentEl && sendBtn && typeof s.unsent === 'number') {
          unsentEl.textContent = s.unsent + ' unsent';
          unsentEl.hidden = s.unsent === 0;
          sendBtn.dataset.hasUnsent = String(s.unsent > 0);
        }
      };

      window.addEventListener('message', (event) => {
        if (event.origin !== window.location.origin) return;
        const data = event.data;
        if (!data || typeof data !== 'object') return;
        const srcFrame = allPreviewFrames().find((f) => f.contentWindow === event.source);
        const frameName = srcFrame === dualPhoneFrame ? 'phone' : (srcFrame === dualDeskFrame ? 'desktop' : 'single');
        if (data.type === 'baseline-review:overlay-ready') {
          postToFrame(srcFrame, { type: 'baseline-review:shell-ready', pane: frameName });
          if (data.route && data.route.startsWith('/')) {
            lastPath = data.route;
            label.textContent = data.route;
            renderVariantBar();
          }
          return;
        }
        if (data.type === 'baseline-review:state') {
          if (srcFrame === activeFrame()) applyDockState(data);
          return;
        }
        if (data.type === 'baseline-review:diagnostics') {
          diagByFrame.set(frameName, { ...data, frameName });
          renderDiagnostics();
          return;
        }
        if (data.type === 'baseline-review:mood-data') {
          if (data.colors && typeof data.colors === 'object') {
            moodBaseline.colors = { ...data.colors };
            moodBaseline.radiusPx = typeof data.radiusPx === 'number' ? data.radiusPx : null;
            if (moodBaseline.radiusPx !== null && moodState.radiusPx === null) {
              moodRadius.value = String(moodBaseline.radiusPx);
              moodRadiusVal.textContent = moodBaseline.radiusPx + 'px';
            }
            renderMoodColors();
            renderMoodContrast();
          }
          return;
        }
        if (data.type === 'baseline-review:sections' && Array.isArray(data.sections)) {
          orderBaseline = data.sections.map((s) => ({ selector: String(s.selector || ''), label: String(s.label || s.selector || '') })).filter((s) => s.selector);
          orderCurrent = orderBaseline.slice();
          renderOrderList();
          return;
        }
        if (data.type === 'baseline-review:remix-target' && data.selector) {
          remixTarget = data;
          remixSourceFrame = srcFrame || activeFrame();
          remixTitle.textContent = 'Remix ' + (data.scopeMode || 'section') + ': ' + (data.label || data.selector);
          remixScopeSec.setAttribute('aria-pressed', String(data.scopeMode === 'section'));
          remixScopeBlk.setAttribute('aria-pressed', String(data.scopeMode === 'block'));
          remixParent.disabled = !data.canParent;
          remixInner.disabled = !data.canInner;
          moodDrawer.hidden = true; moodBtn.setAttribute('aria-pressed', 'false');
          orderDrawer.hidden = true; orderBtn.setAttribute('aria-pressed', 'false');
          statePop.hidden = true; stateBtn.setAttribute('aria-pressed', 'false');
          remixComposer.hidden = false;
          return;
        }
        if (data.type === 'baseline-review:variant-status') {
          if (data.remixId === activeRemixId && data.missing) variantWarn.hidden = false;
          else if (data.remixId === activeRemixId) variantWarn.hidden = true;
          return;
        }
        if (data.type === 'baseline-review:scroll' && dualMode && syncScroll && typeof data.ratio === 'number') {
          const peer = srcFrame === dualDeskFrame ? dualPhoneFrame : (srcFrame === dualPhoneFrame ? dualDeskFrame : null);
          if (peer) postToFrame(peer, { type: 'baseline-review:cmd', action: 'scroll-ratio', ratio: data.ratio });
        }
      });

      for (const f of allPreviewFrames()) {
        f.addEventListener('load', () => {
          const paneName = f === dualPhoneFrame ? 'phone' : (f === dualDeskFrame ? 'desktop' : 'single');
          postToFrame(f, { type: 'baseline-review:shell-ready', pane: paneName });
          syncUrl();
        });
      }

      label.addEventListener('click', () => {
        const open = routePop.hidden;
        routePop.hidden = !open;
        label.setAttribute('aria-expanded', String(open));
        if (open) {
          diagPop.hidden = true;
          diagBtn.setAttribute('aria-expanded', 'false');
          routeInput.value = lastPath;
          loadRoutes();
        }
      });
      routeSearch.addEventListener('input', () => renderRouteList(routeSearch.value));
      routeForm.addEventListener('submit', (e) => {
        e.preventDefault();
        navigateRoute(routeInput.value || '/');
      });
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          if (!routePop.hidden) { routePop.hidden = true; label.setAttribute('aria-expanded', 'false'); }
          if (!diagPop.hidden) { diagPop.hidden = true; diagBtn.setAttribute('aria-expanded', 'false'); }
          if (!moodDrawer.hidden) setMoodOpen(false);
          if (!orderDrawer.hidden) setOrderOpen(false);
          if (!statePop.hidden) setStateOpen(false);
          if (!remixComposer.hidden) closeRemixShell(true);
        }
      });

      paneDesktop.addEventListener('pointerdown', () => setActivePane('desktop'));
      panePhone.addEventListener('pointerdown', () => setActivePane('phone'));
      syncBtn.addEventListener('click', () => {
        syncScroll = !syncScroll;
        syncBtn.setAttribute('aria-pressed', String(syncScroll));
      });
      dualBtn.addEventListener('click', () => setMode({ dual: !dualMode, compare: false }));
      if (compareBtn) compareBtn.addEventListener('click', () => setMode({ dual: false, compare: !compareMode }));
      diagBtn.addEventListener('click', () => {
        const open = diagPop.hidden;
        diagPop.hidden = !open;
        diagBtn.setAttribute('aria-expanded', String(open));
        if (open) {
          routePop.hidden = true;
          label.setAttribute('aria-expanded', 'false');
          postToFrame(activeFrame(), { type: 'baseline-review:cmd', action: 'run-diagnostics' });
        }
      });

      for (const btn of document.querySelectorAll('[data-cmd]')) {
        btn.addEventListener('click', () => {
          const cmd = btn.dataset.cmd;
          if (dualMode && (cmd === 'guides' || cmd === 'reduced-motion')) {
            const nextOn = btn.getAttribute('aria-pressed') !== 'true';
            for (const f of [dualDeskFrame, dualPhoneFrame]) {
              postToFrame(f, { type: 'baseline-review:cmd', action: cmd, enabled: nextOn });
            }
            return;
          }
          postToFrame(activeFrame(), { type: 'baseline-review:cmd', action: cmd });
        });
      }

      window.addEventListener('resize', () => { syncFit(); syncSize(); });
      document.getElementById('replay-btn').addEventListener('click', () => {
        const f = activeFrame();
        try { f.contentWindow.location.reload(); } catch { f.src = f.src; }
      });
      if (fullBtn) {
        fullBtn.addEventListener('click', () => {
          setMode({ dual: false, compare: false, full: true });
        });
      }
      for (const btn of btns) {
        btn.addEventListener('click', () => applyWidth(Number(btn.dataset.w)));
      }

      // Compare split curtain drag
      if (compareDivider && compareStage) {
        let cmpDrag = false;
        const setSplit = (pct) => {
          const clamped = Math.max(5, Math.min(95, pct));
          compareTop.style.clipPath = 'inset(0 ' + (100 - clamped).toFixed(2) + '% 0 0)';
          compareDivider.style.left = clamped.toFixed(2) + '%';
        };
        compareDivider.addEventListener('pointerdown', (e) => { cmpDrag = true; try { compareDivider.setPointerCapture(e.pointerId); } catch {} });
        compareDivider.addEventListener('pointermove', (e) => {
          if (!cmpDrag) return;
          const r = compareStage.getBoundingClientRect();
          setSplit(((e.clientX - r.left) / Math.max(1, r.width)) * 100);
        });
        compareDivider.addEventListener('pointerup', () => { cmpDrag = false; });
      }

      // Single-frame width resize handle
      let dragState = null;
      handle.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        dragState = { startX: e.clientX, startWidth: curWidth, startScale: curScale };
        frame.style.pointerEvents = 'none';
        handle.dataset.dragging = 'true';
        try { handle.setPointerCapture(e.pointerId); } catch {}
      });
      handle.addEventListener('pointermove', (e) => {
        if (!dragState) return;
        const nextWidth = clampWidth(Math.round(dragState.startWidth + ((e.clientX - dragState.startX) * 2) / dragState.startScale));
        applyWidth(nextWidth);
      });
      const endDrag = (e) => {
        if (!dragState) return;
        dragState = null;
        frame.style.pointerEvents = '';
        delete handle.dataset.dragging;
        try { handle.releasePointerCapture(e.pointerId); } catch {}
      };
      handle.addEventListener('pointerup', endDrag);
      handle.addEventListener('pointercancel', endDrag);
      handle.addEventListener('keydown', (e) => {
        const step = e.shiftKey ? 50 : 10;
        if (e.key === 'ArrowLeft') { e.preventDefault(); applyWidth(curWidth - step); }
        else if (e.key === 'ArrowRight') { e.preventDefault(); applyWidth(curWidth + step); }
      });

      if (fullMode && !dualMode) setMode({ dual: false, compare: false, full: true });
      else { syncFit(); syncSize(); }
      loadVariants();
    })();
  </script>
</body>
</html>`;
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
      `#${index + 1} ${comment.id} [${comment.status}] ${comment.page}${vp}${paneTag}${scrollTag}`,
      `  element: ${comment.selector}${comment.label ? ` (${comment.label})` : ''}`,
      comment.sectionSelector ? `  section: ${comment.sectionSelector}${comment.sectionLabel ? ` (${comment.sectionLabel})` : ''}` : null,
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
  return /^\/(?:index\.html?)?$/i.test(raw) ? '/' : raw;
}

const ALLOWED_KINDS = new Set(['element', 'group', 'region', 'tune', 'copy', 'remix', 'reorder']);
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
  const page = normalizeRoute(body.page);
  const selector = String(body.selector ?? 'body').slice(0, 400) || 'body';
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
  if (!text && !tags?.length && !intentTags?.length && !copyChanges?.length && !tunerChanges?.length && !sectionOrder?.length) {
    return { error: 'Comment text is required.' };
  }
  const kind = ALLOWED_KINDS.has(body.kind)
    ? body.kind
    : (copyChanges?.length ? 'copy' : (group?.length > 1 ? 'group' : (region ? 'region' : (tunerChanges?.length ? 'tune' : 'element'))));
  return {
    kind,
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

export function createReviewServer({ dir = null, proxy = null, compareUrl = '', port = 4410, store: storePath, noCapture = false, fallbackPort = false, maxPortOffset = 20 }) {
  if (Boolean(dir) === Boolean(proxy)) throw Error('Specify exactly one of dir or proxy.');
  if (proxy && !isLoopbackProxyUrl(proxy)) throw Error('Proxy target must be a loopback http:// URL.');
  const root = dir ? path.resolve(dir) : null;
  const resolvedStore = path.resolve(storePath);
  const storeDir = path.dirname(resolvedStore);
  const sseClients = new Set();
  let pageCache = { at: 0, pages: [] };
  let captureQueue = Promise.resolve();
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
      if (root) return sendJson(res, 200, { pages: listHtmlPages(root), source: 'dir' });
      const now = Date.now();
      if (now - pageCache.at > 10000 || !pageCache.pages.length) {
        pageCache = { at: now, pages: await discoverProxyPages(proxy) };
      }
      return sendJson(res, 200, { pages: pageCache.pages, source: 'proxy' });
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
      '  npm run design:review -- serve --dir <folder> [--port 4410] [--strict-port] [--store <file>] [--open]',
      '  npm run design:review -- serve --proxy <loopback-url> [--port 4410] [--strict-port] [--store <file>] [--open]',
      '  npm run design:review -- list [--store <file> | --dir <folder>] [--all] [--json]',
      '  npm run design:review -- ack <id...> [--store <file> | --dir <folder>] [--note "<text>"]',
      '  npm run design:review -- resolve <id...> [--store <file> | --dir <folder>] [--note "<text>"]',
      '  npm run design:review -- dismiss <id...> [--store <file> | --dir <folder>] [--note "<text>"]',
      '  npm run design:review -- reopen <id...> [--store <file> | --dir <folder>]',
      '  npm run design:review -- reply <id> "<text>" [--store <file> | --dir <folder>]',
      '  npm run design:review -- snapshot --id <comment-id> [--url <loopback-url>] [--store <file> | --dir <folder>]',
      '  npm run design:review -- variants [--store <file> | --dir <folder>] [--json]',
      '  npm run design:review -- variant-publish --id <remix-id> --key <a-z> --html <file> [--css <file>] [--label "..."] [--summary "..."] [--route "/"] [--section "<selector>"] [--section-label "..."] [--store <file> | --dir <folder>]',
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
      html,
      css,
    });
    console.log(`${manifest.id}:${options.key} published (${manifest.variants.length} variant(s))`);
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
