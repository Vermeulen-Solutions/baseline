#!/usr/bin/env node
// Rendered UI audit for padding, hover, focus and page health (found in a real-site rehearsal:
// padding defects that only appear on hover reached production twice).
//
//   npm run audit:ui -- --base http://127.0.0.1:4321 --sitemap --out ../evidence/ui-audit.json
//   npm run audit:ui -- --base https://preview.example.workers.dev --routes /,/contact --widths 1440
//
// For every route and width it reports:
// - edge-at-rest: a boxed element (border on three sides, a background, or a shadow with a border)
//   whose own text comes within --edge px of its edge (--badge px for compact tags under 36px tall);
// - edge-on-hover: the same check after hovering each element matched by a :hover rule (at the
//   widest width only), so a hover border or glow around unpadded content is caught;
// - focus-invisible: a control reached with Tab that shows no outline, ring or underline on itself
//   or on one of its six nearest ancestors (cards that outline with :has(:focus-visible) count as visible);
// - text-offscreen / text-squeezed: text whose box leaves the viewport, or a column narrowed to a
//   few characters per line. Measured on the elements themselves, because a shell that clips
//   (overflow-x: clip or hidden) reports no document overflow while headings and buttons are cut off;
// - large-text-offscreen / large-text-squeezed: the same two checks at widths up to 500px with
//   enlarged text, as phone users set it: a larger root size (root:1.6, root:2) and text-only
//   scaling where boxes keep their size (text:1.5, text:2). Change with --text-scale, or "off".
//   Found on a real site: 20 of 20 cases failed while every normal-size check passed;
// - large-text-header-wrapped: with enlarged text the links and buttons of the page header sit on
//   more rows than at the normal size. Letting header controls wrap keeps them on screen, so the
//   off-screen check passes, but a header that folds onto two rows is a defect on a phone (found
//   on a real site after its other enlarged-text checks were all green);
// - low-contrast (only with --contrast): text whose computed colour against the composited solid
//   backgrounds or rendered 2D/WebGL <canvas> pixels behind it is under 4.5:1 (3:1 for large text).
//   Text over images, videos, CSS gradients, unmounted canvases or pseudo-element grounds is skipped;
// - hover-low-contrast (only with --contrast): the same measurement on every hovered element and
//   its descendants, for text that was readable at rest. Found on a real site: a link that turned
//   yellow on a white card passed every rest-state check;
// - image-clipped: an image whose box is over 15% larger than the nearest clipping frame around
//   it, so only part of the picture shows. Found on a real site: portraits cut to the top of the
//   head by a leftover min-height after a restyle. object-fit crops are measured separately:
// - image-cover-cropped: a photograph shown with object-fit: cover whose frame hides more than
//   --crop percent (15) of it on one side, worked out from its natural size, its box and
//   object-position. Found on a real site: a fixed-height frame hid the top 27% of group photos
//   on tablets. Images meant to be cropped (backgrounds, textures) take data-audit-crop-ok;
// - decoration-overlap: a ::before/::after border, outline or glyph that reaches outside its host
//   and comes within 4px of text or a control outside it. Found on a real site: a dashed outline
//   drawn with a negative inset ran into the buttons above its figure at tablet widths only;
// - empty-band (at widths of 1024px and up): a gap between the content of two consecutive blocks of
//   <main> on the same ground with no rule between them that is clearly above one section step, as
//   when the end padding of one section stacks on the start padding of the next. The limit is 1.5
//   times the page's own resolved --spacing-section (a same-ground join pays one step), or 160px
//   on a page without that token; --band <px> sets a fixed limit instead;
// - dead-arbitrary-class (widest width): a class attribute token using Tailwind arbitrary [...]
//   syntax whose escaped selector does not appear in any loaded stylesheet rule (catches typos or
//   excluded sources where styles silently fail to compile);
// - nav-weight-mismatch: sibling non-button links on the same row inside a header <nav> with mixed
//   font-weight values, which causes horizontal layout jitter when active state changes;
// - control-misaligned: single-line flex controls or status banners (switch, checkbox, radio, alert,
//   status) whose horizontal children have a vertical center spread exceeding 2.2px;
// - collapsed-focus-leak: collapsed panels ([data-open="false"], [data-state="closed"], or
//   [aria-hidden="true"]) that still expose tabbable descendants instead of hiding them with
//   display: none, visibility: hidden, or inert;
// - overflow-x, broken-image, http, console-error and failed-request (overflow-x ignores children
//   clipped inside an intentional horizontal scroll or non-visible overflow wrapper while still
//   checking document root scrollWidth > clientWidth).
// - sweep-overflow (only with --sweep [min-max:step], default 320-1440:16): reuses one loaded page
//   per route, steps through the width range in 50ms increments, and reports one issue per route
//   with merged overflowing width ranges and offending child selectors.
// - reduced-motion-running (only with --reduced-motion): emulates prefers-reduced-motion: reduce
//   at the widest width and reports animations that remain running with infinite iterations or
//   durations over 100ms.
// - noscript-blank / noscript-overflow-x (only with --noscript): loads each route at the widest
//   width with JavaScript disabled and flags blank/zero-opacity primary content or horizontal overflow.
// --open-details opens every closed <details> outside the header and navigation before measuring, so
// folded content (accordions, phone folds) is checked too. Run one pass with it at phone widths.
// --widths auto adds one width on each side of the breakpoints in the site's stylesheets (read
// from the first five routes) to the given or default widths. Found on a real site: two defects
// lived only between about 600 and 990px, where no default width looked.
// Exit 0 = clean, 2 = issues, 1 = error. Read-only: it never submits forms or clicks links.
// Progress goes to stderr, one line per route and width, and --out is rewritten after every route
// ("partial": true until the run completes), so an interrupted run keeps what it measured. With the
// default enlarged-text cases a phone width takes about half a minute per route: where a time
// limit applies, audit about ten routes per run.
// Git Bash on Windows rewrites a lone "/" route: set MSYS_NO_PATHCONV=1.
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { msysToNative, reachableBase, restoreGitBashRoute } from './capture-routes.mjs';
import { DEFAULT_BLANK_STDEV_THRESHOLD, analyzeScreenshotVariance } from './lib/blank-screen.mjs';
import { DEFAULT_WIDTHS, DEFAULT_TEXT_SCALE, DEFAULT_SWEEP, parseSweep, mergeWidthRanges, shouldFlushBeforeReducedMotion, findRunningReducedMotion, isClippedByScrollAncestor, isHorizontalStripBox, parseTextScale, isContainerFittedDisplay, parseBreakpoints, autoWidths, objectPosition, coverCrop, decorationHits, emptyBands, BAND_STEP_FACTOR, BAND_FALLBACK_PX, bandThreshold, escapeCssIdent, findDeadArbitraryClasses, navWeightMismatch, controlMisalignment, collapsedFocusLeaks, tableProbeIssues, evaluateCanvasPatchContrast, evaluateCanvasPhaseContrast, parseSitemap, sampleRoutes, aggregate, buildNotChecked, formatReport, splitSelectors, hoverBases, countRows, progressLine } from './lib/audit-ui-rules.mjs';
export { DEFAULT_WIDTHS, DEFAULT_TEXT_SCALE, DEFAULT_SWEEP, parseSweep, mergeWidthRanges, shouldFlushBeforeReducedMotion, findRunningReducedMotion, isClippedByScrollAncestor, isHorizontalStripBox, parseTextScale, isContainerFittedDisplay, parseBreakpoints, autoWidths, objectPosition, coverCrop, decorationHits, emptyBands, BAND_STEP_FACTOR, BAND_FALLBACK_PX, bandThreshold, escapeCssIdent, findDeadArbitraryClasses, navWeightMismatch, controlMisalignment, collapsedFocusLeaks, tableProbeIssues, evaluateCanvasPatchContrast, evaluateCanvasPhaseContrast, parseSitemap, sampleRoutes, aggregate, buildNotChecked, formatReport, splitSelectors, hoverBases, countRows, progressLine, coversActionControl, hasWrappedNumberRects, hasMidWordBreakRects, cropJumpDistance } from './lib/audit-ui-rules.mjs';

export function parseArgs(argv) {
  const out = { widths: DEFAULT_WIDTHS, autoWidths: false, samples: [], hide: [], edge: 8, badge: 3, maxHover: 80, tabs: 45, routes: [], textScale: parseTextScale(DEFAULT_TEXT_SCALE), contrast: false, crop: 15, band: null, sweep: null, reducedMotion: false, noscript: false, blankCheck: true };
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i], value = () => { const v = argv[++i]; if (v === undefined || v.startsWith('--')) throw Error('Missing value for ' + flag); return v; };
    if (flag === '--help' || flag === '-h') out.help = true;
    else if (flag === '--base') out.base = value();
    else if (flag === '--routes') out.routes.push(...value().split(',').map(r => r.trim()).filter(Boolean));
    else if (flag === '--routes-file') out.routesFile = msysToNative(value());
    else if (flag === '--sitemap') out.sitemap = true;
    else if (flag === '--widths') {
      const parts = value().split(',').map(s => s.trim()).filter(Boolean);
      out.autoWidths = parts.includes('auto');
      const numbers = parts.filter(p => p !== 'auto').map(Number);
      out.widths = numbers.length || !out.autoWidths ? numbers : DEFAULT_WIDTHS;
    }
    else if (flag === '--crop') out.crop = Number(value());
    else if (flag === '--band') out.band = Number(value());
    else if (flag === '--sample') { const [pattern, n] = value().split(/=(?=\d+$)/); out.samples.push({ pattern: new RegExp(pattern), keep: Number(n ?? 3) }); }
    else if (flag === '--hide') out.hide.push(...value().split(',').map(s => s.trim()).filter(Boolean));
    else if (flag === '--open-details') out.openDetails = true;
    else if (flag === '--edge') out.edge = Number(value());
    else if (flag === '--badge') out.badge = Number(value());
    else if (flag === '--max-hover') out.maxHover = Number(value());
    else if (flag === '--tabs') out.tabs = Number(value());
    else if (flag === '--text-scale') out.textScale = parseTextScale(value());
    else if (flag === '--contrast') out.contrast = true;
    else if (flag === '--sweep') {
      const next = argv[i + 1];
      out.sweep = next === undefined || next.startsWith('--') ? parseSweep(DEFAULT_SWEEP) : parseSweep(argv[++i]);
    }
    else if (flag === '--reduced-motion') out.reducedMotion = true;
    else if (flag === '--noscript') out.noscript = true;
    else if (flag === '--no-blank-check') out.blankCheck = false;
    else if (flag === '--out') out.out = msysToNative(value());
    else throw Error('Unknown option: ' + flag);
  }
  if (out.help) return out;
  if (!out.base || !/^https?:\/\//.test(out.base)) throw Error('--base must be an http(s) origin, for example http://127.0.0.1:4321');
  if (!out.routes.length && !out.routesFile && !out.sitemap) throw Error('Give --routes, --routes-file or --sitemap');
  out.routes = out.routes.map(r => restoreGitBashRoute(r));
  for (const r of out.routes) {
    if (/^[A-Za-z]:[\\/]/.test(r)) throw Error(`Route "${r}" looks like a Windows path: Git Bash converted it. Re-run with MSYS_NO_PATHCONV=1.`);
    if (!r.startsWith('/')) throw Error(`Route "${r}" must start with /`);
  }
  if (!out.widths.length || out.widths.some(w => !Number.isInteger(w) || w < 200 || w > 3840)) throw Error('--widths must be integers between 200 and 3840, optionally with "auto"');
  if (!Number.isFinite(out.crop) || out.crop <= 0 || out.crop >= 100) throw Error('--crop must be a percentage between 0 and 100');
  for (const k of ['edge', 'badge', 'maxHover', 'tabs']) if (!Number.isFinite(out[k]) || out[k] < 0) throw Error(`--${k} must be a non-negative number`);
  if (out.band !== null && (!Number.isFinite(out.band) || out.band < 0)) throw Error('--band must be a non-negative number');
  return out;
}


// Runs in the page. With `scope`, only that element, its descendants and three ancestors are measured.
function edgeCheck({ min, badge, scope }) {
  const out = [];
  const alpha = c => { const m = String(c).match(/rgba?\(([^)]+)\)|oklab\(([^)]+)\)|oklch\(([^)]+)\)/); if (!m) return c === 'transparent' ? 0 : 1; const parts = (m[1] || m[2] || m[3]).split(/[ ,/]+/).filter(Boolean); return parts.length > 3 ? parseFloat(parts[parts.length - 1]) : 1; };
  const sides = s => ['Top', 'Right', 'Bottom', 'Left'].filter(k => parseFloat(s['border' + k + 'Width']) > 0 && s['border' + k + 'Style'] !== 'none' && alpha(s['border' + k + 'Color']) > 0.05);
  const boxed = el => { if (['HTML', 'BODY', 'MAIN'].includes(el.tagName)) return null; const s = getComputedStyle(el), b = sides(s); const bg = alpha(s.backgroundColor) > 0.04 || s.backgroundImage.includes('gradient'); const shadow = s.boxShadow !== 'none' && !/^(rgba\(0, 0, 0, 0\)|oklab\(0 0 0 \/ 0\)|transparent)/.test(s.boxShadow); return b.length >= 3 || bg || (shadow && b.length >= 1) ? { b } : null; };
  const skip = /^(IMG|PICTURE|SVG|VIDEO|IFRAME|INPUT|TEXTAREA|SELECT|BUTTON|HTML|BODY|MAIN|HEADER|FOOTER|NAV|UL|OL|LI)$/;
  let candidates;
  if (scope) { const el = document.querySelector(scope); if (!el) return out; const up = []; let p = el.parentElement; for (let i = 0; i < 3 && p; i++, p = p.parentElement) up.push(p); candidates = [el, ...el.querySelectorAll('*'), ...up]; }
  else candidates = [...document.querySelectorAll('body *')];
  const srClipped = node => {
    const el = node?.nodeType === 3 ? node.parentElement : node;
    if (!el) return false;
    if (el.closest?.('.sr-only')) return true;
    for (let a = el; a && a.nodeType === 1 && a.tagName !== 'BODY'; a = a.parentElement) {
      const cs = getComputedStyle(a), ar = a.getBoundingClientRect();
      if (cs.clipPath === 'inset(50%)' || (cs.overflow === 'hidden' && ar.width <= 2 && ar.height <= 2)) return true;
    }
    return false;
  };
  for (const el of candidates) {
    const r = el.getBoundingClientRect();
    if (r.width < 40 || r.height < 20 || (skip.test(el.tagName) && !(el.tagName === 'A' && boxed(el)))) continue;
    if (el.closest('[data-audit-ignore]') || getComputedStyle(el).visibility === 'hidden' || srClipped(el)) continue;
    if (!boxed(el)) continue;
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, { acceptNode: n => n.textContent.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT });
    let minL = 1e9, minR = 1e9, minT = 1e9, n, texts = 0;
    while ((n = walker.nextNode()) && texts < 40) {
      if (srClipped(n)) continue;
      let p = n.parentElement, nested = false; while (p && p !== el) { if (boxed(p)) { nested = true; break; } p = p.parentElement; } if (nested) continue;
      const range = document.createRange(); range.selectNodeContents(n);
      for (const t of range.getClientRects()) { if (!t.width) continue; texts++; minL = Math.min(minL, t.left - r.left); minR = Math.min(minR, r.right - t.right); minT = Math.min(minT, t.top - r.top); }
    }
    if (!texts) continue;
    const gap = Math.min(minL, minR, minT);
    if (gap < (r.height < 36 ? badge : min)) out.push({ sig: el.tagName.toLowerCase() + [...el.classList].slice(0, 3).map(c => '.' + c).join(''), gap: Math.round(gap), left: Math.round(minL), right: Math.round(minR), top: Math.round(minT), text: el.textContent.trim().replace(/\s+/g, ' ').slice(0, 50) });
  }
  return out;
}

// Runs in the page. Text that leaves the viewport, self-clipped non-ellipsis controls/headings,
// and columns squeezed to a few characters. Skips fixed and hidden elements, screen-reader-only
// text, and content inside its own horizontal scroll box (code blocks, wide tables), where
// sideways scrolling is the design.
function textFitCheck() {
  const vw = document.documentElement.clientWidth, off = [], squeezed = [];
  const sig = el => el.tagName.toLowerCase() + [...el.classList].slice(0, 2).map(c => '.' + c).join('');
  const leafTextTag = /^(?:BUTTON|A|SUMMARY|LABEL|H[1-6]|P|SPAN|STRONG|EM|SMALL|TH|TD|DT|DD|FIGCAPTION|LI)$/;
  for (const el of document.querySelectorAll('body *')) {
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || cs.position === 'fixed') continue;
    if (el.closest('[data-audit-ignore], [aria-hidden="true"], .sr-only')) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) continue;
    if (![...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim().length > 1)) continue;
    const isStrip = (node, style) => /auto|scroll/.test(style.overflowX) || (!leafTextTag.test(node.tagName) && /clip|hidden/.test(style.overflowX) && node.clientWidth > 0 && node.scrollWidth > node.clientWidth * 1.5);
    let scroller = isStrip(el, cs);
    for (let a = el.parentElement; a && a !== document.body && !scroller; a = a.parentElement) scroller = isStrip(a, getComputedStyle(a));
    if (scroller) continue;
    const text = el.textContent.trim().replace(/\s+/g, ' ').slice(0, 40);
    // The text itself, not only the box: a no-wrap line or a long word overflows its own box while
    // the box stays on screen. Intentional ellipsis or line-clamp truncation is exempted; accidental
    // non-ellipsis overflow-x: hidden|clip truncation on the element itself is flagged.
    const selfClipsX = /hidden|clip/.test(cs.overflowX);
    const intentionalTruncation = (selfClipsX && cs.textOverflow === 'ellipsis')
      || (cs.webkitLineClamp && cs.webkitLineClamp !== 'none')
      || (cs.lineClamp && cs.lineClamp !== 'none');
    let left = r.left, right = r.right;
    if (!intentionalTruncation) {
      for (const n of el.childNodes) {
        if (n.nodeType !== 3 || !n.textContent.trim()) continue;
        const range = document.createRange(); range.selectNodeContents(n);
        for (const t of range.getClientRects()) if (t.width) { left = Math.min(left, t.left); right = Math.max(right, t.right); }
      }
    }
    const bl = selfClipsX ? (parseFloat(cs.borderLeftWidth) || 0) : 0;
    const br = selfClipsX ? (parseFloat(cs.borderRightWidth) || 0) : 0;
    const selfClipLeft = r.left + bl;
    const selfClipRight = r.right - br;
    if (right > vw + 1 || left < -1) {
      off.push({ sig: sig(el), text, note: `spans ${Math.round(left)}..${Math.round(right)} of ${vw}px` });
    } else if (selfClipsX && !intentionalTruncation && selfClipRight - selfClipLeft >= 16 && (right > selfClipRight + 3 || left < selfClipLeft - 3)) {
      off.push({ sig: sig(el), text, note: `clipped inside ${Math.round(selfClipRight - selfClipLeft)}px box (text spans ${Math.round(left)}..${Math.round(right)})` });
    }
    // Body text needs about four ems of width; large headings get by with a little over two.
    const font = parseFloat(cs.fontSize);
    if (el.textContent.trim().length > 12 && cs.display !== 'inline' && r.width < font * (font >= 40 ? 2.2 : 4)) squeezed.push({ sig: sig(el), text, note: `${Math.round(r.width)}px wide at ${Math.round(font)}px text` });
  }
  return { off: off.slice(0, 12), squeezed: squeezed.slice(0, 12) };
}

// Runs in the page. The visible links, buttons and fields of the page header, as boxes.
function bannerBoxes() {
  const banner = document.querySelector('body > header, [role="banner"]') ?? document.querySelector('header');
  if (!banner) return null;
  const area = banner.getBoundingClientRect(), boxes = [];
  for (const el of banner.querySelectorAll('a[href], button, summary, input, select, [role="button"]')) {
    if (el.closest('[data-audit-ignore], [aria-hidden="true"]')) continue;
    const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
    if (r.width < 1 || r.height < 1 || cs.visibility === 'hidden' || r.bottom <= area.top || r.top >= area.bottom + 1) continue;
    boxes.push({ top: r.top, bottom: r.bottom });
  }
  return { sig: 'header' + [...banner.classList].slice(0, 2).map(c => '.' + c).join(''), boxes };
}

// Runs in the page. Detects formatted numbers wrapping mid-number, Latin heading words breaking
// mid-word, and tall sticky/fixed bars covering the center of visible or focused interactive controls.
function reflowRiskCheck() {
  const vw = document.documentElement.clientWidth, vh = innerHeight;
  const sig = el => el.tagName.toLowerCase() + [...el.classList].slice(0, 2).map(c => '.' + c).join('');
  const splitNumbers = [], wordBreaks = [], coveredActions = [];
  const numRange = document.createRange();
  const walker = document.createTreeWalker(document.body || document.documentElement, NodeFilter.SHOW_TEXT);
  let budget = 2000;
  for (let n; budget-- > 0 && (n = walker.nextNode());) {
    const el = n.parentElement;
    if (!el || el.closest('script,style,noscript,svg,option,pre,textarea,[hidden],[inert],[aria-hidden="true"],[data-audit-ignore]')) continue;
    const raw = n.data.slice(0, 1000);
    if (!raw.trim()) continue;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.65) continue;
    if (splitNumbers.length < 6 && /\d.*\d/.test(raw)) {
      for (const m of raw.matchAll(/\d(?:[\d.,’'\u202f\u00a0]*\d)?/gu)) {
        if (m[0].length < 4 || !/^\d+(?:[.,’'\u202f\u00a0]\d+)*$/u.test(m[0])) continue;
        numRange.setStart(n, m.index);
        numRange.setEnd(n, m.index + m[0].length);
        const pieces = [...numRange.getClientRects()].filter(r => r.width > 0 && r.height > 0);
        if (pieces.length >= 2 && pieces.some(r => r.top > pieces[0].top + pieces[0].height * 0.6)) {
          splitNumbers.push({ sig: sig(el), text: m[0].slice(0, 30), note: `wrapped across ${pieces.length} lines` });
          break;
        }
      }
    }
    const heading = wordBreaks.length < 6 && el.closest('h1,h2,h3');
    if (heading && cs.writingMode === 'horizontal-tb') {
      numRange.selectNodeContents(n);
      if (numRange.getClientRects().length > 1) {
        for (const m of raw.slice(0, 400).matchAll(/[\p{Script=Latin}\p{M}]{4,}/gu)) {
          numRange.setStart(n, m.index);
          numRange.setEnd(n, m.index + m[0].length);
          const parts = [...numRange.getClientRects()].filter(r => r.width > 1 && r.height > 0);
          if (parts.length > 1 && parts.every((r, i) => !i || r.top > parts[i - 1].top + parts[i - 1].height * 0.6)) {
            wordBreaks.push({ sig: sig(heading), text: m[0].slice(0, 30), note: 'word broke across lines' });
            break;
          }
        }
      }
    }
  }
  const controlSel = 'button:not([disabled]),a[href],input:not([type=hidden],[disabled]),select:not([disabled]),textarea:not([disabled]),summary,[role=button]';
  if (!document.querySelector('dialog[open],[aria-modal="true"]:not([hidden]),:fullscreen')) {
    const bars = [];
    for (const el of document.querySelectorAll('body *')) {
      if (el.closest('dialog,nav,[role=navigation],[role=menu],[role=dialog],[popover],[data-audit-ignore]')) continue;
      const cs = getComputedStyle(el);
      if (cs.position !== 'sticky' && cs.position !== 'fixed') continue;
      if (cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.65 || !el.querySelector(controlSel)) continue;
      const r = el.getBoundingClientRect();
      const depth = Math.min(vh, r.bottom) - Math.max(0, r.top);
      const span = Math.min(vw, r.right) - Math.max(0, r.left);
      if (depth >= vh * 0.39 && span >= vw * 0.74) bars.push({ el, r, depth: Math.round(depth) });
    }
    const focus = document.activeElement;
    const controls = [focus, ...document.querySelectorAll(controlSel)].filter((c, i, arr) => c && c.matches?.(controlSel) && arr.indexOf(c) === i).slice(0, 240);
    for (const bar of bars) {
      for (const ctrl of controls) {
        if (bar.el.contains(ctrl) || ctrl.contains(bar.el) || ctrl.closest('dialog,[inert],[hidden],[aria-disabled="true"],[aria-hidden="true"],[data-audit-ignore]')) continue;
        const q = ctrl.getBoundingClientRect();
        const left = Math.max(0, q.left), right = Math.min(vw, q.right), top = Math.max(0, q.top), bottom = Math.min(vh, q.bottom);
        if (right - left < 12 || bottom - top < 12 || q.height > vh * 0.86) continue;
        const cx = (left + right) / 2, cy = (top + bottom) / 2;
        if (cx < bar.r.left || cx > bar.r.right || cy < bar.r.top || cy > bar.r.bottom) continue;
        if (!bar.el.contains(document.elementFromPoint(cx, cy))) continue;
        const through = document.elementsFromPoint(cx, cy).find(e => !bar.el.contains(e));
        if (!through || !ctrl.contains(through)) continue;
        coveredActions.push({ sig: sig(bar.el), text: (ctrl.textContent || ctrl.getAttribute('aria-label') || '').trim().slice(0, 40), note: `bar covers ${bar.depth}/${vh}px over ${ctrl === focus ? 'focused' : 'visible'} ${sig(ctrl)}` });
        break;
      }
    }
  }
  return { splitNumbers, wordBreaks, coveredActions };
}

// Runs in the page. Enlarged text as phone users set it: "root" scales rem-based layout with the
// text; "text" multiplies every computed font size and leaves boxes sized in px as they are.
function applyTextScale({ kind, factor }) {
  if (kind === 'root') { const style = document.createElement('style'); style.textContent = `html{font-size:${factor * 100}% !important}`; document.head.append(style); return; }
  const hasInlineContainer = el => {
    for (let p = el.parentElement; p && p !== document.body && p !== document.documentElement; p = p.parentElement) {
      if (p.matches('.card, .index-list')) continue;
      if (/\b(?:inline-size|size)\b/.test(getComputedStyle(p).containerType || '')) return true;
    }
    return false;
  };
  const els = [...document.querySelectorAll('body *')];
  const entries = els.map(el => {
    const size = parseFloat(getComputedStyle(el).fontSize);
    const fitted = size >= 48 && (Boolean(el.closest('.display-fit, [data-display-fit]')) || hasInlineContainer(el));
    return { el, size, fitted };
  });
  entries.forEach(({ el, size, fitted }) => { if (size && !fitted) el.style.setProperty('font-size', `${size * factor}px`, 'important'); });
}

// Runs in the page. Computed text colour against the solid backgrounds composited behind it.
// Runs in the page. Computed text colour against the solid backgrounds and rendered 2D/WebGL
// <canvas> pixels composited behind it. A 2D probe canvas resolves any colour syntax (oklch,
// color-mix) to sRGB and downsamples rendered <canvas> regions behind text lines into character-sized
// patches. Text over an image, gradient, video or unmounted/tainted canvas is skipped (and returned
// in `skipped`), and grounds painted by pseudo-elements or shadows are not seen.
function contrastCheck({ scope, refreshCanvas = false } = {}) {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 1;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  let sampleCanvas = document.createElement('canvas'); sampleCanvas.width = 24; sampleCanvas.height = 8;
  let sampleCtx = sampleCanvas.getContext('2d', { willReadFrequently: true });
  const resetSampleCanvas = () => {
    sampleCanvas = document.createElement('canvas');
    sampleCanvas.width = 24;
    sampleCanvas.height = 8;
    sampleCtx = sampleCanvas.getContext('2d', { willReadFrequently: true });
  };
  const rgba = c => { ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = '#000'; ctx.fillStyle = c; ctx.fillRect(0, 0, 1, 1); const d = ctx.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
  const over = (top, under) => [0, 1, 2].map(i => top[i] * top[3] + under[i] * (1 - top[3])).concat(1);
  const lum = ([r, g, b]) => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const sigOf = el => el.tagName.toLowerCase() + [...el.classList].slice(0, 2).map(c => '.' + c).join('');
  const styleCache = new Map();
  const csOf = el => { let s = styleCache.get(el); if (!s) { s = getComputedStyle(el); styleCache.set(el, s); } return s; };
  const effectiveOpacity = (el, stopAt = null) => {
    let op = 1;
    for (let cur = el; cur && cur !== stopAt; cur = cur.parentElement) {
      const s = csOf(cur);
      if (s.display === 'none' || s.visibility === 'hidden') return 0;
      const v = parseFloat(s.opacity);
      if (Number.isFinite(v)) op *= Math.min(1, Math.max(0, v));
      if (op <= 0) return 0;
    }
    return op;
  };
  const clippedBox = el => {
    const r = el.getBoundingClientRect();
    let left = r.left, right = r.right, top = r.top, bottom = r.bottom;
    for (let p = el.parentElement; p && p !== document.documentElement; p = p.parentElement) {
      const ps = csOf(p);
      if (ps.overflowX !== 'visible' || ps.overflowY !== 'visible') {
        const pr = p.getBoundingClientRect();
        if (ps.overflowX !== 'visible') { left = Math.max(left, pr.left); right = Math.min(right, pr.right); }
        if (ps.overflowY !== 'visible') { top = Math.max(top, pr.top); bottom = Math.min(bottom, pr.bottom); }
      }
    }
    return { left, right, top, bottom, width: Math.max(0, right - left), height: Math.max(0, bottom - top), raw: r };
  };
  const hasNonAxisTransform = el => {
    for (let cur = el; cur && cur !== document.documentElement; cur = cur.parentElement) {
      const s = csOf(cur);
      if (s.rotate && s.rotate !== 'none' && s.rotate !== '0deg') return true;
      const t = s.transform;
      if (!t || t === 'none') continue;
      if (t.startsWith('matrix3d(')) return true;
      const m = /^matrix\(([^)]+)\)$/.exec(t);
      if (m) {
        const [a, b, c, d] = m[1].split(',').map(Number);
        if (Math.abs(b) > 1e-4 || Math.abs(c) > 1e-4 || a < 0 || d < 0) return true;
      }
    }
    return false;
  };
  const hasClipOrMask = (el, stopAt = null) => {
    for (let cur = el; cur && cur !== stopAt; cur = cur.parentElement) {
      const s = csOf(cur);
      if (s.clipPath && s.clipPath !== 'none') return true;
      if ((s.maskImage && s.maskImage !== 'none') || (s.webkitMaskImage && s.webkitMaskImage !== 'none')) return true;
    }
    return false;
  };
  const hasBlendMode = (el, stopAt = null) => {
    for (let cur = el; cur && cur !== stopAt; cur = cur.parentElement) {
      const mbm = csOf(cur).mixBlendMode;
      if (mbm && mbm !== 'normal') return true;
    }
    return false;
  };
  const collectFilters = (el, stopAt = null) => {
    const list = [];
    for (let cur = el; cur && cur !== stopAt; cur = cur.parentElement) {
      const f = csOf(cur).filter;
      if (f && f !== 'none') list.unshift(f);
    }
    return list;
  };
  const hasColorBackdropFilter = s => {
    const bf = (s.backdropFilter && s.backdropFilter !== 'none' ? s.backdropFilter : '') || (s.webkitBackdropFilter && s.webkitBackdropFilter !== 'none' ? s.webkitBackdropFilter : '');
    return /\b(?:brightness|contrast|invert|saturate|hue-rotate|sepia|grayscale|opacity)\s*\(/i.test(bf);
  };
  const isStacking = el => {
    if (el === document.documentElement) return true;
    const s = csOf(el);
    if (s.position === 'fixed' || s.position === 'sticky') return true;
    const pDisp = el.parentElement ? csOf(el.parentElement).display : '';
    const flexOrGrid = /^(?:inline-)?(?:flex|grid)$/.test(pDisp);
    if ((s.position !== 'static' || flexOrGrid) && s.zIndex !== 'auto') return true;
    if (parseFloat(s.opacity) < 1) return true;
    if (s.isolation === 'isolate' || (s.mixBlendMode && s.mixBlendMode !== 'normal')) return true;
    if (s.transform !== 'none' || (s.scale && s.scale !== 'none') || (s.rotate && s.rotate !== 'none') || (s.translate && s.translate !== 'none') || s.transformStyle === 'preserve-3d') return true;
    if (s.filter !== 'none' || (s.backdropFilter && s.backdropFilter !== 'none') || (s.webkitBackdropFilter && s.webkitBackdropFilter !== 'none') || s.perspective !== 'none' || s.clipPath !== 'none' || (s.offsetPath && s.offsetPath !== 'none')) return true;
    if ((s.maskImage && s.maskImage !== 'none') || (s.webkitMaskImage && s.webkitMaskImage !== 'none') || (s.mask && s.mask !== 'none' && !/^none\b/.test(s.mask))) return true;
    if (s.viewTransitionName && s.viewTransitionName !== 'none') return true;
    if (/\b(?:layout|paint|strict|content)\b/.test(s.contain || '') || (s.containerType && s.containerType !== 'normal')) return true;
    if (s.willChange && s.willChange !== 'auto') {
      if (/\b(?:transform|translate|rotate|scale|opacity|filter|backdrop-filter|clip-path|mask|mask-image|mix-blend-mode|isolation|perspective|contain|view-transition-name|offset-path)\b/i.test(s.willChange)) return true;
      if (/\bz-index\b/i.test(s.willChange) && (s.position !== 'static' || flexOrGrid)) return true;
    }
    return false;
  };
  const chainOf = node => { const list = []; for (let cur = node; cur; cur = cur.parentElement) list.unshift(cur); return list; };
  const lcaOf = (a, b) => {
    const ca = chainOf(a), cb = chainOf(b);
    let idx = 0;
    while (idx < ca.length && idx < cb.length && ca[idx] === cb[idx]) idx++;
    return idx > 0 ? ca[idx - 1] : document.documentElement;
  };
  // Positive when `a` paints above `b`, negative when `a` paints below `b`.
  const comparePaintOrder = (a, b) => {
    if (a === b) return 0;
    const ca = chainOf(a), cb = chainOf(b);
    let idx = 0;
    while (idx < ca.length && idx < cb.length && ca[idx] === cb[idx]) idx++;
    let scIdx = idx - 1;
    while (scIdx > 0 && !isStacking(ca[scIdx])) scIdx--;
    const unitInSc = (chain, target) => {
      for (let i = scIdx + 1; i < chain.length; i++) {
        if (isStacking(chain[i])) {
          const s = csOf(chain[i]);
          const pDisp = chain[i].parentElement ? csOf(chain[i].parentElement).display : '';
          const zApplies = s.position !== 'static' || /^(?:inline-)?(?:flex|grid)$/.test(pDisp);
          const z = zApplies ? parseInt(s.zIndex, 10) : 0;
          return { node: chain[i], z: Number.isFinite(z) ? z : 0, tier: 1 };
        }
      }
      let tier = 0;
      for (let i = scIdx + 1; i < chain.length; i++) {
        const s = csOf(chain[i]);
        if (s.position !== 'static') { tier = 1; break; }
      }
      return { node: target, z: 0, tier };
    };
    const sc = ca[scIdx];
    if (a === sc) {
      const ub = unitInSc(cb, b);
      return ub.z < 0 ? 1 : -1;
    }
    if (b === sc) {
      const ua = unitInSc(ca, a);
      return ua.z < 0 ? -1 : 1;
    }
    const ua = unitInSc(ca, a), ub = unitInSc(cb, b);
    if (ua.z !== ub.z) return ua.z - ub.z;
    if (ua.tier !== ub.tier) return ua.tier - ub.tier;
    if (ua.node === ub.node) return (b.compareDocumentPosition(a) & Node.DOCUMENT_POSITION_FOLLOWING) ? 1 : -1;
    return (ub.node.compareDocumentPosition(ua.node) & Node.DOCUMENT_POSITION_FOLLOWING) ? 1 : -1;
  };
  const overlaps = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
  const coversBox = (outer, inner) => inner.left >= outer.left - 2 && inner.right <= outer.right + 2 && inner.top >= outer.top - 2 && inner.bottom <= outer.bottom + 2;
  const isShaderCanvasEl = el => el.classList.contains('shader-surface__canvas') || Boolean(el.parentElement?.hasAttribute?.('data-shader-surface'));
  const liveCanvasReady = el => {
    if (!(el.width > 0 && el.height > 0)) return false;
    if (isShaderCanvasEl(el)) {
      const shaderHost = el.closest('[data-shader-surface]');
      if (!shaderHost || shaderHost.dataset.shaderReady !== 'true') return false;
      if (shaderHost.dataset.shaderHasImage === 'true' && shaderHost.dataset.shaderTextureReady !== 'true') return false;
      return true;
    }
    if (!el.__auditDrawn) return false;
    if (/^(?:experimental-)?webgl2?$/i.test(el.__auditCtxKind || '')) {
      const gl = el.getContext(el.__auditCtxKind);
      if (!gl || gl.isContextLost?.() || gl.getContextAttributes?.()?.preserveDrawingBuffer === false) return false;
    }
    return true;
  };
  const canvasSourcesFor = c => {
    const shaderHost = isShaderCanvasEl(c.el) ? c.el.closest?.('[data-shader-surface]') : null;
    if (refreshCanvas) {
      if (liveCanvasReady(c.el)) return [c.el];
      const hostSnap = shaderHost?.__auditSnap;
      if (hostSnap && hostSnap.width > 0 && hostSnap.height > 0) return [hostSnap];
      if (c.el.__auditSnap && c.el.__auditSnap.width > 0 && c.el.__auditSnap.height > 0) return [c.el.__auditSnap];
      return null;
    }
    const hostSnaps = shaderHost?.__auditSnaps;
    if (Array.isArray(hostSnaps) && hostSnaps.length) {
      const valid = hostSnaps.filter(s => s && s.width > 0 && s.height > 0);
      if (valid.length) return valid;
    }
    const hostSnap = shaderHost?.__auditSnap;
    if (hostSnap && hostSnap.width > 0 && hostSnap.height > 0) return [hostSnap];
    if (Array.isArray(c.el.__auditSnaps) && c.el.__auditSnaps.length) {
      const valid = c.el.__auditSnaps.filter(s => s && s.width > 0 && s.height > 0);
      if (valid.length) return valid;
    }
    if (c.el.__auditSnap && c.el.__auditSnap.width > 0 && c.el.__auditSnap.height > 0) return [c.el.__auditSnap];
    if (liveCanvasReady(c.el)) return [c.el];
    return null;
  };
  const parseObjPos = (raw, freeW, freeH) => {
    const parts = String(raw || '50% 50%').trim().split(/\s+/);
    const px = parts[0] || '50%', py = parts[1] || '50%';
    const evalAxis = (tok, free) => (tok.endsWith('%') ? free * (parseFloat(tok) / 100) : (parseFloat(tok) || 0));
    return [evalAxis(px, freeW), evalAxis(py, freeH)];
  };
  const sampleCanvasPatches = (c, src, rects, filterStr = '') => {
    if (!sampleCtx || !(src.width > 0 && src.height > 0)) return null;
    const s = csOf(c.el);
    const rawRect = c.rawRect || c.rect;
    const bl = parseFloat(s.borderLeftWidth) || 0, br = parseFloat(s.borderRightWidth) || 0;
    const bt = parseFloat(s.borderTopWidth) || 0, bb = parseFloat(s.borderBottomWidth) || 0;
    const pl = parseFloat(s.paddingLeft) || 0, pr = parseFloat(s.paddingRight) || 0;
    const pt = parseFloat(s.paddingTop) || 0, pb = parseFloat(s.paddingBottom) || 0;
    const boxL = rawRect.left + bl + pl, boxT = rawRect.top + bt + pt;
    const boxW = rawRect.width - bl - br - pl - pr, boxH = rawRect.height - bt - bb - pt - pb;
    if (boxW < 2 || boxH < 2) return null;
    const fit = s.objectFit || 'fill';
    let drawL = boxL, drawT = boxT, drawW = boxW, drawH = boxH;
    const natW = c.el.width || src.width, natH = c.el.height || src.height;
    if (fit === 'cover' || fit === 'contain' || fit === 'none' || fit === 'scale-down') {
      let scale = 1;
      if (fit === 'cover') scale = Math.max(boxW / natW, boxH / natH);
      else if (fit === 'contain') scale = Math.min(boxW / natW, boxH / natH);
      else if (fit === 'scale-down') scale = Math.min(1, Math.min(boxW / natW, boxH / natH));
      drawW = natW * scale;
      drawH = natH * scale;
      const [ox, oy] = parseObjPos(s.objectPosition, boxW - drawW, boxH - drawH);
      drawL = boxL + ox;
      drawT = boxT + oy;
    }
    const patches = [];
    for (const tr of rects) {
      const ix0 = Math.max(c.rect.left, drawL, tr.left), iy0 = Math.max(c.rect.top, drawT, tr.top);
      const ix1 = Math.min(c.rect.right, drawL + drawW, tr.right), iy1 = Math.min(c.rect.bottom, drawT + drawH, tr.bottom);
      if (ix1 - ix0 < 1 || iy1 - iy0 < 1) continue;
      const sx = Math.max(0, Math.min(src.width - 1, ((ix0 - drawL) / drawW) * src.width));
      const sy = Math.max(0, Math.min(src.height - 1, ((iy0 - drawT) / drawH) * src.height));
      const sw = Math.max(1, Math.min(src.width - sx, ((ix1 - ix0) / drawW) * src.width));
      const sh = Math.max(1, Math.min(src.height - sy, ((iy1 - iy0) / drawH) * src.height));
      const cols = Math.max(2, Math.min(24, Math.round((ix1 - ix0) / 14)));
      const rows = Math.max(1, Math.min(8, Math.round((iy1 - iy0) / 14)));
      try {
        sampleCtx.filter = 'none';
        sampleCtx.clearRect(0, 0, cols, rows);
        if (filterStr) sampleCtx.filter = filterStr;
        sampleCtx.drawImage(src, sx, sy, sw, sh, 0, 0, cols, rows);
        sampleCtx.filter = 'none';
        const data = sampleCtx.getImageData(0, 0, cols, rows).data;
        for (let p = 0; p < data.length; p += 4) {
          patches.push([data[p], data[p + 1], data[p + 2], data[p + 3] / 255]);
        }
      } catch {
        // A cross-origin tainted 2D canvas permanently taints sampleCanvas; recreate it so clean canvases stay readable.
        resetSampleCanvas();
        return null;
      }
    }
    return patches.length ? patches : null;
  };
  const videos = [...document.querySelectorAll('video')]
    .filter(v => effectiveOpacity(v) > 0.05)
    .map(v => ({ el: v, rect: clippedBox(v) }))
    .filter(({ rect }) => rect.width >= 4 && rect.height >= 4);
  const images = [...document.querySelectorAll('img')]
    .filter(m => effectiveOpacity(m) > 0.05)
    .map(m => ({ el: m, rect: clippedBox(m) }))
    .filter(({ rect }) => rect.width >= 40 && rect.height >= 40);
  const canvases = [...document.querySelectorAll('canvas')]
    .map(m => ({ el: m, rect: clippedBox(m), opacity: effectiveOpacity(m) }))
    .filter(({ rect, opacity }) => opacity > 0.05 && rect.width >= 4 && rect.height >= 4)
    .map(c => ({ ...c, rawRect: c.rect.raw }));
  const scrimBoxes = canvases.length
    ? [...document.querySelectorAll('body *')]
      .filter(n => {
        const tag = n.tagName;
        if (tag === 'CANVAS' || tag === 'VIDEO' || tag === 'IMG' || tag === 'SVG' || tag === 'SCRIPT' || tag === 'STYLE') return false;
        const op = effectiveOpacity(n);
        if (op <= 0.01) return false;
        const s = csOf(n);
        const hasBg = s.backgroundImage !== 'none' || rgba(s.backgroundColor)[3] > 0 || hasColorBackdropFilter(s);
        if (!hasBg) return false;
        const r = clippedBox(n);
        return r.width >= 4 && r.height >= 4;
      })
      .map(n => ({ el: n, rect: clippedBox(n) }))
    : [];
  const skipped = {
    gradient: { count: 0, selectors: [] },
    backgroundImage: { count: 0, selectors: [] },
    video: { count: 0, selectors: [] },
    media: { count: 0, selectors: [] },
  };
  const recordSkip = (kind, sig) => {
    const bucket = skipped[kind];
    bucket.count++;
    if (bucket.selectors.length < 5 && !bucket.selectors.includes(sig)) bucket.selectors.push(sig);
  };
  const out = [];
  const root = scope ? document.querySelector(scope) : null;
  for (const el of scope ? (root ? [root, ...root.querySelectorAll('*')] : []) : document.querySelectorAll('body *')) {
    const cs = csOf(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || effectiveOpacity(el) === 0) continue;
    if (el.closest('[data-audit-ignore], [aria-hidden="true"]')) continue;
    if (![...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim().length > 1)) continue;
    const r = el.getBoundingClientRect(); if (r.width < 4 || r.height < 4) continue;
    const sig = sigOf(el);
    const textRects = [];
    for (const n of el.childNodes) {
      if (n.nodeType !== 3 || !n.textContent.trim()) continue;
      const range = document.createRange(); range.selectNodeContents(n);
      for (const tr of range.getClientRects()) if (tr.width >= 2 && tr.height >= 2) textRects.push(tr);
    }
    if (!textRects.length) textRects.push(r);
    const box = {
      left: Math.min(...textRects.map(t => t.left)),
      right: Math.max(...textRects.map(t => t.right)),
      top: Math.min(...textRects.map(t => t.top)),
      bottom: Math.max(...textRects.map(t => t.bottom)),
    };
    const size = parseFloat(cs.fontSize), need = size >= 24 || (parseInt(cs.fontWeight, 10) >= 700 && size >= 18.66) ? 3 : 4.5;
    const matchingCanvases = canvases
      .filter(c => c.el !== el && !c.el.contains(el) && overlaps(box, c.rect) && comparePaintOrder(el, c.el) > 0)
      .sort((a, b) => comparePaintOrder(b.el, a.el));

    if (matchingCanvases.length) {
      const topCanvas = matchingCanvases[0];
      const lca = lcaOf(el, topCanvas.el);
      const fgEntries = []; let fgUnknown = null; let fgOpaqueEl = null;
      const underLayers = []; let underUnknown = null; let underOpaqueEl = null;
      const ancestorSet = new Set();
      for (let a = el; a; a = a.parentElement) {
        ancestorSet.add(a);
        const bgAbove = a.contains(topCanvas.el)
          ? (!isStacking(a) && comparePaintOrder(a, topCanvas.el) > 0)
          : comparePaintOrder(a, topCanvas.el) > 0;
        const s = csOf(a);
        if (bgAbove) {
          if (fgOpaqueEl || fgUnknown) continue;
          if (s.mixBlendMode && s.mixBlendMode !== 'normal') { fgUnknown = 'media'; continue; }
          if (hasColorBackdropFilter(s)) { fgUnknown = 'media'; continue; }
          if (s.backgroundImage !== 'none') {
            fgUnknown = s.backgroundImage.includes('gradient') ? 'gradient' : 'backgroundImage';
            continue;
          }
          const c = rgba(s.backgroundColor);
          const relOp = effectiveOpacity(a, lca);
          const effA = Math.min(1, Math.max(0, c[3] * relOp));
          if (effA > 0) {
            fgEntries.push({ el: a, color: [c[0], c[1], c[2], effA] });
            if (effA >= 0.999) { fgOpaqueEl = a; break; }
          }
        } else {
          if (underOpaqueEl || underUnknown) continue;
          if (s.backgroundImage !== 'none') {
            underUnknown = s.backgroundImage.includes('gradient') ? 'gradient' : 'backgroundImage';
            continue;
          }
          const c = rgba(s.backgroundColor);
          const effA = Math.min(1, Math.max(0, c[3] * effectiveOpacity(a)));
          if (effA > 0) {
            underLayers.push([c[0], c[1], c[2], effA]);
            if (effA >= 0.999) underOpaqueEl = a;
          }
        }
      }
      // Include sibling scrim layers painted strictly between topCanvas and el (e.g. <canvas /><div class="scrim" /><h1 />).
      if (!fgUnknown) {
        const siblingScrims = scrimBoxes
          .filter(sc => !ancestorSet.has(sc.el) && !sc.el.contains(topCanvas.el) && overlaps(box, sc.rect) && comparePaintOrder(el, sc.el) > 0 && comparePaintOrder(sc.el, topCanvas.el) > 0)
          .sort((a, b) => comparePaintOrder(b.el, a.el));
        for (const sc of siblingScrims) {
          if (fgOpaqueEl && comparePaintOrder(fgOpaqueEl, sc.el) > 0) continue;
          const s = csOf(sc.el);
          if (!coversBox(sc.rect, box)) { fgUnknown = 'media'; break; }
          if ((s.mixBlendMode && s.mixBlendMode !== 'normal') || hasColorBackdropFilter(s)) { fgUnknown = 'media'; break; }
          if (s.backgroundImage !== 'none') {
            fgUnknown = s.backgroundImage.includes('gradient') ? 'gradient' : 'backgroundImage';
            break;
          }
          const c = rgba(s.backgroundColor);
          const effA = Math.min(1, Math.max(0, c[3] * effectiveOpacity(sc.el, lca)));
          if (effA > 0) {
            fgEntries.push({ el: sc.el, color: [c[0], c[1], c[2], effA] });
            if (effA >= 0.999 && (!fgOpaqueEl || comparePaintOrder(sc.el, fgOpaqueEl) > 0)) {
              fgOpaqueEl = sc.el;
            }
          }
        }
      }
      fgEntries.sort((a, b) => comparePaintOrder(a.el, b.el));
      const orderedFg = [];
      for (const entry of fgEntries) {
        if (fgOpaqueEl && comparePaintOrder(entry.el, fgOpaqueEl) < 0) continue;
        orderedFg.push(entry.color);
      }

      if (fgOpaqueEl) {
        if (hasBlendMode(el, fgOpaqueEl) || collectFilters(el, fgOpaqueEl).length) { recordSkip('media', sig); continue; }
        let blocked = null;
        for (const v of videos) {
          if (overlaps(box, v.rect) && comparePaintOrder(el, v.el) > 0 && comparePaintOrder(v.el, fgOpaqueEl) > 0) { blocked = 'video'; break; }
        }
        if (!blocked) {
          for (const m of images) {
            if (overlaps(box, m.rect) && comparePaintOrder(el, m.el) > 0 && comparePaintOrder(m.el, fgOpaqueEl) > 0) { blocked = 'media'; break; }
          }
        }
        if (blocked) { recordSkip(blocked, sig); continue; }
        let ground = [255, 255, 255, 1]; for (const layer of orderedFg) ground = over(layer, ground);
        const inkRaw = rgba(cs.color);
        const inkEff = [inkRaw[0], inkRaw[1], inkRaw[2], Math.min(1, Math.max(0, inkRaw[3] * effectiveOpacity(el, fgOpaqueEl)))];
        const ink = over(inkEff, ground);
        const [hi, lo] = [lum(ink), lum(ground)].sort((x, y) => y - x), ratio = (hi + 0.05) / (lo + 0.05);
        if (ratio < need - 0.05) out.push({ sig, text: el.textContent.trim().replace(/\s+/g, ' ').slice(0, 40), detail: `needs ${need}:1`, note: `${ratio.toFixed(2)}:1` });
        continue;
      }
      if (fgUnknown) { recordSkip(fgUnknown, sig); continue; }
      // Check blend modes, text-branch/shared CSS filters, non-axis transforms, and clip-path/mask on the canvas branch.
      if (hasBlendMode(topCanvas.el) || hasBlendMode(el) || collectFilters(el).length || hasNonAxisTransform(topCanvas.el) || hasClipOrMask(topCanvas.el, lca)) {
        recordSkip('media', sig);
        continue;
      }
      const canvasFilters = collectFilters(topCanvas.el, lca);
      const canvasFilterStr = canvasFilters.join(' ');
      let betweenUnknown = null;
      for (const v of videos) {
        if (overlaps(box, v.rect) && comparePaintOrder(el, v.el) > 0 && comparePaintOrder(v.el, topCanvas.el) > 0) { betweenUnknown = 'video'; break; }
      }
      if (!betweenUnknown) {
        for (const m of images) {
          if (overlaps(box, m.rect) && comparePaintOrder(el, m.el) > 0 && comparePaintOrder(m.el, topCanvas.el) > 0) { betweenUnknown = 'media'; break; }
        }
      }
      if (betweenUnknown) { recordSkip(betweenUnknown, sig); continue; }

      const coversAll = coversBox(topCanvas.rect, box);
      const sources = coversAll ? canvasSourcesFor(topCanvas) : null;
      if (!sources) { recordSkip('media', sig); continue; }
      const patchSets = [];
      let sampleFailed = false;
      for (const src of sources) {
        const patches = sampleCanvasPatches(topCanvas, src, textRects, canvasFilterStr);
        if (!patches) { sampleFailed = true; break; }
        patchSets.push(patches);
      }
      if (sampleFailed || !patchSets.length) { recordSkip('media', sig); continue; }

      const canvasStyle = csOf(topCanvas.el);
      const canvasHasBgImg = canvasStyle.backgroundImage !== 'none';
      const canvasCssBg = canvasHasBgImg ? [0, 0, 0, 0] : rgba(canvasStyle.backgroundColor);
      // Include canvas-only ancestors' backgrounds beneath a translucent canvas.
      for (let ca = topCanvas.el.parentElement; ca && ca !== lca && !underOpaqueEl && !underUnknown; ca = ca.parentElement) {
        const csA = csOf(ca);
        if (csA.backgroundImage !== 'none') {
          underUnknown = csA.backgroundImage.includes('gradient') ? 'gradient' : 'backgroundImage';
          break;
        }
        const cc = rgba(csA.backgroundColor);
        const effA = Math.min(1, Math.max(0, cc[3] * effectiveOpacity(ca)));
        if (effA > 0) {
          underLayers.unshift([cc[0], cc[1], cc[2], effA]);
          if (effA >= 0.999) underOpaqueEl = ca;
        }
      }
      if (!underUnknown) {
        if (canvasHasBgImg) underUnknown = canvasStyle.backgroundImage.includes('gradient') ? 'gradient' : 'backgroundImage';
        else if (matchingCanvases.length > 1) underUnknown = 'media';
        else {
          for (const v of videos) {
            if (overlaps(box, v.rect) && comparePaintOrder(topCanvas.el, v.el) > 0 && (!underOpaqueEl || comparePaintOrder(v.el, underOpaqueEl) > 0)) { underUnknown = 'video'; break; }
          }
          if (!underUnknown) {
            for (const m of images) {
              if (overlaps(box, m.rect) && comparePaintOrder(topCanvas.el, m.el) > 0 && (!underOpaqueEl || comparePaintOrder(m.el, underOpaqueEl) > 0)) { underUnknown = 'media'; break; }
            }
          }
        }
      }
      let underGround = null;
      if (!underUnknown) {
        underGround = [255, 255, 255, 1];
        for (const layer of underLayers.reverse()) underGround = over(layer, underGround);
      }

      const op = topCanvas.opacity;
      const cssBgOpaque = canvasCssBg[3] * op >= 0.999;
      const inkRaw = rgba(cs.color);
      const inkRgba = [inkRaw[0], inkRaw[1], inkRaw[2], Math.min(1, Math.max(0, inkRaw[3] * effectiveOpacity(el, lca)))];
      let worstRatio = Infinity;
      let needsUnknownUnder = false;
      for (const patches of patchSets) {
        const ratios = [];
        for (const patch of patches) {
          const effAlpha = Math.min(1, Math.max(0, patch[3] * op));
          let ground;
          if (effAlpha >= 0.999) {
            ground = [patch[0], patch[1], patch[2], 1];
          } else if (cssBgOpaque) {
            ground = over([patch[0], patch[1], patch[2], effAlpha], [canvasCssBg[0], canvasCssBg[1], canvasCssBg[2], 1]);
          } else if (!underGround) {
            needsUnknownUnder = true;
            break;
          } else {
            let base = [underGround[0], underGround[1], underGround[2], 1];
            if (canvasCssBg[3] > 0 && op > 0) base = over([canvasCssBg[0], canvasCssBg[1], canvasCssBg[2], Math.min(1, canvasCssBg[3] * op)], base);
            ground = over([patch[0], patch[1], patch[2], effAlpha], base);
          }
          for (const layer of orderedFg) ground = over(layer, ground);
          const ink = over(inkRgba, ground);
          const [hi, lo] = [lum(ink), lum(ground)].sort((x, y) => y - x);
          ratios.push((hi + 0.05) / (lo + 0.05));
        }
        if (needsUnknownUnder || !ratios.length) break;
        ratios.sort((a, b) => a - b);
        const phaseRatio = ratios[Math.min(ratios.length - 1, Math.floor(ratios.length * 0.1))];
        if (phaseRatio < worstRatio) worstRatio = phaseRatio;
      }
      if (needsUnknownUnder || !Number.isFinite(worstRatio)) { recordSkip(underUnknown || 'media', sig); continue; }
      if (worstRatio < need - 0.05) out.push({ sig, text: el.textContent.trim().replace(/\s+/g, ' ').slice(0, 40), detail: `needs ${need}:1`, note: `${worstRatio.toFixed(2)}:1` });
      continue;
    }

    const layers = []; let unknown = null; let opaqueEl = null;
    for (let a = el; a; a = a.parentElement) {
      const s = csOf(a);
      if (s.backgroundImage !== 'none') {
        unknown = s.backgroundImage.includes('gradient') ? 'gradient' : 'backgroundImage';
        break;
      }
      const c = rgba(s.backgroundColor);
      const effA = Math.min(1, Math.max(0, c[3] * effectiveOpacity(a)));
      if (effA > 0) {
        layers.push([c[0], c[1], c[2], effA]);
        if (effA >= 0.999) { opaqueEl = a; break; }
      }
    }
    if (!unknown && videos.length) {
      for (const v of videos) {
        if (v.el === el || v.el.contains(el)) { unknown = 'video'; break; }
        if (overlaps(box, v.rect) && comparePaintOrder(el, v.el) > 0 && (!opaqueEl || comparePaintOrder(v.el, opaqueEl) > 0)) {
          unknown = 'video';
          break;
        }
      }
    }
    if (!unknown && images.length) {
      for (const m of images) {
        if (m.el === el || m.el.contains(el)) { unknown = 'media'; break; }
        if (overlaps(box, m.rect) && comparePaintOrder(el, m.el) > 0 && (!opaqueEl || comparePaintOrder(m.el, opaqueEl) > 0)) {
          unknown = 'media';
          break;
        }
      }
    }
    if (unknown) { recordSkip(unknown, sig); continue; }
    let ground = [255, 255, 255, 1]; for (const layer of layers.reverse()) ground = over(layer, ground);
    const inkRaw = rgba(cs.color);
    const inkEff = [inkRaw[0], inkRaw[1], inkRaw[2], Math.min(1, Math.max(0, inkRaw[3] * effectiveOpacity(el, opaqueEl)))];
    const ink = over(inkEff, ground);
    const [hi, lo] = [lum(ink), lum(ground)].sort((x, y) => y - x), ratio = (hi + 0.05) / (lo + 0.05);
    if (ratio < need - 0.05) out.push({ sig, text: el.textContent.trim().replace(/\s+/g, ' ').slice(0, 40), detail: `needs ${need}:1`, note: `${ratio.toFixed(2)}:1` });
  }
  return { hits: out.slice(0, 20), skipped };
}

// Runs in the page. Returns null if the document fits horizontally, or { scrollWidth, clientWidth, selectors }
// excluding fixed elements, aria-hidden subtrees, [data-audit-ignore], and children clipped inside an
// intentional horizontal scroll container or non-visible overflow wrapper.
function overflowCheck() {
  const w = document.documentElement.clientWidth;
  const sw = document.documentElement.scrollWidth;
  if (sw <= w) return null;
  const hasClipAncestor = el => {
    for (let a = el.parentElement; a && a !== document.body && a !== document.documentElement; a = a.parentElement) {
      const ox = getComputedStyle(a).overflowX;
      if ((ox === 'auto' || ox === 'scroll') && a.scrollWidth > a.clientWidth) return true;
      if (ox === 'clip' || ox === 'hidden') return true;
    }
    return false;
  };
  const selectors = [];
  for (const el of document.querySelectorAll('body *')) {
    if (el.getBoundingClientRect().right <= w + 1) continue;
    const cs = getComputedStyle(el);
    if (cs.position === 'fixed') continue;
    if (el.closest('[aria-hidden="true"], [data-audit-ignore]')) continue;
    if (hasClipAncestor(el)) continue;
    const sig = el.tagName.toLowerCase() + [...el.classList].slice(0, 2).map(c => '.' + c).join('');
    if (!selectors.includes(sig)) selectors.push(sig);
    if (selectors.length >= 5) break;
  }
  return { scrollWidth: sw, clientWidth: w, selectors };
}

// Runs in the page. An image larger than the clipping frame around it shows only part of itself.
// Cropping through object-fit happens inside the image box and is not reported.
function imageClipCheck() {
  const out = [];
  for (const img of document.images) {
    const r = img.getBoundingClientRect();
    if (r.width < 24 || r.height < 24 || img.closest('[data-audit-ignore], [aria-hidden="true"], .ts-cut, .craft-cut, [data-craft-cut], taste-aperture')) continue;
    let frame = img.parentElement;
    for (let i = 0; i < 3 && frame && frame !== document.body; i++, frame = frame.parentElement) {
      const s = getComputedStyle(frame);
      if (!/hidden|clip/.test(s.overflowX + ' ' + s.overflowY)) continue;
      const f = frame.getBoundingClientRect();
      const overlaps = r.left < f.right && r.right > f.left && r.top < f.bottom && r.bottom > f.top;
      if (f.width >= 24 && f.height >= 24 && overlaps && (r.width > f.width * 1.15 || r.height > f.height * 1.15)) out.push({ sig: 'img in ' + frame.tagName.toLowerCase() + [...frame.classList].slice(0, 2).map(c => '.' + c).join(''), text: (img.alt || img.currentSrc.split('/').pop() || '').slice(0, 40), note: `image ${Math.round(r.width)}x${Math.round(r.height)} in a ${Math.round(f.width)}x${Math.round(f.height)} frame` });
      break;
    }
  }
  return out.slice(0, 12);
}

// Runs in the page. The media query texts of every readable stylesheet, imports and nested rules included.
function mediaQueryTexts() {
  const out = [];
  const walk = rules => { for (const rule of rules) { try {
    if (rule instanceof CSSMediaRule) out.push(rule.media.mediaText);
    if (rule instanceof CSSImportRule) { if (rule.media.mediaText) out.push(rule.media.mediaText); if (rule.styleSheet) walk(rule.styleSheet.cssRules); }
    if (rule.cssRules) walk(rule.cssRules);
  } catch {} } };
  for (const sheet of document.styleSheets) { try { if (sheet.media?.mediaText) out.push(sheet.media.mediaText); walk(sheet.cssRules); } catch {} }
  return out;
}

// Runs in the page. Content images shown with object-fit: cover, with what is needed to compute
// how much of them the frame hides. Mark images meant to be cropped with data-audit-crop-ok. Empty bands are measured against 1.5 times the page's own --spacing-section (160px without it); --band sets a fixed limit.
function coverImages() {
  const out = [];
  for (const img of document.images) {
    if (!img.complete || !img.naturalWidth || !img.naturalHeight) continue;
    if (img.closest('[data-audit-ignore], [data-audit-crop-ok], [aria-hidden="true"]')) continue;
    const s = getComputedStyle(img);
    if (s.objectFit !== 'cover' || s.display === 'none' || s.visibility === 'hidden') continue;
    const r = img.getBoundingClientRect();
    const width = r.width - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight) - parseFloat(s.borderLeftWidth) - parseFloat(s.borderRightWidth);
    const height = r.height - parseFloat(s.paddingTop) - parseFloat(s.paddingBottom) - parseFloat(s.borderTopWidth) - parseFloat(s.borderBottomWidth);
    if (width < 48 || height < 48) continue;
    const frame = img.parentElement?.tagName === 'PICTURE' ? img.parentElement.parentElement : img.parentElement;
    const sig = el => el ? el.tagName.toLowerCase() + [...el.classList].slice(0, 2).map(c => '.' + c).join('') : '';
    out.push({ sig: 'img in ' + sig(frame), text: (img.alt || (img.currentSrc || img.src).split('/').pop() || '').slice(0, 40), naturalWidth: img.naturalWidth, naturalHeight: img.naturalHeight, width, height, position: s.objectPosition });
    if (out.length >= 60) break;
  }
  return out;
}

// Runs in the page. ::before/::after boxes that paint a border, an outline or text: the hosts are
// marked with data-audit-pseudo so their pseudo-elements can be measured through DevTools.
function pseudoCandidates() {
  const out = [], alpha = c => { const m = String(c).match(/\/\s*([\d.]+%?)\s*\)|rgba\([^)]*,\s*([\d.]+)\s*\)/); if (!m) return c === 'transparent' ? 0 : 1; const v = m[1] ?? m[2]; return v.endsWith('%') ? parseFloat(v) / 100 : parseFloat(v); };
  let index = 0;
  for (const el of document.querySelectorAll('body *')) {
    if (el.closest('[data-audit-ignore]')) continue;
    let mine = null;
    for (const pseudo of ['before', 'after']) {
      const s = getComputedStyle(el, '::' + pseudo);
      if (s.content === 'none' || s.content === 'normal' || s.display === 'none' || s.visibility === 'hidden' || parseFloat(s.opacity) === 0) continue;
      const borders = ['Top', 'Right', 'Bottom', 'Left'].map(k => parseFloat(s['border' + k + 'Width']) > 0 && !/none|hidden/.test(s['border' + k + 'Style']) && alpha(s['border' + k + 'Color']) > 0.05 ? parseFloat(s['border' + k + 'Width']) : 0);
      const outline = s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0 && alpha(s.outlineColor) > 0.05 ? { width: parseFloat(s.outlineWidth), offset: parseFloat(s.outlineOffset) || 0 } : null;
      const text = /^["'].*\S.*["']$/.test(s.content);
      if (!borders.some(Boolean) && !outline && !text) continue;
      if (mine === null) { mine = index++; el.setAttribute('data-audit-pseudo', String(mine)); }
      out.push({ i: mine, pseudo, borders, outline, text });
    }
    if (out.length >= 200) break;
  }
  return out;
}

// Runs in the page. For decorations placed relative to their host, the text lines and controls
// outside the host near them. Coordinates are those of getBoundingClientRect.
function decorationObstacles(decos) {
  const sig = el => el.tagName.toLowerCase() + [...el.classList].slice(0, 2).map(c => '.' + c).join('');
  const box = r => ({ left: r.left, right: r.right, top: r.top, bottom: r.bottom });
  const all = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, { acceptNode: n => n.textContent.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT });
  for (let n; (n = walker.nextNode());) {
    const parent = n.parentElement; if (!parent || parent.closest('[data-audit-ignore], [aria-hidden="true"], .sr-only')) continue;
    const pcs = getComputedStyle(parent), pr = parent.getBoundingClientRect();
    if (pcs.clipPath === 'inset(50%)' || (pcs.overflow === 'hidden' && pr.width <= 2 && pr.height <= 2)) continue;
    const range = document.createRange(); range.selectNodeContents(n);
    for (const r of range.getClientRects()) if (r.width >= 2 && r.height >= 2) all.push({ node: n, sig: sig(parent), text: n.textContent.trim().replace(/\s+/g, ' ').slice(0, 30), rect: box(r) });
  }
  for (const el of document.querySelectorAll('a[href], button, input, select, textarea, summary, [role="button"]')) {
    if (el.closest('[data-audit-ignore], [aria-hidden="true"]')) continue;
    const r = el.getBoundingClientRect(); if (r.width < 2 || r.height < 2) continue;
    all.push({ node: el, sig: sig(el), text: (el.textContent || el.getAttribute('aria-label') || el.value || '').trim().replace(/\s+/g, ' ').slice(0, 30), rect: box(r) });
  }
  return decos.map(d => {
    const host = document.querySelector(`[data-audit-pseudo="${d.i}"]`); if (!host) return null;
    const h = host.getBoundingClientRect(), dx = h.left - d.hostBox.left, dy = h.top - d.hostBox.top;
    const shift = r => r && { left: r.left + dx, right: r.right + dx, top: r.top + dy, bottom: r.bottom + dy };
    const rect = shift(d.rect), inner = shift(d.inner), m = 8;
    // What the host and its overflow-clipping ancestors leave visible, per axis.
    const clip = { left: -Infinity, right: Infinity, top: -Infinity, bottom: Infinity };
    for (let el = host; el && el !== document.documentElement; el = el.parentElement) {
      const s = getComputedStyle(el), r = el.getBoundingClientRect();
      if (s.overflowX !== 'visible') { clip.left = Math.max(clip.left, r.left); clip.right = Math.min(clip.right, r.right); }
      if (s.overflowY !== 'visible') { clip.top = Math.max(clip.top, r.top); clip.bottom = Math.min(clip.bottom, r.bottom); }
    }
    const obstacles = all.filter(o => !host.contains(o.node) && !(o.node.nodeType === 1 && o.node.contains(host)) && o.rect.left < rect.right + m && o.rect.right > rect.left - m && o.rect.top < rect.bottom + m && o.rect.bottom > rect.top - m).slice(0, 10).map(({ sig, text, rect }) => ({ sig, text, rect }));
    return { ...d, sig: sig(host) + '::' + d.pseudo, rect, inner, host: box(h), clip, obstacles };
  }).filter(Boolean);
}

// Runs in the page. The top-level blocks of the main content (through single-child wrappers), with
// the vertical extent of their content and the ground they stand on.
function bandBlocks() {
  const main = document.querySelector('main, [role="main"]'); if (!main) return [];
  const alpha = c => { const m = String(c).match(/\/\s*([\d.]+%?)\s*\)|rgba\([^)]*,\s*([\d.]+)\s*\)/); if (!m) return c === 'transparent' ? 0 : 1; const v = m[1] ?? m[2]; return v.endsWith('%') ? parseFloat(v) / 100 : parseFloat(v); };
  const shown = el => { const s = getComputedStyle(el), r = el.getBoundingClientRect(); return s.display !== 'none' && s.visibility !== 'hidden' && s.position !== 'absolute' && s.position !== 'fixed' && r.height > 0; };
  let parent = main;
  for (let kids = [...parent.children].filter(shown); kids.length === 1 && kids[0].children.length; kids = [...parent.children].filter(shown)) parent = kids[0];
  const ground = el => { for (let a = el; a; a = a.parentElement) { const s = getComputedStyle(a); if (s.backgroundImage !== 'none') return 'image ' + s.backgroundImage.slice(0, 80); if (alpha(s.backgroundColor) > 0) return s.backgroundColor; } return 'none'; };
  const edge = (s, side) => parseFloat(s[`border${side}Width`]) > 0 && !/none|hidden/.test(s[`border${side}Style`]) && alpha(s[`border${side}Color`]) > 0.05;
  const media = /^(IMG|SVG|VIDEO|CANVAS|IFRAME|INPUT|SELECT|TEXTAREA|BUTTON|HR|svg)$/;
  return [...parent.children].filter(shown).map(block => {
    const s = getComputedStyle(block);
    let own = ground(block);
    if (block.classList.contains('pin-spacer') && alpha(s.backgroundColor) === 0 && s.backgroundImage === 'none' && block.firstElementChild) {
      const childS = getComputedStyle(block.firstElementChild);
      if (childS.backgroundImage !== 'none' || alpha(childS.backgroundColor) > 0) {
        own = ground(block.firstElementChild);
      }
    }
    let top = Infinity, bottom = -Infinity;
    const take = r => { if (r.width < 2 || r.height < 2) return; top = Math.min(top, r.top + scrollY); bottom = Math.max(bottom, r.bottom + scrollY); };
    const walker = document.createTreeWalker(block, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, { acceptNode: n => {
      if (n.nodeType === 3) return n.textContent.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
      const cs = getComputedStyle(n); return cs.display === 'none' || cs.visibility === 'hidden' ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
    } });
    for (let n; (n = walker.nextNode());) {
      if (n.nodeType === 3) { const range = document.createRange(); range.selectNodeContents(n); for (const r of range.getClientRects()) take(r); continue; }
      const cs = getComputedStyle(n);
      const painted = ['Top', 'Right', 'Bottom', 'Left'].some(k => edge(cs, k)) || cs.backgroundImage !== 'none' || (alpha(cs.backgroundColor) > 0 && cs.backgroundColor !== own) || (cs.boxShadow !== 'none' && !/^(rgba\(0, 0, 0, 0\)|transparent)/.test(cs.boxShadow));
      if (media.test(n.tagName) || painted) take(n.getBoundingClientRect());
    }
    // A sticky/pinned scroll-runway stage (position: sticky viewport riding a taller scroll track,
    // PinnedScene.astro, or GSAP .pin-spacer / [data-pinned]) occupies the bottom of its track as the
    // visitor scrolls through it; counting its rest-scroll runway as an empty band false-positives on same-ground handoffs.
    if (top !== Infinity) {
      const blockRect = block.getBoundingClientRect();
      const stickyEls = [...block.querySelectorAll('*')].filter(el => {
        const ecs = getComputedStyle(el);
        if (ecs.position !== 'sticky' || ecs.display === 'none' || ecs.visibility === 'hidden') return false;
        const er = el.getBoundingClientRect();
        const trackRect = (el.parentElement && block.contains(el.parentElement) ? el.parentElement : block).getBoundingClientRect();
        return er.height >= innerHeight * 0.45 && trackRect.height >= er.height * 1.15;
      });
      for (const stickyEl of stickyEls) {
        const sr = stickyEl.getBoundingClientRect();
        top = Math.min(top, sr.top + scrollY);
        const trackEl = stickyEl.parentElement && block.contains(stickyEl.parentElement) ? stickyEl.parentElement : block;
        const tr = trackEl.getBoundingClientRect();
        const padB = parseFloat(getComputedStyle(trackEl).paddingBottom) || 0;
        bottom = Math.max(bottom, tr.bottom + scrollY - padB);
      }
      const pinnedTracks = [];
      if (block.classList.contains('pin-spacer') || block.hasAttribute('data-pinned')) pinnedTracks.push(block);
      for (const pt of block.querySelectorAll('.pin-spacer, [data-pinned]')) pinnedTracks.push(pt);
      for (const pt of pinnedTracks) {
        const pr = pt.getBoundingClientRect();
        if (pr.height < 2) continue;
        const padB = parseFloat(getComputedStyle(pt).paddingBottom) || 0;
        bottom = Math.max(bottom, pr.bottom + scrollY - padB);
      }
    }
    // Sections often share their classes: the first heading tells the joins apart.
    const heading = block.querySelector('h1, h2, h3, h4')?.textContent.trim().replace(/\s+/g, ' ').slice(0, 24);
    return { sig: block.tagName.toLowerCase() + [...block.classList].slice(0, 2).map(c => '.' + c).join('') + (heading ? ` "${heading}"` : ''), top: top === Infinity ? null : top, bottom: top === Infinity ? null : bottom, ground: own, edgeTop: edge(s, 'Top'), edgeBottom: edge(s, 'Bottom'), pause: block.hasAttribute('data-pause'), ignored: !!block.closest('[data-audit-ignore]') };
  });
}

// Runs in the page. The resolved --spacing-section of the main content in px (0 when unset).
function sectionStep() {
  const host = document.querySelector('main, [role="main"]') || document.body;
  const probe = document.createElement('div');
  probe.style.cssText = 'position:absolute;visibility:hidden;inline-size:0;block-size:0;padding:0;padding-block-start:var(--spacing-section, 0px)';
  host.append(probe);
  const px = parseFloat(getComputedStyle(probe).paddingBlockStart) || 0;
  probe.remove();
  return px;
}

// Runs in the page. Collects bracketed class tokens on visible DOM elements and loaded stylesheet selectors.
function deadArbitraryClassData() {
  const selectors = [];
  const walk = rules => {
    for (const rule of rules) {
      try {
        if (rule.selectorText) selectors.push(rule.selectorText);
        if (rule.styleSheet?.cssRules) walk(rule.styleSheet.cssRules);
        if (rule.cssRules) walk(rule.cssRules);
      } catch {}
    }
  };
  for (const sheet of document.styleSheets) { try { walk(sheet.cssRules); } catch {} }
  const usages = [];
  const sigOf = el => el.tagName.toLowerCase() + [...el.classList].filter(c => !c.includes('[')).slice(0, 2).map(c => '.' + c).join('');
  for (const el of document.querySelectorAll('[class]')) {
    if (el.closest('[data-audit-ignore]')) continue;
    const classes = [...el.classList].filter(c => c.includes('[') && c.includes(']'));
    if (classes.length) usages.push({ sig: sigOf(el), classes });
  }
  return { selectors, usages };
}

// Runs in the page. Inspects <table> and [role="grid"] elements for sticky surface/collapse,
// keyboard grid signals, numeric alignment/tabular-nums, and hover-only row actions.
function tableProbeData() {
  const roots = [...document.querySelectorAll('table, [role="grid"]')].filter(el => !el.closest('[data-audit-ignore], [aria-hidden="true"]'));
  if (!roots.length) return [];
  const alpha = c => {
    const m = String(c).match(/rgba?\(([^)]+)\)|oklab\(([^)]+)\)|oklch\(([^)]+)\)/);
    if (!m) return c === 'transparent' ? 0 : 1;
    const parts = (m[1] || m[2] || m[3]).split(/[ ,/]+/).filter(Boolean);
    return parts.length > 3 ? parseFloat(parts[parts.length - 1]) : 1;
  };
  const sigOf = el => el.tagName.toLowerCase() + [...el.classList].slice(0, 2).map(c => '.' + c).join('');
  const numericRe = /^(?:[+-−]|CHF\s*|Fr\.\s*|[$€£¥]\s*)?\d[\d.,’'\u202f\u00a0 ]*(?:\s*(?:%|CHF|Fr\.|[$€£¥]))?$/i;
  let hasFocusWithinRule = false;
  let hasHoverMediaActionGate = false;
  const walkRules = (rules, inFineHover = false) => {
    for (const rule of rules) {
      try {
        if (rule.media?.mediaText) {
          const mt = rule.media.mediaText.toLowerCase();
          const fineHover = inFineHover || (mt.includes('hover: hover') && mt.includes('pointer: fine'));
          if (rule.cssRules) walkRules(rule.cssRules, fineHover);
          continue;
        }
        if (rule.selectorText) {
          if (/:focus-within\b/.test(rule.selectorText) && /(?:tr|row|td|gridcell|action)/i.test(rule.selectorText)) hasFocusWithinRule = true;
          if (inFineHover && /(?:tr|row|td|gridcell|action)/i.test(rule.selectorText) && /(?:opacity|visibility|display)/.test(rule.cssText || '')) hasHoverMediaActionGate = true;
        }
        if (rule.cssRules) walkRules(rule.cssRules, inFineHover);
      } catch {}
    }
  };
  for (const sheet of document.styleSheets) { try { walkRules(sheet.cssRules); } catch {} }
  const results = [];
  for (const el of roots.slice(0, 20)) {
    const cs = getComputedStyle(el);
    const role = (el.getAttribute('role') || (el.tagName === 'TABLE' ? 'table' : '')).toLowerCase();
    const stickyParts = [];
    for (const part of el.querySelectorAll('thead, thead th, th, td, [role="columnheader"]')) {
      const pcs = getComputedStyle(part);
      if (pcs.position !== 'sticky') continue;
      stickyParts.push({
        sig: sigOf(part),
        tag: part.tagName.toLowerCase(),
        bgAlpha: alpha(pcs.backgroundColor),
        zIndex: pcs.zIndex,
        position: pcs.position,
      });
      if (stickyParts.length >= 6) break;
    }
    const grid = role === 'grid' ? {
      hasTabindex: el.hasAttribute('tabindex'),
      hasActiveDescendant: el.hasAttribute('aria-activedescendant'),
      hasRovingCell: Boolean(el.querySelector('[role="gridcell"][tabindex], [role="row"][tabindex], td[tabindex], th[tabindex]')),
    } : null;
    const numericCols = [];
    if (el.tagName === 'TABLE') {
      const headers = [...(el.tHead?.rows?.[0]?.cells ?? [])].map(c => (c.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 24));
      const bodyRows = [...el.tBodies].flatMap(tb => [...tb.rows]).slice(0, 40);
      const colStats = new Map();
      for (const row of bodyRows) {
        [...row.cells].forEach((cell, idx) => {
          const text = (cell.textContent || '').replace(/\s+/g, ' ').trim();
          if (!text || text === '—' || text === '-') return;
          const entry = colStats.get(idx) ?? { total: 0, numeric: 0, aligned: 0, tabular: 0 };
          entry.total++;
          if (numericRe.test(text)) {
            entry.numeric++;
            const ccs = getComputedStyle(cell);
            if (ccs.textAlign === 'right' || ccs.textAlign === 'end') entry.aligned++;
            if (ccs.fontVariantNumeric.includes('tabular-nums')) entry.tabular++;
          }
          colStats.set(idx, entry);
        });
      }
      for (const [colIndex, st] of colStats) {
        if (st.numeric >= 2 && st.numeric / st.total >= 0.75) {
          numericCols.push({ colIndex, header: headers[colIndex] || '', count: st.numeric, alignedCount: st.aligned, tabularCount: st.tabular });
        }
      }
    }
    const hiddenActions = [];
    for (const ctrl of el.querySelectorAll('tbody button, tbody a[href], [role="gridcell"] button, [role="gridcell"] a[href]')) {
      const ccs = getComputedStyle(ctrl);
      const hiddenAtRest = parseFloat(ccs.opacity) === 0 || ccs.visibility === 'hidden';
      if (hiddenAtRest) {
        hiddenActions.push({
          sig: sigOf(ctrl),
          hasFocusWithinRule,
          visibleOnCoarse: hasHoverMediaActionGate,
        });
        if (hiddenActions.length >= 4) break;
      }
    }
    results.push({ sig: sigOf(el), role, borderCollapse: cs.borderCollapse, stickyParts, grid, numericCols, hiddenActions });
  }
  return results;
}

// Runs in the page. Groups visible header navigation links by their list/nav container.
export function headerNavGroups() {
  const alpha = c => { const m = String(c).match(/rgba?\(([^)]+)\)|oklab\(([^)]+)\)|oklch\(([^)]+)\)/); if (!m) return c === 'transparent' ? 0 : 1; const parts = (m[1] || m[2] || m[3]).split(/[ ,/]+/).filter(Boolean); return parts.length > 3 ? parseFloat(parts[parts.length - 1]) : 1; };
  const sigOf = el => el.tagName.toLowerCase() + [...el.classList].slice(0, 2).map(c => '.' + c).join('');
  const groups = new Map();
  for (const nav of document.querySelectorAll('header nav, [role="banner"] nav')) {
    if (nav.closest('[data-audit-ignore]')) continue;
    const header = nav.closest('header, [role="banner"]');
    const headerBg = header ? getComputedStyle(header).backgroundColor : '';
    for (const link of nav.querySelectorAll('a[href]')) {
      if (link.closest('[data-audit-ignore], [aria-hidden="true"]')) continue;
      if (link.classList.contains('site-brand') || link.classList.contains('brand') || [...link.classList].some((c) => /^brand|[-_]brand$/i.test(c)) || link.getAttribute('rel') === 'home') continue;
      const closedDetails = link.closest('details:not([open])');
      if (closedDetails && !link.closest('summary')) continue;
      const cs = getComputedStyle(link), r = link.getBoundingClientRect();
      if (cs.display === 'none' || cs.visibility === 'hidden' || r.width < 1 || r.height < 1) continue;
      const container = link.closest('ul, ol, nav') ?? nav;
      let group = groups.get(container);
      if (!group) { group = { sig: sigOf(container), links: [] }; groups.set(container, group); }
      const isButton = link.classList.contains('btn') || link.getAttribute('role') === 'button' || (alpha(cs.backgroundColor) > 0.1 && cs.backgroundColor !== headerBg && parseFloat(cs.paddingInlineStart) >= 10);
      group.links.push({ text: (link.textContent || '').trim().slice(0, 30), weight: cs.fontWeight, top: r.top, bottom: r.bottom, isButton });
    }
  }
  return [...groups.values()];
}

// Runs in the page. Collects single-line flex controls/banners and their visible horizontal children.
function singleLineControls() {
  const out = [];
  const sigOf = el => el.tagName.toLowerCase() + [...el.classList].slice(0, 2).map(c => '.' + c).join('');
  for (const el of document.querySelectorAll('[role="switch"], [role="checkbox"], [role="radio"], [role="alert"], [role="status"]')) {
    if (el.closest('[data-audit-ignore], [aria-hidden="true"]')) continue;
    const cs = getComputedStyle(el), r = el.getBoundingClientRect();
    if (!cs.display.includes('flex') || cs.flexDirection.startsWith('column')) continue;
    if (cs.display === 'none' || cs.visibility === 'hidden' || r.height <= 0 || r.height > 72 || r.width <= 0) continue;
    const children = [];
    for (const child of el.childNodes) {
      if (child.nodeType === 1) {
        const ccs = getComputedStyle(child);
        if (ccs.display === 'none' || ccs.visibility === 'hidden' || ccs.position === 'absolute' || ccs.position === 'fixed') continue;
        const cr = child.getBoundingClientRect();
        if (cr.width > 0 && cr.height > 0) children.push({ left: cr.left, right: cr.right, top: cr.top, bottom: cr.bottom });
      } else if (child.nodeType === 3 && child.textContent.trim()) {
        const range = document.createRange();
        range.selectNodeContents(child);
        const cr = range.getBoundingClientRect();
        if (cr.width > 0 && cr.height > 0) children.push({ left: cr.left, right: cr.right, top: cr.top, bottom: cr.bottom });
      }
    }
    if (children.length >= 2) {
      out.push({
        sig: sigOf(el),
        role: el.getAttribute('role') || '',
        text: (el.textContent || el.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 40),
        children,
      });
    }
  }
  return out;
}

// Runs in the page. Finds collapsed or visually hidden panels whose focusable descendants remain tabbable.
function collapsedPanelFocusData() {
  const out = [];
  const sigOf = el => el.tagName.toLowerCase() + [...el.classList].slice(0, 2).map(c => '.' + c).join('');
  const focusableSel = 'a[href], button:not(:disabled), input:not(:disabled):not([type="hidden"]), select:not(:disabled), textarea:not(:disabled), summary, [tabindex]:not([tabindex="-1"])';
  const explicitCollapsed = [...document.querySelectorAll('[data-open="false"], [data-state="closed"], [aria-hidden="true"]')];
  const hiddenStacked = [];
  for (const el of document.querySelectorAll('[role="tabpanel"], [data-plate], [data-panel], section, article, div')) {
    if (el.closest('[data-audit-ignore], [inert]')) continue;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') continue;
    if (parseFloat(cs.opacity) === 0 && cs.pointerEvents === 'none' && el.querySelector(focusableSel)) {
      hiddenStacked.push(el);
    }
  }
  const candidates = [...new Set([...explicitCollapsed, ...hiddenStacked])];
  const candidateSet = new Set(candidates);
  for (const panel of candidates) {
    if (panel.tagName.toLowerCase() === 'svg') continue;
    if (panel.closest('[data-audit-ignore], [inert]')) continue;
    let ancestorCollapsed = false;
    for (let p = panel.parentElement; p; p = p.parentElement) if (candidateSet.has(p)) { ancestorCollapsed = true; break; }
    if (ancestorCollapsed) continue;
    const pcs = getComputedStyle(panel);
    if (pcs.display === 'none' || pcs.visibility === 'hidden') continue;
    const reason = panel.getAttribute('data-open') === 'false'
      ? 'data-open="false"'
      : panel.getAttribute('data-state') === 'closed'
        ? 'data-state="closed"'
        : panel.getAttribute('aria-hidden') === 'true'
          ? 'aria-hidden="true"'
          : 'opacity: 0; pointer-events: none';
    const leaked = [];
    for (const node of panel.querySelectorAll(focusableSel)) {
      if (node.closest('[inert]')) continue;
      if (node.tabIndex < 0) continue;
      const closedDetails = node.closest('details:not([open])');
      if (closedDetails && node.closest('summary')?.parentElement !== closedDetails) continue;
      const ncs = getComputedStyle(node);
      if (ncs.display === 'none' || ncs.visibility === 'hidden') continue;
      leaked.push({ sig: sigOf(node), text: (node.textContent || node.getAttribute('aria-label') || '').trim().slice(0, 30) });
      if (leaked.length >= 5) break;
    }
    if (leaked.length) out.push({ sig: sigOf(panel), reason, leaked });
  }
  return out;
}

// Pseudo-element boxes through the DevTools protocol (the page cannot measure them itself), as
// decorations with their host's box in the same coordinates.
// Opens every closed <details> outside the page header and navigation (a menu opened over the page
// would be measured as a defect of its own). Returns how many it opened.
export function openFolds() {
  let opened = 0;
  for (const details of document.querySelectorAll('details:not([open])')) {
    if (details.closest('header, nav, [role="banner"], [role="navigation"]')) continue;
    details.open = true;
    opened++;
  }
  return opened;
}

async function measureDecorations(page, candidates) {
  if (!candidates.length) return [];
  const cdp = await page.context().newCDPSession(page);
  try {
    const { root } = await cdp.send('DOM.getDocument', { depth: -1, pierce: false });
    const hosts = new Map(), stack = [root];
    while (stack.length) {
      const node = stack.pop(), attrs = node.attributes ?? [];
      const at = attrs.indexOf('data-audit-pseudo');
      if (at >= 0 && at % 2 === 0) hosts.set(Number(attrs[at + 1]), node);
      stack.push(...(node.children ?? []));
    }
    const quadBox = q => { const xs = [q[0], q[2], q[4], q[6]], ys = [q[1], q[3], q[5], q[7]]; return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) }; };
    const boxOf = async nodeId => { try { return quadBox((await cdp.send('DOM.getBoxModel', { nodeId })).model.border); } catch { return null; } };
    const out = [];
    for (const c of candidates) {
      const host = hosts.get(c.i), pseudo = host?.pseudoElements?.find(p => p.pseudoType === c.pseudo);
      if (!pseudo) continue;
      const [hostBox, border] = [await boxOf(host.nodeId), await boxOf(pseudo.nodeId)];
      if (!hostBox || !border) continue;
      const grow = (r, d) => ({ left: r.left - d, right: r.right + d, top: r.top - d, bottom: r.bottom + d });
      const reach = c.outline ? Math.max(0, c.outline.offset + c.outline.width) : 0, rect = grow(border, reach);
      const [bt, br, bb, bl] = c.borders;
      const inner = c.text ? null : c.borders.some(Boolean) ? { left: border.left + bl, right: border.right - br, top: border.top + bt, bottom: border.bottom - bb } : grow(border, c.outline.offset);
      if (decorationHits({ rect, inner, host: hostBox }, []).outside > 2) out.push({ i: c.i, pseudo: c.pseudo, rect, inner, hostBox });
    }
    return out;
  } finally { await cdp.detach().catch(() => {}); }
}

async function gotoRoute(page, url, waitUntil = 'networkidle') {
  try {
    return await page.goto(url, { waitUntil, timeout: 60000 });
  } catch (firstError) {
    await new Promise(resolve => setTimeout(resolve, 150));
    return await page.goto(url, { waitUntil, timeout: 60000 }).catch(() => { throw firstError; });
  }
}

export async function audit(options, hooks = {}) {
  let chromium;
  for (const base of [path.join(process.cwd(), 'package.json'), import.meta.url]) { try { ({ chromium } = createRequire(base)('@playwright/test')); break; } catch {} }
  if (!chromium) throw Error('audit:ui needs @playwright/test and an installed Chromium (npx playwright install chromium).');
  let routes = [...options.routes];
  if (options.routesFile) routes.push(...readFileSync(options.routesFile, 'utf8').split(/\r?\n/).map(s => s.trim()).filter(s => s.startsWith('/')));
  if (options.sitemap) {
    const fetchMap = async p => parseSitemap(await (await fetch(new URL(p, options.base))).text());
    const top = await fetchMap('/sitemap.xml');
    if (top.isIndex) for (const child of top.locs) routes.push(...(await fetchMap(child)).locs); else routes.push(...top.locs);
  }
  const uniqueRoutes = [...new Set(routes)];
  routes = sampleRoutes(uniqueRoutes, options.samples);
  if (!routes.length) throw Error('No routes to audit');
  const sampledOutRoutes = uniqueRoutes.filter(r => !routes.includes(r));
  const browser = await chromium.launch(), issues = []; let audited = 0, step = 0;
  // Hover, focus and contrast run at the widest given width and enlarged text at the given phone
  // widths, so the widths added by --widths auto only add the per-width checks.
  const widest = Math.max(...options.widths), phoneWidths = new Set(options.widths.filter(w => w <= 500));
  let widths = options.widths, breakpoints = [];
  const emptySkip = () => ({
    gradient: { count: 0, selectors: [] },
    backgroundImage: { count: 0, selectors: [] },
    video: { count: 0, selectors: [] },
    media: { count: 0, selectors: [] },
  });
  const mergeSkip = (target, incoming) => {
    for (const key of ['gradient', 'backgroundImage', 'video', 'media']) {
      const src = incoming?.[key];
      if (!src?.count) continue;
      target[key].count += src.count;
      for (const sel of src.selectors ?? []) if (target[key].selectors.length < 5 && !target[key].selectors.includes(sel)) target[key].selectors.push(sel);
    }
  };
  const failedLoads = [], redirectedDupes = [];
  const contrastSkipped = emptySkip(), hoverContrastSkipped = emptySkip();
  const hoverFailed = { count: 0, selectors: [] };
  const closedDetails = { count: 0, selectors: [] };
  const deadArbitraryNoSelectors = { count: 0, selectors: [] };
  let hoverTruncated = 0;
  const currentNotChecked = () => {
    const list = buildNotChecked({
      contrast: options.contrast,
      maxHover: options.maxHover,
      tabs: options.tabs,
      openDetails: options.openDetails,
      textScaleCount: options.textScale.length,
      sweep: Boolean(options.sweep),
      reducedMotion: options.reducedMotion,
      noscript: options.noscript,
      hide: options.hide,
      widest,
      hasLargeWidth: widths.some(w => w >= 1024),
      hasPhoneWidth: widths.some(w => phoneWidths.has(w)),
      nonWidestWidths: widths.filter(w => w !== widest),
      sampledOutRoutes,
      failedLoads,
      redirectedDupes,
      contrastSkipped,
      hoverContrastSkipped,
      hoverTruncated,
      hoverFailed,
      closedDetails,
      deadArbitraryNoSelectors,
    });
    if (options.blankCheck === false) list.push({ check: 'blank-screen', reason: '--no-blank-check' });
    return list;
  };
  try {
    if (options.autoWidths) {
      const page = await browser.newPage({ viewport: { width: options.widths[0], height: 900 } }), texts = [];
      for (const route of routes.slice(0, 5)) {
        try { await gotoRoute(page, new URL(route, options.base).href, 'load'); texts.push(...await page.evaluate(mediaQueryTexts)); } catch {}
      }
      await page.close();
      ({ widths, edges: breakpoints } = autoWidths(options.widths, parseBreakpoints(texts)));
      hooks.widths?.({ widths, breakpoints });
    }
    const total = routes.length * widths.length;
    for (const width of widths) {
      const context = await browser.newContext({ viewport: { width, height: 900 } });
      if (options.contrast && width === widest) {
        await context.addInitScript(() => {
          const orig = HTMLCanvasElement.prototype.getContext;
          HTMLCanvasElement.prototype.getContext = function (type, attrs) {
            const kind = String(type || '');
            const isGl = /^(?:experimental-)?webgl2?$/i.test(kind);
            const nextAttrs = isGl
              ? { ...(attrs && typeof attrs === 'object' ? attrs : {}), preserveDrawingBuffer: true }
              : attrs;
            const ctx = orig.call(this, type, nextAttrs);
            if (ctx && !this.__auditCtxKind) {
              this.__auditCtxKind = kind.toLowerCase();
              if (this.__auditCtxKind === '2d' && !ctx.__auditWrapped) {
                ctx.__auditWrapped = true;
                const canvasRef = this;
                for (const fn of ['fillRect', 'strokeRect', 'drawImage', 'putImageData', 'fill', 'stroke', 'fillText', 'strokeText']) {
                  if (typeof ctx[fn] === 'function') {
                    const origFn = ctx[fn];
                    ctx[fn] = function (...args) {
                      canvasRef.__auditDrawn = true;
                      return origFn.apply(this, args);
                    };
                  }
                }
              } else if (isGl && !ctx.__auditWrapped) {
                ctx.__auditWrapped = true;
                const canvasRef = this;
                let lastClearAlpha = 0;
                if (typeof ctx.clearColor === 'function') {
                  const origClearColor = ctx.clearColor;
                  ctx.clearColor = function (r, g, b, a, ...rest) {
                    lastClearAlpha = Number(a) || 0;
                    return origClearColor.call(this, r, g, b, a, ...rest);
                  };
                }
                if (typeof ctx.clear === 'function') {
                  const origClear = ctx.clear;
                  ctx.clear = function (mask, ...rest) {
                    if ((mask & (ctx.COLOR_BUFFER_BIT || 0x4000)) && lastClearAlpha > 0) {
                      canvasRef.__auditDrawn = true;
                    }
                    return origClear.call(this, mask, ...rest);
                  };
                }
                for (const fn of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced', 'drawRangeElements', 'blitFramebuffer', 'clearBufferfv', 'clearBufferiv', 'clearBufferuiv', 'clearBufferfi']) {
                  if (typeof ctx[fn] === 'function') {
                    const origFn = ctx[fn];
                    ctx[fn] = function (...args) {
                      canvasRef.__auditDrawn = true;
                      return origFn.apply(this, args);
                    };
                  }
                }
              }
            }
            return ctx;
          };
        });
      }
      const page = await context.newPage();
      const consoleErrors = [], failed = [];
      page.on('console', m => { if (m.type() === 'error') consoleErrors.push(m.text()); });
      page.on('pageerror', e => consoleErrors.push('pageerror: ' + e.message));
      page.on('response', r => { if (r.status() >= 400 && !/favicon/.test(r.url())) failed.push(`${r.status()} ${r.url()}`); });
      const done = new Set();
      for (const route of routes) {
        consoleErrors.length = 0; failed.length = 0;
        const before = issues.length, report = () => hooks.progress?.({ done: ++step, total, width, route, findings: issues.length - before, issues, audited, notChecked: currentNotChecked() });
        let response;
        try { response = await gotoRoute(page, new URL(route, options.base).href, 'networkidle'); }
        catch (error) { failedLoads.push(`${width} ${route}`); issues.push({ kind: 'load-failed', sig: route, route, width, detail: error.message.split('\n')[0].slice(0, 100) }); report(); continue; }
        const final = new URL(page.url()).pathname; if (done.has(final)) { redirectedDupes.push(`${width} ${route} -> ${final}`); report(); continue; } done.add(final); audited++;
        const note = (kind, extra) => issues.push({ kind, route: final, width, ...extra });
        if (response && response.status() >= 400) note('http', { sig: String(response.status()) });
        if (options.hide.length) await page.addStyleTag({ content: `${options.hide.join(',')}{display:none!important}` }).catch(() => {});
        // Content inside a closed <details> is never laid out, so its defects stay hidden until a
        // visitor opens it (found on a real site: a table caption one word wide inside a phone fold).
        if (options.openDetails) await page.evaluate(openFolds).catch(() => {});
        else if (width === widest) {
          const folds = await page.evaluate(() => {
            const closed = [...document.querySelectorAll('details:not([open])')].filter(d => !d.closest('header, nav, [role="banner"], [role="navigation"], [data-audit-ignore]'));
            return {
              count: closed.length,
              selectors: closed.slice(0, 5).map(d => 'details' + [...d.classList].slice(0, 2).map(c => '.' + c).join('')),
            };
          }).catch(() => ({ count: 0, selectors: [] }));
          if (folds.count) {
            closedDetails.count += folds.count;
            for (const sel of folds.selectors) if (closedDetails.selectors.length < 5 && !closedDetails.selectors.includes(sel)) closedDetails.selectors.push(sel);
          }
        }
        await page.evaluate(async () => {
          const motionDeadline = Date.now() + 2000;
          while (document.documentElement.classList.contains('motion-prep') && document.documentElement.dataset.motionReady !== 'true' && Date.now() < motionDeadline) {
            await new Promise(r => setTimeout(r, 50));
          }
          const jump = y => {
            try { window.smoothScroll?.scrollTo?.(y, { immediate: true, force: true }); } catch {}
            window.scrollTo({ top: y, left: 0, behavior: 'instant' });
          };
          for (let y = 0; y < document.documentElement.scrollHeight; y += 700) { jump(y); await new Promise(r => setTimeout(r, 60)); }
          jump(0);
          window.__baselineMotion?.ScrollTrigger?.update?.();
        });
        await page.waitForTimeout(350);
        if (options.blankCheck !== false) {
          const shot = await page.screenshot({ type: 'png', animations: 'allow' }).catch(() => null);
          if (shot) {
            const blankRes = await analyzeScreenshotVariance(shot);
            if (blankRes.blank) {
              note('blank-screen', {
                sig: 'viewport',
                detail: `${width}px`,
                note: `channel max stdev ${blankRes.maxStdev.toFixed(2)} (< ${DEFAULT_BLANK_STDEV_THRESHOLD}) · mean luma ${blankRes.meanLuma.toFixed(1)}`,
              });
            }
          }
        }
        for (const hit of await page.evaluate(edgeCheck, { min: options.edge, badge: options.badge })) note('edge-at-rest', hit);
        const overflow = await page.evaluate(overflowCheck);
        if (overflow) note('overflow-x', { sig: overflow.selectors.slice(0, 3).join(' ') || 'document' });
        for (const src of await page.evaluate(() => [...document.images].filter(i => i.complete && i.naturalWidth === 0 && i.getBoundingClientRect().width > 0).map(i => i.currentSrc || i.src).slice(0, 5))) note('broken-image', { sig: src.slice(-80) });
        for (const hit of await page.evaluate(imageClipCheck)) note('image-clipped', hit);
        for (const img of await page.evaluate(coverImages)) {
          const hidden = coverCrop(img), sides = Object.keys(hidden).filter(side => hidden[side] * 100 > options.crop);
          if (sides.length) note('image-cover-cropped', { sig: img.sig, text: img.text, detail: sides.join('+'), note: `${sides.map(side => `${Math.round(hidden[side] * 100)}% hidden at the ${side}`).join(', ')}; image ${img.naturalWidth}x${img.naturalHeight} in a ${Math.round(img.width)}x${Math.round(img.height)} frame` });
        }
        const decorations = await measureDecorations(page, await page.evaluate(pseudoCandidates)).catch(() => []);
        for (const d of decorations.length ? await page.evaluate(decorationObstacles, decorations) : []) {
          const { outside, hits } = decorationHits(d, d.obstacles);
          // A link and its own text line are one obstacle.
          for (const hit of hits.filter((h, i) => hits.findIndex(o => o.sig === h.sig) === i).slice(0, 3)) note('decoration-overlap', { sig: d.sig, detail: `touches ${hit.sig}`, text: hit.text, note: `reaches ${outside}px outside its host` });
        }
        await page.evaluate(() => document.querySelectorAll('[data-audit-pseudo]').forEach(el => el.removeAttribute('data-audit-pseudo')));
        if (width >= 1024) {
          const threshold = bandThreshold({ band: options.band, sectionStep: await page.evaluate(sectionStep).catch(() => 0) });
          const basis = threshold.basis === 'section-step' ? `${BAND_STEP_FACTOR} × the ${threshold.step}px section step` : threshold.basis === 'fixed' ? '--band' : 'no --spacing-section on the page';
          for (const band of emptyBands(await page.evaluate(bandBlocks), threshold.limit)) note('empty-band', { sig: band.sig, note: `${band.gap}px without content (limit ${threshold.limit}px: ${basis})` });
        }
        for (const c of [...new Set(consoleErrors)]) note('console-error', { sig: c.slice(0, 140) });
        for (const f of [...new Set(failed)]) note('failed-request', { sig: f.slice(0, 160) });
        // Text fit at the normal size, measured per element so a clipping shell cannot hide it.
        const walkPage = () => page.evaluate(async () => {
          const jump = y => {
            try { window.smoothScroll?.scrollTo?.(y, { immediate: true, force: true }); } catch {}
            window.scrollTo({ top: y, left: 0, behavior: 'instant' });
          };
          for (let y = 0; y < document.documentElement.scrollHeight; y += 700) { jump(y); await new Promise(r => setTimeout(r, 40)); }
          jump(0);
          window.__baselineMotion?.ScrollTrigger?.update?.();
        });
        const fit = await page.evaluate(textFitCheck);
        for (const hit of fit.off) note('text-offscreen', hit);
        for (const hit of fit.squeezed) note('text-squeezed', hit);
        for (const hit of navWeightMismatch(await page.evaluate(headerNavGroups))) note('nav-weight-mismatch', hit);
        for (const hit of controlMisalignment(await page.evaluate(singleLineControls))) note('control-misaligned', hit);
        for (const hit of collapsedFocusLeaks(await page.evaluate(collapsedPanelFocusData))) note('collapsed-focus-leak', hit);
        for (const hit of tableProbeIssues(await page.evaluate(tableProbeData))) note(hit.kind, hit);
        if (width === widest) {
          const arbData = await page.evaluate(deadArbitraryClassData);
          if (!arbData.selectors.length && arbData.usages.length) {
            deadArbitraryNoSelectors.count += arbData.usages.length;
            for (const u of arbData.usages) if (deadArbitraryNoSelectors.selectors.length < 5 && !deadArbitraryNoSelectors.selectors.includes(u.sig)) deadArbitraryNoSelectors.selectors.push(u.sig);
          }
          for (const hit of findDeadArbitraryClasses(arbData.usages, arbData.selectors)) note('dead-arbitrary-class', hit);
        }
        // Enlarged text on phone widths: reload for each case so the cases do not compound.
        if (phoneWidths.has(width) && options.textScale.length) {
          const headerAtRest = await page.evaluate(bannerBoxes), rowsAtRest = headerAtRest ? countRows(headerAtRest.boxes) : 0;
          for (const scale of options.textScale) {
            try { await gotoRoute(page, new URL(route, options.base).href, 'networkidle'); } catch { continue; }
            if (options.hide.length) await page.addStyleTag({ content: `${options.hide.join(',')}{display:none!important}` }).catch(() => {});
            await page.evaluate(applyTextScale, scale); await walkPage(); await page.waitForTimeout(150);
            const scaled = await page.evaluate(textFitCheck), detail = `at ${scale.kind} ×${scale.factor}`;
            for (const hit of scaled.off) note('large-text-offscreen', { ...hit, detail });
            for (const hit of scaled.squeezed) note('large-text-squeezed', { ...hit, detail });
            const header = rowsAtRest ? await page.evaluate(bannerBoxes) : null, rows = header ? countRows(header.boxes) : 0;
            if (rows > rowsAtRest) note('large-text-header-wrapped', { sig: header.sig, detail, note: `controls on ${rows} rows, ${rowsAtRest} at the normal size` });
            const risks = await page.evaluate(reflowRiskCheck).catch(() => ({ splitNumbers: [], wordBreaks: [], coveredActions: [] }));
            for (const hit of risks.splitNumbers) note('large-text-number-split', { ...hit, detail });
            for (const hit of risks.wordBreaks) note('large-text-word-break', { ...hit, detail });
            for (const hit of risks.coveredActions) note('covered-action', { ...hit, detail });
          }
          if (width === widest) { await gotoRoute(page, new URL(route, options.base).href, 'networkidle').catch(() => {}); await walkPage(); }
        }
        const lowAtRest = new Set();
        if (options.contrast && width === widest) {
          await page.evaluate(async () => {
            const captureCanvas = c => {
              if (!c || !(c.width > 0 && c.height > 0)) return null;
              try {
                const snap = document.createElement('canvas');
                const scale = Math.min(1, 512 / Math.max(c.width, c.height));
                snap.width = Math.max(1, Math.round(c.width * scale));
                snap.height = Math.max(1, Math.round(c.height * scale));
                snap.getContext('2d')?.drawImage(c, 0, 0, snap.width, snap.height);
                return snap;
              } catch {
                return null;
              }
            };
            const waitHostReady = async host => {
              const deadline = Date.now() + 800;
              while (Date.now() < deadline) {
                const ready = host.dataset.shaderReady === 'true';
                const texOk = host.dataset.shaderHasImage !== 'true' || host.dataset.shaderTextureReady === 'true';
                const img = host.dataset.shaderHasImage === 'true' ? host.querySelector('.shader-surface__poster img') : null;
                const imgFailed = Boolean(img && img.complete && img.naturalWidth === 0);
                if (ready && (texOk || imgFailed)) return true;
                await new Promise(r => setTimeout(r, 40));
              }
              return host.dataset.shaderReady === 'true' && (host.dataset.shaderHasImage !== 'true' || host.dataset.shaderTextureReady === 'true');
            };
            const snapShaderPhases = async host => {
              const c = host.querySelector('.shader-surface__canvas') || host.querySelector('canvas');
              if (!c || !(c.width > 0 && c.height > 0)) return;
              if (host.dataset.shaderReady !== 'true') return;
              if (host.dataset.shaderHasImage === 'true' && host.dataset.shaderTextureReady !== 'true') return;
              const snaps = [];
              const initialSnap = captureCanvas(c);
              if (initialSnap) snaps.push(initialSnap);
              const isStaticWipe = host.dataset.shaderWipe !== undefined && Number(host.dataset.shaderWipe) >= 0;
              const phases = [{ time: 1.5 }, { time: 3.0 }];
              if (host.dataset.shaderPreset === 'wipe' && !isStaticWipe) {
                phases.push({ time: 1.5, wipeProgress: 0.5 });
              }
              for (const detail of phases) {
                window.dispatchEvent(new CustomEvent('baseline:shader-redraw', { detail }));
                const phaseSnap = captureCanvas(c);
                if (phaseSnap) snaps.push(phaseSnap);
              }
              window.dispatchEvent(new CustomEvent('baseline:shader-redraw', { detail: { time: 0 } }));
              if (snaps.length) {
                host.__auditSnap = snaps[0];
                host.__auditSnaps = snaps;
              }
            };
            const hosts = [...document.querySelectorAll('[data-shader-surface]')].filter(h => {
              const cs = getComputedStyle(h);
              if (cs.display === 'none' || cs.visibility === 'hidden') return false;
              if (h.dataset.shaderReduced === 'static' || h.dataset.shaderBypass === 'edit') return false;
              return Boolean(h.querySelector('.shader-surface__canvas') || h.querySelector('canvas'));
            });
            const needsScroll = [];
            for (const h of hosts) {
              if (h.dataset.shaderReady === 'true' && (h.dataset.shaderHasImage !== 'true' || h.dataset.shaderTextureReady === 'true')) {
                await snapShaderPhases(h);
              } else {
                needsScroll.push(h);
              }
            }
            if (needsScroll.length) {
              const jump = y => {
                try { window.smoothScroll?.scrollTo?.(y, { immediate: true, force: true }); } catch {}
                window.scrollTo({ top: y, left: 0, behavior: 'instant' });
              };
              for (const h of needsScroll) {
                const top = Math.max(0, h.getBoundingClientRect().top + window.scrollY - 120);
                jump(top);
                await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
                if (await waitHostReady(h)) await snapShaderPhases(h);
              }
              jump(0);
              window.__baselineMotion?.ScrollTrigger?.update?.();
            }
            const customCanvases = [...document.querySelectorAll('canvas')].filter(c => {
              if (c.classList.contains('shader-surface__canvas') || c.parentElement?.hasAttribute?.('data-shader-surface')) return false;
              if (!c.__auditDrawn || !(c.width > 0 && c.height > 0)) return false;
              if (/^(?:experimental-)?webgl2?$/i.test(c.__auditCtxKind || '')) {
                const gl = c.getContext(c.__auditCtxKind);
                if (!gl || gl.isContextLost?.() || gl.getContextAttributes?.()?.preserveDrawingBuffer === false) return false;
              }
              return true;
            });
            if (customCanvases.length) {
              for (const c of customCanvases) {
                const s0 = captureCanvas(c);
                if (s0) { c.__auditSnap = s0; c.__auditSnaps = [s0]; }
              }
              await new Promise(r => setTimeout(r, 140));
              await new Promise(r => requestAnimationFrame(r));
              for (const c of customCanvases) {
                const s1 = captureCanvas(c);
                if (s1 && Array.isArray(c.__auditSnaps)) c.__auditSnaps.push(s1);
              }
            }
            for (const c of document.querySelectorAll('[data-shader-surface][data-shader-texture-ready="true"] .shader-surface__canvas')) {
              for (const a of c.getAnimations?.() ?? []) {
                if (a.effect?.getComputedTiming?.().iterations !== Infinity) {
                  try { a.finish(); } catch {}
                }
              }
            }
          });
          const res = await page.evaluate(contrastCheck);
          mergeSkip(contrastSkipped, res.skipped);
          for (const hit of res.hits) { lowAtRest.add(hit.sig + '|' + hit.text); note('low-contrast', hit); }
        }
        if (options.reducedMotion && width === widest) {
          // Finish finite pre-emulation transitions so a scroll transition begun before
          // emulateMedia does not race the 100ms reduced-motion check; infinite loops stay intact.
          await page.evaluate(() => {
            for (const a of document.getAnimations()) {
              const iter = a.effect?.getComputedTiming?.().iterations;
              if (iter !== Infinity) {
                try { a.finish(); } catch {}
              }
            }
          });
          await page.emulateMedia({ reducedMotion: 'reduce' });
          try {
            await page.waitForTimeout(100);
            const anims = await page.evaluate(() => document.getAnimations().map(a => {
              const target = a.effect?.target?.element ?? a.effect?.target;
              if (target?.closest?.('[data-audit-ignore]')) return null;
              const timing = a.effect?.getComputedTiming?.() ?? {};
              const rawIter = timing.iterations;
              const sig = target?.tagName
                ? target.tagName.toLowerCase() + [...target.classList].slice(0, 2).map(c => '.' + c).join('')
                : null;
              return {
                name: a.animationName || a.id || a.constructor?.name || 'animation',
                playState: a.playState,
                iterations: rawIter === Infinity ? 'Infinity' : (rawIter ?? 1),
                duration: Number(timing.duration) || 0,
                sig,
              };
            }).filter(Boolean));
            const seen = new Set();
            for (const anim of findRunningReducedMotion(anims)) {
              const sig = anim.sig || anim.name;
              const key = `${sig}|${anim.name}`;
              if (seen.has(key)) continue;
              seen.add(key);
              const isInf = anim.iterations === Infinity || anim.iterations === 'Infinity';
              note('reduced-motion-running', {
                sig,
                detail: anim.name,
                note: `still running under prefers-reduced-motion: reduce (${isInf ? 'infinite' : `${Math.round(anim.duration)}ms`})`,
              });
            }
          } finally {
            await page.emulateMedia({ reducedMotion: 'no-preference' });
          }
        }
        if (width !== widest) { report(); continue; }
        // Hover: every element matched by a :hover rule, hovered in turn.
        const hoverSelectors = await page.evaluate(() => {
          const found = [];
          const walk = rules => { for (const r of rules) { if (r.cssRules && !r.selectorText) walk(r.cssRules); if (r.selectorText?.includes(':hover')) found.push(r.selectorText); } };
          for (const sheet of document.styleSheets) { try { walk(sheet.cssRules); } catch {} }
          return found;
        });
        const hoverInfo = await page.evaluate(({ bases, max }) => {
          const els = new Set();
          for (const b of bases) { try { document.querySelectorAll(b).forEach(e => { if (e.getBoundingClientRect().width > 30 && !e.closest('[data-audit-ignore]')) els.add(e); }); } catch {} }
          const selected = [...els].slice(0, max);
          selected.forEach((e, i) => e.setAttribute('data-audit-hover', String(i)));
          return { count: selected.length, total: els.size };
        }, { bases: hoverBases(hoverSelectors), max: options.maxHover });
        hoverTruncated += Math.max(0, hoverInfo.total - hoverInfo.count);
        for (let i = 0; i < hoverInfo.count; i++) {
          const target = page.locator(`[data-audit-hover="${i}"]`);
          try { await target.scrollIntoViewIfNeeded({ timeout: 2000 }); await target.hover({ timeout: 2000, force: true }); } catch {
            hoverFailed.count++;
            if (hoverFailed.selectors.length < 5) {
              const sig = await page.evaluate(idx => {
                const el = document.querySelector(`[data-audit-hover="${idx}"]`);
                return el ? el.tagName.toLowerCase() + [...el.classList].slice(0, 2).map(c => '.' + c).join('') : null;
              }, i).catch(() => null);
              if (sig && !hoverFailed.selectors.includes(sig)) hoverFailed.selectors.push(sig);
            }
            continue;
          }
          await page.waitForTimeout(260);
          for (const hit of await page.evaluate(edgeCheck, { min: options.edge, badge: options.badge, scope: `[data-audit-hover="${i}"]` })) note('edge-on-hover', hit);
          // Text that was readable at rest and is not while hovered (a hover colour on the wrong ground).
          if (options.contrast) {
            const res = await page.evaluate(contrastCheck, { scope: `[data-audit-hover="${i}"]`, refreshCanvas: true });
            mergeSkip(hoverContrastSkipped, res.skipped);
            for (const hit of res.hits) if (!lowAtRest.has(hit.sig + '|' + hit.text)) note('hover-low-contrast', hit);
          }
        }
        await page.mouse.move(0, 0);
        // Keyboard focus: Tab through, wait for transitions, require a visible indicator.
        await page.evaluate(() => { document.activeElement?.blur?.(); window.scrollTo({ top: 0, left: 0, behavior: 'instant' }); });
        const misses = new Set();
        for (let t = 0; t < options.tabs; t++) {
          await page.keyboard.press('Tab'); await page.waitForTimeout(250);
          const miss = await page.evaluate(() => {
            const el = document.activeElement; if (!el || el === document.body) return null;
            const shows = node => { const s = getComputedStyle(node); return (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0) || (s.boxShadow !== 'none' && !/^(rgba\(0, 0, 0, 0\)|oklab\(0 0 0 \/ 0\))/.test(s.boxShadow)) || s.textDecorationLine.includes('underline'); };
            let node = el; for (let i = 0; i < 7 && node; i++, node = node.parentElement) if (shows(node)) return null;
            return el.tagName.toLowerCase() + [...el.classList].slice(0, 2).map(c => '.' + c).join('') + (el.name ? `[name=${el.name}]` : '') + ` "${(el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 30)}"`;
          });
          if (miss) misses.add(miss);
        }
        for (const m of misses) note('focus-invisible', { sig: m });
        report();
      }
      await context.close();
    }
    if (options.sweep) {
      const sweepContext = await browser.newContext({ viewport: { width: options.sweep.min, height: 900 } });
      try {
        const sweepPage = await sweepContext.newPage();
        const sweepDone = new Set();
        for (const route of routes) {
          try {
            await gotoRoute(sweepPage, new URL(route, options.base).href, 'networkidle');
          } catch (error) {
            failedLoads.push(`sweep ${route}`);
            issues.push({ kind: 'load-failed', sig: route, route, width: `${options.sweep.min}-${options.sweep.max}`, detail: error.message.split('\n')[0].slice(0, 100) });
            continue;
          }
          const final = new URL(sweepPage.url()).pathname;
          if (sweepDone.has(final)) continue;
          sweepDone.add(final);
          if (options.hide.length) await sweepPage.addStyleTag({ content: `${options.hide.join(',')}{display:none!important}` }).catch(() => {});
          if (options.openDetails) await sweepPage.evaluate(openFolds).catch(() => {});
          const overflowWidths = [];
          const offendingSelectors = new Set();
          for (let w = options.sweep.min; w <= options.sweep.max; w += options.sweep.step) {
            await sweepPage.setViewportSize({ width: w, height: 900 });
            await sweepPage.waitForTimeout(50);
            const hit = await sweepPage.evaluate(overflowCheck);
            if (hit) {
              overflowWidths.push(w);
              for (const sel of hit.selectors) if (offendingSelectors.size < 5) offendingSelectors.add(sel);
            }
          }
          if (overflowWidths.length) {
            const ranges = mergeWidthRanges(overflowWidths, options.sweep.step);
            const selectors = [...offendingSelectors];
            issues.push({
              kind: 'sweep-overflow',
              route: final,
              width: ranges.join(', '),
              sig: selectors.join(' ') || 'document',
              detail: ranges.join(', '),
              note: `${overflowWidths.length} width(s) overflowed in ${options.sweep.min}-${options.sweep.max}:${options.sweep.step}px sweep`,
            });
          }
        }
      } finally {
        await sweepContext.close();
      }
    }
    if (options.noscript) {
      const noscriptContext = await browser.newContext({ viewport: { width: widest, height: 900 }, javaScriptEnabled: false });
      try {
        const noscriptPage = await noscriptContext.newPage();
        const noscriptDone = new Set();
        for (const route of routes) {
          try {
            await gotoRoute(noscriptPage, new URL(route, options.base).href, 'networkidle');
          } catch (error) {
            failedLoads.push(`noscript ${route}`);
            issues.push({ kind: 'load-failed', sig: route, route, width: widest, detail: error.message.split('\n')[0].slice(0, 100) });
            continue;
          }
          const final = new URL(noscriptPage.url()).pathname;
          if (noscriptDone.has(final)) continue;
          noscriptDone.add(final);
          if (options.hide.length) await noscriptPage.addStyleTag({ content: `${options.hide.join(',')}{display:none!important}` }).catch(() => {});
          const check = await noscriptPage.evaluate(() => {
            const textLen = (document.body?.innerText ?? '').trim().length;
            const hiddenPrimary = [];
            for (const sel of ['main', 'h1']) {
              for (const el of document.querySelectorAll(sel)) {
                if (el.closest('[data-audit-ignore], [aria-hidden="true"]')) continue;
                const cs = getComputedStyle(el);
                if (cs.display !== 'none' && cs.visibility !== 'hidden' && cs.opacity === '0') {
                  hiddenPrimary.push(sel + [...el.classList].slice(0, 2).map(c => '.' + c).join(''));
                }
              }
            }
            return { textLen, hiddenPrimary };
          });
          if (check.textLen < 40 || check.hiddenPrimary.length) {
            const blankDetail = check.textLen < 40 ? `${check.textLen} chars` : 'opacity: 0';
            const blankNote = check.textLen < 40
              ? `only ${check.textLen} visible character(s) with JavaScript disabled (minimum 40)`
              : `${check.hiddenPrimary.join(', ')} at opacity: 0 with JavaScript disabled`;
            issues.push({
              kind: 'noscript-blank',
              route: final,
              width: widest,
              sig: check.hiddenPrimary[0] || 'body',
              detail: blankDetail,
              note: blankNote,
            });
          }
          const nsOverflow = await noscriptPage.evaluate(overflowCheck);
          if (nsOverflow) {
            issues.push({
              kind: 'noscript-overflow-x',
              route: final,
              width: widest,
              sig: nsOverflow.selectors.slice(0, 3).join(' ') || 'document',
              note: `${nsOverflow.scrollWidth}px > ${nsOverflow.clientWidth}px with JavaScript disabled`,
            });
          }
        }
      } finally {
        await noscriptContext.close();
      }
    }
  } finally { await browser.close(); }
  return { audited, widths, breakpoints, entries: aggregate(issues), notChecked: currentNotChecked() };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try {
    const options = parseArgs(process.argv.slice(2));
    if (!options.help && options.base) options.base = await reachableBase(options.base);
    if (options.help) console.log('Usage: audit:ui -- --base <origin> (--routes /,/contact | --routes-file <file> | --sitemap) [--widths 390,768,1440|auto|auto,320,390,1440] [--sample "^/news/.+=3"] [--hide "#dev-panel"] [--open-details] [--edge 8] [--badge 3] [--max-hover 80] [--tabs 45] [--text-scale root:1.6,root:2,text:1.5,text:2|off] [--contrast] [--sweep [min-max:step]] [--reduced-motion] [--noscript] [--no-blank-check] [--crop 15] [--band <px>] [--out report.json]\n"auto" adds one width on each side of the site\'s own breakpoints to the given (or default) widths. Enlarged-text checks run at the given widths up to 500px; hover, focus, contrast, --reduced-motion and --noscript run at the widest given width. --sweep steps one loaded page per route across a width range (default 320-1440:16) to catch intermediate horizontal overflow. Mark images meant to be cropped with data-audit-crop-ok. --contrast also measures hovered elements. Progress is printed to stderr and --out is rewritten after every route, so an interrupted run keeps its findings; allow about half a minute per route and phone width. Mark deliberate exceptions in markup with data-audit-ignore. Git Bash: MSYS_NO_PATHCONV=1 when a route is "/".');
    else {
      let chosen = options.widths;
      const { audited, widths, breakpoints, entries, notChecked } = await audit(options, {
        widths: ({ widths, breakpoints }) => { chosen = widths; console.error(`Widths: ${widths.join(', ')} (breakpoints ${breakpoints.length ? breakpoints.join(', ') : 'none found'})`); },
        progress: ({ done, total, width, route, findings, issues, audited: sofar, notChecked: partialNotChecked }) => {
          console.error(progressLine(done, total, width, route, findings));
          if (options.out) writeFileSync(options.out, JSON.stringify({ base: options.base, widths: chosen, audited: sofar, partial: true, entries: aggregate(issues), notChecked: partialNotChecked }, null, 1) + '\n');
        },
      });
      if (options.out) writeFileSync(options.out, JSON.stringify({ base: options.base, widths, breakpoints, audited, entries, notChecked }, null, 1) + '\n');
      console.log(formatReport(entries, audited, notChecked));
      if (entries.length) process.exitCode = 2;
    }
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}

