#!/usr/bin/env node
// Capture cropped screenshots and DOM layout metrics for individual sections and components.
//
//   npm run review:capture-sections -- --base http://127.0.0.1:4321 --routes /,/contact --out ../evidence/crops
//
// Designed for maintainer review loops: produces crisp per-element PNGs at desktop and mobile widths
// along with objective layout/health metrics (overflow, tall headings, wrapped headers, gaps, broken images).
import { mkdirSync, writeFileSync } from 'node:fs';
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
  };
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i];
    const value = () => {
      const next = argv[++i];
      if (next === undefined || next.startsWith('--')) throw Error(`Missing value for ${flag}`);
      return next;
    };
    if (flag === '--help' || flag === '-h') out.help = true;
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
  const textChars = Math.max(0, Number(item.textChars) || 0);
  const mediaCount = Math.max(0, Number(item.mediaCount) || 0);

  const flags = [];
  if (headingHeightPx > 500) flags.push('tall-heading');
  if (horizontalOverflowPx > 1) flags.push('horizontal-overflow');
  if (imageFallbackCount > 0) flags.push('broken-image');
  if (tag === 'header' && headerRowCount !== null && headerRowCount > 1) flags.push('wrapped-header');
  if (tag === 'header' && overlayOverlapCount > 0) flags.push('overlay-occlusion');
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
          await page.addStyleTag({ content: 'astro-dev-toolbar { display: none !important; }' }).catch(() => {});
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
              const textChars = (el.textContent || '').trim().replace(/\s+/g, ' ').length;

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
                horizontalOverflowPx: Math.max(0, Math.round(el.scrollWidth - el.clientWidth)),
                gapAbovePx,
                headingHeightPx,
                imageFallbackCount: brokenImgs + fallbacks,
                headerRowCount,
                overlayOverlapCount,
                textChars,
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
                await locator.screenshot({
                  path: targetPath,
                  animations: options.motion ? 'allow' : 'disabled',
                  timeout: 15000,
                });
                captured = true;
              } catch {
                captured = false;
              } finally {
                await page.evaluate((ord) => {
                  document.querySelector(`[data-baseline-crop-target="${ord}"]`)?.removeAttribute('data-baseline-crop-target');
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
    console.log('Usage: node scripts/capture-sections.mjs --base <url> --routes /,/contact --out <dir> [--widths 1440,390] [--selectors "header,main > section,footer,.card"] [--max-crops 24] [--motion]');
    return null;
  }
  const manifest = await captureSections(options);
  const flagged = manifest.crops.filter((c) => c.flags.length > 0).length;
  console.log(`Captured ${manifest.crops.length} section/component crop(s) across ${manifest.routes.length} route(s) (${flagged} flagged) in ${options.out}`);
  return manifest;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
