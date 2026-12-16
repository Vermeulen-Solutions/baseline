#!/usr/bin/env node
// @ts-check
/**
 * Evaluates a migration guardrail inventory against rendered HTML observations
 * (either a running HTTP server via --base-url or pre-rendered hydrated HTML
 * captures with JSON sidecars via --captures).
 *
 * Pure Node ESM with zero external dependencies so it runs identically across
 * EmDash, static, and static-sveltia Baseline profiles.
 *
 * Capture route-to-filename mapping (--captures <dir>):
 *   "/"              -> "<dir>/index.html"         + "<dir>/index.html.json"
 *   "/about"         -> "<dir>/about.html"         + "<dir>/about.html.json"
 *   "/legal/privacy" -> "<dir>/legal/privacy.html" + "<dir>/legal/privacy.html.json"
 * Trailing slashes are normalized away before mapping (except "/").
 * Each sidecar JSON must contain: { "status": 200, "url": "http(s)://...", "error": null }.
 */

import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';

export const DEFAULT_GUARDRAILS_PATH = 'audit/migration-guardrails.json';
export const PROFILES = /** @type {const} */ (['emdash', 'static', 'static-sveltia']);
export const RULE_TYPES = /** @type {const} */ ([
  'required-text',
  'forbidden-text',
  'required-link',
  'links-resolve',
  'forbidden-host',
  'editable-text',
]);

export const MAX_ROUTES = 500;
export const DEFAULT_TIMEOUT_MS = 10_000;
export const MAX_TIMEOUT_MS = 60_000;
export const DEFAULT_MAX_BYTES = 5 * 1024 * 1024;
export const MAX_BYTES_CAP = 20 * 1024 * 1024;
export const MAX_JSON_BYTES = 2 * 1024 * 1024;
export const MAX_STYLESHEETS_PER_ROUTE = 50;
export const MAX_LINKS_CHECKED = 500;
export const MAX_REDIRECT_HOPS = 5;

const WORD_CHAR = /[\p{L}\p{N}_]/u;
const VOID_ELEMENTS = new Set([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img',
  'input', 'link', 'meta', 'param', 'source', 'track', 'wbr',
]);

export const USAGE = [
  'Usage:',
  '  node scripts/check-migration-guardrails.mjs [--guardrails audit/migration-guardrails.json] (--base-url <url> | --captures <dir>) [--output <file>] [--json] [--timeout-ms <ms>] [--max-bytes <bytes>]',
  '',
  'Modes (choose exactly one):',
  '  --base-url <url>     Fetch each inventoried route over HTTP (redirect: manual; 3xx redirects fail).',
  '  --captures <dir>     Read pre-rendered <slug>.html + <slug>.html.json ({ status, url, error }).',
  '                       Route mapping: "/" -> index.html, "/about" -> about.html, "/a/b" -> a/b.html.',
  '',
  'Options:',
  `  --guardrails <file>  Guardrail inventory JSON (default: ${DEFAULT_GUARDRAILS_PATH}).`,
  '  --output <file>      Write the rendered report to <file> as well as stdout.',
  '  --json               Print structured JSON instead of the plain-text ## Guardrails block.',
  `  --timeout-ms <ms>    Per-request HTTP timeout in ms (default: ${DEFAULT_TIMEOUT_MS}, max: ${MAX_TIMEOUT_MS}).`,
  `  --max-bytes <bytes>  Max bytes per response/file (default: ${DEFAULT_MAX_BYTES}, max: ${MAX_BYTES_CAP}).`,
  '  --help, -h           Show this help message.',
].join('\n');

export class UsageError extends Error {
  constructor(message) {
    super(message);
    this.name = 'UsageError';
  }
}

export class GuardrailError extends Error {
  constructor(message) {
    super(message);
    this.name = 'GuardrailError';
  }
}

/** @param {string[]} argv */
export function parseArgs(argv) {
  /** @type {{ guardrails: string, baseUrl?: string, captures?: string, output?: string, json: boolean, help: boolean, timeoutMs: number, maxBytes: number }} */
  const options = {
    guardrails: DEFAULT_GUARDRAILS_PATH,
    json: false,
    help: false,
    timeoutMs: DEFAULT_TIMEOUT_MS,
    maxBytes: DEFAULT_MAX_BYTES,
  };
  const seen = new Set();
  const valueFlags = new Set(['--guardrails', '--base-url', '--captures', '--output', '--timeout-ms', '--max-bytes']);
  const booleanFlags = new Set(['--json', '--help', '-h']);

  for (let i = 0; i < argv.length; i += 1) {
    const raw = argv[i];
    const eqIndex = raw.indexOf('=');
    const flag = eqIndex >= 0 ? raw.slice(0, eqIndex) : raw;
    const inlineValue = eqIndex >= 0 ? raw.slice(eqIndex + 1) : undefined;

    if (!flag.startsWith('-')) {
      throw new UsageError(`Unexpected positional argument "${raw}". Pass options with flags.\n${USAGE}`);
    }
    if (!valueFlags.has(flag) && !booleanFlags.has(flag)) {
      throw new UsageError(`Unknown argument "${flag}". Run with --help to see supported options.\n${USAGE}`);
    }
    const key = flag === '-h' ? '--help' : flag;
    if (seen.has(key)) {
      throw new UsageError(`Duplicate argument "${flag}". Specify each flag at most once.`);
    }
    seen.add(key);

    if (booleanFlags.has(flag)) {
      if (inlineValue !== undefined) {
        throw new UsageError(`Flag "${flag}" does not take a value.`);
      }
      if (key === '--help') options.help = true;
      if (key === '--json') options.json = true;
      continue;
    }

    const value = inlineValue !== undefined ? inlineValue : argv[++i];
    if (!value || value.startsWith('--')) {
      throw new UsageError(`Missing value for "${flag}". Provide a non-empty value after ${flag}.\n${USAGE}`);
    }
    if (flag === '--guardrails') options.guardrails = value;
    else if (flag === '--base-url') options.baseUrl = validateBaseUrl(value);
    else if (flag === '--captures') options.captures = value;
    else if (flag === '--output') options.output = value;
    else if (flag === '--timeout-ms') options.timeoutMs = parsePositiveInt(value, '--timeout-ms', 100, MAX_TIMEOUT_MS);
    else if (flag === '--max-bytes') options.maxBytes = parsePositiveInt(value, '--max-bytes', 1024, MAX_BYTES_CAP);
  }

  if (options.help) return options;
  if (!options.baseUrl && !options.captures) {
    throw new UsageError(`Provide either --base-url <url> or --captures <dir>.\n${USAGE}`);
  }
  if (options.baseUrl && options.captures) {
    throw new UsageError('Provide either --base-url or --captures, not both.');
  }
  return options;
}

/** @param {string} raw @param {string} flag @param {number} min @param {number} max */
function parsePositiveInt(raw, flag, min, max) {
  if (!/^\d+$/.test(raw)) {
    throw new UsageError(`${flag} must be an integer between ${min} and ${max}.`);
  }
  const parsed = Number(raw);
  if (!Number.isSafeInteger(parsed) || parsed < min || parsed > max) {
    throw new UsageError(`${flag} must be between ${min} and ${max}.`);
  }
  return parsed;
}

/** @param {string} raw */
function validateBaseUrl(raw) {
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    throw new UsageError(`Invalid --base-url "${raw}". Provide an http:// or https:// origin URL.`);
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new UsageError(`Unsupported --base-url protocol "${parsed.protocol}". Use http:// or https://.`);
  }
  if (parsed.username || parsed.password) {
    throw new UsageError('Refusing credentials in --base-url. Pass an unauthenticated local or staging origin.');
  }
  return parsed.origin + (parsed.pathname === '/' ? '' : parsed.pathname.replace(/\/+$/, ''));
}

/** @param {string} value */
export function normalizePath(value) {
  const trimmed = value.trim();
  if (trimmed === '' || trimmed === '/') return '/';
  return `/${trimmed.replace(/^\/+/, '').replace(/\/+$/, '')}`;
}

/**
 * Maps an inventoried route path to its capture HTML filename inside a captures directory.
 * "/" -> "index.html", "/about" -> "about.html", "/legal/privacy" -> "legal/privacy.html".
 * @param {string} route
 */
export function captureFileName(route) {
  const normalized = normalizePath(route);
  return normalized === '/' ? 'index.html' : `${normalized.replace(/^\//, '')}.html`;
}

/** @param {unknown} raw */
export function validateInventory(raw) {
  if (!isRecord(raw)) {
    throw new GuardrailError('Invalid guardrail inventory: expected a JSON object. Write { version: 1, profile, routes, rules }.');
  }
  if (raw.version !== 1) {
    throw new GuardrailError(`Invalid guardrail inventory: "version" must be 1 (got ${JSON.stringify(raw.version)}).`);
  }
  if (typeof raw.profile !== 'string' || !PROFILES.includes(/** @type {any} */ (raw.profile))) {
    throw new GuardrailError(`Invalid guardrail inventory: "profile" must be one of ${PROFILES.join(', ')}.`);
  }
  if (!Array.isArray(raw.routes) || !raw.routes.every(isNonEmptyString)) {
    throw new GuardrailError('Invalid guardrail inventory: "routes" must be a non-empty array of route path strings.');
  }
  if (raw.routes.length === 0) {
    throw new GuardrailError('Empty guardrail inventory: "routes" lists 0 routes. Add every rendered route the migration must prove.');
  }
  if (raw.routes.length > MAX_ROUTES) {
    throw new GuardrailError(`Guardrail inventory lists ${raw.routes.length} routes, exceeding the limit of ${MAX_ROUTES}.`);
  }

  /** @type {Map<string, string>} */
  const routeMap = new Map();
  for (const rawRoute of raw.routes) {
    const trimmed = rawRoute.trim();
    if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed) || trimmed.includes('?') || trimmed.includes('#')) {
      throw new GuardrailError(`Invalid route "${rawRoute}": routes must be path strings without scheme, query, or fragment.`);
    }
    const normalized = normalizePath(trimmed);
    if (normalized.split('/').includes('..')) {
      throw new GuardrailError(`Invalid route "${rawRoute}": path traversal segments are not allowed.`);
    }
    const fetchPath = normalized === '/' ? '/' : normalized + (trimmed.endsWith('/') ? '/' : '');
    if (!routeMap.has(normalized)) routeMap.set(normalized, fetchPath);
  }
  const normalizedRoutes = [...routeMap.keys()];
  const fetchRoutes = [...routeMap.values()];

  if (!Array.isArray(raw.rules) || raw.rules.length === 0) {
    throw new GuardrailError('Empty guardrail inventory: "rules" lists 0 rules. Add at least one guardrail rule with a non-empty "source".');
  }

  const rules = raw.rules.map((entry, index) => validateRule(entry, index, normalizedRoutes));
  return {
    version: /** @type {1} */ (1),
    profile: /** @type {'emdash' | 'static' | 'static-sveltia'} */ (raw.profile),
    routes: fetchRoutes,
    normalizedRoutes,
    rules,
  };
}

/** @param {unknown} entry @param {number} index @param {string[]} inventoryRoutes */
function validateRule(entry, index, inventoryRoutes) {
  const label = `Rule #${index + 1}`;
  if (!isRecord(entry)) {
    throw new GuardrailError(`${label} must be an object.`);
  }
  if (entry.type !== undefined && entry.kind !== undefined && entry.type !== entry.kind) {
    throw new GuardrailError(`${label} specifies conflicting "type" (${String(entry.type)}) and "kind" (${String(entry.kind)}).`);
  }
  const type = entry.type ?? entry.kind;
  if (typeof type !== 'string' || !RULE_TYPES.includes(/** @type {any} */ (type))) {
    throw new GuardrailError(`${label} has unknown rule type "${String(type)}". Use one of: ${RULE_TYPES.join(', ')}.`);
  }
  const id = isNonEmptyString(entry.id) ? entry.id.trim() : `${type}#${index + 1}`;
  if (!isNonEmptyString(entry.source)) {
    throw new GuardrailError(`Rule "${id}" (${type}) is missing a non-empty "source" citation. Cite the source page, file, or owner decision.`);
  }
  if (entry.route !== undefined && entry.routes !== undefined) {
    throw new GuardrailError(`Rule "${id}" must not specify both "route" and "routes". Use one or omit both for all routes.`);
  }

  /** @type {string[] | undefined} */
  let scopeRoutes;
  if (entry.route !== undefined) {
    if (!isNonEmptyString(entry.route)) {
      throw new GuardrailError(`Rule "${id}" has an empty or non-string "route".`);
    }
    scopeRoutes = [normalizePath(entry.route)];
  } else if (entry.routes !== undefined) {
    if (!Array.isArray(entry.routes) || entry.routes.length === 0 || !entry.routes.every(isNonEmptyString)) {
      throw new GuardrailError(`Rule "${id}" ("routes") must be a non-empty array of route strings.`);
    }
    scopeRoutes = uniqueArray(entry.routes.map(normalizePath));
  }

  if (scopeRoutes) {
    const missing = scopeRoutes.filter((r) => !inventoryRoutes.includes(r));
    if (missing.length > 0) {
      throw new GuardrailError(
        `Rule "${id}" targets route(s) not listed in inventory "routes": ${missing.join(', ')}. Add them to "routes" or fix the rule.`
      );
    }
  }

  if (type === 'required-text' || type === 'forbidden-text') {
    const list = toTextList(entry.text);
    if (list.length === 0) {
      throw new GuardrailError(`Rule "${id}" (${type}) requires a non-empty "text" string or string array.`);
    }
  }
  if (type === 'editable-text' && entry.text !== undefined) {
    const list = toTextList(entry.text);
    if (list.length === 0) {
      throw new GuardrailError(`Rule "${id}" (editable-text) has invalid "text": provide a non-empty string or array of non-empty strings.`);
    }
  }
  if (type === 'required-link') {
    if (!isNonEmptyString(entry.href)) {
      throw new GuardrailError(`Rule "${id}" (required-link) requires a non-empty "href".`);
    }
    if (/^(?:javascript|data|vbscript):/i.test(entry.href.trim())) {
      throw new GuardrailError(`Rule "${id}" (required-link) has an unsupported link scheme "${entry.href}".`);
    }
  }
  if (type === 'forbidden-host') {
    if (!Array.isArray(entry.hosts) || entry.hosts.length === 0 || !entry.hosts.every(isNonEmptyString)) {
      throw new GuardrailError(`Rule "${id}" (forbidden-host) requires a non-empty "hosts" array.`);
    }
    for (const host of entry.hosts) {
      if (/[/?#\s]/.test(host.trim())) {
        throw new GuardrailError(`Rule "${id}" (forbidden-host) entry "${host}" must be a bare hostname (no scheme or path).`);
      }
    }
  }
  if (entry.allow !== undefined && (!Array.isArray(entry.allow) || !entry.allow.every(isNonEmptyString))) {
    throw new GuardrailError(`Rule "${id}" ("allow") must be an array of non-empty strings.`);
  }

  return {
    id,
    type: /** @type {typeof RULE_TYPES[number]} */ (type),
    source: entry.source.trim(),
    routes: scopeRoutes,
    text: entry.text !== undefined ? toTextList(entry.text) : undefined,
    href: isNonEmptyString(entry.href) ? entry.href.trim() : undefined,
    hosts: Array.isArray(entry.hosts) ? entry.hosts.map((h) => h.trim().toLowerCase().replace(/^\.+/, '')) : undefined,
    allow: Array.isArray(entry.allow) ? entry.allow.map((a) => a.trim()) : undefined,
  };
}

/** @param {string} filePath @param {number} maxBytes */
function readRegularTextFile(filePath, maxBytes) {
  let stat;
  try {
    stat = fs.lstatSync(filePath);
  } catch (error) {
    throw new GuardrailError(`Cannot access "${filePath}": ${errorMessage(error)}`);
  }
  if (stat.isSymbolicLink()) {
    throw new GuardrailError(`Refusing symbolic link "${filePath}". Use a regular file.`);
  }
  if (!stat.isFile()) {
    throw new GuardrailError(`Expected regular file at "${filePath}".`);
  }
  if (stat.size > maxBytes) {
    throw new GuardrailError(`File "${filePath}" (${stat.size} bytes) exceeds limit of ${maxBytes} bytes.`);
  }
  return fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, '');
}

/** @param {string} baseDir @param {string} relativePath */
function resolveWithin(baseDir, relativePath) {
  const root = path.resolve(baseDir);
  const target = path.resolve(root, relativePath);
  const rel = path.relative(root, target);
  if (rel === '' || rel.startsWith('..') || path.isAbsolute(rel)) {
    throw new GuardrailError(`Path "${relativePath}" escapes base directory "${baseDir}".`);
  }
  return target;
}

/** @param {string} filePath */
export function loadInventory(filePath) {
  if (!fs.existsSync(filePath)) {
    throw new GuardrailError(`Guardrail inventory not found at "${filePath}". Create it or pass --guardrails <file>.`);
  }
  const text = readRegularTextFile(filePath, MAX_JSON_BYTES);
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    throw new GuardrailError(`Could not parse guardrail inventory "${filePath}": ${errorMessage(error)}`);
  }
  return validateInventory(parsed);
}

/**
 * Validates a capture sidecar JSON payload `{ status, url, error }`.
 * Returns `{ ok: true, url }` or `{ ok: false, reason }`.
 * @param {unknown} metadata
 * @param {string} expectedRoute
 * @param {string} sidecarName
 */
export function validateCaptureSidecar(metadata, expectedRoute, sidecarName) {
  if (!isRecord(metadata)) {
    return { ok: false, reason: `capture rejected: ${sidecarName} must be a JSON object { status, url, error }` };
  }
  if (!Object.hasOwn(metadata, 'status') || typeof metadata.status !== 'number' || !Number.isInteger(metadata.status)) {
    return { ok: false, reason: `capture rejected: ${sidecarName} must include integer "status"` };
  }
  if (!Object.hasOwn(metadata, 'error')) {
    return { ok: false, reason: `capture rejected: ${sidecarName} must include "error" (null on success)` };
  }
  if (metadata.error !== null) {
    return { ok: false, reason: `capture rejected: ${sidecarName} recorded error: ${String(metadata.error)}` };
  }
  if (metadata.status !== 200) {
    return { ok: false, reason: `capture rejected: ${sidecarName} recorded HTTP ${metadata.status}, expected 200` };
  }
  if (!isNonEmptyString(metadata.url) || !/^https?:\/\//i.test(metadata.url)) {
    return { ok: false, reason: `capture rejected: ${sidecarName} needs an http(s) "url"` };
  }
  let finalUrl;
  try {
    finalUrl = new URL(metadata.url);
  } catch {
    return { ok: false, reason: `capture rejected: ${sidecarName} has invalid "url"` };
  }
  const actualPath = normalizePath(finalUrl.pathname);
  if (actualPath !== normalizePath(expectedRoute)) {
    return {
      ok: false,
      reason: `capture rejected: ${sidecarName} recorded URL path "${actualPath}", expected "${normalizePath(expectedRoute)}"`,
    };
  }
  return { ok: true, url: finalUrl.href };
}

/**
 * Reads pre-rendered HTML captures and their required `.html.json` sidecars from `capturesDir`.
 * Also reads any linked `<link rel="stylesheet">` CSS files locally inside `capturesDir`.
 * @param {string[]} routes
 * @param {string} capturesDir
 * @param {{ maxBytes?: number }} [options]
 */
export function readCaptures(routes, capturesDir, options = {}) {
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES;
  let dirStat;
  try {
    dirStat = fs.statSync(capturesDir);
  } catch (error) {
    throw new GuardrailError(`Captures directory "${capturesDir}" is not accessible: ${errorMessage(error)}`);
  }
  if (!dirStat.isDirectory()) {
    throw new GuardrailError(`Captures path "${capturesDir}" is not a directory.`);
  }

  return routes.map((route) => {
    const normalizedRoute = normalizePath(route);
    const name = captureFileName(normalizedRoute);
    const sidecarName = `${name}.json`;
    let htmlFile;
    let sidecarFile;
    try {
      htmlFile = resolveWithin(capturesDir, name);
      sidecarFile = resolveWithin(capturesDir, sidecarName);
    } catch (error) {
      return buildObservation(normalizedRoute, errorMessage(error), null);
    }

    if (!fs.existsSync(sidecarFile)) {
      return buildObservation(normalizedRoute, `missing sidecar "${sidecarName}" (capture route with its { status, url, error } sidecar)`, null);
    }
    let metadata;
    try {
      metadata = JSON.parse(readRegularTextFile(sidecarFile, MAX_JSON_BYTES));
    } catch (error) {
      return buildObservation(normalizedRoute, `invalid sidecar "${sidecarName}": ${errorMessage(error)}`, null);
    }
    const sidecarCheck = validateCaptureSidecar(metadata, normalizedRoute, sidecarName);
    if (!sidecarCheck.ok) {
      return buildObservation(normalizedRoute, sidecarCheck.reason, null);
    }

    if (!fs.existsSync(htmlFile)) {
      return buildObservation(normalizedRoute, `missing capture HTML "${name}"`, null);
    }
    let html;
    try {
      html = readRegularTextFile(htmlFile, maxBytes);
    } catch (error) {
      return buildObservation(normalizedRoute, `unreadable capture "${name}": ${errorMessage(error)}`, null);
    }

    const tempObs = buildObservation(normalizedRoute, `capture ${name}`, html, sidecarCheck.url);
    const styleSheets = readCaptureStylesheets(html, tempObs.baseUrl, sidecarCheck.url, capturesDir, maxBytes);
    return { ...tempObs, styleSheets };
  });
}

/** @param {string} html @param {string} baseUrl @param {string} documentUrl @param {string} capturesDir @param {number} maxBytes */
function readCaptureStylesheets(html, baseUrl, documentUrl, capturesDir, maxBytes) {
  const urls = extractStylesheetUrls(html, baseUrl).slice(0, MAX_STYLESHEETS_PER_ROUTE);
  const docOrigin = new URL(documentUrl).origin;
  return urls.map((url) => {
    try {
      const parsed = new URL(url);
      if (parsed.origin !== docOrigin) {
        return { url, css: null, error: 'external stylesheet cannot be read offline in --captures mode; use --base-url or capture locally' };
      }
      const rel = normalizePath(parsed.pathname).replace(/^\//, '');
      if (!rel) return { url, css: null, error: 'stylesheet path is empty' };
      const file = resolveWithin(capturesDir, rel);
      if (!fs.existsSync(file)) {
        return { url, css: null, error: `missing stylesheet file "${rel}" in captures directory` };
      }
      const css = readRegularTextFile(file, maxBytes);
      return { url, css, error: null };
    } catch (error) {
      return { url, css: null, error: errorMessage(error) };
    }
  });
}

/** @param {Response} response @param {number} maxBytes */
async function readBoundedText(response, maxBytes) {
  const contentLength = response.headers.get('content-length');
  if (contentLength && /^\d+$/.test(contentLength) && Number(contentLength) > maxBytes) {
    await response.body?.cancel();
    throw new GuardrailError(`response content-length ${contentLength} exceeds ${maxBytes} bytes`);
  }
  if (!response.body) return '';
  const reader = response.body.getReader();
  const chunks = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new GuardrailError(`response exceeds ${maxBytes} bytes`);
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString('utf8');
}

/**
 * Fetches inventoried routes over HTTP using `redirect: 'manual'` so unexpected
 * redirects fail immediately, plus linked `<link rel="stylesheet">` CSS.
 * @param {string[]} routes
 * @param {string} baseUrl
 * @param {{ timeoutMs?: number, maxBytes?: number }} [options]
 */
export async function fetchObservations(routes, baseUrl, options = {}) {
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES;
  const base = baseUrl.replace(/\/+$/, '');

  return Promise.all(
    routes.map(async (route) => {
      const requestUrl = `${base}${route}`;
      const normalizedRoute = normalizePath(route);
      try {
        const response = await fetch(requestUrl, {
          redirect: 'manual',
          signal: AbortSignal.timeout(timeoutMs),
        });
        if (response.status >= 300 && response.status < 400) {
          const location = response.headers.get('location');
          await response.body?.cancel();
          return buildObservation(
            normalizedRoute,
            `unexpected redirect (HTTP ${response.status}${location ? ` -> ${location}` : ''}) from ${requestUrl}; preserve route surface without redirecting`,
            null,
            requestUrl
          );
        }
        if (response.status !== 200) {
          await response.body?.cancel();
          return buildObservation(normalizedRoute, `HTTP ${response.status} from ${requestUrl}`, null, requestUrl);
        }
        const html = await readBoundedText(response, maxBytes);
        const obs = buildObservation(normalizedRoute, `HTTP 200 from ${requestUrl}`, html, response.url || requestUrl);
        const styleSheets = await fetchStylesheets(html, obs.baseUrl, { timeoutMs, maxBytes });
        return { ...obs, styleSheets };
      } catch (error) {
        return buildObservation(normalizedRoute, `request failed for ${requestUrl}: ${errorMessage(error)}`, null, requestUrl);
      }
    })
  );
}

/** @param {string} html @param {string} baseUrl @param {{ timeoutMs: number, maxBytes: number }} options */
async function fetchStylesheets(html, baseUrl, { timeoutMs, maxBytes }) {
  const urls = extractStylesheetUrls(html, baseUrl).slice(0, MAX_STYLESHEETS_PER_ROUTE);
  return Promise.all(
    urls.map(async (url) => {
      try {
        const response = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(timeoutMs) });
        if (!response.ok) {
          await response.body?.cancel();
          return { url, css: null, error: `HTTP ${response.status}` };
        }
        const css = await readBoundedText(response, maxBytes);
        return { url, css, error: null };
      } catch (error) {
        return { url, css: null, error: errorMessage(error) };
      }
    })
  );
}

/**
 * Builds a normalized route observation from raw HTML.
 * @param {string} route
 * @param {string} sourceLabel
 * @param {string | null} html
 * @param {string} [url]
 * @param {{ url: string, css: string | null, error?: string | null }[] | null} [styleSheets]
 */
export function buildObservation(route, sourceLabel, html, url = '', styleSheets = null) {
  const normalizedRoute = normalizePath(route);
  if (html === null) {
    return {
      route: normalizedRoute,
      source: sourceLabel,
      url,
      baseUrl: url,
      styleSheets,
      html: null,
      text: '',
      links: /** @type {string[]} */ ([]),
      passed: false,
      reason: sourceLabel,
    };
  }
  const text = visibleText(html);
  const links = extractLinks(html);
  const baseUrl = extractBaseHref(html, url) ?? url;
  if (text.length === 0) {
    return {
      route: normalizedRoute,
      source: sourceLabel,
      url,
      baseUrl,
      styleSheets,
      html,
      text,
      links,
      passed: false,
      reason: 'rendered HTML has no visible text (capture hydrated HTML or verify template output)',
    };
  }
  return {
    route: normalizedRoute,
    source: sourceLabel,
    url,
    baseUrl,
    styleSheets,
    html,
    text,
    links,
    passed: true,
    reason: `${text.length} visible characters, ${links.length} links`,
  };
}

/** @param {string} html */
export function visibleText(html) {
  const stripped = html
    .replace(/<(script|style|noscript|template)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ');
  const attributeText = [
    ...stripped.matchAll(/\b(?:alt|title|aria-label|placeholder|content)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi),
  ].map((match) => match[1] ?? match[2] ?? '');
  const bodyText = stripped.replace(/<[^>]+>/g, ' ');
  return decodeEntities([bodyText, ...attributeText].join(' '))
    .replace(/\s+/g, ' ')
    .trim();
}

/** @param {string} html */
export function extractLinks(html) {
  const cleaned = html
    .replace(/<(script|style|noscript|template)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ');
  /** @type {string[]} */
  const hrefs = [];
  for (const [tag] of cleaned.matchAll(/<a\b(?:"[^"]*"|'[^']*'|[^>"'])*>/gi)) {
    const match = tag.match(/(?:^|\s)href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/i);
    if (!match) continue;
    const href = decodeEntities(match[1] ?? match[2] ?? match[3] ?? '').trim();
    if (href.length > 0) hrefs.push(href);
  }
  return hrefs;
}

/** @param {string} html @param {string} baseUrl */
export function extractStylesheetUrls(html, baseUrl) {
  const cleaned = html
    .replace(/<(script|style|noscript|template)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ');
  /** @type {string[]} */
  const urls = [];
  for (const [tag] of cleaned.matchAll(/<link\b(?:"[^"]*"|'[^']*'|[^>"'])*>/gi)) {
    if (!/\srel\s*=\s*(?:"[^"]*\bstylesheet\b[^"]*"|'[^']*\bstylesheet\b[^']*'|stylesheet\b)/i.test(tag)) continue;
    const hrefMatch = tag.match(/\shref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/i);
    if (!hrefMatch) continue;
    const rawHref = decodeEntities(hrefMatch[1] ?? hrefMatch[2] ?? hrefMatch[3] ?? '').trim();
    if (!rawHref) continue;
    try {
      urls.push(new URL(rawHref, baseUrl || 'http://localhost/').href);
    } catch {
      urls.push(rawHref);
    }
  }
  return uniqueArray(urls);
}

/** @param {string} html @param {string} documentUrl */
function extractBaseHref(html, documentUrl) {
  const cleaned = html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(script|style|template)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ');
  const match = cleaned.match(/<base\b[^>]*\s+href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/i);
  if (!match) return null;
  const raw = decodeEntities(match[1] ?? match[2] ?? match[3] ?? '').trim();
  if (!raw) return null;
  try {
    return new URL(raw, documentUrl || 'http://localhost/').href;
  } catch {
    return null;
  }
}

/**
 * Strips opening `<a ...>` tags so outbound plain links do not trigger forbidden-host,
 * while nested `<img src="...">` or other resource tags remain visible for scanning.
 * @param {string} html
 */
export function stripAnchorOpenTags(html) {
  return html.replace(/<a\b(?:"[^"]*"|'[^']*'|[^>"'])*>/gi, ' ');
}

/**
 * Finds the index of `phrase` in `text` on Unicode word boundaries (`[\p{L}\p{N}_]`),
 * so e.g. `"NaN"` matches `"Revenue: NaN."` but not `"financial"`.
 * @param {string} text
 * @param {string} phrase
 */
export function findWholeWord(text, phrase) {
  const haystack = text.toLowerCase();
  const needle = phrase.toLowerCase();
  if (!needle) return -1;
  const startsWord = WORD_CHAR.test(needle[0] ?? '');
  const endsWord = WORD_CHAR.test(needle[needle.length - 1] ?? '');
  for (let at = haystack.indexOf(needle); at >= 0; at = haystack.indexOf(needle, at + 1)) {
    const before = haystack[at - 1] ?? '';
    const after = haystack[at + needle.length] ?? '';
    if ((!startsWord || !WORD_CHAR.test(before)) && (!endsWord || !WORD_CHAR.test(after))) {
      return at;
    }
  }
  return -1;
}

/**
 * Walks rendered HTML outside hidden/script/style elements to collect text inside
 * `data-emdash-ref` elements and any untagged visible text nodes.
 * @param {string} html
 */
export function extractEditableText(html) {
  const cleaned = html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<[!?][^>]*>/g, ' ')
    .replace(/<(script|style|noscript|template|head)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ');

  /** @type {{ tag: string, editable: boolean, hidden: boolean, rootId: number | null }[]} */
  const stack = [];
  /** @type {string[][]} */
  const blocks = [];
  /** @type {string[]} */
  const typedNodes = [];
  let marked = false;
  let editableNodeCount = 0;

  for (const match of cleaned.matchAll(/<(\/?)([a-zA-Z][\w:-]*)((?:"[^"]*"|'[^']*'|[^>"'])*)>|([^<]+)/g)) {
    const [, closing, rawTag, attributes = '', text] = match;
    const parent = stack.at(-1);

    if (text !== undefined) {
      const value = normalizeText(decodeEntities(text));
      if (!value || parent?.hidden) continue;
      if (parent?.editable && parent.rootId !== null) {
        blocks[parent.rootId].push(value);
        if ((value.match(/\p{L}/gu) ?? []).length >= 2) editableNodeCount += 1;
      } else if ((value.match(/\p{L}/gu) ?? []).length >= 2) {
        typedNodes.push(value);
      }
      continue;
    }

    const tag = rawTag.toLowerCase();
    if (closing) {
      const idx = stack.map((entry) => entry.tag).lastIndexOf(tag);
      if (idx !== -1) stack.length = idx;
      continue;
    }

    const bareAttrs = attributes.replace(/=\s*(?:"[^"]*"|'[^']*')/g, '');
    const hasRef = /(?:^|\s)data-emdash-ref\b/i.test(bareAttrs);
    if (hasRef) marked = true;

    if (VOID_ELEMENTS.has(tag) || attributes.trim().endsWith('/')) continue;

    const editable = Boolean(parent?.editable) || hasRef;
    let rootId = parent?.rootId ?? null;
    if (hasRef && !parent?.editable) {
      rootId = blocks.length;
      blocks.push([]);
    }
    const hidden =
      Boolean(parent?.hidden) ||
      /(?:^|\s)hidden\b/i.test(bareAttrs) ||
      /\saria-hidden\s*=\s*(?:"true"|'true'|true\b)/i.test(attributes) ||
      /\sclass\s*=\s*(?:"[^"]*\b(?:sr-only|visually-hidden)\b[^"]*"|'[^']*\b(?:sr-only|visually-hidden)\b[^']*')/i.test(attributes);

    stack.push({ tag, editable, hidden, rootId });
  }

  return {
    marked,
    editableBlocks: blocks.map((parts) => normalizeText(parts.join(' '))).filter(Boolean),
    editableNodeCount,
    typedNodes,
  };
}

/**
 * Evaluates all rules in `inventory` against `observations`.
 * @param {ReturnType<typeof validateInventory>} inventory
 * @param {ReturnType<typeof buildObservation>[]} observations
 * @param {{ resolveLink?: (targetPath: string, fullUrl: string) => Promise<{ ok: boolean, status?: number, reason?: string }> | { ok: boolean, status?: number, reason?: string } }} [context]
 */
export async function evaluateGuardrails(inventory, observations, context = {}) {
  const rendered = observations.filter((item) => item.passed);
  const results = [];

  for (const rule of inventory.rules) {
    const scope = rule.routes?.length ? rule.routes : inventory.normalizedRoutes;
    const routeLabel = rule.routes?.length ? scope.join(',') : '*';

    if (rule.type === 'editable-text' && inventory.profile !== 'emdash') {
      results.push({
        id: rule.id,
        type: rule.type,
        route: routeLabel,
        routes: scope,
        source: rule.source,
        status: /** @type {'skipped'} */ ('skipped'),
        passed: true,
        observed: 0,
        failures: [],
        detail: `skipped: profile "${inventory.profile}" is static (data-emdash-ref applies only to emdash)`,
      });
      continue;
    }

    const observed = rendered.filter((item) => scope.includes(item.route));
    if (observed.length === 0) {
      const msg = `vacuous: evaluated against 0 rendered routes (scope: ${scope.join(', ')}; fix route errors above first)`;
      results.push(makeResult(rule, routeLabel, scope, false, 0, [msg], msg));
      continue;
    }

    if (rule.type === 'required-text') {
      results.push(evalRequiredText(rule, routeLabel, scope, observed));
    } else if (rule.type === 'forbidden-text') {
      results.push(evalForbiddenText(rule, routeLabel, scope, observed));
    } else if (rule.type === 'required-link') {
      results.push(evalRequiredLink(rule, routeLabel, scope, observed));
    } else if (rule.type === 'links-resolve') {
      results.push(await evalLinksResolve(rule, routeLabel, scope, observed, observations, context.resolveLink));
    } else if (rule.type === 'forbidden-host') {
      results.push(evalForbiddenHost(rule, routeLabel, scope, observed));
    } else if (rule.type === 'editable-text') {
      results.push(evalEditableText(rule, routeLabel, scope, observed));
    }
  }

  return results;
}

function evalRequiredText(rule, routeLabel, scope, observed) {
  /** @type {string[]} */
  const failures = [];
  for (const item of observed) {
    const haystack = item.text.toLowerCase();
    for (const phrase of rule.text ?? []) {
      if (!haystack.includes(phrase.toLowerCase())) {
        failures.push(`"${phrase}" missing on ${item.route} (render it in page copy or readable attributes)`);
      }
    }
  }
  const detail = failures.length === 0
    ? `verified ${rule.text?.length ?? 0} required text item(s) across ${observed.length} route(s)`
    : failures.join('; ');
  return makeResult(rule, routeLabel, scope, failures.length === 0, observed.length, failures, detail);
}

function evalForbiddenText(rule, routeLabel, scope, observed) {
  /** @type {string[]} */
  const failures = [];
  for (const item of observed) {
    for (const phrase of rule.text ?? []) {
      const index = findWholeWord(item.text, phrase);
      if (index >= 0) {
        const start = Math.max(0, index - 30);
        const end = Math.min(item.text.length, index + phrase.length + 30);
        const excerpt = `${start > 0 ? '...' : ''}${item.text.slice(start, end)}${end < item.text.length ? '...' : ''}`;
        failures.push(`"${phrase}" found on ${item.route}: "${excerpt}" (remove or replace forbidden text)`);
      }
    }
  }
  const detail = failures.length === 0
    ? `no forbidden phrases on ${observed.length} route(s)`
    : failures.join('; ');
  return makeResult(rule, routeLabel, scope, failures.length === 0, observed.length, failures, detail);
}

function evalRequiredLink(rule, routeLabel, scope, observed) {
  const failures = [];
  for (const item of observed) {
    const target = linkTarget(rule.href ?? '', item.baseUrl || 'http://localhost/', item.url || 'http://localhost/', false);
    const matched = Boolean(
      target &&
      item.links.some((href) => linkTarget(href, item.baseUrl || 'http://localhost/', item.url || 'http://localhost/', false) === target)
    );
    if (!matched) {
      failures.push(`no <a href="${rule.href}"> rendered on ${item.route} (${item.links.length} links checked; add the required link)`);
    }
  }
  const detail = failures.length === 0
    ? `<a href="${rule.href}"> present on ${observed.length} route(s)`
    : failures.join('; ');
  return makeResult(rule, routeLabel, scope, failures.length === 0, observed.length, failures, detail);
}

async function evalLinksResolve(rule, routeLabel, scope, observed, allObservations, resolveLink) {
  const allow = (rule.allow ?? []).map(normalizePath);
  /** @type {Map<string, { target: string, fullUrl: string, refs: { route: string, href: string }[] }>} */
  const targets = new Map();
  let totalInternal = 0;

  for (const item of observed) {
    const base = item.baseUrl || 'http://localhost/';
    const doc = item.url || 'http://localhost/';
    for (const href of item.links) {
      const resolved = resolveInternalTarget(href, base, doc);
      if (!resolved) continue;
      totalInternal += 1;
      const existing = targets.get(resolved.target);
      if (existing) existing.refs.push({ route: item.route, href });
      else targets.set(resolved.target, { target: resolved.target, fullUrl: resolved.fullUrl, refs: [{ route: item.route, href }] });
    }
  }

  if (totalInternal === 0) {
    const msg = `vacuous: 0 internal <a href> links collected across ${observed.length} route(s); verify navigation rendered`;
    return makeResult(rule, routeLabel, scope, false, observed.length, [msg], msg);
  }

  if (targets.size > MAX_LINKS_CHECKED) {
    const msg = `${targets.size} unique internal targets exceed the bound of ${MAX_LINKS_CHECKED}; split routes or narrow scope`;
    return makeResult(rule, routeLabel, scope, false, observed.length, [msg], msg);
  }

  /** @type {string[]} */
  const failures = [];
  const obsByRoute = new Map(allObservations.map((obs) => [obs.route, obs]));

  for (const entry of targets.values()) {
    const sample = entry.refs[0];
    if (allow.some((prefix) => entry.target === prefix || entry.target.startsWith(`${prefix}/`))) {
      // Allowed prefix still fails if we actually observed a 4xx/5xx or error on that route.
      const obs = obsByRoute.get(entry.target);
      if (obs && !obs.passed) {
        failures.push(`${sample.href} on ${sample.route} failed (${obs.reason})`);
      }
      continue;
    }

    if (resolveLink) {
      const check = await resolveLink(entry.target, entry.fullUrl);
      if (!check.ok) {
        failures.push(`${sample.href} on ${sample.route} failed to resolve (${check.reason ?? `HTTP ${check.status ?? 'error'}`})`);
      }
    } else {
      const obs = obsByRoute.get(entry.target);
      if (!obs) {
        failures.push(`${sample.href} on ${sample.route} is not in observed routes (add to inventory or pass --base-url)`);
      } else if (!obs.passed) {
        failures.push(`${sample.href} on ${sample.route} failed (${obs.reason})`);
      }
    }
  }

  const detail = failures.length === 0
    ? `${totalInternal} internal link(s) across ${targets.size} target(s) resolved non-4xx/5xx`
    : failures.join('; ');
  return makeResult(rule, routeLabel, scope, failures.length === 0, observed.length, failures, detail);
}

function evalForbiddenHost(rule, routeLabel, scope, observed) {
  const hosts = rule.hosts ?? [];
  /** @type {string[]} */
  const failures = [];
  let stylesheetsRead = 0;

  for (const item of observed) {
    const sheets = item.styleSheets ?? [];
    for (const sheet of sheets) {
      if (sheet.css === null) {
        failures.push(`stylesheet ${sheet.url} on ${item.route} unreadable (${sheet.error ?? 'fetch/read failed'})`);
      } else {
        stylesheetsRead += 1;
      }
    }

    const htmlWithoutAnchors = stripAnchorOpenTags(item.html ?? '');
    const corpus = [htmlWithoutAnchors, ...sheets.map((sheet) => sheet.css ?? '')].join('\n');
    for (const url of uniqueArray(extractUrlsFromText(corpus))) {
      const host = url.replace(/^(?:https?:)?\/\//i, '').split(/[/:?#]/)[0].toLowerCase();
      const matched = hosts.find((entry) => host === entry || host.endsWith(`.${entry}`));
      if (matched) {
        failures.push(`${url} on ${item.route} references forbidden host "${matched}" (migrate asset locally)`);
      }
    }
  }

  const detail = failures.length === 0
    ? `0 forbidden host references (${stylesheetsRead} stylesheet(s) scanned)`
    : failures.join('; ');
  return makeResult(rule, routeLabel, scope, failures.length === 0, observed.length, failures, detail);
}

function evalEditableText(rule, routeLabel, scope, observed) {
  /** @type {string[]} */
  const failures = [];
  let matchedCount = 0;
  let editableNodeTotal = 0;

  for (const item of observed) {
    const parsed = extractEditableText(item.html ?? '');
    editableNodeTotal += parsed.editableNodeCount;

    if (!parsed.marked) {
      failures.push(`no data-emdash-ref elements found on ${item.route} (bind content with EmDash edit proxies or RichText)`);
      continue;
    }

    if (rule.text && rule.text.length > 0) {
      const lowerBlocks = parsed.editableBlocks.map((b) => b.toLowerCase());
      const lowerVisible = item.text.toLowerCase();
      for (const phrase of rule.text) {
        const needle = phrase.toLowerCase();
        if (lowerBlocks.some((block) => block.includes(needle))) {
          matchedCount += 1;
        } else if (lowerVisible.includes(needle)) {
          failures.push(`"${phrase}" on ${item.route} is rendered outside any data-emdash-ref element (wrap with an EmDash edit proxy)`);
        } else {
          failures.push(`"${phrase}" missing on ${item.route} (expected inside a data-emdash-ref element)`);
        }
      }
    } else {
      const allow = new Set((rule.allow ?? []).map(normalizeText));
      for (const text of uniqueArray(parsed.typedNodes)) {
        if (!allow.has(normalizeText(text))) {
          failures.push(`"${text}" on ${item.route} is not inside a data-emdash-ref element (move to CMS or add to allow)`);
        }
      }
    }
  }

  const detail = failures.length === 0
    ? rule.text?.length
      ? `${matchedCount} editable text match(es) inside data-emdash-ref across ${observed.length} route(s)`
      : `${editableNodeTotal} editable text node(s) verified across ${observed.length} route(s)`
    : failures.join('; ');
  return makeResult(rule, routeLabel, scope, failures.length === 0, observed.length, failures, detail);
}

/** @param {string} href @param {string} baseUrl @param {string} documentUrl */
function resolveInternalTarget(href, baseUrl, documentUrl) {
  try {
    const parsed = new URL(href, baseUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    if (parsed.origin !== new URL(documentUrl).origin) return null;
    return { target: normalizePath(parsed.pathname), fullUrl: parsed.href };
  } catch {
    return null;
  }
}

/** @param {string} href @param {string} baseUrl @param {string} documentUrl @param {boolean} internalOnly */
export function linkTarget(href, baseUrl, documentUrl, internalOnly = true) {
  const trimmed = href.trim();
  if (!trimmed || /^(?:javascript|data|vbscript):/i.test(trimmed)) return null;
  if (!internalOnly && /^(?:mailto|tel):/i.test(trimmed)) return trimmed.toLowerCase();
  try {
    const parsed = new URL(trimmed, baseUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    if (parsed.origin !== new URL(documentUrl).origin) {
      return internalOnly ? null : `${parsed.origin}${normalizePath(parsed.pathname)}`;
    }
    return normalizePath(parsed.pathname);
  } catch {
    return null;
  }
}

/** @param {string} text */
export function extractUrlsFromText(text) {
  const matches = [
    ...text.matchAll(
      /(?:https?:\\?\/\\?\/[a-z0-9.-]+(?::\d+)?|\\?\/\\?\/[a-z0-9-]+(?:\.[a-z0-9-]+)+(?::\d+)?)(?:\\?\/[^\s"'<>()\\;,]*)*/gi
    ),
  ];
  return matches.map(([raw]) => raw.replaceAll('\\/', '/').replace(/\\+$/, ''));
}

/**
 * Creates a link resolver for `--base-url` mode that verifies every unique internal
 * `<a href>` resolves non-4xx/5xx over HTTP, bounded by timeout and redirect hop limit.
 * @param {ReturnType<typeof buildObservation>[]} observations
 * @param {{ timeoutMs?: number }} [options]
 */
export function createHttpLinkResolver(observations, options = {}) {
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const obsByRoute = new Map(observations.map((obs) => [obs.route, obs]));
  /** @type {Map<string, Promise<{ ok: boolean, status?: number, reason?: string }>>} */
  const cache = new Map();

  return (targetPath, fullUrl) => {
    const obs = obsByRoute.get(targetPath);
    if (obs) {
      return Promise.resolve(obs.passed ? { ok: true, status: 200 } : { ok: false, reason: obs.reason });
    }
    const existing = cache.get(fullUrl);
    if (existing) return existing;

    const pending = (async () => {
      let currentUrl = fullUrl;
      const origin = new URL(fullUrl).origin;
      for (let hop = 0; hop <= MAX_REDIRECT_HOPS; hop += 1) {
        try {
          const response = await fetch(currentUrl, { redirect: 'manual', signal: AbortSignal.timeout(timeoutMs) });
          await response.body?.cancel();
          if (response.status >= 300 && response.status < 400) {
            const location = response.headers.get('location');
            if (!location) return { ok: false, status: response.status, reason: `HTTP ${response.status} redirect missing Location` };
            const nextUrl = new URL(location, currentUrl);
            if (nextUrl.origin !== origin) return { ok: true, status: response.status };
            currentUrl = nextUrl.href;
            continue;
          }
          if (response.status >= 400) {
            return { ok: false, status: response.status, reason: `HTTP ${response.status}` };
          }
          return { ok: true, status: response.status };
        } catch (error) {
          return { ok: false, reason: errorMessage(error) };
        }
      }
      return { ok: false, reason: `exceeded ${MAX_REDIRECT_HOPS} redirect hops` };
    })();

    cache.set(fullUrl, pending);
    return pending;
  };
}

/**
 * Creates a link resolver for `--captures` mode that validates target HTML + sidecar files.
 * @param {ReturnType<typeof buildObservation>[]} observations
 * @param {string} capturesDir
 */
export function createCaptureLinkResolver(observations, capturesDir) {
  const obsByRoute = new Map(observations.map((obs) => [obs.route, obs]));
  return (targetPath) => {
    const obs = obsByRoute.get(targetPath);
    if (obs) {
      return obs.passed ? { ok: true, status: 200 } : { ok: false, reason: obs.reason };
    }
    const name = captureFileName(targetPath);
    const sidecarName = `${name}.json`;
    let htmlFile;
    let sidecarFile;
    try {
      htmlFile = resolveWithin(capturesDir, name);
      sidecarFile = resolveWithin(capturesDir, sidecarName);
    } catch (error) {
      return { ok: false, reason: errorMessage(error) };
    }
    if (!fs.existsSync(sidecarFile) || !fs.existsSync(htmlFile)) {
      return { ok: false, reason: `missing capture "${name}" / "${sidecarName}" in captures directory` };
    }
    try {
      const metadata = JSON.parse(readRegularTextFile(sidecarFile, MAX_JSON_BYTES));
      const check = validateCaptureSidecar(metadata, targetPath, sidecarName);
      if (!check.ok) return { ok: false, reason: check.reason };
      return { ok: true, status: 200 };
    } catch (error) {
      return { ok: false, reason: errorMessage(error) };
    }
  };
}

/**
 * Formats the plain-text `## Guardrails` report block suitable for direct inclusion
 * in a migration report, with strictly one line per rule.
 */
export function formatGuardrailsReport({ inventoryPath, inventory, observationSource, observations, results, passed }) {
  const passedCount = results.filter((r) => r.status === 'passed').length;
  const failedCount = results.filter((r) => r.status === 'failed').length;
  const skippedCount = results.filter((r) => r.status === 'skipped').length;

  const lines = [
    '## Guardrails',
    '',
    `- Inventory: ${inventoryPath} (profile: ${inventory.profile}, ${inventory.normalizedRoutes.length} routes, ${inventory.rules.length} rules)`,
    `- Observations: ${observationSource}`,
    '',
    '### Rendered routes',
    '',
    ...observations.map((item) => `- ${item.passed ? 'passed' : 'failed'} | ${item.route} | ${item.reason}`),
    '',
    '### Rules',
    '',
    ...results.map((item) => `- ${item.status} | ${item.type} | route: ${item.route} | source: ${item.source} | ${item.detail}`),
    '',
    `Result: ${passed ? 'passed' : 'failed'} (${passedCount} passed, ${failedCount} failed, ${skippedCount} skipped)`,
    '',
  ];
  return lines.join('\n');
}

/**
 * Runs the complete guardrail verification flow for CLI or programmatic callers.
 */
export async function runGuardrails(options) {
  const inventory = loadInventory(options.guardrails);
  const observations = options.baseUrl
    ? await fetchObservations(inventory.routes, options.baseUrl, { timeoutMs: options.timeoutMs, maxBytes: options.maxBytes })
    : readCaptures(inventory.routes, options.captures, { maxBytes: options.maxBytes });

  const resolveLink = options.baseUrl
    ? createHttpLinkResolver(observations, { timeoutMs: options.timeoutMs })
    : createCaptureLinkResolver(observations, options.captures);

  const results = await evaluateGuardrails(inventory, observations, { resolveLink });
  const passed = observations.every((obs) => obs.passed) && results.every((res) => res.passed);
  const observationSource = options.baseUrl ?? `captures:${options.captures}`;
  const inventoryPath = options.guardrails;

  const json = {
    version: inventory.version,
    profile: inventory.profile,
    inventory: inventoryPath,
    source: observationSource,
    passed,
    summary: {
      routes: observations.length,
      routesPassed: observations.filter((o) => o.passed).length,
      routesFailed: observations.filter((o) => !o.passed).length,
      rules: results.length,
      passed: results.filter((r) => r.status === 'passed').length,
      failed: results.filter((r) => r.status === 'failed').length,
      skipped: results.filter((r) => r.status === 'skipped').length,
    },
    observations: observations.map(({ route, url, passed: obsPassed, reason }) => ({
      route,
      url,
      status: obsPassed ? 'passed' : 'failed',
      reason,
    })),
    results,
  };

  const text = formatGuardrailsReport({
    inventoryPath,
    inventory,
    observationSource,
    observations,
    results,
    passed,
  });

  return { passed, text, json };
}

function makeResult(rule, routeLabel, scope, passed, observed, failures, detail) {
  return {
    id: rule.id,
    type: rule.type,
    route: routeLabel,
    routes: scope,
    source: rule.source,
    status: /** @type {'passed' | 'failed'} */ (passed ? 'passed' : 'failed'),
    passed,
    observed,
    failures,
    detail: normalizeText(detail),
  };
}

/** @param {string} value */
function decodeEntities(value) {
  return value
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(Number.parseInt(code, 16)))
    .replace(
      /&(amp|lt|gt|quot|apos|nbsp);/gi,
      (_, name) => ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' })[name.toLowerCase()] ?? _
    );
}

/** @param {unknown} value @returns {string[]} */
function toTextList(value) {
  const list = Array.isArray(value) ? value : value === undefined || value === null ? [] : [value];
  return list.every(isNonEmptyString) ? list.map((item) => item.trim()) : [];
}

/** @param {string} value */
function normalizeText(value) {
  return value.replace(/\s+/g, ' ').trim();
}

/** @template T @param {T[]} items */
function uniqueArray(items) {
  return [...new Set(items)];
}

/** @param {unknown} value @returns {value is string} */
function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

/** @param {unknown} value @returns {value is Record<string, unknown>} */
function isRecord(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** @param {unknown} error */
function errorMessage(error) {
  return error instanceof Error ? error.message : String(error);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  let jsonMode = false;
  try {
    const options = parseArgs(process.argv.slice(2));
    jsonMode = options.json;
    if (options.help) {
      console.log(USAGE);
    } else {
      const { passed, text, json } = await runGuardrails(options);
      const rendered = options.json ? `${JSON.stringify(json, null, 2)}\n` : text;
      if (options.output) {
        fs.mkdirSync(path.dirname(path.resolve(options.output)), { recursive: true });
        fs.writeFileSync(options.output, rendered, 'utf8');
      }
      process.stdout.write(rendered);
      if (!passed) process.exitCode = 1;
    }
  } catch (error) {
    const exitCode = error instanceof UsageError ? 2 : 1;
    const message = errorMessage(error);
    if (jsonMode) {
      console.error(JSON.stringify({ passed: false, error: message }));
    } else {
      console.error(message);
    }
    process.exitCode = exitCode;
  }
}
