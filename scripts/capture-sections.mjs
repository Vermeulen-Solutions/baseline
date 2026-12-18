#!/usr/bin/env node
// Capture cropped screenshots and DOM layout metrics for individual sections and components.
//
//   npm run review:capture-sections -- --base http://127.0.0.1:4321 --routes /,/contact --out ../evidence/crops
//
// Designed for maintainer review loops: produces crisp per-element PNGs at desktop and mobile widths
// along with objective layout/health metrics (overflow, tall headings, wrapped headers, gaps, broken images).
import { createHash } from 'node:crypto';
import { createReadStream, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { msysToNative, reachableBase, restoreGitBashRoute, routeSlug } from './capture-routes.mjs';

export const DEFAULT_SELECTORS = Object.freeze(['header', 'main > section', 'footer', '.card']);
export const DEFAULT_WIDTHS = Object.freeze([1440, 390]);
export const DEFAULT_MAX_CROPS = 24;

export function slugForRoute(route) {
  return routeSlug(route);
}

export function slugForElement({ tag = 'el', id = '', className = '', index = 1 } = {}) {
  const cleanTag = String(tag || 'el').toLowerCase().replace(/[^a-z0-9]+/g, '') || 'el';
  const cleanId = String(id || '').trim().replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-+|-+$/g, '');
  const firstClass = String(className || '')
    .trim()
    .split(/\s+/)
    .find((cls) => cls && !cls.includes('[') && !cls.includes(':'))
    ?.replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '') || '';
  const suffix = cleanId || firstClass;
  const num = String(Math.max(1, Number(index) || 1)).padStart(2, '0');
  const raw = suffix ? `${num}-${cleanTag}-${suffix}` : `${num}-${cleanTag}`;
  return raw.toLowerCase().slice(0, 48).replace(/-+$/g, '');
}

export function parseArgs(argv) {
  const out = {
    widths: [...DEFAULT_WIDTHS],
    selectors: [...DEFAULT_SELECTORS],
    maxCrops: DEFAULT_MAX_CROPS,
    motion: false,
    serve: false,
    serveFile: null,
    port: 4412,
    strictPort: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i];
    const value = () => {
      const next = argv[++i];
      if (next === undefined || next.startsWith('--')) throw Error(`Missing value for ${flag}`);
      return next;
    };
    if (flag === '--help' || flag === '-h') out.help = true;
    else if (flag === '--compare') out.compare = { before: msysToNative(value()), after: msysToNative(value()) };
    else if (flag === '--comments') out.comments = msysToNative(value());
    else if (flag === '--title') out.title = value();
    else if (flag === '--serve') {
      out.serve = true;
      const peek = argv[i + 1];
      if (peek !== undefined && !peek.startsWith('--')) out.serveFile = msysToNative(argv[++i]);
    }
    else if (flag === '--port') out.port = Number(value());
    else if (flag === '--strict-port') out.strictPort = true;
    else if (flag === '--base') out.base = value().replace(/\/+$/, '');
    else if (flag === '--routes') out.routes = value().split(',').map((r) => r.trim()).filter(Boolean);
    else if (flag === '--widths') out.widths = value().split(',').map((w) => Number(w.trim()));
    else if (flag === '--selectors') out.selectors = value().split(',').map((s) => s.trim()).filter(Boolean);
    else if (flag === '--max-crops') out.maxCrops = Number(value());
    else if (flag === '--out') out.out = msysToNative(value());
    else if (flag === '--motion') out.motion = true;
    else throw Error(`Unknown option: ${flag}`);
  }
  if (out.help) return out;
  if (!Number.isInteger(out.port) || out.port < 0 || out.port > 65535) {
    throw Error('--port must be an integer between 0 and 65535');
  }
  if (out.compare) {
    if (!out.compare.before || !out.compare.after) throw Error('--compare requires <beforeDir> <afterDir>');
    if (!out.out) throw Error('--out <file.html> is required with --compare');
    return out;
  }
  if (out.serve) {
    if (!(out.serveFile || out.out)) throw Error('--serve requires <file.html> or --out <file.html>');
    return out;
  }
  if (!out.base || !/^https?:\/\//.test(out.base)) throw Error('--base must be an http(s) origin, for example http://127.0.0.1:4321');
  if (!out.routes?.length) throw Error('--routes needs a comma-separated list such as /,/contact');
  out.routes = out.routes.map((route) => restoreGitBashRoute(route));
  for (const route of out.routes) {
    if (/^[A-Za-z]:[\\/]/.test(route)) throw Error(`Route "${route}" looks like a Windows path: re-run with MSYS_NO_PATHCONV=1.`);
    if (!route.startsWith('/')) throw Error(`Route "${route}" must start with /`);
  }
  if (!out.out) throw Error('--out <directory> is required');
  if (!out.widths.length || out.widths.some((w) => !Number.isInteger(w) || w < 200 || w > 3840)) {
    throw Error('--widths must contain integers between 200 and 3840');
  }
  if (!out.selectors.length) throw Error('--selectors cannot be empty');
  if (!Number.isInteger(out.maxCrops) || out.maxCrops < 1 || out.maxCrops > 100) {
    throw Error('--max-crops must be an integer between 1 and 100');
  }
  return out;
}

export function evaluateSectionMetrics(item) {
  const tag = String(item.tag || '').toLowerCase();
  const box = item.box ?? { x: 0, y: 0, width: 0, height: 0 };
  const horizontalOverflowPx = Math.max(0, Number(item.horizontalOverflowPx) || 0);
  const gapAbovePx = item.gapAbovePx === null || item.gapAbovePx === undefined ? null : Number(item.gapAbovePx);
  const headingHeightPx = Math.max(0, Number(item.headingHeightPx) || 0);
  const imageFallbackCount = Math.max(0, Number(item.imageFallbackCount) || 0);
  const headerRowCount = item.headerRowCount === null || item.headerRowCount === undefined ? null : Number(item.headerRowCount);
  const overlayOverlapCount = Math.max(0, Number(item.overlayOverlapCount) || 0);
  const anchorClippedCount = Math.max(0, Number(item.anchorClippedCount) || 0);
  const textChars = Math.max(0, Number(item.textChars) || 0);
  const mediaCount = Math.max(0, Number(item.mediaCount) || 0);

  const flags = [];
  if (headingHeightPx > 500) flags.push('tall-heading');
  if (horizontalOverflowPx > 1) flags.push('horizontal-overflow');
  if (imageFallbackCount > 0) flags.push('broken-image');
  if (tag === 'header' && headerRowCount !== null && headerRowCount > 1) flags.push('wrapped-header');
  if (tag === 'header' && overlayOverlapCount > 0) flags.push('overlay-occlusion');
  if (tag !== 'header' && anchorClippedCount > 0) flags.push('anchor-clipped-by-header');
  if (gapAbovePx !== null && gapAbovePx > 180) flags.push('large-gap-above');
  if (tag === 'section' && box.height > 320 && textChars < 20 && mediaCount === 0) flags.push('empty-band');

  return {
    ...item,
    tag,
    box,
    horizontalOverflowPx,
    gapAbovePx,
    headingHeightPx,
    imageFallbackCount,
    headerRowCount,
    overlayOverlapCount,
    anchorClippedCount,
    textChars,
    mediaCount,
    flags,
  };
}

export function formatSummaryMarkdown(manifest) {
  const lines = [
    '# Section and component captures',
    '',
    `- Base: \`${manifest.base}\``,
    `- Routes: ${manifest.routes.map((r) => `\`${r}\``).join(', ')}`,
    `- Widths: ${manifest.widths.join(', ')}px`,
    `- Captured crops: ${manifest.crops.length}`,
    `- Flagged crops: ${manifest.crops.filter((c) => c.flags.length > 0).length}`,
    '',
    '| Route | Width | Element | File | Box | Flags |',
    '| --- | --- | --- | --- | --- | --- |',
  ];
  for (const crop of manifest.crops) {
    const boxText = `${Math.round(crop.box.width)}x${Math.round(crop.box.height)}`;
    const flagsText = crop.flags.length ? crop.flags.join(', ') : 'none';
    lines.push(`| \`${crop.route}\` | ${crop.width}px | \`${crop.label}\` | \`${crop.file}\` | ${boxText} | ${flagsText} |`);
  }
  return lines.join('\n') + '\n';
}

function loadChromium() {
  let chromium;
  for (const base of [path.join(process.cwd(), 'package.json'), import.meta.url]) {
    try {
      ({ chromium } = createRequire(base)('@playwright/test'));
      break;
    } catch {}
  }
  if (!chromium) throw Error('review:capture-sections needs @playwright/test and an installed Chromium (npx playwright install chromium).');
  return chromium;
}

export async function captureSections(options) {
  const chromium = loadChromium();
  const base = await reachableBase(options.base);
  mkdirSync(options.out, { recursive: true });
  const browser = await chromium.launch({ headless: true });
  const crops = [];

  try {
    for (const width of options.widths) {
      const height = width <= 480 ? 844 : 900;
      const context = await browser.newContext({
        viewport: { width, height },
        reducedMotion: options.motion ? 'no-preference' : 'reduce',
      });
      const page = await context.newPage();

      try {
        for (const route of options.routes) {
          await page.goto(`${base}${route}`, { waitUntil: 'load', timeout: 30000 });
          await page.addStyleTag({ content: 'astro-dev-toolbar { display: none !important; } [data-baseline-crop-hidden] { visibility: hidden !important; pointer-events: none !important; }' }).catch(() => {});
          await page.evaluate(async () => {
            if (document.fonts?.ready) await document.fonts.ready;
            const totalH = document.documentElement.scrollHeight;
            for (let y = 0; y < totalH; y += Math.max(300, window.innerHeight * 0.8)) {
              window.scrollTo(0, y);
              await new Promise((r) => setTimeout(r, 80));
            }
            window.scrollTo(0, 0);
            for (const img of document.querySelectorAll('img')) {
              if (!img.complete) {
                await new Promise((resolve) => {
                  img.addEventListener('load', resolve, { once: true });
                  img.addEventListener('error', resolve, { once: true });
                  setTimeout(resolve, 1500);
                });
              }
            }
          });

          const rawItems = await page.evaluate(({ selectors, maxCrops }) => {
            const seen = new Set();
            const matched = [];
            for (const selector of selectors) {
              for (const el of document.querySelectorAll(selector)) {
                if (seen.has(el)) continue;
                seen.add(el);
                const style = getComputedStyle(el);
                if (style.display === 'none' || style.visibility === 'hidden') continue;
                const rect = el.getBoundingClientRect();
                if (rect.width < 4 || rect.height < 4) continue;
                matched.push({ el, selector, rect });
              }
            }
            matched.sort((a, b) => (a.rect.top + window.scrollY) - (b.rect.top + window.scrollY));
            const picked = matched.slice(0, maxCrops);

            const stickyHeaderHeightPx = (() => {
              let h = 0;
              for (const hdr of document.querySelectorAll('header[data-sticky-header], header')) {
                const cs = getComputedStyle(hdr);
                if (cs.display === 'none' || cs.visibility === 'hidden') continue;
                if (!hdr.hasAttribute('data-sticky-header') && cs.position !== 'sticky' && cs.position !== 'fixed') continue;
                h = Math.max(h, Math.ceil(hdr.getBoundingClientRect().height));
              }
              return h;
            })();

            let prevSectionBottom = null;
            return picked.map(({ el, selector, rect }, idx) => {
              const absTop = rect.top + window.scrollY;
              const absBottom = absTop + rect.height;
              const tag = el.tagName.toLowerCase();
              const isSectionFlow = tag === 'section' || selector.includes('section');
              const gapAbovePx = isSectionFlow && prevSectionBottom !== null
                ? Math.round(absTop - prevSectionBottom)
                : null;
              if (isSectionFlow) prevSectionBottom = Math.max(prevSectionBottom ?? 0, absBottom);

              const headings = [...el.querySelectorAll('h1, h2')];
              const headingHeightPx = headings.reduce((max, h) => Math.max(max, Math.round(h.getBoundingClientRect().height)), 0);
              const imgs = [...el.querySelectorAll('img')];
              const brokenImgs = imgs.filter((img) => img.complete && img.naturalWidth === 0).length;
              const fallbacks = el.querySelectorAll('.image-fallback').length;
              const mediaCount = imgs.length + el.querySelectorAll('svg, video, canvas').length;
              const normalizedText = (el.textContent || '').trim().replace(/\s+/g, ' ');
              const textChars = normalizedText.length;
              const textSnippet = normalizedText.slice(0, 800);

              const hasBleedDescendant = el.querySelector('.bleed') !== null;
              let horizontalOverflowPx = Math.max(0, Math.round(el.scrollWidth - el.clientWidth));
              if (horizontalOverflowPx > 1 && hasBleedDescendant && document.documentElement.scrollWidth <= window.innerWidth + 1) {
                const elRect = el.getBoundingClientRect();
                const nonBleedOverflow = [...el.querySelectorAll('*')].some((node) => {
                  if (node.closest('.bleed')) return false;
                  const nr = node.getBoundingClientRect();
                  return nr.width > 0 && nr.height > 0 && (nr.left < elRect.left - 1.5 || nr.right > elRect.right + 1.5);
                });
                if (!nonBleedOverflow) horizontalOverflowPx = 0;
              }

              let anchorClippedCount = 0;
              if (tag !== 'header' && stickyHeaderHeightPx > 0) {
                const anchored = el.matches('[id]') ? [el, ...el.querySelectorAll('[id]')] : [...el.querySelectorAll('[id]')];
                for (const node of anchored) {
                  const nr = node.getBoundingClientRect();
                  if (nr.width < 1 || nr.height < 1) continue;
                  const smt = parseFloat(getComputedStyle(node).scrollMarginTop) || 0;
                  if (smt < stickyHeaderHeightPx - 1) anchorClippedCount += 1;
                }
              }

              let headerRowCount = null;
              let overlayOverlapCount = 0;
              if (tag === 'header') {
                const items = [...el.querySelectorAll('a, button')].filter((ctrl) => {
                  const cs = getComputedStyle(ctrl);
                  if (cs.display === 'none' || cs.visibility === 'hidden') return false;
                  const r = ctrl.getBoundingClientRect();
                  return r.width > 4 && r.height > 4 && !ctrl.classList.contains('skip-link');
                });
                const centers = items.map((ctrl) => Math.round(ctrl.getBoundingClientRect().top + ctrl.getBoundingClientRect().height / 2));
                const rows = [];
                for (const c of centers) {
                  if (!rows.some((existing) => Math.abs(existing - c) <= 10)) rows.push(c);
                }
                headerRowCount = rows.length;

                const overlayBar = document.querySelector('baseline-review-overlay')?.shadowRoot?.querySelector('.top-vp-bar');
                if (overlayBar && !overlayBar.hidden && getComputedStyle(overlayBar).display !== 'none') {
                  const barRect = overlayBar.getBoundingClientRect();
                  if (barRect.width >= 4 && barRect.height >= 4) {
                    const controls = [...el.querySelectorAll('a, button, select, summary')].filter((ctrl) => {
                      const cs = getComputedStyle(ctrl);
                      if (cs.display === 'none' || cs.visibility === 'hidden') return false;
                      const r = ctrl.getBoundingClientRect();
                      return r.width >= 4 && r.height >= 4 && !ctrl.classList.contains('skip-link');
                    });
                    for (const ctrl of controls) {
                      const r = ctrl.getBoundingClientRect();
                      if (!(barRect.right <= r.left || barRect.left >= r.right || barRect.bottom <= r.top || barRect.top >= r.bottom)) {
                        overlayOverlapCount += 1;
                      }
                    }
                  }
                }
              }

              return {
                order: idx + 1,
                selector,
                tag,
                id: el.id || '',
                className: typeof el.className === 'string' ? el.className : '',
                box: {
                  x: Math.round(rect.left + window.scrollX),
                  y: Math.round(absTop),
                  width: Math.round(rect.width),
                  height: Math.round(rect.height),
                },
                horizontalOverflowPx,
                hasBleedDescendant,
                gapAbovePx,
                headingHeightPx,
                imageFallbackCount: brokenImgs + fallbacks,
                headerRowCount,
                overlayOverlapCount,
                anchorClippedCount,
                textChars,
                textSnippet,
                mediaCount,
              };
            });
          }, { selectors: options.selectors, maxCrops: options.maxCrops });

          for (const item of rawItems) {
            const label = slugForElement({ tag: item.tag, id: item.id, className: item.className, index: item.order });
            const file = `${slugForRoute(route)}-${width}-${label}.png`;
            const targetPath = path.join(options.out, file);
            const locatorIndex = await page.evaluate(({ selectors, maxCrops, targetOrder }) => {
              const seen = new Set();
              const matched = [];
              for (const selector of selectors) {
                for (const el of document.querySelectorAll(selector)) {
                  if (seen.has(el)) continue;
                  seen.add(el);
                  const style = getComputedStyle(el);
                  if (style.display === 'none' || style.visibility === 'hidden') continue;
                  const rect = el.getBoundingClientRect();
                  if (rect.width < 4 || rect.height < 4) continue;
                  matched.push({ el, top: rect.top + window.scrollY });
                }
              }
              matched.sort((a, b) => a.top - b.top);
              const entry = matched[targetOrder - 1];
              if (!entry) return false;
              entry.el.setAttribute('data-baseline-crop-target', String(targetOrder));
              return true;
            }, { selectors: options.selectors, maxCrops: options.maxCrops, targetOrder: item.order });

            let captured = false;
            if (locatorIndex) {
              const locator = page.locator(`[data-baseline-crop-target="${item.order}"]`).first();
              try {
                if (item.tag !== 'header') {
                  await page.evaluate((ord) => {
                    const target = document.querySelector(`[data-baseline-crop-target="${ord}"]`);
                    for (const hdr of document.querySelectorAll('header[data-sticky-header], header')) {
                      if (target && hdr.contains(target)) continue;
                      const pos = getComputedStyle(hdr).position;
                      if (hdr.hasAttribute('data-sticky-header') || pos === 'sticky' || pos === 'fixed') {
                        hdr.setAttribute('data-baseline-crop-hidden', '');
                      }
                    }
                  }, item.order);
                }
                if (item.hasBleedDescendant) {
                  const clipY = Math.max(0, item.box.y);
                  const docHeight = await page.evaluate(() => document.documentElement.scrollHeight);
                  const clipH = Math.max(1, Math.min(item.box.height, docHeight - clipY));
                  await page.screenshot({
                    path: targetPath,
                    fullPage: true,
                    clip: { x: 0, y: clipY, width, height: clipH },
                    animations: options.motion ? 'allow' : 'disabled',
                    timeout: 15000,
                  });
                } else {
                  await locator.screenshot({
                    path: targetPath,
                    animations: options.motion ? 'allow' : 'disabled',
                    timeout: 15000,
                  });
                }
                captured = true;
              } catch {
                captured = false;
              } finally {
                await page.evaluate((ord) => {
                  document.querySelector(`[data-baseline-crop-target="${ord}"]`)?.removeAttribute('data-baseline-crop-target');
                  for (const hidden of document.querySelectorAll('[data-baseline-crop-hidden]')) {
                    hidden.removeAttribute('data-baseline-crop-hidden');
                  }
                }, item.order).catch(() => {});
              }
            }

            const evaluated = evaluateSectionMetrics({
              route,
              width,
              label,
              file: captured ? file : null,
              ...item,
            });
            delete evaluated.id;
            delete evaluated.className;
            delete evaluated.order;
            crops.push(evaluated);
          }
        }
      } finally {
        await context.close();
      }
    }
  } finally {
    await browser.close();
  }

  const manifest = {
    version: 1,
    base,
    routes: options.routes,
    widths: options.widths,
    selectors: options.selectors,
    crops,
  };
  writeFileSync(path.join(options.out, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  writeFileSync(path.join(options.out, 'summary.md'), formatSummaryMarkdown(manifest));
  return manifest;
}

function escHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sha256File(filePath) {
  try {
    if (!filePath || !existsSync(filePath)) return null;
    return createHash('sha256').update(readFileSync(filePath)).digest('hex');
  } catch {
    return null;
  }
}

function relPosix(fromDir, targetPath) {
  return path.relative(fromDir, targetPath).split(path.sep).join('/');
}

function normalizeCompareRoute(route) {
  const s = String(route || '/').split('?')[0].split('#')[0].trim() || '/';
  if (s === '/') return '/';
  return s.endsWith('/') ? s : `${s}/`;
}

export function describePairChanges(pair, store = null) {
  const b = pair.before;
  const a = pair.after;
  const metricDeltas = [];
  if (!b && a) metricDeltas.push('New element captured in After');
  else if (b && !a) metricDeltas.push('Element removed in After');
  else if (b && a) {
    const dH = Math.round(a.box?.height ?? 0) - Math.round(b.box?.height ?? 0);
    const dW = Math.round(a.box?.width ?? 0) - Math.round(b.box?.width ?? 0);
    const bText = Number(b.textChars);
    const aText = Number(a.textChars);
    const dT = Number.isFinite(bText) && Number.isFinite(aText) ? aText - bText : 0;
    const bMedia = Number(b.mediaCount);
    const aMedia = Number(a.mediaCount);
    const dM = Number.isFinite(bMedia) && Number.isFinite(aMedia) ? aMedia - bMedia : 0;
    if (Math.abs(dH) >= 2) metricDeltas.push(`Height ${dH > 0 ? `+${dH}` : dH}px`);
    if (Math.abs(dW) >= 2) metricDeltas.push(`Width ${dW > 0 ? `+${dW}` : dW}px`);
    if (dT !== 0) metricDeltas.push(`Text ${dT > 0 ? `+${dT}` : dT} chars`);
    if (dM !== 0) metricDeltas.push(`Media ${dM > 0 ? `+${dM}` : dM}`);
    const bFlags = new Set(b.flags ?? []);
    const aFlags = new Set(a.flags ?? []);
    const fixedFlags = [...bFlags].filter((f) => !aFlags.has(f));
    const addedFlags = [...aFlags].filter((f) => !bFlags.has(f));
    if (fixedFlags.length) metricDeltas.push(`Fixed flags: ${fixedFlags.join(', ')}`);
    if (addedFlags.length) metricDeltas.push(`New flags: ${addedFlags.join(', ')}`);
  }

  const matchedComments = [];
  const comments = Array.isArray(store?.comments) ? store.comments : [];
  if (comments.length > 0) {
    const routeKey = normalizeCompareRoute(pair.route);
    const tag = String(b?.tag || a?.tag || '').toLowerCase();
    const labelToken = String(pair.label || '').replace(/^\d+-[a-z0-9]+-/i, '').trim().toLowerCase();
    const refBox = b?.box || a?.box;
    const snippetLower = String(b?.textSnippet || a?.textSnippet || '').toLowerCase();
    for (const c of comments) {
      if (normalizeCompareRoute(c.page || c.route || '/') !== routeKey) continue;
      if (c.kind === 'tune' || c.selector === ':root') {
        if (pair.changed && tag !== 'footer') matchedComments.push(c);
        continue;
      }
      const cBox = c.region || c.box;
      let yMatch = false;
      if (refBox && cBox && Number.isFinite(cBox.y) && Number.isFinite(cBox.height)) {
        const y0 = refBox.y - 48;
        const y1 = refBox.y + refBox.height + 48;
        const cy0 = cBox.y;
        const cy1 = cBox.y + cBox.height;
        const looksHeader = tag === 'header';
        if (!looksHeader || cy0 < 120 || String(c.selector || '').includes('header')) {
          yMatch = cy1 >= y0 && cy0 <= y1;
        }
      }
      const hay = [
        c.selector,
        c.label,
        ...(Array.isArray(c.nearby) ? c.nearby.map((n) => `${n.selector || ''} ${n.label || ''}`) : []),
      ].join(' ').toLowerCase();
      const idMatch = Boolean(labelToken && labelToken !== 'section' && labelToken.length >= 3 && hay.includes(labelToken));
      const textClue = String(c.elementText || '').trim().toLowerCase();
      const textMatch = Boolean(snippetLower && textClue.length >= 6 && snippetLower.includes(textClue.slice(0, 40)));
      if (yMatch || idMatch || textMatch) matchedComments.push(c);
    }
  }

  const notes = [];
  if (matchedComments.length === 0 && pair.changed && metricDeltas.length === 0) {
    notes.push('Visual pixels updated without bounding-box shift (use Diff overlay or Flip to spot the exact area)');
  }
  return { metricDeltas, matchedComments, notes };
}

export function renderComparisonHtml({ beforeManifest, afterManifest, pairs, store = null, title = 'Before / After Visual Comparison' }) {
  const routes = [...new Set(pairs.map((p) => p.route))];
  const widths = [...new Set(pairs.map((p) => p.width))].sort((a, b) => b - a);
  const changedCount = pairs.filter((p) => p.changed).length;
  const beforeFlagged = pairs.filter((p) => (p.before?.flags?.length ?? 0) > 0).length;
  const afterFlagged = pairs.filter((p) => (p.after?.flags?.length ?? 0) > 0).length;
  const defaultChangedOnly = changedCount > 0 && changedCount < pairs.length;

  const commentsHtml = (() => {
    if (!store || typeof store !== 'object') return '';
    const verdictParts = [];
    if (store.mark !== null && store.mark !== undefined) verdictParts.push(`Mark: ${escHtml(store.mark)}/10`);
    if (store.direction) verdictParts.push(`Verdict: ${escHtml(store.direction)}`);
    const comments = Array.isArray(store.comments) ? store.comments : [];
    const itemsHtml = comments.map((c) => {
      const tags = Array.isArray(c.tags) && c.tags.length ? `<span class="pill">${c.tags.map(escHtml).join(', ')}</span>` : '';
      const details = [];
      if (c.text) details.push(`<div>${escHtml(c.text)}</div>`);
      if (Array.isArray(c.tunerChanges) && c.tunerChanges.length) {
        details.push(`<code>${c.tunerChanges.map((t) => escHtml(`${t.property}: ${t.before} -> ${t.after}`)).join('; ')}</code>`);
      }
      if (Array.isArray(c.copyChanges) && c.copyChanges.length) {
        details.push(`<code>${c.copyChanges.map((d) => escHtml(`"${d.before}" -> "${d.after}"`)).join('; ')}</code>`);
      }
      const replies = Array.isArray(c.replies) && c.replies.length
        ? `<div class="comment-reply">${c.replies.map((r) => escHtml(`${r.author || 'agent'}: ${r.text}`)).join(' | ')}</div>`
        : '';
      return `<li class="comment-item"><div class="comment-head"><strong>${escHtml(c.id)}</strong> <span class="pill">${escHtml(c.status || 'open')}</span> <span class="pill">${escHtml(c.kind || 'element')}</span> ${tags}</div>${details.join('')}${replies}</li>`;
    }).join('');
    return `<details class="feedback-panel" open>
      <summary>Review feedback &amp; verdict (${comments.length} item${comments.length === 1 ? '' : 's'}${verdictParts.length ? ` · ${verdictParts.join(' · ')}` : ''})</summary>
      ${store.sendNote ? `<p class="send-note">${escHtml(store.sendNote)}</p>` : ''}
      ${comments.length ? `<ul class="comment-list">${itemsHtml}</ul>` : '<p class="muted">No pinned comments recorded.</p>'}
    </details>`;
  })();

  const cardsHtml = pairs.map((pair, idx) => {
    const statusLabel = !pair.before ? 'Added' : !pair.after ? 'Removed' : pair.changed ? 'Changed' : 'Unchanged';
    const statusClass = statusLabel.toLowerCase();
    const bBox = pair.before?.box ? `${Math.round(pair.before.box.width)}x${Math.round(pair.before.box.height)}` : 'missing';
    const aBox = pair.after?.box ? `${Math.round(pair.after.box.width)}x${Math.round(pair.after.box.height)}` : 'missing';
    const bFlags = pair.before?.flags?.length ? pair.before.flags : [];
    const aFlags = pair.after?.flags?.length ? pair.after.flags : [];
    const flagBadges = [
      ...bFlags.map((f) => `<span class="flag flag--before">before: ${escHtml(f)}</span>`),
      ...aFlags.map((f) => `<span class="flag flag--after">after: ${escHtml(f)}</span>`),
    ].join('');

    const { metricDeltas, matchedComments, notes } = describePairChanges(pair, store);
    const changesParts = [];
    if (metricDeltas.length) {
      changesParts.push(`<div class="delta-pills">${metricDeltas.map((d) => `<span class="delta-pill">${escHtml(d)}</span>`).join('')}</div>`);
    }
    if (matchedComments.length) {
      changesParts.push(`<ul class="pair__pin-list">${matchedComments.map((c) => {
        const latestAgentReply = Array.isArray(c.replies) ? [...c.replies].reverse().find((r) => !String(r.text || '').startsWith('Acknowledged')) : null;
        const copyDiff = Array.isArray(c.copyChanges) && c.copyChanges.length
          ? ` Copy edit: "${c.copyChanges[0].before}" -> "${c.copyChanges[0].after}".`
          : '';
        const tuneDiff = Array.isArray(c.tunerChanges) && c.tunerChanges.length
          ? ` Tokens: ${c.tunerChanges.map((t) => `${t.property} -> ${t.after}`).join(', ')}.`
          : '';
        const askText = c.text ? c.text : (Array.isArray(c.tags) && c.tags.includes('keep') ? 'Keep intact' : (c.elementText || c.label || c.selector));
        const replyText = latestAgentReply ? ` Fix: ${latestAgentReply.text}` : '';
        return `<li><strong>${escHtml(c.id)}</strong> <span class="pill">${escHtml(c.kind || 'element')}</span> ${escHtml(askText)}${escHtml(copyDiff)}${escHtml(tuneDiff)}${replyText ? `<span class="pair__fix">${escHtml(replyText)}</span>` : ''}</li>`;
      }).join('')}</ul>`);
    }
    for (const n of notes) {
      changesParts.push(`<p class="muted" style="margin:0">${escHtml(n)}</p>`);
    }
    const changesHtml = (pair.changed || changesParts.length > 0) && changesParts.length > 0
      ? `<div class="pair__changes"><span class="pair__changes-label">What changed</span><div class="pair__changes-body">${changesParts.join('')}</div></div>`
      : '';

    const beforeMedia = pair.beforeSrc
      ? `<button type="button" class="shot-btn" data-zoom data-side="before" data-idx="${idx}" aria-label="Zoom before capture for ${escHtml(pair.label)}"><img src="${escHtml(pair.beforeSrc)}" alt="Before ${escHtml(pair.route)} ${pair.width}px ${escHtml(pair.label)}" loading="lazy"></button>`
      : `<div class="missing">No before capture</div>`;
    const afterMedia = pair.afterSrc
      ? `<button type="button" class="shot-btn" data-zoom data-side="after" data-idx="${idx}" aria-label="Zoom after capture for ${escHtml(pair.label)}"><img src="${escHtml(pair.afterSrc)}" alt="After ${escHtml(pair.route)} ${pair.width}px ${escHtml(pair.label)}" loading="lazy"></button>`
      : `<div class="missing">No after capture</div>`;
    const diffMedia = (pair.beforeSrc && pair.afterSrc)
      ? `<figure class="shot shot--diff" data-pane="diff">
          <figcaption>Diff overlay (bright highlights = changed pixels)</figcaption>
          <div class="diff-wrap"><img class="diff-base" src="${escHtml(pair.beforeSrc)}" alt="" loading="lazy"><img class="diff-over" src="${escHtml(pair.afterSrc)}" alt="Pixel diff ${escHtml(pair.route)} ${pair.width}px ${escHtml(pair.label)}" loading="lazy"></div>
        </figure>`
      : '';

    return `<article class="pair" data-idx="${idx}" data-route="${escHtml(pair.route)}" data-width="${pair.width}" data-changed="${pair.changed ? '1' : '0'}">
      <header class="pair__head">
        <div class="pair__title">
          <span class="pill">${escHtml(pair.route)}</span>
          <span class="pill">${pair.width}px</span>
          <strong>${escHtml(pair.label)}</strong>
          <span class="status status--${statusClass}">${statusLabel}</span>
          ${flagBadges}
        </div>
        <div class="pair__meta">
          ${pair.changed && pair.beforeSrc && pair.afterSrc ? `<span class="diff-pct" data-diff-pct="${idx}" hidden></span>` : ''}
          <span class="muted">${escHtml(bBox)} &rarr; ${escHtml(aBox)}</span>
          <button type="button" class="btn btn--sm flip-btn" data-flip="${idx}" hidden>Showing: After (click to flip)</button>
        </div>
      </header>
      ${changesHtml}
      <div class="pair__grid" data-pair-grid="${idx}">
        <figure class="shot shot--before" data-pane="before">
          <figcaption>Before</figcaption>
          ${beforeMedia}
        </figure>
        <figure class="shot shot--after" data-pane="after">
          <figcaption>After</figcaption>
          ${afterMedia}
        </figure>
        ${diffMedia}
      </div>
    </article>`;
  }).join('\n');

  const safeData = JSON.stringify({
    pairs: pairs.map((p) => ({
      route: p.route,
      width: p.width,
      label: p.label,
      beforeSrc: p.beforeSrc || '',
      afterSrc: p.afterSrc || '',
    })),
  }).replace(/</g, '\\u003c');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escHtml(title)}</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; font: 400 14px/1.5 system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; background: #111113; color: #f4f4f5; }
    .topbar { position: sticky; top: 0; z-index: 20; background: rgba(20, 20, 24, 0.96); backdrop-filter: blur(10px); border-bottom: 1px solid #2e2e36; padding: 12px 20px; display: flex; flex-direction: column; gap: 10px; }
    .topbar__row { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px 16px; }
    h1 { margin: 0; font-size: 17px; font-weight: 600; }
    .stats { display: flex; flex-wrap: wrap; gap: 8px; font-size: 12px; color: #a1a1aa; }
    .controls { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 14px; }
    .group { display: inline-flex; flex-wrap: wrap; align-items: center; gap: 4px; }
    .btn { height: 28px; padding: 0 10px; border-radius: 999px; border: 1px solid #383842; background: #1d1d22; color: #e4e4e7; font: inherit; font-size: 12px; cursor: pointer; }
    .btn:hover { background: #292932; }
    .btn[aria-pressed="true"] { background: #f59e0b; color: #18181b; border-color: #f59e0b; font-weight: 600; }
    .btn--sm { height: 24px; padding: 0 9px; font-size: 11px; }
    .check { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; cursor: pointer; user-select: none; }
    main { max-width: 1520px; margin: 0 auto; padding: 18px 20px 48px; display: flex; flex-direction: column; gap: 16px; }
    .feedback-panel { background: #18181c; border: 1px solid #2e2e36; border-radius: 12px; padding: 10px 14px; }
    .feedback-panel summary { cursor: pointer; font-weight: 600; }
    .send-note { margin: 8px 0 0; color: #e4e4e7; }
    .comment-list { list-style: none; margin: 10px 0 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 8px; }
    .comment-item { background: #111114; border: 1px solid #27272f; border-radius: 8px; padding: 8px 10px; font-size: 12px; display: flex; flex-direction: column; gap: 4px; }
    .comment-head { display: flex; flex-wrap: wrap; align-items: center; gap: 5px; }
    .comment-reply { color: #a1a1aa; border-top: 1px solid #24242b; padding-top: 4px; margin-top: 2px; }
    .pair { background: #18181c; border: 1px solid #2e2e36; border-radius: 12px; overflow: hidden; }
    .pair[hidden] { display: none; }
    .pair__head { padding: 10px 14px; border-bottom: 1px solid #27272f; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; }
    .pair__title, .pair__meta { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
    .pill { display: inline-flex; align-items: center; padding: 1px 8px; border-radius: 999px; background: #26262e; border: 1px solid #383844; font-size: 11px; color: #d4d4d8; }
    .status { display: inline-flex; padding: 1px 8px; border-radius: 999px; font-size: 11px; font-weight: 600; }
    .status--changed { background: rgba(245, 158, 11, 0.18); color: #fcd34d; border: 1px solid rgba(245, 158, 11, 0.45); }
    .status--unchanged { background: rgba(161, 161, 170, 0.14); color: #a1a1aa; border: 1px solid #383842; }
    .status--added { background: rgba(74, 222, 128, 0.16); color: #86efac; border: 1px solid rgba(74, 222, 128, 0.4); }
    .status--removed { background: rgba(248, 113, 113, 0.16); color: #fca5a5; border: 1px solid rgba(248, 113, 113, 0.4); }
    .flag { display: inline-flex; padding: 1px 8px; border-radius: 999px; font-size: 11px; background: rgba(239, 68, 68, 0.16); color: #fca5a5; border: 1px solid rgba(239, 68, 68, 0.4); }
    .pair__changes { padding: 9px 14px; background: #141419; border-bottom: 1px solid #27272f; display: flex; flex-wrap: wrap; align-items: flex-start; gap: 8px 12px; font-size: 12px; }
    .pair__changes-label { font-size: 11px; text-transform: uppercase; letter-spacing: 0.05em; color: #fbbf24; font-weight: 600; padding-top: 2px; }
    .pair__changes-body { flex: 1 1 320px; display: flex; flex-direction: column; gap: 6px; }
    .delta-pills { display: flex; flex-wrap: wrap; gap: 5px; }
    .delta-pill { display: inline-flex; padding: 1px 8px; border-radius: 999px; font-size: 11px; background: rgba(56, 189, 248, 0.14); color: #bae6fd; border: 1px solid rgba(56, 189, 248, 0.35); }
    .diff-pct { display: inline-flex; padding: 1px 8px; border-radius: 999px; font-size: 11px; background: rgba(245, 158, 11, 0.14); color: #fde68a; border: 1px solid rgba(245, 158, 11, 0.35); font-variant-numeric: tabular-nums; }
    .pair__pin-list { margin: 0; padding-left: 16px; display: flex; flex-direction: column; gap: 4px; color: #e4e4e7; }
    .pair__fix { display: block; color: #86efac; margin-top: 1px; }
    .pair__grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; padding: 12px 14px; background: #141418; }
    .shot--diff { display: none; }
    body[data-mode="flip"] .pair__grid { grid-template-columns: minmax(0, 1fr); }
    body[data-mode="flip"] .pair[data-showing="after"] .shot--before { display: none; }
    body[data-mode="flip"] .pair[data-showing="before"] .shot--after { display: none; }
    body[data-mode="diff"] .pair__grid { grid-template-columns: minmax(0, 1fr); }
    body[data-mode="diff"] .shot--before,
    body[data-mode="diff"] .shot--after { display: none; }
    body[data-mode="diff"] .shot--diff { display: flex; }
    .diff-wrap { position: relative; border: 1px solid #2e2e36; border-radius: 8px; background: #000000; overflow: hidden; }
    .diff-base { display: block; max-width: 100%; height: auto; margin: 0 auto; }
    .diff-over { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; mix-blend-mode: difference; filter: contrast(2.2) saturate(2); }
    .shot { margin: 0; display: flex; flex-direction: column; gap: 6px; min-width: 0; }
    .shot figcaption { font-size: 11px; text-transform: uppercase; letter-spacing: 0.05em; color: #a1a1aa; }
    .shot-btn { padding: 0; border: 1px solid #2e2e36; border-radius: 8px; background: #ffffff; cursor: zoom-in; overflow: hidden; display: block; width: 100%; text-align: left; }
    .shot-btn img { display: block; max-width: 100%; height: auto; margin: 0 auto; }
    .missing { padding: 28px 16px; border: 1px dashed #3a3a46; border-radius: 8px; text-align: center; color: #a1a1aa; font-size: 12px; }
    .muted { color: #a1a1aa; font-size: 12px; }
    @media (max-width: 820px) { .pair__grid { grid-template-columns: minmax(0, 1fr); } }
    dialog#zoom-dialog { max-width: 96vw; max-height: 94vh; padding: 0; border: 1px solid #3f3f4a; border-radius: 12px; background: #18181c; color: #f4f4f5; }
    dialog#zoom-dialog::backdrop { background: rgba(0, 0, 0, 0.78); }
    .zoom-head { padding: 10px 14px; border-bottom: 1px solid #2e2e36; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; }
    .zoom-body { padding: 14px; overflow: auto; max-height: calc(94vh - 58px); background: #0f0f12; text-align: center; }
    .zoom-body img { max-width: 100%; height: auto; background: #ffffff; border-radius: 6px; }
  </style>
</head>
<body data-mode="side">
  <header class="topbar">
    <div class="topbar__row">
      <h1>${escHtml(title)}</h1>
      <div class="stats">
        <span>Pairs: <strong id="visible-count">${pairs.length}</strong>/${pairs.length}</span>
        <span>Changed: <strong>${changedCount}</strong></span>
        <span>Flagged: <strong>${beforeFlagged} &rarr; ${afterFlagged}</strong></span>
      </div>
    </div>
    <div class="controls">
      <div class="group" role="group" aria-label="Filter by route">
        <button type="button" class="btn" data-route-filter="all" aria-pressed="true">All routes</button>
        ${routes.map((r) => `<button type="button" class="btn" data-route-filter="${escHtml(r)}" aria-pressed="false">${escHtml(r)}</button>`).join('')}
      </div>
      <div class="group" role="group" aria-label="Filter by width">
        <button type="button" class="btn" data-width-filter="all" aria-pressed="true">All widths</button>
        ${widths.map((w) => `<button type="button" class="btn" data-width-filter="${w}" aria-pressed="false">${w}px</button>`).join('')}
      </div>
      <label class="check"><input type="checkbox" id="changed-only" ${defaultChangedOnly ? 'checked' : ''}> Changed only (${changedCount})</label>
      <div class="group" role="group" aria-label="View mode">
        <button type="button" class="btn" data-view-mode="side" aria-pressed="true">Side by side</button>
        <button type="button" class="btn" data-view-mode="flip" aria-pressed="false">Flip Before/After</button>
        <button type="button" class="btn" data-view-mode="diff" aria-pressed="false">Diff overlay</button>
      </div>
    </div>
  </header>
  <main>
    ${commentsHtml}
    ${pairs.length ? cardsHtml : '<p class="muted">No crop pairs found.</p>'}
  </main>
  <dialog id="zoom-dialog" aria-label="Full size comparison">
    <div class="zoom-head">
      <strong id="zoom-title"></strong>
      <div class="group">
        <button type="button" class="btn" id="zoom-flip">Showing: After (flip)</button>
        <button type="button" class="btn" id="zoom-close">Close</button>
      </div>
    </div>
    <div class="zoom-body"><img id="zoom-img" alt=""></div>
  </dialog>
  <script>
    (() => {
      const DATA = ${safeData};
      const cards = [...document.querySelectorAll('.pair')];
      const flipBtns = [...document.querySelectorAll('.flip-btn')];
      const countEl = document.getElementById('visible-count');
      const changedBox = document.getElementById('changed-only');
      const dialog = document.getElementById('zoom-dialog');
      const zoomTitle = document.getElementById('zoom-title');
      const zoomImg = document.getElementById('zoom-img');
      const zoomFlip = document.getElementById('zoom-flip');
      let routeFilter = 'all';
      let widthFilter = 'all';
      let viewMode = 'side';
      let zoomIdx = -1;
      let zoomSide = 'after';

      for (const card of cards) card.dataset.showing = 'after';

      const applyFilters = () => {
        let visible = 0;
        const onlyChanged = changedBox.checked;
        for (const card of cards) {
          const ok = (routeFilter === 'all' || card.dataset.route === routeFilter)
            && (widthFilter === 'all' || card.dataset.width === widthFilter)
            && (!onlyChanged || card.dataset.changed === '1');
          card.hidden = !ok;
          if (ok) visible += 1;
        }
        countEl.textContent = String(visible);
      };

      const setMode = (mode) => {
        viewMode = mode;
        document.body.dataset.mode = mode;
        for (const btn of document.querySelectorAll('[data-view-mode]')) {
          btn.setAttribute('aria-pressed', String(btn.dataset.viewMode === mode));
        }
        for (const btn of flipBtns) btn.hidden = mode !== 'flip';
      };

      const syncZoom = () => {
        const pair = DATA.pairs[zoomIdx];
        if (!pair) return;
        const src = zoomSide === 'before' ? (pair.beforeSrc || pair.afterSrc) : (pair.afterSrc || pair.beforeSrc);
        const label = zoomSide === 'before' ? 'Before' : 'After';
        zoomTitle.textContent = pair.route + ' · ' + pair.width + 'px · ' + pair.label + ' (' + label + ')';
        zoomImg.src = src;
        zoomImg.alt = label + ' ' + pair.label;
        zoomFlip.textContent = 'Showing: ' + label + ' (flip)';
        zoomFlip.disabled = !(pair.beforeSrc && pair.afterSrc);
      };

      document.addEventListener('click', (event) => {
        const target = event.target instanceof Element ? event.target : null;
        if (!target) return;
        const rBtn = target.closest('[data-route-filter]');
        if (rBtn) {
          routeFilter = rBtn.dataset.routeFilter;
          for (const b of document.querySelectorAll('[data-route-filter]')) b.setAttribute('aria-pressed', String(b === rBtn));
          return applyFilters();
        }
        const wBtn = target.closest('[data-width-filter]');
        if (wBtn) {
          widthFilter = wBtn.dataset.widthFilter;
          for (const b of document.querySelectorAll('[data-width-filter]')) b.setAttribute('aria-pressed', String(b === wBtn));
          return applyFilters();
        }
        const mBtn = target.closest('[data-view-mode]');
        if (mBtn) return setMode(mBtn.dataset.viewMode);
        const fBtn = target.closest('[data-flip]');
        if (fBtn) {
          const card = document.querySelector('.pair[data-idx="' + fBtn.dataset.flip + '"]');
          if (!card) return;
          const next = card.dataset.showing === 'before' ? 'after' : 'before';
          card.dataset.showing = next;
          fBtn.textContent = 'Showing: ' + (next === 'before' ? 'Before' : 'After') + ' (click to flip)';
          return;
        }
        const zBtn = target.closest('[data-zoom]');
        if (zBtn) {
          zoomIdx = Number(zBtn.dataset.idx);
          zoomSide = zBtn.dataset.side === 'before' ? 'before' : 'after';
          syncZoom();
          dialog.showModal();
        }
      });

      changedBox.addEventListener('change', applyFilters);
      applyFilters();

      const computeDiffBadges = () => {
        if (window.location.protocol === 'file:') return;
        document.querySelectorAll('[data-diff-pct]').forEach((badge) => {
          const idx = Number(badge.dataset.diffPct);
          const pairEl = badge.closest('.pair');
          const bImg = pairEl?.querySelector('.shot--before img');
          const aImg = pairEl?.querySelector('.shot--after img');
          if (!bImg || !aImg || !DATA.pairs[idx]) return;
          const measure = () => {
            if (!bImg.complete || !aImg.complete || !bImg.naturalWidth || !aImg.naturalWidth) return;
            try {
              const w = Math.min(360, Math.max(bImg.naturalWidth, aImg.naturalWidth));
              const h = Math.min(480, Math.max(bImg.naturalHeight, aImg.naturalHeight));
              const c1 = document.createElement('canvas');
              const c2 = document.createElement('canvas');
              c1.width = c2.width = w;
              c1.height = c2.height = h;
              const ctx1 = c1.getContext('2d', { willReadFrequently: true });
              const ctx2 = c2.getContext('2d', { willReadFrequently: true });
              ctx1.drawImage(bImg, 0, 0, w, h);
              ctx2.drawImage(aImg, 0, 0, w, h);
              const d1 = ctx1.getImageData(0, 0, w, h).data;
              const d2 = ctx2.getImageData(0, 0, w, h).data;
              let diff = 0;
              const total = w * h;
              for (let i = 0; i < d1.length; i += 4) {
                if (Math.abs(d1[i] - d2[i]) > 12 || Math.abs(d1[i + 1] - d2[i + 1]) > 12 || Math.abs(d1[i + 2] - d2[i + 2]) > 12) diff += 1;
              }
              const pct = ((diff / total) * 100).toFixed(1);
              badge.textContent = pct + '% pixels shifted';
              badge.hidden = false;
            } catch {}
          };
          if (bImg.complete && aImg.complete) measure();
          else {
            bImg.addEventListener('load', measure, { once: true });
            aImg.addEventListener('load', measure, { once: true });
          }
        });
      };
      computeDiffBadges();
      zoomFlip.addEventListener('click', () => {
        zoomSide = zoomSide === 'before' ? 'after' : 'before';
        syncZoom();
      });
      document.getElementById('zoom-close').addEventListener('click', () => dialog.close());
      dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
      document.addEventListener('keydown', (e) => {
        if (!dialog.open) return;
        if (e.key === ' ' || e.key.toLowerCase() === 'f') {
          e.preventDefault();
          zoomFlip.click();
        }
      });
    })();
  </script>
</body>
</html>
`;
}

export function buildComparisonReport({ beforeDir, afterDir, outFile, commentsPath = null, title = 'Before / After Visual Comparison' }) {
  const beforeRoot = path.resolve(beforeDir);
  const afterRoot = path.resolve(afterDir);
  const beforeManifestPath = path.join(beforeRoot, 'manifest.json');
  const afterManifestPath = path.join(afterRoot, 'manifest.json');
  if (!existsSync(beforeManifestPath)) throw Error(`Missing manifest.json in ${beforeRoot}`);
  if (!existsSync(afterManifestPath)) throw Error(`Missing manifest.json in ${afterRoot}`);

  const beforeManifest = JSON.parse(readFileSync(beforeManifestPath, 'utf8'));
  const afterManifest = JSON.parse(readFileSync(afterManifestPath, 'utf8'));
  const store = commentsPath && existsSync(commentsPath) ? JSON.parse(readFileSync(commentsPath, 'utf8')) : null;

  const outResolved = path.resolve(outFile);
  const outDir = path.dirname(outResolved);
  mkdirSync(outDir, { recursive: true });

  const keyFor = (crop) => `${crop.route}::${crop.width}::${crop.label}`;
  const beforeMap = new Map();
  const afterMap = new Map();
  const orderedKeys = [];

  for (const crop of beforeManifest.crops ?? []) {
    const key = keyFor(crop);
    if (!beforeMap.has(key)) orderedKeys.push(key);
    beforeMap.set(key, crop);
  }
  for (const crop of afterManifest.crops ?? []) {
    const key = keyFor(crop);
    if (!beforeMap.has(key) && !afterMap.has(key)) orderedKeys.push(key);
    afterMap.set(key, crop);
  }

  const pairs = orderedKeys.map((key) => {
    const before = beforeMap.get(key) ?? null;
    const after = afterMap.get(key) ?? null;
    const ref = before ?? after;
    const beforeAbs = before?.file ? path.join(beforeRoot, before.file) : null;
    const afterAbs = after?.file ? path.join(afterRoot, after.file) : null;
    const beforeHash = sha256File(beforeAbs);
    const afterHash = sha256File(afterAbs);
    const boxChanged = Boolean(before && after && (
      Math.round(before.box?.width ?? 0) !== Math.round(after.box?.width ?? 0)
      || Math.round(before.box?.height ?? 0) !== Math.round(after.box?.height ?? 0)
    ));
    const flagsChanged = JSON.stringify(before?.flags ?? []) !== JSON.stringify(after?.flags ?? []);
    const bytesChanged = Boolean(beforeHash && afterHash && beforeHash !== afterHash);
    const changed = !before || !after || bytesChanged || boxChanged || flagsChanged;

    return {
      route: ref.route,
      width: ref.width,
      label: ref.label,
      before,
      after,
      beforeSrc: beforeAbs && existsSync(beforeAbs) ? relPosix(outDir, beforeAbs) : null,
      afterSrc: afterAbs && existsSync(afterAbs) ? relPosix(outDir, afterAbs) : null,
      changed,
    };
  });

  const html = renderComparisonHtml({ beforeManifest, afterManifest, pairs, store, title });
  writeFileSync(outResolved, html, 'utf8');
  return {
    outFile: outResolved,
    totalPairs: pairs.length,
    changedCount: pairs.filter((p) => p.changed).length,
    beforeFlagged: pairs.filter((p) => (p.before?.flags?.length ?? 0) > 0).length,
    afterFlagged: pairs.filter((p) => (p.after?.flags?.length ?? 0) > 0).length,
  };
}

const COMPARE_TYPES = Object.freeze({
  '.html': 'text/html; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
});

export function createComparisonServer({ htmlFile, port = 4412, fallbackPort = true, maxPortOffset = 20 }) {
  const resolvedHtml = path.resolve(htmlFile);
  if (!existsSync(resolvedHtml) || !statSync(resolvedHtml).isFile()) {
    throw Error(`Comparison file not found: ${resolvedHtml}`);
  }
  const rootDir = path.dirname(resolvedHtml);
  const entryName = path.basename(resolvedHtml);

  const server = createServer((req, res) => {
    const boundPort = server.address()?.port ?? port;
    const hostHeader = String(req.headers.host ?? '').trim().toLowerCase();
    const validHosts = new Set([`127.0.0.1:${boundPort}`, `localhost:${boundPort}`, `[::1]:${boundPort}`]);
    if (!validHosts.has(hostHeader)) {
      res.writeHead(403, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('Forbidden host');
      return;
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { 'content-type': 'text/plain; charset=utf-8', allow: 'GET, HEAD' });
      res.end('Method not allowed');
      return;
    }

    const rawPath = String(req.url || '/').split('?')[0].split('#')[0];
    let decoded;
    try {
      decoded = decodeURIComponent(rawPath);
    } catch {
      res.writeHead(400, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('Bad URL');
      return;
    }
    if (decoded.includes('\0')) {
      res.writeHead(400, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('Bad URL');
      return;
    }

    const normalizedSlashes = decoded.replace(/\\/g, '/');
    const segments = normalizedSlashes.split('/').filter(Boolean);
    if (segments.includes('..')) {
      res.writeHead(403, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('Forbidden path');
      return;
    }

    const relativeTarget = normalizedSlashes === '/' ? entryName : normalizedSlashes.replace(/^\/+/, '');
    const candidate = path.resolve(rootDir, relativeTarget);
    const rel = path.relative(rootDir, candidate);
    if (rel.startsWith('..') || path.isAbsolute(rel)) {
      res.writeHead(403, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('Forbidden path');
      return;
    }

    if (!existsSync(candidate) || !statSync(candidate).isFile()) {
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }

    const contentType = COMPARE_TYPES[path.extname(candidate).toLowerCase()] ?? 'application/octet-stream';
    res.writeHead(200, {
      'content-type': contentType,
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
    });
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    createReadStream(candidate).pipe(res);
  });

  let attemptPort = port;
  const maxPort = Math.min(65535, port + Math.max(0, maxPortOffset));
  const rawEmit = server.emit.bind(server);
  server.emit = function emitWithPortFallback(event, ...args) {
    if (event === 'error' && fallbackPort && port > 0 && args[0]?.code === 'EADDRINUSE' && attemptPort < maxPort) {
      attemptPort += 1;
      server.listen(attemptPort, '127.0.0.1');
      return true;
    }
    return rawEmit(event, ...args);
  };

  server.listen(attemptPort, '127.0.0.1');
  return server;
}

export async function main(argv = process.argv.slice(2)) {
  let options;
  try {
    options = parseArgs(argv);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
    return null;
  }
  if (options.help) {
    console.log([
      'Usage:',
      '  node scripts/capture-sections.mjs --base <url> --routes /,/contact --out <dir> [--widths 1440,390] [--selectors "header,main > section,footer,.card"] [--max-crops 24] [--motion]',
      '  node scripts/capture-sections.mjs --compare <beforeDir> <afterDir> --out <file.html> [--comments <store.json>] [--title "<heading>"] [--serve [--port 4412] [--strict-port]]',
      '  node scripts/capture-sections.mjs --serve <file.html> [--port 4412] [--strict-port]',
    ].join('\n'));
    return null;
  }
  let servedHtml = null;
  let compareResult = null;
  if (options.compare) {
    compareResult = buildComparisonReport({
      beforeDir: options.compare.before,
      afterDir: options.compare.after,
      outFile: options.out,
      commentsPath: options.comments ?? null,
      title: options.title,
    });
    console.log(`Wrote comparison report (${compareResult.totalPairs} pair(s), ${compareResult.changedCount} changed) to ${compareResult.outFile}`);
    if (!options.serve) {
      const outDir = path.dirname(compareResult.outFile);
      console.log(`Serve over loopback HTTP (renders directly in built-in viewers):`);
      console.log(`  node scripts/capture-sections.mjs --serve "${compareResult.outFile}" --port 4412`);
      console.log(`  npx --yes serve "${outDir}" -l 4412`);
      return compareResult;
    }
    servedHtml = compareResult.outFile;
  } else if (options.serve) {
    servedHtml = options.serveFile || options.out;
  }
  if (servedHtml) {
    const server = createComparisonServer({
      htmlFile: servedHtml,
      port: options.port,
      fallbackPort: !options.strictPort,
    });
    const entryName = path.basename(path.resolve(servedHtml));
    const shutdown = () => {
      server.close(() => process.exit(0));
      setTimeout(() => process.exit(0), 1500).unref();
    };
    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
    server.on('listening', () => {
      const boundPort = server.address()?.port ?? options.port;
      console.log(`Serving visual comparison at http://127.0.0.1:${boundPort}/${entryName} (pid: ${process.pid})`);
    });
    server.on('error', (error) => {
      console.error(error.code === 'EADDRINUSE' ? `Port ${options.port} is in use: pick another with --port.` : error.message);
      process.exitCode = 1;
    });
    return compareResult ?? server;
  }
  const manifest = await captureSections(options);
  const flagged = manifest.crops.filter((c) => c.flags.length > 0).length;
  console.log(`Captured ${manifest.crops.length} section/component crop(s) across ${manifest.routes.length} route(s) (${flagged} flagged) in ${options.out}`);
  return manifest;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
