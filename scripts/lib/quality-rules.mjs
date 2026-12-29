// Pure SEO, accessibility, consent, privacy, weight, and page-budget rules for check-quality.mjs.

export const DEFAULT_LIMITS = Object.freeze({
  htmlKB: 150,
  inlineCssKB: 40,
  scriptKB: 120,
  imagesKB: 600,
  imageKB: 400,
  lcpImageKB: 250,
  firstScreenKB: 1000,
  fontPreloads: 3,
  fontFileKB: 120,
  layoutShift: 0.05,
  // Search results show about 60 characters of a title and 160 of a description.
  titleChars: 60,
  descriptionMinChars: 70,
  descriptionMaxChars: 160,
});
export const IMPRESSION_SCRIPT_BUDGET_KB = 260;
export const IMPRESSION_WEBGL_SCRIPT_BUDGET_KB = 300;
const LIMIT_KEYS = Object.keys(DEFAULT_LIMITS);
export const PHONE = Object.freeze({ width: 390, height: 844 });
export const DESKTOP = Object.freeze({ width: 1440, height: 900 });
export const BUDGET_FILE = 'page-budget.json';
export const SERP_TITLE_MAX_PX = 600;
export const SERP_DESCRIPTION_MAX_PX = 920;
export const PRE_CONSENT_KINDS = Object.freeze(['pre-consent-cookie', 'pre-consent-third-party', 'consent-no-refuse', 'missing-privacy-link']);

const plainObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);

// Reads and validates a budget. Unknown limit keys are refused so a typo cannot silently fall back
// to a default; keys starting with "_" are comments.
export function parseBudget(text, source = BUDGET_FILE) {
  let data;
  try { data = JSON.parse(text); } catch (error) { throw Error(`${source} is not valid JSON: ${error.message}`); }
  if (!plainObject(data)) throw Error(`${source} must hold a JSON object`);
  const limitsOf = (object, where) => {
    if (object === undefined) return {};
    if (!plainObject(object)) throw Error(`${where} must be an object`);
    const limits = {};
    for (const [key, value] of Object.entries(object)) {
      if (key.startsWith('_')) continue;
      if (!LIMIT_KEYS.includes(key)) throw Error(`${where}.${key} is not a known limit (${LIMIT_KEYS.join(', ')})`);
      if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) throw Error(`${where}.${key} must be a non-negative number`);
      limits[key] = value;
    }
    return limits;
  };
  for (const key of Object.keys(data)) if (!key.startsWith('_') && !['limits', 'pages', 'jsonLd', 'islands', 'copy', 'copyAllow', 'copyTells', 'copyTerms', 'glossary'].includes(key)) throw Error(`${source}: unknown key "${key}"`);
  const pages = {};
  if (data.pages !== undefined) {
    if (!plainObject(data.pages)) throw Error(`${source}: pages must be an object`);
    for (const [route, entry] of Object.entries(data.pages)) {
      if (!route.startsWith('/')) throw Error(`${source}: page "${route}" must start with /`);
      pages[normalRoute(route)] = limitsOf(entry, `pages["${route}"]`);
    }
  }
  const jsonLd = {};
  if (data.jsonLd !== undefined) {
    if (!plainObject(data.jsonLd)) throw Error(`${source}: jsonLd must be an object`);
    for (const [route, types] of Object.entries(data.jsonLd)) {
      if (!Array.isArray(types) || types.some(t => typeof t !== 'string' || !t)) throw Error(`${source}: jsonLd["${route}"] must be a list of type names`);
      jsonLd[normalRoute(route)] = types;
    }
  }
  if (data.islands !== undefined && (!Array.isArray(data.islands) || data.islands.some(r => typeof r !== 'string' || !r.startsWith('/')))) throw Error(`${source}: islands must be a list of routes`);
  if (data.copyAllow !== undefined && (!Array.isArray(data.copyAllow) || data.copyAllow.some(w => typeof w !== 'string' || !w.trim()))) throw Error(`${source}: copyAllow must be a list of words`);
  if (data.copyTells !== undefined && typeof data.copyTells !== 'boolean') throw Error(`${source}: copyTells must be true or false`);
  if (data.copyTerms !== undefined && data.glossary !== undefined) throw Error(`${source}: use copyTerms or glossary, not both`);
  const copyTerms = parseCopyTerms(data.copyTerms ?? data.glossary, source);
  return { limits: limitsOf(data.limits, 'limits'), pages, jsonLd, islands: (data.islands ?? []).map(normalRoute), copy: parseCopyRules(data.copy, source), copyAllow: data.copyAllow ?? [], copyTells: data.copyTells ?? true, copyTerms };
}

// Site glossary consistency map: { "<preferred term>": ["<avoided synonym>", ...] }.
export function parseCopyTerms(terms, source = BUDGET_FILE) {
  if (terms === undefined) return {};
  if (!plainObject(terms)) throw Error(`${source}: copyTerms must be an object mapping preferred terms to lists of avoided synonyms`);
  const out = {};
  for (const [preferred, avoid] of Object.entries(terms)) {
    if (preferred.startsWith('_')) continue;
    if (!preferred.trim()) throw Error(`${source}: copyTerms preferred term must be non-empty`);
    if (!Array.isArray(avoid) || avoid.some(item => typeof item !== 'string' || !item.trim())) {
      throw Error(`${source}: copyTerms["${preferred}"] must be a list of non-empty synonyms`);
    }
    out[preferred.trim()] = avoid.map(item => item.trim());
  }
  return out;
}

// Reports any avoided glossary synonym present in rendered page text.
export function glossaryIssues(text, terms = {}) {
  const source = String(text ?? '');
  if (!source) return [];
  const found = [];
  for (const [preferred, avoidedList] of Object.entries(terms ?? {})) {
    for (const avoided of avoidedList) {
      const escaped = avoided.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
      const regex = new RegExp(`(?<![\\p{L}\\p{N}])(?:${escaped})(?![\\p{L}\\p{N}])`, 'giu');
      const matches = [...source.matchAll(regex)];
      if (!matches.length) continue;
      const first = matches[0];
      const context = source.slice(Math.max(0, first.index - 25), first.index + first[0].length + 25).replace(/\s+/g, ' ').trim();
      found.push({ preferred, avoided, count: matches.length, match: first[0], context });
    }
  }
  return found;
}

// Site wording rules checked on the rendered text: [{ "pattern": "\\bwe\\b", "flags": "i", "why": "..." }].
export function parseCopyRules(rules, source = BUDGET_FILE) {
  if (rules === undefined) return [];
  if (!Array.isArray(rules)) throw Error(`${source}: copy must be a list of rules`);
  return rules.map((rule, index) => {
    if (!plainObject(rule) || typeof rule.pattern !== 'string' || !rule.pattern) throw Error(`${source}: copy[${index}] needs a pattern`);
    const flags = rule.flags ?? 'i';
    if (typeof flags !== 'string' || !/^[imsu]*$/.test(flags)) throw Error(`${source}: copy[${index}].flags may only use i, m, s and u`);
    try { new RegExp(rule.pattern, flags); } catch { throw Error(`${source}: copy[${index}].pattern is not a regular expression`); }
    if (rule.why !== undefined && typeof rule.why !== 'string') throw Error(`${source}: copy[${index}].why must be text`);
    return { pattern: rule.pattern, flags, why: rule.why ?? '' };
  });
}

// Matches of the copy rules in one page's text, one entry per rule with a count and the first context.
export function copyMatches(text, rules) {
  const found = [];
  for (const rule of rules) {
    const matches = [...text.matchAll(new RegExp(rule.pattern, rule.flags.includes('g') ? rule.flags : rule.flags + 'g'))];
    if (!matches.length) continue;
    const first = matches[0];
    const context = text.slice(Math.max(0, first.index - 30), first.index + first[0].length + 30).replace(/\s+/g, ' ').trim();
    found.push({ rule, count: matches.length, match: first[0], context });
  }
  return found;
}

// Routes compare without a trailing slash (except the root), so "/about" and "/about/" match.
export function normalRoute(route) {
  const pathOnly = String(route).split(/[?#]/)[0] || '/';
  return pathOnly.length > 1 ? pathOnly.replace(/\/+$/, '') : '/';
}

export function limitsFor(budget, route) {
  return { ...DEFAULT_LIMITS, ...(budget?.limits ?? {}), ...(budget?.pages?.[normalRoute(route)] ?? {}) };
}

/**
 * Resolves the decoded scriptKB ceiling for a site's recorded Motion Tier and dependencies:
 * - non-impression tiers default to 120 KB;
 * - Motion Tier: impression defaults to 260 KB (GSAP + Lenis + ClientRouter + PageCurtain + ShaderSurface);
 * - Motion Tier: impression with `ogl` declared in package.json dependencies allows 300 KB.
 * Upgrades legacy 200 KB / 240 KB (or 260 KB when `ogl` is installed) scaffold defaults while respecting
 * custom tighter or higher `scriptKB` values in `page-budget.json`.
 */
export function resolveEffectiveBudget(budget, { tier = null, hasOgl = false } = {}) {
  if (tier !== 'impression') return budget;
  const impressionScriptKB = hasOgl ? IMPRESSION_WEBGL_SCRIPT_BUDGET_KB : IMPRESSION_SCRIPT_BUDGET_KB;
  const existing = budget?.limits?.scriptKB;
  const isScaffoldDefault = existing === undefined || existing === 200 || existing === 240 || (hasOgl && existing === IMPRESSION_SCRIPT_BUDGET_KB);
  if (!isScaffoldDefault) return budget;
  return {
    ...(budget ?? { limits: {}, pages: {}, jsonLd: {}, islands: [], copy: [], copyAllow: [], copyTells: true, copyTerms: {} }),
    limits: {
      ...(budget?.limits ?? {}),
      scriptKB: Math.max(impressionScriptKB, Number.isFinite(existing) ? existing : 0),
    },
  };
}

// The largest session window, as Chromium scores cumulative layout shift.
export function largestShiftWindow(shifts) {
  let best = 0, current = 0, windowStart = -Infinity, last = -Infinity;
  for (const shift of [...shifts].sort((a, b) => a.startTime - b.startTime)) {
    if (shift.hadRecentInput) continue;
    if (shift.startTime - last > 1000 || shift.startTime - windowStart > 5000) { current = 0; windowStart = shift.startTime; }
    current += shift.value;
    last = shift.startTime;
    best = Math.max(best, current);
  }
  return Math.round(best * 10000) / 10000;
}

// schema.org types anywhere in a JSON-LD value (@graph, nested objects, type lists).
export function jsonLdTypes(value, found = new Set()) {
  if (Array.isArray(value)) for (const item of value) jsonLdTypes(item, found);
  else if (plainObject(value)) {
    const type = value['@type'];
    for (const t of Array.isArray(type) ? type : [type]) if (typeof t === 'string') found.add(t.replace(/^https?:\/\/schema\.org\//, ''));
    for (const [key, child] of Object.entries(value)) if (key !== '@type') jsonLdTypes(child, found);
  }
  return found;
}

// WCAG 2.5.8 spacing exception: an undersized target passes when a 24px circle centred on it
// intersects no other target and no other undersized target's circle.
export function crowdedTargets(targets, min = 24) {
  const small = t => t.width < min - 0.5 || t.height < min - 0.5;
  const centre = t => ({ x: t.x + t.width / 2, y: t.y + t.height / 2 });
  const distanceToRect = (p, r) => Math.hypot(Math.max(r.x - p.x, 0, p.x - (r.x + r.width)), Math.max(r.y - p.y, 0, p.y - (r.y + r.height)));
  const failures = [];
  targets.forEach((target, i) => {
    if (!small(target)) return;
    const c = centre(target);
    const neighbour = targets.find((other, j) => j !== i && (distanceToRect(c, other) < min / 2 || (small(other) && Math.hypot(c.x - centre(other).x, c.y - centre(other).y) < min)));
    if (neighbour) failures.push({ ...target, neighbour: neighbour.sig });
  });
  return failures;
}

// Types Google treats as the business itself: review markup on them is self-serving and never shown.
const SELF_TYPES = new Set(['Organization', 'LocalBusiness', 'Corporation', 'ProfessionalService', 'NGO', 'EducationalOrganization']);
const isSelfType = type => SELF_TYPES.has(type) || /(?:Business|Organization|Store)$/.test(type);

// JSON-LD across one page's blocks: every @id defined once, every reference resolving to a node on
// the page, and no rating or review on the site's own organization.
export function jsonLdGraphIssues(values) {
  const defined = new Map(), refs = new Set(), problems = [];
  const visit = node => {
    if (Array.isArray(node)) { node.forEach(visit); return; }
    if (!plainObject(node)) return;
    const keys = Object.keys(node).filter(k => k !== '@context');
    if (typeof node['@id'] === 'string') {
      if (keys.length === 1) refs.add(node['@id']);
      else defined.set(node['@id'], (defined.get(node['@id']) ?? 0) + 1);
    }
    const types = [node['@type']].flat().filter(t => typeof t === 'string').map(t => t.replace(/^https?:\/\/schema\.org\//, ''));
    if (types.some(isSelfType) && (node.aggregateRating || node.review)) problems.push(`self-serving ${node.aggregateRating ? 'aggregateRating' : 'review'} on ${types.join('/')}`);
    for (const [key, child] of Object.entries(node)) if (key !== '@id' && key !== '@type') visit(child);
  };
  values.forEach(visit);
  for (const [id, count] of defined) if (count > 1) problems.push(`${id} is defined ${count} times`);
  for (const id of refs) if (!defined.has(id)) problems.push(`reference ${id} is not defined on the page`);
  return problems;
}

// Raw markdown markers left unstripped in a meta description (e.g. **bold**, leading # heading, [text](url)).
const DESCRIPTION_MARKDOWN_PATTERNS = [
  ['bold', /\*\*[^*\s]/],
  ['heading', /^\s{0,3}#{1,6}\s+\S/],
  ['link', /\[[^\]\n]+\]\((?:https?:\/\/|\/|#)[^)\s]*\)/i],
];

export function descriptionMarkdownIssues({ route, description = '' }) {
  const text = String(description ?? '');
  if (!text.trim()) return [];
  const issues = [];
  for (const [label, re] of DESCRIPTION_MARKDOWN_PATTERNS) {
    const match = text.match(re);
    if (match) {
      issues.push({
        kind: 'description-markdown',
        route,
        value: label,
        detail: `raw markdown in meta description: "${match[0].slice(0, 60)}"`,
      });
    }
  }
  return issues;
}

// Title and description against the route's limits. Noindex pages only need a title.
export function metadataIssues(measurement, limits) {
  const { route, title = '', description = '', noindex = false } = measurement;
  const issues = [];
  if (!title.trim()) issues.push({ kind: 'title', route, value: 'missing' });
  else if (title.length > limits.titleChars) issues.push({ kind: 'title', route, value: title.length, limit: limits.titleChars, detail: title });
  if (noindex) return issues;
  if (!description.trim()) issues.push({ kind: 'description', route, value: 'missing' });
  else if (description.length > limits.descriptionMaxChars) issues.push({ kind: 'description', route, value: description.length, limit: limits.descriptionMaxChars, detail: 'too long for search results' });
  else if (description.length < limits.descriptionMinChars) issues.push({ kind: 'description', route, value: `${description.length} < ${limits.descriptionMinChars}`, detail: 'too short to say what the page offers' });
  issues.push(...descriptionMarkdownIssues({ route, description }));
  return issues;
}

// Titles and descriptions shared by more than one indexable route.
export function duplicateIssues(measurements) {
  const issues = [];
  for (const key of ['title', 'description']) {
    const seen = new Map();
    for (const m of measurements) {
      if (m.noindex || !m[key]?.trim()) continue;
      seen.set(m[key], [...(seen.get(m[key]) ?? []), m.route]);
    }
    for (const [text, routes] of seen) if (routes.length > 1) issues.push({ kind: `duplicate-${key}`, route: routes[0], value: `${routes.length} routes`, detail: `${routes.join(', ')}: "${text.slice(0, 70)}"` });
  }
  return issues;
}

// SERP pixel widths measured in 20px Arial (<title>) and 14px Arial (meta description).
export function serpPixelIssues({ route, title = '', description = '', noindex = false }, measure, { titleMaxPx = SERP_TITLE_MAX_PX, descriptionMaxPx = SERP_DESCRIPTION_MAX_PX } = {}) {
  const issues = [];
  const t = String(title ?? '').trim();
  if (t) {
    const px = Math.round(measure(t, '20px Arial'));
    if (px > titleMaxPx) issues.push({ kind: 'title-pixels', route, value: px, limit: titleMaxPx, detail: `20px Arial: "${t.slice(0, 60)}"` });
  }
  if (!noindex) {
    const d = String(description ?? '').trim();
    if (d) {
      const px = Math.round(measure(d, '14px Arial'));
      if (px > descriptionMaxPx) issues.push({ kind: 'description-pixels', route, value: px, limit: descriptionMaxPx, detail: '14px Arial: too wide for search results' });
    }
  }
  return issues;
}

const TITLE_SEPARATORS = [' | ', ' - ', ' — ', ' · '];
const TITLE_SPLIT_RE = /(?: \| | - | — | · )/;

function splitTitleSuffix(title) {
  let bestIdx = -1, bestSep = '';
  for (const sep of TITLE_SEPARATORS) {
    const idx = title.lastIndexOf(sep);
    if (idx > bestIdx) { bestIdx = idx; bestSep = sep; }
  }
  if (bestIdx <= 0) return null;
  const suffix = title.slice(bestIdx + bestSep.length).trim();
  return suffix ? { sep: bestSep, suffix, full: `${bestSep}${suffix}` } : null;
}

// Cross-route title suffix consistency: flags doubled suffixes and routes missing or changing
// the suffix shared by most routes.
export function titleSuffixIssues(entries) {
  const valid = entries.filter(e => !e.noindex && String(e.title ?? '').trim());
  const issues = [];
  const doubled = new Set();
  const counts = new Map();
  const parsedByRoute = new Map();

  for (const entry of valid) {
    const t = String(entry.title).trim();
    const segments = t.split(TITLE_SPLIT_RE).map(s => s.trim()).filter(Boolean);
    if (segments.length >= 2 && segments[segments.length - 1].toLowerCase() === segments[segments.length - 2].toLowerCase()) {
      issues.push({ kind: 'title-suffix', route: entry.route, value: 'doubled suffix', detail: t });
      doubled.add(entry.route);
    }
    const parsed = splitTitleSuffix(t);
    parsedByRoute.set(entry, parsed);
    if (parsed) counts.set(parsed.full, (counts.get(parsed.full) ?? 0) + 1);
  }

  let dominant = null, dominantCount = 0;
  for (const [full, count] of counts) {
    if (count > dominantCount) { dominant = full; dominantCount = count; }
  }
  if (!dominant || dominantCount * 2 <= valid.length || dominantCount < 2) return issues;

  for (const entry of valid) {
    if (doubled.has(entry.route)) continue;
    const t = String(entry.title).trim();
    const parsed = parsedByRoute.get(entry);
    if (!parsed) issues.push({ kind: 'title-suffix', route: entry.route, value: 'missing suffix', detail: `"${t}" (most routes end with "${dominant}")` });
    else if (parsed.full !== dominant) issues.push({ kind: 'title-suffix', route: entry.route, value: 'different suffix', detail: `"${t}" (most routes end with "${dominant}")` });
  }
  return issues;
}

const PREVIEW_HOST_RE = /\.(?:workers|pages)\.dev$/i;

// Canonical or og:url pointing at a Workers/Pages preview host instead of the site's domain.
export function previewHostIssues({ route, canonical = '', ogUrl = '' }) {
  const issues = [];
  for (const [which, raw] of [['canonical', canonical], ['og:url', ogUrl]]) {
    const value = String(raw ?? '').trim();
    if (!value) continue;
    let host = '';
    try { host = new URL(value).hostname; } catch { continue; }
    if (PREVIEW_HOST_RE.test(host)) {
      issues.push({ kind: 'canonical-preview-host', route, value: `${which} -> ${host}`, detail: value.slice(0, 120) });
    }
  }
  return issues;
}

function normalizeComparableUrl(raw) {
  const value = String(raw ?? '').trim();
  if (!value) return null;
  try {
    const u = new URL(value);
    if (!['http:', 'https:'].includes(u.protocol)) return value;
    u.hash = '';
    u.hostname = u.hostname.toLowerCase();
    return u.href;
  } catch {
    return value;
  }
}

// Verify og:url matches <link rel="canonical"> when both are present.
export function canonicalOgUrlIssues({ route, canonical = '', ogUrl = '' }) {
  const normCanonical = normalizeComparableUrl(canonical);
  const normOgUrl = normalizeComparableUrl(ogUrl);
  if (!normCanonical || !normOgUrl || normCanonical === normOgUrl) return [];
  return [{
    kind: 'og-url-mismatch',
    route,
    value: 'og:url != canonical',
    detail: `canonical "${String(canonical).trim().slice(0, 120)}" vs og:url "${String(ogUrl).trim().slice(0, 120)}"`,
  }];
}

// True when any <meta name="robots"> content attribute contains noindex.
export function hasNoindexMeta(robotsContents = []) {
  return robotsContents.some((content) => /\bnoindex\b/i.test(String(content ?? '')));
}

const RUNTIME_GLITCH_RE = /(?<![\p{L}\p{N}_])(?:undefined|null|NaN)(?![\p{L}\p{N}_])|\[object Object\]/gu;

export function runtimeGlitchMatches(text) {
  if (!text) return [];
  const source = String(text);
  return [...source.matchAll(RUNTIME_GLITCH_RE)].map(m => ({
    token: m[0],
    index: m.index,
    context: source.slice(Math.max(0, m.index - 25), m.index + m[0].length + 25).replace(/\s+/g, ' ').trim(),
  }));
}

export function runtimeGlitchIssues({ route, title = '', text = '', attributes = [] }) {
  const issues = [];
  const seen = new Set();
  const check = (where, value) => {
    for (const hit of runtimeGlitchMatches(value)) {
      const key = `${where}\0${hit.token}`;
      if (seen.has(key)) continue;
      seen.add(key);
      issues.push({ kind: 'runtime-glitch', route, value: `"${hit.token}" in ${where}`, detail: hit.context });
    }
  };
  if (title) check('title', title);
  if (text) check('text', text);
  for (const entry of attributes) {
    if (entry?.value) check(entry.where || entry.attr || 'attribute', entry.value);
  }
  return issues;
}

export function isControlNamed({ text = '', ariaLabel = '', labelledByTexts = [], title = '', imgAlts = [], svgTitles = [] }) {
  if (String(text ?? '').trim()) return true;
  if (String(ariaLabel ?? '').trim()) return true;
  if (labelledByTexts.some(t => String(t ?? '').trim())) return true;
  if (String(title ?? '').trim()) return true;
  if (imgAlts.some(a => String(a ?? '').trim())) return true;
  if (svgTitles.some(t => String(t ?? '').trim())) return true;
  return false;
}

export function emptyControlIssues(route, controls) {
  return controls
    .filter(c => !isControlNamed(c))
    .map(c => ({ kind: 'empty-control', route, value: c.sig, detail: `${c.tag} has no visible text or accessible name` }));
}

export function headingOutlineIssues(route, headings) {
  const found = [];
  let previous = 0;
  for (const h of headings ?? []) {
    const level = Number(h?.level);
    if (!Number.isInteger(level) || level < 1 || level > 6) continue;
    const name = String(h.name ?? '').replace(/\s+/g, ' ').trim();
    if (!name) {
      found.push({ kind: 'empty-heading', route, value: h.sig, detail: `<h${level}> has no visible text or accessible name` });
      continue;
    }
    if (h.visible === false) continue;
    if (previous && level > previous + 1 && !h.inEditorial) {
      found.push({
        kind: 'heading-skip',
        route,
        value: `h${previous} → h${level}${name ? ` "${name}"` : ''}`,
        detail: `heading outline jumps from level ${previous} to ${level}; keep levels sequential (use h${previous + 1})`,
      });
    }
    previous = level;
  }
  return found;
}

// Pre-consent / compliance classification helpers.
export function preConsentCookieIssues(route, cookies, allowCookies = []) {
  const allowed = new Set(allowCookies.map(s => String(s ?? '').trim()).filter(Boolean));
  const flagged = cookies.filter(c => c?.name && !allowed.has(c.name));
  if (!flagged.length) return [];
  const names = [...new Set(flagged.map(c => c.name))];
  return [{ kind: 'pre-consent-cookie', route, value: names.join(', '), detail: `${flagged.length} cookie${flagged.length === 1 ? '' : 's'} set before consent (${names.join(', ')})` }];
}

export function classifyThirdPartyRequests({ route, siteOrigin, requestUrls = [], allowOrigins = [] }) {
  let baseOrigin;
  try { baseOrigin = new URL(siteOrigin).origin; } catch { baseOrigin = siteOrigin; }
  const allowed = new Set();
  for (const raw of allowOrigins) {
    try { allowed.add(new URL(raw).origin); } catch {}
  }
  const thirdParty = new Set();
  const allowedSeen = new Set();
  for (const raw of requestUrls) {
    if (!/^https?:\/\//i.test(String(raw ?? ''))) continue;
    let origin;
    try { origin = new URL(raw).origin; } catch { continue; }
    if (origin === baseOrigin) continue;
    if (allowed.has(origin)) allowedSeen.add(origin);
    else thirdParty.add(origin);
  }
  const thirdPartyOrigins = [...thirdParty].sort();
  const issues = thirdPartyOrigins.length
    ? [{ kind: 'pre-consent-third-party', route, value: thirdPartyOrigins.join(', '), detail: `${thirdPartyOrigins.length} third-party origin${thirdPartyOrigins.length === 1 ? '' : 's'} requested before consent` }]
    : [];
  return { issues, thirdPartyOrigins, allowedOriginsSeen: [...allowedSeen].sort() };
}

const CONSENT_CONTEXT_RE = /\b(?:cookie|cookies|consent|consentement|gdpr|rgpd|cmp|privacy|confidentialit|datenschutz|privacidad|témoin|témoins|traceur|traceurs|tracker|trackers)\b/iu;
const REFUSE_RE = /\b(?:decline|refuse|reject(?:\s+all)?|deny(?:\s+all)?|disagree|opt[\s-]?out|necessary\s+only|essential\s+only|only\s+necessary|only\s+essential|continue\s+without\s+(?:accepting|agreeing|cookies)|tout\s+refuser|refuser(?:\s+tout)?|continuer\s+sans\s+accepter|nécessaires?\s+uniquement|uniquement\s+(?:les\s+)?(?:cookies\s+)?nécessaires|seulement\s+les\s+essentiels|ablehnen|alle\s+ablehnen|nur\s+(?:notwendige|essenzielle)|rechazar(?:\s+todo)?)\b/iu;
const ACCEPT_RE = /\b(?:accept(?:\s+all)?|allow(?:\s+all)?|agree(?:\s+to\s+all)?|i\s+agree|got\s+it|ok(?:ay)?|tout\s+accepter|accepter(?:\s+tout)?|j['’]accepte|autoriser(?:\s+tout)?|alle\s+akzeptieren|akzeptieren|einverstanden|aceptar(?:\s+todo)?)\b/iu;

export function consentBannerIssues(route, banners = []) {
  const issues = [];
  for (const banner of banners) {
    const contextText = `${banner.hint ?? ''} ${banner.text ?? ''}`;
    if (!CONSENT_CONTEXT_RE.test(contextText)) continue;
    const labels = (banner.controls ?? []).map(c => [c.text, c.ariaLabel, c.title].filter(Boolean).join(' '));
    const hasRefuse = labels.some(label => REFUSE_RE.test(label));
    const hasAccept = labels.some(label => ACCEPT_RE.test(label) && !REFUSE_RE.test(label));
    if (hasAccept && !hasRefuse) {
      issues.push({ kind: 'consent-no-refuse', route, value: banner.sig || 'consent banner', detail: 'visible consent banner has an accept control without a refuse/decline/reject control' });
    }
  }
  return issues;
}

const ANALYTICS_URL_RE = /(?:google-analytics\.com|googletagmanager\.com|analytics\.google\.com|plausible\.io|umami\.is|usefathom\.com|cloudflareinsights\.com|clarity\.ms|hotjar\.com|matomo|piwik|posthog|mixpanel|amplitude|segment\.(?:io|com)|simpleanalytics|pirsch\.io|goatcounter|heap\.io|heapanalytics|fullstory|rudderstack|snowplow|doubleclick\.net|connect\.facebook\.net|fbevents|bat\.bing\.com|\/gtag\/js|\/gtm\.js|\/api\/event\b|\/api\/send\b|\/beacon\b|\/collect\b|\/telemetry\b|analytics)/i;
const PRIVACY_LINK_RE = /privacy|confidentialit|datenschutz|privacidad/i;

export function isAnalyticsUrl(url) {
  return ANALYTICS_URL_RE.test(String(url ?? ''));
}

export function privacyLinkIssues({ route, hasForm = false, requestUrls = [], analyticsUrls = null, links = [] }) {
  const analytics = analyticsUrls ?? requestUrls.filter(isAnalyticsUrl);
  if (!hasForm && !analytics.length) return [];
  const hasPrivacyLink = links.some(link => PRIVACY_LINK_RE.test(String(link?.href ?? '')) || PRIVACY_LINK_RE.test(String(link?.text ?? '')));
  if (hasPrivacyLink) return [];
  const reason = hasForm && analytics.length ? 'a form and analytics requests' : hasForm ? 'a form' : 'analytics requests';
  return [{ kind: 'missing-privacy-link', route, value: reason, detail: `page has ${reason} but no link matching privacy/confidentialit/datenschutz/privacidad` }];
}

export const kb = bytes => Math.round(bytes / 102.4) / 10;
const median = values => { const s = [...values].sort((a, b) => a - b); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : 0; };
const roundUp = (value, step) => Math.ceil(value / step) * step;

// Weight issues for one route's measurements against its limits.
export function weightIssues(route, m, limits) {
  const issues = [];
  const over = (kind, value, limit, detail) => { if (value > limit) issues.push({ kind, route, value, limit, detail }); };
  over('html-weight', m.htmlKB, limits.htmlKB, 'HTML document, decoded KB');
  over('inline-css-weight', m.inlineCssKB, limits.inlineCssKB, 'inline <style> blocks together, KB');
  over('script-weight', m.scriptKB, limits.scriptKB, 'scripts loaded, decoded KB');
  over('images-weight', m.imagesKB, limits.imagesKB, 'images loaded before scrolling, decoded KB');
  if (Number.isFinite(m.firstScreenKB) && Number.isFinite(limits.firstScreenKB)) {
    over('first-screen-kb', m.firstScreenKB, limits.firstScreenKB, 'initial decoded transfer before scroll, KB');
  }
  if (m.largestImage) over('image-weight', m.largestImage.kb, limits.imageKB, m.largestImage.url);
  if (m.lcpImage) over('lcp-image-weight', m.lcpImage.kb, limits.lcpImageKB, m.lcpImage.url);
  over('font-preloads', m.fontPreloads.length, limits.fontPreloads, m.fontPreloads.map(f => f.url).join(', '));
  for (const font of m.fontPreloads) {
    if (!/\.woff2(?:[?#]|$)/i.test(font.url)) issues.push({ kind: 'font-preload-format', route, value: font.url, limit: 'woff2', detail: 'preload only woff2 fonts' });
    if (font.kb > limits.fontFileKB) issues.push({ kind: 'font-preload-weight', route, value: font.kb, limit: limits.fontFileKB, detail: font.url });
  }
  return issues;
}

// A budget written from measurements: the median route plus 25% (never below the defaults), with an
// entry for each route above that.
export function initBudget(measurements, existing = null) {
  const hasFirstScreen = measurements.some(m => Number.isFinite(m.firstScreenKB));
  const step = {
    htmlKB: 10,
    inlineCssKB: 5,
    scriptKB: 10,
    imagesKB: 50,
    imageKB: 50,
    lcpImageKB: 25,
    ...(hasFirstScreen ? { firstScreenKB: 50 } : {}),
  };
  const valueOf = (m, key) => key === 'imageKB' ? m.largestImage?.kb ?? 0 : key === 'lcpImageKB' ? m.lcpImage?.kb ?? 0 : m[key];
  const limits = { ...DEFAULT_LIMITS };
  if (!hasFirstScreen) delete limits.firstScreenKB;
  for (const key of Object.keys(step)) {
    const values = measurements.map(m => valueOf(m, key)).filter(Number.isFinite);
    limits[key] = Math.max(DEFAULT_LIMITS[key], roundUp(median(values) * 1.25, step[key]));
  }
  const pages = {};
  for (const m of measurements) {
    const own = {};
    for (const key of Object.keys(step)) {
      const value = valueOf(m, key);
      if (Number.isFinite(value) && value > limits[key]) own[key] = roundUp(value * 1.25, step[key]);
    }
    if (Object.keys(own).length) pages[m.route] = { _why: `Set by --init from what this page weighed (${Object.entries(own).map(([k]) => `${k} ${valueOf(m, k)}`).join(', ')}). Say why it must be heavier, or make it lighter.`, ...own };
  }
  return {
    _comment: 'The site\'s own page budget for npm run check:quality (decoded KB; layoutShift is a CLS score). limits apply to every route, pages override keys for one route with the reason in _why, jsonLd lists the schema.org types a route must carry, islands lists routes that may hydrate components. Tighten it over time.',
    limits,
    pages: { ...(existing?.pages ?? {}), ...pages },
    jsonLd: existing?.jsonLd ?? {},
    islands: existing?.islands ?? [],
    ...(existing?.copy?.length ? { copy: existing.copy.map(({ pattern, flags, why }) => ({ pattern, flags, ...(why ? { why } : {}) })) } : {}),
    ...(existing?.copyAllow?.length ? { copyAllow: existing.copyAllow } : {}),
    ...(existing?.copyTerms && Object.keys(existing.copyTerms).length ? { copyTerms: existing.copyTerms } : {}),
    ...(existing?.copyTells === false ? { copyTells: false } : {}),
  };
}

export function formatIssue(issue) {
  const where = issue.width ? `${issue.route} @${issue.width}` : issue.route;
  const amount = issue.limit !== undefined ? ` ${issue.value} > ${issue.limit}` : issue.value !== undefined ? ` ${issue.value}` : '';
  return `${issue.kind.padEnd(22)} ${where}${amount}${issue.detail ? `  (${issue.detail})` : ''}`;
}
