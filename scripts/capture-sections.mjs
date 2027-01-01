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

export function computeSectionFlowBottom({ absBottom, pinSpacerBottom = null }) {
  const base = Number.isFinite(Number(absBottom)) ? Number(absBottom) : 0;
  const spacer = pinSpacerBottom === null || pinSpacerBottom === undefined ? NaN : Number(pinSpacerBottom);
  return Number.isFinite(spacer) ? Math.max(base, spacer) : base;
}

export function computeSectionClip({ box, viewportWidth, docHeight, isCurtainStack = false, curtainOverlapPx = 0 }) {
  const rawY = Math.max(0, Math.round(Number(box?.y) || 0));
  const rawH = Math.max(1, Math.round(Number(box?.height) || 1));
  const overlap = Math.max(0, Math.round(Number(curtainOverlapPx) || 0));
  const topPad = isCurtainStack && rawY > 0
    ? Math.min(rawY, Math.min(24, Math.max(8, Math.round(overlap * 0.35))))
    : 0;
  const clipY = Math.max(0, rawY - topPad);
  const clipH = Math.max(1, Math.min(rawH + (rawY - clipY), Math.max(1, Math.round(Number(docHeight) || rawH) - clipY)));
  return { x: 0, y: clipY, width: Math.max(1, Math.round(Number(viewportWidth) || 1)), height: clipH };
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
  const shaderPendingCount = Math.max(0, Number(item.shaderPendingCount) || 0);
  const clippedTextCount = Math.max(0, Number(item.clippedTextCount) || 0);
  const squeezedColumnCount = Math.max(0, Number(item.squeezedColumnCount) || 0);
  const stuckInvisibleCount = Math.max(0, Number(item.stuckInvisibleCount) || 0);
  const textChars = Math.max(0, Number(item.textChars) || 0);
  const mediaCount = Math.max(0, Number(item.mediaCount) || 0);

  const flags = [];
  if (headingHeightPx > 500) flags.push('tall-heading');
  if (horizontalOverflowPx > 1) flags.push('horizontal-overflow');
  if (clippedTextCount > 0) flags.push('clipped-text');
  if (squeezedColumnCount > 0) flags.push('squeezed-column');
  if (stuckInvisibleCount > 0) flags.push('stuck-invisible');
  if (imageFallbackCount > 0) flags.push('broken-image');
  if (shaderPendingCount > 0) flags.push('shader-not-ready');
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
    shaderPendingCount,
    clippedTextCount,
    squeezedColumnCount,
    stuckInvisibleCount,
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
          await page.evaluate(async (motionEnabled) => {
            if (document.fonts?.ready) await document.fonts.ready;
            if (motionEnabled) {
              const motionDeadline = Date.now() + 2400;
              while (
                document.documentElement.classList.contains('motion-prep') &&
                document.documentElement.dataset.motionReady !== 'true' &&
                Date.now() < motionDeadline
              ) {
                await new Promise((r) => setTimeout(r, 60));
              }
            }
            const scrollToInstant = (y) => {
              try { window.smoothScroll?.scrollTo?.(y, { immediate: true, force: true }); } catch {}
              window.scrollTo({ top: y, left: 0, behavior: 'instant' });
              try { window.__baselineMotion?.ScrollTrigger?.update?.(); } catch {}
            };
            const totalH = document.documentElement.scrollHeight;
            for (let y = 0; y < totalH; y += Math.max(300, window.innerHeight * 0.8)) {
              scrollToInstant(y);
              await new Promise((r) => setTimeout(r, 80));
            }
            scrollToInstant(0);
            for (const img of document.querySelectorAll('img')) {
              if (!img.complete) {
                await new Promise((resolve) => {
                  img.addEventListener('load', resolve, { once: true });
                  img.addEventListener('error', resolve, { once: true });
                  setTimeout(resolve, 1500);
                });
              }
            }
            const shaders = [...document.querySelectorAll('[data-shader-surface]')].filter((s) => {
              const sr = s.getBoundingClientRect();
              return sr.width > 0 && sr.height > 0 && sr.bottom >= -260 && sr.top <= window.innerHeight + 260;
            });
            if (shaders.length) {
              const probe = document.createElement('canvas');
              const probeGl = probe.getContext('webgl2') || probe.getContext('webgl');
              const webglOk = Boolean(probeGl);
              try { probeGl?.getExtension?.('WEBGL_lose_context')?.loseContext?.(); } catch {}
              if (webglOk) {
                const shaderDeadline = Date.now() + 2500;
                while (Date.now() < shaderDeadline) {
                  const allReady = shaders.every((s) => {
                    const hasImg = s.dataset.shaderHasImage === 'true';
                    if (hasImg && !motionEnabled) return true;
                    if (hasImg) return s.dataset.shaderTextureReady === 'true';
                    return s.dataset.shaderReady === 'true';
                  });
                  if (allReady) break;
                  await new Promise((r) => setTimeout(r, 60));
                }
                window.dispatchEvent(new CustomEvent('baseline:shader-redraw'));
                await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
              }
            }
          }, options.motion);

          const rawItems = await page.evaluate(async ({ selectors, maxCrops, motionEnabled }) => {
            const seen = new Set();
            const matched = [];
            const expandedSelectors = [];
            for (const selector of selectors) {
              expandedSelectors.push(selector);
              if (/^main\s*>\s*section$/i.test(selector.trim())) {
                expandedSelectors.push('main > .pin-spacer > section');
              }
            }
            for (const selector of expandedSelectors) {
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

            const webglSupported = (() => {
              try {
                const c = document.createElement('canvas');
                return Boolean(c.getContext('webgl2') || c.getContext('webgl'));
              } catch {
                return false;
              }
            })();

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
            const vw = window.innerWidth;
            const vh = window.innerHeight;
            const isHiddenNode = (node) => {
              if (!node || node.nodeType !== 1) return true;
              if (node.closest('baseline-review-overlay, astro-dev-toolbar, [data-baseline-review], [data-audit-ignore], [hidden], [inert], [aria-hidden="true"], .sr-only, .visually-hidden, .screen-reader-text, .skip-link, dialog:not([open]), [popover]:not(:popover-open)')) {
                return true;
              }
              const closedDetails = node.closest('details:not([open])');
              if (closedDetails) {
                const sum = node.closest('summary');
                if (!sum || sum.parentElement !== closedDetails) return true;
              }
              for (let a = node; a && a.nodeType === 1 && a !== document.documentElement; a = a.parentElement) {
                const acs = getComputedStyle(a);
                if (acs.display === 'none' || acs.visibility === 'hidden' || acs.visibility === 'collapse') return true;
                if (acs.clipPath === 'inset(50%)' || acs.clip === 'rect(0px, 0px, 0px, 0px)' || acs.clip === 'rect(1px, 1px, 1px, 1px)') return true;
                if ((acs.overflow === 'hidden' || acs.overflow === 'clip') && a !== document.body) {
                  const ar = a.getBoundingClientRect();
                  if (ar.width <= 2 && ar.height <= 2) return true;
                }
              }
              return false;
            };
            const effectiveOpacity = (node) => {
              let op = 1;
              for (let a = node; a && a.nodeType === 1 && a !== document.documentElement; a = a.parentElement) {
                const v = parseFloat(getComputedStyle(a).opacity);
                if (Number.isFinite(v)) op *= v;
                if (op <= 0.02) return op;
              }
              return op;
            };
            const isMarqueeNode = (node) => Boolean(node && node.closest?.('[data-logo-ticker], .logo-ticker, .marquee, [data-marquee], [data-ticker]'));
            const isSplitHost = (node) => Boolean(
              node
              && node.nodeType === 1
              && node.querySelector?.('.split-line, .split-word, .split-char')
              && (node.hasAttribute('aria-label') || node.querySelector('[aria-hidden="true"]')),
            );
            const clipBoundsOf = (node) => {
              let clipLeft = 0;
              let clipRight = vw;
              let clipTop = -Infinity;
              let clipBottom = Infinity;
              let hasClipX = false;
              let hasClipY = false;
              let scrollableX = false;
              let hasEllipsisAncestor = false;
              let hasLineClampAncestor = false;
              for (let a = node.parentElement; a && a.nodeType === 1 && a !== document.body && a !== document.documentElement; a = a.parentElement) {
                const acs = getComputedStyle(a);
                if (!hasClipX && (acs.overflowX === 'auto' || acs.overflowX === 'scroll')) scrollableX = true;
                if (acs.overflowX === 'hidden' || acs.overflowX === 'clip') {
                  const ar = a.getBoundingClientRect();
                  const abl = parseFloat(acs.borderLeftWidth) || 0;
                  const abr = parseFloat(acs.borderRightWidth) || 0;
                  hasClipX = true;
                  clipLeft = Math.max(clipLeft, ar.left + abl);
                  clipRight = Math.min(clipRight, ar.right - abr);
                  if (acs.textOverflow === 'ellipsis' && acs.whiteSpace === 'nowrap') hasEllipsisAncestor = true;
                }
                if (acs.overflowY === 'hidden' || acs.overflowY === 'clip') {
                  const ar = a.getBoundingClientRect();
                  const abt = parseFloat(acs.borderTopWidth) || 0;
                  const abb = parseFloat(acs.borderBottomWidth) || 0;
                  hasClipY = true;
                  clipTop = Math.max(clipTop, ar.top + abt);
                  clipBottom = Math.min(clipBottom, ar.bottom - abb);
                  if ((acs.webkitLineClamp && acs.webkitLineClamp !== 'none') || (acs.lineClamp && acs.lineClamp !== 'none')) {
                    hasLineClampAncestor = true;
                  }
                }
              }
              return { clipLeft, clipRight, clipTop, clipBottom, hasClipX, hasClipY, scrollableX, hasEllipsisAncestor, hasLineClampAncestor };
            };
            const TEXT_CAND_SEL = 'h1, h2, h3, h4, h5, h6, p, li, a, button, summary, blockquote, figcaption, dt, dd';

            for (const old of document.querySelectorAll('[data-baseline-crop-target]')) {
              old.removeAttribute('data-baseline-crop-target');
            }
            const results = picked.map(({ el, selector, rect }, idx) => {
              el.setAttribute('data-baseline-crop-target', String(idx + 1));
              const absTop = rect.top + window.scrollY;
              const absBottom = absTop + rect.height;
              const tag = el.tagName.toLowerCase();
              const isSectionFlow = tag === 'section' || selector.includes('section');
              const gapAbovePx = isSectionFlow && prevSectionBottom !== null
                ? Math.round(absTop - prevSectionBottom)
                : null;
              const pinSpacer = el.parentElement?.classList?.contains('pin-spacer') ? el.parentElement : null;
              const pinSpacerBottom = pinSpacer ? (pinSpacer.getBoundingClientRect().bottom + window.scrollY) : null;
              const flowBottom = Number.isFinite(pinSpacerBottom) ? Math.max(absBottom, pinSpacerBottom) : absBottom;
              if (isSectionFlow) prevSectionBottom = Math.max(prevSectionBottom ?? 0, flowBottom);

              const headings = [...el.querySelectorAll('h1, h2')];
              const headingHeightPx = headings.reduce((max, h) => Math.max(max, Math.round(h.getBoundingClientRect().height)), 0);
              const imgs = [...el.querySelectorAll('img')];
              const brokenImgs = imgs.filter((img) => img.complete && img.naturalWidth === 0).length;
              const fallbacks = el.querySelectorAll('.image-fallback').length;
              const mediaCount = imgs.length + el.querySelectorAll('svg, video, canvas').length;
              const normalizedText = (el.textContent || '').trim().replace(/\s+/g, ' ');
              const textChars = normalizedText.length;
              const textSnippet = normalizedText.slice(0, 800);

              const elStyle = getComputedStyle(el);
              const isCurtainStack = el.matches('.curtain-stack, [data-curtain-stack]');
              const marginTopPx = parseFloat(elStyle.marginTop) || 0;
              const topRadiusPx = parseFloat(elStyle.borderTopLeftRadius) || 0;
              const curtainOverlapPx = isCurtainStack
                ? Math.max(0, Math.round(marginTopPx < 0 ? -marginTopPx : topRadiusPx))
                : 0;
              const isGroundShift = el.matches('.ground-shift, [data-ground-shift]');
              const isApertureExpand = el.matches('.aperture-expand, [data-aperture-expand]');
              const hasBleedDescendant = el.matches('.bleed') || el.querySelector('.bleed') !== null;

              const shaderNodes = el.matches('[data-shader-surface]')
                ? [el]
                : [...el.querySelectorAll('[data-shader-surface]')];
              const hasWebglCanvas = shaderNodes.length > 0 || el.querySelector('canvas') !== null;
              let shaderPendingCount = 0;
              if (webglSupported && shaderNodes.length > 0) {
                for (const s of shaderNodes) {
                  const hasImg = s.dataset.shaderHasImage === 'true';
                  if (hasImg && !motionEnabled) continue;
                  const ready = hasImg ? s.dataset.shaderTextureReady === 'true' : s.dataset.shaderReady === 'true';
                  if (!ready) shaderPendingCount += 1;
                }
              }

              let horizontalOverflowPx = Math.max(0, Math.round(el.scrollWidth - el.clientWidth));
              if (horizontalOverflowPx > 1 && hasBleedDescendant && document.documentElement.scrollWidth <= window.innerWidth + 1) {
                const elRect = el.getBoundingClientRect();
                const allowedLeft = el.matches('.bleed') ? Math.min(0, elRect.left) : elRect.left;
                const allowedRight = el.matches('.bleed') ? Math.max(window.innerWidth, elRect.right) : elRect.right;
                const nonBleedOverflow = [...el.querySelectorAll('*')].some((node) => {
                  const bleedHost = node.closest('.bleed');
                  if (bleedHost && bleedHost !== el) return false;
                  const nr = node.getBoundingClientRect();
                  return nr.width > 0 && nr.height > 0 && (nr.left < allowedLeft - 1.5 || nr.right > allowedRight + 1.5);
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

              // Clipped text inside overflow: hidden|clip containers or viewport right edge (horizontal + vertical)
              let clippedTextCount = 0;
              const clippedSet = new Set();
              const textNodes = el.matches(TEXT_CAND_SEL) ? [el, ...el.querySelectorAll(TEXT_CAND_SEL)] : [...el.querySelectorAll(TEXT_CAND_SEL)];
              for (const node of textNodes) {
                if (isHiddenNode(node) || isMarqueeNode(node)) continue;
                if (effectiveOpacity(node) <= 0.05) continue;
                const ncs = getComputedStyle(node);
                const selfClipsX = ncs.overflowX === 'hidden' || ncs.overflowX === 'clip';
                const intentionalEllipsis = (ncs.textOverflow === 'ellipsis' && selfClipsX)
                  || (ncs.webkitLineClamp && ncs.webkitLineClamp !== 'none')
                  || (ncs.lineClamp && ncs.lineClamp !== 'none');
                if (intentionalEllipsis) continue;
                const clip = clipBoundsOf(node);
                if (clip.hasEllipsisAncestor || clip.hasLineClampAncestor || clip.scrollableX) continue;
                let left = Infinity;
                let right = -Infinity;
                let top = Infinity;
                let bottom = -Infinity;
                let chars = 0;
                if (isSplitHost(node)) {
                  const splitParts = node.querySelectorAll('.split-line, .split-word, .split-char');
                  const parts = splitParts.length ? splitParts : [node];
                  for (const part of parts) {
                    const pr = part.getBoundingClientRect();
                    if (pr.width <= 0 || pr.height <= 0) continue;
                    left = Math.min(left, pr.left);
                    right = Math.max(right, pr.right);
                    top = Math.min(top, pr.top);
                    bottom = Math.max(bottom, pr.bottom);
                  }
                  chars = (node.getAttribute('aria-label') || node.textContent || '').trim().length;
                } else {
                  const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
                  const range = document.createRange();
                  let tNode;
                  let steps = 0;
                  while ((tNode = walker.nextNode()) && steps < 80) {
                    const rawTxt = tNode.nodeValue || '';
                    if (!rawTxt.trim()) continue;
                    const parent = tNode.parentElement;
                    if (!parent) continue;
                    if (parent !== node) {
                      const closestCand = parent.closest(TEXT_CAND_SEL);
                      if (closestCand && closestCand !== node && node.contains(closestCand)) continue;
                      if (isHiddenNode(parent)) continue;
                    }
                    steps += 1;
                    chars += rawTxt.trim().length;
                    range.selectNodeContents(tNode);
                    for (const tr of range.getClientRects()) {
                      if (tr.width <= 0 || tr.height <= 0) continue;
                      left = Math.min(left, tr.left);
                      right = Math.max(right, tr.right);
                      top = Math.min(top, tr.top);
                      bottom = Math.max(bottom, tr.bottom);
                    }
                  }
                }
                if (!Number.isFinite(left) || right <= left || chars < 2) continue;
                const nr = node.getBoundingClientRect();
                const bl = selfClipsX ? (parseFloat(ncs.borderLeftWidth) || 0) : 0;
                const br = selfClipsX ? (parseFloat(ncs.borderRightWidth) || 0) : 0;
                const effLeft = selfClipsX ? Math.max(clip.clipLeft, nr.left + bl) : clip.clipLeft;
                const effRight = selfClipsX ? Math.min(clip.clipRight, nr.right - br) : clip.clipRight;
                if (effRight - effLeft < 16) continue;
                if (left >= effRight - 2 || right <= effLeft + 2) continue;
                if (clip.hasClipY && (bottom <= clip.clipTop + 2 || top >= clip.clipBottom - 2)) continue;
                const rightOver = Math.round(right - effRight);
                const leftOver = Math.round(effLeft - left);
                if (Math.max(rightOver, leftOver) > 3) {
                  clippedSet.add(node);
                  clippedTextCount += 1;
                }
              }
              const vertRoots = [];
              const vertCandidates = [el, ...el.querySelectorAll('h1, h2, h3, h4, h5, h6, p, li, a, button, summary, blockquote, figcaption, dt, dd, div, article, section')];
              for (const node of vertCandidates) {
                if (clippedSet.has(node) || vertRoots.some((vr) => vr.contains(node))) continue;
                if (node.classList.contains('split-line-mask') || isHiddenNode(node) || isMarqueeNode(node)) continue;
                if (effectiveOpacity(node) <= 0.05) continue;
                const ncs = getComputedStyle(node);
                if (ncs.overflowY !== 'hidden' && ncs.overflowY !== 'clip') continue;
                if ((ncs.webkitLineClamp && ncs.webkitLineClamp !== 'none') || (ncs.lineClamp && ncs.lineClamp !== 'none')) continue;
                if (ncs.textOverflow === 'ellipsis' && ncs.whiteSpace === 'nowrap') continue;
                if (node.clientHeight < 16 || node.scrollHeight <= node.clientHeight + 4) continue;
                const nr = node.getBoundingClientRect();
                if (nr.width < 24 || nr.right <= 2 || nr.left >= vw - 2) continue;
                const clipBottomY = nr.bottom - (parseFloat(ncs.borderBottomWidth) || 0);
                const clipTopY = nr.top + (parseFloat(ncs.borderTopWidth) || 0);
                const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
                const range = document.createRange();
                const blockBounds = new Map();
                let tNode;
                let steps = 0;
                while ((tNode = walker.nextNode()) && steps < 60) {
                  if (!(tNode.nodeValue || '').trim()) continue;
                  const parent = tNode.parentElement;
                  if (!parent || isHiddenNode(parent)) continue;
                  let insideInnerBoundary = false;
                  for (let a = parent; a && a !== node; a = a.parentElement) {
                    const acs = getComputedStyle(a);
                    if (acs.overflowY === 'auto' || acs.overflowY === 'scroll' || acs.overflowY === 'hidden' || acs.overflowY === 'clip') {
                      insideInnerBoundary = true;
                      break;
                    }
                  }
                  if (insideInnerBoundary) continue;
                  steps += 1;
                  const rawOwner = parent.closest(TEXT_CAND_SEL);
                  const owner = rawOwner && node.contains(rawOwner) ? rawOwner : parent;
                  let entry = blockBounds.get(owner);
                  if (!entry) {
                    const or = owner.getBoundingClientRect();
                    entry = { minT: Infinity, maxB: -Infinity, ownerTop: or.top };
                    blockBounds.set(owner, entry);
                  }
                  range.selectNodeContents(tNode);
                  for (const tr of range.getClientRects()) {
                    if (tr.width <= 0 || tr.height <= 0) continue;
                    if (tr.right <= nr.left + 2 || tr.left >= nr.right - 2) continue;
                    entry.minT = Math.min(entry.minT, tr.top);
                    entry.maxB = Math.max(entry.maxB, tr.bottom);
                  }
                }
                let hasVertClip = false;
                for (const entry of blockBounds.values()) {
                  if (!Number.isFinite(entry.maxB)) continue;
                  const startTop = Math.min(entry.minT, entry.ownerTop);
                  if (startTop < clipBottomY - 2 && entry.maxB > clipTopY + 2 && entry.maxB > clipBottomY + 3) {
                    hasVertClip = true;
                    break;
                  }
                }
                if (hasVertClip) {
                  vertRoots.push(node);
                  clippedTextCount += 1;
                }
              }

              // Squeezed mobile text columns at narrow widths (<= 480px)
              let squeezedColumnCount = 0;
              if (vw <= 480 && tag !== 'header') {
                const proseLen = (node) => {
                  const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
                  let n;
                  let total = 0;
                  let steps = 0;
                  while ((n = walker.nextNode()) && steps < 60) {
                    const p = n.parentElement;
                    if (!p || isHiddenNode(p) || p.closest('button, svg')) continue;
                    const t = (n.nodeValue || '').replace(/\s+/g, ' ').trim();
                    if (!t) continue;
                    steps += 1;
                    total += t.length;
                  }
                  return total;
                };
                const containers = [el, ...el.querySelectorAll('div, ul, ol, section')];
                for (const container of containers) {
                  if (!container.children || container.children.length < 2) continue;
                  if (container.closest('header, nav, table')) continue;
                  if (isHiddenNode(container) || isMarqueeNode(container)) continue;
                  const kids = [];
                  for (const child of container.children) {
                    if (/^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|HR|BR|BUTTON|INPUT|LABEL|SVG|IMG)$/.test(child.tagName)) continue;
                    if (isHiddenNode(child)) continue;
                    const kr = child.getBoundingClientRect();
                    if (kr.width <= 12 || kr.height < 24 || kr.right <= 2 || kr.left >= vw - 2) continue;
                    if (child.tagName === 'A') {
                      const acs = getComputedStyle(child);
                      if (acs.display === 'inline' || (child.querySelector('h1, h2, h3, h4, h5, h6, p') === null && kr.height < 48)) continue;
                    }
                    kids.push({ el: child, r: kr });
                  }
                  if (kids.length < 2) continue;
                  for (let i = 0; i < kids.length; i++) {
                    const a = kids[i];
                    if (a.r.width >= 150) continue;
                    const sideBySide = kids.some((b, j) => {
                      if (i === j) return false;
                      const vOverlap = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
                      const minH = Math.min(a.r.height, b.r.height);
                      const sideSep = a.r.right <= b.r.left + 8 || b.r.right <= a.r.left + 8;
                      return minH > 0 && vOverlap >= minH * 0.4 && sideSep;
                    });
                    if (sideBySide && proseLen(a.el) > 18) {
                      squeezedColumnCount += 1;
                      break;
                    }
                  }
                }
              }

              // Stuck invisible elements (opacity: 0 on self or wrapper ancestor after full-page scroll pass)
              const countStuckInSection = (targetEl, requireInView) => {
                let count = 0;
                const stuckCandidates = [targetEl, ...targetEl.querySelectorAll('article, .card, h1, h2, h3, h4, h5, h6, [data-motion-opening]')];
                const stuckRoots = [];
                const vpGuard = vh - Math.min(80, vh * 0.12);
                const findInvisibleHost = (node) => {
                  let host = null;
                  for (let a = node; a && a.nodeType === 1 && a !== document.body && a !== document.documentElement; a = a.parentElement) {
                    const op = parseFloat(getComputedStyle(a).opacity);
                    if (Number.isFinite(op) && op <= 0.02) host = a;
                    if (a === targetEl) break;
                  }
                  return host;
                };
                for (const node of stuckCandidates) {
                  if (stuckRoots.some((sr) => sr.contains(node))) continue;
                  if (isHiddenNode(node)) continue;
                  const host = findInvisibleHost(node);
                  if (!host || stuckRoots.some((sr) => sr.contains(host))) continue;
                  if (isHiddenNode(host)) continue;
                  if (host.closest('[role="tooltip"], [role="menu"], [role="listbox"], .hover-preview, [data-index-preview]')) continue;
                  const nr = host.getBoundingClientRect();
                  if (nr.width < 24 || nr.height < 16) continue;
                  if (requireInView && (nr.bottom <= 16 || nr.top >= vpGuard)) continue;
                  if (nr.right <= 8 || nr.left >= vw - 8) continue;
                  const clip = clipBoundsOf(host);
                  if (nr.right <= clip.clipLeft + 2 || nr.left >= clip.clipRight - 2) continue;
                  if (clip.hasClipY && (nr.bottom <= clip.clipTop + 2 || nr.top >= clip.clipBottom - 2)) continue;
                  const hasContent = (host.textContent || '').trim().length >= 2 || host.querySelector('img, svg, video, canvas') !== null;
                  if (!hasContent) continue;
                  const anims = typeof host.getAnimations === 'function' ? host.getAnimations() : [];
                  if (anims.some((a) => a.playState === 'running' && (a.effect?.getComputedTiming?.().iterations ?? 1) === 1)) continue;
                  stuckRoots.push(host);
                  count += 1;
                }
                return count;
              };
              const stuckInvisibleCount = motionEnabled ? 0 : countStuckInSection(el, false);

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
                isCurtainStack,
                curtainOverlapPx,
                isGroundShift,
                isApertureExpand,
                hasWebglCanvas,
                shaderPendingCount,
                gapAbovePx,
                headingHeightPx,
                imageFallbackCount: brokenImgs + fallbacks,
                headerRowCount,
                overlayOverlapCount,
                anchorClippedCount,
                clippedTextCount,
                squeezedColumnCount,
                stuckInvisibleCount,
                textChars,
                textSnippet,
                mediaCount,
              };
            });

            // When --motion is active, verify stuck-invisible per section while scrolled into view so
            // reversible scrub reveals settle cleanly (0 false positives) while genuinely stuck below-fold elements are caught.
            if (motionEnabled) {
              const scrollToInstant = (y) => {
                try { window.smoothScroll?.scrollTo?.(y, { immediate: true, force: true }); } catch {}
                window.scrollTo({ top: y, left: 0, behavior: 'instant' });
                try { window.__baselineMotion?.ScrollTrigger?.update?.(); } catch {}
              };
              const checkStuckInView = (targetEl) => {
                let count = 0;
                const stuckCandidates = [targetEl, ...targetEl.querySelectorAll('article, .card, h1, h2, h3, h4, h5, h6, [data-motion-opening]')];
                const stuckRoots = [];
                const vpGuard = vh - Math.min(80, vh * 0.12);
                const findInvisibleHost = (node) => {
                  let host = null;
                  for (let a = node; a && a.nodeType === 1 && a !== document.body && a !== document.documentElement; a = a.parentElement) {
                    const op = parseFloat(getComputedStyle(a).opacity);
                    if (Number.isFinite(op) && op <= 0.02) host = a;
                    if (a === targetEl) break;
                  }
                  return host;
                };
                for (const node of stuckCandidates) {
                  if (stuckRoots.some((sr) => sr.contains(node))) continue;
                  if (isHiddenNode(node)) continue;
                  const host = findInvisibleHost(node);
                  if (!host || stuckRoots.some((sr) => sr.contains(host))) continue;
                  if (isHiddenNode(host)) continue;
                  if (host.closest('[role="tooltip"], [role="menu"], [role="listbox"], .hover-preview, [data-index-preview]')) continue;
                  const nr = host.getBoundingClientRect();
                  if (nr.width < 24 || nr.height < 16) continue;
                  if (nr.bottom <= 16 || nr.top >= vpGuard || nr.right <= 8 || nr.left >= vw - 8) continue;
                  const clip = clipBoundsOf(host);
                  if (nr.right <= clip.clipLeft + 2 || nr.left >= clip.clipRight - 2) continue;
                  if (clip.hasClipY && (nr.bottom <= clip.clipTop + 2 || nr.top >= clip.clipBottom - 2)) continue;
                  const hasContent = (host.textContent || '').trim().length >= 2 || host.querySelector('img, svg, video, canvas') !== null;
                  if (!hasContent) continue;
                  const anims = typeof host.getAnimations === 'function' ? host.getAnimations() : [];
                  if (anims.some((a) => a.playState === 'running' && (a.effect?.getComputedTiming?.().iterations ?? 1) === 1)) continue;
                  stuckRoots.push(host);
                  count += 1;
                }
                return count;
              };
              let didScroll = false;
              for (let i = 0; i < picked.length; i++) {
                const targetEl = picked[i].el;
                const maybeInvisible = [targetEl, ...targetEl.querySelectorAll('article, .card, h1, h2, h3, h4, h5, h6, [data-motion-opening]')].some((n) => {
                  if (isHiddenNode(n)) return false;
                  return effectiveOpacity(n) <= 0.02;
                });
                if (!maybeInvisible) continue;
                const curRect = targetEl.getBoundingClientRect();
                const inViewNow = curRect.bottom > 16 && curRect.top < vh - Math.min(80, vh * 0.12);
                if (!inViewNow) {
                  const targetY = Math.max(0, Math.round(curRect.top + window.scrollY - Math.max(0, (vh - Math.min(vh, curRect.height)) / 2)));
                  scrollToInstant(targetY);
                  didScroll = true;
                  await new Promise((r) => setTimeout(r, 140));
                  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
                }
                results[i].stuckInvisibleCount = checkStuckInView(targetEl);
              }
              if (didScroll) scrollToInstant(0);
            }
            return results;
          }, { selectors: options.selectors, maxCrops: options.maxCrops, motionEnabled: options.motion });

          try {
            for (const item of rawItems) {
              const label = slugForElement({ tag: item.tag, id: item.id, className: item.className, index: item.order });
              const file = `${slugForRoute(route)}-${width}-${label}.png`;
              const targetPath = path.join(options.out, file);
              const locator = page.locator(`[data-baseline-crop-target="${item.order}"]`).first();
              let captured = false;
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
                if (item.hasWebglCanvas || (options.motion && (item.isGroundShift || item.isApertureExpand))) {
                  const liveShaderPending = await page.evaluate(async ({ ord, settleMotion, redrawShader }) => {
                    const target = document.querySelector(`[data-baseline-crop-target="${ord}"]`);
                    if (!target) return null;
                    const r = target.getBoundingClientRect();
                    const centerY = Math.max(0, Math.round(r.top + window.scrollY - Math.max(0, (window.innerHeight - r.height) / 2)));
                    try { window.smoothScroll?.scrollTo?.(centerY, { immediate: true, force: true }); } catch {}
                    window.scrollTo({ top: centerY, left: 0, behavior: 'instant' });
                    if (settleMotion) {
                      try {
                        window.__baselineMotion?.ScrollTrigger?.update?.();
                        for (const st of window.__baselineMotion?.ScrollTrigger?.getAll?.() || []) {
                          const tween = st.getTween?.();
                          if (tween) tween.progress(1);
                        }
                      } catch {}
                    }
                    let pending = null;
                    if (redrawShader) {
                      window.dispatchEvent(new CustomEvent('baseline:shader-redraw'));
                      const shaderNodes = target.matches('[data-shader-surface]')
                        ? [target]
                        : [...target.querySelectorAll('[data-shader-surface]')];
                      if (shaderNodes.length > 0) {
                        const probe = document.createElement('canvas');
                        const probeGl = probe.getContext('webgl2') || probe.getContext('webgl');
                        const webglOk = Boolean(probeGl);
                        try { probeGl?.getExtension?.('WEBGL_lose_context')?.loseContext?.(); } catch {}
                        if (webglOk) {
                          const deadline = Date.now() + 1400;
                          while (Date.now() < deadline) {
                            const allReady = shaderNodes.every((s) => {
                              const hasImg = s.dataset.shaderHasImage === 'true';
                              if (hasImg && !settleMotion) return true;
                              return hasImg ? s.dataset.shaderTextureReady === 'true' : s.dataset.shaderReady === 'true';
                            });
                            if (allReady) break;
                            window.dispatchEvent(new CustomEvent('baseline:shader-redraw'));
                            await new Promise((resolve) => setTimeout(resolve, 40));
                          }
                          pending = shaderNodes.filter((s) => {
                            const hasImg = s.dataset.shaderHasImage === 'true';
                            if (hasImg && !settleMotion) return false;
                            return !(hasImg ? s.dataset.shaderTextureReady === 'true' : s.dataset.shaderReady === 'true');
                          }).length;
                        } else {
                          pending = 0;
                        }
                      }
                      window.dispatchEvent(new CustomEvent('baseline:shader-redraw'));
                    }
                    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
                    return pending;
                  }, { ord: item.order, settleMotion: options.motion, redrawShader: item.hasWebglCanvas });
                  if (typeof liveShaderPending === 'number') {
                    item.shaderPendingCount = liveShaderPending;
                  }
                }
                const useFullPageClip = item.hasBleedDescendant || item.isCurtainStack || item.isGroundShift || item.isApertureExpand;
                if (useFullPageClip) {
                  const docHeight = await page.evaluate(() => document.documentElement.scrollHeight);
                  const clip = computeSectionClip({
                    box: item.box,
                    viewportWidth: width,
                    docHeight,
                    isCurtainStack: item.isCurtainStack,
                    curtainOverlapPx: item.curtainOverlapPx,
                  });
                  await page.screenshot({
                    path: targetPath,
                    fullPage: true,
                    clip,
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
                await page.evaluate(() => {
                  for (const hidden of document.querySelectorAll('[data-baseline-crop-hidden]')) {
                    hidden.removeAttribute('data-baseline-crop-hidden');
                  }
                }).catch(() => {});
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
          } finally {
            await page.evaluate(() => {
              for (const tagged of document.querySelectorAll('[data-baseline-crop-target]')) {
                tagged.removeAttribute('data-baseline-crop-target');
              }
            }).catch(() => {});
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
import { describePairChanges, renderComparisonHtml, buildComparisonReport } from './lib/capture-sections-report.mjs';
export { describePairChanges, renderComparisonHtml, buildComparisonReport } from './lib/capture-sections-report.mjs';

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

