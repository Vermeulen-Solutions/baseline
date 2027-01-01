import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { createReadStream, existsSync, mkdirSync, readFileSync, statSync, unlinkSync, watch } from 'node:fs';
import { createServer, request as httpRequest } from 'node:http';
import { connect as netConnect } from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CAPTURE_DIR_NAME, VALID_ROUND_ID_RE, captureCommentCrop, captureMotionFilmstrip, captureRouteThumbnail, normalizeStressPreset, pruneRoundSnapshots, resolveRoundSnapshotPath, sanitizeCaptureMood, sanitizeCapturePath, writeRoundSnapshot } from './review-capture.mjs';
import {
  dealVariantGrammars,
  isValidRemixId,
  isValidVariantKey,
  listVariantManifests,
  readVariantBundle,
  recordVariantDecision,
  variantsRootFor,
} from './review-variants.mjs';
import { safeShellPath, renderReviewShell, normalizeClientLang, renderClientAccessDeniedPage, loadReviewProtocolBrowserSource } from './review-shell.mjs';
import { readReviewContext, resolveContextAsset } from './review-context.mjs';
import {
  LEARNING_DECISIONS,
  sanitizeAssumptionDecisionInput,
  sanitizeLearningInput,
  sanitizeRetirementInput,
} from './review-learnings.mjs';
import {
  resolveRequest,
  listHtmlPages,
  MAX_OVERVIEW_ROUTES,
  normalizeRoutesList,
  probeRouteStatuses,
  discoverProxyPages,
  isLoopbackProxyUrl,
  loopbackProxyCandidates,
  isRetryableLoopbackError,
} from './review-overview.mjs';
import { ALLOWED_STATUSES, CLIENT_ALLOWED_COMMENT_KINDS, CLIENT_ALLOWED_DIRECTIONS, WAIT_HEARTBEAT_FILE, isActiveStatus, nextStoreTimestamp, readStore, writeStore, sanitizeSendInput, sanitizeCommentInput, sanitizeSettledInput, sanitizeRoundInput, readWaitHeartbeat, normalizeRoute, readDiagnostics, redactCommentForClient, redactStoreForClient } from './review-store.mjs';

const OVERLAY_URL = '/__review/overlay.js';
const OVERLAY_TAG = `<script src="${OVERLAY_URL}" defer></script>`;
const OVERLAY_DIR = fileURLToPath(new URL('./', import.meta.url));

const OVERLAY_CSS_MARKER = '/*__BR_OVERLAY_CSS__*/\'\'';
const OVERLAY_PROTOCOL_MARKER = '/*__BR_OVERLAY_PROTOCOL__*/';
const OVERLAY_MODULES = Object.freeze([
  ['/*__BR_OVERLAY_DOM__*/', 'review-overlay-dom.js'],
  ['/*__BR_OVERLAY_STRESS__*/', 'review-overlay-stress.js'],
  ['/*__BR_OVERLAY_CORE__*/', 'overlay/core.js'],
  ['/*__BR_OVERLAY_VARIANTS__*/', 'overlay/variants.js'],
  ['/*__BR_OVERLAY_MOOD_SECTIONS__*/', 'overlay/mood-sections.js'],
  ['/*__BR_OVERLAY_FOCAL__*/', 'overlay/focal.js'],
  ['/*__BR_OVERLAY_DIAGNOSTICS__*/', 'overlay/diagnostics.js'],
  ['/*__BR_OVERLAY_EVENTS__*/', 'overlay/events.js'],
  ['/*__BR_OVERLAY_PICK_MOTION__*/', 'overlay/pick-motion.js'],
  ['/*__BR_OVERLAY_NOTES_TUNER__*/', 'overlay/notes-tuner.js'],
]);

/** Assembles the single browser bundle served at `/__review/overlay.js` from sibling CSS/helper/feature files. */
export function loadOverlayBundle() {
  const css = readFileSync(path.join(OVERLAY_DIR, 'review-overlay.css'), 'utf8');
  let bundle = readFileSync(path.join(OVERLAY_DIR, 'review-overlay.js'), 'utf8');
  if (!bundle.includes(OVERLAY_CSS_MARKER)) {
    throw new Error(`review-overlay.js is missing CSS placeholder ${OVERLAY_CSS_MARKER}`);
  }
  bundle = bundle.replace(OVERLAY_CSS_MARKER, () => JSON.stringify(css));
  if (!bundle.includes(OVERLAY_PROTOCOL_MARKER)) {
    throw new Error(`review-overlay.js is missing protocol placeholder ${OVERLAY_PROTOCOL_MARKER}`);
  }
  bundle = bundle.replace(OVERLAY_PROTOCOL_MARKER, () => loadReviewProtocolBrowserSource());
  for (const [marker, rel] of OVERLAY_MODULES) {
    if (!bundle.includes(marker)) {
      throw new Error(`review-overlay.js is missing module placeholder ${marker} for ${rel}`);
    }
    const part = readFileSync(path.join(OVERLAY_DIR, rel), 'utf8');
    bundle = bundle.replace(marker, () => part);
  }
  return bundle;
}
const MAX_BODY_BYTES = 256 * 1024;
const MAX_ROUND_BODY_BYTES = 2 * 1024 * 1024;
const MAX_STORED_ROUNDS = 20;
export const TYPES = Object.freeze({
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.avif': 'image/avif', '.gif': 'image/gif', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff', '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml', '.ics': 'text/calendar; charset=utf-8', '.mp4': 'video/mp4', '.webm': 'video/webm',
});

export { isLoopbackProxyUrl, loopbackProxyCandidates, isRetryableLoopbackError };

function probeSingleLoopbackOrigin(originUrl, timeoutMs = 800) {
  return new Promise((resolve) => {
    let parsed;
    try { parsed = new URL(originUrl); } catch {
      resolve({ ok: false, origin: originUrl, code: 'EINVAL', message: 'Invalid URL' });
      return;
    }
    const rawHost = parsed.hostname.replace(/^\[|\]$/g, '');
    const port = Number(parsed.port) || 80;
    let settled = false;
    const sock = netConnect({ host: rawHost, port });
    const done = (result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (!sock.destroyed) sock.destroy();
      resolve(result);
    };
    const timer = setTimeout(() => {
      done({ ok: false, origin: originUrl, code: 'ETIMEDOUT', message: `Timed out after ${timeoutMs}ms` });
    }, timeoutMs);
    timer.unref?.();
    sock.once('connect', () => done({ ok: true, origin: originUrl }));
    sock.once('error', (err) => done({
      ok: false,
      origin: originUrl,
      code: err?.code || 'PROXY_ERROR',
      message: err?.message || String(err),
    }));
  });
}

export async function probeLoopbackProxy(proxyUrl, { timeoutMs = 800, preferredOrigin = null } = {}) {
  const candidates = loopbackProxyCandidates(proxyUrl);
  const configuredOrigin = candidates[0];
  const ordered = preferredOrigin && candidates.includes(preferredOrigin)
    ? [preferredOrigin, ...candidates.filter((c) => c !== preferredOrigin)]
    : candidates;
  const tried = [];
  let lastError = null;
  for (const candidate of ordered) {
    tried.push(candidate);
    const res = await probeSingleLoopbackOrigin(candidate, timeoutMs);
    if (res.ok) {
      return {
        reachable: true,
        configuredOrigin,
        resolvedOrigin: candidate,
        failedOver: candidate !== configuredOrigin,
        tried,
        lastError: null,
      };
    }
    lastError = { code: res.code, message: res.message };
  }
  return {
    reachable: false,
    configuredOrigin,
    resolvedOrigin: null,
    failedOver: false,
    tried,
    lastError,
  };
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

export const CLIENT_TOKEN_COOKIE = 'br_client_token';
const CLIENT_ALLOWED_KIND_SET = new Set(CLIENT_ALLOWED_COMMENT_KINDS);
const CLIENT_ALLOWED_DIR_SET = new Set(CLIENT_ALLOWED_DIRECTIONS);
const CLIENT_DISALLOWED_COMMENT_FIELDS = Object.freeze([
  'tunerChanges', 'sectionOrder', 'insertSpec', 'focalSpec', 'compassSpec',
  'motionSpec', 'carrySpec', 'revertSpec', 'variantDecision', 'question',
  'options', 'ruleRef', 'intentTags', 'layoutGrammars', 'mediaAssets',
  'promoteToBlock', 'targetGround', 'stressPreset', 'group',
  'capture', 'variantCount', 'tags', 'runtime', 'styles', 'nearby',
]);
const CLIENT_ALLOWED_COMMENT_FIELDS = Object.freeze([
  'kind', 'page', 'scope', 'selector', 'label', 'sectionSelector', 'sectionLabel',
  'elementText', 'viewport', 'pane', 'scrollY', 'box', 'region', 'source',
  'copyChanges', 'text', 'authorName',
]);
const SHARE_HOST_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*(?::(\d{1,5}))?$/i;

export function stripClientTokenCookie(cookieHeader) {
  if (typeof cookieHeader !== 'string' || !cookieHeader) return '';
  const kept = [];
  for (const part of cookieHeader.split(';')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const eq = trimmed.indexOf('=');
    const key = eq > 0 ? trimmed.slice(0, eq).trim() : '';
    if (key === CLIENT_TOKEN_COOKIE) continue;
    kept.push(trimmed);
  }
  return kept.join('; ');
}

export function isClientBlockedSitePath(pathname) {
  let decoded = String(pathname ?? '').split(/[?#]/)[0];
  if (!decoded) return false;
  for (let i = 0; i < 3; i += 1) {
    if (decoded.includes('\0') || decoded.includes('%00')) return true;
    const next = safeDecodeURIComponent(decoded);
    if (next === null) return true;
    if (next === decoded) break;
    decoded = next;
  }
  const slashNorm = decoded.replace(/\\/g, '/');
  const norm = path.posix.normalize(slashNorm.startsWith('/') ? slashNorm : `/${slashNorm}`);
  const lower = norm.toLowerCase();
  if (lower === '/_styleguide' || lower.startsWith('/_styleguide/')) {
    return true;
  }
  if (lower === '/_emdash' || lower.startsWith('/_emdash/')) {
    if (lower.startsWith('/_emdash/api/media/file/')) {
      const tail = norm.slice('/_emdash/api/media/file/'.length);
      return !tail || tail.includes('..');
    }
    return true;
  }
  return false;
}

export function generateClientToken() {
  return randomBytes(24).toString('base64url');
}

export function verifyClientToken(candidate, expected) {
  if (typeof candidate !== 'string' || typeof expected !== 'string') return false;
  if (!candidate || !expected) return false;
  const hA = createHash('sha256').update(candidate, 'utf8').digest();
  const hB = createHash('sha256').update(expected, 'utf8').digest();
  return timingSafeEqual(hA, hB) && candidate.length === expected.length;
}

export function parseCookies(cookieHeader) {
  const map = new Map();
  if (typeof cookieHeader !== 'string' || !cookieHeader) return map;
  for (const part of cookieHeader.split(';')) {
    const eq = part.indexOf('=');
    if (eq <= 0) continue;
    const key = part.slice(0, eq).trim();
    const val = part.slice(eq + 1).trim();
    if (key) map.set(key, val);
  }
  return map;
}

export function normalizeClientHost(raw) {
  const cleaned = String(raw ?? '').trim().toLowerCase().replace(/\.$/, '');
  const m = SHARE_HOST_RE.exec(cleaned);
  if (!m) return '';
  if (m[1] !== undefined) {
    const portNum = Number(m[1]);
    if (!Number.isInteger(portNum) || portNum < 1 || portNum > 65535) return '';
  }
  return cleaned;
}

function stripDefaultPort(host, proto) {
  const lower = String(host ?? '').trim().toLowerCase();
  if (proto === 'https:' && lower.endsWith(':443')) return lower.slice(0, -4);
  if (proto === 'http:' && lower.endsWith(':80')) return lower.slice(0, -3);
  return lower;
}

function stripDefaultHostPort(host) {
  const lower = String(host ?? '').trim().toLowerCase();
  if (lower.endsWith(':443')) return lower.slice(0, -4);
  if (lower.endsWith(':80')) return lower.slice(0, -3);
  return lower;
}

export function isAllowedHost(hostHeader, port, { clientShare = false, clientHost = '' } = {}) {
  if (!clientShare) return isLoopbackHost(hostHeader, port);
  if (!hostHeader) return false;
  if (isLoopbackHost(hostHeader, port)) return true;
  const normalized = normalizeClientHost(hostHeader);
  if (!normalized) return false;
  const hostOnly = normalized.includes(':') ? normalized.slice(0, normalized.lastIndexOf(':')) : normalized;
  if (hostOnly === '127.0.0.1' || hostOnly === 'localhost') return false;
  if (clientHost) {
    const expected = normalizeClientHost(clientHost);
    if (!expected) return false;
    if (normalized === expected) return true;
    const expBare = stripDefaultHostPort(expected);
    const normBare = stripDefaultHostPort(normalized);
    if (expBare === normBare) {
      const expHasExplicitNonDefault = expected.includes(':') && expected === expBare;
      const normHasExplicitNonDefault = normalized.includes(':') && normalized === normBare;
      if (!expHasExplicitNonDefault && !normHasExplicitNonDefault) return true;
    }
    return false;
  }
  return true;
}

export function isAllowedOrigin(originHeader, reqHostHeader, port, { clientShare = false, clientHost = '', https = false } = {}) {
  if (!clientShare) return isLoopbackOrigin(originHeader, port);
  if (!originHeader || !reqHostHeader) return false;
  let url;
  try { url = new URL(String(originHeader)); } catch { return false; }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return false;
  if (isLoopbackHost(reqHostHeader, port)) return isLoopbackOrigin(originHeader, port);
  if (https && url.protocol !== 'https:') return false;
  if (!isAllowedHost(reqHostHeader, port, { clientShare, clientHost })) return false;
  return stripDefaultPort(url.host, url.protocol) === stripDefaultPort(reqHostHeader, url.protocol);
}

function isForwardedHttps(req) {
  if (req.socket?.encrypted) return true;
  const xfp = String(req.headers['x-forwarded-proto'] ?? '').split(',')[0].trim().toLowerCase();
  if (xfp === 'https') return true;
  const cfVisitor = String(req.headers['cf-visitor'] ?? '');
  if (/"scheme"\s*:\s*"https"/i.test(cfVisitor)) return true;
  const forwarded = String(req.headers.forwarded ?? '');
  if (/\bproto="?https"?(?=[;\s,]|$)/i.test(forwarded)) return true;
  return false;
}

function extractClientIp(req) {
  const remote = String(req.socket?.remoteAddress ?? '').trim();
  const isLocalRemote = remote === '127.0.0.1' || remote === '::1' || remote === '::ffff:127.0.0.1';
  if (isLocalRemote) {
    const cfIp = String(req.headers['cf-connecting-ip'] ?? '').trim();
    if (cfIp) return cfIp.slice(0, 64);
    const xffParts = String(req.headers['x-forwarded-for'] ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (xffParts.length) return xffParts[xffParts.length - 1].slice(0, 64);
  }
  return (remote || 'unknown').slice(0, 64);
}

function createWriteRateLimiter({ max = 30, windowMs = 60_000 } = {}) {
  const limit = Number.isInteger(max) && max > 0 ? max : 30;
  const span = Number.isFinite(windowMs) && windowMs >= 1000 ? windowMs : 60_000;
  const buckets = new Map();
  return {
    check(ip) {
      const now = Date.now();
      if (buckets.size > 2000) {
        for (const [key, entry] of buckets) {
          if (now >= entry.resetAt) buckets.delete(key);
        }
      }
      const key = String(ip || 'unknown');
      let entry = buckets.get(key);
      if (!entry || now >= entry.resetAt) {
        entry = { count: 0, resetAt: now + span };
        buckets.set(key, entry);
      }
      entry.count += 1;
      if (entry.count > limit) {
        return { allowed: false, retryAfterSec: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)) };
      }
      return { allowed: true, retryAfterSec: 0 };
    },
  };
}

const REVIEW_SECURITY_HEADERS = Object.freeze({
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'cross-origin-resource-policy': 'same-origin',
});

function isCrossSiteFetch(req) {
  const value = req.headers['sec-fetch-site'];
  if (typeof value !== 'string' || value.trim().toLowerCase() !== 'cross-site') return false;
  const method = String(req.method ?? 'GET').toUpperCase();
  const mode = String(req.headers['sec-fetch-mode'] ?? '').trim().toLowerCase();
  const dest = String(req.headers['sec-fetch-dest'] ?? '').trim().toLowerCase();
  // Allow safe top-level GET/HEAD document navigations (e.g. clicking a shared review link from email/Slack/Notion).
  if ((method === 'GET' || method === 'HEAD') && mode === 'navigate' && dest === 'document') {
    return false;
  }
  return true;
}

function safeDecodeURIComponent(value) {
  try { return decodeURIComponent(value); } catch { return null; }
}


export function stripAstroDevToolbar(html) {
  return String(html)
    .replace(/<script\b[^>]*\bsrc=["'][^"']*dev-toolbar\/entrypoint\.js[^"']*["'][^>]*>\s*<\/script>/gi, '')
    .replace(/<astro-dev-toolbar\b[^>]*>[\s\S]*?<\/astro-dev-toolbar>/gi, '');
}

const OVERLAY_SCRIPT_RE = /<script\b[^>]*\bsrc=["']\/__review\/overlay\.js["'][^>]*>/i;

export function injectOverlay(html, { httpStatus = null } = {}) {
  const source = String(html);
  const hasErrorStatus = Number.isInteger(httpStatus) && httpStatus >= 400;
  const statusAttr = hasErrorStatus ? ` data-br-http-status="${httpStatus}"` : '';
  if (OVERLAY_SCRIPT_RE.test(source)) {
    if (!hasErrorStatus || source.includes('data-br-http-status=')) return source;
    return source.replace(
      /(<script\b[^>]*\bsrc=["']\/__review\/overlay\.js["'])/i,
      `$1${statusAttr}`,
    );
  }
  const tag = hasErrorStatus
    ? `<script src="${OVERLAY_URL}"${statusAttr} defer></script>`
    : OVERLAY_TAG;
  const lower = source.toLowerCase();
  const bodyIdx = lower.lastIndexOf('</body>');
  if (bodyIdx !== -1) return source.slice(0, bodyIdx) + tag + source.slice(bodyIdx);
  const headIdx = lower.lastIndexOf('</head>');
  if (headIdx !== -1) return source.slice(0, headIdx) + tag + source.slice(headIdx);
  return source + tag;
}

function relaxSingleCspPolicy(policy) {
  const directives = new Map();
  for (const part of policy.split(';')) {
    const tokens = part.trim().split(/\s+/).filter(Boolean);
    if (!tokens.length) continue;
    const name = tokens[0].toLowerCase();
    directives.set(name, tokens.slice(1));
  }
  if (!directives.size) return '';
  const ensureSelf = (name, extra = [], { stripInlineHashes = false, stripStrictDynamic = false } = {}) => {
    const base = directives.get(name) ?? (directives.get('default-src') ? [...directives.get('default-src')] : ["'self'"]);
    const next = base.filter((src) => {
      if (src === "'none'") return false;
      if (stripInlineHashes && /^'(?:sha(?:256|384|512)-|nonce-)/i.test(src)) return false;
      if (stripStrictDynamic && src.toLowerCase() === "'strict-dynamic'") return false;
      return true;
    });
    if (!next.includes("'self'")) next.unshift("'self'");
    for (const token of extra) {
      if (!next.includes(token)) next.push(token);
    }
    directives.set(name, next);
  };
  if (directives.has('script-src') || directives.has('default-src')) ensureSelf('script-src', [], { stripStrictDynamic: true });
  if (directives.has('script-src-elem')) ensureSelf('script-src-elem', [], { stripStrictDynamic: true });
  if (directives.has('style-src') || directives.has('default-src')) ensureSelf('style-src', ["'unsafe-inline'"], { stripInlineHashes: true });
  if (directives.has('style-src-elem')) ensureSelf('style-src-elem', ["'unsafe-inline'"], { stripInlineHashes: true });
  if (directives.has('style-src-attr')) ensureSelf('style-src-attr', ["'unsafe-inline'"], { stripInlineHashes: true });
  if (directives.has('img-src')) ensureSelf('img-src', ['data:']);
  if (directives.has('frame-ancestors')) {
    const fa = (directives.get('frame-ancestors') || []).filter((s) => s !== "'none'");
    if (!fa.includes("'self'")) fa.unshift("'self'");
    directives.set('frame-ancestors', fa);
  }
  if (directives.has('connect-src') || directives.has('default-src')) {
    ensureSelf('connect-src', ['ws://127.0.0.1:*', 'ws://localhost:*', 'ws://[::1]:*', 'wss:']);
  }
  return [...directives.entries()].map(([name, sources]) => `${name} ${sources.join(' ')}`).join('; ');
}

export function relaxLoopbackCsp(cspHeader) {
  if (!cspHeader || typeof cspHeader !== 'string') return cspHeader;
  return cspHeader
    .split(',')
    .map((p) => relaxSingleCspPolicy(p))
    .filter(Boolean)
    .join(', ');
}


function sendJson(res, status, payload) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...REVIEW_SECURITY_HEADERS });
  res.end(JSON.stringify(payload));
}

function readJsonBody(req, maxBytes = MAX_BODY_BYTES) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    let settled = false;
    req.on('data', (chunk) => {
      if (settled) return;
      total += chunk.length;
      if (total > maxBytes) {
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

const MAX_PROXY_BODY_BYTES = 16 * 1024 * 1024;

function bufferProxyBody(req, maxBytes = MAX_PROXY_BODY_BYTES) {
  const method = String(req.method || 'GET').toUpperCase();
  if (method === 'GET' || method === 'HEAD') return Promise.resolve(null);
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    let settled = false;
    req.on('data', (chunk) => {
      if (settled) return;
      total += chunk.length;
      if (total > maxBytes) {
        settled = true;
        req.resume();
        const err = Error('Proxy request payload too large');
        err.status = 413;
        reject(err);
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (settled) return;
      settled = true;
      resolve(chunks.length ? Buffer.concat(chunks) : Buffer.alloc(0));
    });
    req.on('error', (err) => {
      if (settled) return;
      settled = true;
      reject(err);
    });
  });
}

async function proxyRequest(req, res, proxyTarget, parsedUrl = null, { stripClientCookie = false, onOutcome = null } = {}) {
  const candidates = typeof proxyTarget === 'string'
    ? (isLoopbackProxyUrl(proxyTarget) ? loopbackProxyCandidates(proxyTarget) : [proxyTarget])
    : proxyTarget.orderedCandidates();
  const configuredOrigin = typeof proxyTarget === 'string'
    ? candidates[0]
    : proxyTarget.configuredOrigin;

  const firstOriginUrl = new URL(candidates[0]);
  const initialTarget = parsedUrl
    ? new URL(parsedUrl.pathname + parsedUrl.search, firstOriginUrl)
    : new URL(req.url || '/', firstOriginUrl);
  if (initialTarget.origin !== firstOriginUrl.origin) {
    res.writeHead(400, { 'content-type': 'text/plain; charset=utf-8', 'x-content-type-options': 'nosniff' });
    res.end('Bad request');
    return;
  }

  let bodyBuf = null;
  try {
    bodyBuf = await bufferProxyBody(req);
  } catch (err) {
    if (!res.headersSent) {
      const sc = err?.status || 400;
      res.writeHead(sc, { 'content-type': 'text/plain; charset=utf-8', 'x-content-type-options': 'nosniff' });
      res.end(err?.message || 'Bad request');
    }
    return;
  }

  const baseHeaders = { ...req.headers };
  delete baseHeaders['accept-encoding'];
  delete baseHeaders.connection;
  delete baseHeaders['x-forwarded-host'];
  delete baseHeaders['x-forwarded-proto'];
  delete baseHeaders['x-forwarded-port'];
  delete baseHeaders['x-forwarded-ssl'];
  delete baseHeaders.forwarded;
  delete baseHeaders['cf-visitor'];
  if (stripClientCookie && typeof baseHeaders.cookie === 'string') {
    const cleaned = stripClientTokenCookie(baseHeaders.cookie);
    if (cleaned) baseHeaders.cookie = cleaned;
    else delete baseHeaders.cookie;
  }

  const rewriteUpstreamLocation = (rawLocation, originUrl) => {
    if (typeof rawLocation !== 'string' || !rawLocation) return rawLocation;
    try {
      const locUrl = new URL(rawLocation, originUrl);
      if (locUrl.origin === originUrl.origin || isLoopbackProxyUrl(locUrl.origin)) {
        return `${locUrl.pathname}${locUrl.search}${locUrl.hash}`;
      }
    } catch {}
    return rawLocation;
  };

  const tryCandidate = (index) => {
    const candidateOrigin = candidates[index];
    const originUrl = new URL(candidateOrigin);
    const target = parsedUrl
      ? new URL(parsedUrl.pathname + parsedUrl.search, originUrl)
      : new URL(req.url || '/', originUrl);
    const headers = { ...baseHeaders, host: target.host };
    if (baseHeaders.origin) headers.origin = originUrl.origin;
    if (typeof baseHeaders.referer === 'string') {
      try {
        const refUrl = new URL(baseHeaders.referer);
        headers.referer = `${originUrl.origin}${refUrl.pathname}${refUrl.search}`;
      } catch {
        delete headers.referer;
      }
    }

    const upstream = httpRequest(target, { method: req.method, headers }, (upstreamRes) => {
      if (typeof proxyTarget === 'object' && proxyTarget && typeof proxyTarget.onResolved === 'function') {
        proxyTarget.onResolved(candidateOrigin);
      }
      const statusCode = upstreamRes.statusCode ?? 502;
      const contentType = String(upstreamRes.headers['content-type'] ?? '');
      const isHtml = /\btext\/html\b/i.test(contentType);
      if (typeof onOutcome === 'function') {
        onOutcome({
          status: statusCode,
          kind: statusCode === 502 || statusCode === 504 ? 'proxy-error' : (statusCode >= 400 ? 'http-error' : 'ok'),
          upstream: candidateOrigin,
          isHtml,
        });
      }
      const outHeaders = { 'x-content-type-options': 'nosniff', ...upstreamRes.headers, 'cache-control': 'no-store' };
      delete outHeaders['x-frame-options'];
      if (typeof outHeaders.location === 'string') {
        outHeaders.location = rewriteUpstreamLocation(outHeaders.location, originUrl);
      }
      for (const cspKey of ['content-security-policy', 'content-security-policy-report-only']) {
        if (typeof outHeaders[cspKey] === 'string') outHeaders[cspKey] = relaxLoopbackCsp(outHeaders[cspKey]);
      }
      if (!isHtml || req.method === 'HEAD') {
        if (isHtml) delete outHeaders['content-length'];
        res.writeHead(statusCode, outHeaders);
        upstreamRes.pipe(res);
        return;
      }
      const chunks = [];
      upstreamRes.on('data', (chunk) => chunks.push(chunk));
      upstreamRes.on('end', () => {
        const injected = injectOverlay(
          stripAstroDevToolbar(Buffer.concat(chunks).toString('utf8')),
          { httpStatus: statusCode },
        );
        delete outHeaders['content-length'];
        delete outHeaders['content-encoding'];
        res.writeHead(upstreamRes.statusCode ?? 200, outHeaders);
        res.end(injected);
      });
    });

    upstream.on('error', (error) => {
      if (!res.headersSent && isRetryableLoopbackError(error) && index + 1 < candidates.length) {
        tryCandidate(index + 1);
        return;
      }
      if (typeof onOutcome === 'function') {
        onOutcome({
          status: 502,
          kind: 'proxy-error',
          upstream: configuredOrigin,
          errorCode: error?.code || 'PROXY_ERROR',
          message: error?.message || String(error),
          isHtml: false,
        });
      }
      if (!res.headersSent) {
        res.writeHead(502, {
          'content-type': 'text/plain; charset=utf-8',
          'cache-control': 'no-store',
          'x-content-type-options': 'nosniff',
        });
        res.end(stripClientCookie ? 'Upstream preview temporarily unavailable' : `Upstream proxy error (${configuredOrigin}): ${error.message}`);
      }
    });

    if (bodyBuf && bodyBuf.length > 0) upstream.end(bodyBuf);
    else upstream.end();
  };

  tryCandidate(0);
}

const DYNAMIC_PORT_MIN = 49152;
const DYNAMIC_PORT_MAX = 65535;
const DYNAMIC_PORT_SPAN = DYNAMIC_PORT_MAX - DYNAMIC_PORT_MIN + 1;
const usedEphemeralPorts = (globalThis[Symbol.for('baseline.usedLoopbackPorts')] ??= new Set());

function nextEphemeralLoopbackPort() {
  if (usedEphemeralPorts.size >= DYNAMIC_PORT_SPAN) usedEphemeralPorts.clear();
  for (let tries = 0; tries < 64; tries++) {
    const candidate = randomInt(DYNAMIC_PORT_MIN, DYNAMIC_PORT_MAX + 1);
    if (!usedEphemeralPorts.has(candidate)) {
      usedEphemeralPorts.add(candidate);
      return candidate;
    }
  }
  const start = randomInt(0, DYNAMIC_PORT_SPAN);
  for (let offset = 0; offset < DYNAMIC_PORT_SPAN; offset++) {
    const candidate = DYNAMIC_PORT_MIN + ((start + offset) % DYNAMIC_PORT_SPAN);
    if (!usedEphemeralPorts.has(candidate)) {
      usedEphemeralPorts.add(candidate);
      return candidate;
    }
  }
  return randomInt(DYNAMIC_PORT_MIN, DYNAMIC_PORT_MAX + 1);
}

function resolveEphemeralPort(nextPort) {
  const candidate = nextPort();
  if (!Number.isInteger(candidate) || candidate < DYNAMIC_PORT_MIN || candidate > DYNAMIC_PORT_MAX) {
    throw Error('Ephemeral loopback port must be in 49152–65535');
  }
  return candidate;
}

export function createReviewServer({ dir = null, proxy = null, initialResolvedProxy = null, routes = null, compareUrl = '', port = 4410, store: storePath, noCapture = false, fallbackPort = false, maxPortOffset = 20, projectRoot = process.cwd(), reviewMode = null, clientShare = false, clientToken = '', clientHost = '', clientRateLimit = null, nextPort = nextEphemeralLoopbackPort }) {
  if (Boolean(dir) === Boolean(proxy)) throw Error('Specify exactly one of dir or proxy.');
  if (proxy && !isLoopbackProxyUrl(proxy)) throw Error('Proxy target must be a loopback http:// URL.');
  const shareEnabled = Boolean(clientShare);
  const activeClientToken = shareEnabled
    ? (String(clientToken || '').trim() || generateClientToken())
    : '';
  const normalizedClientHost = shareEnabled && clientHost ? normalizeClientHost(clientHost) : '';
  if (shareEnabled && clientHost && !normalizedClientHost) {
    throw Error('Invalid clientHost value.');
  }
  const hostPolicy = { clientShare: shareEnabled, clientHost: normalizedClientHost };
  const rateCfg = clientRateLimit || { max: 30, windowMs: 60_000 };
  const writeRateLimiter = shareEnabled ? createWriteRateLimiter(rateCfg) : null;
  const sessionWriteRateLimiter = shareEnabled
    ? createWriteRateLimiter({ max: Math.max(120, (rateCfg.max || 30) * 10), windowMs: rateCfg.windowMs || 60_000 })
    : null;
  const authRateLimiter = shareEnabled ? createWriteRateLimiter({ max: 20, windowMs: 60_000 }) : null;
  const sessionAuthRateLimiter = shareEnabled ? createWriteRateLimiter({ max: 120, windowMs: 60_000 }) : null;
  const checkAuthRateLimit = (req) => {
    const ipRate = authRateLimiter?.check(extractClientIp(req));
    if (ipRate && !ipRate.allowed) return ipRate;
    const sessionRate = sessionAuthRateLimiter?.check('__session__');
    if (sessionRate && !sessionRate.allowed) return sessionRate;
    return ipRate || sessionRate || { allowed: true, retryAfterSec: 0 };
  };
  const ephemeral = port === 0;
  // Fetch/browser blocked ports are below the 49152–65535 dynamic/private range
  // (https://fetch.spec.whatwg.org/#port-blocking). On Windows, port 0 can be
  // assigned from lower blocked ports, causing fetch() to reject with "bad port".
  let attemptPort = ephemeral ? resolveEphemeralPort(nextPort) : port;
  const defaultReviewMode = shareEnabled
    ? 'client'
    : (reviewMode === 'explore' || reviewMode === 'harden' || reviewMode === 'client'
      ? reviewMode
      : (dir && /visual-concepts/i.test(String(dir)) ? 'explore' : 'harden'));
  const root = dir ? path.resolve(dir) : null;
  const explicitRoutes = Array.isArray(routes) && routes.length ? normalizeRoutesList(routes) : null;
  const resolvedStore = path.resolve(storePath);
  const storeDir = path.dirname(resolvedStore);
  const sseClients = new Set();
  const routeOutcomes = new Map();
  const recordRouteOutcome = (rawPath, outcome) => {
    const key = safeShellPath(rawPath || '/');
    if (routeOutcomes.size >= 128 && !routeOutcomes.has(key)) {
      const oldest = routeOutcomes.keys().next().value;
      if (oldest !== undefined) routeOutcomes.delete(oldest);
    }
    routeOutcomes.set(key, { path: key, ...outcome, at: Date.now() });
  };
  let proxyState = null;
  let upstreamMonitorTimer = null;
  let upstreamProbeInFlight = false;
  const broadcastUpstream = () => {
    if (!proxyState) return;
    const payload = JSON.stringify({
      reachable: proxyState.reachable,
      configuredOrigin: proxyState.configuredOrigin,
      activeOrigin: proxyState.activeOrigin,
      error: proxyState.lastError,
    });
    for (const entry of sseClients) {
      if (entry.isClient) continue;
      try { entry.res.write(`event: upstream\ndata: ${payload}\n\n`); } catch {}
    }
  };
  if (proxy) {
    const candidates = loopbackProxyCandidates(proxy);
    const configuredOrigin = candidates[0];
    const startOrigin = initialResolvedProxy && candidates.includes(initialResolvedProxy)
      ? initialResolvedProxy
      : configuredOrigin;
    proxyState = {
      configuredOrigin,
      candidates,
      activeOrigin: startOrigin,
      reachable: initialResolvedProxy ? true : null,
      lastError: null,
      orderedCandidates() {
        return [this.activeOrigin, ...this.candidates.filter((c) => c !== this.activeOrigin)];
      },
      onResolved(resolvedOrigin) {
        const changedReachable = this.reachable !== true;
        this.activeOrigin = resolvedOrigin;
        this.reachable = true;
        this.lastError = null;
        if (changedReachable) broadcastUpstream();
      },
      onFailed(errorCode) {
        const changedReachable = this.reachable !== false;
        this.reachable = false;
        this.lastError = errorCode || 'ECONNREFUSED';
        if (changedReachable) broadcastUpstream();
      },
    };
    upstreamMonitorTimer = setInterval(() => {
      if (!proxyState || upstreamProbeInFlight) return;
      let hasShellClient = false;
      for (const entry of sseClients) {
        if (!entry.isClient) { hasShellClient = true; break; }
      }
      if (!hasShellClient) return;
      upstreamProbeInFlight = true;
      probeLoopbackProxy(proxyState.configuredOrigin, {
        timeoutMs: 450,
        preferredOrigin: proxyState.activeOrigin,
      }).then((probe) => {
        if (!proxyState) return;
        if (probe.reachable && probe.resolvedOrigin) {
          proxyState.onResolved(probe.resolvedOrigin);
        } else {
          proxyState.onFailed(probe.lastError?.code || 'ECONNREFUSED');
        }
      }).catch(() => {}).finally(() => {
        upstreamProbeInFlight = false;
      });
    }, 1000);
    upstreamMonitorTimer.unref?.();
  }
  let pageCache = { at: 0, pages: [] };
  let captureQueue = Promise.resolve();
  let thumbQueue = Promise.resolve();
  const scheduleCapture = (comment, boundPort, captureMood = null) => {
    if (noCapture || !comment) return;
    const baseUrl = `http://127.0.0.1:${boundPort}`;
    if (comment.kind === 'motion' && comment.motionSpec) {
      captureQueue = captureQueue.then(async () => {
        const result = await captureMotionFilmstrip({ baseUrl, comment, storeDir, mood: captureMood });
        if (!result?.ok || !Array.isArray(result.frames) || !result.frames.length) return;
        const latest = readStore(resolvedStore);
        const target = latest.comments.find((item) => item.id === comment.id);
        if (!target || !target.motionSpec) return;
        target.motionSpec.frames = result.frames;
        if (result.capture) target.capture = result.capture;
        target.updatedAt = new Date().toISOString();
        latest.revision += 1;
        writeStore(resolvedStore, latest);
        broadcastStore(latest);
      }).catch(() => {});
      return;
    }
    if (!['element', 'group', 'region'].includes(comment.kind)) return;
    captureQueue = captureQueue.then(async () => {
      const result = await captureCommentCrop({ baseUrl, comment, storeDir, mood: captureMood });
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
  const scheduleSettledCapture = (settled, boundPort, captureMood = null) => {
    if (noCapture || !settled || !settled.id) return;
    const baseUrl = `http://127.0.0.1:${boundPort}`;
    captureQueue = captureQueue.then(async () => {
      const result = await captureCommentCrop({
        baseUrl,
        comment: {
          id: settled.id,
          page: settled.route || '/',
          selector: settled.selector,
          viewport: settled.viewport,
          scrollY: settled.scrollY,
          box: settled.box,
        },
        storeDir,
        mood: captureMood,
      });
      const latest = readStore(resolvedStore);
      const target = (latest.settledSections || []).find((item) => item.id === settled.id);
      if (!target) return;
      if (result?.ok && result.capture) {
        target.capture = result.capture;
        target.captureStatus = 'ready';
        for (const c of latest.comments || []) {
          if (c.kind === 'carry' && c.carrySpec && !c.carrySpec.fromCapture) {
            if (c.carrySpec.fromSettledId === target.id || (c.carrySpec.fromRoute === target.route && c.carrySpec.fromSelector === target.selector)) {
              c.carrySpec.fromCapture = result.capture;
            }
          }
        }
      } else {
        target.captureStatus = 'failed';
      }
      target.updatedAt = new Date().toISOString();
      latest.revision += 1;
      writeStore(resolvedStore, latest);
      broadcastStore(latest);
    }).catch(() => {});
  };
  const readStaticFallbackHtml = (routePath) => {
    if (!root) return '';
    try {
      let file = resolveRequest(root, routePath || '/');
      if (file && existsSync(file) && statSync(file).isDirectory()) file = path.join(file, 'index.html');
      if (!file || !existsSync(file) || !statSync(file).isFile()) return '';
      const ext = path.extname(file).toLowerCase();
      if (ext !== '.html' && ext !== '.htm') return '';
      return readFileSync(file, 'utf8');
    } catch {
      return '';
    }
  };
  const recordRoundCheckpoint = ({ store, trigger, body = {}, fallbackRoute = '/', fallbackSummary = '', now }) => {
    const clean = sanitizeRoundInput({
      trigger,
      route: body.route ?? body.page ?? fallbackRoute,
      viewport: body.viewport,
      sections: body.sections,
      summary: body.summary || fallbackSummary,
    });
    const number = Number.isInteger(store.nextRoundNumber) && store.nextRoundNumber > 0 ? store.nextRoundNumber : 1;
    const id = `round-${number}`;
    store.nextRoundNumber = number + 1;
    const rawHtml = typeof body.snapshotHtml === 'string' && body.snapshotHtml.trim()
      ? body.snapshotHtml
      : readStaticFallbackHtml(clean.route);
    let snapshotFile;
    if (rawHtml) {
      const written = writeRoundSnapshot({ storeDir, roundId: id, html: rawHtml, baseHref: clean.route || '/' });
      if (written.ok) snapshotFile = written.snapshotFile;
    }
    const sentNoteIds = (store.comments || [])
      .filter((c) => c.kind !== 'doubt' && c.variantDecision?.action !== 'discard' && isActiveStatus(c.status))
      .map((c) => c.id);
    const round = {
      id,
      number,
      label: `Round ${number}`,
      trigger: clean.trigger,
      route: clean.route,
      createdAt: now,
      revision: store.revision + 1,
      ...(clean.viewport ? { viewport: clean.viewport } : {}),
      ...(snapshotFile ? { snapshotFile } : {}),
      sections: clean.sections,
      sentNoteIds,
      ...(clean.summary ? { summary: clean.summary } : {}),
    };
    store.rounds = Array.isArray(store.rounds) ? store.rounds : [];
    store.rounds.push(round);
    if (store.rounds.length > MAX_STORED_ROUNDS) {
      store.rounds = store.rounds.slice(-MAX_STORED_ROUNDS);
      pruneRoundSnapshots(storeDir, store.rounds.map((r) => r.id));
    }
    return round;
  };
  const withLiveStatus = (storeObj) => ({
    ...storeObj,
    agentListening: readWaitHeartbeat(resolvedStore).listening,
  });
  let lastBroadcastRevision = readStore(resolvedStore).revision;
  let lastBroadcastActivity = JSON.stringify(readStore(resolvedStore).agentActivity || null);
  let lastBroadcastListening = readWaitHeartbeat(resolvedStore).listening;
  const broadcastStore = (store) => {
    const liveStore = withLiveStatus(store);
    const clientStore = redactStoreForClient(store);
    lastBroadcastRevision = liveStore.revision;
    lastBroadcastListening = liveStore.agentListening;
    const activityJson = JSON.stringify(liveStore.agentActivity || null);
    const activityChanged = activityJson !== lastBroadcastActivity;
    lastBroadcastActivity = activityJson;
    let ownerPayload = `event: store\ndata: ${JSON.stringify(liveStore)}\n\n`;
    if (activityChanged) {
      ownerPayload += `event: progress\ndata: ${JSON.stringify({ agentActivity: liveStore.agentActivity || null, revision: liveStore.revision })}\n\n`;
    }
    const clientPayload = `event: store\ndata: ${JSON.stringify(clientStore)}\n\n`;
    for (const entry of sseClients) {
      const client = entry.res;
      if (client.writableEnded || client.destroyed) {
        sseClients.delete(entry);
        continue;
      }
      try { client.write(entry.isClient ? clientPayload : ownerPayload); } catch { sseClients.delete(entry); }
    }
  };
  let lastVariantsDigest = JSON.stringify(listVariantManifests(storeDir));
  const broadcastVariants = (manifestsOverride = null) => {
    const manifests = Array.isArray(manifestsOverride) ? manifestsOverride : listVariantManifests(storeDir);
    lastVariantsDigest = JSON.stringify(manifests);
    const payload = `event: variants\ndata: ${JSON.stringify({ variants: manifests })}\n\n`;
    for (const entry of sseClients) {
      if (entry.isClient) continue;
      const client = entry.res;
      if (client.writableEnded || client.destroyed) {
        sseClients.delete(entry);
        continue;
      }
      try { client.write(payload); } catch { sseClients.delete(entry); }
    }
  };
  const storeName = path.basename(resolvedStore);
  const variantsDir = variantsRootFor(storeDir);
  let storeWatcher = null;
  let variantWatcher = null;
  let watchTimer = null;
  let variantWatchTimer = null;
  const closeVariantWatcher = () => {
    if (!variantWatcher) return;
    try { variantWatcher.close(); } catch {}
    variantWatcher = null;
  };
  const scheduleVariantsCheck = () => {
    clearTimeout(variantWatchTimer);
    variantWatchTimer = setTimeout(() => {
      ensureVariantWatcher();
      const manifests = listVariantManifests(storeDir);
      const digest = JSON.stringify(manifests);
      if (digest !== lastVariantsDigest) {
        broadcastVariants(manifests);
      }
    }, 60);
  };
  const ensureVariantWatcher = () => {
    if (!existsSync(variantsDir)) {
      closeVariantWatcher();
      return;
    }
    if (variantWatcher) return;
    try {
      variantWatcher = watch(variantsDir, { recursive: true }, () => {
        scheduleVariantsCheck();
      });
      variantWatcher.on?.('error', () => {
        closeVariantWatcher();
        scheduleVariantsCheck();
      });
      variantWatcher.unref?.();
    } catch {
      variantWatcher = null;
    }
  };
  const checkStoreAndBroadcast = () => {
    try {
      const latest = readStore(resolvedStore);
      const listeningNow = readWaitHeartbeat(resolvedStore).listening;
      const activityJson = JSON.stringify(latest.agentActivity || null);
      if (
        latest.revision !== lastBroadcastRevision
        || listeningNow !== lastBroadcastListening
        || activityJson !== lastBroadcastActivity
      ) {
        broadcastStore(latest);
      }
    } catch {}
  };
  try {
    mkdirSync(storeDir, { recursive: true });
    storeWatcher = watch(storeDir, (_eventType, filename) => {
      const changed = filename ? String(filename) : '';
      if (!changed || changed === path.basename(variantsDir) || changed.startsWith(path.basename(variantsDir))) {
        scheduleVariantsCheck();
        if (changed) return;
      }
      const isStoreFile = !changed || changed === storeName || changed.startsWith('.review-comments.');
      const isHeartbeatFile = changed === WAIT_HEARTBEAT_FILE || changed.startsWith('.review-wait.');
      if (!isStoreFile && !isHeartbeatFile) return;
      clearTimeout(watchTimer);
      watchTimer = setTimeout(checkStoreAndBroadcast, 50);
    });
    storeWatcher.on?.('error', () => {});
    storeWatcher.unref?.();
    ensureVariantWatcher();
  } catch {
    storeWatcher = null;
  }
  const heartbeatPoll = setInterval(() => {
    try {
      ensureVariantWatcher();
      if (sseClients.size > 0) {
        checkStoreAndBroadcast();
        const manifests = listVariantManifests(storeDir);
        const digest = JSON.stringify(manifests);
        if (digest !== lastVariantsDigest) {
          broadcastVariants(manifests);
        }
      } else {
        const listeningNow = readWaitHeartbeat(resolvedStore).listening;
        if (listeningNow !== lastBroadcastListening) {
          broadcastStore(readStore(resolvedStore));
        }
      }
    } catch {}
  }, 400);
  heartbeatPoll.unref?.();
  const sseKeepalive = setInterval(() => {
    for (const entry of sseClients) {
      const client = entry.res;
      if (client.writableEnded || client.destroyed) {
        sseClients.delete(entry);
        continue;
      }
      try { client.write(': keepalive\n\n'); } catch { sseClients.delete(entry); }
    }
  }, 20_000);
  sseKeepalive.unref?.();

  const sendUnauthorized = (req, res, url) => {
    const accept = String(req.headers.accept ?? '');
    const isHtmlReq = req.method === 'GET'
      && (url.pathname === '/__review/shell' || !url.pathname.startsWith('/__review/'))
      && /\btext\/html\b/i.test(accept);
    if (isHtmlReq) {
      const lang = url.searchParams.get('lang') || req.headers['accept-language'] || 'en';
      const html = renderClientAccessDeniedPage({ lang });
      res.writeHead(401, {
        'content-type': 'text/html; charset=utf-8',
        'cache-control': 'no-store',
        'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'",
        ...REVIEW_SECURITY_HEADERS,
      });
      res.end(html);
      return;
    }
    sendJson(res, 401, { error: 'Unauthorized' });
  };

  let server;
  const isClientAllowedRoute = (method, pathname) => {
    if (method === 'GET') {
      return pathname === '/__review/shell'
        || pathname === OVERLAY_URL
        || pathname === '/__review/events'
        || pathname === '/__review/pages'
        || pathname === '/__review/overview'
        || pathname === '/__review/comments';
    }
    if (method === 'POST') {
      return pathname === '/__review/comments' || pathname === '/__review/send';
    }
    if (method === 'PATCH' || method === 'DELETE') {
      return /^\/__review\/comments\/[^/]+$/.test(pathname);
    }
    return false;
  };
  const handleApi = async (req, res, url, boundPort, { isClientSession = false } = {}) => {
    const pathname = url.pathname;
    if (!isAllowedHost(req.headers.host, boundPort, hostPolicy)) return sendJson(res, 403, { error: 'Forbidden host' });
    if (isCrossSiteFetch(req)) return sendJson(res, 403, { error: 'Forbidden cross-site request' });
    if (isClientSession && !isClientAllowedRoute(req.method ?? '', pathname)) {
      return sendJson(res, 403, { error: 'Forbidden in client review mode' });
    }
    if (req.method === 'GET' && pathname === '/__review/events') {
      res.writeHead(200, {
        'content-type': 'text/event-stream; charset=utf-8',
        'cache-control': 'no-cache, no-transform',
        connection: 'keep-alive',
        ...REVIEW_SECURITY_HEADERS,
      });
      const sseIsClient = isClientSession || url.searchParams.get('mode') === 'client';
      const rawStore = readStore(resolvedStore);
      if (sseIsClient) {
        const redacted = redactStoreForClient(rawStore);
        res.write(`: connected\n\nevent: store\ndata: ${JSON.stringify(redacted)}\n\n`);
      } else {
        const initialStore = withLiveStatus(rawStore);
        const initialVariants = listVariantManifests(storeDir);
        lastBroadcastRevision = initialStore.revision;
        lastBroadcastListening = initialStore.agentListening;
        lastBroadcastActivity = JSON.stringify(initialStore.agentActivity || null);
        lastVariantsDigest = JSON.stringify(initialVariants);
        ensureVariantWatcher();
        const upstreamInit = proxyState && proxyState.reachable !== null
          ? `event: upstream\ndata: ${JSON.stringify({ reachable: proxyState.reachable, configuredOrigin: proxyState.configuredOrigin, activeOrigin: proxyState.activeOrigin, error: proxyState.lastError })}\n\n`
          : '';
        res.write(`: connected\n\nevent: store\ndata: ${JSON.stringify(initialStore)}\n\nevent: progress\ndata: ${JSON.stringify({ agentActivity: initialStore.agentActivity || null, revision: initialStore.revision })}\n\nevent: variants\ndata: ${JSON.stringify({ variants: initialVariants })}\n\n${upstreamInit}`);
      }
      const entry = { res, isClient: sseIsClient };
      sseClients.add(entry);
      req.on('close', () => sseClients.delete(entry));
      res.on('close', () => sseClients.delete(entry));
      return;
    }
    if (req.method === 'GET' && pathname === '/__review/shell') {
      const qMode = url.searchParams.get('mode');
      const shellMode = isClientSession
        ? 'client'
        : (qMode === 'explore' || qMode === 'harden' || qMode === 'client' ? qMode : defaultReviewMode);
      const langParam = url.searchParams.get('lang') || (shellMode === 'client' ? req.headers['accept-language'] : 'en');
      const hasExplicitDual = url.searchParams.has('dual');
      const hasExplicitW = url.searchParams.has('w');
      const initDual = shellMode === 'client'
        ? (hasExplicitDual ? url.searchParams.get('dual') === '1' : !hasExplicitW)
        : url.searchParams.get('dual') === '1';
      const rawShellPath = safeShellPath(url.searchParams.get('path') ?? '/');
      const shellPath = (isClientSession || shellMode === 'client') && isClientBlockedSitePath(rawShellPath) ? '/' : rawShellPath;
      const html = renderReviewShell({
        path: shellPath,
        width: url.searchParams.get('w') ?? (shellMode === 'client' ? 1440 : 390),
        dual: initDual,
        view: url.searchParams.get('view') === 'site' ? 'site' : 'page',
        density: ['1440', '390', 'both'].includes(url.searchParams.get('density')) ? url.searchParams.get('density') : '1440',
        stress: shellMode === 'client' ? 'real' : normalizeStressPreset(url.searchParams.get('stress') ?? 'real'),
        reviewMode: shellMode,
        compareUrl: shellMode === 'client' ? '' : compareUrl,
        lang: normalizeClientLang(langParam),
      });
      res.writeHead(200, {
        'content-type': 'text/html; charset=utf-8',
        'cache-control': 'no-store',
        'content-security-policy': "frame-ancestors 'none'",
        ...REVIEW_SECURITY_HEADERS,
      });
      res.end(html);
      return;
    }
    if (req.method === 'GET' && pathname === OVERLAY_URL) {
      const baseScript = loadOverlayBundle();
      const script = isClientSession ? `window.__BR_CLIENT_MODE__ = true;\n${baseScript}` : baseScript;
      res.writeHead(200, { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-store', ...REVIEW_SECURITY_HEADERS });
      res.end(script);
      return;
    }
    if (req.method === 'GET' && pathname === '/__review/context') {
      return sendJson(res, 200, readReviewContext(projectRoot));
    }
    if (req.method === 'GET' && pathname.startsWith('/__review/context-asset/')) {
      const encodedRel = pathname.slice('/__review/context-asset/'.length);
      const rel = safeDecodeURIComponent(encodedRel);
      if (rel === null) return sendJson(res, 400, { error: 'Invalid percent-encoding' });
      const resolved = resolveContextAsset(projectRoot, rel);
      if (!resolved) return sendJson(res, 404, { error: 'Context asset not found' });
      res.writeHead(200, { 'content-type': resolved.contentType, 'cache-control': 'no-store', ...REVIEW_SECURITY_HEADERS });
      createReadStream(resolved.filePath).pipe(res);
      return;
    }
    if (req.method === 'GET' && pathname === '/__review/pages') {
      const clientView = isClientSession || url.searchParams.get('mode') === 'client';
      const filterPages = (list) => (clientView ? list.filter((p) => !isClientBlockedSitePath(p)) : list);
      if (explicitRoutes) {
        const pages = filterPages(explicitRoutes);
        return sendJson(res, 200, isClientSession ? { pages } : { pages, source: 'flag' });
      }
      if (root) {
        const pages = filterPages(listHtmlPages(root));
        return sendJson(res, 200, isClientSession ? { pages } : { pages, source: 'dir' });
      }
      const now = Date.now();
      const activeProxyOrigin = proxyState ? proxyState.activeOrigin : proxy;
      if (now - pageCache.at > 10000 || !pageCache.pages.length) {
        pageCache = { at: now, pages: await discoverProxyPages(activeProxyOrigin) };
      }
      const pages = filterPages(pageCache.pages);
      return sendJson(res, 200, isClientSession ? { pages } : { pages, source: 'proxy' });
    }
    if (req.method === 'GET' && pathname === '/__review/overview') {
      const clientView = isClientSession || url.searchParams.get('mode') === 'client';
      const filterPages = (list) => (clientView ? list.filter((p) => !isClientBlockedSitePath(p)) : list);
      const activeProxyOrigin = proxyState ? proxyState.activeOrigin : proxy;
      let pages = [];
      let source = 'proxy';
      if (explicitRoutes) {
        pages = filterPages(explicitRoutes);
        source = 'flag';
      } else if (root) {
        pages = filterPages(listHtmlPages(root));
        source = 'dir';
      } else {
        const now = Date.now();
        if (now - pageCache.at > 10000 || !pageCache.pages.length) {
          pageCache = { at: now, pages: await discoverProxyPages(activeProxyOrigin) };
        }
        pages = filterPages(pageCache.pages);
      }
      const totalRoutes = pages.length;
      const truncated = totalRoutes > MAX_OVERVIEW_ROUTES;
      const sliced = pages.slice(0, MAX_OVERVIEW_ROUTES);
      const probed = await probeRouteStatuses(sliced, { dir: root, proxy: activeProxyOrigin, source });
      const store = readStore(resolvedStore);
      const activeComments = store.comments.filter((c) => isActiveStatus(c.status) && (!clientView || CLIENT_ALLOWED_KIND_SET.has(c.kind)));
      const sharedNotes = activeComments.filter((c) => c.kind === 'site' || c.scope === 'shared').length;
      const routeCounts = new Map();
      for (const c of activeComments) {
        if (c.kind === 'site' || c.scope === 'shared') continue;
        const p = normalizeRoute(c.page);
        routeCounts.set(p, (routeCounts.get(p) || 0) + 1);
      }
      if (clientView) {
        const routeItems = probed.map((item) => ({
          path: item.path,
          url: item.url,
          title: item.title,
          openNotes: routeCounts.get(item.path) || 0,
        }));
        return sendJson(res, 200, {
          totalRoutes,
          truncated,
          sharedNotes,
          routes: routeItems,
        });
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
        'x-br-thumb-cached': result.cached ? '1' : '0',
        ...REVIEW_SECURITY_HEADERS,
      });
      createReadStream(result.file).pipe(res);
      return;
    }
    if (req.method === 'GET' && pathname.startsWith('/__review/captures/')) {
      const file = path.basename(pathname);
      if (!/^[a-zA-Z0-9_-]{1,64}\.png$/.test(file)) return sendJson(res, 400, { error: 'Invalid capture name' });
      const fullPath = path.join(storeDir, CAPTURE_DIR_NAME, file);
      if (!existsSync(fullPath)) return sendJson(res, 404, { error: 'Capture not found' });
      res.writeHead(200, { 'content-type': 'image/png', 'cache-control': 'no-store', ...REVIEW_SECURITY_HEADERS });
      createReadStream(fullPath).pipe(res);
      return;
    }
    if (req.method === 'GET' && pathname === '/__review/variants') {
      return sendJson(res, 200, { variants: listVariantManifests(storeDir) });
    }
    const varMatch = /^\/__review\/variants\/([^/]+)\/([^/]+)$/.exec(pathname);
    if (req.method === 'GET' && varMatch) {
      const id = safeDecodeURIComponent(varMatch[1]);
      const key = safeDecodeURIComponent(varMatch[2]);
      if (id === null || key === null) return sendJson(res, 400, { error: 'Invalid percent-encoding' });
      if (!isValidRemixId(id) || !isValidVariantKey(key)) return sendJson(res, 400, { error: 'Invalid variant identifier' });
      const bundle = readVariantBundle(storeDir, id, key);
      if (!bundle) return sendJson(res, 404, { error: 'Variant not found' });
      return sendJson(res, 200, bundle);
    }
    if (req.method === 'GET' && pathname === '/__review/status') {
      const queryPath = url.searchParams.has('path') ? safeShellPath(url.searchParams.get('path')) : null;
      return sendJson(res, 200, {
        sseClients: sseClients.size,
        revision: readStore(resolvedStore).revision,
        agentListening: readWaitHeartbeat(resolvedStore).listening,
        ...(!isClientSession ? {
          proxy: proxyState ? {
            configuredOrigin: proxyState.configuredOrigin,
            activeOrigin: proxyState.activeOrigin,
            reachable: proxyState.reachable,
            lastError: proxyState.lastError,
          } : null,
          ...(queryPath ? { routeStatus: routeOutcomes.get(queryPath) || null } : {}),
        } : {}),
      });
    }
    if (req.method === 'GET' && pathname === '/__review/comments') {
      const current = readStore(resolvedStore);
      const clientView = isClientSession || url.searchParams.get('mode') === 'client';
      return sendJson(res, 200, clientView ? redactStoreForClient(current) : withLiveStatus(current));
    }
    if (req.method === 'GET' && pathname === '/__review/learnings') {
      const s = readStore(resolvedStore);
      return sendJson(res, 200, { learnings: s.learnings, retirements: s.retirements });
    }
    if (req.method === 'GET' && pathname === '/__review/assumptions') {
      const s = readStore(resolvedStore);
      return sendJson(res, 200, { assumptionDecisions: s.assumptionDecisions });
    }
    if (req.method === 'GET' && pathname === '/__review/diagnostics') {
      return sendJson(res, 200, readDiagnostics(storeDir));
    }
    if (req.method === 'GET' && pathname === '/__review/settled') {
      const s = readStore(resolvedStore);
      return sendJson(res, 200, { settledSections: s.settledSections });
    }
    if (req.method === 'GET' && pathname === '/__review/rounds') {
      const s = readStore(resolvedStore);
      return sendJson(res, 200, { rounds: s.rounds });
    }
    const roundPageMatch = /^\/__review\/rounds\/([^/]+)\/page$/.exec(pathname);
    if (req.method === 'GET' && roundPageMatch) {
      const id = safeDecodeURIComponent(roundPageMatch[1]);
      if (id === null || !VALID_ROUND_ID_RE.test(id)) return sendJson(res, 400, { error: 'Invalid round id' });
      const filePath = resolveRoundSnapshotPath(storeDir, id);
      if (!filePath) return sendJson(res, 404, { error: 'Round snapshot not found' });
      res.writeHead(200, {
        'content-type': 'text/html; charset=utf-8',
        'cache-control': 'no-store',
        'content-security-policy': "default-src 'self' data: blob:; style-src 'self' 'unsafe-inline' https: data:; img-src 'self' https: data: blob:; font-src 'self' https: data:; media-src 'self' https: data: blob:; script-src 'none'; object-src 'none'; frame-ancestors 'self'",
        ...REVIEW_SECURITY_HEADERS,
      });
      createReadStream(filePath).pipe(res);
      return;
    }

    if (!['POST', 'PATCH', 'DELETE'].includes(req.method ?? '')) return sendJson(res, 405, { error: 'Method not allowed' });
    if (!isAllowedOrigin(req.headers.origin, req.headers.host, boundPort, { ...hostPolicy, https: isForwardedHttps(req) })) {
      return sendJson(res, 403, { error: 'Forbidden origin' });
    }
    if (!/^application\/json\b/i.test(String(req.headers['content-type'] ?? ''))) {
      return sendJson(res, 403, { error: 'Content-Type must be application/json' });
    }
    if (isClientSession && writeRateLimiter) {
      const ipRate = writeRateLimiter.check(extractClientIp(req));
      const sessionRate = sessionWriteRateLimiter ? sessionWriteRateLimiter.check('session') : { allowed: true, retryAfterSec: 0 };
      if (!ipRate.allowed || !sessionRate.allowed) {
        const retryAfter = Math.max(ipRate.retryAfterSec, sessionRate.retryAfterSec);
        res.writeHead(429, {
          'content-type': 'application/json; charset=utf-8',
          'cache-control': 'no-store',
          'retry-after': String(retryAfter),
          ...REVIEW_SECURITY_HEADERS,
        });
        res.end(JSON.stringify({ error: 'Too many requests' }));
        return;
      }
    }

    const bodyLimit = (!isClientSession && (pathname === '/__review/send' || /^\/__review\/variants\/[^/]+\/decision$/.test(pathname)))
      ? MAX_ROUND_BODY_BYTES
      : MAX_BODY_BYTES;
    let body = {};
    try { body = await readJsonBody(req, bodyLimit); } catch (error) {
      return sendJson(res, error.status || 400, { error: error.message });
    }

    const store = readStore(resolvedStore);

    if (req.method === 'POST' && pathname === '/__review/settled') {
      const clean = sanitizeSettledInput(body);
      if (clean.error) return sendJson(res, 400, { error: clean.error });
      const captureMood = sanitizeCaptureMood(body.captureMood);
      const now = nextStoreTimestamp(store);
      store.settledSections = Array.isArray(store.settledSections) ? store.settledSections : [];
      const existing = store.settledSections.find(
        (item) => item.route === clean.route && item.selector === clean.selector,
      );
      let settled;
      if (existing) {
        Object.assign(existing, clean, { updatedAt: now, captureStatus: noCapture ? 'skipped' : 'pending' });
        if (!clean.capture && !noCapture) delete existing.capture;
        settled = existing;
      } else {
        const nextId = Number.isInteger(store.nextSettledId) && store.nextSettledId > 0 ? store.nextSettledId : 1;
        settled = {
          id: `st-${nextId}`,
          createdAt: now,
          updatedAt: now,
          captureStatus: noCapture ? 'skipped' : 'pending',
          ...clean,
        };
        store.nextSettledId = nextId + 1;
        store.settledSections.push(settled);
      }
      store.revision += 1;
      writeStore(resolvedStore, store);
      broadcastStore(store);
      scheduleSettledCapture(settled, boundPort, captureMood);
      return sendJson(res, existing ? 200 : 201, { settled, store: withLiveStatus(store) });
    }

    const settledDelMatch = /^\/__review\/settled\/([^/]+)$/.exec(pathname);
    if (req.method === 'DELETE' && settledDelMatch) {
      const id = safeDecodeURIComponent(settledDelMatch[1]);
      if (id === null) return sendJson(res, 400, { error: 'Invalid percent-encoding' });
      const list = Array.isArray(store.settledSections) ? store.settledSections : [];
      const idx = list.findIndex((item) => item.id === id);
      if (idx === -1) return sendJson(res, 404, { error: `Unknown settled section ${id}` });
      const [removed] = list.splice(idx, 1);
      if (removed?.capture) {
        const safeCap = sanitizeCapturePath(removed.capture);
        if (safeCap) {
          const capFile = path.resolve(storeDir, safeCap);
          const capDir = path.resolve(storeDir, CAPTURE_DIR_NAME);
          if (capFile.startsWith(capDir + path.sep) && existsSync(capFile)) {
            try { unlinkSync(capFile); } catch {}
          }
        }
      }
      store.revision += 1;
      writeStore(resolvedStore, store);
      broadcastStore(store);
      return sendJson(res, 200, { deleted: id, store: withLiveStatus(store) });
    }

    if (req.method === 'POST' && pathname === '/__review/comments') {
      let cleanInput = body;
      if (isClientSession) {
        if (body.kind !== undefined && !CLIENT_ALLOWED_KIND_SET.has(String(body.kind))) {
          return sendJson(res, 403, { error: 'Comment kind not allowed in client review mode' });
        }
        for (const field of CLIENT_DISALLOWED_COMMENT_FIELDS) {
          const val = body[field];
          if (val !== undefined && val !== null && val !== false && !(Array.isArray(val) && val.length === 0)) {
            return sendJson(res, 403, { error: 'Comment field not allowed in client review mode' });
          }
        }
        cleanInput = { author: 'client' };
        for (const field of CLIENT_ALLOWED_COMMENT_FIELDS) {
          if (body[field] !== undefined) cleanInput[field] = body[field];
        }
      }
      const clean = sanitizeCommentInput(cleanInput);
      if (clean.error) return sendJson(res, 400, { error: clean.error });
      if (isClientSession) {
        if (!CLIENT_ALLOWED_KIND_SET.has(clean.kind)) {
          return sendJson(res, 403, { error: 'Comment kind not allowed in client review mode' });
        }
        clean.author = 'client';
      }
      const isVariantKind = !isClientSession && (clean.kind === 'insert' || clean.kind === 'remix');
      const sendNow = isVariantKind && body.sendNow === true;
      let dealtGrammars = clean.layoutGrammars;
      if (isVariantKind && !clean.variantDecision && (!Array.isArray(dealtGrammars) || !dealtGrammars.length)) {
        const recentSameTarget = (store.comments || [])
          .filter((c) => (c.kind === 'remix' || c.kind === 'insert') && c.page === clean.page && (c.sectionSelector || c.selector) === (clean.sectionSelector || clean.selector))
          .slice(-2);
        const avoid = [];
        for (const prev of recentSameTarget) {
          for (const g of Array.isArray(prev.layoutGrammars) ? prev.layoutGrammars : []) {
            if (g?.id) avoid.push(g.id);
          }
        }
        try {
          dealtGrammars = dealVariantGrammars({
            count: clean.variantCount || 3,
            kind: clean.kind,
            sectionType: clean.insertSpec?.sectionType || '',
            sectionSelector: clean.sectionSelector || clean.selector,
            sectionLabel: clean.sectionLabel || clean.label,
            intentTags: clean.intentTags || [],
            avoid,
            cwd: projectRoot,
          });
        } catch {
          dealtGrammars = undefined;
        }
      }
      const now = nextStoreTimestamp(store);
      const comment = {
        id: `c-${store.nextId}`,
        status: 'open',
        createdAt: now,
        updatedAt: now,
        ...(sendNow ? { sentAt: now } : {}),
        replies: [],
        ...clean,
        ...(Array.isArray(dealtGrammars) && dealtGrammars.length ? { layoutGrammars: dealtGrammars } : {}),
      };
      const captureMood = isClientSession ? null : sanitizeCaptureMood(body.captureMood);
      store.nextId += 1;
      if (sendNow) {
        store.lastVariantRequestAt = now;
        store.agentActivity = null;
      }
      store.revision += 1;
      store.comments.push(comment);
      writeStore(resolvedStore, store);
      broadcastStore(store);
      if (!isClientSession) scheduleCapture(comment, boundPort, captureMood);
      if (isClientSession) {
        return sendJson(res, 201, { comment: redactCommentForClient(comment), store: redactStoreForClient(store) });
      }
      return sendJson(res, 201, { comment, store: withLiveStatus(store) });
    }

    if (req.method === 'POST' && pathname === '/__review/send') {
      if (isClientSession) {
        if (body.direction !== undefined && body.direction !== null && body.direction !== '' && !CLIENT_ALLOWED_DIR_SET.has(String(body.direction).trim())) {
          return sendJson(res, 403, { error: 'Direction not allowed in client review mode' });
        }
      }
      const sendPayload = isClientSession
        ? {
          ...(body.direction !== undefined ? { direction: body.direction } : {}),
          ...(body.note !== undefined ? { note: body.note } : (body.sendNote !== undefined ? { sendNote: body.sendNote } : {})),
        }
        : body;
      const sendClean = sanitizeSendInput(sendPayload);
      if (sendClean.error) return sendJson(res, 400, { error: sendClean.error });
      if (body.authorName !== undefined && isClientSession) {
        const cleanAuthor = String(body.authorName ?? '').replace(/[\r\n\t\x00-\x1f]+/g, ' ').trim().slice(0, 80);
        if (cleanAuthor) store.lastSendAuthorName = cleanAuthor;
      }
      if ('direction' in sendPayload) store.direction = sendClean.direction;
      if (!isClientSession && 'mark' in body) store.mark = sendClean.mark;
      if ('note' in sendPayload || 'sendNote' in sendPayload) store.sendNote = sendClean.sendNote;
      const now = nextStoreTimestamp(store);
      const listeningAtSend = readWaitHeartbeat(resolvedStore).listening;
      store.lastSentAt = now;
      store.lastSendHadListener = listeningAtSend;
      store.turnaround = {
        sentAt: now,
        agentListeningAtSend: listeningAtSend,
        wakeAt: null,
        firstAckAt: null,
        firstProgressAt: null,
        resolvedAt: null,
        sendToWakeMs: null,
        sendToAckMs: null,
        sendToProgressMs: null,
        sendToResolveMs: null,
      };
      store.agentActivity = null;
      const activeCount = (store.comments || []).filter((c) => c.kind !== 'doubt' && c.variantDecision?.action !== 'discard' && isActiveStatus(c.status)).length;
      const round = isClientSession
        ? null
        : recordRoundCheckpoint({
          store,
          trigger: 'send',
          body,
          fallbackRoute: '/',
          fallbackSummary: activeCount > 0
            ? `${activeCount} ${activeCount === 1 ? 'note' : 'notes'} sent`
            : (sendClean.direction ? `Verdict: ${sendClean.direction}` : 'Review sent'),
          now,
        });
      store.revision += 1;
      writeStore(resolvedStore, store);
      broadcastStore(store);
      if (isClientSession) {
        return sendJson(res, 200, { ok: true, store: redactStoreForClient(store) });
      }
      return sendJson(res, 200, { ok: true, round, store: withLiveStatus(store) });
    }

    const decMatch = /^\/__review\/variants\/([^/]+)\/decision$/.exec(pathname);
    if (req.method === 'POST' && decMatch) {
      const id = safeDecodeURIComponent(decMatch[1]);
      if (id === null) return sendJson(res, 400, { error: 'Invalid percent-encoding' });
      const promoteToBlock = body.action === 'keep' && body.promoteToBlock === true;
      let manifest;
      try {
        manifest = recordVariantDecision({ storeDir, id, action: body.action, key: body.key ?? null, note: body.note ?? '', promoteToBlock });
      } catch (error) {
        return sendJson(res, 400, { error: error.message });
      }
      const now = nextStoreTimestamp(store);
      const isInsert = manifest.mode === 'insert';
      const insertPos = manifest.insertPosition === 'before' ? 'before' : 'after';
      const chosenKey = body.key ? String(body.key).trim().toLowerCase() : '';
      const keyUpper = chosenKey.toUpperCase();
      const chosenVariant = chosenKey ? (manifest.variants || []).find((v) => v.key === chosenKey) : null;
      const targetLabel = manifest.sectionLabel || manifest.sectionSelector || 'section';
      const summary = body.action === 'keep'
        ? (isInsert
          ? `Keep variant ${keyUpper} for inserted section ${id} (${insertPos} ${targetLabel})`
          : `Keep variant ${keyUpper} for remix ${id} (${targetLabel})`)
        : body.action === 'iterate'
          ? (isInsert
            ? `Iterate on inserted section ${id}${chosenKey ? ` from ${keyUpper}` : ''} (${insertPos} ${targetLabel})`
            : `Iterate on remix ${id}${chosenKey ? ` from ${keyUpper}` : ''}`)
          : (isInsert
            ? `Discard inserted section ${id} (${insertPos} ${targetLabel})`
            : `Discard remix ${id}`);
      const variantDecision = {
        action: body.action,
        remixId: id,
        mode: isInsert ? 'insert' : 'replace',
        ...(chosenKey ? { key: chosenKey } : {}),
        ...(chosenVariant?.label ? { variantLabel: chosenVariant.label } : {}),
        ...(chosenVariant?.grammar ? { grammar: chosenVariant.grammar } : {}),
        ...(isInsert ? { insertPosition: insertPos } : {}),
      };
      store.comments.push({
        id: `c-${store.nextId}`,
        kind: isInsert ? 'insert' : 'remix',
        status: body.action === 'discard' ? 'dismissed' : 'open',
        createdAt: now,
        updatedAt: now,
        ...(body.action !== 'discard' ? { sentAt: now } : {}),
        replies: [],
        page: manifest.route || '/',
        selector: manifest.sectionSelector || 'body',
        sectionSelector: manifest.sectionSelector || undefined,
        sectionLabel: manifest.sectionLabel || undefined,
        variantDecision,
        ...(promoteToBlock ? { promoteToBlock: true } : {}),
        text: body.note ? `${summary}: ${String(body.note).trim()}` : summary,
      });
      store.nextId += 1;
      let round = null;
      if (body.action !== 'discard') {
        store.lastVariantRequestAt = now;
        store.agentActivity = null;
      }
      if (body.action === 'keep') {
        round = recordRoundCheckpoint({
          store,
          trigger: 'keep',
          body,
          fallbackRoute: manifest.route || '/',
          fallbackSummary: isInsert
            ? `Kept insert ${keyUpper} (${targetLabel})`
            : `Kept variant ${keyUpper} (${targetLabel})`,
          now,
        });
      }
      store.revision += 1;
      writeStore(resolvedStore, store);
      broadcastStore(store);
      broadcastVariants();
      return sendJson(res, 200, { ok: true, manifest, variants: listVariantManifests(storeDir), ...(round ? { round } : {}), store: withLiveStatus(store) });
    }

    if (req.method === 'POST' && pathname === '/__review/learnings') {
      const clean = sanitizeLearningInput(body);
      if (clean.error) return sendJson(res, 400, { error: clean.error });
      const now = new Date().toISOString();
      const learning = {
        id: `l-${store.nextLearningId}`,
        status: 'proposed',
        createdAt: now,
        updatedAt: now,
        ...clean,
      };
      store.nextLearningId += 1;
      store.revision += 1;
      store.learnings.push(learning);
      writeStore(resolvedStore, store);
      broadcastStore(store);
      return sendJson(res, 201, { learning, store: withLiveStatus(store) });
    }

    const learnDecMatch = /^\/__review\/learnings\/([^/]+)\/decision$/.exec(pathname);
    if (req.method === 'POST' && learnDecMatch) {
      const id = safeDecodeURIComponent(learnDecMatch[1]);
      if (id === null) return sendJson(res, 400, { error: 'Invalid percent-encoding' });
      const action = String(body.action ?? '').trim();
      if (!LEARNING_DECISIONS.includes(action)) {
        return sendJson(res, 400, { error: `action must be one of: ${LEARNING_DECISIONS.join(', ')}` });
      }
      const target = store.learnings.find((item) => item.id === id);
      if (!target) return sendJson(res, 404, { error: `Unknown learning ${id}` });
      if (target.status === 'applied') return sendJson(res, 409, { error: `Learning ${id} has already been applied.` });
      const statusMap = { approve: 'approved', one_off: 'one_off', reject: 'rejected', reopen: 'proposed' };
      const now = new Date().toISOString();
      target.status = statusMap[action];
      target.updatedAt = now;
      target.decidedAt = action === 'reopen' ? null : now;
      if (body.note !== undefined) target.decisionNote = String(body.note ?? '').trim().slice(0, 240);
      store.revision += 1;
      writeStore(resolvedStore, store);
      broadcastStore(store);
      return sendJson(res, 200, { ok: true, learning: target, store: withLiveStatus(store) });
    }

    if (req.method === 'POST' && pathname === '/__review/assumptions/decision') {
      const clean = sanitizeAssumptionDecisionInput(body);
      if (clean.error) return sendJson(res, 400, { error: clean.error });
      const needle = clean.text.toLowerCase();
      const idx = store.assumptionDecisions.findIndex(
        (item) => String(item.text ?? '').toLowerCase().replace(/\s+/g, ' ').trim() === needle,
      );
      const existing = idx >= 0 ? store.assumptionDecisions[idx] : null;
      if (existing && existing.status === 'applied') {
        return sendJson(res, 409, { error: `Assumption decision ${existing.id} has already been applied.` });
      }
      const now = new Date().toISOString();
      if (clean.action === 'reopen') {
        const cleared = existing ? existing.id : null;
        if (idx >= 0) {
          store.assumptionDecisions.splice(idx, 1);
          store.revision += 1;
          writeStore(resolvedStore, store);
          broadcastStore(store);
        }
        return sendJson(res, 200, { ok: true, cleared, store: withLiveStatus(store) });
      }
      const nextStatus = clean.action === 'confirm' ? 'confirmed' : 'rejected';
      let decision;
      if (existing) {
        existing.status = nextStatus;
        existing.updatedAt = now;
        existing.decidedAt = now;
        if (clean.note) existing.note = clean.note;
        else if (body.note !== undefined) delete existing.note;
        decision = existing;
      } else {
        decision = {
          id: `a-${store.nextAssumptionId}`,
          text: clean.text,
          status: nextStatus,
          createdAt: now,
          updatedAt: now,
          decidedAt: now,
          ...(clean.note ? { note: clean.note } : {}),
        };
        store.nextAssumptionId += 1;
        store.assumptionDecisions.push(decision);
      }
      store.revision += 1;
      writeStore(resolvedStore, store);
      broadcastStore(store);
      return sendJson(res, 200, { ok: true, decision, store: withLiveStatus(store) });
    }

    if (req.method === 'POST' && pathname === '/__review/retirements') {
      const clean = sanitizeRetirementInput(body);
      if (clean.error) return sendJson(res, 400, { error: clean.error });
      const existingOpen = store.retirements.find(
        (r) => r.status === 'open' && r.target === clean.target && r.match.toLowerCase() === clean.match.toLowerCase(),
      );
      if (existingOpen) return sendJson(res, 200, { retirement: existingOpen, store: withLiveStatus(store) });
      const now = new Date().toISOString();
      const retirement = {
        id: `ret-${store.nextRetirementId}`,
        status: 'open',
        createdAt: now,
        ...clean,
      };
      store.nextRetirementId += 1;
      store.revision += 1;
      store.retirements.push(retirement);
      writeStore(resolvedStore, store);
      broadcastStore(store);
      return sendJson(res, 201, { retirement, store: withLiveStatus(store) });
    }

    const retDelMatch = /^\/__review\/retirements\/([^/]+)$/.exec(pathname);
    if (req.method === 'DELETE' && retDelMatch) {
      const id = safeDecodeURIComponent(retDelMatch[1]);
      if (id === null) return sendJson(res, 400, { error: 'Invalid percent-encoding' });
      const idx = store.retirements.findIndex((item) => item.id === id);
      if (idx === -1) return sendJson(res, 404, { error: `Unknown retirement ${id}` });
      store.retirements.splice(idx, 1);
      store.revision += 1;
      writeStore(resolvedStore, store);
      broadcastStore(store);
      return sendJson(res, 200, { deleted: id, store: withLiveStatus(store) });
    }

    const answerMatch = /^\/__review\/comments\/([^/]+)\/answer$/.exec(pathname);
    if (req.method === 'POST' && answerMatch) {
      const id = safeDecodeURIComponent(answerMatch[1]);
      if (id === null) return sendJson(res, 400, { error: 'Invalid percent-encoding' });
      const target = store.comments.find((item) => item.id === id);
      if (!target) return sendJson(res, 404, { error: `Unknown comment ${id}` });
      if (target.kind !== 'doubt') return sendJson(res, 400, { error: `Comment ${id} is not a doubt item.` });
      const clear = body.clear === true;
      const now = new Date().toISOString();
      if (clear) {
        delete target.resolution;
      } else {
        const choice = String(body.choice ?? '').trim().slice(0, 140);
        const note = String(body.note ?? '').trim().slice(0, 280);
        if (!choice && !note) return sendJson(res, 400, { error: 'Provide a choice or note to answer a doubt.' });
        target.resolution = { choice: choice || note, ...(note && choice ? { note } : {}), resolvedAt: now };
      }
      target.updatedAt = now;
      store.revision += 1;
      writeStore(resolvedStore, store);
      broadcastStore(store);
      return sendJson(res, 200, { ok: true, comment: target, store: withLiveStatus(store) });
    }

    const match = /^\/__review\/comments\/([^/]+)$/.exec(pathname);
    if (!match) return sendJson(res, 404, { error: 'Unknown review endpoint' });
    const id = safeDecodeURIComponent(match[1]);
    if (id === null) return sendJson(res, 400, { error: 'Invalid percent-encoding' });
    const index = store.comments.findIndex((item) => item.id === id);
    if (index === -1) return sendJson(res, 404, { error: `Unknown comment ${id}` });

    if (req.method === 'PATCH') {
      const target = store.comments[index];
      if (isClientSession) {
        if (target.author !== 'client') {
          return sendJson(res, 403, { error: 'Forbidden in client review mode' });
        }
        if (body.status !== undefined && body.status !== 'dismissed') {
          return sendJson(res, 403, { error: 'Status change not allowed in client review mode' });
        }
        if (body.reply !== undefined) {
          return sendJson(res, 403, { error: 'Reply not allowed in client review mode' });
        }
      }
      const now = nextStoreTimestamp(store);
      if (body.status !== undefined) {
        if (!ALLOWED_STATUSES.has(body.status)) return sendJson(res, 400, { error: 'Invalid status' });
        const wasClosed = target.status === 'resolved' || target.status === 'dismissed';
        target.status = body.status;
        if (wasClosed && body.status === 'open') {
          target.reopenedAt = now;
          delete target.sentAt;
        }
      }
      if (body.text !== undefined) {
        const text = String(body.text).trim().slice(0, 4000);
        if (!text && !(Array.isArray(target.tags) && target.tags.length) && !(Array.isArray(target.copyChanges) && target.copyChanges.length)) {
          return sendJson(res, 400, { error: 'Comment text cannot be empty' });
        }
        target.text = text;
      }
      if (!isClientSession && body.reply !== undefined) {
        const replyText = String(body.reply).trim();
        if (!replyText) return sendJson(res, 400, { error: 'Reply text cannot be empty' });
        target.replies = Array.isArray(target.replies) ? target.replies : [];
        target.replies.push({ author: 'owner', text: replyText, createdAt: now });
      }
      target.updatedAt = now;
      store.revision += 1;
      writeStore(resolvedStore, store);
      broadcastStore(store);
      if (isClientSession) {
        return sendJson(res, 200, { comment: redactCommentForClient(target), store: redactStoreForClient(store) });
      }
      return sendJson(res, 200, { comment: target, store: withLiveStatus(store) });
    }

    if (req.method === 'DELETE') {
      const target = store.comments[index];
      if (isClientSession && target.author !== 'client') {
        return sendJson(res, 403, { error: 'Forbidden in client review mode' });
      }
      store.comments.splice(index, 1);
      store.revision += 1;
      writeStore(resolvedStore, store);
      broadcastStore(store);
      if (isClientSession) {
        return sendJson(res, 200, { deleted: id, store: redactStoreForClient(store) });
      }
      return sendJson(res, 200, { deleted: id, store: withLiveStatus(store) });
    }

    return sendJson(res, 404, { error: 'Not found' });
  };

  server = createServer(async (req, res) => {
    const rawUrl = req.url || '/';
    if (req.method === 'CONNECT' || rawUrl === '*' || rawUrl.startsWith('//') || rawUrl.startsWith('/\\')) {
      res.writeHead(400, { 'content-type': 'text/plain; charset=utf-8', 'x-content-type-options': 'nosniff' });
      res.end('Bad request');
      return;
    }
    let url;
    try { url = new URL(rawUrl, 'http://127.0.0.1'); } catch {
      res.writeHead(400, { 'content-type': 'text/plain; charset=utf-8', 'x-content-type-options': 'nosniff' });
      res.end('Bad request');
      return;
    }
    if (url.protocol !== 'http:' || url.origin !== 'http://127.0.0.1' || url.pathname.startsWith('//')) {
      res.writeHead(400, { 'content-type': 'text/plain; charset=utf-8', 'x-content-type-options': 'nosniff' });
      res.end('Bad request');
      return;
    }
    const boundPort = server.address()?.port ?? port;
    if (!isAllowedHost(req.headers.host, boundPort, hostPolicy)) {
      sendJson(res, 403, { error: 'Forbidden host' });
      return;
    }
    if (isCrossSiteFetch(req)) {
      sendJson(res, 403, { error: 'Forbidden cross-site request' });
      return;
    }

    const isClientSession = shareEnabled || !isLoopbackHost(req.headers.host, boundPort);
    const buildClientShellRedirect = (targetUrl, { stripToken = false } = {}) => {
      const nextParams = new URLSearchParams();
      if (targetUrl.pathname === '/__review/shell') {
        for (const [k, v] of targetUrl.searchParams.entries()) {
          if (stripToken && k === 'token') continue;
          if (k === 'path' && isClientBlockedSitePath(v)) {
            nextParams.set('path', '/');
            continue;
          }
          nextParams.set(k, v);
        }
        nextParams.set('mode', 'client');
      } else {
        nextParams.set('mode', 'client');
        const nextPath = isClientBlockedSitePath(targetUrl.pathname) ? '/' : safeShellPath(targetUrl.pathname);
        nextParams.set('path', nextPath);
        for (const key of ['lang', 'view', 'dual', 'w', 'density']) {
          const v = targetUrl.searchParams.get(key);
          if (v !== null && v !== '') nextParams.set(key, v);
        }
      }
      const qs = nextParams.toString();
      return `/__review/shell${qs ? `?${qs}` : ''}`;
    };

    const sendAuthRateLimited = (retryAfterSec) => {
      res.writeHead(429, {
        'content-type': 'application/json; charset=utf-8',
        'cache-control': 'no-store',
        'retry-after': String(retryAfterSec),
        ...REVIEW_SECURITY_HEADERS,
      });
      res.end(JSON.stringify({ error: 'Too many authentication attempts' }));
    };

    if (shareEnabled) {
      const queryToken = url.searchParams.get('token');
      if (queryToken !== null) {
        if (!verifyClientToken(queryToken, activeClientToken)) {
          const authRate = checkAuthRateLimit(req);
          if (authRate && !authRate.allowed) {
            sendAuthRateLimited(authRate.retryAfterSec);
            return;
          }
          sendUnauthorized(req, res, url);
          return;
        }
        const location = buildClientShellRedirect(url, { stripToken: true });
        const cookieParts = [
          `${CLIENT_TOKEN_COOKIE}=${activeClientToken}`,
          'HttpOnly',
          'SameSite=Lax',
          'Path=/',
        ];
        if (isForwardedHttps(req)) cookieParts.push('Secure');
        res.writeHead(302, {
          location,
          'set-cookie': cookieParts.join('; '),
          'cache-control': 'no-store',
          ...REVIEW_SECURITY_HEADERS,
        });
        res.end();
        return;
      }
      const cookieToken = parseCookies(req.headers.cookie).get(CLIENT_TOKEN_COOKIE) || '';
      if (!verifyClientToken(cookieToken, activeClientToken)) {
        if (cookieToken) {
          const authRate = checkAuthRateLimit(req);
          if (authRate && !authRate.allowed) {
            sendAuthRateLimited(authRate.retryAfterSec);
            return;
          }
        }
        sendUnauthorized(req, res, url);
        return;
      }
      if (req.method === 'GET' && !url.pathname.startsWith('/__review/') && String(req.headers['sec-fetch-dest'] ?? '').toLowerCase() === 'document') {
        if (isClientBlockedSitePath(url.pathname)) {
          sendJson(res, 403, { error: 'Forbidden in client review mode' });
          return;
        }
        res.writeHead(302, {
          location: buildClientShellRedirect(url),
          'cache-control': 'no-store',
          ...REVIEW_SECURITY_HEADERS,
        });
        res.end();
        return;
      }
    } else if (req.method === 'GET' && !url.pathname.startsWith('/__review/')) {
      const requestedClientMode = url.searchParams.get('mode') === 'client';
      const defaultClientDoc = defaultReviewMode === 'client' && String(req.headers['sec-fetch-dest'] ?? '').toLowerCase() === 'document';
      if (requestedClientMode || defaultClientDoc) {
        res.writeHead(302, {
          location: buildClientShellRedirect(url),
          'cache-control': 'no-store',
          ...REVIEW_SECURITY_HEADERS,
        });
        res.end();
        return;
      }
    }

    if (url.pathname.startsWith('/__review/')) {
      try { await handleApi(req, res, url, boundPort, { isClientSession }); } catch (error) {
        if (!res.headersSent) sendJson(res, 500, { error: error.message });
      }
      return;
    }

    if (isClientSession) {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        sendJson(res, 403, { error: 'Method not allowed in client review mode' });
        return;
      }
      if (isClientBlockedSitePath(url.pathname)) {
        sendJson(res, 403, { error: 'Forbidden in client review mode' });
        return;
      }
    }

    if (proxy) {
      return proxyRequest(req, res, proxyState || proxy, url, {
        stripClientCookie: shareEnabled,
        onOutcome: (outcome) => {
          if (outcome.kind === 'proxy-error') {
            proxyState?.onFailed(outcome.errorCode || 'PROXY_ERROR');
            recordRouteOutcome(url.pathname, outcome);
          } else if (outcome.isHtml || outcome.status >= 400 || req.headers['sec-fetch-dest'] === 'iframe') {
            recordRouteOutcome(url.pathname, outcome);
          }
        },
      });
    }

    let file = resolveRequest(root, url.pathname);
    if (file && existsSync(file) && statSync(file).isDirectory()) file = path.join(file, 'index.html');
    if (!file || !existsSync(file) || !statSync(file).isFile()) {
      recordRouteOutcome(url.pathname, { status: 404, kind: 'http-error', upstream: null, message: 'Not found' });
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8', 'x-content-type-options': 'nosniff' });
      res.end('Not found');
      return;
    }
    const ext = path.extname(file).toLowerCase();
    const contentType = TYPES[ext] ?? 'application/octet-stream';
    if (ext === '.html' || ext === '.htm') {
      recordRouteOutcome(url.pathname, { status: 200, kind: 'ok', upstream: null });
      const html = injectOverlay(readFileSync(file, 'utf8'));
      res.writeHead(200, { 'content-type': contentType, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
      res.end(html);
      return;
    }
    res.writeHead(200, { 'content-type': contentType, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
    createReadStream(file).pipe(res);
  });

  server.on('connect', (_req, socket) => {
    if (!socket.destroyed) socket.end('HTTP/1.1 405 Method Not Allowed\r\nConnection: close\r\n\r\n', () => socket.destroy());
  });

  server.on('close', () => {
    try { storeWatcher?.close(); } catch {}
    try { variantWatcher?.close(); } catch {}
    clearTimeout(watchTimer);
    clearTimeout(variantWatchTimer);
  });

  if (proxy) {
    const upgradeSockets = new Set();
    server.on('close', () => {
      for (const s of upgradeSockets) s.destroy();
      upgradeSockets.clear();
    });
    server.on('upgrade', (req, socket, head) => {
      const rawUpUrl = req.url || '/';
      if (rawUpUrl === '*' || rawUpUrl.startsWith('//') || rawUpUrl.startsWith('/\\')) {
        if (!socket.destroyed) socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n', () => socket.destroy());
        return;
      }
      let upParsed;
      try { upParsed = new URL(rawUpUrl, 'http://127.0.0.1'); } catch { upParsed = null; }
      if (!upParsed || upParsed.origin !== 'http://127.0.0.1' || upParsed.pathname.startsWith('//')) {
        if (!socket.destroyed) socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n', () => socket.destroy());
        return;
      }
      const boundPort = server.address()?.port ?? port;
      if (!isAllowedHost(req.headers.host, boundPort, hostPolicy) || (req.headers.origin && !isAllowedOrigin(req.headers.origin, req.headers.host, boundPort, { ...hostPolicy, https: isForwardedHttps(req) })) || isCrossSiteFetch(req)) {
        if (!socket.destroyed) socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n', () => socket.destroy());
        return;
      }
      if (shareEnabled) {
        const cookieToken = parseCookies(req.headers.cookie).get(CLIENT_TOKEN_COOKIE) || '';
        if (!verifyClientToken(cookieToken, activeClientToken)) {
          const authRate = checkAuthRateLimit(req);
          const statusLine = authRate && !authRate.allowed ? '429 Too Many Requests' : '401 Unauthorized';
          if (!socket.destroyed) socket.end(`HTTP/1.1 ${statusLine}\r\nConnection: close\r\n\r\n`, () => socket.destroy());
          return;
        }
        const upgradePath = upParsed.pathname;
        if (!upgradePath || upgradePath.startsWith('/__review/') || isClientBlockedSitePath(upgradePath)) {
          if (!socket.destroyed) socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n', () => socket.destroy());
          return;
        }
      }
      upgradeSockets.add(socket);
      const candidates = proxyState ? proxyState.orderedCandidates() : loopbackProxyCandidates(proxy);
      let activeUpstreamSocket = null;
      const cleanup = () => {
        upgradeSockets.delete(socket);
        if (activeUpstreamSocket) {
          upgradeSockets.delete(activeUpstreamSocket);
          if (!activeUpstreamSocket.destroyed) activeUpstreamSocket.destroy();
        }
        if (!socket.destroyed) socket.destroy();
      };
      socket.on('error', cleanup);
      socket.on('close', cleanup);

      const dialUpgradeCandidate = (index) => {
        if (socket.destroyed) return;
        const candidateOrigin = candidates[index];
        const targetUrl = new URL(candidateOrigin);
        const dialHost = targetUrl.hostname.replace(/^\[|\]$/g, '');
        const dialPort = Number(targetUrl.port) || 80;
        let connected = false;
        const candidateSock = netConnect({ port: dialPort, host: dialHost }, () => {
          connected = true;
          activeUpstreamSocket = candidateSock;
          upgradeSockets.add(candidateSock);
          proxyState?.onResolved(candidateOrigin);
          let raw = `${req.method || 'GET'} ${upParsed.pathname}${upParsed.search} HTTP/${req.httpVersion || '1.1'}\r\n`;
          for (let i = 0; i < req.rawHeaders.length; i += 2) {
            const name = req.rawHeaders[i];
            const lowerName = name.toLowerCase();
            if (
              lowerName === 'x-forwarded-host' ||
              lowerName === 'x-forwarded-proto' ||
              lowerName === 'x-forwarded-port' ||
              lowerName === 'x-forwarded-ssl' ||
              lowerName === 'forwarded' ||
              lowerName === 'cf-visitor'
            ) {
              continue;
            }
            if (shareEnabled && lowerName === 'cookie') {
              const cleaned = stripClientTokenCookie(req.rawHeaders[i + 1]);
              if (cleaned) raw += `${name}: ${cleaned}\r\n`;
              continue;
            }
            if (lowerName === 'referer') {
              try {
                const refUrl = new URL(req.rawHeaders[i + 1]);
                raw += `${name}: ${targetUrl.origin}${refUrl.pathname}${refUrl.search}\r\n`;
              } catch {}
              continue;
            }
            const val = lowerName === 'host'
              ? targetUrl.host
              : (lowerName === 'origin' ? targetUrl.origin : req.rawHeaders[i + 1]);
            raw += `${name}: ${val}\r\n`;
          }
          raw += '\r\n';
          candidateSock.write(raw);
          if (head && head.length) candidateSock.write(head);
          socket.pipe(candidateSock);
          candidateSock.pipe(socket);
        });
        candidateSock.on('error', (err) => {
          if (!connected && isRetryableLoopbackError(err) && index + 1 < candidates.length) {
            candidateSock.destroy();
            dialUpgradeCandidate(index + 1);
            return;
          }
          cleanup();
        });
        candidateSock.on('close', () => {
          if (connected) cleanup();
        });
      };

      dialUpgradeCandidate(0);
    });
  }

  server.on('close', () => {
    clearInterval(upstreamMonitorTimer);
    clearInterval(heartbeatPoll);
    clearInterval(sseKeepalive);
    clearTimeout(watchTimer);
    clearTimeout(variantWatchTimer);
    closeVariantWatcher();
    try { storeWatcher?.close(); } catch {}
    for (const entry of sseClients) {
      try { entry.res.end(); } catch {}
    }
    sseClients.clear();
  });

  server.getSseClientCount = () => sseClients.size;
  server.clientShare = shareEnabled;
  if (shareEnabled) server.clientToken = activeClientToken;

  const maxEphemeralAttempts = 32;
  let ephemeralAttempts = 0;
  const maxPort = Math.min(65535, port + Math.max(0, maxPortOffset));
  const rawEmit = server.emit.bind(server);
  server.emit = function emitWithPortFallback(event, ...args) {
    if (event === 'listening') {
      server.emit = rawEmit;
      const boundPort = server.address()?.port;
      if (Number.isInteger(boundPort) && boundPort >= DYNAMIC_PORT_MIN && boundPort <= DYNAMIC_PORT_MAX) {
        usedEphemeralPorts.add(boundPort);
      }
      return rawEmit(event, ...args);
    }
    const code = args[0]?.code;
    const retryable = !server.listening && (code === 'EADDRINUSE' || code === 'EACCES');
    if (event === 'error' && ephemeral && retryable && ephemeralAttempts < maxEphemeralAttempts - 1) {
      ephemeralAttempts += 1;
      try { attemptPort = resolveEphemeralPort(nextPort); }
      catch (err) { return rawEmit('error', err); }
      server.listen(attemptPort, '127.0.0.1');
      return true;
    }
    if (event === 'error' && fallbackPort && port > 0 && retryable && attemptPort < maxPort) {
      attemptPort += 1;
      server.listen(attemptPort, '127.0.0.1');
      return true;
    }
    return rawEmit(event, ...args);
  };

  server.listen(attemptPort, '127.0.0.1');
  return server;
}

