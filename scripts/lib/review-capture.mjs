import { existsSync, mkdirSync, readdirSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';

export const CAPTURE_DIR_NAME = 'review-captures';
export const THUMB_DIR_NAME = 'thumbs';
export const ROUNDS_DIR_NAME = 'review-rounds';
export const MAX_ROUND_SNAPSHOT_BYTES = 1_500_000;
export const STRESS_PRESETS = Object.freeze(['real', 'long-copy', 'short-copy', 'no-media', 'many-items', 'empty']);
const ALLOWED_STRESS = new Set(STRESS_PRESETS);
const VALID_ID_RE = /^[a-zA-Z0-9_-]{1,64}$/;
const VALID_CAPTURE_PATH_RE = /^review-captures\/[a-zA-Z0-9_-]{1,64}\.png$/;
export const VALID_ROUND_ID_RE = /^round-\d{1,6}$/;
const VALID_ROUND_SNAPSHOT_PATH_RE = /^review-rounds\/round-\d{1,6}\.html$/;

export function normalizeStressPreset(raw) {
  const val = String(raw ?? '').trim().toLowerCase();
  return ALLOWED_STRESS.has(val) ? val : 'real';
}

export function sanitizeCapturePath(raw) {
  if (typeof raw !== 'string') return undefined;
  const normalized = raw.trim().replace(/\\/g, '/');
  return VALID_CAPTURE_PATH_RE.test(normalized) ? normalized : undefined;
}

export function sanitizeRoundSnapshotPath(raw) {
  if (typeof raw !== 'string') return undefined;
  const normalized = raw.trim().replace(/\\/g, '/');
  return VALID_ROUND_SNAPSHOT_PATH_RE.test(normalized) ? normalized : undefined;
}

export function sanitizeRoundHtml(rawHtml, baseHref = '/') {
  if (typeof rawHtml !== 'string' || !rawHtml.trim()) return '';
  if (Buffer.byteLength(rawHtml, 'utf8') > MAX_ROUND_SNAPSHOT_BYTES) return '';
  let html = rawHtml
    .replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, '')
    .replace(/<script\b[^>]*\/?>/gi, '')
    .replace(/<iframe\b[^>]*>[\s\S]*?<\/iframe\s*>/gi, '')
    .replace(/<iframe\b[^>]*\/?>/gi, '')
    .replace(/<object\b[^>]*>[\s\S]*?<\/object\s*>/gi, '')
    .replace(/<embed\b[^>]*\/?>/gi, '')
    .replace(/<baseline-review-overlay\b[^>]*>[\s\S]*?<\/baseline-review-overlay\s*>/gi, '')
    .replace(/<meta\b[^>]*http-equiv\s*=\s*(?:"refresh"|'refresh'|refresh)[^>]*>/gi, '')
    .replace(/<[a-zA-Z][^>]*>/g, (tag) => tag
      .replace(/\s+on[a-z]{2,32}\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
      .replace(/(\b(?:href|src|action|formaction|xlink:href)\s*=\s*)(?:(["'])\s*(?:javascript:|vbscript:|data\s*:\s*text\/html)[^"']*\2|(?:javascript:|vbscript:|data\s*:\s*text\/html)[^\s>]+)/gi, '$1"#"'));

  const safeBase = typeof baseHref === 'string' && baseHref.startsWith('/') && !baseHref.startsWith('//')
    ? baseHref.replace(/["'<>]/g, '')
    : '/';
  if (!/<base\b/i.test(html)) {
    const baseTag = `<base href="${safeBase}">`;
    if (/<head\b[^>]*>/i.test(html)) {
      html = html.replace(/<head\b[^>]*>/i, (m) => `${m}${baseTag}`);
    } else if (/<html\b[^>]*>/i.test(html)) {
      html = html.replace(/<html\b[^>]*>/i, (m) => `${m}<head>${baseTag}</head>`);
    } else {
      html = `<!doctype html><html><head>${baseTag}</head><body>${html}</body></html>`;
    }
  }
  return html;
}

export function writeRoundSnapshot({ storeDir, roundId, html, baseHref = '/' }) {
  if (!VALID_ROUND_ID_RE.test(String(roundId || ''))) {
    return { ok: false, reason: 'invalid-round-id' };
  }
  const clean = sanitizeRoundHtml(html, baseHref);
  if (!clean) return { ok: false, reason: 'empty-html' };
  const dir = path.join(path.resolve(storeDir), ROUNDS_DIR_NAME);
  mkdirSync(dir, { recursive: true });
  const filename = `${roundId}.html`;
  const dest = path.join(dir, filename);
  const tmp = path.join(dir, `.${filename}.${process.pid}.${Date.now()}.tmp`);
  writeFileSync(tmp, clean, 'utf8');
  renameSync(tmp, dest);
  return { ok: true, snapshotFile: `${ROUNDS_DIR_NAME}/${filename}`, file: dest };
}

export function resolveRoundSnapshotPath(storeDir, roundId) {
  if (!VALID_ROUND_ID_RE.test(String(roundId || ''))) return null;
  const dir = path.join(path.resolve(storeDir), ROUNDS_DIR_NAME);
  const full = path.resolve(dir, `${roundId}.html`);
  if (!full.startsWith(dir + path.sep)) return null;
  return existsSync(full) ? full : null;
}

export function pruneRoundSnapshots(storeDir, keepIds = []) {
  const dir = path.join(path.resolve(storeDir), ROUNDS_DIR_NAME);
  if (!existsSync(dir)) return;
  const keepSet = new Set(keepIds.map((id) => `${id}.html`));
  try {
    for (const name of readdirSync(dir)) {
      if (!/^round-\d{1,6}\.html$/.test(name)) continue;
      if (!keepSet.has(name)) {
        try { unlinkSync(path.join(dir, name)); } catch {}
      }
    }
  } catch {}
}

export function computeCropRect({ viewport, scrollY = 0, box = null, region = null, padding = 24 }) {
  const vw = Math.max(1, Math.round(Number(viewport?.width) || 1280));
  const vh = Math.max(1, Math.round(Number(viewport?.height) || 800));
  const sy = Math.max(0, Math.round(Number(scrollY) || 0));

  let source = null;
  if (region && Number.isFinite(Number(region.width)) && Number(region.width) > 0 && Number(region.height) > 0) {
    source = {
      x: Number(region.x) || 0,
      y: (Number(region.y) || 0) - sy,
      width: Number(region.width),
      height: Number(region.height),
    };
  } else if (box && Number.isFinite(Number(box.width)) && Number(box.width) > 0 && Number(box.height) > 0) {
    source = {
      x: Number(box.x) || 0,
      y: Number(box.y) || 0,
      width: Number(box.width),
      height: Number(box.height),
    };
  }

  if (!source) return null;

  const pad = Math.max(0, Math.round(Number(padding) || 0));
  const left = Math.max(0, Math.floor(source.x - pad));
  const top = Math.max(0, Math.floor(source.y - pad));
  const right = Math.min(vw, Math.ceil(source.x + source.width + pad));
  const bottom = Math.min(vh, Math.ceil(source.y + source.height + pad));
  if (right - left < 8 || bottom - top < 8) return null;
  return { x: left, y: top, width: right - left, height: bottom - top };
}

export function buildNoCaptureUrl(baseUrl, pagePath = '/', { stressPreset = null } = {}) {
  const cleanBase = String(baseUrl || '').replace(/\/$/, '');
  const safePath = typeof pagePath === 'string' && pagePath.startsWith('/') ? pagePath : '/';
  const u = new URL(safePath, `${cleanBase}/`);
  u.searchParams.set('__br_nocap', '1');
  const cleanStress = stressPreset ? normalizeStressPreset(stressPreset) : 'real';
  if (cleanStress !== 'real') {
    u.searchParams.set('__br_stress', cleanStress);
  }
  return u.toString();
}

export function thumbKeyFor(routePath = '/', width = 1440, stressPreset = 'real') {
  const cleanPath = typeof routePath === 'string' && routePath.startsWith('/') ? routePath : '/';
  const cleanWidth = Number(width) === 390 ? 390 : 1440;
  const cleanStress = normalizeStressPreset(stressPreset);
  const hash = createHash('sha256').update(`${cleanPath}|${cleanWidth}|${cleanStress}`).digest('hex').slice(0, 16);
  return `t-${cleanWidth}-${cleanStress}-${hash}.png`;
}

export function sanitizeCaptureMood(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const colors = {};
  if (raw.colors && typeof raw.colors === 'object' && !Array.isArray(raw.colors)) {
    let n = 0;
    for (const [k, v] of Object.entries(raw.colors)) {
      if (n >= 16) break;
      if (/^--[a-z0-9-]+$/i.test(k) && /^#[0-9a-f]{6}$/i.test(String(v ?? ''))) {
        colors[k] = String(v);
        n += 1;
      }
    }
  }
  const safeFont = (val) => {
    const s = String(val ?? '').trim();
    return s && !/[{};<>]/.test(s) && s.length <= 160 ? s : '';
  };
  let fontSpec = null;
  if (raw.fontSpec && typeof raw.fontSpec === 'object' && !Array.isArray(raw.fontSpec)) {
    const display = safeFont(raw.fontSpec.display);
    const body = safeFont(raw.fontSpec.body);
    if (display || body) fontSpec = { ...(display ? { display } : {}), ...(body ? { body } : {}) };
  }
  const radiusToken = typeof raw.radiusToken === 'string' && /^--[a-zA-Z0-9_-]{1,64}$/.test(raw.radiusToken) ? raw.radiusToken : '';
  const radiusPx = typeof raw.radiusPx === 'number' && Number.isFinite(raw.radiusPx) ? Math.max(0, Math.min(48, Math.round(raw.radiusPx))) : null;
  const ds = Number(raw.displayScale);
  const displayScale = Number.isFinite(ds) ? Math.max(0.7, Math.min(1.5, Math.round(ds * 100) / 100)) : 1;
  const rs = Number(raw.rhythmScale);
  const rhythmScale = Number.isFinite(rs) ? Math.max(0.6, Math.min(1.6, Math.round(rs * 100) / 100)) : 1;
  const dw = Number(raw.displayWeight);
  const displayWeight = Number.isFinite(dw) && dw >= 300 && dw <= 900 ? Math.round(dw / 100) * 100 : null;
  const dtRaw = typeof raw.displayTracking === 'string' ? raw.displayTracking.trim() : '';
  const displayTracking = /^-?\d+(?:\.\d+)?(?:em|px)$/.test(dtRaw) ? dtRaw : '';
  const compass = raw.compass === true;
  if (!Object.keys(colors).length && !fontSpec && !radiusToken && radiusPx === null && Math.abs(displayScale - 1) <= 0.005 && Math.abs(rhythmScale - 1) <= 0.005 && displayWeight === null && !displayTracking) {
    return null;
  }
  return {
    compass,
    colors,
    ...(fontSpec ? { fontSpec } : {}),
    ...(radiusToken ? { radiusToken } : {}),
    ...(radiusPx !== null ? { radiusPx } : {}),
    displayScale,
    rhythmScale,
    ...(displayWeight !== null ? { displayWeight } : {}),
    ...(displayTracking ? { displayTracking } : {}),
  };
}

export function buildCaptureMoodCss(rawMood) {
  const mood = sanitizeCaptureMood(rawMood);
  if (!mood) return '';
  const rootVars = [];
  for (const [k, v] of Object.entries(mood.colors || {})) {
    rootVars.push(`${k}: ${v} !important;`);
  }
  if (mood.radiusToken && mood.radiusToken !== '--radius-card') {
    rootVars.push(`--radius-card: var(${mood.radiusToken}) !important;`);
  } else if (typeof mood.radiusPx === 'number') {
    rootVars.push(`--radius-card: ${mood.radiusPx}px !important;`);
  }
  if (mood.fontSpec?.display) rootVars.push(`--font-display: ${mood.fontSpec.display} !important;`);
  if (mood.fontSpec?.body) rootVars.push(`--font-body: ${mood.fontSpec.body} !important;`);

  const cssLines = [];
  if (rootVars.length) cssLines.push(`:root { ${rootVars.join(' ')} }`);
  if (mood.compass && mood.colors && Object.keys(mood.colors).length) {
    const c = mood.colors;
    const pageBg = c['--color-page'] || '';
    const textCol = c['--color-text'] || '';
    const mutedCol = c['--color-muted'] || '';
    const surfaceBg = c['--color-surface'] || '';
    const borderCol = c['--color-border'] || '';
    const actBg = c['--color-action'] || '';
    const onAct = c['--color-on-action'] || '';
    const linkCol = c['--color-link'] || '';
    if (rootVars.length) cssLines.push(`html[data-surface], html[data-palette] { ${rootVars.join(' ')} }`);
    const bodyProps = [];
    if (pageBg) bodyProps.push(`background-color: ${pageBg} !important;`);
    if (textCol) bodyProps.push(`color: ${textCol} !important;`);
    if (bodyProps.length) cssLines.push(`html, body { ${bodyProps.join(' ')} }`);
    const heroVars = [];
    if (pageBg) heroVars.push(`--ground-bg: ${pageBg} !important;`, `--color-surface: ${pageBg} !important;`, `background-color: ${pageBg} !important;`);
    if (textCol) heroVars.push(`--ground-text: ${textCol} !important;`, `--color-text: ${textCol} !important;`, `color: ${textCol} !important;`);
    if (mutedCol) heroVars.push(`--ground-muted: ${mutedCol} !important;`, `--color-muted: ${mutedCol} !important;`);
    if (borderCol) heroVars.push(`--ground-border: ${borderCol} !important;`, `--color-border: ${borderCol} !important;`);
    if (linkCol) heroVars.push(`--ground-link: ${linkCol} !important;`, `--color-link: ${linkCol} !important;`);
    if (heroVars.length) {
      cssLines.push(`:where(main > section:first-of-type, main > [data-ground]:first-child, main > [data-surface]:first-child, header)[data-ground], :where(main > section:first-of-type, main > [data-ground]:first-child, main > [data-surface]:first-child, header)[data-surface] { ${heroVars.join(' ')} }`);
    }
    const bandVars = [];
    if (surfaceBg) bandVars.push(`--ground-bg: ${surfaceBg} !important;`, `--color-surface: ${surfaceBg} !important;`, `background-color: ${surfaceBg} !important;`);
    if (textCol) bandVars.push(`--ground-text: ${textCol} !important;`, `--color-text: ${textCol} !important;`, `color: ${textCol} !important;`);
    if (mutedCol) bandVars.push(`--ground-muted: ${mutedCol} !important;`, `--color-muted: ${mutedCol} !important;`);
    if (borderCol) bandVars.push(`--ground-border: ${borderCol} !important;`, `--color-border: ${borderCol} !important;`);
    if (linkCol) bandVars.push(`--ground-link: ${linkCol} !important;`, `--color-link: ${linkCol} !important;`);
    if (bandVars.length) {
      cssLines.push(`:where(main > section:not(:first-of-type), main > [data-ground]:not(:first-child), main > [data-surface]:not(:first-child), footer)[data-ground], :where(main > section:not(:first-of-type), main > [data-ground]:not(:first-child), main > [data-surface]:not(:first-child), footer)[data-surface] { ${bandVars.join(' ')} }`);
    }
    if (surfaceBg || borderCol) {
      const surfProps = [];
      if (surfaceBg) surfProps.push(`background-color: ${surfaceBg} !important;`);
      if (borderCol) surfProps.push(`border-color: ${borderCol} !important;`);
      cssLines.push(`:where(article, .card, [data-surface="elevated"], [data-surface="card"]) { ${surfProps.join(' ')} }`);
    }
    if (actBg) {
      cssLines.push(`:where(a.btn, button.btn, .cta, [data-action="primary"]):not(.btn--secondary):not(.btn--ghost):not([data-action="secondary"]) { background-color: ${actBg} !important; border-color: ${actBg} !important;${onAct ? ` color: ${onAct} !important;` : ''} }`);
    }
    if (borderCol || textCol) {
      cssLines.push(`:where(a.btn.btn--secondary, button.btn.btn--secondary, .btn--secondary, [data-action="secondary"]) { background-color: transparent !important;${borderCol ? ` border-color: ${borderCol} !important;` : ''}${textCol ? ` color: ${textCol} !important;` : ''} }`);
    }
    if (linkCol || textCol) {
      cssLines.push(`:where(a.btn.btn--ghost, button.btn.btn--ghost, .btn--ghost) { background-color: transparent !important; border-color: transparent !important; color: ${linkCol || textCol} !important; }`);
    }
  }
  if (mood.fontSpec?.body) cssLines.push(`body { font-family: ${mood.fontSpec.body} !important; }`);
  if (mood.fontSpec?.display) cssLines.push(`h1, h2, h3 { font-family: ${mood.fontSpec.display} !important; }`);
  if (mood.displayWeight || mood.displayTracking) {
    const headProps = [];
    if (mood.displayWeight) headProps.push(`font-weight: ${mood.displayWeight} !important;`);
    if (mood.displayTracking) headProps.push(`letter-spacing: ${mood.displayTracking} !important;`);
    cssLines.push(`h1, h2 { ${headProps.join(' ')} }`);
  }
  return cssLines.join('\n');
}

async function injectCaptureMood(page, rawMood) {
  const mood = sanitizeCaptureMood(rawMood);
  if (!mood) return;
  const css = buildCaptureMoodCss(mood);
  if (css) await page.addStyleTag({ content: css });
  if (Math.abs(mood.displayScale - 1) > 0.005 || Math.abs(mood.rhythmScale - 1) > 0.005) {
    await page.evaluate(({ ds, rs }) => {
      if (Math.abs(ds - 1) > 0.005) {
        for (const h of document.querySelectorAll('h1, h2')) {
          const base = parseFloat(window.getComputedStyle(h).fontSize);
          if (Number.isFinite(base) && base > 0) h.style.setProperty('font-size', `${(base * ds).toFixed(1)}px`, 'important');
        }
      }
      if (Math.abs(rs - 1) > 0.005) {
        for (const s of document.querySelectorAll('main > section, section')) {
          const cs = window.getComputedStyle(s);
          const pt = parseFloat(cs.paddingTop) || 0;
          const pb = parseFloat(cs.paddingBottom) || 0;
          if (pt > 8 || pb > 8) {
            s.style.setProperty('padding-top', `${(pt * rs).toFixed(1)}px`, 'important');
            s.style.setProperty('padding-bottom', `${(pb * rs).toFixed(1)}px`, 'important');
          }
        }
      }
    }, { ds: mood.displayScale, rs: mood.rhythmScale });
  }
}

export async function captureCommentCrop({ baseUrl, comment, storeDir, activeVariant = null, mood = null }) {
  if (!comment || !VALID_ID_RE.test(String(comment.id || ''))) {
    return { ok: false, reason: 'invalid-id' };
  }
  if (!baseUrl || !/^http:\/\/(127\.0\.0\.1|localhost|\[\:\:1\])(:\d+)?$/i.test(String(baseUrl).replace(/\/$/, ''))) {
    return { ok: false, reason: 'invalid-base-url' };
  }

  let chromium;
  try {
    const pw = await import('@playwright/test');
    chromium = pw.chromium;
  } catch {
    return { ok: false, reason: 'playwright-unavailable' };
  }
  if (!chromium) return { ok: false, reason: 'playwright-unavailable' };

  const vw = Math.min(2000, Math.max(320, Math.round(Number(comment.viewport?.width) || 1280)));
  const vh = Math.min(1600, Math.max(320, Math.round(Number(comment.viewport?.height) || 800)));
  const sy = Math.max(0, Math.round(Number(comment.scrollY) || 0));
  const pagePath = typeof comment.page === 'string' && comment.page.startsWith('/') ? comment.page : '/';
  const stressPreset = normalizeStressPreset(comment.stressPreset || 'real');
  const targetUrl = buildNoCaptureUrl(baseUrl, pagePath, { stressPreset });

  let browser;
  try {
    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({ viewport: { width: vw, height: vh }, reducedMotion: 'no-preference' });
    const page = await context.newPage();
    await page.goto(targetUrl, { waitUntil: 'load', timeout: 10000 }).catch(async () => {
      await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: 10000 });
    });
    await page.addStyleTag({ content: 'baseline-review-overlay,[data-baseline-review]{display:none !important;visibility:hidden !important;}' });
    if (mood) await injectCaptureMood(page, mood);
    if (stressPreset !== 'real') {
      try {
        await page.waitForFunction((p) => document.documentElement.dataset.brStress === p, stressPreset, { timeout: 3000 });
      } catch {}
    }
    await page.evaluate(async (y) => {
      if (document.fonts?.ready) {
        try { await document.fonts.ready; } catch {}
      }
      const deadline = Date.now() + 2400;
      while (document.documentElement.classList.contains('motion-prep') && document.documentElement.dataset.motionReady !== 'true' && Date.now() < deadline) {
        await new Promise((resolve) => setTimeout(resolve, 60));
      }
      try { window.smoothScroll?.scrollTo?.(y, { immediate: true, force: true }); } catch {}
      window.scrollTo({ top: y, behavior: 'instant' });
      try { window.__baselineMotion?.ScrollTrigger?.update?.(); } catch {}
      const shaders = Array.from(document.querySelectorAll('[data-shader-surface]'));
      if (shaders.length) {
        const shaderDeadline = Date.now() + 2000;
        while (Date.now() < shaderDeadline) {
          const allReady = shaders.every((s) => {
            if (s.dataset.shaderHasImage === 'true') return s.dataset.shaderTextureReady === 'true';
            return s.dataset.shaderReady === 'true';
          });
          if (allReady) break;
          await new Promise((resolve) => setTimeout(resolve, 60));
        }
        window.dispatchEvent(new CustomEvent('baseline:shader-redraw'));
      }
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve, 120))));
    }, sy);

    let liveBox = comment.box || null;
    if (!comment.region && comment.selector && comment.selector !== 'body' && comment.selector !== 'region') {
      const measured = await page.evaluate(async (sel) => {
        try {
          const el = document.querySelector(sel);
          if (!el) return null;
          let r = el.getBoundingClientRect();
          if (r.width <= 0 || r.height <= 0) return null;
          if (r.bottom <= 16 || r.top >= window.innerHeight - 16) {
            const targetTop = Math.max(0, Math.round(r.top + window.scrollY - 24));
            try { window.smoothScroll?.scrollTo?.(targetTop, { immediate: true, force: true }); } catch {}
            window.scrollTo({ top: targetTop, behavior: 'instant' });
            try { window.__baselineMotion?.ScrollTrigger?.update?.(); } catch {}
            await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
            r = el.getBoundingClientRect();
          }
          return { x: r.left, y: r.top, width: r.width, height: r.height };
        } catch {
          return null;
        }
      }, comment.selector);
      if (measured) liveBox = measured;
    }

    const clip = computeCropRect({
      viewport: { width: vw, height: vh },
      scrollY: sy,
      box: liveBox,
      region: comment.region || null,
      padding: 24,
    });

    const dir = path.join(path.resolve(storeDir), CAPTURE_DIR_NAME);
    mkdirSync(dir, { recursive: true });
    const filename = `${comment.id}.png`;
    const dest = path.join(dir, filename);
    const tmp = path.join(dir, `.${filename}.${process.pid}.tmp`);
    const buf = await page.screenshot({
      type: 'png',
      ...(clip ? { clip } : {}),
    });
    writeFileSync(tmp, buf);
    renameSync(tmp, dest);
    return {
      ok: true,
      capture: `${CAPTURE_DIR_NAME}/${filename}`,
      ...(activeVariant ? { activeVariant } : {}),
      ...(stressPreset !== 'real' ? { stressPreset } : {}),
    };
  } catch (error) {
    return { ok: false, reason: error?.message || 'capture-failed' };
  } finally {
    if (browser) {
      try { await browser.close(); } catch {}
    }
  }
}

export async function captureRouteThumbnail({ baseUrl, routePath = '/', width = 1440, stressPreset = 'real', storeDir, force = false }) {
  if (!baseUrl || !/^http:\/\/(127\.0\.0\.1|localhost|\[\:\:1\])(:\d+)?$/i.test(String(baseUrl).replace(/\/$/, ''))) {
    return { ok: false, reason: 'invalid-base-url' };
  }
  const cleanPath = typeof routePath === 'string' && routePath.startsWith('/') && !routePath.startsWith('//') ? routePath : '/';
  const vw = Number(width) === 390 ? 390 : 1440;
  const vh = vw === 390 ? 780 : 900;
  const cleanStress = normalizeStressPreset(stressPreset);
  const filename = thumbKeyFor(cleanPath, vw, cleanStress);
  const dir = path.join(path.resolve(storeDir), CAPTURE_DIR_NAME, THUMB_DIR_NAME);
  const dest = path.join(dir, filename);

  if (!force && existsSync(dest)) {
    return { ok: true, file: dest, filename, cached: true, stressPreset: cleanStress };
  }

  let chromium;
  try {
    const pw = await import('@playwright/test');
    chromium = pw.chromium;
  } catch {
    return { ok: false, reason: 'playwright-unavailable' };
  }
  if (!chromium) return { ok: false, reason: 'playwright-unavailable' };

  const targetUrl = buildNoCaptureUrl(baseUrl, cleanPath, { stressPreset: cleanStress });
  let browser;
  try {
    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({ viewport: { width: vw, height: vh }, reducedMotion: 'reduce', deviceScaleFactor: 1 });
    const page = await context.newPage();
    await page.goto(targetUrl, { waitUntil: 'load', timeout: 10000 }).catch(async () => {
      await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: 10000 });
    });
    await page.addStyleTag({ content: 'baseline-review-overlay,[data-baseline-review]{display:none !important;visibility:hidden !important;}' });
    if (cleanStress !== 'real') {
      try {
        await page.waitForFunction((p) => document.documentElement.dataset.brStress === p, cleanStress, { timeout: 3000 });
      } catch {}
    }
    await page.evaluate(async () => {
      if (document.fonts?.ready) {
        try { await document.fonts.ready; } catch {}
      }
      const shaders = Array.from(document.querySelectorAll('[data-shader-surface]'));
      if (shaders.length) {
        const shaderDeadline = Date.now() + 1800;
        while (Date.now() < shaderDeadline) {
          const allReady = shaders.every((s) => s.dataset.shaderReady === 'true' || s.dataset.shaderHasImage === 'true');
          if (allReady) break;
          await new Promise((resolve) => setTimeout(resolve, 60));
        }
        window.dispatchEvent(new CustomEvent('baseline:shader-redraw'));
      }
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve, 100))));
    });
    mkdirSync(dir, { recursive: true });
    const tmp = path.join(dir, `.${filename}.${process.pid}.${Date.now()}.tmp`);
    const buf = await page.screenshot({ type: 'png', fullPage: false });
    writeFileSync(tmp, buf);
    renameSync(tmp, dest);
    return { ok: true, file: dest, filename, cached: false, stressPreset: cleanStress };
  } catch (error) {
    return { ok: false, reason: error?.message || 'thumb-failed' };
  } finally {
    if (browser) {
      try { await browser.close(); } catch {}
    }
  }
}

export async function captureMotionFilmstrip({ baseUrl, comment, storeDir, mood = null }) {
  if (!comment || !VALID_ID_RE.test(String(comment.id || ''))) {
    return { ok: false, reason: 'invalid-id' };
  }
  if (!baseUrl || !/^http:\/\/(127\.0\.0\.1|localhost|\[\:\:1\])(:\d+)?$/i.test(String(baseUrl).replace(/\/$/, ''))) {
    return { ok: false, reason: 'invalid-base-url' };
  }
  const spec = comment.motionSpec && typeof comment.motionSpec === 'object' ? comment.motionSpec : null;
  if (!spec || !Array.isArray(spec.frames) || !spec.frames.length) {
    return { ok: false, reason: 'missing-motion-frames' };
  }

  let chromium;
  try {
    const pw = await import('@playwright/test');
    chromium = pw.chromium;
  } catch {
    return { ok: false, reason: 'playwright-unavailable' };
  }
  if (!chromium) return { ok: false, reason: 'playwright-unavailable' };

  const vw = Math.min(2000, Math.max(320, Math.round(Number(comment.viewport?.width) || 1440)));
  const vh = Math.min(1600, Math.max(320, Math.round(Number(comment.viewport?.height) || 900)));
  const pagePath = typeof comment.page === 'string' && comment.page.startsWith('/') ? comment.page : '/';
  const stressPreset = normalizeStressPreset(comment.stressPreset || 'real');
  const targetUrl = buildNoCaptureUrl(baseUrl, pagePath, { stressPreset });
  const speed = Number.isFinite(Number(spec.speed)) && Number(spec.speed) >= 0.1 && Number(spec.speed) <= 4 ? Number(spec.speed) : 1;

  let browser;
  try {
    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({ viewport: { width: vw, height: vh }, reducedMotion: 'no-preference', deviceScaleFactor: 1 });
    const page = await context.newPage();
    await page.goto(targetUrl, { waitUntil: 'load', timeout: 10000 }).catch(async () => {
      await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: 10000 });
    });
    await page.addStyleTag({ content: 'baseline-review-overlay,[data-baseline-review]{display:none !important;visibility:hidden !important;}' });
    if (mood) await injectCaptureMood(page, mood);
    if (stressPreset !== 'real') {
      try {
        await page.waitForFunction((p) => document.documentElement.dataset.brStress === p, stressPreset, { timeout: 3000 });
      } catch {}
    }
    await page.evaluate(async (spd) => {
      if (document.fonts?.ready) {
        try { await document.fonts.ready; } catch {}
      }
      const deadline = Date.now() + 2400;
      while (document.documentElement.classList.contains('motion-prep') && document.documentElement.dataset.motionReady !== 'true' && Date.now() < deadline) {
        await new Promise((resolve) => setTimeout(resolve, 60));
      }
      if (spd !== 1) {
        try { document.documentElement.dataset.baselineMotionSpeed = String(spd); } catch {}
      }
      const shaders = Array.from(document.querySelectorAll('[data-shader-surface]'));
      if (shaders.length) {
        const shaderDeadline = Date.now() + 1800;
        while (Date.now() < shaderDeadline) {
          const allReady = shaders.every((s) => s.dataset.shaderReady === 'true' || s.dataset.shaderHasImage === 'true');
          if (allReady) break;
          await new Promise((resolve) => setTimeout(resolve, 60));
        }
      }
    }, speed);

    const dir = path.join(path.resolve(storeDir), CAPTURE_DIR_NAME);
    mkdirSync(dir, { recursive: true });
    const capturedFrames = [];
    let pinnedCapture = null;

    for (let i = 0; i < Math.min(7, spec.frames.length); i++) {
      const stop = spec.frames[i];
      const pct = Math.max(0, Math.min(100, Number(stop.progressPct) || 0));
      const actualScrollY = await page.evaluate(async (ratio) => {
        const max = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
        const targetY = Math.round(max * Math.max(0, Math.min(1, ratio)));
        try { window.smoothScroll?.scrollTo?.(targetY, { immediate: true, force: true }); } catch {}
        window.scrollTo({ top: targetY, behavior: 'instant' });
        const stRef = window.__baselineMotion?.ScrollTrigger || window.ScrollTrigger || null;
        try { stRef?.update?.(); } catch {}
        // Snap smoothed ScrollTrigger scrub catchup tweens (e.g. scrub: 1) straight to the target stop pose.
        try {
          for (const st of stRef?.getAll?.() || []) {
            try { st.update?.(); } catch {}
            try { st.getTween?.()?.progress?.(1); } catch {}
          }
        } catch {}
        try { window.dispatchEvent(new CustomEvent('baseline:shader-redraw')); } catch {}
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve, 60))));
        return Math.round(window.scrollY);
      }, pct / 100);

      const filename = `${comment.id}-f${i + 1}.png`;
      const dest = path.join(dir, filename);
      const tmp = path.join(dir, `.${filename}.${process.pid}.${Date.now()}.tmp`);
      const buf = await page.screenshot({ type: 'png', fullPage: false });
      writeFileSync(tmp, buf);
      renameSync(tmp, dest);
      const rel = `${CAPTURE_DIR_NAME}/${filename}`;
      if (stop.pinned || pinnedCapture === null) pinnedCapture = rel;
      capturedFrames.push({
        index: i,
        progressPct: pct,
        label: stop.label || `${pct}%`,
        pinned: Boolean(stop.pinned),
        scrollY: actualScrollY,
        capture: rel,
      });
    }

    return {
      ok: true,
      capture: pinnedCapture,
      frames: capturedFrames,
      ...(stressPreset !== 'real' ? { stressPreset } : {}),
    };
  } catch (error) {
    return { ok: false, reason: error?.message || 'filmstrip-capture-failed' };
  } finally {
    if (browser) {
      try { await browser.close(); } catch {}
    }
  }
}
