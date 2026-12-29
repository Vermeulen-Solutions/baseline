#!/usr/bin/env node
// Apply reviewed admin metadata to an EmDash site: field widgets, labels and select options, and
// collection admin settings such as listColumns and quickCreate. It never adds or removes fields,
// collections or content, and it never drops a select option. See docs/editor-experience.md.
//
//   npm run cms:admin-metadata -- --base http://127.0.0.1:4321 --plan audit/editor-metadata.json
//   npm run cms:admin-metadata -- --base https://example.org --plan audit/editor-metadata.json --apply
//
// Without --apply it prints every change as before → after and writes nothing. With --apply it
// writes each change and reads it back. Sign-in: the dev bypass on a loopback dev server, otherwise
// EMDASH_TOKEN or the EmDash CLI token stored for that origin (~/.config/emdash/auth.json).
//
// Plan file:
// {
//   "emdashVersion": "1.8.0",                       // optional: refuse other versions
//   "fields": [{ "collection": "events", "field": "day", "widget": "site-editor-ui:choice",
//                "label": "Day", "options": ["Monday", "Tuesday"] }],
//   "collections": [{ "collection": "messages", "admin": { "listColumns": ["submitted_at"], "quickCreate": false } }]
// }
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const LOOPBACK_HOSTS = ['127.0.0.1', '[::1]', 'localhost'];
const LOOPBACK_CONNECT_ERROR_CODES = new Set([
  'ECONNREFUSED',
  'EADDRNOTAVAIL',
  'EAFNOSUPPORT',
  'ENETUNREACH',
  'EHOSTUNREACH',
  'ENOTFOUND',
]);
const isLoopback = origin => {
  const host = new URL(origin).hostname.toLowerCase();
  return LOOPBACK_HOSTS.includes(host) || host === '::1';
};
const normalizeWidget = value => (value === undefined || value === null || value === '' ? null : value);

export function loopbackOrigins(origin) {
  const parsed = new URL(origin);
  if (!isLoopback(origin)) return [parsed.origin];
  const portSuffix = parsed.port ? `:${parsed.port}` : '';
  const candidates = [parsed.origin];
  for (const host of LOOPBACK_HOSTS) {
    const candidate = `${parsed.protocol}//${host}${portSuffix}`;
    if (!candidates.includes(candidate)) candidates.push(candidate);
  }
  return candidates;
}

export function isLoopbackConnectError(error) {
  if (!error || typeof error !== 'object') return false;
  const cause = error.cause;
  if (
    (typeof error.code === 'string' && LOOPBACK_CONNECT_ERROR_CODES.has(error.code))
    || (typeof cause?.code === 'string' && LOOPBACK_CONNECT_ERROR_CODES.has(cause.code))
  ) {
    return true;
  }
  if (
    Array.isArray(cause?.errors)
    && cause.errors.length > 0
    && cause.errors.every(item => typeof item?.code === 'string' && LOOPBACK_CONNECT_ERROR_CODES.has(item.code))
  ) {
    return true;
  }
  return /\b(ECONNREFUSED|EADDRNOTAVAIL|EAFNOSUPPORT|ENETUNREACH|EHOSTUNREACH|ENOTFOUND)\b/i.test(
    String(cause?.message ?? error.message ?? ''),
  );
}

export function resolveAuthConfigPath(env = process.env, home = os.homedir()) {
  const xdg = env.XDG_CONFIG_HOME;
  return xdg ? path.join(xdg, 'emdash', 'auth.json') : path.join(home, '.config', 'emdash', 'auth.json');
}

export function parseCustomHeaders(raw = process.env.EMDASH_HEADERS) {
  const headers = {};
  for (const line of String(raw ?? '').split(/\r?\n/).map(entry => entry.trim()).filter(Boolean)) {
    const colon = line.indexOf(':');
    const name = colon > 0 ? line.slice(0, colon).trim() : '';
    if (!name) throw Error('Invalid EMDASH_HEADERS entry');
    headers[name] = line.slice(colon + 1).trim();
  }
  return headers;
}

const RESERVED_HEADERS = new Set(['authorization', 'cookie', 'origin', 'content-type', 'x-emdash-request']);

export function resolveSessionAuth(base, { env = process.env, authStore = {} } = {}) {
  const storeObj = authStore && typeof authStore === 'object' ? authStore : {};
  const stored = storeObj[base] ?? (isLoopback(base) ? loopbackOrigins(base).map(origin => storeObj[origin]).find(Boolean) : undefined);
  const storedHeaders = stored?.customHeaders && typeof stored.customHeaders === 'object' ? stored.customHeaders : {};
  const merged = { ...storedHeaders, ...parseCustomHeaders(env.EMDASH_HEADERS) };
  const customHeaders = Object.fromEntries(
    Object.entries(merged).filter(([name]) => !RESERVED_HEADERS.has(name.toLowerCase())),
  );
  if (env.EMDASH_TOKEN) return { mode: 'token', token: env.EMDASH_TOKEN, customHeaders };
  if (isLoopback(base)) return { mode: 'dev-bypass', customHeaders };
  if (stored?.accessToken) return { mode: 'token', token: stored.accessToken, customHeaders };
  throw Error(`No token for ${base}: sign in with the EmDash CLI or set EMDASH_TOKEN`);
}

export function parseArgs(argv) {
  const out = { base: null, plan: null, apply: false };
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i];
    const value = () => { const v = argv[++i]; if (v === undefined || v.startsWith('--')) throw Error(`Missing value for ${flag}`); return v; };
    if (flag === '--base') out.base = new URL(value()).origin;
    else if (flag === '--plan') out.plan = value();
    else if (flag === '--apply') out.apply = true;
    else throw Error(`Unknown argument ${flag}`);
  }
  if (!out.base || !out.plan) throw Error('Usage: cms-admin-metadata --base <origin> --plan <plan.json> [--apply]');
  if (!isLoopback(out.base) && !out.base.startsWith('https:')) throw Error('A non-loopback origin must use https');
  return out;
}

export function validatePlan(plan) {
  if (!plan || typeof plan !== 'object') throw Error('Plan must be a JSON object');
  const slug = /^[a-z][a-z0-9_]*$/;
  for (const change of plan.fields ?? []) {
    if (!slug.test(change.collection ?? '') || !slug.test(change.field ?? '')) throw Error(`Field change needs collection and field slugs: ${JSON.stringify(change)}`);
    const extra = Object.keys(change).filter(key => !['collection', 'field', 'widget', 'label', 'options'].includes(key));
    if (extra.length) throw Error(`${change.collection}.${change.field}: unsupported keys ${extra.join(', ')}`);
    if (change.widget !== undefined && change.widget !== null && !/^[a-z0-9@/_-]+:[a-z0-9_-]+$/i.test(change.widget)) throw Error(`${change.collection}.${change.field}: widget must be <plugin id>:<widget name> or null`);
    if (change.options !== undefined && (!Array.isArray(change.options) || change.options.some(option => typeof option !== 'string'))) throw Error(`${change.collection}.${change.field}: options must be a list of strings`);
  }
  for (const change of plan.collections ?? []) {
    if (!slug.test(change.collection ?? '') || !change.admin || typeof change.admin !== 'object') throw Error(`Collection change needs a collection slug and an admin object: ${JSON.stringify(change)}`);
  }
  return plan;
}

/** Compare a plan with the current schemas. `schemas` maps collection slug → { admin, fields }. */
export function planChanges(plan, schemas) {
  const changes = [];
  for (const change of plan.fields ?? []) {
    const schema = schemas[change.collection];
    if (!schema) throw Error(`Collection ${change.collection} not found`);
    const field = schema.fields?.find(candidate => candidate.slug === change.field);
    if (!field) throw Error(`Field ${change.collection}.${change.field} not found`);
    const body = {};
    const before = {};
    if (change.widget !== undefined) {
      const currentWidget = normalizeWidget(field.widget);
      const nextWidget = normalizeWidget(change.widget);
      if (currentWidget !== nextWidget) {
        // EmDash's updateFieldBody accepts `widget: z.string().optional()` (not null); send '' to clear.
        body.widget = nextWidget ?? '';
        before.widget = currentWidget;
      }
    }
    if (change.label !== undefined && field.label !== change.label) { body.label = change.label; before.label = field.label; }
    if (change.options !== undefined) {
      const current = field.validation?.options ?? [];
      const dropped = current.filter(option => !change.options.includes(option));
      if (dropped.length) throw Error(`${change.collection}.${change.field}: the plan would drop stored options ${dropped.join(', ')}; existing entries may use them`);
      if (!same(current, change.options)) { body.validation = { ...field.validation, options: change.options }; before.options = current; }
    }
    changes.push({ kind: 'field', collection: change.collection, field: change.field, target: `${change.collection}.${change.field}`, route: `/schema/collections/${change.collection}/fields/${change.field}`, body, before, applied: !Object.keys(body).length });
  }
  for (const change of plan.collections ?? []) {
    const schema = schemas[change.collection];
    if (!schema) throw Error(`Collection ${change.collection} not found`);
    const current = schema.admin ?? {};
    const next = { ...current, ...change.admin };
    changes.push({ kind: 'collection', collection: change.collection, target: `${change.collection} admin`, route: `/schema/collections/${change.collection}`, body: { admin: next }, before: { admin: current }, applied: same(current, next) });
  }
  return changes;
}

/** True when the schema read back after a write holds what the change asked for. */
export function readbackMatches(change, schema) {
  if (change.kind === 'collection') return same(schema.admin ?? {}, change.body.admin);
  const field = schema.fields?.find(candidate => candidate.slug === change.field);
  if (!field) return false;
  return (change.body.widget === undefined || normalizeWidget(field.widget) === normalizeWidget(change.body.widget))
    && (change.body.label === undefined || field.label === change.body.label)
    && (change.body.validation === undefined || same(field.validation?.options ?? [], change.body.validation.options));
}

async function session(base) {
  let activeBase = base;
  const headers = { 'X-EmDash-Request': '1', 'Content-Type': 'application/json', Origin: activeBase };
  const file = resolveAuthConfigPath();
  const authStore = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
  const authConfig = resolveSessionAuth(base, { env: process.env, authStore });
  Object.assign(headers, authConfig.customHeaders);

  const fetchLoopbackAware = async (pathname, buildOptions) => {
    const candidates = loopbackOrigins(activeBase);
    let lastError = null;
    for (let i = 0; i < candidates.length; i++) {
      const candidate = candidates[i];
      try {
        const response = await fetch(`${candidate}${pathname}`, buildOptions(candidate));
        if (candidate !== activeBase) {
          activeBase = candidate;
          headers.Origin = activeBase;
        }
        return response;
      } catch (error) {
        lastError = error;
        if (!isLoopback(activeBase) || !isLoopbackConnectError(error) || i === candidates.length - 1) {
          if (isLoopback(base) && isLoopbackConnectError(error)) {
            throw Error(`Cannot connect to ${base} (tried ${loopbackOrigins(base).join(', ')}): start the EmDash dev server first (npm run dev).`);
          }
          throw error;
        }
      }
    }
    throw lastError ?? Error(`Cannot connect to ${base}`);
  };

  if (authConfig.mode === 'dev-bypass') {
    const auth = await fetchLoopbackAware('/_emdash/api/auth/dev-bypass', () => ({ redirect: 'manual' }));
    const setCookies = auth.headers.getSetCookie?.() ?? [];
    const cookie = (setCookies.length ? setCookies : [auth.headers.get('set-cookie')].filter(Boolean))
      .map(value => value.split(';')[0])
      .join('; ');
    if (!cookie) throw Error('No dev-bypass session: is this an EmDash dev server (astro dev)? For a built local server, set EMDASH_TOKEN.');
    headers.Cookie = cookie;
  } else {
    headers.Authorization = `Bearer ${authConfig.token}`;
  }
  return async (route, method = 'GET', body) => {
    const response = await fetchLoopbackAware(`/_emdash/api${route}`, candidate => ({
      method,
      headers: { ...headers, Origin: candidate },
      redirect: 'error',
      ...(body ? { body: JSON.stringify(body) } : {}),
    }));
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.success) throw Error(`${method} ${route}: HTTP ${response.status} ${result.error?.message ?? ''}`.trim());
    return result.data;
  };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const plan = validatePlan(JSON.parse(fs.readFileSync(args.plan, 'utf8')));
  const request = await session(args.base);
  if (plan.emdashVersion) {
    const health = await request('/health');
    if (health.version !== plan.emdashVersion) throw Error(`Plan reviewed for EmDash ${plan.emdashVersion}; ${args.base} runs ${health.version}`);
  }
  const read = async slug => (await request(`/schema/collections/${slug}?includeFields=true`)).item;
  const slugs = [...new Set([...(plan.fields ?? []), ...(plan.collections ?? [])].map(change => change.collection))];
  const schemas = Object.fromEntries(await Promise.all(slugs.map(async slug => [slug, await read(slug)])));
  const changes = planChanges(plan, schemas);
  for (const change of changes) {
    if (change.applied) { console.log(`${change.target}: already applied`); continue; }
    console.log(`${change.target}: ${JSON.stringify(change.before)} → ${JSON.stringify(change.body)}`);
    if (!args.apply) continue;
    await request(change.route, 'PUT', change.body);
    const schema = await read(change.collection);
    if (!readbackMatches(change, schema)) throw Error(`${change.target}: read-back does not match`);
    console.log(`${change.target}: applied and read back`);
  }
  if (!args.apply && changes.some(change => !change.applied)) console.log('Dry run: nothing written. Review the changes above, then add --apply.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => { console.error(error.message); process.exitCode = 1; });
}
