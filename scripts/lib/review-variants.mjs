import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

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
const ALLOWED_DECISIONS = new Set(['keep', 'discard', 'iterate']);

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
    .replace(/\b(href|src|action|formaction|xlink:href)\s*=\s*("|\')\s*(?:javascript|vbscript|data\s*:\s*text\/html):[\s\S]*?\2/gi, '$1=$2#$2')
    .replace(/\b(href|src|action|formaction|xlink:href)\s*=\s*(?:javascript|vbscript):[^\s>]+/gi, '$1="#"');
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

export function checkVariantResponsiveness(rawCss) {
  const cleaned = stripCssComments(String(rawCss ?? ''));
  if (!cleaned.trim()) return [];
  const hasFixedMultiCol = /grid-template-columns\s*:\s*repeat\(\s*(?:[2-9]|\d{2,})\s*,/i.test(cleaned)
    || /grid-template-columns\s*:\s*(?:minmax\([^)]+\)|[\d.]+(?:fr|px|rem|em|%|ch)|auto)(?:\s+(?:minmax\([^)]+\)|[\d.]+(?:fr|px|rem|em|%|ch)|auto))+/i.test(cleaned);
  const hasResponsiveRule = /@(?:media|container)\s*\(/i.test(cleaned) || /\bauto-(?:fit|fill)\b/i.test(cleaned);
  if (hasFixedMultiCol && !hasResponsiveRule) {
    return ['Fixed multi-column grid detected without @media, @container, auto-fit, or auto-fill fallback for mobile viewports.'];
  }
  return [];
}

export function publishVariant({
  storeDir,
  id,
  key,
  label,
  summary = '',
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
  const cleanHtml = sanitizeVariantHtml(html);
  if (!cleanHtml) throw Error('Variant HTML cannot be empty.');
  const cleanCss = String(css ?? '');
  scopeVariantCss(cleanCss, id, key);
  const warnings = checkVariantResponsiveness(cleanCss);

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
        manifest = {
          ...manifest,
          ...existing,
          route: route || existing.route || '/',
          mode: mode === 'insert' || existing.mode === 'insert' ? 'insert' : 'replace',
          ...((mode === 'insert' || existing.mode === 'insert') ? { insertPosition: insertPosition === 'before' ? 'before' : (existing.insertPosition === 'before' ? 'before' : 'after') } : {}),
          sectionSelector: sectionSelector ? String(sectionSelector).trim().slice(0, 260) : (existing.sectionSelector || ''),
          sectionLabel: sectionLabel ? String(sectionLabel).trim().slice(0, 80) : (existing.sectionLabel || ''),
          status: 'ready',
          updatedAt: now,
          variants: Array.isArray(existing.variants) ? [...existing.variants] : [],
        };
      }
    } catch {}
  }

  const nextEntry = {
    key,
    label: String(label || `Variant ${key.toUpperCase()}`).trim().slice(0, 60),
    summary: String(summary || '').trim().slice(0, 200),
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

export function recordVariantDecision({ storeDir, id, action, key = null, note = '' }) {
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
