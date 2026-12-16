#!/usr/bin/env node
// Reads a published page's own animation definitions, so a migration rebuilds
// its motion with the source's numbers instead of guessing them from
// screenshots. Read-only: it fetches one public page and the scripts it loads
// (same origin or a known builder CDN, within time, size and count bounds), or
// reads a saved HTML file offline. Zero dependencies: Node built-ins only.
//
// - Framer: page-load (appear) animations in `__framer__appearAnimationsContent`;
//   scroll effects (`__framer__enter`, `__framer__exit`, `__framer__animate`)
//   and text effects (`effect` + `tokenization`) in the page modules.
// - Webflow Interactions (IX3, GSAP-based): `Webflow.require("ix3")` registers
//   interactions (triggers, ScrollTrigger settings, targets) and timelines.
// - Webflow legacy interactions (IX2): `Webflow.require("ix2").init({events, actionLists, site})`.
//   Elements are matched through `data-w-id`.
// - Hand-written GSAP: literal `gsap.to/from/fromTo/set/timeline(...)` and
//   `ScrollTrigger.create(...)` calls with their chained steps.
// - Media the scripts load by URL (background videos, shader textures, fonts,
//   animation files) that no `<img>` names.
// A value that is an expression, not a literal, is kept as `{unparsed: source}`;
// a bare identifier that cannot be resolved is kept as `{ref: name}`.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const USAGE = 'Usage: node scripts/extract-motion.mjs (--url <page-url> | --html <file>) [--output <file>] [--json] [--max-modules <1-500>]';
const HELP = `${USAGE}

Reads a page's literal animation data (Webflow IX2 and IX3, Framer appear, scroll and text
effects, hand-written GSAP calls) and the media its scripts load by URL. --url fetches the
page and its same-origin or builder-CDN scripts (bounded); --html reads a saved page offline
(inline scripts only). Values shown as ref or unparsed are expressions: measure them on the
rendered page. Writes nothing unless --output is given.`;
const USER_AGENT = 'Mozilla/5.0 (compatible; BaselineMotionExtractor/1.0; read-only migration audit)';
export const LIMITS = Object.freeze({
  timeoutMs: 15_000,
  pageBytes: 8 * 1024 * 1024,
  scriptBytes: 12 * 1024 * 1024,
  totalBytes: 96 * 1024 * 1024,
  maxModules: 150,
  concurrency: 6,
  gsapCalls: 300,
});
// Builder CDNs whose scripts hold the site's own animation data.
const KNOWN_SCRIPT_HOSTS = [/^framerusercontent\.com$/, /(^|\.)website-files\.com$/, /(^|\.)webflow\.com$/];
// Builder asset hosts: every file they serve from a script is listed as media.
const KNOWN_ASSET_HOSTS = [/^framerusercontent\.com$/, /(^|\.)website-files\.com$/];
const MEDIA_KINDS = {
  video: ['mp4', 'webm', 'mov', 'm4v', 'ogv'],
  image: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'avif', 'svg'],
  font: ['woff', 'woff2', 'ttf', 'otf', 'eot'],
  texture: ['ktx2', 'basis', 'hdr', 'exr'],
  model: ['glb', 'gltf', 'usdz'],
  animation: ['lottie', 'riv'],
  audio: ['mp3', 'wav', 'ogg', 'm4a', 'aac'],
};
const NOT_MEDIA = new Set(['js', 'mjs', 'cjs', 'css', 'map', 'html', 'htm', 'php']);

export class UsageError extends Error {}

// ---------------------------------------------------------------- literal parser

/**
 * Parses one JavaScript literal (object, array, string, number, boolean, null)
 * at `start`. Identifiers become `{ref: name}`. Returns the value and the index after it.
 * @param {string} s
 * @param {number} start
 * @returns {[unknown, number]}
 */
export function parseLiteral(s, start) {
  let i = skip(s, start);
  const c = s[i];
  if (c === '{') {
    const obj = {};
    i = skip(s, i + 1);
    while (s[i] !== '}') {
      if (i >= s.length) throw new Error('unterminated object');
      if (s.startsWith('...', i)) {
        const end = expressionEnd(s, i);
        obj['...'] = { unparsed: s.slice(i, end).trim() };
        i = s[end] === ',' ? skip(s, end + 1) : end;
        continue;
      }
      let key;
      if (s[i] === '"' || s[i] === "'" || s[i] === '`') [key, i] = readString(s, i);
      else if (s[i] === '[') throw new Error('computed key');
      else {
        const m = /^[\w$]+/.exec(s.slice(i, i + 200));
        if (!m) throw new Error(`bad key at ${i}`);
        key = m[0];
        i += key.length;
      }
      i = skip(s, i);
      if (s[i] === ',' || s[i] === '}') obj[key] = { ref: key };
      else {
        if (s[i] !== ':') throw new Error(`expected : at ${i}`);
        let value;
        [value, i] = parseValue(s, i + 1);
        obj[key] = value;
      }
      i = skip(s, i);
      if (s[i] === ',') i = skip(s, i + 1);
      else if (s[i] !== '}') throw new Error(`expected , or } at ${i}`);
    }
    return [obj, i + 1];
  }
  if (c === '[') {
    const arr = [];
    i = skip(s, i + 1);
    while (s[i] !== ']') {
      if (i >= s.length) throw new Error('unterminated array');
      let value;
      [value, i] = parseValue(s, i);
      arr.push(value);
      i = skip(s, i);
      if (s[i] === ',') i = skip(s, i + 1);
      else if (s[i] !== ']') throw new Error(`expected , or ] at ${i}`);
    }
    return [arr, i + 1];
  }
  if (c === '"' || c === "'" || c === '`') return readString(s, i);
  // Minifiers write booleans as !0 and !1.
  if (c === '!' && (s[i + 1] === '0' || s[i + 1] === '1')) return [s[i + 1] === '0', i + 2];
  const num = /^-?(?:0x[0-9a-fA-F]+|\d*\.?\d+(?:[eE][-+]?\d+)?)/.exec(s.slice(i, i + 40));
  if (num) return [Number(num[0]), i + num[0].length];
  if (s.startsWith('void 0', i)) return [null, i + 6];
  const ident = /^[A-Za-z_$][\w$]*/.exec(s.slice(i, i + 200));
  if (ident) {
    const name = ident[0];
    if (name === 'true' || name === 'false') return [name === 'true', i + name.length];
    if (name === 'null' || name === 'undefined') return [null, i + name.length];
    return [{ ref: name }, i + name.length];
  }
  throw new Error(`unexpected ${c} at ${i}`);
}

/**
 * One value inside an object, array or argument list. Anything that is not a whole
 * literal (`1/0`, `E.out`, a call, a template with expressions) stays as its source
 * text, so one such value does not discard the animation around it.
 * @param {string} s
 * @param {number} start
 * @returns {[unknown, number]}
 */
export function parseValue(s, start) {
  const from = skip(s, start);
  try {
    const [value, end] = parseLiteral(s, from);
    if (',}])'.includes(s[skip(s, end)] ?? '')) return [value, end];
  } catch {
    // not a literal
  }
  const end = expressionEnd(s, from);
  return [{ unparsed: s.slice(from, end).trim() }, end];
}

/** The index of the `,` or closing bracket that ends the expression at `start`. */
function expressionEnd(s, start) {
  let depth = 0;
  for (let i = start; i < s.length; i++) {
    const c = s[i];
    if (c === '"' || c === "'" || c === '`') i = readString(s, i)[1] - 1;
    else if ('([{'.includes(c)) depth++;
    else if (')]}'.includes(c)) {
      if (depth === 0) return i;
      depth--;
    } else if (c === ',' && depth === 0) return i;
  }
  throw new Error('unterminated expression');
}

/** @returns {[string, number]} */
function readString(s, i) {
  const quote = s[i];
  let out = '';
  for (let j = i + 1; j < s.length; j++) {
    const ch = s[j];
    if (ch === '\\') {
      if (j + 1 >= s.length) throw new Error('unterminated string');
      const next = s[++j];
      out += next === 'n' ? '\n' : next === 't' ? '\t' : next;
    } else if (ch === quote) return [out, j + 1];
    else out += ch;
  }
  throw new Error('unterminated string');
}

function skip(s, i) {
  while (i < s.length && /\s/.test(s[i])) i++;
  return i;
}

/** The literal at `start`, or null when it does not parse. */
export function tryParse(s, start) {
  try {
    return parseLiteral(s, start)[0];
  } catch {
    return null;
  }
}

/** Arguments of a call whose `(` ends just before `start`. Returns [args, index after `)`]. */
function parseArguments(s, start) {
  const args = [];
  let i = skip(s, start);
  while (s[i] !== ')') {
    if (i >= s.length) throw new Error('unterminated call');
    let value;
    [value, i] = parseValue(s, i);
    args.push(value);
    i = skip(s, i);
    if (s[i] === ',') i = skip(s, i + 1);
    else if (s[i] !== ')') throw new Error(`expected , or ) at ${i}`);
  }
  return [args, i + 1];
}

/**
 * Replaces a `{ref}` with the module-level literal it names (`X={...}` / `X=[...]`),
 * a few levels deep. Minified names repeat across scopes, so only a whole value and
 * the `effect` and `transition` keys are followed; any other ref stays unresolved.
 * @param {string} source
 * @param {unknown} value
 */
export function resolveRefs(source, value, follow = true, depth = 3) {
  if (Array.isArray(value)) return value.map((v) => resolveRefs(source, v, false, depth));
  if (!value || typeof value !== 'object') return value;
  if ('ref' in value && Object.keys(value).length === 1) {
    if (!follow || depth <= 0) return value;
    const name = String(value.ref).replace(/\$/g, '\\$');
    const m = new RegExp(`(?:^|[,;\\s(])${name}=(?=[{\\[])`).exec(source);
    if (!m) return value;
    const found = tryParse(source, m.index + m[0].length);
    return found === null ? value : resolveRefs(source, found, false, depth - 1);
  }
  const out = {};
  for (const [k, v] of Object.entries(value)) out[k] = resolveRefs(source, v, k === 'effect' || k === 'transition', depth);
  return out;
}

// ---------------------------------------------------------------- page markup

/** @param {string} html */
export function detectPlatform(html) {
  if (/data-wf-(?:site|page)=/.test(html)) return 'webflow';
  if (/framerusercontent\.com|<meta\b(?=[^>]*\bname=["']generator["'])(?=[^>]*\bcontent=["']Framer\b)[^>]*>/i.test(html)) return 'framer';
  return 'unknown';
}

function attribute(tag, name) {
  const m = new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(tag);
  return m ? (m[1] ?? m[2] ?? m[3]).replace(/&amp;/g, '&') : null;
}

/** Every `<script>` with its opening tag, `src`, `type` and inline body. */
export function scriptsOf(html) {
  return [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)].map((m) => ({
    tag: m[1],
    src: attribute(m[1], 'src'),
    type: (attribute(m[1], 'type') || '').toLowerCase(),
    id: attribute(m[1], 'id'),
    body: m[2],
  }));
}

/** Inline scripts that may hold animation code or data (not JSON-LD or import maps). */
export function inlineSources(html) {
  return scriptsOf(html)
    .filter((s) => !s.src && s.body.trim() && s.type !== 'application/ld+json' && s.type !== 'importmap')
    .map((s) => s.body);
}

function hostMatches(hostname, list) {
  return list.some((re) => re.test(hostname));
}

/** Whether the crawler may fetch `url` for a page at `pageUrl`: same origin or a builder CDN, never credentials. */
export function allowedScript(url, pageUrl) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (parsed.username || parsed.password) return false;
  const page = new URL(pageUrl);
  if (parsed.origin === page.origin) return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  return parsed.protocol === 'https:' && hostMatches(parsed.hostname, KNOWN_SCRIPT_HOSTS);
}

/**
 * The scripts worth reading for this platform, resolved against `pageUrl`.
 * Without a page URL (offline) the external sources are returned unresolved.
 * @param {string} html
 * @param {string} platform
 * @param {string | undefined} pageUrl
 */
export function scriptUrls(html, platform, pageUrl) {
  const raw = [];
  const scripts = scriptsOf(html);
  if (platform === 'framer') {
    for (const s of scripts) if (s.src && s.type === 'module') raw.push(s.src);
    for (const m of html.matchAll(/<link\b[^>]*>/gi)) {
      if (/\brel\s*=\s*["']?modulepreload/i.test(m[0])) raw.push(attribute(m[0], 'href'));
    }
    for (const s of scripts.filter((x) => x.type === 'importmap')) {
      const map = tryParse(s.body, 0);
      if (map && typeof map === 'object' && map.imports && typeof map.imports === 'object') {
        for (const value of Object.values(map.imports)) if (typeof value === 'string') raw.push(value);
      }
    }
  } else {
    for (const s of scripts) if (s.src) raw.push(s.src);
  }
  const sources = raw.filter(Boolean);
  if (!pageUrl) return { urls: [], offline: [...new Set(sources)] };
  const site = (html.match(/data-wf-site=["']([^"']+)["']/) || [])[1] || '';
  const page = new URL(pageUrl);
  const urls = new Set();
  for (const src of sources) {
    if (!URL.canParse(src, pageUrl)) continue;
    const url = new URL(src, pageUrl);
    if (!/\.m?js$/.test(url.pathname) || !allowedScript(url.href, pageUrl)) continue;
    if (platform === 'webflow') {
      // Chunks are often named after the site, so they are picked by folder: the site's own
      // on the Webflow CDN, or `js/` in a self-hosted export.
      const inSiteFolder = site && url.pathname.includes(`/${site}/js/`);
      const inExportFolder = url.origin === page.origin && url.pathname.includes('/js/');
      const namedWebflow = /\/js\/webflow[^/]*\.js$/.test(url.pathname);
      if (!inSiteFolder && !inExportFolder && !namedWebflow) continue;
    } else if (platform === 'unknown' && url.origin !== page.origin) continue;
    urls.add(url.href);
  }
  return { urls: [...urls], offline: [] };
}

/** Static and dynamic module imports with a relative or absolute path. */
export function importsOf(source, moduleUrl) {
  const out = [];
  for (const m of source.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*)["'`]((?:\.{1,2}\/|\/|https:\/\/)[^"'`\s]+\.m?js(?:\?[^"'`\s]*)?)["'`]/g)) {
    if (URL.canParse(m[1], moduleUrl)) out.push(new URL(m[1], moduleUrl).href);
  }
  return out;
}

/** The element whose opening tag holds `attr`: its tag, layer name and the start of its text. */
function openingTag(html, attr) {
  const at = html.indexOf(attr);
  if (at < 0) return { label: '', text: '' };
  const start = html.lastIndexOf('<', at);
  const end = html.indexOf('>', at);
  if (start < 0 || end < 0) return { label: '', text: '' };
  const tag = html.slice(start, end + 1);
  const element = (tag.match(/^<([a-zA-Z0-9-]+)/) || [])[1] || '';
  const name = (tag.match(/data-framer-name="([^"]*)"/) || tag.match(/class="([^"]*)"/) || [])[1] || '';
  return { label: [element, name].filter(Boolean).join(' '), text: visibleText(html.slice(end + 1, end + 4000)).slice(0, 60) };
}

function visibleText(fragment) {
  return fragment
    .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<svg[\s\S]*?<\/svg>/g, ' ')
    .replace(/<[^>]*>|<[^>]*$/g, ' ')
    .replace(/&[a-z#0-9]+;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// ---------------------------------------------------------------- Framer

function changedFromRest(initial) {
  if (!initial || typeof initial !== 'object') return initial ?? null;
  const out = {};
  for (const [key, value] of Object.entries(initial)) {
    const rest = key === 'opacity' || key.startsWith('scale') ? 1 : 0;
    if (value !== rest) out[key] = value;
  }
  return out;
}

function count(into, kind, value) {
  const key = `${kind}:${JSON.stringify(value)}`;
  const found = into.get(key);
  if (found) found.uses++;
  else into.set(key, { kind, value, uses: 1 });
}

/** Page-load animations: each appear id, breakpoint, element, start state and transition. */
export function framerAppear(html) {
  const script = scriptsOf(html).find((s) => s.id === '__framer__appearAnimationsContent');
  if (!script) return [];
  let data;
  try {
    data = JSON.parse(script.body);
  } catch {
    return [];
  }
  if (!data || typeof data !== 'object') return [];
  const out = [];
  for (const [id, byBreakpoint] of Object.entries(data)) {
    const tag = openingTag(html, `data-framer-appear-id="${id}"`);
    for (const [breakpoint, variant] of Object.entries(byBreakpoint || {})) {
      if (!variant || typeof variant !== 'object') continue;
      out.push({
        id,
        breakpoint,
        element: tag.label,
        text: tag.text,
        initial: changedFromRest(variant.initial),
        transition: variant.animate?.transition ?? null,
      });
    }
  }
  return out;
}

/** Scroll and in-view effects (`enter`, `exit`, `transition`), counted by identical value. */
export function framerEffects(source, into = new Map()) {
  for (const m of source.matchAll(/__framer__(enter|exit|animate)\s*:/g)) {
    let value = tryParse(source, m.index + m[0].length);
    if (value === null) continue;
    let kind = m[1];
    if (kind === 'animate') {
      if (!value || typeof value !== 'object' || !('transition' in value)) continue;
      value = value.transition;
      kind = 'transition';
    }
    count(into, kind, resolveRefs(source, value));
  }
  return into;
}

/** Text effects: objects with an `effect` and a `tokenization` (character, word or line). */
export function framerTextEffects(source, into = new Map()) {
  for (const m of source.matchAll(/\{\s*effect\s*:/g)) {
    const value = tryParse(source, m.index);
    if (!value || typeof value !== 'object' || !('tokenization' in value)) continue;
    count(into, 'text', resolveRefs(source, value));
  }
  return into;
}

// ---------------------------------------------------------------- Webflow

/**
 * IX3: `Webflow.require("ix3")…register([interactions], [timelines])`. Triggers carry
 * their ScrollTrigger settings (`start`, `end`, `scrub`); timelines carry the tweens.
 * @param {string} source
 */
export function webflowIx3(source) {
  const required = /require\(["']ix3["']\)/.exec(source);
  if (!required) return null;
  const at = source.indexOf('.register(', required.index);
  if (at < 0) return null;
  let interactions;
  let timelines;
  try {
    let i;
    [interactions, i] = parseLiteral(source, at + '.register('.length);
    i = skip(source, i);
    if (source[i] === ',') [timelines] = parseLiteral(source, i + 1);
  } catch {
    return null;
  }
  if (!Array.isArray(interactions)) return null;
  const byId = new Map();
  for (const t of Array.isArray(timelines) ? timelines : []) {
    if (t && typeof t === 'object' && 'id' in t) byId.set(String(t.id), t.actions ?? null);
  }
  return interactions
    .filter((x) => x && typeof x === 'object' && !x.deleted)
    .map((it) => ({
      id: it.id ?? null,
      triggers: it.triggers ?? null,
      timelines: (Array.isArray(it.timelineIds) ? it.timelineIds : []).map((id) => ({ id, actions: byId.get(String(id)) ?? null })),
      playback: it.conditionalPlayback ?? null,
    }));
}

/**
 * IX2: `Webflow.require("ix2").init({events, actionLists, site})`. The list is site-wide; an
 * event belongs to this page when its target is the page itself (`appliesTo: "PAGE"`), names
 * the page (`pageId|elementId`), an element on the page (`data-w-id`), or a selector.
 * @param {string} source
 * @param {string} html
 */
export function webflowIx2(source, html) {
  const m = /require\(["']ix2["']\)\.init\(/.exec(source);
  if (!m) return null;
  const data = tryParse(source, m.index + m[0].length);
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  const events = data.events && typeof data.events === 'object' ? data.events : {};
  const actionLists = data.actionLists && typeof data.actionLists === 'object' ? data.actionLists : {};
  const pageId = (html.match(/data-wf-page=["']([^"']+)["']/) || [])[1] || '';
  const out = [];
  let otherPages = 0;
  for (const event of Object.values(events)) {
    if (!event || typeof event !== 'object') continue;
    const targetId = String(event.target?.id ?? '');
    const [targetPage, elementId] = targetId.includes('|')
      ? targetId.split('|')
      : event.target?.appliesTo === 'PAGE'
        ? [targetId, '']
        : ['', targetId];
    const tag = elementId ? openingTag(html, `data-w-id="${elementId}"`) : { label: '', text: '' };
    const onPage = Boolean(event.target?.selector) || (targetPage && targetPage === pageId) || Boolean(tag.label);
    if (!onPage) {
      otherPages++;
      continue;
    }
    const actionListId = String(event.action?.config?.actionListId ?? '');
    const list = actionLists[actionListId];
    const groups = Array.isArray(list?.actionItemGroups) ? list.actionItemGroups : null;
    // With this flag the first group is the state set before the trigger, not a step.
    const hasInitial = Boolean(list?.useFirstGroupAsInitialState && groups?.length);
    out.push({
      id: String(event.id ?? ''),
      trigger: String(event.eventTypeId ?? ''),
      target: event.target?.selector ?? targetId,
      element: tag.label ? `${tag.label} | ${tag.text}` : '',
      breakpoints: event.mediaQueries ?? null,
      config: {
        action: event.action?.actionTypeId ?? null,
        preset: event.animationType === 'preset',
        // Scroll-scrubbed events (SCROLLING_IN_VIEW, PAGE_SCROLL) carry a list of parameter groups.
        ...(Array.isArray(event.config) ? { scroll: event.config } : event.config && typeof event.config === 'object' ? event.config : {}),
      },
      actionListId,
      initial: hasInitial ? groups[0] : null,
      timeline: list ? (hasInitial ? groups.slice(1) : (groups ?? list)) : actionListId ? `built-in preset "${actionListId}"` : null,
    });
  }
  const mediaQueries = data.site?.mediaQueries;
  const breakpoints = Array.isArray(mediaQueries) ? mediaQueries.filter((b) => b && typeof b === 'object') : [];
  return { events: out, otherPages, breakpoints };
}

// ---------------------------------------------------------------- GSAP

/** Skips the GSAP library itself, which mentions its own API without being site motion. */
function isGsapLibrary(source) {
  return /GreenSock|\*\s*GSAP\s+\d/.test(source.slice(0, 3000));
}

/**
 * Literal GSAP calls in hand-written code: `gsap.to/from/fromTo/set/timeline(...)` and
 * `ScrollTrigger.create(...)`, with the `.to/.from/.fromTo/.set` steps chained onto them.
 * Steps added later through a variable (`tl.to(...)`) are not followed.
 * @param {string} source
 */
export function gsapCalls(source, limit = LIMITS.gsapCalls) {
  if (isGsapLibrary(source)) return [];
  const out = [];
  const re = /\b(?:(gsap|TweenMax|TweenLite)\s*\.\s*(to|from|fromTo|set|timeline)|(ScrollTrigger)\s*\.\s*(create))\s*\(/g;
  for (const m of source.matchAll(re)) {
    if (out.length >= limit) break;
    const call = m[1] ? `${m[1]}.${m[2]}` : `${m[3]}.${m[4]}`;
    let args;
    let i;
    try {
      [args, i] = parseArguments(source, m.index + m[0].length);
    } catch {
      out.push({ call, args: [{ unparsed: source.slice(m.index, m.index + 160) }], chain: [] });
      continue;
    }
    const chain = [];
    for (;;) {
      const step = /^\s*\.\s*(to|from|fromTo|set|add|addLabel)\s*\(/.exec(source.slice(i, i + 40));
      if (!step) break;
      try {
        let stepArgs;
        [stepArgs, i] = parseArguments(source, i + step[0].length);
        chain.push({ method: step[1], args: stepArgs });
      } catch {
        break;
      }
    }
    out.push({ call, args, chain });
  }
  return out;
}

// ---------------------------------------------------------------- media

function mediaKind(ext) {
  for (const [kind, list] of Object.entries(MEDIA_KINDS)) if (list.includes(ext)) return kind;
  return null;
}

/**
 * Videos, textures, fonts, images and animation files the scripts load by URL. Each URL
 * keeps the prop names it appears under and whether the page markup names it as well.
 * @param {string} source
 * @param {{pageUrl?: string, markup?: string, into?: Map<string, object>}} [options]
 */
export function moduleMedia(source, { pageUrl, markup = '', into = new Map() } = {}) {
  const re = /(?:([\w$]+)\s*:\s*)?["'`]((?:https?:\/\/|\/)[^"'`\s<>()\\]{1,2048})["'`]/g;
  for (const m of source.matchAll(re)) {
    const raw = m[2];
    let parsed;
    try {
      parsed = new URL(raw, pageUrl || 'https://page.invalid/');
    } catch {
      continue;
    }
    if (parsed.username || parsed.password) continue;
    const ext = (parsed.pathname.match(/\.([a-z0-9]+)$/i) || [])[1]?.toLowerCase() ?? '';
    if (NOT_MEDIA.has(ext)) continue;
    const onAssetHost = hostMatches(parsed.hostname, KNOWN_ASSET_HOSTS) && (!/framerusercontent/.test(parsed.hostname) || /^\/(?:images|assets)\//.test(parsed.pathname));
    const kind = mediaKind(ext) ?? (onAssetHost ? 'file' : null);
    if (!kind) continue;
    const url = pageUrl || /^https?:/.test(raw) ? parsed.href : raw;
    const found = into.get(url) ?? { url, kind, props: [], inMarkup: markup.includes(url.split('?')[0]) || markup.includes(raw.split('?')[0]) };
    if (m[1] && !found.props.includes(m[1])) found.props.push(m[1]);
    into.set(url, found);
  }
  return into;
}

// ---------------------------------------------------------------- extraction

function containsExpressions(value) {
  if (Array.isArray(value)) return value.some(containsExpressions);
  if (!value || typeof value !== 'object') return false;
  if ('unparsed' in value || ('ref' in value && Object.keys(value).length === 1)) return true;
  return Object.values(value).some(containsExpressions);
}

/**
 * Builds the motion report for one page from its HTML and the script sources read for it.
 * @param {{html: string, page: string, pageUrl?: string, sources?: string[], scripts?: object}} input
 */
export function extractMotion({ html, page, pageUrl, sources = [], scripts = {} }) {
  const platform = detectPlatform(html);
  const all = [...inlineSources(html), ...sources];
  const markup = html.replace(/<script\b[\s\S]*?<\/script\s*>/gi, ' ');
  const effects = new Map();
  const textEffects = new Map();
  const media = new Map();
  let ix3 = null;
  let ix2 = null;
  const gsap = [];
  for (const source of all) {
    framerEffects(source, effects);
    framerTextEffects(source, textEffects);
    moduleMedia(source, { pageUrl, markup, into: media });
    ix3 ??= webflowIx3(source);
    ix2 ??= webflowIx2(source, html);
    if (gsap.length < LIMITS.gsapCalls) gsap.push(...gsapCalls(source, LIMITS.gsapCalls - gsap.length));
  }
  const report = {
    page,
    platform,
    scripts: { inline: all.length - sources.length, read: sources.length, skipped: 0, failed: [], offline: [], ...scripts },
    framer: {
      appear: framerAppear(html),
      effects: [...effects.values()].sort((a, b) => b.uses - a.uses),
      textEffects: [...textEffects.values()],
    },
    webflow: { ix3, ix2 },
    gsap,
    media: [...media.values()].sort((a, b) => Number(a.inMarkup) - Number(b.inMarkup) || a.kind.localeCompare(b.kind)),
    notes: [],
  };
  const motionFound = report.framer.appear.length || report.framer.effects.length || report.framer.textEffects.length || ix3 || ix2 || gsap.length;
  if (report.scripts.offline.length) report.notes.push(`${report.scripts.offline.length} external scripts were not read offline; run with --url to include them.`);
  if (report.scripts.skipped) report.notes.push(`${report.scripts.skipped} scripts were not read (module bound); raise --max-modules to include them.`);
  if (report.scripts.failed.length) report.notes.push(`${report.scripts.failed.length} scripts could not be fetched; their motion is missing from this report.`);
  if (ix2?.otherPages) report.notes.push(`${ix2.otherPages} more IX2 events target other pages: run the extractor on those pages too.`);
  if (!motionFound) report.notes.push(platform === 'unknown' ? 'No Framer or Webflow markers and no literal GSAP calls: record this page\'s motion with a frame sequence.' : 'No literal animation data found: the motion may be hand-written code. Record it with a frame sequence.');
  if (containsExpressions([report.framer, report.webflow, report.gsap])) report.notes.push('Values shown as ref or unparsed are expressions the extractor could not read: measure them on the rendered page.');
  return report;
}

// ---------------------------------------------------------------- text report

function code(v) {
  return `\`${JSON.stringify(v).replace(/\|/g, '\\|')}\``;
}

function cell(s) {
  return String(s).replace(/\|/g, '\\|').replace(/\s+/g, ' ');
}

/** Readable Markdown for one page report. */
export function formatReport(r) {
  const lines = ['# Motion inventory', '', `Page: ${r.page}`, `Platform: ${r.platform}`];
  const extra = [r.scripts.skipped ? `not read (bound): ${r.scripts.skipped}` : '', r.scripts.failed.length ? `failed: ${r.scripts.failed.length}` : '', r.scripts.offline.length ? `external not read offline: ${r.scripts.offline.length}` : ''].filter(Boolean);
  lines.push(`Scripts: ${r.scripts.inline} inline, ${r.scripts.read} fetched${extra.length ? `, ${extra.join(', ')}` : ''}`, '');
  lines.push("Values are the source's own literals. Rebuild with them unchanged and compare timing frame by frame.", '');
  if (r.framer.appear.length) {
    lines.push('## Framer page-load animations', '', '| Appear id | Breakpoint | Element | Text | Initial | Transition |', '| --- | --- | --- | --- | --- | --- |');
    for (const a of r.framer.appear) lines.push(`| ${cell(a.id)} | ${cell(a.breakpoint)} | ${cell(a.element)} | ${cell(a.text)} | ${code(a.initial)} | ${code(a.transition)} |`);
    lines.push('');
  }
  if (r.framer.effects.length) {
    lines.push('## Framer scroll and in-view effects', '', '| Kind | Uses | Value |', '| --- | --- | --- |');
    for (const e of r.framer.effects) lines.push(`| ${e.kind} | ${e.uses} | ${code(e.value)} |`);
    lines.push('');
  }
  if (r.framer.textEffects.length) {
    lines.push('## Framer text effects', '', '| Uses | Value |', '| --- | --- |');
    for (const t of r.framer.textEffects) lines.push(`| ${t.uses} | ${code(t.value)} |`);
    lines.push('');
  }
  if (r.webflow.ix3) {
    lines.push('## Webflow interactions (IX3)', '', '| Interaction | Triggers and targets | Timelines (actions) | Playback |', '| --- | --- | --- | --- |');
    for (const x of r.webflow.ix3) lines.push(`| ${cell(x.id)} | ${code(x.triggers)} | ${code(x.timelines)} | ${code(x.playback)} |`);
    lines.push('');
  }
  if (r.webflow.ix2) {
    const { events, breakpoints } = r.webflow.ix2;
    lines.push('## Webflow interactions (IX2)', '');
    if (breakpoints.length) lines.push(`Breakpoints: ${breakpoints.map((b) => `\`${b.key}\` ${b.min} to ${b.max} px`).join(', ')}.`, '');
    lines.push('Run each event only on the breakpoints it lists. The initial state is set before the trigger, without animation.', '');
    lines.push('| Event | Trigger | Element | Breakpoints | Config | Initial state | Action list |', '| --- | --- | --- | --- | --- | --- | --- |');
    for (const e of events) {
      const bp = Array.isArray(e.breakpoints) ? cell(e.breakpoints.join(', ')) : e.breakpoints === null ? 'all' : code(e.breakpoints);
      lines.push(`| ${cell(e.id)} | ${cell(e.trigger)} | ${cell(e.element || e.target)} | ${bp} | ${code(e.config)} | ${code(e.initial)} | ${code(e.timeline)} |`);
    }
    lines.push('');
  }
  if (r.gsap.length) {
    lines.push('## GSAP calls', '', '| Call | Arguments | Chained steps |', '| --- | --- | --- |');
    for (const g of r.gsap) lines.push(`| ${g.call} | ${code(g.args)} | ${g.chain.length ? code(g.chain) : ''} |`);
    lines.push('');
  }
  const files = r.media.filter((m) => m.kind !== 'font');
  const fonts = r.media.length - files.length;
  if (files.length) {
    lines.push('## Media loaded by scripts', '', 'A file not in the markup is loaded only by script: no `<img>` names it. A `defaultValue` prop marks a component default; check that the page shows it before importing it.', '');
    lines.push('| Kind | URL | Props | In markup |', '| --- | --- | --- | --- |');
    for (const m of files) lines.push(`| ${m.kind} | ${cell(m.url)} | ${cell(m.props.join(', '))} | ${m.inMarkup ? 'yes' : 'no'} |`);
    lines.push('');
  }
  if (fonts) lines.push(`Plus ${fonts} font files referenced by scripts (listed in --json output). Builder runtimes list many unused fonts: take only the fonts the page loads.`, '');
  if (r.notes.length) {
    lines.push('## Notes', '');
    for (const note of r.notes) lines.push(`- ${note}`);
    lines.push('');
  }
  return `${lines.join('\n')}`.replace(/\n+$/, '\n');
}

// ---------------------------------------------------------------- io

/** Rejects anything but an absolute http(s) URL without credentials. */
export function pageUrlOf(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new UsageError(`--url must be an absolute http(s) URL.\n${USAGE}`);
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new UsageError(`--url must use http or https.\n${USAGE}`);
  if (url.username || url.password) throw new UsageError('Refusing a URL with credentials: pass a public page URL without user:password.');
  url.hash = '';
  return url.href;
}

/**
 * Fetches `url` as text within the time and size bounds. Throws an Error with a short reason.
 * @param {string} url
 * @param {{maxBytes: number, timeoutMs?: number, budget?: {left: number}, fetchImpl?: typeof fetch}} options
 */
export async function fetchBounded(url, { maxBytes, timeoutMs = LIMITS.timeoutMs, budget, fetchImpl = fetch }) {
  if (budget && budget.left <= 0) throw new Error('total download bound reached');
  let response;
  try {
    response = await fetchImpl(url, { headers: { 'user-agent': USER_AGENT, accept: '*/*' }, redirect: 'follow', signal: AbortSignal.timeout(timeoutMs) });
  } catch (error) {
    throw new Error(error?.name === 'TimeoutError' ? `no response within ${timeoutMs / 1000} s` : 'network error');
  }
  if (!response.ok) {
    await response.body?.cancel().catch(() => {});
    throw new Error(`HTTP ${response.status}`);
  }
  const finalUrl = new URL(response.url || url);
  if (finalUrl.protocol !== 'https:' && finalUrl.protocol !== 'http:') throw new Error('redirected to a non-http(s) URL');
  if (finalUrl.username || finalUrl.password) throw new Error('redirected to a URL with credentials');
  const limit = Math.min(maxBytes, budget ? budget.left : maxBytes);
  const declared = Number(response.headers.get('content-length'));
  if (declared > limit) {
    await response.body?.cancel().catch(() => {});
    throw new Error(`larger than ${limit} bytes`);
  }
  const chunks = [];
  let size = 0;
  try {
    for await (const chunk of response.body ?? []) {
      size += chunk.length;
      if (size > limit) throw new Error(`larger than ${limit} bytes`);
      chunks.push(chunk);
    }
  } catch (error) {
    throw new Error(error?.name === 'TimeoutError' ? `no complete response within ${timeoutMs / 1000} s` : error.message.startsWith('larger') ? error.message : 'response interrupted');
  }
  if (budget) budget.left -= size;
  return { text: Buffer.concat(chunks).toString('utf8'), url: finalUrl.href };
}

/**
 * Reads the entry scripts and, for ES modules, the modules they import, within the bounds.
 * Same-origin and builder-CDN URLs only.
 */
async function crawl(entries, { pageUrl, followImports, maxModules, fetchImpl }) {
  const discovered = [];
  const seen = new Set();
  const texts = new Map();
  const failed = [];
  const budget = { left: LIMITS.totalBytes };
  let skipped = 0;
  const add = (url) => {
    if (seen.has(url) || !allowedScript(url, pageUrl)) return;
    seen.add(url);
    if (discovered.length >= maxModules) skipped++;
    else discovered.push(url);
  };
  entries.forEach(add);
  let next = 0;
  const worker = async () => {
    while (next < discovered.length) {
      const url = discovered[next++];
      try {
        const { text } = await fetchBounded(url, { maxBytes: LIMITS.scriptBytes, budget, fetchImpl });
        texts.set(url, text);
        if (followImports) importsOf(text, url).forEach(add);
      } catch (error) {
        failed.push({ url, reason: error.message });
      }
    }
  };
  await Promise.all(Array.from({ length: LIMITS.concurrency }, worker));
  return { sources: discovered.filter((u) => texts.has(u)).map((u) => texts.get(u)), skipped, failed };
}

/**
 * Fetches a page and its scripts, then extracts its motion.
 * @param {string} url
 * @param {{maxModules?: number, fetchImpl?: typeof fetch}} [options]
 */
export async function extractFromUrl(url, { maxModules = LIMITS.maxModules, fetchImpl = fetch } = {}) {
  const pageUrl = pageUrlOf(url);
  let page;
  try {
    page = await fetchBounded(pageUrl, { maxBytes: LIMITS.pageBytes, fetchImpl });
  } catch (error) {
    throw new Error(`Could not fetch ${pageUrl}: ${error.message}. Check that the page is public and reachable, or save it and use --html <file>.`);
  }
  const platform = detectPlatform(page.text);
  const { urls } = scriptUrls(page.text, platform, page.url);
  const { sources, skipped, failed } = await crawl(urls, { pageUrl: page.url, followImports: platform === 'framer', maxModules, fetchImpl });
  return extractMotion({ html: page.text, page: page.url, pageUrl: page.url, sources, scripts: { skipped, failed } });
}

/** Reads a saved page offline: inline scripts only. */
export function extractFromHtmlFile(file) {
  let html;
  try {
    const stat = fs.lstatSync(file);
    if (!stat.isFile()) throw new Error('not a regular file');
    if (stat.size > LIMITS.pageBytes) throw new Error(`larger than ${LIMITS.pageBytes} bytes`);
    html = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
  } catch (error) {
    throw new Error(`Could not read --html ${file}: ${error.code === 'ENOENT' ? 'file not found' : error.message}. Pass a saved HTML page (a regular file up to 8 MiB).`);
  }
  const platform = detectPlatform(html);
  const { offline } = scriptUrls(html, platform, undefined);
  return extractMotion({ html, page: path.basename(file), sources: [], scripts: { offline } });
}

/** Parses CLI arguments. Throws UsageError on misuse. */
export function parseCli(argv) {
  const values = ['--url', '--html', '--output', '--max-modules'];
  const booleans = ['--json', '--help'];
  const options = {};
  for (let i = 0; i < argv.length; i++) {
    const [flag, ...tail] = argv[i].split('=');
    if (!values.includes(flag) && !booleans.includes(flag)) throw new UsageError(`Unknown argument ${argv[i]}.\n${USAGE}`);
    const name = flag.slice(2);
    if (Object.hasOwn(options, name)) throw new UsageError(`Duplicate argument ${flag}.\n${USAGE}`);
    if (booleans.includes(flag)) {
      if (tail.length) throw new UsageError(`${flag} takes no value.\n${USAGE}`);
      options[name] = true;
    } else {
      const value = tail.length ? tail.join('=') : argv[++i];
      if (!value || value.startsWith('--')) throw new UsageError(`${flag} needs a value.\n${USAGE}`);
      options[name] = value;
    }
  }
  if (options.help) return options;
  if (Boolean(options.url) === Boolean(options.html)) throw new UsageError(`Pass exactly one of --url or --html.\n${USAGE}`);
  if (options.url) options.url = pageUrlOf(options.url);
  if (options['max-modules'] !== undefined) {
    const n = Number(options['max-modules']);
    if (!Number.isInteger(n) || n < 1 || n > 500) throw new UsageError(`--max-modules must be an integer from 1 to 500.\n${USAGE}`);
    options['max-modules'] = n;
  }
  return options;
}

export async function main(argv = process.argv.slice(2)) {
  let options;
  try {
    options = parseCli(argv);
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    return 2;
  }
  if (options.help) {
    process.stdout.write(`${HELP}\n`);
    return 0;
  }
  try {
    const report = options.url ? await extractFromUrl(options.url, { maxModules: options['max-modules'] }) : extractFromHtmlFile(options.html);
    const content = options.json ? `${JSON.stringify(report, null, 2)}\n` : formatReport(report);
    if (options.output) {
      const target = path.resolve(options.output);
      try {
        if (fs.lstatSync(target).isSymbolicLink()) throw new Error(`Refusing to write through a link: ${options.output}.`);
      } catch (error) {
        if (error.code !== 'ENOENT') throw error;
      }
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, content);
      process.stdout.write(`Motion report written to ${options.output}.\n`);
    } else process.stdout.write(content);
    return 0;
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    return 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exitCode = await main();
