import { mkdirSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';

export const CAPTURE_DIR_NAME = 'review-captures';
const VALID_ID_RE = /^[a-zA-Z0-9_-]{1,64}$/;
const VALID_CAPTURE_PATH_RE = /^review-captures\/[a-zA-Z0-9_-]{1,64}\.png$/;

export function sanitizeCapturePath(raw) {
  if (typeof raw !== 'string') return undefined;
  const normalized = raw.trim().replace(/\\/g, '/');
  return VALID_CAPTURE_PATH_RE.test(normalized) ? normalized : undefined;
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

export function buildNoCaptureUrl(baseUrl, pagePath = '/') {
  const cleanBase = String(baseUrl || '').replace(/\/$/, '');
  const safePath = typeof pagePath === 'string' && pagePath.startsWith('/') ? pagePath : '/';
  const u = new URL(safePath, `${cleanBase}/`);
  u.searchParams.set('__br_nocap', '1');
  return u.toString();
}

export async function captureCommentCrop({ baseUrl, comment, storeDir, activeVariant = null }) {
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
  const targetUrl = buildNoCaptureUrl(baseUrl, pagePath);

  let browser;
  try {
    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({ viewport: { width: vw, height: vh }, reducedMotion: 'no-preference' });
    const page = await context.newPage();
    await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: 10000 });
    await page.addStyleTag({ content: 'baseline-review-overlay,[data-baseline-review]{display:none !important;visibility:hidden !important;}' });
    await page.evaluate(async (y) => {
      if (document.fonts?.ready) {
        try { await document.fonts.ready; } catch {}
      }
      window.scrollTo({ top: y, behavior: 'instant' });
      await new Promise((resolve) => setTimeout(resolve, 150));
    }, sy);

    let liveBox = comment.box || null;
    if (!comment.region && comment.selector && comment.selector !== 'body' && comment.selector !== 'region') {
      const measured = await page.evaluate((sel) => {
        try {
          const el = document.querySelector(sel);
          if (!el) return null;
          const r = el.getBoundingClientRect();
          if (r.width <= 0 || r.height <= 0) return null;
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
    };
  } catch (error) {
    return { ok: false, reason: error?.message || 'capture-failed' };
  } finally {
    if (browser) {
      try { await browser.close(); } catch {}
    }
  }
}
