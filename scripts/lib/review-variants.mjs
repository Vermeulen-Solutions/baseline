import { randomInt } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { detectMotionTier, selectLayouts } from '../design-layout.mjs';
import { VAGUE_CONTROL_LABELS } from '../copy-tells.mjs';
import { patterns as SECTION_PATTERNS } from './layout-grammars/story-sequence.mjs';

export const VARIANTS_DIR_NAME = 'review-variants';
export const MAX_VARIANT_HTML_BYTES = 64 * 1024;
export const MAX_VARIANT_CSS_BYTES = 48 * 1024;
export const REMIX_INTENT_TAGS = Object.freeze([
  'Bolder',
  'Calmer',
  'Asymmetric',
  'Editorial',
  'Tighter',
  'More spacious',
  'High contrast',
  'Cardless',
]);

const REMIX_ID_RE = /^[a-zA-Z0-9-]{1,64}$/;
const VARIANT_KEY_RE = /^[a-z]$/;
const GRAMMAR_ID_RE = /^[a-zA-Z0-9_-]{1,40}$/;
const ALLOWED_DECISIONS = new Set(['keep', 'discard', 'iterate']);

const HERO_SIGNAL_RE = /(?:^|[\s.#_/:,-])(hero|opening|masthead|banner|above-fold|intro-stage)(?:$|[\s.#_/:,-])/i;

function fnvSeed(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i += 1) {
    h = Math.imul(h ^ str.charCodeAt(i), 0x01000193) >>> 0;
  }
  return h >>> 0;
}

function matrixToAreas(matrix) {
  return String(matrix || '')
    .split('/')
    .map((row) => `"${row.split('').join(' ')}"`)
    .join(' ');
}

function preferredSectionParts({ sectionType = '', sectionLabel = '', sectionSelector = '', intentTags = [], tier = null }) {
  const probe = `${sectionType} ${sectionLabel} ${sectionSelector} ${intentTags.join(' ')}`.toLowerCase();
  const list = [];
  const push = (...parts) => {
    for (const p of parts) {
      if (!list.includes(p)) list.push(p);
    }
  };
  if (tier === 'impression') {
    if (/(cta|call to action|contact|closing|footer|curtain|newsletter)/i.test(probe)) {
      push('curtain', 'finish', 'stage', 'aside', 'wide');
    } else if (/(faq|index|list|schedule|pricing|comparison|ledger|roster)/i.test(probe)) {
      push('index', 'rows', 'shelf', 'diptych', 'spread');
    } else {
      push('stage', 'diptych', 'spread', 'index', 'wide', 'edge', 'detail');
    }
  } else if (/(cta|call to action|contact|closing|footer|newsletter)/i.test(probe)) {
    push('finish', 'curtain', 'aside', 'wide', 'edge');
  } else if (/(faq|index|list|schedule|pricing|comparison|table|ledger)/i.test(probe)) {
    push('rows', 'index', 'shelf', 'pair', 'spread', 'aside');
  } else if (/(gallery|photo|reviews|proof|testimonial|team|portfolio|work)/i.test(probe)) {
    push('pair', 'diptych', 'spread', 'detail', 'wide', 'edge');
  } else if (/(feature|split|process|metrics|facts|asymmetric|service)/i.test(probe)) {
    push('edge', 'spread', 'work', 'diptych', 'detail', 'pair');
  } else if (/(cardless|editorial|calmer)/i.test(probe)) {
    push('wide', 'aside', 'rows', 'spread', 'detail', 'edge');
  } else {
    push('wide', 'edge', 'spread', 'pair', 'detail', 'aside', 'diptych', 'work');
  }
  // Ensure every valid section part is reachable as a fallback.
  for (const [, [part]] of Object.entries(SECTION_PATTERNS)) push(part);
  return list;
}

/**
 * Deals `count` (2 or 3) structurally divergent `design:layout` blueprints onto a remix or insert request.
 * Guarantees distinct layout families/parts whenever the catalogue provides enough candidates.
 */
export function dealVariantGrammars({
  count = 3,
  kind = 'remix',
  sectionType = '',
  sectionSelector = '',
  sectionLabel = '',
  intentTags = [],
  avoid = [],
  tier = undefined,
  seed = undefined,
  cwd = process.cwd(),
} = {}) {
  const clampedCount = Math.max(1, Math.min(4, Number(count) || 3));
  const resolvedSeed = Number.isInteger(Number(seed)) && Number(seed) >= 0
    ? Number(seed)
    : randomInt(2 ** 31);
  const avoidSet = new Set((Array.isArray(avoid) ? avoid : []).map((s) => String(s ?? '').trim()).filter(Boolean));
  const resolvedTier = tier === undefined
    ? detectMotionTier(path.join(cwd, 'AGENTS.md'))
    : (tier === null ? null : String(tier).trim().toLowerCase());

  const targetText = `${sectionSelector} ${sectionLabel}`;
  const isHeroOpening = kind === 'remix'
    && (HERO_SIGNAL_RE.test(targetText) || (/first-of-type\b/i.test(sectionSelector) && !/(footer|contact|faq|pricing|cta)/i.test(targetText)));

  const keys = ['a', 'b', 'c', 'd'];

  if (isHeroOpening) {
    let layoutRes = selectLayouts({ kind: 'site', tier: resolvedTier, count: 6, avoid: [...avoidSet], seed: resolvedSeed, cwd });
    if (layoutRes.openings.length < clampedCount && avoidSet.size > 0) {
      layoutRes = selectLayouts({ kind: 'site', tier: resolvedTier, count: 6, avoid: [], seed: resolvedSeed, cwd });
    }
    const picked = [];
    const seenFamily = new Set();
    const seenIds = new Set();
    // First pass: maximize structural divergence by picking distinct opening families.
    for (const op of layoutRes.openings) {
      if (picked.length >= clampedCount) break;
      if (seenFamily.has(op.family) || seenIds.has(op.id)) continue;
      seenFamily.add(op.family);
      seenIds.add(op.id);
      picked.push(op);
    }
    // Second pass: fill remaining slots with distinct opening IDs if needed.
    for (const op of layoutRes.openings) {
      if (picked.length >= clampedCount) break;
      if (seenIds.has(op.id)) continue;
      seenIds.add(op.id);
      picked.push(op);
    }
    return picked.map((op, idx) => ({
      key: keys[idx],
      id: op.id,
      source: 'opening',
      part: op.family,
      note: String(op.hint || op.opening || '').trim().slice(0, 140),
      desktopAreas: String(op.desktop?.areas || '').trim().slice(0, 120),
      phoneAreas: String(op.phone?.areas || '').trim().slice(0, 120),
      ...(op.desktop?.columns ? { desktopColumns: String(op.desktop.columns).trim().slice(0, 80) } : {}),
    }));
  }

  // Group section patterns by structural `part` so every variant gets a different architecture.
  const byPart = new Map();
  for (const [id, [part, note, wide, narrow]] of Object.entries(SECTION_PATTERNS)) {
    if (!byPart.has(part)) byPart.set(part, []);
    byPart.get(part).push({ id, part, note, wide, narrow });
  }

  const orderedParts = preferredSectionParts({ sectionType, sectionLabel, sectionSelector, intentTags, tier: resolvedTier })
    .filter((p) => byPart.has(p));

  // Take a top contextual slice (at least clampedCount + 2 parts) and rotate deterministically by seed
  // so repeated runs explore genuinely different structural combinations while staying context-relevant.
  const poolSize = Math.min(orderedParts.length, Math.max(clampedCount + 3, 6));
  const pool = orderedParts.slice(0, poolSize);
  let prng = fnvSeed(`${kind}|${sectionType}|${sectionSelector}|${resolvedTier ?? 'default'}|${resolvedSeed}`);
  const nextRand = () => {
    prng = (Math.imul(prng, 1664525) + 1013904223) >>> 0;
    return prng / 4294967296;
  };
  const rankedParts = pool
    .map((part, idx) => ({ part, score: nextRand() + (idx < clampedCount ? 0.15 : 0) }))
    .sort((a, b) => b.score - a.score)
    .map((row) => row.part);
  for (const part of orderedParts.slice(poolSize)) rankedParts.push(part);

  const dealt = [];
  const usedIds = new Set();
  for (const part of rankedParts) {
    if (dealt.length >= clampedCount) break;
    const allInPart = byPart.get(part) || [];
    const fresh = allInPart.filter((item) => !avoidSet.has(item.id) && !usedIds.has(item.id));
    const candidates = fresh.length ? fresh : allInPart.filter((item) => !usedIds.has(item.id));
    if (!candidates.length) continue;
    const chosen = candidates[Math.floor(nextRand() * candidates.length)];
    usedIds.add(chosen.id);
    dealt.push({
      key: keys[dealt.length],
      id: chosen.id,
      source: 'section',
      part: chosen.part,
      note: String(chosen.note || '').trim().slice(0, 140),
      desktopAreas: matrixToAreas(chosen.wide).slice(0, 120),
      phoneAreas: matrixToAreas(chosen.narrow).slice(0, 120),
    });
  }
  return dealt;
}

export function isValidRemixId(id) {
  return typeof id === 'string' && REMIX_ID_RE.test(id);
}

export function isValidVariantKey(key) {
  return typeof key === 'string' && VARIANT_KEY_RE.test(key);
}

export function sanitizeVariantHtml(raw) {
  let html = String(raw ?? '');
  if (Buffer.byteLength(html, 'utf8') > MAX_VARIANT_HTML_BYTES) {
    throw Error(`Variant HTML exceeds ${MAX_VARIANT_HTML_BYTES} bytes.`);
  }
  html = html
    .replace(/<(script|iframe|object|embed|style|link|meta|base)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '')
    .replace(/<(script|iframe|object|embed|style|link|meta|base)\b[^>]*\/?>/gi, '')
    .replace(/\s+on[a-z0-9_-]*\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/\b(href|src|action|formaction|xlink:href)\s*=\s*("|\')\s*(?:javascript:|vbscript:|data\s*:\s*text\/html)[\s\S]*?\2/gi, '$1=$2#$2')
    .replace(/\b(href|src|action|formaction|xlink:href)\s*=\s*(?:javascript:|vbscript:|data\s*:\s*text\/html)[^\s>]+/gi, '$1="#"');
  return html.trim();
}

function stripCssComments(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, '');
}

function extractKeyframes(css) {
  const keyframes = [];
  const names = new Set();
  let out = '';
  let i = 0;
  const re = /@(?:-webkit-)?keyframes\s+([a-zA-Z_-][a-zA-Z0-9_-]*)\s*\{/g;
  let match;
  while ((match = re.exec(css)) !== null) {
    out += css.slice(i, match.index);
    const startBrace = re.lastIndex - 1;
    let depth = 0;
    let end = startBrace;
    for (; end < css.length; end++) {
      if (css[end] === '{') depth += 1;
      else if (css[end] === '}') {
        depth -= 1;
        if (depth === 0) break;
      }
    }
    if (depth !== 0) throw Error('Unclosed @keyframes block in variant CSS.');
    const origName = match[1];
    names.add(origName);
    keyframes.push({ origName, block: css.slice(match.index, end + 1) });
    i = end + 1;
    re.lastIndex = i;
  }
  out += css.slice(i);
  return { rest: out, keyframes, names };
}

function findForbiddenGlobalSelector(css) {
  const cleaned = stripCssComments(css);
  // Inspect top-level and at-rule selector headers before `{`.
  let i = 0;
  let buf = '';
  while (i < cleaned.length) {
    const ch = cleaned[i];
    if (ch === '{') {
      const prelude = buf.trim();
      buf = '';
      if (prelude && !prelude.startsWith('@')) {
        for (const sel of prelude.split(',')) {
          const s = sel.trim();
          if (/^(?:html|body|:root)(?:$|[.#:\[\s>+~])/i.test(s)) {
            return s;
          }
        }
      }
    } else if (ch === '}' || ch === ';') {
      buf = '';
    } else {
      buf += ch;
    }
    i += 1;
  }
  return null;
}

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function scopeVariantCss(rawCss, remixId, key) {
  if (!isValidRemixId(remixId)) throw Error('Invalid remix id.');
  if (!isValidVariantKey(key)) throw Error('Invalid variant key (use a-z).');
  const css = String(rawCss ?? '').trim();
  if (Buffer.byteLength(css, 'utf8') > MAX_VARIANT_CSS_BYTES) {
    throw Error(`Variant CSS exceeds ${MAX_VARIANT_CSS_BYTES} bytes.`);
  }
  if (!css) return '';

  const { rest, keyframes, names } = extractKeyframes(css);
  const bad = findForbiddenGlobalSelector(rest);
  if (bad) {
    throw Error(`Forbidden global selector "${bad}" in variant CSS. Scope styles to the section instead.`);
  }

  const scopePrefix = `br-${remixId}-${key}-`;
  const hoisted = keyframes.map(({ origName, block }) => (
    block.replace(
      new RegExp(`(@(?:-webkit-)?keyframes\\s+)${escapeRegExp(origName)}(\\s*\\{)`),
      `$1${scopePrefix}${origName}$2`,
    )
  ));

  let scopedBody = rest.trim();
  if (names.size > 0 && scopedBody) {
    for (const origName of names) {
      const nameRe = new RegExp(`(^|[\\s,])${escapeRegExp(origName)}(?=$|[\\s,;])`, 'g');
      scopedBody = scopedBody.replace(
        /(animation(?:-name)?\s*:\s*)([^;}\n]+)/gi,
        (_full, prop, val) => `${prop}${val.replace(nameRe, `$1${scopePrefix}${origName}`)}`,
      );
    }
  }

  const parts = [...hoisted];
  if (scopedBody) {
    parts.push(`@scope ([data-br-variant="${remixId}:${key}"]) {\n${scopedBody}\n}`);
  }
  return parts.join('\n\n');
}

function writeAtomic(filePath, content) {
  const dir = path.dirname(filePath);
  mkdirSync(dir, { recursive: true });
  const tmp = path.join(dir, `.${path.basename(filePath)}.${process.pid}.${Date.now()}.tmp`);
  writeFileSync(tmp, content, 'utf8');
  renameSync(tmp, filePath);
}

export function variantsRootFor(storeDir) {
  return path.join(path.resolve(storeDir), VARIANTS_DIR_NAME);
}

function manifestPathFor(storeDir, id) {
  return path.join(variantsRootFor(storeDir), id, 'manifest.json');
}

export function listVariantManifests(storeDir) {
  const root = variantsRootFor(storeDir);
  if (!existsSync(root)) return [];
  const manifests = [];
  let entries = [];
  try { entries = readdirSync(root, { withFileTypes: true }); } catch { return []; }
  for (const entry of entries) {
    if (!entry.isDirectory() || !isValidRemixId(entry.name)) continue;
    const mp = path.join(root, entry.name, 'manifest.json');
    if (!existsSync(mp)) continue;
    try {
      const parsed = JSON.parse(readFileSync(mp, 'utf8'));
      if (parsed && isValidRemixId(parsed.id) && Array.isArray(parsed.variants)) {
        manifests.push(parsed);
      }
    } catch {
      // Ignore corrupt manifest entries safely
    }
  }
  manifests.sort((a, b) => String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || '')));
  return manifests;
}

export function readVariantBundle(storeDir, id, key) {
  if (!isValidRemixId(id) || !isValidVariantKey(key)) throw Error('Invalid variant identifier.');
  const mp = manifestPathFor(storeDir, id);
  if (!existsSync(mp)) return null;
  const manifest = JSON.parse(readFileSync(mp, 'utf8'));
  const entry = manifest.variants?.find((item) => item.key === key);
  if (!entry) return null;
  const dir = path.join(variantsRootFor(storeDir), id);
  const htmlPath = path.join(dir, `${key}.html`);
  const cssPath = path.join(dir, `${key}.css`);
  if (!existsSync(htmlPath)) return null;
  const html = sanitizeVariantHtml(readFileSync(htmlPath, 'utf8'));
  const css = existsSync(cssPath) ? readFileSync(cssPath, 'utf8') : '';
  const scopedCss = scopeVariantCss(css, id, key);
  return { manifest, entry, key, html, css, scopedCss };
}

const COMMON_MOJIBAKE_RE = /(?:Ã[\x80-\xBF]|â€[™“”–—•…]|Â[·\u00A0°©®])/;

export function detectMojibake(raw, label = 'input') {
  const str = String(raw ?? '');
  const replacementMatches = str.match(/\uFFFD/g);
  if (replacementMatches?.length) {
    return {
      fatal: true,
      count: replacementMatches.length,
      message: `${label} contains ${replacementMatches.length} UTF-8 replacement character(s) (U+FFFD / "\\uFFFD"). Write variant files as UTF-8 (for example Node fs.writeFileSync(file, text, "utf8") or PowerShell [IO.File]::WriteAllText(file, text, [Text.UTF8Encoding]::new($false))), not Windows PowerShell Set-Content default ANSI encoding.`,
    };
  }
  const mojibakeMatch = COMMON_MOJIBAKE_RE.exec(str);
  if (mojibakeMatch) {
    return {
      fatal: false,
      count: 1,
      message: `${label} contains likely UTF-8/Windows-1252 mojibake ("${mojibakeMatch[0]}"); write variant files with explicit UTF-8 encoding.`,
    };
  }
  return null;
}

const MINOR_VARIANT_TITLE_WORDS = new Set([
  'of', 'the', 'and', 'for', 'in', 'on', 'to', 'a', 'an', 'at', 'by', 'or', 'vs',
  'de', 'du', 'des', 'et', 'la', 'le', 'les', 'à', 'en', 'pour', 'au', 'aux', 'un', 'une', 'ou', 'par', 'sur', 'avec', 'sans',
]);

function isVariantTitleCaseHeading(heading) {
  const rawTokens = String(heading ?? '').trim().split(/[\s/]+/u).filter(Boolean);
  if (rawTokens.length < 3) return false;
  let eligible = 0;
  let capitalized = 0;
  for (const rawToken of rawTokens) {
    let token = rawToken.replace(/^[\p{P}\p{S}]+|[\p{P}\p{S}]+$/gu, '');
    token = token.replace(/^(?:[dlcmnstj]|qu)'/iu, '');
    if (!token) continue;
    if (/^[\d.,:%+-]+$/u.test(token)) continue;
    if (/^[\p{Lu}\d]{2,}$/u.test(token) && /\p{Lu}{2}/u.test(token)) continue;
    if (/\p{Ll}\p{Lu}/u.test(token)) continue;
    if (MINOR_VARIANT_TITLE_WORDS.has(token.toLowerCase())) continue;
    eligible += 1;
    if (/^\p{Lu}\p{Ll}/u.test(token)) capitalized += 1;
  }
  return eligible >= 3 && capitalized >= 3 && (capitalized / eligible) >= 0.8;
}

function stripTagsAndSpaces(raw) {
  return String(raw ?? '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/[‘’ʼ]/gu, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

export function checkVariantQuality(rawCss, rawHtml = '', options = {}) {
  const warnings = [];
  const cleaned = stripCssComments(String(rawCss ?? ''));
  const html = String(rawHtml ?? '');
  const htmlMojibake = detectMojibake(html, 'Variant HTML');
  if (htmlMojibake) warnings.push(htmlMojibake.message);
  const cssMojibake = detectMojibake(rawCss, 'Variant CSS');
  if (cssMojibake) warnings.push(cssMojibake.message);
  if (options?.strippedScripts === true || /<script\b/i.test(html)) {
    warnings.push('Inline <script> tags are stripped from variant HTML; use CSS or host behaviours instead.');
  }
  const htmlSafe = html
    .replace(/<script\b[\s\S]*?(?:<\/script\s*>|$)/gi, ' ')
    .replace(/<style\b[\s\S]*?(?:<\/style\s*>|$)/gi, ' ');
  const hasResponsiveRule = /@(?:media|container)\s*\(/i.test(cleaned) || /\bauto-(?:fit|fill)\b/i.test(cleaned);

  if (cleaned.trim()) {
    // 1. Fixed multi-column CSS grid without responsive fallback.
    const hasFixedMultiCol = /grid-template-columns\s*:\s*repeat\(\s*(?:[2-9]|\d{2,})\s*,/i.test(cleaned)
      || /grid-template-columns\s*:\s*(?:minmax\([^)]+\)|[\d.]+(?:fr|px|rem|em|%|ch)|auto)(?:\s+(?:minmax\([^)]+\)|[\d.]+(?:fr|px|rem|em|%|ch)|auto))+/i.test(cleaned);
    if (hasFixedMultiCol && !hasResponsiveRule) {
      warnings.push('Fixed multi-column grid detected without @media, @container, auto-fit, or auto-fill fallback for mobile viewports.');
    }

    // 2. Unwrapped display:flex row without responsive fallback.
    const hasFlexRow = /display\s*:\s*flex\b/i.test(cleaned) && !/flex-wrap\s*:\s*wrap\b/i.test(cleaned) && !/flex-direction\s*:\s*column\b/i.test(cleaned);
    if (hasFlexRow && !hasResponsiveRule && /<(?:article|li|div|a)\b/i.test(htmlSafe)) {
      warnings.push('Unwrapped flex layout detected without flex-wrap: wrap, flex-direction: column, or @media/@container fallback.');
    }

    // 3. Hardcoded wide width/min-width that can overflow 390px phone screens.
    const wideMatches = [...cleaned.matchAll(/(?:^|[;{\s])(min-width|width)\s*:\s*(\d{3,4})px\b/gi)];
    const badWide = wideMatches.find((m) => Number(m[2]) >= 420 && !(m[1].toLowerCase() === 'width' && /max-width\s*:\s*100%/i.test(cleaned)));
    if (badWide && !hasResponsiveRule) {
      warnings.push(`Fixed ${badWide[1]}: ${badWide[2]}px can overflow 390px viewports without max-width: 100% or a responsive fallback.`);
    }

    // 4. Animations without prefers-reduced-motion fallback.
    const hasMotion = /@(?:-webkit-)?keyframes\b|\banimation(?:-name)?\s*:/i.test(cleaned);
    if (hasMotion && !/prefers-reduced-motion\s*:\s*reduce/i.test(cleaned)) {
      warnings.push('CSS animation detected without a @media (prefers-reduced-motion: reduce) fallback.');
    }

    // 5. Hardcoded colors when zero site color tokens are referenced.
    const hasHardcodedColor = /#[0-9a-f]{3,8}\b|\b(?:oklch|oklab|rgba?|hsla?)\s*\(/i.test(cleaned);
    const usesColorToken = /var\(\s*--color-/i.test(cleaned);
    if (hasHardcodedColor && !usesColorToken) {
      warnings.push('Hardcoded color literals found with no var(--color-*) tokens; prefer existing site palette tokens.');
    }
  }

  // 6. Reused common site class names on root element can collide with parent rules over @scope.
  const rootClassMatch = htmlSafe.match(/^\s*<[a-z][a-z0-9-]*\b[^>]*\bclass\s*=\s*["']([^"']+)["']/i);
  if (rootClassMatch) {
    const classes = rootClassMatch[1].split(/\s+/).filter(Boolean);
    const collision = classes.find((c) => /^(?:hero|features|services|pricing|cards|testimonials|faq|cta|site-header|site-footer)$/i.test(c));
    if (collision) {
      warnings.push(`Root wrapper class ".${collision}" may collide with the host stylesheet over @scope; prefer a prefixed class.`);
    }
  }

  // 7. Vague CTA labels on buttons and links (shared EN/FR label sets from copy-tells.mjs).
  const seenVague = new Set();
  for (const m of htmlSafe.matchAll(/<(a|button)\b[^>]*>([\s\S]*?)<\/\1\s*>/gi)) {
    const rawLabel = stripTagsAndSpaces(m[2]);
    const stripped = rawLabel.replace(/[\s→›»➜↗.!?:;,…]+$/gu, '').replace(/\s+/g, ' ').trim();
    const key = stripped.toLowerCase();
    if (!key || seenVague.has(key)) continue;
    if (VAGUE_CONTROL_LABELS.en.has(key) || VAGUE_CONTROL_LABELS.fr.has(key)) {
      seenVague.add(key);
      warnings.push(`Vague CTA label "${stripped}" in variant HTML; name the specific verb and object.`);
    }
  }

  // 8. Title Case headings (h1-h3 with >= 3 major words).
  const seenHeadings = new Set();
  for (const m of htmlSafe.matchAll(/<h[1-3]\b[^>]*>([\s\S]*?)<\/h[1-3]\s*>/gi)) {
    const headingText = stripTagsAndSpaces(m[1]);
    if (!headingText || seenHeadings.has(headingText)) continue;
    if (isVariantTitleCaseHeading(headingText)) {
      seenHeadings.add(headingText);
      warnings.push(`Title Case heading "${headingText}" in variant HTML; use sentence case.`);
    }
  }

  // 9. Shader surfaces with custom shader/motion CSS must declare prefers-reduced-motion handling.
  if (
    /\bdata-shader-surface\b/i.test(htmlSafe)
    && cleaned.trim()
    && /(?:--shader-[a-z0-9-]+|@(?:-webkit-)?keyframes\b|\banimation(?:-name)?\s*:|\btransition\s*:)/i.test(cleaned)
    && !/prefers-reduced-motion\s*:\s*reduce/i.test(cleaned)
  ) {
    warnings.push('Variant uses data-shader-surface with custom shader or motion CSS without @media (prefers-reduced-motion: reduce) handling.');
  }

  return warnings;
}

export function checkVariantResponsiveness(rawCss) {
  return checkVariantQuality(rawCss).filter((w) => /multi-column grid/i.test(w));
}

export async function verifyVariantRendered({ html, css, remixId, key, url = null, sectionSelector = '' }) {
  let chromium;
  try {
    const pw = await import('@playwright/test');
    chromium = pw.chromium;
  } catch {
    return { ok: true, skipped: true, reason: 'playwright-unavailable', warnings: [] };
  }
  if (!chromium) return { ok: true, skipped: true, reason: 'playwright-unavailable', warnings: [] };

  const scopedCss = scopeVariantCss(css, remixId, key);
  const warnings = [];
  const viewports = [
    { width: 390, height: 844, name: '390px' },
    { width: 1440, height: 900, name: '1440px' },
  ];
  let browser;
  try {
    browser = await chromium.launch({ headless: true });
    for (const vp of viewports) {
      const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(String(e)));

      if (url && /^http:\/\/(127\.0\.0\.1|localhost|\[\:\:1\])(:\d+)?(\/|$)/i.test(url)) {
        await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 10000 });
        await page.evaluate(({ selector, markup, styleText, rid, k }) => {
          const styleEl = document.createElement('style');
          styleEl.textContent = styleText;
          document.head.appendChild(styleEl);
          const host = document.createElement('div');
          host.setAttribute('data-br-variant', `${rid}:${k}`);
          host.style.display = 'block';
          host.innerHTML = markup;
          const target = selector ? document.querySelector(selector) : null;
          if (target) target.replaceWith(host);
          else (document.querySelector('main') || document.body).prepend(host);
        }, { selector: sectionSelector, markup: html, styleText: scopedCss, rid: remixId, k: key });
      } else {
        const docHtml = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;font-family:system-ui,sans-serif;}*,*::before,*::after{box-sizing:border-box;}${scopedCss}</style></head><body><div data-br-variant="${remixId}:${key}">${html}</div></body></html>`;
        await page.setContent(docHtml, { waitUntil: 'domcontentloaded' });
      }
      await page.waitForTimeout(120);

      const findings = await page.evaluate(({ vw, rid, k, checkBrokenImgs }) => {
        const out = [];
        const root = document.querySelector(`[data-br-variant="${rid}:${k}"]`);
        if (!root) return ['Variant root failed to mount.'];
        const overflowPx = Math.round(document.documentElement.scrollWidth - vw);
        if (overflowPx > 2) out.push(`Horizontal overflow +${overflowPx}px at ${vw}px.`);

        if (vw <= 430) {
          for (const el of [root, ...root.querySelectorAll('*')]) {
            const cs = window.getComputedStyle(el);
            if (!cs.display.includes('grid') && !cs.display.includes('flex')) continue;
            const kids = Array.from(el.children).filter((c) => {
              const r = c.getBoundingClientRect();
              return r.width > 8 && r.height > 16;
            });
            if (kids.length < 2) continue;
            // Detect >=2 sibling elements sitting on the same horizontal row.
            const firstTop = kids[0].getBoundingClientRect().top;
            const sameRow = kids.filter((c) => Math.abs(c.getBoundingClientRect().top - firstTop) < 16);
            if (sameRow.length >= 2) {
              const narrow = sameRow.find((c) => c.getBoundingClientRect().width < 150 && (c.textContent || '').trim().length > 18);
              if (narrow) {
                const nw = Math.round(narrow.getBoundingClientRect().width);
                out.push(`Squeezed ${sameRow.length}-column row at ${vw}px (card width ${nw}px).`);
                break;
              }
            }
          }
        }

        let tinyText = 0;
        for (const el of root.querySelectorAll('p, li, a, span, em, small')) {
          if (!(el.textContent || '').trim()) continue;
          const r = el.getBoundingClientRect();
          if (r.width < 8 || r.height < 8) continue;
          const fs = parseFloat(window.getComputedStyle(el).fontSize);
          if (Number.isFinite(fs) && fs < 11) { tinyText += 1; break; }
        }
        if (tinyText) out.push(`Tiny text (< 11px) detected at ${vw}px.`);

        if (checkBrokenImgs) {
          for (const img of root.querySelectorAll('img')) {
            if (img.complete && img.naturalWidth === 0) {
              out.push(`Broken image (${img.getAttribute('src') || 'empty src'}) at ${vw}px.`);
            }
          }
        }
        return out;
      }, { vw: vp.width, rid: remixId, k: key, checkBrokenImgs: Boolean(url) });

      for (const f of findings) warnings.push(f);
      for (const e of errors) warnings.push(`Runtime error at ${vp.name}: ${e}`);
      await context.close();
    }
  } finally {
    if (browser) await browser.close();
  }
  return { ok: warnings.length === 0, skipped: false, warnings };
}

export function publishVariant({
  storeDir,
  id,
  key,
  label,
  summary = '',
  grammar = '',
  blind = undefined,
  html,
  css = '',
  route = '/',
  sectionSelector = '',
  sectionLabel = '',
  mode = 'replace',
  insertPosition = 'after',
}) {
  if (!isValidRemixId(id)) throw Error('Invalid remix --id (use letters, digits, hyphens; max 64 chars).');
  if (!isValidVariantKey(key)) throw Error('Invalid variant --key (use a single lowercase letter a-z).');
  const cleanMode = mode === 'insert' ? 'insert' : 'replace';
  const cleanPos = insertPosition === 'before' ? 'before' : 'after';
  const cleanGrammar = typeof grammar === 'string' && GRAMMAR_ID_RE.test(grammar.trim()) ? grammar.trim() : '';
  const rawHtmlStr = String(html ?? '');
  const strippedScripts = /<script\b/i.test(rawHtmlStr);
  const cleanHtml = sanitizeVariantHtml(rawHtmlStr);
  if (!cleanHtml) throw Error('Variant HTML cannot be empty.');
  const cleanCss = String(css ?? '');
  for (const [fieldName, text] of [['Variant HTML', rawHtmlStr], ['Variant CSS', cleanCss], ['Variant label', label], ['Variant summary', summary], ['Variant section label', sectionLabel]]) {
    const issue = detectMojibake(text, fieldName);
    if (issue?.fatal) throw Error(issue.message);
  }
  scopeVariantCss(cleanCss, id, key);
  const warnings = checkVariantQuality(cleanCss, cleanHtml, { strippedScripts });

  const dir = path.join(variantsRootFor(storeDir), id);
  mkdirSync(dir, { recursive: true });
  writeAtomic(path.join(dir, `${key}.html`), cleanHtml);
  writeAtomic(path.join(dir, `${key}.css`), cleanCss);

  const mp = manifestPathFor(storeDir, id);
  const now = new Date().toISOString();
  let manifest = {
    id,
    route: route || '/',
    mode: cleanMode,
    ...(cleanMode === 'insert' ? { insertPosition: cleanPos } : {}),
    ...(blind === true ? { blind: true } : {}),
    sectionSelector: String(sectionSelector || '').trim().slice(0, 260),
    sectionLabel: String(sectionLabel || '').trim().slice(0, 80),
    status: 'ready',
    chosen: null,
    decisionNote: '',
    createdAt: now,
    updatedAt: now,
    variants: [],
  };
  if (existsSync(mp)) {
    try {
      const existing = JSON.parse(readFileSync(mp, 'utf8'));
      if (existing && typeof existing === 'object') {
        const resolvedBlind = blind === true ? true : (blind === false ? false : existing.blind === true);
        manifest = {
          ...manifest,
          ...existing,
          route: route || existing.route || '/',
          mode: mode === 'insert' || existing.mode === 'insert' ? 'insert' : 'replace',
          ...((mode === 'insert' || existing.mode === 'insert') ? { insertPosition: insertPosition === 'before' ? 'before' : (existing.insertPosition === 'before' ? 'before' : 'after') } : {}),
          ...(resolvedBlind ? { blind: true } : {}),
          sectionSelector: sectionSelector ? String(sectionSelector).trim().slice(0, 260) : (existing.sectionSelector || ''),
          sectionLabel: sectionLabel ? String(sectionLabel).trim().slice(0, 80) : (existing.sectionLabel || ''),
          status: 'ready',
          updatedAt: now,
          variants: Array.isArray(existing.variants) ? [...existing.variants] : [],
        };
        if (!resolvedBlind) delete manifest.blind;
      }
    } catch {}
  }

  const nextEntry = {
    key,
    label: String(label || `Variant ${key.toUpperCase()}`).trim().slice(0, 60),
    summary: String(summary || '').trim().slice(0, 200),
    ...(cleanGrammar ? { grammar: cleanGrammar } : {}),
    ...(warnings.length ? { warnings } : {}),
    updatedAt: now,
  };
  const idx = manifest.variants.findIndex((item) => item.key === key);
  if (idx >= 0) manifest.variants[idx] = nextEntry;
  else manifest.variants.push(nextEntry);
  manifest.variants.sort((a, b) => a.key.localeCompare(b.key));
  writeAtomic(mp, JSON.stringify(manifest, null, 2));
  return manifest;
}

export function recordVariantDecision({ storeDir, id, action, key = null, note = '', promoteToBlock = false }) {
  if (!isValidRemixId(id)) throw Error('Invalid remix id.');
  if (!ALLOWED_DECISIONS.has(action)) throw Error('Invalid decision action (use keep, discard, or iterate).');
  const mp = manifestPathFor(storeDir, id);
  if (!existsSync(mp)) throw Error(`Unknown remix ${id}.`);
  const manifest = JSON.parse(readFileSync(mp, 'utf8'));
  if (action === 'keep' || (action === 'iterate' && key)) {
    if (!isValidVariantKey(key) || !manifest.variants?.some((item) => item.key === key)) {
      throw Error(`Variant "${key}" does not exist in remix ${id}.`);
    }
  }
  const now = new Date().toISOString();
  manifest.status = action === 'keep' ? 'accepted' : (action === 'discard' ? 'dismissed' : 'iterate');
  manifest.chosen = action === 'discard' ? null : (key || null);
  manifest.decisionNote = String(note || '').trim().slice(0, 600);
  if (action === 'keep' && promoteToBlock === true) manifest.promoteToBlock = true;
  else delete manifest.promoteToBlock;
  manifest.updatedAt = now;
  writeAtomic(mp, JSON.stringify(manifest, null, 2));
  return manifest;
}

export function cleanVariants({ storeDir, id = null, all = false }) {
  const root = variantsRootFor(storeDir);
  if (all) {
    if (existsSync(root)) rmSync(root, { recursive: true, force: true });
    return { removed: 'all' };
  }
  if (!isValidRemixId(id)) throw Error('Provide a valid --id <remix-id> or --all.');
  const target = path.join(root, id);
  if (existsSync(target)) rmSync(target, { recursive: true, force: true });
  return { removed: id };
}
