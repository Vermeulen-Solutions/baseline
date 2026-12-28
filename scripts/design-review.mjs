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
import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { createReadStream, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, unlinkSync, watch, writeFileSync } from 'node:fs';
import { createServer, request as httpRequest } from 'node:http';
import { connect as netConnect } from 'node:net';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { CAPTURE_DIR_NAME, STRESS_PRESETS, VALID_ROUND_ID_RE, buildCaptureMoodCss, captureCommentCrop, captureMotionFilmstrip, captureRouteThumbnail, normalizeStressPreset, pruneRoundSnapshots, resolveRoundSnapshotPath, sanitizeCaptureMood, sanitizeCapturePath, sanitizeRoundHtml, writeRoundSnapshot } from './lib/review-capture.mjs';
import {
  REMIX_INTENT_TAGS,
  cleanVariants,
  dealVariantGrammars,
  isValidRemixId,
  isValidVariantKey,
  listVariantManifests,
  publishVariant,
  readVariantBundle,
  recordVariantDecision,
  variantsRootFor,
  verifyVariantRendered,
} from './lib/review-variants.mjs';
import { safeShellPath, renderReviewShell, normalizeClientLang, renderClientAccessDeniedPage } from './lib/review-shell.mjs';
import { readReviewContext, resolveContextAsset } from './lib/review-context.mjs';
import {
  ASSUMPTION_ACTIONS,
  ASSUMPTION_STATUSES,
  LEARNING_DECISIONS,
  LEARNING_SCOPES,
  LEARNING_STATUSES,
  RETIREMENT_TARGETS,
  applyApprovedLearning,
  applyAssumptionDecision,
  applyRuleRetirement,
  sanitizeAssumptionDecisionInput,
  sanitizeLearningInput,
  sanitizeRetirementInput,
  suggestLearnings,
  validateNonMotifCraftInstinct,
} from './lib/review-learnings.mjs';
import { resolveRequest, listHtmlPages, MAX_OVERVIEW_ROUTES, normalizeRoutesList, routeToUrlPath, filterOverviewCards, probeRouteStatuses, extractSitemapPaths, extractNavPaths, discoverProxyPages } from './lib/review-overview.mjs';
import { QUICK_TAGS, ALLOWED_DIRECTIONS, ALLOWED_STATUSES, CLIENT_ALLOWED_COMMENT_KINDS, CLIENT_ALLOWED_DIRECTIONS, WAIT_HEARTBEAT_FILE, WAIT_HEARTBEAT_MAX_AGE_MS, TOKEN_SCOPES, isActiveStatus, nextStoreTimestamp, emptyStore, readStore, writeStore, formatText, SECTION_TYPES, COMPASS_NUDGES, sanitizeStyles, normalizeSourcePath, sanitizeSendInput, sanitizeCommentInput, sanitizeDna, sanitizeSettledInput, sanitizeRoundInput, sanitizeLayoutGrammars, sanitizeFocalSpec, sanitizeCompassSpec, computeMotionFilmstripStops, parseMotionTierKeyword, sanitizeMotionSpec, sanitizeAgentActivity, sanitizeTurnaround, waitHeartbeatPathFor, isProcessAlive, writeWaitHeartbeat, clearWaitHeartbeat, readWaitHeartbeat, formatDnaLine, normalizeRoute, updateComments, applyCommentStatusTransition, applyTokenToCssFile, applyCopyFromComment, applyFocalFromComment, normalizeImportedFindings, readDiagnostics, writeDiagnostics, redactCommentForClient, redactStoreForClient } from './lib/review-store.mjs';

export { dealVariantGrammars } from './lib/review-variants.mjs';
export { safeShellPath, renderReviewShell, normalizeClientLang, renderClientAccessDeniedPage } from './lib/review-shell.mjs';
export { readReviewContext, resolveContextAsset, parseDeclaredGrounds, detectPlatformProfile, findNearestToken, SCALE_TOKEN_NAMES, DEFAULT_SECTION_SUGGESTIONS } from './lib/review-context.mjs';
export {
  ASSUMPTION_ACTIONS,
  ASSUMPTION_STATUSES,
  LEARNING_DECISIONS,
  LEARNING_SCOPES,
  LEARNING_STATUSES,
  RETIREMENT_TARGETS,
  applyApprovedLearning,
  applyAssumptionDecision,
  applyRuleRetirement,
  sanitizeAssumptionDecisionInput,
  sanitizeLearningInput,
  sanitizeRetirementInput,
  suggestLearnings,
  validateNonMotifCraftInstinct,
} from './lib/review-learnings.mjs';
export { STRESS_PRESETS, buildCaptureMoodCss, captureMotionFilmstrip, sanitizeCaptureMood, sanitizeRoundHtml, writeRoundSnapshot, resolveRoundSnapshotPath } from './lib/review-capture.mjs';
export { resolveRequest, listHtmlPages, MAX_OVERVIEW_ROUTES, normalizeRoutesList, routeToUrlPath, filterOverviewCards, probeRouteStatuses, extractSitemapPaths, extractNavPaths, discoverProxyPages } from './lib/review-overview.mjs';
export { QUICK_TAGS, CLIENT_ALLOWED_COMMENT_KINDS, CLIENT_ALLOWED_DIRECTIONS, WAIT_HEARTBEAT_FILE, WAIT_HEARTBEAT_MAX_AGE_MS, TOKEN_SCOPES, isActiveStatus, emptyStore, readStore, writeStore, formatText, SECTION_TYPES, COMPASS_NUDGES, sanitizeStyles, normalizeSourcePath, sanitizeSendInput, sanitizeCommentInput, sanitizeDna, sanitizeSettledInput, sanitizeRoundInput, sanitizeLayoutGrammars, sanitizeFocalSpec, sanitizeCompassSpec, computeMotionFilmstripStops, parseMotionTierKeyword, sanitizeMotionSpec, sanitizeAgentActivity, sanitizeTurnaround, waitHeartbeatPathFor, isProcessAlive, writeWaitHeartbeat, clearWaitHeartbeat, readWaitHeartbeat, formatDnaLine, applyTokenToCssFile, applyCopyFromComment, applyFocalFromComment, normalizeImportedFindings, readDiagnostics, writeDiagnostics, redactCommentForClient, redactStoreForClient } from './lib/review-store.mjs';

const OVERLAY_URL = '/__review/overlay.js';
const OVERLAY_TAG = `<script src="${OVERLAY_URL}" defer></script>`;
const OVERLAY_DIR = fileURLToPath(new URL('./lib/', import.meta.url));

/** Assembles the single browser bundle served at `/__review/overlay.js` from sibling CSS/helper files. */
export function loadOverlayBundle() {
  const css = readFileSync(path.join(OVERLAY_DIR, 'review-overlay.css'), 'utf8');
  const dom = readFileSync(path.join(OVERLAY_DIR, 'review-overlay-dom.js'), 'utf8');
  const stress = readFileSync(path.join(OVERLAY_DIR, 'review-overlay-stress.js'), 'utf8');
  const main = readFileSync(path.join(OVERLAY_DIR, 'review-overlay.js'), 'utf8');
  return main
    .replace('/*__BR_OVERLAY_CSS__*/\'\'', () => JSON.stringify(css))
    .replace('/*__BR_OVERLAY_DOM__*/', () => dom)
    .replace('/*__BR_OVERLAY_STRESS__*/', () => stress);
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
  const lower = String(pathname ?? '').toLowerCase();
  if (lower === '/_emdash' || lower.startsWith('/_emdash/')) {
    return !lower.startsWith('/_emdash/api/media/file/');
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
    if (!expected.includes(':')) {
      return normalized === `${expected}:443` || normalized === `${expected}:80`;
    }
    return false;
  }
  return true;
}

export function isAllowedOrigin(originHeader, reqHostHeader, port, { clientShare = false, clientHost = '' } = {}) {
  if (!clientShare) return isLoopbackOrigin(originHeader, port);
  if (!originHeader || !reqHostHeader) return false;
  let url;
  try { url = new URL(String(originHeader)); } catch { return false; }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return false;
  if (isLoopbackHost(reqHostHeader, port)) return isLoopbackOrigin(originHeader, port);
  if (!isAllowedHost(reqHostHeader, port, { clientShare, clientHost })) return false;
  return stripDefaultPort(url.host, url.protocol) === stripDefaultPort(reqHostHeader, url.protocol);
}

function isForwardedHttps(req) {
  const xfp = String(req.headers['x-forwarded-proto'] ?? '').split(',')[0].trim().toLowerCase();
  return xfp === 'https' || Boolean(req.socket?.encrypted);
}

function extractClientIp(req) {
  const remote = String(req.socket?.remoteAddress ?? '').trim();
  const isLocalRemote = remote === '127.0.0.1' || remote === '::1' || remote === '::ffff:127.0.0.1';
  if (isLocalRemote) {
    const cfIp = String(req.headers['cf-connecting-ip'] ?? '').trim();
    if (cfIp) return cfIp.slice(0, 64);
    const xff = String(req.headers['x-forwarded-for'] ?? '').split(',')[0].trim();
    if (xff) return xff.slice(0, 64);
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
  return typeof value === 'string' && value.trim().toLowerCase() === 'cross-site';
}

function safeDecodeURIComponent(value) {
  try { return decodeURIComponent(value); } catch { return null; }
}

export function parseArgs(argv) {
  if (!argv.length || argv.includes('--help') || argv.includes('-h')) return { help: true };
  const [command, ...rest] = argv;
  if (!['serve', 'list', 'ack', 'resolve', 'dismiss', 'reopen', 'reply', 'progress', 'snapshot', 'variants', 'variant-publish', 'variant-clean', 'apply-token', 'apply-copy', 'apply-focal', 'learnings', 'propose-learning', 'suggest-learnings', 'apply-learning', 'apply-assumption', 'retire-rule', 'raise-doubt', 'import-findings', 'wait'].includes(command)) {
    throw Error(`Unknown subcommand "${command}". Use serve, list, ack, resolve, dismiss, reopen, reply, progress, snapshot, variants, variant-publish, variant-clean, apply-token, apply-copy, apply-focal, learnings, propose-learning, suggest-learnings, apply-learning, apply-assumption, retire-rule, raise-doubt, import-findings or wait.`);
  }
  const KNOWN_VALUE_FLAGS = new Set(['--dir', '--proxy', '--routes', '--compare-url', '--port', '--client-token', '--client-host', '--id', '--key', '--label', '--summary', '--grammar', '--route', '--section', '--section-label', '--mode', '--position', '--html', '--css', '--url', '--store', '--var', '--value', '--file', '--line', '--rule', '--why', '--scope', '--slug', '--source', '--evidence', '--target', '--match', '--reason', '--craft-instincts', '--selector', '--question', '--options', '--rule-ref', '--note', '--timeout']);
  const KNOWN_BOOL_FLAGS = new Set(['--strict-port', '--no-capture', '--client-share', '--blind', '--write', '--resolve', '--open', '--all', '--json', '--verify', '--strict', '--clear']);
  const out = { command, port: 4410, strictPort: false, noCapture: false, clientShare: false, all: false, json: false, open: false, positional: [] };
  for (let i = 0; i < rest.length; i++) {
    const rawToken = rest[i];
    let flag = rawToken;
    let inlineVal;
    if (rawToken.startsWith('--')) {
      const eqIdx = rawToken.indexOf('=');
      if (eqIdx > 2) {
        flag = rawToken.slice(0, eqIdx);
        inlineVal = rawToken.slice(eqIdx + 1);
      }
    }
    const value = ({ allowCssCustomProp = false } = {}) => {
      if (inlineVal !== undefined) {
        if (inlineVal === '') throw Error(`Missing value for ${flag}`);
        return inlineVal;
      }
      const next = rest[++i];
      if (next === undefined) throw Error(`Missing value for ${flag}`);
      if (allowCssCustomProp) {
        const nextFlag = next.includes('=') ? next.slice(0, next.indexOf('=')) : next;
        if (KNOWN_VALUE_FLAGS.has(nextFlag) || KNOWN_BOOL_FLAGS.has(nextFlag)) throw Error(`Missing value for ${flag}`);
        return next;
      }
      if (next.startsWith('--')) throw Error(`Missing value for ${flag}`);
      return next;
    };
    if (flag === '--dir') out.dir = value();
    else if (flag === '--proxy') out.proxy = value();
    else if (flag === '--routes') out.routes = normalizeRoutesList(value());
    else if (flag === '--compare-url') out.compareUrl = value();
    else if (flag === '--port') out.port = Number(value());
    else if (flag === '--strict-port') out.strictPort = true;
    else if (flag === '--no-capture') out.noCapture = true;
    else if (flag === '--client-share') out.clientShare = true;
    else if (flag === '--client-token') out.clientToken = value();
    else if (flag === '--client-host') out.clientHost = value();
    else if (flag === '--id') out.id = value();
    else if (flag === '--key') out.key = value();
    else if (flag === '--label') out.label = value();
    else if (flag === '--summary') out.summary = value();
    else if (flag === '--grammar') out.grammar = value();
    else if (flag === '--blind') out.blind = true;
    else if (flag === '--route') out.route = value();
    else if (flag === '--section') out.section = value();
    else if (flag === '--section-label') out.sectionLabel = value();
    else if (flag === '--mode') out.mode = value();
    else if (flag === '--position') out.position = value();
    else if (flag === '--html') out.html = value();
    else if (flag === '--css') out.css = value();
    else if (flag === '--url') out.url = value();
    else if (flag === '--store') out.store = value();
    else if (flag === '--var') out.varName = value({ allowCssCustomProp: true });
    else if (flag === '--value') out.value = value({ allowCssCustomProp: true });
    else if (flag === '--file') out.file = value();
    else if (flag === '--line') out.line = Number(value());
    else if (flag === '--rule') out.rule = value();
    else if (flag === '--why') out.why = value();
    else if (flag === '--scope') out.scope = value();
    else if (flag === '--slug') out.slug = value();
    else if (flag === '--source') out.source = value();
    else if (flag === '--evidence') out.evidence = value().split(',').map((s) => s.trim()).filter(Boolean);
    else if (flag === '--target') out.target = value();
    else if (flag === '--match') out.match = value();
    else if (flag === '--reason') out.reason = value();
    else if (flag === '--craft-instincts') out.craftInstincts = value();
    else if (flag === '--selector') out.selector = value();
    else if (flag === '--question') out.question = value();
    else if (flag === '--options') out.options = value().split('|').map((s) => s.trim()).filter(Boolean);
    else if (flag === '--rule-ref') out.ruleRef = value();
    else if (flag === '--write') out.write = true;
    else if (flag === '--resolve') out.resolve = true;
    else if (flag === '--clear') out.clear = true;
    else if (flag === '--note') out.note = value();
    else if (flag === '--timeout') out.timeout = Number(value());
    else if (flag === '--open') out.open = true;
    else if (flag === '--all') out.all = true;
    else if (flag === '--json') out.json = true;
    else if (flag === '--verify') out.verify = true;
    else if (flag === '--strict') out.strict = true;
    else if (!rawToken.startsWith('--')) out.positional.push(rawToken);
    else throw Error(`Unknown option "${rawToken}" for ${command}.` + (command === 'reply' ? ' Usage: reply <id> "<text>" (or --note "<text>").' : ''));
  }
  if (out.open && command !== 'serve') throw Error('--open is only supported with serve.');
  if (out.strictPort && command !== 'serve') throw Error('--strict-port is only supported with serve.');
  if ((out.clientShare || out.clientToken !== undefined || out.clientHost !== undefined) && command !== 'serve') {
    throw Error('--client-share, --client-token and --client-host are only supported with serve.');
  }
  if (!out.clientShare && (out.clientToken !== undefined || out.clientHost !== undefined)) {
    throw Error('--client-token and --client-host require --client-share.');
  }
  if (out.dir && out.store === undefined && command !== 'serve') out.store = path.join(out.dir, 'review-comments.json');
  if (command === 'serve') {
    if (Boolean(out.dir) === Boolean(out.proxy)) throw Error('serve requires exactly one of --dir <folder> or --proxy <loopback-url>.');
    if (out.proxy && !isLoopbackProxyUrl(out.proxy)) throw Error('--proxy must be a loopback http:// URL (127.0.0.1, localhost or [::1]).');
    if (out.compareUrl && !/^https?:\/\//i.test(out.compareUrl)) throw Error('--compare-url must be an http:// or https:// URL.');
    if (!Number.isInteger(out.port) || out.port < 1024 || out.port > 65535) throw Error('--port must be an integer between 1024 and 65535.');
    if (out.mode && out.mode !== 'explore' && out.mode !== 'harden' && out.mode !== 'client') {
      throw Error('serve --mode must be client, explore or harden.');
    }
    if (out.clientShare) {
      if (out.mode && out.mode !== 'client') throw Error('--client-share enforces --mode client.');
      if (out.clientToken !== undefined) {
        const tok = String(out.clientToken).trim();
        if (tok.length < 8 || tok.length > 256 || /[\s;,"\x00-\x1f]/.test(tok)) {
          throw Error('--client-token must be 8-256 printable non-whitespace characters.');
        }
        out.clientToken = tok;
      }
      if (out.clientHost !== undefined) {
        const host = normalizeClientHost(out.clientHost);
        if (!host) throw Error('--client-host must be a valid hostname (optional :port).');
        out.clientHost = host;
      }
    }
    out.reviewMode = out.clientShare
      ? 'client'
      : (out.mode || (out.dir && /visual-concepts/i.test(String(out.dir)) ? 'explore' : 'harden'));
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
  if (command === 'progress') {
    out.text = (out.note || out.positional.join(' ')).replace(/[\r\n\t\x00-\x1f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 160);
    if (!out.clear && !out.text) {
      throw Error('progress requires a step message (e.g. progress "Editing Hero.astro") or --clear.');
    }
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
    if (out.scope !== undefined && !TOKEN_SCOPES.includes(String(out.scope).trim().toLowerCase())) {
      throw Error(`apply-token --scope must be one of: ${TOKEN_SCOPES.join(', ')}.`);
    }
  }
  if (command === 'apply-copy' || command === 'apply-focal') {
    if (!out.id && out.positional.length > 0) out.id = out.positional[0];
    if (!out.id) throw Error(`${command} requires <comment-id> (or --id <comment-id>).`);
    if (out.line !== undefined && (!Number.isInteger(out.line) || out.line <= 0)) {
      throw Error('--line must be a positive integer.');
    }
    if (out.resolve && !out.write) {
      throw Error(`${command} --resolve requires --write so a dry-run is never marked resolved.`);
    }
  }
  if (command === 'propose-learning') {
    if (!out.rule || !out.rule.trim()) throw Error('propose-learning requires --rule "<text>".');
    if (!out.why || !out.why.trim()) throw Error('propose-learning requires --why "<reason>".');
    if (!out.scope || !LEARNING_SCOPES.includes(out.scope)) throw Error(`propose-learning requires --scope <${LEARNING_SCOPES.join('|')}>.`);
  }
  if (command === 'apply-learning') {
    if (!out.id && out.positional.length > 0) out.id = out.positional[0];
    if (!out.id) throw Error('apply-learning requires <learning-id> (or --id <learning-id>).');
  }
  if (command === 'apply-assumption') {
    if (!out.id && out.positional.length > 0) out.id = out.positional[0];
    if (!out.all && !out.id) throw Error('apply-assumption requires <assumption-id>, --id <assumption-id>, or --all.');
  }
  if (command === 'retire-rule') {
    if (!out.id && out.positional.length > 0 && /^ret-\d+$/.test(out.positional[0])) out.id = out.positional[0];
    if (!out.id && (!out.target || !out.match)) {
      throw Error('retire-rule requires --id <ret-id> or both --target <settled|antipattern> and --match "<text>".');
    }
  }
  if (command === 'raise-doubt') {
    if (!out.question || !out.question.trim()) throw Error('raise-doubt requires --question "<text>".');
  }
  if (command === 'import-findings') {
    if (!out.file) throw Error('import-findings requires --file <path-to-json>.');
  }
  if (command === 'wait' && out.timeout !== undefined && (!Number.isFinite(out.timeout) || out.timeout <= 0)) {
    throw Error('--timeout must be a positive number of seconds.');
  }
  return out;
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

export function openBrowserCommand(url, platform = process.platform) {
  if (platform === 'win32') return { command: 'cmd.exe', args: ['/c', 'start', '', url] };
  if (platform === 'darwin') return { command: 'open', args: [url] };
  return { command: 'xdg-open', args: [url] };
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

function proxyRequest(req, res, targetOrigin, parsedUrl = null, { stripClientCookie = false } = {}) {
  const originUrl = new URL(targetOrigin);
  let target;
  if (parsedUrl) {
    target = new URL(parsedUrl.pathname + parsedUrl.search, originUrl);
  } else {
    target = new URL(req.url || '/', originUrl);
  }
  if (target.origin !== originUrl.origin) {
    res.writeHead(400, { 'content-type': 'text/plain; charset=utf-8', 'x-content-type-options': 'nosniff' });
    res.end('Bad request');
    return;
  }
  const headers = { ...req.headers, host: target.host };
  delete headers['accept-encoding'];
  delete headers.connection;
  if (stripClientCookie && typeof headers.cookie === 'string') {
    const cleaned = stripClientTokenCookie(headers.cookie);
    if (cleaned) headers.cookie = cleaned;
    else delete headers.cookie;
  }

  const upstream = httpRequest(target, { method: req.method, headers }, (upstreamRes) => {
    const contentType = String(upstreamRes.headers['content-type'] ?? '');
    const isHtml = /\btext\/html\b/i.test(contentType);
    const outHeaders = { 'x-content-type-options': 'nosniff', ...upstreamRes.headers, 'cache-control': 'no-store' };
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
      res.writeHead(502, { 'content-type': 'text/plain; charset=utf-8', 'x-content-type-options': 'nosniff' });
      res.end(`Upstream proxy error: ${error.message}`);
    }
  });

  req.pipe(upstream);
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

export function createReviewServer({ dir = null, proxy = null, routes = null, compareUrl = '', port = 4410, store: storePath, noCapture = false, fallbackPort = false, maxPortOffset = 20, projectRoot = process.cwd(), reviewMode = null, clientShare = false, clientToken = '', clientHost = '', clientRateLimit = null, nextPort = nextEphemeralLoopbackPort }) {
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
  const writeRateLimiter = shareEnabled ? createWriteRateLimiter(clientRateLimit || { max: 30, windowMs: 60_000 }) : null;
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
  const broadcastVariants = () => {
    const payload = `event: variants\ndata: ${JSON.stringify({ variants: listVariantManifests(storeDir) })}\n\n`;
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
  try {
    mkdirSync(storeDir, { recursive: true });
    storeWatcher = watch(storeDir, (_eventType, filename) => {
      const changed = filename ? String(filename) : '';
      if (changed && changed === path.basename(variantsDir)) {
        clearTimeout(variantWatchTimer);
        variantWatchTimer = setTimeout(broadcastVariants, 80);
        return;
      }
      const isStoreFile = !changed || changed === storeName || changed.startsWith('.review-comments.');
      const isHeartbeatFile = changed === WAIT_HEARTBEAT_FILE || changed.startsWith('.review-wait.');
      if (!isStoreFile && !isHeartbeatFile) return;
      clearTimeout(watchTimer);
      watchTimer = setTimeout(() => {
        try {
          const latest = readStore(resolvedStore);
          const listeningNow = readWaitHeartbeat(resolvedStore).listening;
          if (latest.revision !== lastBroadcastRevision || listeningNow !== lastBroadcastListening) {
            broadcastStore(latest);
          }
        } catch {}
      }, 50);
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
  const heartbeatPoll = setInterval(() => {
    try {
      const listeningNow = readWaitHeartbeat(resolvedStore).listening;
      if (listeningNow !== lastBroadcastListening) {
        broadcastStore(readStore(resolvedStore));
      }
    } catch {}
  }, 1000);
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
        res.write(`: connected\n\nevent: store\ndata: ${JSON.stringify(initialStore)}\n\nevent: progress\ndata: ${JSON.stringify({ agentActivity: initialStore.agentActivity || null, revision: initialStore.revision })}\n\nevent: variants\ndata: ${JSON.stringify({ variants: listVariantManifests(storeDir) })}\n\n`);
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
      const html = renderReviewShell({
        path: url.searchParams.get('path') ?? '/',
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
      if (explicitRoutes) return sendJson(res, 200, isClientSession ? { pages: explicitRoutes } : { pages: explicitRoutes, source: 'flag' });
      if (root) {
        const pages = listHtmlPages(root);
        return sendJson(res, 200, isClientSession ? { pages } : { pages, source: 'dir' });
      }
      const now = Date.now();
      if (now - pageCache.at > 10000 || !pageCache.pages.length) {
        pageCache = { at: now, pages: await discoverProxyPages(proxy) };
      }
      return sendJson(res, 200, isClientSession ? { pages: pageCache.pages } : { pages: pageCache.pages, source: 'proxy' });
    }
    if (req.method === 'GET' && pathname === '/__review/overview') {
      const clientView = isClientSession || url.searchParams.get('mode') === 'client';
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
      return sendJson(res, 200, {
        sseClients: sseClients.size,
        revision: readStore(resolvedStore).revision,
        agentListening: readWaitHeartbeat(resolvedStore).listening,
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
    if (!isAllowedOrigin(req.headers.origin, req.headers.host, boundPort, hostPolicy)) return sendJson(res, 403, { error: 'Forbidden origin' });
    if (!/^application\/json\b/i.test(String(req.headers['content-type'] ?? ''))) {
      return sendJson(res, 403, { error: 'Content-Type must be application/json' });
    }
    if (isClientSession && writeRateLimiter) {
      const rate = writeRateLimiter.check(extractClientIp(req));
      if (!rate.allowed) {
        res.writeHead(429, {
          'content-type': 'application/json; charset=utf-8',
          'cache-control': 'no-store',
          'retry-after': String(rate.retryAfterSec),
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
        const text = String(body.text).trim();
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
          nextParams.set(k, v);
        }
        nextParams.set('mode', 'client');
      } else {
        nextParams.set('mode', 'client');
        nextParams.set('path', safeShellPath(targetUrl.pathname));
        for (const key of ['lang', 'view', 'dual', 'w', 'density']) {
          const v = targetUrl.searchParams.get(key);
          if (v !== null && v !== '') nextParams.set(key, v);
        }
      }
      const qs = nextParams.toString();
      return `/__review/shell${qs ? `?${qs}` : ''}`;
    };

    if (shareEnabled) {
      const queryToken = url.searchParams.get('token');
      if (queryToken !== null) {
        if (!verifyClientToken(queryToken, activeClientToken)) {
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
        sendUnauthorized(req, res, url);
        return;
      }
      if (req.method === 'GET' && !url.pathname.startsWith('/__review/') && String(req.headers['sec-fetch-dest'] ?? '').toLowerCase() === 'document') {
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

    if (proxy) return proxyRequest(req, res, proxy, url, { stripClientCookie: shareEnabled });

    let file = resolveRequest(root, url.pathname);
    if (file && existsSync(file) && statSync(file).isDirectory()) file = path.join(file, 'index.html');
    if (!file || !existsSync(file) || !statSync(file).isFile()) {
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8', 'x-content-type-options': 'nosniff' });
      res.end('Not found');
      return;
    }
    const ext = path.extname(file).toLowerCase();
    const contentType = TYPES[ext] ?? 'application/octet-stream';
    if (ext === '.html' || ext === '.htm') {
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
    const upstreamTarget = new URL(proxy);
    const upgradeSockets = new Set();
    server.on('close', () => {
      for (const s of upgradeSockets) s.destroy();
      upgradeSockets.clear();
    });
    server.on('upgrade', (req, socket, head) => {
      const boundPort = server.address()?.port ?? port;
      if (!isAllowedHost(req.headers.host, boundPort, hostPolicy) || (req.headers.origin && !isAllowedOrigin(req.headers.origin, req.headers.host, boundPort, hostPolicy)) || isCrossSiteFetch(req)) {
        if (!socket.destroyed) socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n', () => socket.destroy());
        return;
      }
      if (shareEnabled) {
        const cookieToken = parseCookies(req.headers.cookie).get(CLIENT_TOKEN_COOKIE) || '';
        if (!verifyClientToken(cookieToken, activeClientToken)) {
          if (!socket.destroyed) socket.end('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n', () => socket.destroy());
          return;
        }
        let upgradePath = '/';
        try { upgradePath = new URL(req.url || '/', 'http://127.0.0.1').pathname; } catch { upgradePath = ''; }
        if (!upgradePath || upgradePath.startsWith('/__review/') || isClientBlockedSitePath(upgradePath)) {
          if (!socket.destroyed) socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n', () => socket.destroy());
          return;
        }
      }
      upgradeSockets.add(socket);
      const upstreamSocket = netConnect(Number(upstreamTarget.port) || 80, upstreamTarget.hostname, () => {
        let raw = `${req.method || 'GET'} ${req.url || '/'} HTTP/${req.httpVersion || '1.1'}\r\n`;
        for (let i = 0; i < req.rawHeaders.length; i += 2) {
          const name = req.rawHeaders[i];
          const lowerName = name.toLowerCase();
          if (shareEnabled && lowerName === 'cookie') {
            const cleaned = stripClientTokenCookie(req.rawHeaders[i + 1]);
            if (cleaned) raw += `${name}: ${cleaned}\r\n`;
            continue;
          }
          const val = lowerName === 'host' ? upstreamTarget.host : req.rawHeaders[i + 1];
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
    clearInterval(heartbeatPoll);
    clearInterval(sseKeepalive);
    clearTimeout(watchTimer);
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

async function waitCommand(options) {
  const resolvedStore = path.resolve(options.store);
  const storeDir = path.dirname(resolvedStore);
  const storeName = path.basename(resolvedStore);
  const startedAt = new Date().toISOString();
  writeWaitHeartbeat(resolvedStore, { pid: process.pid, startedAt, heartbeatAt: startedAt });

  let cleaned = false;
  const cleanupHeartbeat = () => {
    if (cleaned) return;
    cleaned = true;
    clearWaitHeartbeat(resolvedStore, process.pid);
  };
  const onSigInt = () => {
    cleanupHeartbeat();
    process.exit(130);
  };
  const onSigTerm = () => {
    cleanupHeartbeat();
    process.exit(143);
  };
  process.on('exit', cleanupHeartbeat);
  process.on('SIGINT', onSigInt);
  process.on('SIGTERM', onSigTerm);

  const heartbeatInterval = setInterval(() => {
    try {
      writeWaitHeartbeat(resolvedStore, { pid: process.pid, startedAt, heartbeatAt: new Date().toISOString() });
    } catch {}
  }, 2500);
  heartbeatInterval.unref?.();

  let notifyWake = null;
  const wakeNow = () => {
    if (notifyWake) {
      const fn = notifyWake;
      notifyWake = null;
      fn();
    }
  };
  let waitWatcher = null;
  let wakeDebounce = null;
  try {
    mkdirSync(storeDir, { recursive: true });
    waitWatcher = watch(storeDir, (_eventType, filename) => {
      const changed = filename ? String(filename) : '';
      if (!changed || changed === storeName || changed.startsWith('.review-comments.')) {
        clearTimeout(wakeDebounce);
        wakeDebounce = setTimeout(wakeNow, 60);
      }
    });
    waitWatcher.unref?.();
  } catch {
    waitWatcher = null;
  }

  const sleepWithWake = (ms) => new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(() => {
      if (notifyWake === done) notifyWake = null;
      resolve();
    }, ms);
    notifyWake = done;
  });

  try {
    const start = readStore(resolvedStore);
    const startSent = start.lastSentAt;
    let startVariantReq = start.lastVariantRequestAt;
    const deadline = options.timeout ? Date.now() + options.timeout * 1000 : Infinity;

    while (Date.now() <= deadline) {
      const current = readStore(resolvedStore);
      const hasNewSend = current.lastSentAt !== startSent;
      const hasNewVariantRequest = current.lastVariantRequestAt !== startVariantReq;
      if (hasNewSend) {
        let storeOut = current;
        try {
          storeOut = updateComments(resolvedStore, (latest) => {
            if (latest.turnaround && latest.turnaround.sentAt === current.lastSentAt && !latest.turnaround.wakeAt) {
              const now = nextStoreTimestamp(latest);
              const sentMs = Date.parse(latest.turnaround.sentAt);
              latest.turnaround.wakeAt = now;
              if (Number.isFinite(sentMs)) {
                latest.turnaround.sendToWakeMs = Math.max(0, Date.parse(now) - sentMs);
              }
            }
            return latest;
          });
        } catch {}
        const open = storeOut.comments.filter((c) => isActiveStatus(c.status));
        if (options.json) {
          console.log(JSON.stringify({ reason: 'send', store: storeOut, comments: open }, null, 2));
        } else {
          console.log(formatText(open, options.store, storeOut));
        }
        return;
      }
      if (hasNewVariantRequest) {
        const startVariantMs = startVariantReq ? Date.parse(startVariantReq) : 0;
        const dispatched = current.comments.filter((c) => {
          if (!isActiveStatus(c.status)) return false;
          if (c.kind !== 'insert' && c.kind !== 'remix') return false;
          if (!c.sentAt) return false;
          const sentMs = Date.parse(c.sentAt) || 0;
          return !startVariantMs || sentMs > startVariantMs;
        });
        if (!dispatched.length) {
          startVariantReq = current.lastVariantRequestAt;
          await sleepWithWake(200);
          continue;
        }
        const ids = dispatched.map((c) => c.id);
        if (options.json) {
          console.log(JSON.stringify({
            reason: 'variant-request',
            ids,
            lastVariantRequestAt: current.lastVariantRequestAt,
            comments: dispatched,
          }, null, 2));
        } else {
          const hasDecision = dispatched.some((c) => Boolean(c.variantDecision));
          const header = hasDecision
            ? `Scoped realtime variant decision (${ids.join(', ')}): apply this variant decision immediately without acting on other unsent draft notes.`
            : `Scoped realtime variant request (${ids.join(', ')}): generate these variants immediately without acting on other unsent draft notes.`;
          console.log(`${header}\n\n${formatText(dispatched, options.store, null)}`);
        }
        return;
      }
      await sleepWithWake(200);
    }
    throw Error(`Timed out after ${options.timeout}s waiting for review feedback in ${options.store}.`);
  } finally {
    clearInterval(heartbeatInterval);
    clearTimeout(wakeDebounce);
    try { waitWatcher?.close(); } catch {}
    process.off('exit', cleanupHeartbeat);
    process.off('SIGINT', onSigInt);
    process.off('SIGTERM', onSigTerm);
    cleanupHeartbeat();
  }
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    console.log([
      'Usage:',
      '  npm run design:review -- serve --dir <folder> [--port 4410] [--mode explore|harden|client] [--routes /,/about] [--strict-port] [--client-share [--client-token <secret>] [--client-host <hostname>]] [--store <file>] [--open]',
      '  npm run design:review -- serve --proxy <loopback-url> [--port 4410] [--mode explore|harden|client] [--routes /,/about] [--strict-port] [--client-share [--client-token <secret>] [--client-host <hostname>]] [--store <file>] [--open]',
      '  npm run design:review -- list [--store <file> | --dir <folder>] [--all] [--json]',
      '  npm run design:review -- ack <id...> [--store <file> | --dir <folder>] [--note "<text>"]',
      '  npm run design:review -- resolve <id...> [--store <file> | --dir <folder>] [--note "<text>"]',
      '  npm run design:review -- dismiss <id...> [--store <file> | --dir <folder>] [--note "<text>"]',
      '  npm run design:review -- reopen <id...> [--store <file> | --dir <folder>]',
      '  npm run design:review -- reply <id> "<text>" [--store <file> | --dir <folder>]',
      '  npm run design:review -- progress "<step>" [--clear] [--store <file> | --dir <folder>]',
      '  npm run design:review -- snapshot --id <comment-id> [--url <loopback-url>] [--store <file> | --dir <folder>]',
      '  npm run design:review -- variants [--store <file> | --dir <folder>] [--json]',
      '  npm run design:review -- variant-publish --id <remix-id> --key <a-z> --html <file> [--css <file>] [--label "..."] [--summary "..."] [--grammar "<id>"] [--blind] [--route "/"] [--section "<selector>"] [--section-label "..."] [--mode replace|insert] [--position before|after] [--verify] [--strict] [--url http://127.0.0.1:<port>/] [--store <file> | --dir <folder>]',
      '  npm run design:review -- variant-clean (--id <remix-id> | --all) [--store <file> | --dir <folder>]',
      '  npm run design:review -- apply-token --var <--token> --value "<css-value>" --file <path> [--scope <theme|dark|light|root>] [--write]',
      '  npm run design:review -- apply-copy <id> [--file <path>] [--line <n>] [--write] [--resolve] [--note "<text>"] [--store <file> | --dir <folder>]',
      '  npm run design:review -- apply-focal <id> [--file <path>] [--line <n>] [--write] [--resolve] [--note "<text>"] [--store <file> | --dir <folder>]',
      '  npm run design:review -- wait [--store <file> | --dir <folder>] [--timeout <seconds>] [--json]',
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
      const reviewUrl = options.clientShare
        ? `http://127.0.0.1:${boundPort}/__review/shell?mode=client&token=${encodeURIComponent(server.clientToken)}`
        : (options.reviewMode === 'client'
          ? `http://127.0.0.1:${boundPort}/__review/shell?mode=client`
          : `http://127.0.0.1:${boundPort}/`);
      const portNote = boundPort !== options.port ? ` (requested ${options.port} was busy)` : '';
      console.log(`Serving review for ${target} on ${reviewUrl}${portNote} (store: ${path.resolve(options.store)}, pid: ${process.pid})`);
      if (options.clientShare) {
        if (options.clientHost) {
          console.log(`Client share URL: https://${options.clientHost}/__review/shell?mode=client&token=${encodeURIComponent(server.clientToken)}`);
        } else {
          console.log(`Cloudflare Tunnel quickstart: cloudflared tunnel --url http://127.0.0.1:${boundPort}`);
          console.log(`Then share: https://<tunnel-hostname>/__review/shell?mode=client&token=${encodeURIComponent(server.clientToken)}`);
        }
      }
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
    const changes = updateComments(options.store, (store) => applyCommentStatusTransition(store, options.positional, {
      status: nextStatus,
      note: options.note || '',
    }));
    for (const line of changes) console.log(line);
    return;
  }

  if (options.command === 'progress') {
    const result = updateComments(options.store, (store) => {
      if (options.clear) {
        store.agentActivity = null;
        return null;
      }
      const now = nextStoreTimestamp(store);
      store.agentActivity = sanitizeAgentActivity({ message: options.text, updatedAt: now });
      store.lastProgressAt = now;
      if (store.turnaround?.sentAt && !store.turnaround.firstProgressAt) {
        const sentMs = Date.parse(store.turnaround.sentAt);
        const nowMs = Date.parse(now);
        if (Number.isFinite(sentMs) && nowMs >= sentMs) {
          store.turnaround.firstProgressAt = now;
          store.turnaround.sendToProgressMs = Math.max(0, nowMs - sentMs);
        }
      }
      return store.agentActivity;
    });
    console.log(result ? `progress: ${result.message}` : 'progress: cleared');
    return;
  }

  if (options.command === 'reply') {
    updateComments(options.store, (store) => {
      const comment = store.comments.find((item) => item.id === options.id);
      if (!comment) throw Error(`No comment ${options.id} in ${options.store}`);
      comment.replies = Array.isArray(comment.replies) ? comment.replies : [];
      const now = nextStoreTimestamp(store);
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
    const targetDir = path.dirname(path.resolve(options.store));
    if (comment.kind === 'motion' && comment.motionSpec) {
      const result = await captureMotionFilmstrip({ baseUrl, comment, storeDir: targetDir });
      if (!result.ok) throw Error(`Filmstrip snapshot failed (${result.reason}).`);
      updateComments(options.store, (latest) => {
        const target = latest.comments.find((item) => item.id === options.id);
        if (target && target.motionSpec) {
          target.motionSpec.frames = result.frames;
          if (result.capture) target.capture = result.capture;
          target.updatedAt = new Date().toISOString();
        }
      });
      console.log(`${options.id}: saved ${result.frames.length} frames (${result.capture})`);
      return;
    }
    const result = await captureCommentCrop({ baseUrl, comment, storeDir: targetDir });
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
        const cms = m.promoteToBlock === true ? ' [cms-block]' : '';
        const blindTag = m.blind === true ? ' [blind]' : '';
        console.log(`${m.id} [${m.status}] ${m.route} ${m.sectionLabel || m.sectionSelector}${chosen}${cms}${blindTag}`);
        for (const v of m.variants || []) console.log(`  ${v.key}: ${v.label}${v.grammar ? ` [grammar: ${v.grammar}]` : ''}${v.summary ? ` - ${v.summary}` : ''}`);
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
      grammar: options.grammar || '',
      blind: options.blind ? true : undefined,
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
      scope: options.scope || null,
      write: Boolean(options.write),
    });
    const mode = options.write ? (res.wrote ? 'UPDATED' : 'UNCHANGED') : 'DRY-RUN';
    const scopeTag = res.scope ? ` [scope: ${res.scope}]` : '';
    console.log(`[${mode}] ${res.file}${scopeTag}: ${res.varName}: ${res.before} -> ${res.after}`);
    return;
  }

  if (options.command === 'apply-copy') {
    const store = readStore(options.store);
    const comment = store.comments.find((item) => item.id === options.id);
    if (!comment) throw Error(`No comment ${options.id} in ${options.store}`);
    const res = applyCopyFromComment({
      comment,
      filePath: options.file || null,
      line: options.line ?? null,
      write: Boolean(options.write),
      projectRoot: process.cwd(),
    });
    const mode = options.write ? (res.wrote ? 'UPDATED' : 'UNCHANGED') : 'DRY-RUN';
    console.log(`[${mode}] ${res.relFile} (${res.changes.length} change${res.changes.length === 1 ? '' : 's'})`);
    if (res.diff) console.log(res.diff);
    if (options.write && options.resolve) {
      const note = options.note || `Applied copy edit to ${res.relFile} via apply-copy`;
      const changes = updateComments(options.store, (latest) => applyCommentStatusTransition(latest, [options.id], { status: 'resolved', note }));
      for (const line of changes) console.log(line);
    }
    return;
  }

  if (options.command === 'apply-focal') {
    const store = readStore(options.store);
    const comment = store.comments.find((item) => item.id === options.id);
    if (!comment) throw Error(`No comment ${options.id} in ${options.store}`);
    const res = applyFocalFromComment({
      comment,
      filePath: options.file || null,
      line: options.line ?? null,
      write: Boolean(options.write),
      projectRoot: process.cwd(),
    });
    const mode = options.write ? (res.wrote ? 'UPDATED' : 'UNCHANGED') : 'DRY-RUN';
    console.log(`[${mode}] ${res.relFile}:${res.line} <${res.component}> ${res.before} -> ${res.after}`);
    if (res.diff) console.log(res.diff);
    if (options.write && options.resolve) {
      const note = options.note || `Applied ${res.after} on <${res.component}> in ${res.relFile}:${res.line} via apply-focal`;
      const changes = updateComments(options.store, (latest) => applyCommentStatusTransition(latest, [options.id], { status: 'resolved', note }));
      for (const line of changes) console.log(line);
    }
    return;
  }

  if (options.command === 'learnings') {
    const store = readStore(options.store);
    const items = store.learnings.filter((l) => options.all || (l.status !== 'rejected' && l.status !== 'one_off' && l.status !== 'applied'));
    const retirements = store.retirements.filter((r) => options.all || r.status === 'open');
    if (options.json) {
      console.log(JSON.stringify({ learnings: items, retirements }, null, 2));
    } else if (!items.length && !retirements.length) {
      console.log('No active learnings or rule retirements.');
    } else {
      for (const l of items) {
        console.log(`${l.id} [${l.status}] (${l.scope}) ${l.rule}`);
        console.log(`  why: ${l.why}`);
        if (l.evidence?.length) console.log(`  evidence: ${l.evidence.join(', ')}`);
      }
      for (const r of retirements) {
        console.log(`${r.id} [${r.status}] retire ${r.target}: ${r.match}`);
      }
    }
    return;
  }

  if (options.command === 'propose-learning') {
    const clean = sanitizeLearningInput({
      rule: options.rule,
      why: options.why,
      scope: options.scope,
      slug: options.slug,
      source: options.source,
      evidence: options.evidence || [],
    });
    if (clean.error) throw Error(clean.error);
    const created = updateComments(options.store, (store) => {
      const now = new Date().toISOString();
      const learning = {
        id: `l-${store.nextLearningId}`,
        status: 'proposed',
        createdAt: now,
        updatedAt: now,
        ...clean,
      };
      store.nextLearningId += 1;
      store.learnings.push(learning);
      return learning;
    });
    console.log(`${created.id}: proposed [${created.scope}] ${created.rule} (awaiting human decision in Studio Shell)`);
    return;
  }

  if (options.command === 'suggest-learnings') {
    const store = readStore(options.store);
    const candidates = suggestLearnings({ store, projectRoot: process.cwd() });
    if (options.write && candidates.length) {
      const staged = updateComments(options.store, (latest) => {
        const fresh = suggestLearnings({ store: latest, projectRoot: process.cwd() });
        const now = new Date().toISOString();
        const added = [];
        for (const cand of fresh) {
          const item = {
            id: `l-${latest.nextLearningId}`,
            status: 'proposed',
            createdAt: now,
            updatedAt: now,
            ...cand,
          };
          latest.nextLearningId += 1;
          latest.learnings.push(item);
          added.push(item);
        }
        return added;
      });
      if (options.json) console.log(JSON.stringify({ staged }, null, 2));
      else console.log(`Staged ${staged.length} learning proposal(s) for owner review in Studio Shell.`);
      return;
    }
    if (options.json) {
      console.log(JSON.stringify({ candidates }, null, 2));
    } else if (!candidates.length) {
      console.log('No recurring review patterns or unconfirmed guesses to propose.');
    } else {
      for (const c of candidates) {
        console.log(`[${c.scope}] ${c.rule}`);
        console.log(`  why: ${c.why}`);
      }
      console.log(`Run with --write to stage ${candidates.length} proposal(s) for owner review.`);
    }
    return;
  }

  if (options.command === 'apply-learning') {
    const store = readStore(options.store);
    const learning = store.learnings.find((item) => item.id === options.id);
    if (!learning) throw Error(`No learning ${options.id} in ${options.store}`);
    const result = applyApprovedLearning({
      learning,
      projectRoot: process.cwd(),
      craftInstinctsPath: options.craftInstincts || null,
    });
    updateComments(options.store, (latest) => {
      const target = latest.learnings.find((item) => item.id === options.id);
      if (target) {
        const now = new Date().toISOString();
        target.status = 'applied';
        target.appliedAt = now;
        target.updatedAt = now;
      }
    });
    console.log(`${options.id}: applied [${result.scope}] -> ${result.touched.join(', ') || 'no changes needed'}`);
    return;
  }

  if (options.command === 'apply-assumption') {
    const store = readStore(options.store);
    const targets = options.all
      ? store.assumptionDecisions.filter((item) => item.status === 'confirmed' || item.status === 'rejected')
      : store.assumptionDecisions.filter((item) => item.id === options.id);
    if (!targets.length) {
      if (options.all) {
        console.log('No pending confirmed or rejected brief assumptions to apply.');
        return;
      }
      throw Error(`No assumption decision ${options.id} in ${options.store}`);
    }
    const appliedIds = [];
    let firstError = null;
    try {
      for (const decision of targets) {
        const result = applyAssumptionDecision({ decision, projectRoot: process.cwd() });
        appliedIds.push({ id: decision.id, action: result.action, touched: result.touched });
      }
    } catch (error) {
      firstError = error;
    } finally {
      if (appliedIds.length) {
        updateComments(options.store, (latest) => {
          const now = new Date().toISOString();
          for (const entry of appliedIds) {
            const target = latest.assumptionDecisions.find((item) => item.id === entry.id);
            if (target) {
              target.status = 'applied';
              target.appliedAt = now;
              target.updatedAt = now;
            }
          }
        });
      }
    }
    for (const entry of appliedIds) {
      console.log(`${entry.id}: applied [${entry.action}] -> ${entry.touched.join(', ')}`);
    }
    if (firstError) throw firstError;
    return;
  }

  if (options.command === 'retire-rule') {
    let retirement;
    if (options.id) {
      const store = readStore(options.store);
      retirement = store.retirements.find((r) => r.id === options.id);
      if (!retirement) throw Error(`No retirement ${options.id} in ${options.store}`);
    } else {
      const clean = sanitizeRetirementInput({ target: options.target, match: options.match, reason: options.reason });
      if (clean.error) throw Error(clean.error);
      retirement = clean;
    }
    const result = applyRuleRetirement({ retirement, projectRoot: process.cwd() });
    if (options.id) {
      updateComments(options.store, (latest) => {
        const target = latest.retirements.find((r) => r.id === options.id);
        if (target) {
          target.status = 'applied';
          target.appliedAt = new Date().toISOString();
        }
      });
    }
    console.log(`Retired ${result.target} rule (${result.remainingCount} remaining).`);
    return;
  }

  if (options.command === 'raise-doubt') {
    const clean = sanitizeCommentInput({
      kind: 'doubt',
      author: 'reviewer',
      page: options.route || '/',
      selector: options.selector || 'main',
      label: options.label || options.selector || 'Reviewer doubt',
      question: options.question,
      options: options.options || [],
      ruleRef: options.ruleRef || options.rule || '',
      text: options.note || '',
    });
    if (clean.error) throw Error(clean.error);
    const created = updateComments(options.store, (store) => {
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
      store.comments.push(comment);
      return comment;
    });
    console.log(`${created.id}: raised doubt on ${created.page} (${created.selector}) — awaiting owner call in Studio Shell`);
    return;
  }

  if (options.command === 'import-findings') {
    const buf = readFileSync(path.resolve(options.file));
    let text;
    if (buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xfe) {
      text = buf.subarray(2).toString('utf16le');
    } else if (buf.length >= 2 && buf[0] === 0xfe && buf[1] === 0xff) {
      const swapped = Buffer.allocUnsafe(buf.length - 2);
      for (let i = 2; i + 1 < buf.length; i += 2) {
        swapped[i - 2] = buf[i + 1];
        swapped[i - 1] = buf[i];
      }
      text = swapped.toString('utf16le');
    } else {
      text = buf.toString('utf8').replace(/^\uFEFF/, '');
    }
    const raw = JSON.parse(text);
    const normalized = normalizeImportedFindings(raw, options.source || path.basename(options.file, path.extname(options.file)));
    const written = writeDiagnostics(path.dirname(path.resolve(options.store)), normalized);
    console.log(`Imported ${normalized.findings.length} finding(s) from ${normalized.source} -> ${written}`);
    return;
  }

  if (options.command === 'wait') {
    await waitCommand(options);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((error) => { console.error(`design:review: ${error.message}`); process.exitCode = 1; });
}

