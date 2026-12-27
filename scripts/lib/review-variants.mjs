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

export function checkVariantQuality(rawCss, rawHtml = '') {
  const warnings = [];
  const cleaned = stripCssComments(String(rawCss ?? ''));
  const html = String(rawHtml ?? '');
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
    if (hasFlexRow && !hasResponsiveRule && /<(?:article|li|div|a)\b/i.test(html)) {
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
  const rootClassMatch = html.match(/^\s*<[a-z][a-z0-9-]*\b[^>]*\bclass\s*=\s*["']([^"']+)["']/i);
  if (rootClassMatch) {
    const classes = rootClassMatch[1].split(/\s+/).filter(Boolean);
    const collision = classes.find((c) => /^(?:hero|features|services|pricing|cards|testimonials|faq|cta|site-header|site-footer)$/i.test(c));
    if (collision) {
      warnings.push(`Root wrapper class ".${collision}" may collide with the host stylesheet over @scope; prefer a prefixed class.`);
    }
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
  const warnings = checkVariantQuality(cleanCss, cleanHtml);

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
