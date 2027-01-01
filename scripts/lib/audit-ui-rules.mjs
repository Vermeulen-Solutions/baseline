// Pure breakpoint, layout, typography, CSS, and reporting rules for scripts/audit-ui.mjs.

export const DEFAULT_WIDTHS = [390, 768, 1440];

export const DEFAULT_TEXT_SCALE = 'root:1.6,root:2,text:1.5,text:2';

export const DEFAULT_SWEEP = '320-1440:16';

// "320-1440:16" -> { min: 320, max: 1440, step: 16 }.
export function parseSweep(value) {
  const raw = String(value ?? '').trim();
  const match = raw.match(/^(\d+)-(\d+):(\d+)$/);
  if (!match) throw Error(`--sweep takes min-max:step (such as ${DEFAULT_SWEEP}); got "${value}"`);
  const min = Number(match[1]), max = Number(match[2]), step = Number(match[3]);
  if (!Number.isInteger(min) || !Number.isInteger(max) || !Number.isInteger(step) || min < 280 || min >= max || max > 3840 || step < 4 || step > 200) {
    throw Error(`--sweep requires 280 <= min < max <= 3840 and 4 <= step <= 200; got "${value}"`);
  }
  return { min, max, step };
}

// Collapses sorted integer widths into contiguous step-aligned range labels (e.g. ["624-656px", "912px"]).
export function mergeWidthRanges(widths, step) {
  const sorted = [...new Set((widths ?? []).filter(Number.isInteger))].sort((a, b) => a - b);
  if (!sorted.length) return [];
  const ranges = [];
  let start = sorted[0], prev = sorted[0];
  for (let i = 1; i < sorted.length; i++) {
    const w = sorted[i];
    if (w - prev === step) prev = w;
    else {
      ranges.push(start === prev ? `${start}px` : `${start}-${prev}px`);
      start = prev = w;
    }
  }
  ranges.push(start === prev ? `${start}px` : `${start}-${prev}px`);
  return ranges;
}

// Animations that remain running under prefers-reduced-motion: reduce (infinite or > 100ms).
export function shouldFlushBeforeReducedMotion(iterations) {
  return iterations !== Infinity && iterations !== 'Infinity';
}

export function findRunningReducedMotion(animations) {
  const out = [];
  for (const a of animations ?? []) {
    if (!a || a.playState !== 'running') continue;
    const isInfinite = a.iterations === Infinity || a.iterations === 'Infinity';
    const dur = Number(a.duration) || 0;
    if (isInfinite || dur > 100) out.push(a);
  }
  return out;
}

// True when an ancestor (between the element and body) horizontally scrolls or clips its children.
export function isClippedByScrollAncestor(ancestors) {
  for (const a of ancestors ?? []) {
    if (!a || a.isRoot) continue;
    const ox = String(a.overflowX ?? 'visible').toLowerCase();
    if ((ox === 'auto' || ox === 'scroll') && a.scrollWidth > a.clientWidth) return true;
    if (ox === 'clip' || ox === 'hidden') return true;
  }
  return false;
}

// True when a box is a native horizontal scroller or an intentional horizontal scrub/marquee strip (>1.5x viewport/client width).
export function isHorizontalStripBox({ overflowX = 'visible', scrollWidth = 0, clientWidth = 0 } = {}) {
  const ox = String(overflowX).toLowerCase();
  if (ox === 'auto' || ox === 'scroll') return true;
  if ((ox === 'clip' || ox === 'hidden') && clientWidth > 0 && scrollWidth > clientWidth * 1.5) return true;
  return false;
}

// "root:1.6,text:2" -> [{ kind: 'root', factor: 1.6 }, { kind: 'text', factor: 2 }]; "off" -> [].
export function parseTextScale(value) {
  if (value === 'off') return [];
  return String(value).split(',').map(part => {
    const [kind, raw] = part.trim().split(':'), factor = Number(raw);
    if (!['root', 'text'].includes(kind) || !Number.isFinite(factor) || factor <= 1 || factor > 4) throw Error(`--text-scale takes "off" or a list such as ${DEFAULT_TEXT_SCALE} (factors above 1, up to 4); got "${part}"`);
    return { kind, factor };
  });
}

/**
 * Container-fitted display wordmarks (.display-fit, [data-display-fit], or container-type: inline-size)
 * already computed at >= 48px (>= 300% of 16px default body text) are geometrically fitted to container
 * width and scale natively with rem under root:1.6 / root:2; exempting them from text:1.5 / text:2 inline
 * pixel multiplication prevents overriding cqi clamps with 96px-192px pixel sizes on 390px viewports.
 */
export function isContainerFittedDisplay({ fontSizePx = 0, inDisplayFit = false, inInlineSizeContainer = false } = {}) {
  if (!Number.isFinite(fontSizePx) || fontSizePx < 48) return false;
  return Boolean(inDisplayFit || inInlineSizeContainer);
}

// Breakpoint edges in the media queries of a page: for each, the first width at which the wider
// layout applies (min-width: 768px and max-width: 767px both give 768). em and rem count as 16px,
// as media queries do. Returns [{ edge, count }] sorted by edge; print-only queries are skipped.
export function parseBreakpoints(mediaTexts) {
  const edges = new Map(), px = (n, unit) => Number(n) * (unit === 'px' ? 1 : 16);
  const add = edge => { if (Number.isFinite(edge) && edge > 200 && edge <= 3840) edges.set(edge, (edges.get(edge) ?? 0) + 1); };
  // width >= v and width > v (and their mirrors) start the wider side at v; <= and < end the narrower one there.
  const edgeOf = (op, v) => op === '>=' || op === '<' ? Math.ceil(v) : Math.floor(v) + 1;
  const flip = { '<': '>', '>': '<', '<=': '>=', '>=': '<=' };
  for (const text of mediaTexts) for (const query of String(text).split(',')) {
    if (/\bprint\b/.test(query) && !/\bnot\s+print\b/.test(query)) continue;
    for (const m of query.matchAll(/(min|max)-width\s*:\s*([\d.]+)(px|r?em)\b/g)) add(edgeOf(m[1] === 'min' ? '>=' : '<=', px(m[2], m[3])));
    for (const m of query.matchAll(/(?<![-\w])width\s*(<=|>=|<|>)\s*([\d.]+)(px|r?em)\b/g)) add(edgeOf(m[1], px(m[2], m[3])));
    for (const m of query.matchAll(/([\d.]+)(px|r?em)\s*(<=|>=|<|>)\s*width(?![-\w])/g)) add(edgeOf(flip[m[3]], px(m[1], m[2])));
  }
  return [...edges].map(([edge, count]) => ({ edge, count })).sort((a, b) => a.edge - b.edge);
}

// The widths for --widths auto: the given widths plus one width on each side of the most used
// breakpoints (at most `max`; edges closer than `merge` px count as one).
export function autoWidths(base, edges, { max = 6, merge = 24 } = {}) {
  const chosen = [];
  for (const { edge } of [...edges].sort((a, b) => b.count - a.count || a.edge - b.edge)) {
    if (chosen.length >= max) break;
    if (!chosen.some(e => Math.abs(e - edge) < merge)) chosen.push(edge);
  }
  const widths = new Set(base);
  for (const edge of chosen) { widths.add(edge - 1); widths.add(edge); }
  return { widths: [...widths].filter(w => w >= 200 && w <= 3840).sort((a, b) => a - b), edges: chosen.sort((a, b) => a - b) };
}

// The offsets, in px, of an image's left and top edges inside its box for a computed
// object-position, where freeX/freeY are the box size minus the displayed image size.
export function objectPosition(value, freeX, freeY) {
  const tokens = String(value).trim().match(/calc\((?:[^()]|\([^()]*\))*\)|\S+/g) ?? [];
  const keyword = { left: ['x', 0], right: ['x', 100], top: ['y', 0], bottom: ['y', 100], center: [null, 50] };
  const length = (t, free) => t.endsWith('%') ? free * parseFloat(t) / 100 : /^-?[\d.]+px$/.test(t) ? parseFloat(t) : free / 2;
  const at = (t, free) => t in keyword ? free * keyword[t][1] / 100 : length(t, free);
  if (tokens.length === 4) {
    // Edge offsets: "right 10px bottom 20%".
    const out = { x: freeX / 2, y: freeY / 2 };
    for (const [k, off] of [[tokens[0], tokens[1]], [tokens[2], tokens[3]]]) {
      const axis = keyword[k]?.[0]; if (!axis) continue;
      const free = axis === 'x' ? freeX : freeY, d = length(off, free);
      out[axis] = k === 'left' || k === 'top' ? d : free - d;
    }
    return [out.x + 0, out.y + 0];
  }
  let [x = 'center', y = 'center'] = tokens;
  if (tokens.length === 1 && keyword[x]?.[0] === 'y') [x, y] = ['center', x];
  else if (keyword[x]?.[0] === 'y' || keyword[y]?.[0] === 'x') [x, y] = [y, x];
  return [at(x, freeX) + 0, at(y, freeY) + 0];
}

// The share (0 to 1) of a photograph that object-fit: cover hides on each side of its box.
export function coverCrop({ naturalWidth, naturalHeight, width, height, position = '50% 50%' }) {
  const scale = Math.max(width / naturalWidth, height / naturalHeight), dw = naturalWidth * scale, dh = naturalHeight * scale;
  const [x, y] = objectPosition(position, width - dw, height - dh);
  const share = (hidden, size) => Math.max(0, Math.min(1, hidden / size));
  return { top: share(-y, dh), right: share(x + dw - width, dw), bottom: share(y + dh - height, dh), left: share(-x, dw) };
}

// A decoration (a ::before/::after box) that reaches outside its host, and the text or controls
// outside the host it touches (within `margin` px). For a drawn outline or border, content inside
// the ring (`inner`) is not touched; a pseudo-element with text has no inner area. `clip` is the box
// its host and ancestors with overflow clipping leave visible: only that part can be drawn, so a
// decoration that a clipping footer cuts off at its edge does not touch the content beyond it.
export function decorationHits({ rect: drawn, inner, host, clip }, obstacles, margin = 4) {
  const rect = clip ? { left: Math.max(drawn.left, clip.left), right: Math.min(drawn.right, clip.right), top: Math.max(drawn.top, clip.top), bottom: Math.min(drawn.bottom, clip.bottom) } : drawn;
  if (rect.right <= rect.left || rect.bottom <= rect.top) return { outside: 0, hits: [] };
  const outside = Math.max(host.left - rect.left, rect.right - host.right, host.top - rect.top, rect.bottom - host.bottom);
  if (outside <= 2) return { outside: Math.max(0, Math.round(outside)), hits: [] };
  const near = (a, b) => a.left < b.right + margin && a.right > b.left - margin && a.top < b.bottom + margin && a.bottom > b.top - margin;
  const inRing = r => inner && r.left >= inner.left + margin && r.right <= inner.right - margin && r.top >= inner.top + margin && r.bottom <= inner.bottom - margin;
  return { outside: Math.round(outside), hits: obstacles.filter(o => near(rect, o.rect) && !inRing(o.rect)) };
}

// Gaps between the content of consecutive page blocks on the same ground, with no rule between
// them. Blocks: [{ sig, top, bottom, ground, edgeTop, edgeBottom, ignored }] in page order, top
// and bottom null for a block without content (measured across, unless its ground differs).
export function emptyBands(blocks, threshold) {
  const out = []; let prev = null;
  for (const block of blocks) {
    if (block.ignored) { prev = null; continue; }
    if (block.top == null) { if (prev && (block.ground !== prev.ground || block.edgeTop || block.edgeBottom)) prev = null; continue; }
    if (prev && prev.ground === block.ground && !prev.edgeBottom && !block.edgeTop) {
      const gap = block.top - prev.bottom;
      const allowed = block.pause ? Math.round(threshold * 1.5) : threshold;
      if (gap > allowed) out.push({ sig: `${prev.sig} → ${block.sig}`, gap: Math.round(gap) });
    }
    prev = block;
  }
  return out;
}

// A same-ground join pays one section step; half a step more allows for the content's own
// leading and margins. Pages without --spacing-section keep the earlier fixed limit.
export const BAND_STEP_FACTOR = 1.5;
export const BAND_FALLBACK_PX = 160;
export function bandThreshold({ band = null, sectionStep = 0 } = {}) {
  if (Number.isFinite(band)) return { limit: band, basis: 'fixed' };
  if (Number.isFinite(sectionStep) && sectionStep > 0) return { limit: Math.round(sectionStep * BAND_STEP_FACTOR), basis: 'section-step', step: Math.round(sectionStep) };
  return { limit: BAND_FALLBACK_PX, basis: 'fallback' };
}

// Spec-compatible CSS identifier escaper for Node unit tests when CSS.escape is unavailable.
export function escapeCssIdent(value) {
  if (typeof globalThis.CSS?.escape === 'function') return globalThis.CSS.escape(value);
  const str = String(value);
  let out = '';
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    if (code === 0) { out += '\uFFFD'; continue; }
    if ((code >= 1 && code <= 0x1f) || code === 0x7f || (i === 0 && code >= 0x30 && code <= 0x39) || (i === 1 && code >= 0x30 && code <= 0x39 && str.charCodeAt(0) === 0x2d)) {
      out += `\\${code.toString(16)} `;
      continue;
    }
    if (i === 0 && str.length === 1 && code === 0x2d) { out += '\\-'; continue; }
    if (code >= 0x80 || code === 0x2d || code === 0x5f || (code >= 0x30 && code <= 0x39) || (code >= 0x41 && code <= 0x5a) || (code >= 0x61 && code <= 0x7a)) {
      out += str[i];
    } else {
      out += `\\${str[i]}`;
    }
  }
  return out;
}

function hasBalancedBrackets(token) {
  let depth = 0, seen = false;
  for (const ch of String(token)) {
    if (ch === '[') { depth++; seen = true; }
    else if (ch === ']') { if (--depth < 0) return false; }
  }
  return seen && depth === 0;
}

// Arbitrary [...] class tokens that do not appear in any compiled stylesheet selector.
// Skips evaluation when selectorTexts is empty so cross-origin sheets never trigger false positives.
export function findDeadArbitraryClasses(usages, selectorTexts, escapeClass = escapeCssIdent) {
  if (!selectorTexts?.length || !usages?.length) return [];
  const joined = selectorTexts.join('\n');
  const seen = new Set();
  const out = [];
  for (const { sig, classes } of usages) {
    for (const token of classes ?? []) {
      if (!hasBalancedBrackets(token) || seen.has(token)) continue;
      const escaped = escapeClass(token);
      if (joined.includes('.' + escaped)) continue;
      seen.add(token);
      out.push({ sig, detail: token, note: 'class uses arbitrary [...] syntax with no matching compiled CSS rule' });
      if (out.length >= 10) return out;
    }
  }
  return out;
}

function parseFontWeightNumber(value) {
  const s = String(value ?? '').trim().toLowerCase();
  if (s === 'normal') return 400;
  if (s === 'bold') return 700;
  const n = Number.parseFloat(s);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
}

// Sibling header nav links on the same horizontal row with differing font-weight values.
export function navWeightMismatch(groups) {
  const out = [];
  for (const group of groups ?? []) {
    const links = (group.links ?? []).filter(l => !l.isButton && !l.isBrand && Number.isFinite(l.top) && Number.isFinite(l.bottom) && parseFontWeightNumber(l.weight) !== null);
    if (links.length < 2) continue;
    // Cluster links into horizontal rows by vertical overlap or center proximity (<= 12px).
    const rows = [];
    for (const link of links) {
      const cy = (link.top + link.bottom) / 2;
      const match = rows.find(row => Math.abs(cy - row.cy) <= 12 || (Math.min(link.bottom, row.bottom) > Math.max(link.top, row.top)));
      if (match) {
        match.links.push(link);
        match.top = Math.min(match.top, link.top);
        match.bottom = Math.max(match.bottom, link.bottom);
        match.cy = (match.top + match.bottom) / 2;
      } else {
        rows.push({ links: [link], top: link.top, bottom: link.bottom, cy });
      }
    }
    const targetRow = rows.filter(r => r.links.length >= 2).sort((a, b) => b.links.length - a.links.length)[0];
    if (!targetRow) continue;
    const weights = [...new Set(targetRow.links.map(l => parseFontWeightNumber(l.weight)))].sort((a, b) => a - b);
    if (weights.length > 1) {
      out.push({
        sig: group.sig,
        detail: weights.join(' vs '),
        note: 'mixed font-weight across sibling header nav links causes horizontal layout shift on active state',
      });
    }
  }
  return out;
}

// Horizontal flex controls/alerts whose inline children exceed the allowed vertical center spread.
export function controlMisalignment(controls, maxSpread = 2.2) {
  const out = [];
  for (const c of controls ?? []) {
    const children = (c.children ?? []).filter(k => Number.isFinite(k.left) && Number.isFinite(k.right) && Number.isFinite(k.top) && Number.isFinite(k.bottom));
    if (children.length < 2) continue;
    const hCenters = children.map(k => (k.left + k.right) / 2);
    if (Math.max(...hCenters) - Math.min(...hCenters) <= 2) continue;
    // Skip column/wrapped stacks where two items overlap horizontally yet sit one above the other.
    let stacked = false;
    for (let i = 0; i < children.length && !stacked; i++) {
      for (let j = i + 1; j < children.length; j++) {
        const a = children[i], b = children[j];
        const xOverlap = Math.min(a.right, b.right) > Math.max(a.left, b.left) + 1;
        if (xOverlap && (a.top >= b.bottom - 1 || b.top >= a.bottom - 1)) { stacked = true; break; }
      }
    }
    if (stacked) continue;
    const vCenters = children.map(k => (k.top + k.bottom) / 2);
    const spread = Math.max(...vCenters) - Math.min(...vCenters);
    if (spread > maxSpread) {
      out.push({
        sig: c.sig,
        text: c.text,
        detail: c.role,
        note: `vertical center spread ${spread.toFixed(1)}px (limit ${maxSpread}px)`,
      });
    }
  }
  return out;
}

// Collapsed containers that still expose focusable descendants in the tab order.
export function collapsedFocusLeaks(panels) {
  const out = [];
  for (const panel of panels ?? []) {
    if (!panel.leaked?.length) continue;
    out.push({
      sig: panel.sig,
      detail: panel.reason,
      note: `${panel.leaked.length} tabbable descendant(s) reachable while collapsed (${panel.leaked.slice(0, 2).map(l => l.sig).join(', ')})`,
    });
  }
  return out;
}

export function parseSitemap(xml) {
  const locs = [...String(xml).matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map(m => m[1]);
  const isIndex = /<sitemapindex[\s>]/.test(xml);
  return { isIndex, locs: locs.map(loc => { try { const u = new URL(loc); return isIndex ? u.pathname + u.search : u.pathname; } catch { return loc; } }) };
}

// Keeps every route that matches no sample pattern, and the first `keep` routes of each pattern
// (one template = one sample; for example news articles).
export function sampleRoutes(routes, samples = []) {
  const unique = [...new Set(routes)];
  const kept = unique.filter(r => !samples.some(s => s.pattern.test(r)));
  for (const s of samples) kept.push(...unique.filter(r => s.pattern.test(r) && !samples.some(o => o !== s && samples.indexOf(o) < samples.indexOf(s) && o.pattern.test(r))).slice(0, s.keep));
  return kept;
}

// One entry per distinct problem, with every route/width it appears on.
export function aggregate(issues) {
  const map = new Map();
  for (const issue of issues) {
    const key = [issue.kind, issue.sig, issue.detail ?? ''].join('|');
    const entry = map.get(key) ?? { ...issue, key, where: [] };
    entry.where.push(`${issue.width} ${issue.route}`);
    map.set(key, entry);
  }
  return [...map.values()];
}

export function buildNotChecked(stats = {}) {
  const out = [];
  const push = (check, reason, count, selectors) => {
    const item = { check, reason };
    if (count !== undefined && count > 0) item.count = count;
    if (selectors?.length) item.selectors = selectors.slice(0, 5);
    out.push(item);
  };
  if (stats.sampledOutRoutes?.length) push('routes-sampled-out', 'route(s) skipped by --sample', stats.sampledOutRoutes.length, stats.sampledOutRoutes);
  if (stats.failedLoads?.length) push('routes-load-failed', 'route/width combinations skipped because navigation failed', stats.failedLoads.length, stats.failedLoads);
  if (stats.redirectedDupes?.length) push('routes-redirected-duplicate', 'route skipped because it redirected to an already-audited path at the same width', stats.redirectedDupes.length, stats.redirectedDupes);
  if (stats.hasLargeWidth === false) push('empty-band', 'only runs at widths >= 1024px (no audited width >= 1024)');
  if (stats.textScaleCount === 0) push('large-text', '--text-scale off');
  else if (stats.hasPhoneWidth === false) push('large-text', 'only runs at given phone widths <= 500px (none audited)');
  if (stats.nonWidestWidths?.length) push('hover-focus-contrast-widths', `hover, focus, contrast, and dead-arbitrary-class only run at widest width (${stats.widest}px), skipped on narrower/auto width(s)`, stats.nonWidestWidths.length);
  if (!stats.contrast) {
    push('low-contrast', '--contrast not enabled');
    push('hover-low-contrast', '--contrast not enabled');
  } else {
    const skip = stats.contrastSkipped ?? {};
    if (skip.gradient?.count) push('low-contrast', 'text sits over a gradient', skip.gradient.count, skip.gradient.selectors);
    if (skip.backgroundImage?.count) push('low-contrast', 'text sits over a background image', skip.backgroundImage.count, skip.backgroundImage.selectors);
    if (skip.video?.count) push('low-contrast', 'text sits over a video', skip.video.count, skip.video.selectors);
    if (skip.media?.count) push('low-contrast', 'text sits over a canvas or media underlay', skip.media.count, skip.media.selectors);
    if (stats.maxHover === 0) push('hover-low-contrast', '--max-hover 0 (hover checks skipped)');
    else {
      const hskip = stats.hoverContrastSkipped ?? {};
      if (stats.hoverTruncated > 0) push('hover-low-contrast', `hover targets beyond --max-hover ${stats.maxHover} skipped`, stats.hoverTruncated);
      if (hskip.gradient?.count) push('hover-low-contrast', 'hovered text sits over a gradient', hskip.gradient.count, hskip.gradient.selectors);
      if (hskip.backgroundImage?.count) push('hover-low-contrast', 'hovered text sits over a background image', hskip.backgroundImage.count, hskip.backgroundImage.selectors);
      if (hskip.video?.count) push('hover-low-contrast', 'hovered text sits over a video', hskip.video.count, hskip.video.selectors);
      if (hskip.media?.count) push('hover-low-contrast', 'hovered text sits over a canvas or media underlay', hskip.media.count, hskip.media.selectors);
    }
  }
  if (stats.maxHover === 0) push('edge-on-hover', '--max-hover 0');
  else {
    if (stats.hoverTruncated > 0) push('edge-on-hover', `hover targets beyond --max-hover ${stats.maxHover} skipped`, stats.hoverTruncated);
    if (stats.hoverFailed?.count) push('edge-on-hover', 'hover target could not be hovered or timed out', stats.hoverFailed.count, stats.hoverFailed.selectors);
  }
  if (stats.tabs === 0) push('focus-invisible', '--tabs 0');
  if (!stats.openDetails && stats.closedDetails?.count) push('closed-details', 'content inside closed <details> folds not laid out (pass --open-details to open)', stats.closedDetails.count, stats.closedDetails.selectors);
  if (stats.deadArbitraryNoSelectors?.count) push('dead-arbitrary-class', 'no readable stylesheet rules (cross-origin stylesheets skipped)', stats.deadArbitraryNoSelectors.count, stats.deadArbitraryNoSelectors.selectors);
  if (stats.sweep === false) push('sweep-overflow', '--sweep not enabled');
  if (stats.reducedMotion === false) push('reduced-motion-running', '--reduced-motion not enabled');
  if (stats.noscript === false) push('noscript', '--noscript not enabled');
  if (stats.hide?.length) push('hidden-elements', 'elements matched by --hide were hidden during audit', stats.hide.length, stats.hide);
  return out;
}

export function formatReport(entries, audited, notChecked = []) {
  const lines = [`UI audit: ${audited} route/width combinations, ${entries.length} distinct issue(s).`];
  const byKind = Object.groupBy ? Object.groupBy(entries, e => e.kind) : entries.reduce((a, e) => ((a[e.kind] ??= []).push(e), a), {});
  for (const [kind, list] of Object.entries(byKind)) {
    lines.push('', `== ${kind}: ${list.length}`);
    for (const e of list) lines.push(`  ${e.sig}${e.gap !== undefined ? ` (text ${e.gap}px from edge: L${e.left} R${e.right} T${e.top})` : ''}${e.text ? ` "${e.text}"` : ''}${e.detail ? ' ' + e.detail : ''}${e.note ? ` [${e.note}]` : ''} — ${e.where.length}×: ${e.where.slice(0, 3).join(', ')}`);
  }
  if (notChecked.length) {
    lines.push('', `== Not checked: ${notChecked.length}`);
    for (const item of notChecked) {
      const count = item.count !== undefined ? ` (${item.count})` : '';
      const selectors = item.selectors?.length ? ` [${item.selectors.join(', ')}]` : '';
      lines.push(`  ${item.check}: ${item.reason}${count}${selectors}`);
    }
  }
  return lines.join('\n');
}

// Splits a selector list at top-level commas, so ":is(.a, .b):hover" stays one selector.
export function splitSelectors(text) {
  const out = []; let depth = 0, quote = '', start = 0; const str = String(text);
  for (let i = 0; i < str.length; i++) {
    const c = str[i];
    if (quote) { if (c === '\\') i++; else if (c === quote) quote = ''; continue; }
    if (c === '"' || c === "'") quote = c;
    else if (c === '(' || c === '[') depth++;
    else if (c === ')' || c === ']') depth--;
    else if (c === ',' && depth === 0) { out.push(str.slice(start, i).trim()); start = i + 1; }
  }
  out.push(str.slice(start).trim());
  return out.filter(Boolean);
}

// The elements to hover for the :hover rules of a page. For ".card:hover .title" that is ".card";
// when the part before ":hover" is not a complete selector (":is(.a:hover, .b) span"), the whole
// selector with ":hover" removed is used instead.
export function hoverBases(selectorTexts) {
  const bases = new Set();
  for (const text of selectorTexts) for (const selector of splitSelectors(text)) {
    if (!selector.includes(':hover')) continue;
    const prefix = selector.slice(0, selector.indexOf(':hover')).trim().replace(/\s*[>+~]\s*$/, '');
    const balanced = (prefix.match(/\(/g) || []).length === (prefix.match(/\)/g) || []).length;
    const base = prefix && balanced && !/[(:]$/.test(prefix) ? prefix : selector.replaceAll(':hover', '').trim();
    if (base && !/:(?:not|is|where|has)\(\s*\)/.test(base)) bases.add(base);
  }
  return [...bases];
}

// Rows occupied by a set of boxes: a box starts a new row when it begins at or below the bottom
// of the current one (4px tolerance), so controls of different heights on one line count once.
export function countRows(boxes) {
  let rows = 0, bottom = -Infinity;
  for (const box of [...boxes].sort((a, b) => a.top - b.top)) {
    if (box.top >= bottom - 4) { rows++; bottom = box.bottom; } else bottom = Math.max(bottom, box.bottom);
  }
  return rows;
}

export const progressLine = (done, total, width, route, findings) => `[${done}/${total}] ${width} ${route}: ${findings} finding${findings === 1 ? '' : 's'}`;

// True when a sticky/fixed bar covers a large share of the viewport (>= 39% height, >= 74% width)
// and overlaps the center point of a visible or focused interactive control.
export function coversActionControl(bar, control) {
  if (!bar || !control) return false;
  const vw = bar.viewportWidth ?? 0;
  const vh = bar.viewportHeight ?? 0;
  if (vw <= 0 || vh <= 0) return false;
  const depth = Math.min(vh, bar.bottom) - Math.max(0, bar.top);
  const span = Math.min(vw, bar.right) - Math.max(0, bar.left);
  if (depth < vh * 0.39 || span < vw * 0.74) return false;
  const left = Math.max(0, control.left);
  const right = Math.min(vw, control.right);
  const top = Math.max(0, control.top);
  const bottom = Math.min(vh, control.bottom);
  if (right - left < 12 || bottom - top < 12) return false;
  const cx = (left + right) / 2;
  const cy = (top + bottom) / 2;
  return cx >= bar.left && cx <= bar.right && cy >= bar.top && cy <= bar.bottom;
}

// True when a formatted numeric token (4+ characters) wraps onto more than one visual line.
export function hasWrappedNumberRects(rects) {
  const visible = (rects ?? []).filter((r) => r && r.width > 0 && r.height > 0);
  if (visible.length < 2) return false;
  const first = visible[0];
  return visible.some((r) => r.top > first.top + first.height * 0.6);
}

// True when a Latin word inside a heading breaks onto multiple vertically separated lines.
export function hasMidWordBreakRects(rects) {
  const visible = (rects ?? []).filter((r) => r && r.width > 1 && r.height > 0);
  if (visible.length < 2) return false;
  for (let i = 1; i < visible.length; i++) {
    if (visible[i].top <= visible[i - 1].top + visible[i - 1].height * 0.6) return false;
  }
  return true;
}

// Distance in pixels that a cover-fitted image's cropped focal point shifted between two frames
// while keeping the same rendered box size; returns 0 when resized or within tolerance (3px).
export function cropJumpDistance(before, after, threshold = 3) {
  if (!before || !after) return 0;
  if (Math.abs(before.w - after.w) > 0.5 || Math.abs(before.h - after.h) > 0.5) return 0;
  const dist = Math.hypot(after.x - before.x, after.y - before.y);
  return dist > threshold ? Number(dist.toFixed(1)) : 0;
}

// Pure DOM table-contract checks for pages containing <table> or [role="grid"].
export function tableProbeIssues(tables) {
  const out = [];
  for (const table of tables ?? []) {
    if (!table) continue;
    const stickyParts = table.stickyParts ?? [];
    if (stickyParts.length && table.borderCollapse === 'collapse') {
      out.push({
        kind: 'table-sticky-collapse',
        sig: table.sig,
        detail: 'border-collapse: collapse',
        note: 'use border-collapse: separate; border-spacing: 0 so sticky headers and borders stay attached',
      });
    }
    for (const part of stickyParts) {
      const reasons = [];
      if (Number.isFinite(part.bgAlpha) && part.bgAlpha < 0.95) reasons.push(`background alpha ${part.bgAlpha.toFixed(2)}`);
      const z = String(part.zIndex ?? 'auto').trim();
      if (z === 'auto' || (Number.isFinite(Number(z)) && Number(z) <= 0)) reasons.push(`z-index: ${z}`);
      if (reasons.length) {
        out.push({
          kind: 'table-sticky-transparent',
          sig: `${table.sig} ${part.sig}`,
          detail: reasons.join(', '),
          note: 'give sticky table headers and pinned cells an opaque surface background and a positive z-index',
        });
      }
    }
    if (table.role === 'grid' && table.grid) {
      const { hasTabindex, hasActiveDescendant, hasRovingCell } = table.grid;
      if (!hasTabindex && !hasActiveDescendant && !hasRovingCell) {
        out.push({
          kind: 'table-grid-no-keyboard',
          sig: table.sig,
          detail: 'role="grid" without keyboard signal',
          note: 'add roving tabindex or aria-activedescendant arrow navigation, or use a plain <table>',
        });
      }
    }
    for (const col of table.numericCols ?? []) {
      if (!col || col.count < 2) continue;
      const missing = [];
      if (col.alignedCount < col.count) missing.push(`${col.count - col.alignedCount}/${col.count} not end-aligned`);
      if (col.tabularCount < col.count) missing.push(`${col.count - col.tabularCount}/${col.count} missing tabular-nums`);
      if (missing.length) {
        out.push({
          kind: 'table-numeric-unaligned',
          sig: `${table.sig} col ${col.colIndex + 1}${col.header ? ` "${col.header}"` : ''}`,
          detail: missing.join(', '),
          note: 'set text-align: end and font-variant-numeric: tabular-nums on numeric columns',
        });
      }
    }
    for (const action of table.hiddenActions ?? []) {
      if (!action.hasFocusWithinRule || !action.visibleOnCoarse) {
        const gaps = [];
        if (!action.hasFocusWithinRule) gaps.push('no :focus-within reveal');
        if (!action.visibleOnCoarse) gaps.push('not visible on touch/coarse input');
        out.push({
          kind: 'table-hover-only-action',
          sig: `${table.sig} ${action.sig}`,
          detail: gaps.join(', '),
          note: 'hide row actions only inside @media (hover: hover) and (pointer: fine) and reveal on :focus-within',
        });
      }
    }
  }
  return out;
}

// Evaluates WCAG 2 contrast of `ink` ([r,g,b,a]) against sampled <canvas> RGBA patches ([r,g,b,a]
// with r,g,b in 0..255 and a in 0..1), compositing underGround -> canvasCssBg -> (patch * canvasOpacity)
// -> fgLayers (bottom-to-top) -> ink. Returns { skipped: true } when any patch is non-opaque and
// underGround is unknown (null); otherwise returns { skipped: false, ratio } at the 10th-percentile
// worst patch across the text footprint so partial low-contrast bands are caught without 1px grain spikes.
export function evaluateCanvasPatchContrast({
  patches,
  ink,
  fgLayers = [],
  canvasCssBg = [0, 0, 0, 0],
  canvasOpacity = 1,
  underGround = [255, 255, 255, 1],
} = {}) {
  if (!Array.isArray(patches) || !patches.length || !Array.isArray(ink)) return { skipped: true };
  const op = Number.isFinite(canvasOpacity) ? Math.min(1, Math.max(0, canvasOpacity)) : 1;
  const over = (top, under) => [
    top[0] * top[3] + under[0] * (1 - top[3]),
    top[1] * top[3] + under[1] * (1 - top[3]),
    top[2] * top[3] + under[2] * (1 - top[3]),
    1,
  ];
  const lum = ([r, g, b]) => {
    const f = (v) => {
      const n = v / 255;
      return n <= 0.03928 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const bgAlpha = Array.isArray(canvasCssBg) && Number.isFinite(canvasCssBg[3]) ? canvasCssBg[3] : 0;
  const cssBgOpaque = bgAlpha * op >= 0.999;
  const ratios = [];
  for (const patch of patches) {
    if (!Array.isArray(patch) || patch.length < 4) return { skipped: true };
    const effAlpha = Math.min(1, Math.max(0, patch[3] * op));
    let ground;
    if (effAlpha >= 0.999) {
      ground = [patch[0], patch[1], patch[2], 1];
    } else if (cssBgOpaque) {
      const base = [canvasCssBg[0], canvasCssBg[1], canvasCssBg[2], 1];
      ground = over([patch[0], patch[1], patch[2], effAlpha], base);
    } else {
      if (!Array.isArray(underGround)) return { skipped: true };
      let base = [underGround[0], underGround[1], underGround[2], 1];
      if (bgAlpha > 0 && op > 0) {
        base = over([canvasCssBg[0], canvasCssBg[1], canvasCssBg[2], Math.min(1, bgAlpha * op)], base);
      }
      ground = over([patch[0], patch[1], patch[2], effAlpha], base);
    }
    for (const layer of fgLayers) {
      if (Array.isArray(layer) && layer[3] > 0) ground = over(layer, ground);
    }
    const fg = over(ink, ground);
    const l1 = lum(fg), l2 = lum(ground);
    const hi = l1 > l2 ? l1 : l2, lo = l1 > l2 ? l2 : l1;
    ratios.push((hi + 0.05) / (lo + 0.05));
  }
  ratios.sort((a, b) => a - b);
  const idx = Math.min(ratios.length - 1, Math.floor(ratios.length * 0.1));
  return { skipped: false, ratio: ratios[idx], minRatio: ratios[0], maxRatio: ratios[ratios.length - 1] };
}

// Evaluates WCAG 2 contrast across one or more timeline phases (`patchSets`: array of patch arrays).
// Returns the lowest (worst-case) 10th-percentile ratio across all sampled phases so time-varying
// shaders that pass at t=0 cannot hide bright low-contrast flashes at non-zero phases.
export function evaluateCanvasPhaseContrast({
  patchSets,
  ink,
  fgLayers = [],
  canvasCssBg = [0, 0, 0, 0],
  canvasOpacity = 1,
  underGround = [255, 255, 255, 1],
} = {}) {
  if (!Array.isArray(patchSets) || !patchSets.length) return { skipped: true };
  let worst = null;
  let worstPhase = 0;
  for (let i = 0; i < patchSets.length; i++) {
    const res = evaluateCanvasPatchContrast({
      patches: patchSets[i],
      ink,
      fgLayers,
      canvasCssBg,
      canvasOpacity,
      underGround,
    });
    if (res.skipped) return { skipped: true };
    if (!worst || res.ratio < worst.ratio) {
      worst = res;
      worstPhase = i;
    }
  }
  return worst ? { ...worst, worstPhase, phases: patchSets.length } : { skipped: true };
}

