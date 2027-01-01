import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { request as httpRequest } from 'node:http';
import path from 'node:path';
import { normalizeRoute } from './review-store.mjs';

export function isLoopbackProxyUrl(value) {
  let url;
  try { url = new URL(String(value)); } catch { return false; }
  if (url.protocol !== 'http:') return false;
  const host = url.hostname.toLowerCase();
  return host === '127.0.0.1' || host === 'localhost' || host === '[::1]' || host === '::1';
}

export function loopbackProxyCandidates(proxyUrl) {
  if (!isLoopbackProxyUrl(proxyUrl)) {
    throw Error('Proxy target must be a loopback http:// URL (127.0.0.1, localhost or [::1]).');
  }
  const parsed = new URL(String(proxyUrl));
  const portSuffix = parsed.port ? `:${parsed.port}` : '';
  const host = parsed.hostname.toLowerCase();
  const orderedHosts = host === '127.0.0.1'
    ? ['127.0.0.1', '[::1]', 'localhost']
    : (host === '[::1]' || host === '::1'
      ? ['[::1]', '127.0.0.1', 'localhost']
      : ['localhost', '127.0.0.1', '[::1]']);
  return orderedHosts
    .map((h) => `http://${h}${portSuffix}`)
    .filter((candidate) => isLoopbackProxyUrl(candidate));
}

const RETRYABLE_LOOPBACK_ERROR_CODES = new Set([
  'ECONNREFUSED',
  'EADDRNOTAVAIL',
  'EAFNOSUPPORT',
  'ENETUNREACH',
  'EHOSTUNREACH',
  'ENOTFOUND',
]);

export function isRetryableLoopbackError(error) {
  const code = typeof error?.code === 'string' ? error.code : '';
  return RETRYABLE_LOOPBACK_ERROR_CODES.has(code);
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

const SKIP_STATIC_WALK_DIRS = new Set([
  '_astro',
  '_emdash',
  '_image',
  '__review',
  'api',
  'node_modules',
  'review-captures',
  'review-rounds',
  'review-variants',
  'settled',
]);

export function listHtmlPages(dir) {
  if (!dir || !existsSync(dir)) return [];
  const topFiles = [];
  const nestedRoutes = [];
  const walk = (currentDir, relPrefix, depth) => {
    if (depth > 4) return;
    let entries = [];
    try { entries = readdirSync(currentDir, { withFileTypes: true }); } catch { return; }
    for (const entry of entries) {
      if (!entry.name || entry.name.startsWith('.')) continue;
      if (depth === 0 && entry.isFile() && /\.html?$/i.test(entry.name)) {
        topFiles.push(entry.name);
      } else if (entry.isDirectory() && !SKIP_STATIC_WALK_DIRS.has(entry.name)) {
        const subRel = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
        const subDir = path.join(currentDir, entry.name);
        if (existsSync(path.join(subDir, 'index.html')) || existsSync(path.join(subDir, 'index.htm'))) {
          nestedRoutes.push(`/${subRel}`);
        }
        walk(subDir, subRel, depth + 1);
      }
    }
  };
  walk(dir, '', 0);
  topFiles.sort((a, b) => a.localeCompare(b));
  const idx = topFiles.indexOf('index.html');
  if (idx > 0) {
    topFiles.splice(idx, 1);
    topFiles.unshift('index.html');
  }
  nestedRoutes.sort((a, b) => a.localeCompare(b));
  return [...topFiles, ...nestedRoutes].slice(0, MAX_DISCOVERED_ROUTES);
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
  let cleaned = String(html || '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(script|textarea|noscript)\b[^>]*>[\s\S]*?<\/\1>/gi, '');
  let prev;
  do {
    prev = cleaned;
    cleaned = cleaned.replace(/<template\b[^>]*>(?:(?!<template\b)[\s\S])*?<\/template>/gi, '');
  } while (cleaned !== prev);
  const re = /<a\b[^>]*?\shref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>"']+))/gi;
  let m;
  while ((m = re.exec(cleaned)) !== null) {
    const href = (m[1] ?? m[2] ?? m[3] ?? '').replace(/&amp;/g, '&');
    const norm = normalizeDiscoveredPath(href, allowedOrigin);
    if (norm && !seen.has(norm)) { seen.add(norm); out.push(norm); }
    if (out.length >= MAX_DISCOVERED_ROUTES) break;
  }
  return out;
}

function fetchSingleLoopbackText(candidateOrigin, reqPath, timeoutMs = 2000) {
  return new Promise((resolve) => {
    const target = new URL(reqPath, candidateOrigin);
    let settled = false;
    const finish = (out) => {
      if (settled) return;
      settled = true;
      resolve(out);
    };
    const req = httpRequest(target, { method: 'GET', timeout: timeoutMs, headers: { host: target.host } }, (res) => {
      if ((res.statusCode ?? 500) < 200 || (res.statusCode ?? 500) >= 300) {
        res.resume();
        finish({ status: res.statusCode ?? 500, body: '', retryable: false });
        return;
      }
      const chunks = [];
      let total = 0;
      res.on('data', (chunk) => {
        total += chunk.length;
        if (total <= MAX_ROUTE_FETCH_BYTES) chunks.push(chunk);
      });
      res.on('end', () => finish({ status: res.statusCode ?? 200, body: Buffer.concat(chunks).toString('utf8'), retryable: false }));
    });
    req.on('timeout', () => { req.destroy(); finish({ status: 0, body: '', retryable: false }); });
    req.on('error', (err) => finish({ status: 0, body: '', retryable: isRetryableLoopbackError(err) }));
    req.end();
  });
}

async function fetchLoopbackText(targetOrigin, reqPath, timeoutMs = 2000) {
  const candidates = isLoopbackProxyUrl(targetOrigin) ? loopbackProxyCandidates(targetOrigin) : [targetOrigin];
  for (let i = 0; i < candidates.length; i++) {
    const res = await fetchSingleLoopbackText(candidates[i], reqPath, timeoutMs);
    if (!res.retryable || i === candidates.length - 1) {
      return { status: res.status, body: res.body };
    }
  }
  return { status: 0, body: '' };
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
