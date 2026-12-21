#!/usr/bin/env node
// Expand declarative geometric part specs into 2:1 dimetric isometric SVG path records.
// Zero dependencies. Works standalone on Windows, macOS, and Linux.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export const CANVAS_WIDTH = 240;
export const CANVAS_HEIGHT = 180;

const QUARTER_CIRCLE_K = 0.5523;
const DIMETRIC_Z_SCALE = 1.2247; // sqrt(1.5): equal visual axis lengths in 2:1 dimetric projection

const round2 = (v) => +v.toFixed(2);
const fmtPt = (x, y) => `${round2(x)} ${round2(y)}`;

export function projectIso([x, y, z = 0]) {
  return [x - y, (x + y) / 2 - DIMETRIC_Z_SCALE * z];
}

function roundedRectPath([x, y, w, h], r = 8) {
  const cr = Math.min(r, w / 2, h / 2);
  const k = cr * QUARTER_CIRCLE_K;
  const x2 = x + w;
  const y2 = y + h;
  if (!cr) return `M${fmtPt(x, y)}L${fmtPt(x2, y)}L${fmtPt(x2, y2)}L${fmtPt(x, y2)}Z`;
  return (
    `M${fmtPt(x, y + cr)}`
    + `C${fmtPt(x, y + cr - k)} ${fmtPt(x + cr - k, y)} ${fmtPt(x + cr, y)}`
    + `L${fmtPt(x2 - cr, y)}`
    + `C${fmtPt(x2 - cr + k, y)} ${fmtPt(x2, y + cr - k)} ${fmtPt(x2, y + cr)}`
    + `L${fmtPt(x2, y2 - cr)}`
    + `C${fmtPt(x2, y2 - cr + k)} ${fmtPt(x2 - cr + k, y2)} ${fmtPt(x2 - cr, y2)}`
    + `L${fmtPt(x + cr, y2)}`
    + `C${fmtPt(x + cr - k, y2)} ${fmtPt(x, y2 - cr + k)} ${fmtPt(x, y2 - cr)}Z`
  );
}

function ellipsePath([cx, cy, rx, ry = rx]) {
  const kx = rx * QUARTER_CIRCLE_K;
  const ky = ry * QUARTER_CIRCLE_K;
  return (
    `M${fmtPt(cx, cy - ry)}`
    + `C${fmtPt(cx + kx, cy - ry)} ${fmtPt(cx + rx, cy - ky)} ${fmtPt(cx + rx, cy)}`
    + `C${fmtPt(cx + rx, cy + ky)} ${fmtPt(cx + kx, cy + ry)} ${fmtPt(cx, cy + ry)}`
    + `C${fmtPt(cx - kx, cy + ry)} ${fmtPt(cx - rx, cy + ky)} ${fmtPt(cx - rx, cy)}`
    + `C${fmtPt(cx - rx, cy - ky)} ${fmtPt(cx - kx, cy - ry)} ${fmtPt(cx, cy - ry)}Z`
  );
}

function polylinePath(points, r = 0, closed = false) {
  if (!Array.isArray(points) || points.length < 2) {
    throw new Error('line part requires at least 2 [x, y] points.');
  }
  if (!r || points.length < 3) {
    return `M${points.map((p) => fmtPt(p[0], p[1])).join('L')}${closed ? 'Z' : ''}`;
  }
  const m = points.length;
  const corner = (i) => {
    const [x, y] = points[i];
    const [px, py] = points[(i - 1 + m) % m];
    const [nx, ny] = points[(i + 1) % m];
    const d1 = Math.hypot(x - px, y - py) || 1;
    const d2 = Math.hypot(nx - x, ny - y) || 1;
    const rr = Math.min(r, d1 / 2, d2 / 2);
    return [
      [x - ((x - px) / d1) * rr, y - ((y - py) / d1) * rr],
      [x, y],
      [x + ((nx - x) / d2) * rr, y + ((ny - y) / d2) * rr],
    ];
  };
  if (closed) {
    const cs = points.map((_, i) => corner(i));
    return (
      `M${fmtPt(...cs[0][2])}`
      + cs.slice(1).concat([cs[0]]).map(([a, c, b]) => `L${fmtPt(...a)}Q${fmtPt(...c)} ${fmtPt(...b)}`).join('')
      + 'Z'
    );
  }
  let d = `M${fmtPt(...points[0])}`;
  for (let i = 1; i < m - 1; i++) {
    const [a, c, b] = corner(i);
    d += `L${fmtPt(...a)}Q${fmtPt(...c)} ${fmtPt(...b)}`;
  }
  return d + `L${fmtPt(...points[m - 1])}`;
}

function arcPath([cx, cy, r, fromDeg, toDeg]) {
  const rad = (deg) => (deg * Math.PI) / 180;
  const sweep = toDeg - fromDeg;
  const segs = Math.max(1, Math.ceil(Math.abs(sweep) / 90));
  const step = rad(sweep / segs);
  const h = (4 / 3) * Math.tan(step / 4) * r;
  let a = rad(fromDeg);
  let d = `M${fmtPt(cx + r * Math.cos(a), cy + r * Math.sin(a))}`;
  for (let i = 0; i < segs; i++) {
    const b = a + step;
    d += `C${fmtPt(cx + r * Math.cos(a) - h * Math.sin(a), cy + r * Math.sin(a) + h * Math.cos(a))} `
      + `${fmtPt(cx + r * Math.cos(b) + h * Math.sin(b), cy + r * Math.sin(b) - h * Math.cos(b))} `
      + `${fmtPt(cx + r * Math.cos(b), cy + r * Math.sin(b))}`;
    a = b;
  }
  return d;
}

function arrowHead(x, y, angle, size) {
  const arm = (offset) => [x - size * Math.cos(angle + offset), y - size * Math.sin(angle + offset)];
  return `M${fmtPt(...arm(0.7))}L${fmtPt(x, y)}L${fmtPt(...arm(-0.7))}`;
}

function checkMark([x, y, s]) {
  return polylinePath([[x, y + s * 0.55], [x + s * 0.32, y + s * 0.87], [x + s, y]], Math.max(1, s * 0.06), false);
}

function crossMark([cx, cy, s]) {
  const half = s / 2;
  return `M${fmtPt(cx - half, cy - half)}L${fmtPt(cx + half, cy + half)}M${fmtPt(cx - half, cy + half)}L${fmtPt(cx + half, cy - half)}`;
}

function chevronMark([x, y, s], dir = 'right') {
  const angles = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 };
  if (!(dir in angles)) throw new Error(`Invalid chevron direction "${dir}".`);
  return arrowHead(x, y, angles[dir], s);
}

function shiftPath(d, dx, dy) {
  let i = 0;
  return d.replace(/-?\d+(?:\.\d+)?/g, (raw) => round2(Number(raw) + (i++ % 2 ? dy : dx)));
}

function mapPath(d, fn) {
  const nums = (d.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
  let i = 0;
  return d.replace(/-?\d+(?:\.\d+)?/g, () => {
    const k = i++;
    const pair = k % 2 ? fn(nums[k - 1], nums[k]) : fn(nums[k], nums[k + 1]);
    return round2(k % 2 ? pair[1] : pair[0]);
  });
}

function normalizeShorthand(part) {
  if (!part || typeof part !== 'object' || Array.isArray(part)) {
    throw new Error(`Each part must be an object: ${JSON.stringify(part)}`);
  }
  if (part.box) {
    const { origin, size, r = 0, ...rest } = part.box;
    if (
      !Array.isArray(origin) || origin.length < 2 || !origin.every(Number.isFinite)
      || !Array.isArray(size) || size.length < 3 || !size.every((v) => Number.isFinite(v) && v > 0)
    ) {
      throw new Error('box requires { origin: [x, y, z?], size: [w, d, h], r? } with positive finite dimensions.');
    }
    const { box: _box, ...outer } = part;
    return { ...outer, ...rest, rect: [origin[0], origin[1], size[0], size[1]], z: origin[2] ?? outer.z ?? 0, h: size[2], r };
  }
  if (part.cylinder) {
    const { center, r, rx, ry, h, ...rest } = part.cylinder;
    if (!Array.isArray(center) || center.length < 2 || !center.every(Number.isFinite) || !Number.isFinite(h) || h <= 0) {
      throw new Error('cylinder requires { center: [cx, cy, z?], r | (rx, ry), h } with positive finite dimensions.');
    }
    const { cylinder: _cyl, ...outer } = part;
    if (rx !== undefined) {
      const yRadius = ry ?? rx;
      if (!Number.isFinite(rx) || rx <= 0 || !Number.isFinite(yRadius) || yRadius <= 0) {
        throw new Error('cylinder requires positive finite rx and ry.');
      }
      return { ...outer, ...rest, ellipse: [center[0], center[1], rx, yRadius], z: center[2] ?? outer.z ?? 0, h };
    }
    if (!Number.isFinite(r) || r <= 0) throw new Error('cylinder requires positive finite r or rx/ry.');
    return { ...outer, ...rest, circle: [center[0], center[1], r], z: center[2] ?? outer.z ?? 0, h };
  }
  return part;
}

function expandFlat(rawPart, depth) {
  const part = normalizeShorthand(rawPart);
  const out = [];
  const tone = part.tone ?? 'primary';
  let d;
  let closed = Boolean(part.rect || part.circle || part.ellipse);

  if (part.rect) d = roundedRectPath(part.rect, part.r ?? 8);
  else if (part.circle) d = ellipsePath([part.circle[0], part.circle[1], part.circle[2]]);
  else if (part.ellipse) d = ellipsePath(part.ellipse);
  else if (part.line) {
    d = polylinePath(part.line, part.r ?? 0, Boolean(part.closed));
    closed = Boolean(part.closed);
  } else if (part.arc) d = arcPath(part.arc);
  else if (part.check) d = checkMark(part.check);
  else if (part.cross) d = crossMark(part.cross);
  else if (part.chevron) d = chevronMark(part.chevron, part.dir);
  else if (part.path) {
    if (typeof part.path !== 'string' || !part.path.trim()) throw new Error('path part requires a non-empty SVG path string.');
    d = part.path;
    closed = /Z\s*$/.test(d);
  } else if (part.matrix) {
    const [x, y, cols, rows] = part.matrix;
    const { matrix: _m, back: _b, solid: _s, arrow: _a, ...opts } = part;
    return [{ matrix: { x, y, ...(cols ? { cols, rows } : {}), mode: 'twinkle', ...opts }, tone }];
  } else {
    throw new Error(`Unknown iso part: ${JSON.stringify(rawPart)}`);
  }

  if (part.solid && !closed) throw new Error(`Only a closed shape can be solid: ${JSON.stringify(rawPart)}`);
  if (part.back) {
    const offset = Array.isArray(part.back) ? part.back : depth;
    out.push({ d: shiftPath(d, offset[0], offset[1]), tone: 'secondary', occludes: false });
  }
  out.push({ d, tone, occludes: Boolean(part.solid) });

  const arrow = part.arrow;
  const arrowSize = part.arrowSize ?? 6;
  if (arrow && (part.arc || part.line)) {
    const ends = [];
    if (part.arc) {
      const [cx, cy, r, fromDeg, toDeg] = part.arc;
      const rad = (v) => (v * Math.PI) / 180;
      const dir = Math.sign(toDeg - fromDeg) || 1;
      ends.push(['end', cx + r * Math.cos(rad(toDeg)), cy + r * Math.sin(rad(toDeg)), rad(toDeg) + dir * Math.PI / 2]);
      ends.push(['start', cx + r * Math.cos(rad(fromDeg)), cy + r * Math.sin(rad(fromDeg)), rad(fromDeg) - dir * Math.PI / 2]);
    } else {
      const pts = part.line;
      const [a, b] = pts.slice(-2);
      const [c, e] = pts.slice(0, 2);
      ends.push(['end', b[0], b[1], Math.atan2(b[1] - a[1], b[0] - a[0])]);
      ends.push(['start', c[0], c[1], Math.atan2(c[1] - e[1], c[0] - e[0])]);
    }
    for (const [which, x, y, ang] of ends) {
      if (arrow === which || arrow === 'both') out.push({ d: arrowHead(x, y, ang, arrowSize), tone, occludes: false });
    }
  }
  return out;
}

function parseSegments(d) {
  const segs = [];
  let cur;
  let start;
  for (const [, cmd, raw] of d.matchAll(/([MLCQZ])([^MLCQZ]*)/g)) {
    const vals = (raw.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
    const pts = [];
    for (let i = 0; i < vals.length; i += 2) pts.push([vals[i], vals[i + 1]]);
    if (cmd === 'M') {
      if (segs.length) throw new Error('Only a single closed outline can be extruded.');
      cur = start = pts[0];
      for (const p of pts.slice(1)) {
        segs.push([cur, p]);
        cur = p;
      }
    } else if (cmd === 'Z') {
      if (Math.hypot(cur[0] - start[0], cur[1] - start[1]) > 0.01) segs.push([cur, start]);
      cur = start;
    } else {
      const stride = cmd === 'L' ? 1 : cmd === 'Q' ? 2 : 3;
      for (let i = 0; i < pts.length; i += stride) {
        segs.push([cur, ...pts.slice(i, i + stride)]);
        cur = pts[i + stride - 1];
      }
    }
  }
  return segs;
}

const lerpPt = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

// Subdivide a Bézier curve segment at parameter t via de Casteljau's algorithm.
function splitCurve(seg, t) {
  let pts = seg;
  const left = [pts[0]];
  const right = [pts[pts.length - 1]];
  while (pts.length > 1) {
    const next = [];
    for (let i = 0; i < pts.length - 1; i++) next.push(lerpPt(pts[i], pts[i + 1], t));
    pts = next;
    left.push(pts[0]);
    right.unshift(pts[pts.length - 1]);
  }
  return [left, right];
}

// Split curved segments wherever projected screen x (x - y) reverses direction so
// extruded side walls terminate cleanly on silhouette tangent nodes.
export function splitAtTurns(segs) {
  const projX = (p) => p[0] - p[1];
  const out = [];
  for (let seg of segs) {
    const xs = seg.map(projX);
    let roots = [];
    if (seg.length === 3) {
      const den = xs[0] - 2 * xs[1] + xs[2];
      if (Math.abs(den) > 1e-9) roots = [(xs[0] - xs[1]) / den];
    } else if (seg.length === 4) {
      const a = xs[1] - xs[0];
      const b = xs[2] - xs[1];
      const c = xs[3] - xs[2];
      const qa = a - 2 * b + c;
      const qb = 2 * (b - a);
      const disc = qb * qb - 4 * qa * a;
      if (Math.abs(qa) < 1e-9) {
        if (Math.abs(qb) > 1e-9) roots = [-a / qb];
      } else if (disc >= 0) {
        const rootDisc = Math.sqrt(disc);
        roots = [(-qb - rootDisc) / (2 * qa), (-qb + rootDisc) / (2 * qa)];
      }
    }
    roots = roots.filter((t) => t > 0.001 && t < 0.999).sort((p, q) => p - q);
    let prev = 0;
    for (const t of roots) {
      const [left, right] = splitCurve(seg, (t - prev) / (1 - prev));
      out.push(left);
      seg = right;
      prev = t;
    }
    out.push(seg);
  }
  return out;
}

function drawProjectedSegments(segs, projectFn, move = true) {
  const head = move ? `M${fmtPt(...projectFn(segs[0][0]))}` : '';
  const body = segs.map((seg) => {
    const cmd = seg.length === 2 ? 'L' : seg.length === 3 ? 'Q' : 'C';
    return cmd + seg.slice(1).map((p) => fmtPt(...projectFn(p))).join(' ');
  }).join('');
  return head + body;
}

// Extrude a closed top-plane outline from height z upward by h units. Emits viewer-facing
// wall ribbons sorted back-to-front, followed by the closed top cap.
export function extrudeOutline(d, z = 0, h = 10, tone = 'primary') {
  let segs = splitAtTurns(parseSegments(d));
  const signedArea = segs.reduce((acc, q) => acc + q[0][0] * q[q.length - 1][1] - q[q.length - 1][0] * q[0][1], 0);
  if (signedArea < 0) segs = segs.map((q) => [...q].reverse()).reverse();

  const projX = (p) => p[0] - p[1];
  const facesViewer = (q) => projX(q[q.length - 1]) < projX(q[0]) - 1e-6;
  const count = segs.length;
  let startIdx = segs.findIndex((q, i) => facesViewer(q) && !facesViewer(segs[(i - 1 + count) % count]));
  if (startIdx < 0) startIdx = 0;

  const runs = [];
  for (let k = 0, currentRun = null; k < count; k++) {
    const seg = segs[(startIdx + k) % count];
    if (facesViewer(seg)) {
      if (!currentRun) {
        currentRun = [];
        runs.push(currentRun);
      }
      currentRun.push(seg);
    } else {
      currentRun = null;
    }
  }

  const top = (p) => projectIso([p[0], p[1], z + h]);
  const bottom = (p) => projectIso([p[0], p[1], z]);
  const depthOf = (run) => run.reduce((sum, q) => sum + q[0][0] + q[0][1], 0) / run.length;
  const ribbon = (run) => {
    const reversed = run.map((q) => [...q].reverse()).reverse();
    return drawProjectedSegments(run, top, true)
      + `L${fmtPt(...bottom(run[run.length - 1].at(-1)))}`
      + drawProjectedSegments(reversed, bottom, false)
      + 'Z';
  };

  return [
    ...runs.sort((a, b) => depthOf(a) - depthOf(b)).map((run) => ({ d: ribbon(run), tone, occludes: true })),
    { d: drawProjectedSegments(segs, top, true) + 'Z', tone, occludes: true },
  ];
}

export function expandIsoPart(rawPart) {
  const part = normalizeShorthand(rawPart);
  const z = part.z ?? 0;
  const at = part.at ?? 0;
  const plane = part.plane ?? 'xy';
  if (!['xy', 'xz', 'yz'].includes(plane)) throw new Error(`Invalid plane "${plane}". Use xy, xz, or yz.`);
  const world = plane === 'xz'
    ? (u, v) => [u, at, z - v]
    : plane === 'yz'
      ? (u, v) => [at, u, z - v]
      : (u, v) => [u, v, z];
  const project = (u, v) => projectIso(world(u, v));
  const { back: _b, solid, h, z: _z, plane: _p, at: _a, ...flat } = part;

  if (part.matrix) {
    const [m] = expandFlat(flat, [0, 0]);
    const o = project(0, 0);
    const ex = project(1, 0);
    const ey = project(0, 1);
    return [{ ...m, matrix: { ...m.matrix, affine: [ex[0] - o[0], ex[1] - o[1], ey[0] - o[0], ey[1] - o[1], o[0], o[1]] } }];
  }
  if (h !== undefined && h !== 0) {
    if (plane !== 'xy') throw new Error('Extrusion (h) is only supported on the xy top plane.');
    const [shape] = expandFlat({ ...flat, arrow: undefined }, [0, 0]);
    if (!/Z\s*$/.test(shape.d)) throw new Error(`Only a closed shape can be extruded: ${JSON.stringify(rawPart)}`);
    return extrudeOutline(shape.d, z, h, part.tone ?? 'primary');
  }
  return expandFlat({ ...flat, ...(solid ? { solid } : {}) }, [0, 0]).map((p) => ({ ...p, d: mapPath(p.d, project) }));
}

function fitToCanvas(paths) {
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
  const matrixCorners = (m) => {
    const [a, b, c, d, e, f] = m.affine;
    const cols = m.cols ?? (m.digits[0].length * 4 - 1);
    const rows = m.rows ?? 5;
    const pitch = m.pitch ?? 6;
    const r = m.r ?? 1.3;
    return [
      [-r, -r],
      [(cols - 1) * pitch + r, -r],
      [-r, (rows - 1) * pitch + r],
      [(cols - 1) * pitch + r, (rows - 1) * pitch + r],
    ].map(([u, v]) => [a * (m.x + u) + c * (m.y + v) + e, b * (m.x + u) + d * (m.y + v) + f]);
  };
  for (const p of paths) {
    if (p.matrix) matrixCorners(p.matrix).forEach((pt) => add(pt[0], pt[1]));
    else {
      const nums = (p.d.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
      for (let i = 0; i < nums.length; i += 2) add(nums[i], nums[i + 1]);
    }
  }
  const spanX = Math.max(1e-6, x1 - x0);
  const spanY = Math.max(1e-6, y1 - y0);
  const s = Math.min(184 / spanX, 136 / spanY);
  const tx = CANVAS_WIDTH / 2 - (s * (x0 + x1)) / 2;
  const ty = CANVAS_HEIGHT / 2 - (s * (y0 + y1)) / 2;
  return paths.map((p) => {
    if (!p.matrix) return { ...p, d: mapPath(p.d, (x, y) => [s * x + tx, s * y + ty]) };
    const [a, b, c, d, e, f] = p.matrix.affine;
    return { ...p, matrix: { ...p.matrix, affine: [a * s, b * s, c * s, d * s, e * s + tx, f * s + ty].map(round2) } };
  });
}

export function expandParts(spec) {
  if (!spec || spec.paths || !Array.isArray(spec.parts)) return spec;
  if (!spec.parts.length) throw new Error('parts must be a non-empty array.');
  if ((spec.view ?? 'iso') === 'iso') {
    return { subject: spec.subject, paths: fitToCanvas(spec.parts.flatMap(expandIsoPart)) };
  }
  const depth = spec.depth ?? [5, 6];
  return { subject: spec.subject, paths: spec.parts.flatMap((p) => expandFlat(p, depth)) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const file = process.argv[2];
  if (!file) {
    console.error('Usage: node scripts/lib/craft/iso-shapes.mjs <parts.json>');
    process.exit(2);
  }
  const data = JSON.parse(readFileSync(file, 'utf8'));
  const convert = (entry) => (entry.illustration ? { ...entry, illustration: expandParts(entry.illustration) } : expandParts(entry));
  console.log(JSON.stringify(Array.isArray(data) ? data.map(convert) : convert(data), null, 2));
}
