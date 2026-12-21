#!/usr/bin/env node
// Validate declarative 2:1 isometric specs and render self-contained SVGs with
// deterministic SHA-256 IDs so multiple inline SVGs never collide on one page.
// Zero dependencies. Works standalone on Windows, macOS, and Linux.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { CANVAS_HEIGHT, CANVAS_WIDTH, expandParts } from './iso-shapes.mjs';

const W = CANVAS_WIDTH;
const H = CANVAS_HEIGHT;
const ARITY = { M: 2, L: 2, C: 6, Q: 4, Z: 0 };
const MAX_PATHS = 48;

export const TONE = { highlight: 1, primary: 0.6, secondary: 0.3 };
export const MOTION = { guides: 0.45, ink: 1.5, erase: 0.42 };

const toneOf = (p) => (p.tone === 'secondary' ? 'secondary' : p.occludes ? 'highlight' : p.tone);
const escapeXml = (str) => String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const DIGIT_FONT = {
  0: ['111', '101', '101', '101', '111'],
  1: ['010', '110', '010', '010', '111'],
  2: ['111', '001', '111', '100', '111'],
  3: ['111', '001', '011', '001', '111'],
  4: ['101', '101', '111', '001', '001'],
  5: ['111', '100', '111', '001', '111'],
  6: ['111', '100', '111', '101', '111'],
  7: ['111', '001', '010', '010', '010'],
  8: ['111', '101', '111', '101', '111'],
  9: ['111', '101', '111', '001', '111'],
  ' ': ['000', '000', '000', '000', '000'],
};
const MATRIX_MODES = ['twinkle', 'wave', 'digits'];

export function hashIllustrationId(ill, extra = '') {
  const payload = JSON.stringify({ subject: ill?.subject ?? '', paths: ill?.paths ?? [], extra });
  return `iso-${createHash('sha256').update(payload).digest('hex').slice(0, 8)}`;
}

function pathError(d) {
  if (typeof d !== 'string' || d.length < 3 || d.length > 2400) return 'd must be a string of 3-2400 characters';
  if (!/^M[MLCQZ0-9.,\s+-]+$/.test(d)) return 'use only absolute M, L, C, Q, Z, starting with M';
  for (const [, cmd, raw] of d.matchAll(/([MLCQZ])([^MLCQZ]*)/g)) {
    if (/^\s*,|,\s*,|,\s*$/.test(raw)) return `stray comma after ${cmd}`;
    const nums = raw.match(/[+-]?(?:\d*\.)?\d+/g) ?? [];
    if (raw.replace(/[+-]?(?:\d*\.)?\d+/g, '').replace(/[\s,]/g, '')) return `unreadable numbers after ${cmd}`;
    const n = ARITY[cmd];
    if (n === 0 ? nums.length : !nums.length || nums.length % n) {
      return `${cmd} takes ${n || 'no'} numbers per segment, got ${nums.length}`;
    }
    const out = nums.find((v, i) => Number(v) < 0 || Number(v) > (i % 2 ? H : W));
    if (out !== undefined) return `coordinate ${out} is outside the ${W}x${H} canvas`;
  }
  return null;
}

function matrixGrid(m) {
  if (m.mode !== 'digits') return { cols: m.cols, rows: m.rows };
  return { cols: m.digits[0].length * 4 - 1, rows: 5 };
}

function matrixBounds(m) {
  const { cols, rows } = matrixGrid(m);
  const pitch = m.pitch ?? 6;
  const r = m.r ?? 1.3;
  const [a, b, c, d, e, f] = m.affine ?? [1, 0, 0, 1, 0, 0];
  const xs = [m.x - r, m.x + (cols - 1) * pitch + r];
  const ys = [m.y - r, m.y + (rows - 1) * pitch + r];
  const pts = xs.flatMap((x) => ys.map((y) => [a * x + c * y + e, b * x + d * y + f]));
  return [
    Math.min(...pts.map((p) => p[0])),
    Math.min(...pts.map((p) => p[1])),
    Math.max(...pts.map((p) => p[0])),
    Math.max(...pts.map((p) => p[1])),
  ];
}

function matrixError(m) {
  if (!MATRIX_MODES.includes(m.mode)) return `matrix.mode must be ${MATRIX_MODES.join(', ')}`;
  if (m.mode === 'digits') {
    if (!Array.isArray(m.digits) || m.digits.length < 1 || m.digits.length > 12) {
      return 'matrix.digits: 1-12 frames';
    }
    const len = m.digits[0]?.length;
    if (!len || len > 4 || m.digits.some((f) => typeof f !== 'string' || f.length !== len || [...f].some((ch) => !(ch in DIGIT_FONT)))) {
      return 'matrix.digits: equal-length frames (1-4 chars), digits and spaces only';
    }
  } else if (![m.cols, m.rows].every((v) => Number.isInteger(v) && v >= 2 && v <= 12)) {
    return 'matrix.cols and rows: whole numbers 2-12';
  }
  const pitch = m.pitch ?? 6;
  const r = m.r ?? 1.3;
  if (!(pitch >= 3 && pitch <= 12)) return 'matrix.pitch: 3-12';
  if (!(r >= 0.6 && r <= pitch / 2)) return 'matrix.r: 0.6 to half the pitch';
  if (m.affine !== undefined && !(Array.isArray(m.affine) && m.affine.length === 6 && m.affine.every(Number.isFinite))) {
    return 'matrix.affine: six finite numbers';
  }
  const [bx0, by0, bx1, by1] = matrixBounds(m);
  if (!(bx0 >= 0 && by0 >= 0 && bx1 <= W && by1 <= H)) return 'matrix falls outside the canvas';
  if (m.speed !== undefined && !(m.speed >= 0.25 && m.speed <= 4)) return 'matrix.speed: 0.25-4';
  return null;
}

export function validateIllustration(ill) {
  const errors = [];
  if (!ill || typeof ill !== 'object') return ['spec must be an object'];
  if (typeof ill.subject !== 'string' || !ill.subject.trim() || ill.subject.length > 160) {
    errors.push('subject: 1-160 characters');
  }
  if (!Array.isArray(ill.paths) || ill.paths.length < 2 || ill.paths.length > MAX_PATHS) {
    return [...errors, `paths: 2-${MAX_PATHS} entries`];
  }
  ill.paths.forEach((p, i) => {
    if (p?.matrix) {
      const err = matrixError(p.matrix);
      if (err) errors.push(`paths[${i}]: ${err}`);
      return;
    }
    const err = pathError(p?.d);
    if (err) errors.push(`paths[${i}]: ${err}`);
    if (!(p?.tone in TONE)) errors.push(`paths[${i}]: tone must be highlight, primary, or secondary`);
    if (p?.occludes !== undefined && typeof p.occludes !== 'boolean') {
      errors.push(`paths[${i}]: occludes must be a boolean`);
    }
    if (p?.occludes && !err && !p.d.split(/(?=M)/).filter(Boolean).every((s) => s.trimEnd().endsWith('Z'))) {
      errors.push(`paths[${i}]: an occluding silhouette must close every subpath with Z`);
    }
  });
  return errors;
}

function deterministicRng(seed) {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

function renderMatrix(m, id, seed, animate) {
  const { cols, rows } = matrixGrid(m);
  const pitch = m.pitch ?? 6;
  const r = m.r ?? 1.3;
  const speed = m.speed ?? 1;
  const rand = deterministicRng(seed);
  const f = (v) => +v.toFixed(2);
  const dot = (c, row, style) =>
    `<circle cx="${f(m.x + c * pitch)}" cy="${f(m.y + row * pitch)}" r="${r}"${style ? ` style="${style}"` : ''}/>`;
  let css = '';
  let dots = '';

  if (m.mode === 'twinkle') {
    if (animate) {
      css = `@media (prefers-reduced-motion: no-preference){@keyframes ${id}tw{0%,100%{opacity:var(--b)}50%{opacity:var(--p)}}}`;
    }
    for (let row = 0; row < rows; row++) {
      for (let c = 0; c < cols; c++) {
        const base = f(0.18 + rand() * 0.28);
        const peak = f(rand() < 0.35 ? 0.85 + rand() * 0.15 : base + 0.15);
        const period = f((1.6 + rand() * 2.2) / speed);
        const animStyle = animate ? `;animation:${id}tw ${period}s ${f(-rand() * period)}s infinite ease-in-out` : '';
        dots += dot(c, row, `--b:${base};--p:${peak};opacity:${base}${animStyle}`);
      }
    }
  } else if (m.mode === 'wave') {
    const period = f(2.4 / speed);
    const step = period / (cols + rows);
    if (animate) {
      css = `@media (prefers-reduced-motion: no-preference){@keyframes ${id}wv{0%,100%{opacity:.16}18%{opacity:1}40%{opacity:.16}}}`;
    }
    for (let row = 0; row < rows; row++) {
      for (let c = 0; c < cols; c++) {
        const animStyle = animate ? `;animation:${id}wv ${period}s ${f((c + row) * step - period)}s infinite ease-in-out` : '';
        dots += dot(c, row, `opacity:.18${animStyle}`);
      }
    }
  } else {
    const frames = m.digits.length;
    const slot = 0.9 / speed;
    const period = f(frames * slot);
    const on = f(100 / frames);
    const fade = f(Math.min(4, on / 4));
    if (animate && frames > 1) {
      css = `@media (prefers-reduced-motion: no-preference){@keyframes ${id}dg{0%,${f(on - fade)}%{opacity:1}${on}%,100%{opacity:0}}}`;
    }
    for (let row = 0; row < rows; row++) {
      for (let c = 0; c < cols; c++) dots += dot(c, row, 'opacity:.14');
    }
    m.digits.forEach((frame, i) => {
      let lit = '';
      [...frame].forEach((ch, k) => {
        DIGIT_FONT[ch].forEach((rowStr, row) => {
          [...rowStr].forEach((bit, c) => {
            if (bit === '1') lit += dot(k * 4 + c, row);
          });
        });
      });
      const animStyle = animate && frames > 1 ? `;animation:${id}dg ${period}s ${f(i * slot - period)}s infinite steps(1,end)` : '';
      dots += `<g style="opacity:${i ? 0 : 1}${animStyle}">${lit}</g>`;
    });
  }

  return {
    css,
    svg: `<g class="${id}m" fill="currentColor" stroke="none"${m.affine ? ` transform="matrix(${m.affine.join(' ')})"` : ''}>${dots}</g>`,
  };
}

function matrixBoxPath(m) {
  const [x0, y0, x1, y1] = matrixBounds(m).map((v) => +v.toFixed(2));
  return `M${x0} ${y0}L${x1} ${y0}L${x1} ${y1}L${x0} ${y1}Z`;
}

function computeViewBox(paths) {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  const add = (x, y) => {
    if (x < x0) x0 = x;
    if (y < y0) y0 = y;
    if (x > x1) x1 = x;
    if (y > y1) y1 = y;
  };
  for (const p of paths) {
    const d = p.matrix ? matrixBoxPath(p.matrix) : p.d;
    let cx = 0;
    let cy = 0;
    let sx = 0;
    let sy = 0;
    for (const [, cmd, raw] of d.matchAll(/([MLCQZ])([^MLCQZ]*)/g)) {
      const n = (raw.match(/[+-]?(?:\d*\.)?\d+/g) ?? []).map(Number);
      if (cmd === 'Z') {
        cx = sx;
        cy = sy;
        continue;
      }
      for (let i = 0; i < n.length; i += ARITY[cmd]) {
        const s = n.slice(i, i + ARITY[cmd]);
        if (cmd === 'M' || cmd === 'L') {
          [cx, cy] = s;
          add(cx, cy);
          if (cmd === 'M' && i === 0) [sx, sy] = s;
          continue;
        }
        for (let t = 0; t <= 1; t += 1 / 24) {
          const u = 1 - t;
          if (cmd === 'C') {
            add(
              u ** 3 * cx + 3 * u * u * t * s[0] + 3 * u * t * t * s[2] + t ** 3 * s[4],
              u ** 3 * cy + 3 * u * u * t * s[1] + 3 * u * t * t * s[3] + t ** 3 * s[5],
            );
          } else {
            add(
              u * u * cx + 2 * u * t * s[0] + t * t * s[2],
              u * u * cy + 2 * u * t * s[1] + t * t * s[3],
            );
          }
        }
        [cx, cy] = s.slice(-2);
        add(cx, cy);
      }
    }
  }
  const pad = Math.max(x1 - x0, y1 - y0) / 80;
  return [x0 - pad, y0 - pad, x1 - x0 + pad * 2, y1 - y0 + pad * 2].map((v) => +v.toFixed(2));
}

function pathSegments(d) {
  const out = [];
  let cur = [0, 0];
  let start = [0, 0];
  for (const [, cmd, raw] of d.matchAll(/([MLCQZ])([^MLCQZ]*)/g)) {
    const v = (raw.match(/[+-]?(?:\d*\.)?\d+/g) ?? []).map(Number);
    const pts = [];
    for (let i = 0; i < v.length; i += 2) pts.push([v[i], v[i + 1]]);
    if (cmd === 'M') {
      cur = start = pts[0];
      for (const q of pts.slice(1)) {
        out.push([cur, q]);
        cur = q;
      }
    } else if (cmd === 'Z') {
      out.push([cur, start]);
      cur = start;
    } else {
      const stride = cmd === 'L' ? 1 : cmd === 'Q' ? 2 : 3;
      for (let i = 0; i < pts.length; i += stride) {
        out.push([cur, ...pts.slice(i, i + stride)]);
        cur = pts[i + stride - 1];
      }
    }
  }
  return out;
}

function curveLength(seg) {
  if (seg.length === 2) return Math.hypot(seg[1][0] - seg[0][0], seg[1][1] - seg[0][1]);
  let len = 0;
  let prev = seg[0];
  for (let i = 1; i <= 16; i++) {
    const t = i / 16;
    const u = 1 - t;
    const p = seg.length === 3
      ? [0, 1].map((k) => u * u * seg[0][k] + 2 * u * t * seg[1][k] + t * t * seg[2][k])
      : [0, 1].map((k) => u ** 3 * seg[0][k] + 3 * u * u * t * seg[1][k] + 3 * u * t * t * seg[2][k] + t ** 3 * seg[3][k]);
    len += Math.hypot(p[0] - prev[0], p[1] - prev[1]);
    prev = p;
  }
  return len;
}

function extractGuideLines(paths, size) {
  const lines = [];
  const ext = size * 0.09;
  for (const p of paths) {
    for (const seg of pathSegments(p.d)) {
      if (seg.length !== 2) continue;
      const [q0, q1] = seg;
      const dx = q1[0] - q0[0];
      const dy = q1[1] - q0[1];
      const len = Math.hypot(dx, dy);
      if (len < size * 0.12) continue;
      const u = [dx / len, dy / len];
      const off = -q0[0] * u[1] + q0[1] * u[0];
      const t0 = q0[0] * u[0] + q0[1] * u[1];
      const t1 = t0 + len;
      const existing = lines.find((l) => (
        Math.abs(l.u[0] * u[1] - l.u[1] * u[0]) < 0.01
        && Math.abs(l.off - off * (l.u[0] * u[0] + l.u[1] * u[1])) < size * 0.004
      ));
      if (existing) {
        const dot = existing.u[0] * u[0] + existing.u[1] * u[1];
        const [s0, s1] = [t0 * dot, t1 * dot].sort((a, b) => a - b);
        existing.t0 = Math.min(existing.t0, s0);
        existing.t1 = Math.max(existing.t1, s1);
      } else {
        lines.push({ u, off, t0, t1 });
      }
    }
  }
  const f = (v) => +v.toFixed(2);
  return lines
    .sort((a, b) => (b.t1 - b.t0) - (a.t1 - a.t0))
    .slice(0, 10)
    .map(({ u, off, t0, t1 }) => {
      const at = (t) => [f(t * u[0] - off * u[1]), f(t * u[1] + off * u[0])];
      return [...at(t0 - ext), ...at(t1 + ext)];
    });
}

export function renderIllustration(ill, { id = null, strokeWidth = 1, animate = true } = {}) {
  const uid = id ?? hashIllustrationId(ill);
  const paths = ill.paths;
  const masks = [];
  const body = [];
  const styles = [];
  const viewBox = computeViewBox(paths);
  const f = (v) => +v.toFixed(3);
  let anim = null;

  if (animate) {
    const lens = paths.map((p) => (p.matrix ? 0 : pathSegments(p.d).reduce((t, s) => t + curveLength(s), 0)));
    const total = lens.reduce((a, b) => a + b, 0) || 1;
    let cursor = MOTION.guides;
    const timing = lens.map((len) => {
      if (!len) return null;
      const dur = Math.max(0.05, (MOTION.ink * len) / total);
      const entry = [f(cursor), f(dur)];
      cursor += dur * 0.85;
      return entry;
    });
    const done = cursor + 0.15;
    const guides = extractGuideLines(paths.filter((p) => !p.matrix), Math.max(viewBox[2], viewBox[3]));

    styles.push(
      `.${uid}gl{opacity:0}`
      + `@media (prefers-reduced-motion: no-preference){`
      + `.${uid}gl{opacity:.22}`
      + `@keyframes ${uid}d{from{stroke-dashoffset:1.05}to{stroke-dashoffset:0}}`
      + `@keyframes ${uid}ge{from{stroke-dashoffset:0}to{stroke-dashoffset:-1.05}}`
      + `@keyframes ${uid}in{from{opacity:0}}`
      + `.${uid}p{stroke-dasharray:1 2;animation:${uid}d var(--d) cubic-bezier(.4,0,.6,1) var(--t) both}`
      + `.${uid}g{stroke-dasharray:1 2;stroke-dashoffset:-1.05;animation:${uid}d ${MOTION.guides}s cubic-bezier(.3,0,.2,1) var(--t) both,${uid}ge ${MOTION.erase}s cubic-bezier(.5,0,.75,0) var(--e) forwards}`
      + `.${uid}i{animation:${uid}in .4s ease ${f(done + 0.2)}s both}`
      + `}`,
    );

    const revealMask = (key, d, cls, style) => {
      masks.push(
        `<mask id="${uid}-${key}" maskUnits="userSpaceOnUse" x="-40" y="-40" width="${W + 80}" height="${H + 80}">`
        + `<path d="${d}" pathLength="1" fill="none" stroke="white" stroke-width="4" class="${cls}" style="${style}"/>`
        + `</mask>`,
      );
      return `url(#${uid}-${key})`;
    };

    anim = {
      timing,
      revealMask,
      guides: `<g class="${uid}gl" stroke-width=".75">${guides.map(([x1, y1, x2, y2], i) => {
        const d = `M${x1} ${y1}L${x2} ${y2}`;
        return `<path d="${d}" vector-effect="non-scaling-stroke" mask="${revealMask(`g${i}`, d, `${uid}g`, `--t:${f(i * 0.03)}s;--e:${f(done + i * 0.04)}s`)}"/>`;
      }).join('')}</g>`,
    };
  }

  paths.forEach((p, i) => {
    const occluders = paths.slice(i + 1).filter((q) => q.occludes);
    if (occluders.length) {
      masks.push(
        `<mask id="${uid}-occ-${i}" maskUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}" style="mask-type:luminance">`
        + `<rect width="${W}" height="${H}" fill="white" stroke="none"/>`
        + occluders.map((q) => `<path d="${q.d}" fill="black" stroke="black" vector-effect="non-scaling-stroke"/>`).join('')
        + `</mask>`,
      );
    }
    if (p.matrix) {
      const matrix = renderMatrix(p.matrix, `${uid}x${i}`, `${ill.subject}:${i}`, animate);
      if (matrix.css) styles.push(matrix.css);
      const group = anim ? `<g class="${uid}i">${matrix.svg}</g>` : matrix.svg;
      body.push(occluders.length ? `<g mask="url(#${uid}-occ-${i})">${group}</g>` : group);
      return;
    }
    const opacity = TONE[toneOf(p)];
    const el = `<path d="${p.d}" vector-effect="non-scaling-stroke"${opacity < 1 ? ` opacity="${opacity}"` : ''}${occluders.length ? ` mask="url(#${uid}-occ-${i})"` : ''}/>`;
    const slot = anim?.timing[i];
    body.push(slot ? `<g mask="${anim.revealMask(`r${i}`, p.d, `${uid}p`, `--t:${slot[0]}s;--d:${slot[1]}s`)}">${el}</g>` : el);
  });

  const styleTag = styles.length ? `<style>${styles.join('')}</style>` : '';
  const defsTag = masks.length ? `<defs>${masks.join('')}</defs>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox.join(' ')}" fill="none" stroke="currentColor" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round" shape-rendering="geometricPrecision" role="img" aria-label="${escapeXml(ill.subject)}">${styleTag}${defsTag}${anim ? anim.guides : ''}${body.join('')}</svg>`;
}

export function slugify(text) {
  return String(text)
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48) || 'drawing';
}

function namespaceSvgIds(svg, id, prefix) {
  const escapedId = id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return svg
    .replace(new RegExp(`id="${escapedId}-`, 'g'), `id="${prefix}-${id}-`)
    .replace(new RegExp(`url\\(#${escapedId}-`, 'g'), `url(#${prefix}-${id}-`)
    .replace(new RegExp(`@keyframes ${escapedId}`, 'g'), `@keyframes ${prefix}-${id}`)
    .replace(new RegExp(`animation:${escapedId}`, 'g'), `animation:${prefix}-${id}`)
    .replace(new RegExp(`\\.${escapedId}`, 'g'), `.${prefix}-${id}`)
    .replace(new RegExp(`class="${escapedId}`, 'g'), `class="${prefix}-${id}`);
}

export function renderReviewSheet(rendered) {
  const cards = (theme) => rendered.map((r) => (
    `<figure><div class="art">${namespaceSvgIds(r.svg, r.id, theme)}</div><figcaption>${escapeXml(r.title)}</figcaption></figure>`
  )).join('');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Isometric illustration sheet</title>
<style>
body{margin:0;font:13px/1.4 system-ui,-apple-system,sans-serif;display:grid;grid-template-columns:1fr 1fr;min-height:100svh}
section{padding:24px;display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:12px;align-content:start}
.light{background:#f5f5f4;color:#1c1917}
.dark{background:#111113;color:#f4f4f5}
figure{margin:0;padding:16px;border-radius:12px}
.light figure{background:#fff;box-shadow:0 0 0 1px rgb(0 0 0 / 0.08)}
.dark figure{background:#1c1c1f;box-shadow:0 0 0 1px rgb(255 255 255 / 0.1)}
.art{height:110px;color:color-mix(in srgb,currentColor 90%,transparent)}
.art svg{width:100%;height:100%;display:block}
figcaption{margin-top:10px;font-weight:500}
@media(max-width:48rem){body{grid-template-columns:1fr}}
</style>
</head>
<body>
<section class="light" aria-label="Light surface">${cards('light')}</section>
<section class="dark" aria-label="Dark surface">${cards('dark')}</section>
</body>
</html>
`;
}

function main(argv) {
  const animate = !argv.includes('--static');
  const [input, outDir] = argv.filter((a) => a !== '--static');
  if (!input) {
    console.error('Usage: node scripts/lib/craft/iso-render.mjs <drawing.json | set.json> [out-dir] [--static]');
    process.exit(2);
  }
  const data = JSON.parse(readFileSync(input, 'utf8'));
  const entries = (Array.isArray(data) ? data : [data]).map((item) => (
    item?.illustration ? item : { title: item?.subject, illustration: item }
  ));
  let failed = 0;
  const rendered = entries.map((entry, idx) => {
    let illustration;
    try {
      illustration = expandParts(entry.illustration);
    } catch (err) {
      failed++;
      console.error(`FAIL ${entry.title ?? `#${idx + 1}`}: ${err.message}`);
      return null;
    }
    const errors = validateIllustration(illustration);
    if (errors.length) {
      failed++;
      console.error(`FAIL ${entry.title ?? `#${idx + 1}`}: ${errors.join('; ')}`);
      return null;
    }
    const id = hashIllustrationId(illustration, `${idx}`);
    return { ...entry, id, illustration, svg: renderIllustration(illustration, { id, animate }) };
  });
  if (failed) {
    console.error(`${failed} of ${entries.length} failed validation; nothing written.`);
    process.exit(1);
  }
  if (!Array.isArray(data) && !outDir) {
    const file = join(dirname(input), `${basename(input, extname(input))}.svg`);
    writeFileSync(file, rendered[0].svg);
    console.log(`iso: wrote ${file}`);
    return;
  }
  const dir = outDir || join(dirname(input), basename(input, extname(input)));
  mkdirSync(dir, { recursive: true });
  rendered.forEach((r, idx) => {
    writeFileSync(join(dir, `${String(idx + 1).padStart(2, '0')}-${slugify(r.title)}.svg`), r.svg);
  });
  writeFileSync(join(dir, 'index.html'), renderReviewSheet(rendered));
  console.log(`iso: wrote ${rendered.length} drawing(s) and index.html to ${dir}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main(process.argv.slice(2));
}
