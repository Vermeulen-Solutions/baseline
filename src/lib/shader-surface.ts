/**
 * Lightweight zero-dependency WebGL2 / WebGL1 fragment-shader surface runtime (~5 KB).
 * Couples atmospheric backgrounds and optional ResponsiveImage photo textures (refract, glass,
 * ripple) to CSS design tokens (including direct OKLCH math), pointer proximity/velocity,
 * and Lenis / native scroll velocity, while pausing offscreen or under prefers-reduced-motion
 * and persisting WebGL contexts across Astro <ClientRouter /> swaps.
 */

export type ShaderPresetName =
  | 'caustics'
  | 'wash'
  | 'cloth'
  | 'grain'
  | 'refract'
  | 'glass'
  | 'ripple'
  | 'rig'
  | 'wipe';

export interface ShaderSurfaceOptions {
  preset?: ShaderPresetName;
  fragment?: string;
  colorA?: string;
  colorB?: string;
  colorAccent?: string;
  speed?: number;
  intensity?: number;
  rigAmplitude?: number;
  wipeProgress?: number;
  maxDpr?: number;
  reducedMotion?: boolean;
  persist?: boolean;
  hasImage?: boolean;
  focus?: string;
  signal?: AbortSignal;
}

const VERTEX_100 = `attribute vec2 a_pos;
varying vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}`;

const VERTEX_300 = `#version 300 es
in vec2 a_pos;
out vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}`;

const COMMON_HEADER = `precision mediump float;
varying vec2 v_uv;
uniform float u_time;
uniform vec2 u_resolution;
uniform vec2 u_pointer;
uniform float u_pointer_velocity;
uniform float u_scroll;
uniform float u_velocity;
uniform float u_intensity;
uniform vec3 u_color_a;
uniform vec3 u_color_b;
uniform vec3 u_color_accent;
uniform sampler2D u_texture;
uniform vec2 u_tex_resolution;
uniform vec2 u_tex_focus;
uniform float u_has_texture;
uniform float u_speed;
uniform float u_rig_amplitude;
uniform float u_wipe_progress;

float bHash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float bNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(bHash(i), bHash(i + vec2(1.0, 0.0)), u.x),
    mix(bHash(i + vec2(0.0, 1.0)), bHash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

vec2 bCoverUv(vec2 uv) {
  float sAspect = u_resolution.x / max(u_resolution.y, 1.0);
  float tAspect = u_tex_resolution.x / max(u_tex_resolution.y, 1.0);
  vec2 scale = sAspect > tAspect
    ? vec2(1.0, tAspect / max(sAspect, 0.0001))
    : vec2(sAspect / max(tAspect, 0.0001), 1.0);
  return clamp(uv * scale + (1.0 - scale) * u_tex_focus, 0.001, 0.999);
}
`;

export const SHADER_PRESETS: Record<ShaderPresetName, string> = {
  caustics: `${COMMON_HEADER}
void main() {
  vec2 aspect = vec2(u_resolution.x / max(u_resolution.y, 1.0), 1.0);
  vec2 uv = (v_uv - 0.5) * aspect;
  vec2 ptr = (u_pointer - 0.5) * aspect;
  float t = u_time * 0.28 + u_scroll * 1.4;
  float vel = clamp(abs(u_velocity) * 0.04, 0.0, 0.85);
  vec2 p = uv * 2.6 - ptr * (0.22 * u_intensity);
  float w1 = sin(p.x * 3.1 + t + sin(p.y * 2.7 - t * 0.8));
  float w2 = cos(p.y * 3.4 - t * 0.9 + cos(p.x * 2.3 + t * 1.1));
  float caustic = pow(clamp(1.0 - abs(w1 + w2) * 0.55, 0.0, 1.0), 2.4);
  float base = smoothstep(-0.65, 0.75, uv.y + 0.18 * w1);
  vec3 col = mix(u_color_a, u_color_b, base);
  col = mix(col, u_color_accent, caustic * (0.28 + vel * 0.25) * u_intensity);
  gl_FragColor = vec4(col, 1.0);
}`,

  wash: `${COMMON_HEADER}
void main() {
  vec2 aspect = vec2(u_resolution.x / max(u_resolution.y, 1.0), 1.0);
  vec2 p = (v_uv - 0.5) * aspect * 1.9;
  float t = u_time * 0.16;
  vec2 q = vec2(bNoise(p + vec2(t, -t * 0.6)), bNoise(p + vec2(-t * 0.5, t * 0.8)));
  vec2 r = p + (q - 0.5) * (1.25 + clamp(abs(u_velocity) * 0.03, 0.0, 0.6)) + (u_pointer - 0.5) * 0.3;
  float field = bNoise(r * 1.6 + u_scroll * 1.2);
  float accentMask = smoothstep(0.58, 0.92, bNoise(r * 2.4 - t));
  vec3 col = mix(u_color_a, u_color_b, smoothstep(0.18, 0.84, field));
  col = mix(col, u_color_accent, accentMask * 0.32 * u_intensity);
  gl_FragColor = vec4(col, 1.0);
}`,

  cloth: `${COMMON_HEADER}
void main() {
  vec2 aspect = vec2(u_resolution.x / max(u_resolution.y, 1.0), 1.0);
  vec2 uv = (v_uv - 0.5) * aspect;
  vec2 delta = uv - (u_pointer - 0.5) * aspect;
  float dist = length(delta);
  float ripple = sin(dist * 11.0 - u_time * 1.1) * exp(-dist * 2.6) * 0.16 * u_intensity;
  float fold = sin(uv.x * 4.4 + u_time * 0.24 + uv.y * 2.1 + u_scroll * 2.0) * 0.5 + 0.5;
  float weave = sin((uv.x - uv.y) * 9.0 - u_time * 0.18 + u_velocity * 0.04) * 0.5 + 0.5;
  vec3 col = mix(u_color_a, u_color_b, clamp(fold + ripple, 0.0, 1.0));
  col = mix(col, u_color_accent, pow(weave, 3.0) * 0.22 * u_intensity);
  gl_FragColor = vec4(col, 1.0);
}`,

  grain: `${COMMON_HEADER}
void main() {
  vec2 aspect = vec2(u_resolution.x / max(u_resolution.y, 1.0), 1.0);
  vec2 uv = (v_uv - 0.5) * aspect;
  float radial = 1.0 - smoothstep(0.1, 1.05, length(uv - (u_pointer - 0.5) * 0.25));
  float drift = bNoise(uv * 2.2 + vec2(u_time * 0.09, -u_scroll * 0.8));
  float fine = bHash(floor(v_uv * u_resolution * 0.5) + fract(u_time * 0.37) * 100.0) - 0.5;
  vec3 col = mix(u_color_a, u_color_b, clamp(drift * 0.75 + radial * 0.35, 0.0, 1.0));
  col = mix(col, u_color_accent, radial * 0.2 * u_intensity);
  col += fine * 0.035 * u_intensity;
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`,

  refract: `${COMMON_HEADER}
void main() {
  vec2 aspect = vec2(u_resolution.x / max(u_resolution.y, 1.0), 1.0);
  vec2 uv = (v_uv - 0.5) * aspect;
  vec2 ptr = (u_pointer - 0.5) * aspect;
  float dist = length(uv - ptr);
  float t = u_time * 0.24 + u_scroll * 1.1;
  float vel = clamp(abs(u_velocity) * 0.03 + u_pointer_velocity * 0.45, 0.0, 0.9);
  float n1 = bNoise(uv * 3.0 + vec2(t, -t * 0.7));
  float n2 = bNoise(uv * 3.2 - vec2(t * 0.6, t * 0.9));
  float lens = exp(-dist * 2.8) * (0.35 + vel * 0.65);
  vec2 bend = (vec2(n1 - 0.5, n2 - 0.5) * (0.022 + vel * 0.018) + (uv - ptr) * lens * -0.045) * u_intensity;
  float sheen = pow(clamp(1.0 - abs(n1 - n2) * 1.8, 0.0, 1.0), 3.0);
  if (u_has_texture > 0.5) {
    vec2 baseUv = bCoverUv(v_uv + bend);
    vec2 disp = bend * 0.16;
    float r = texture2D(u_texture, clamp(baseUv + disp, 0.001, 0.999)).r;
    float g = texture2D(u_texture, baseUv).g;
    float b = texture2D(u_texture, clamp(baseUv - disp, 0.001, 0.999)).b;
    vec3 col = vec3(r, g, b);
    col = mix(col, u_color_accent, sheen * 0.09 * u_intensity);
    gl_FragColor = vec4(col, 1.0);
  } else {
    vec3 col = mix(u_color_a, u_color_b, smoothstep(-0.6, 0.7, uv.y + bend.y * 5.0));
    col = mix(col, u_color_accent, (sheen * 0.24 + lens * 0.2) * u_intensity);
    gl_FragColor = vec4(col, 1.0);
  }
}`,

  glass: `${COMMON_HEADER}
void main() {
  vec2 aspect = vec2(u_resolution.x / max(u_resolution.y, 1.0), 1.0);
  vec2 uv = (v_uv - 0.5) * aspect;
  vec2 ptr = (u_pointer - 0.5) * aspect;
  float vel = clamp(abs(u_velocity) * 0.025 + u_pointer_velocity * 0.35, 0.0, 0.85);
  float focusBand = exp(-abs(uv.x - ptr.x) * 3.2);
  float flutePhase = uv.x * 34.0 + sin(uv.y * 2.2 + u_time * 0.18 + u_scroll * 1.6) * 0.55;
  float rib = sin(flutePhase);
  float ribEdge = pow(clamp(1.0 - abs(rib), 0.0, 1.0), 3.4);
  float strength = (0.011 + focusBand * 0.014 + vel * 0.012) * u_intensity;
  vec2 offset = vec2(rib * strength, cos(flutePhase) * strength * 0.22);
  if (u_has_texture > 0.5) {
    vec2 baseUv = bCoverUv(v_uv + offset);
    float r = texture2D(u_texture, clamp(baseUv + vec2(strength * 0.18, 0.0), 0.001, 0.999)).r;
    float g = texture2D(u_texture, baseUv).g;
    float b = texture2D(u_texture, clamp(baseUv - vec2(strength * 0.18, 0.0), 0.001, 0.999)).b;
    vec3 col = vec3(r, g, b);
    col = mix(col, mix(u_color_b, u_color_accent, 0.45), ribEdge * 0.08 * u_intensity);
    gl_FragColor = vec4(col, 1.0);
  } else {
    vec3 col = mix(u_color_a, u_color_b, clamp(0.5 + uv.y * 0.6 + rib * 0.18, 0.0, 1.0));
    col = mix(col, u_color_accent, ribEdge * 0.22 * u_intensity);
    gl_FragColor = vec4(col, 1.0);
  }
}`,

  ripple: `${COMMON_HEADER}
void main() {
  vec2 aspect = vec2(u_resolution.x / max(u_resolution.y, 1.0), 1.0);
  vec2 uv = (v_uv - 0.5) * aspect;
  vec2 ptr = (u_pointer - 0.5) * aspect;
  vec2 delta = uv - ptr;
  float dist = length(delta);
  float t = u_time * 1.35;
  float vel = clamp(abs(u_velocity) * 0.035 + u_pointer_velocity * 0.6, 0.0, 1.0);
  float ring = sin(dist * 22.0 - t * 2.2) * exp(-dist * 3.4) * (0.3 + vel * 0.7);
  float swell = sin(uv.y * 6.5 - u_time * 0.45 - u_scroll * 3.0) * 0.25;
  vec2 dir = delta / max(dist, 0.001);
  vec2 wave = (dir * ring * 0.024 + vec2(swell, ring) * 0.006) * u_intensity;
  float glint = pow(clamp(ring + 0.5, 0.0, 1.0), 4.0) * exp(-dist * 2.2);
  if (u_has_texture > 0.5) {
    vec2 baseUv = bCoverUv(v_uv + wave);
    vec3 col = texture2D(u_texture, baseUv).rgb;
    col = mix(col, u_color_accent, glint * 0.11 * u_intensity);
    gl_FragColor = vec4(col, 1.0);
  } else {
    vec3 col = mix(u_color_a, u_color_b, clamp(0.5 + uv.y * 0.65 + ring * 0.35, 0.0, 1.0));
    col = mix(col, u_color_accent, glint * 0.28 * u_intensity);
    gl_FragColor = vec4(col, 1.0);
  }
}`,

  rig: `${COMMON_HEADER}
void main() {
  vec2 aspect = vec2(u_resolution.x / max(u_resolution.y, 1.0), 1.0);
  float dist = length((v_uv - u_tex_focus) * aspect);
  float lockMask = smoothstep(0.14, 0.62, dist);
  float t = u_time;
  float vel = clamp(abs(u_velocity) * 0.02 + u_pointer_velocity * 0.25, 0.0, 0.8);
  float swayX = sin(v_uv.y * 5.2 + t * 0.85 + u_scroll * 1.4) * 0.012 + cos(v_uv.x * 3.6 - t * 0.55) * 0.007;
  float swayY = cos(v_uv.x * 4.4 + t * 0.72) * 0.010 + sin(v_uv.y * 2.9 + t * 0.45 + vel) * 0.005;
  vec2 ptrShift = (u_pointer - 0.5) * (0.016 + vel * 0.012);
  vec2 offset = (vec2(swayX, swayY) + ptrShift) * u_rig_amplitude * u_intensity * lockMask;
  if (u_has_texture > 0.5) {
    vec2 baseUv = bCoverUv(clamp(v_uv + offset, 0.001, 0.999));
    vec3 col = texture2D(u_texture, baseUv).rgb;
    float edgeSheen = pow(lockMask, 1.8) * (0.04 + vel * 0.05) * u_intensity;
    col = mix(col, u_color_accent, clamp(edgeSheen, 0.0, 0.14));
    gl_FragColor = vec4(col, 1.0);
  } else {
    float ribbon = sin((v_uv.y + offset.y * 6.0) * 6.2 + t * 0.6 + u_scroll * 1.8) * 0.5 + 0.5;
    float wave = bNoise((v_uv + offset * 4.0) * 3.0 + vec2(t * 0.15, -t * 0.1));
    vec3 col = mix(u_color_a, u_color_b, smoothstep(0.15, 0.85, ribbon * 0.55 + wave * 0.45));
    col = mix(col, u_color_accent, pow(lockMask * wave, 2.0) * 0.26 * u_intensity);
    gl_FragColor = vec4(col, 1.0);
  }
}`,

  wipe: `${COMMON_HEADER}
void main() {
  vec2 aspect = vec2(u_resolution.x / max(u_resolution.y, 1.0), 1.0);
  float t = u_time * 0.08;
  float n1 = bNoise(v_uv * aspect * 3.2 + vec2(0.0, t));
  float n2 = bNoise(v_uv * aspect * 6.4 - vec2(t * 0.7, t * 0.4));
  float n = n1 * 0.65 + n2 * 0.35;
  float progress = u_wipe_progress >= 0.0 ? clamp(u_wipe_progress, 0.0, 1.0) : clamp(u_scroll, 0.0, 1.0);
  float thresh = mix(-0.14, 1.14, progress);
  float field = (1.0 - v_uv.y) * 0.68 + n * 0.32 + (u_pointer.x - 0.5) * 0.05 + clamp(u_velocity * 0.002, -0.04, 0.04);
  float edge = 1.0 - smoothstep(thresh - 0.08, thresh + 0.08, field);
  float band = smoothstep(thresh - 0.14, thresh, field) * (1.0 - smoothstep(thresh, thresh + 0.14, field));
  vec3 col = mix(u_color_a, u_color_b, edge);
  if (u_has_texture > 0.5) {
    vec3 texCol = texture2D(u_texture, bCoverUv(v_uv)).rgb;
    col = mix(u_color_a, texCol, edge);
  }
  col = mix(col, u_color_accent, clamp(band * 0.85 * u_intensity, 0.0, 1.0));
  gl_FragColor = vec4(col, 1.0);
}`,
};

let probeCtx: CanvasRenderingContext2D | null | undefined;

export function parseFocusUv(raw?: string): [number, number] {
  const clean = String(raw || '').trim().toLowerCase();
  if (!clean) return [0.5, 0.5];
  const tokens = clean.split(/\s+/).filter(Boolean);
  const parseAxis = (token: string | undefined, axis: 'x' | 'y'): number => {
    if (!token || token === 'center') return 0.5;
    if (axis === 'x') {
      if (token === 'left') return 0;
      if (token === 'right') return 1;
    } else {
      if (token === 'top') return 0;
      if (token === 'bottom') return 1;
    }
    if (token.endsWith('%')) {
      const pct = Number.parseFloat(token) / 100;
      return Number.isFinite(pct) ? Math.min(1, Math.max(0, pct)) : 0.5;
    }
    const num = Number.parseFloat(token);
    if (Number.isFinite(num) && num >= 0 && num <= 1) return num;
    return 0.5;
  };
  if (tokens.length === 1) {
    if (tokens[0] === 'top' || tokens[0] === 'bottom') {
      return [0.5, parseAxis(tokens[0], 'y')];
    }
    return [parseAxis(tokens[0], 'x'), 0.5];
  }
  return [parseAxis(tokens[0], 'x'), parseAxis(tokens[1], 'y')];
}

function linearToSrgb(channel: number): number {
  const v = Math.min(1, Math.max(0, channel));
  return v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
}

function parseOklchDirect(str: string): [number, number, number] | null {
  const match = /^oklch\(\s*([^\s/)]+)\s+([^\s/)]+)\s+([^\s/)]+)(?:\s*\/\s*[^)]+)?\s*\)$/i.exec(str);
  if (!match) return null;
  const [, rawL, rawC, rawH] = match;
  let L: number;
  if (rawL.toLowerCase() === 'none') {
    L = 0;
  } else if (rawL.endsWith('%')) {
    L = Number.parseFloat(rawL) / 100;
  } else {
    L = Number.parseFloat(rawL);
  }
  let C: number;
  if (rawC.toLowerCase() === 'none') {
    C = 0;
  } else if (rawC.endsWith('%')) {
    C = (Number.parseFloat(rawC) / 100) * 0.4;
  } else {
    C = Number.parseFloat(rawC);
  }
  let hDeg = 0;
  const lowerH = rawH.toLowerCase();
  if (lowerH !== 'none') {
    const hVal = Number.parseFloat(lowerH);
    if (!Number.isFinite(hVal)) return null;
    if (lowerH.endsWith('rad')) hDeg = (hVal * 180) / Math.PI;
    else if (lowerH.endsWith('turn')) hDeg = hVal * 360;
    else if (lowerH.endsWith('grad')) hDeg = hVal * 0.9;
    else hDeg = hVal;
  }
  if (!Number.isFinite(L) || !Number.isFinite(C)) return null;
  const clampedL = Math.min(1, Math.max(0, L));
  const clampedC = Math.max(0, C);
  const hRad = (hDeg * Math.PI) / 180;
  const a = clampedC * Math.cos(hRad);
  const b = clampedC * Math.sin(hRad);

  const l_ = clampedL + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = clampedL - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = clampedL - 0.0894841775 * a - 1.2914855480 * b;

  const l = l_ * l_ * l_;
  const m = m_ * m_ * m_;
  const s = s_ * s_ * s_;

  const rLin = +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
  const gLin = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
  const bLin = -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s;

  return [linearToSrgb(rLin), linearToSrgb(gLin), linearToSrgb(bLin)];
}

function srgbToLinear(c: number): number {
  const v = Math.min(1, Math.max(0, c));
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}

function parseDisplayP3Direct(raw: string): [number, number, number] | null {
  const m = /^color\(\s*display-p3\s+([^\s/)]+)\s+([^\s/)]+)\s+([^\s/)]+)(?:\s*\/\s*([^)]+))?\s*\)$/i.exec(raw.trim());
  if (!m) return null;
  if (m[4] !== undefined) {
    const aRaw = m[4].trim();
    const aVal = aRaw.endsWith('%') ? Number.parseFloat(aRaw) / 100 : Number.parseFloat(aRaw);
    if (Number.isFinite(aVal) && aVal <= 0) return null;
  }
  const parseChan = (t: string) => {
    if (t.toLowerCase() === 'none') return 0;
    const v = t.endsWith('%') ? Number.parseFloat(t) / 100 : Number.parseFloat(t);
    return Number.isFinite(v) ? v : NaN;
  };
  const rp = parseChan(m[1]);
  const gp = parseChan(m[2]);
  const bp = parseChan(m[3]);
  if (!Number.isFinite(rp) || !Number.isFinite(gp) || !Number.isFinite(bp)) return null;
  const rLinP3 = srgbToLinear(rp);
  const gLinP3 = srgbToLinear(gp);
  const bLinP3 = srgbToLinear(bp);
  const rLin = 1.2249401 * rLinP3 - 0.2249404 * gLinP3;
  const gLin = -0.0420569 * rLinP3 + 1.0420571 * gLinP3;
  const bLin = -0.0196376 * rLinP3 - 0.0786361 * gLinP3 + 1.0982735 * bLinP3;
  return [linearToSrgb(rLin), linearToSrgb(gLin), linearToSrgb(bLin)];
}

function parseCssColorDirect(raw: string): [number, number, number] | null {
  const str = String(raw || '').trim();
  if (!str || str.toLowerCase() === 'transparent') return null;
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(str);
  if (hex) {
    const h = hex[1];
    if (h.length === 3 || h.length === 4) {
      if (h.length === 4 && Number.parseInt(h[3] + h[3], 16) === 0) return null;
      return [
        Number.parseInt(h[0] + h[0], 16) / 255,
        Number.parseInt(h[1] + h[1], 16) / 255,
        Number.parseInt(h[2] + h[2], 16) / 255,
      ];
    }
    if (h.length === 8 && Number.parseInt(h.slice(6, 8), 16) === 0) return null;
    return [
      Number.parseInt(h.slice(0, 2), 16) / 255,
      Number.parseInt(h.slice(2, 4), 16) / 255,
      Number.parseInt(h.slice(4, 6), 16) / 255,
    ];
  }
  const rgb = /^rgba?\(\s*(-?(?:\d+(?:\.\d+)?|\.\d+)%?)[,\s]+(-?(?:\d+(?:\.\d+)?|\.\d+)%?)[,\s]+(-?(?:\d+(?:\.\d+)?|\.\d+)%?)(?:(?:\s*,\s*|\s*\/\s*)([^)]+))?\s*\)$/i.exec(str);
  if (rgb) {
    if (rgb[4] !== undefined) {
      const aRaw = rgb[4].trim();
      const aVal = aRaw.endsWith('%') ? Number.parseFloat(aRaw) / 100 : Number.parseFloat(aRaw);
      if (Number.isFinite(aVal) && aVal <= 0) return null;
    }
    const chan = (token: string) => {
      const n = Number.parseFloat(token);
      const norm = token.endsWith('%') ? n / 100 : n / 255;
      return Math.min(1, Math.max(0, norm));
    };
    return [chan(rgb[1]), chan(rgb[2]), chan(rgb[3])];
  }
  if (/^oklch\(/i.test(str)) {
    return parseOklchDirect(str);
  }
  const oklab = /^oklab\(\s*([^\s/)]+)\s+([^\s/)]+)\s+([^\s/)]+)(?:\s*\/\s*([^)]+))?\s*\)$/i.exec(str);
  if (oklab) {
    if (oklab[4] !== undefined) {
      const aRaw = oklab[4].trim();
      const aVal = aRaw.endsWith('%') ? Number.parseFloat(aRaw) / 100 : Number.parseFloat(aRaw);
      if (Number.isFinite(aVal) && aVal <= 0) return null;
    }
    const parseL = (t: string) => (t.toLowerCase() === 'none' ? 0 : t.endsWith('%') ? Number.parseFloat(t) / 100 : Number.parseFloat(t));
    const parseAB = (t: string) => (t.toLowerCase() === 'none' ? 0 : t.endsWith('%') ? (Number.parseFloat(t) / 100) * 0.4 : Number.parseFloat(t));
    const L = Math.min(1, Math.max(0, parseL(oklab[1])));
    const a = parseAB(oklab[2]);
    const b = parseAB(oklab[3]);
    if (Number.isFinite(L) && Number.isFinite(a) && Number.isFinite(b)) {
      const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
      const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
      const s_ = L - 0.0894841775 * a - 1.2914855480 * b;
      const l = l_ * l_ * l_, m = m_ * m_ * m_, s = s_ * s_ * s_;
      return [
        linearToSrgb(+4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
        linearToSrgb(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
        linearToSrgb(-0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s),
      ];
    }
  }
  const srgbFn = /^color\(\s*srgb\s+([^\s/)]+)\s+([^\s/)]+)\s+([^\s/)]+)(?:\s*\/\s*([^)]+))?\s*\)$/i.exec(str);
  if (srgbFn) {
    if (srgbFn[4] !== undefined) {
      const aRaw = srgbFn[4].trim();
      const aVal = aRaw.endsWith('%') ? Number.parseFloat(aRaw) / 100 : Number.parseFloat(aRaw);
      if (Number.isFinite(aVal) && aVal <= 0) return null;
    }
    const parseChan = (t: string) => {
      if (t.toLowerCase() === 'none') return 0;
      const v = t.endsWith('%') ? Number.parseFloat(t) / 100 : Number.parseFloat(t);
      return Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : NaN;
    };
    const r = parseChan(srgbFn[1]), g = parseChan(srgbFn[2]), b = parseChan(srgbFn[3]);
    if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) return [r, g, b];
  }
  return null;
}

export function parseCssRgbFallback(raw: string, fallback: readonly [number, number, number]): [number, number, number] {
  const parsed = parseCssColorDirect(raw) ?? parseDisplayP3Direct(raw);
  return parsed ?? [fallback[0], fallback[1], fallback[2]];
}

export function resolveTokenRgb(
  element: Element,
  spec: string | undefined,
  fallback: readonly [number, number, number],
): [number, number, number] {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return parseCssRgbFallback(spec || '', fallback);
  }
  const trimmed = (spec || '').trim();
  if (!trimmed) return [fallback[0], fallback[1], fallback[2]];

  const cssValue = trimmed.startsWith('--')
    ? window.getComputedStyle(element).getPropertyValue(trimmed).trim()
    : trimmed;
  if (!cssValue || cssValue.toLowerCase() === 'transparent') return [fallback[0], fallback[1], fallback[2]];

  const direct = parseCssColorDirect(cssValue);
  if (direct) return direct;

  let resolvedComputed = '';
  // Ask the CSS engine to compute complex expressions (color-mix, light-dark, var, hsl, named colors).
  if (typeof document.createElement === 'function' && typeof document.documentElement?.appendChild === 'function') {
    try {
      const probeEl = document.createElement('span');
      if (probeEl?.style) {
        probeEl.style.display = 'none';
        probeEl.style.color = 'rgb(1, 2, 3)';
        probeEl.style.color = trimmed.startsWith('--') ? `var(${trimmed})` : cssValue;
        const parent = typeof (element as HTMLElement).appendChild === 'function' ? element : document.documentElement;
        parent.appendChild(probeEl);
        const computed = window.getComputedStyle(probeEl).color;
        if (typeof probeEl.remove === 'function') probeEl.remove();
        if (computed && computed !== 'rgb(1, 2, 3)') {
          resolvedComputed = computed;
          const resolved = parseCssColorDirect(computed);
          if (resolved) return resolved;
        }
      }
    } catch {}
  }

  const canvasCandidate = resolvedComputed || cssValue;
  if (probeCtx === undefined) {
    try {
      const c = document.createElement('canvas');
      c.width = 1;
      c.height = 1;
      probeCtx = c.getContext('2d', { willReadFrequently: true });
    } catch {
      probeCtx = null;
    }
  }
  if (!probeCtx) return parseCssRgbFallback(canvasCandidate, fallback);
  try {
    // Dual-seed guard: if Canvas 2D silently ignores an unsupported CSS Color 4 string,
    // fillStyle stays equal to both seed colors (#000000 and #ffffff) and we return fallback
    // rather than misreading the rejected color as solid black.
    probeCtx.fillStyle = '#000000';
    probeCtx.fillStyle = canvasCandidate;
    const afterBlack = probeCtx.fillStyle;
    probeCtx.fillStyle = '#ffffff';
    probeCtx.fillStyle = canvasCandidate;
    const afterWhite = probeCtx.fillStyle;
    if (afterBlack === '#000000' && afterWhite === '#ffffff') {
      return [fallback[0], fallback[1], fallback[2]];
    }
    probeCtx.clearRect(0, 0, 1, 1);
    probeCtx.fillRect(0, 0, 1, 1);
    const px = probeCtx.getImageData(0, 0, 1, 1).data;
    if (px[3] === 0) return [fallback[0], fallback[1], fallback[2]];
    return [px[0] / 255, px[1] / 255, px[2] / 255];
  } catch {
    return parseCssRgbFallback(canvasCandidate, fallback);
  }
}

interface CompiledProgram {
  program: WebGLProgram;
  vs: WebGLShader;
  fs: WebGLShader;
}

function compileProgram(
  gl: WebGLRenderingContext | WebGL2RenderingContext,
  vertexSrc: string,
  fragmentSrc: string,
): CompiledProgram | null {
  const compile = (type: number, source: string): WebGLShader | null => {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      gl.deleteShader(shader);
      return null;
    }
    return shader;
  };
  const vs = compile(gl.VERTEX_SHADER, vertexSrc);
  const fs = compile(gl.FRAGMENT_SHADER, fragmentSrc);
  if (!vs || !fs) {
    if (vs) gl.deleteShader(vs);
    if (fs) gl.deleteShader(fs);
    return null;
  }
  const program = gl.createProgram();
  if (!program) {
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return null;
  }
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return null;
  }
  return { program, vs, fs };
}

interface PersistedGpuState {
  gl: WebGLRenderingContext | WebGL2RenderingContext;
  compiled: CompiledProgram | null;
  vertexSrc: string;
  fragmentSrc: string;
  buffer: WebGLBuffer | null;
  texture: WebGLTexture | null;
  texWidth: number;
  texHeight: number;
  hasPhotoTexture: boolean;
  uploadedSrc: string;
  elapsed: number;
  ptrX: number;
  ptrY: number;
  hostRef: HTMLElement | null;
  detachHost: (() => void) | null;
  removeSwapListener: (() => void) | null;
  disposeGpu: () => void;
  swapCheckBound: boolean;
  disposed: boolean;
}

type LoseContextExt = {
  loseContext?: () => void;
  restoreContext?: () => void;
};

type PersistedCanvas = HTMLCanvasElement & {
  __baselineShaderState?: PersistedGpuState;
  __baselineScriptLostExt?: LoseContextExt | null;
  __baselineNeedsFreshCanvas?: boolean;
};

interface LiveContextEntry {
  isInView: () => boolean;
  distanceFromViewport: () => number;
  hibernate: (recycleForPool?: boolean) => void;
}

interface RecycledCanvasEntry {
  canvas: PersistedCanvas;
  gl: WebGLRenderingContext | WebGL2RenderingContext;
  isWebgl2: boolean;
}

const liveNonPersistedEntries: LiveContextEntry[] = [];
const livePersistedStates = new Set<PersistedGpuState>();
const recycledCanvasPool: RecycledCanvasEntry[] = [];
const MAX_LIVE_NON_PERSISTED_CONTEXTS = 8;
const HARD_MAX_LIVE_CONTEXTS = 12;
const VIEWPORT_MARGIN_PX = 240;
let poolLifecycleCleanupBound = false;

function loseRecycledEntry(entry: RecycledCanvasEntry): void {
  try {
    const stillAlive = !(typeof entry.gl.isContextLost === 'function' && entry.gl.isContextLost());
    if (stillAlive && typeof entry.gl.getExtension === 'function') {
      const loseExt = entry.gl.getExtension('WEBGL_lose_context') as LoseContextExt | null;
      loseExt?.loseContext?.();
    }
  } catch { /* ignore extension teardown errors */ }
  delete entry.canvas.__baselineShaderState;
  delete entry.canvas.__baselineScriptLostExt;
  delete entry.canvas.__baselineNeedsFreshCanvas;
  delete (entry.canvas as unknown as Record<string, unknown>).__auditSnap;
  delete (entry.canvas as unknown as Record<string, unknown>).__auditSnaps;
}

function drainRecycledCanvasPool(keep = 0): void {
  const target = Math.max(0, keep);
  while (recycledCanvasPool.length > target) {
    const entry = recycledCanvasPool.shift();
    if (entry) loseRecycledEntry(entry);
  }
}

function bindPoolLifecycleCleanup(): void {
  if (poolLifecycleCleanupBound) return;
  poolLifecycleCleanupBound = true;
  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('astro:before-swap', () => drainRecycledCanvasPool(0));
  }
  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('pagehide', () => drainRecycledCanvasPool(0));
  }
}

function popRecycledCanvas(needs300: boolean): RecycledCanvasEntry | null {
  for (let i = recycledCanvasPool.length - 1; i >= 0; i -= 1) {
    const entry = recycledCanvasPool[i];
    let lost = false;
    try {
      lost = Boolean(typeof entry.gl.isContextLost === 'function' && entry.gl.isContextLost());
    } catch {
      lost = true;
    }
    if (lost) {
      recycledCanvasPool.splice(i, 1);
      continue;
    }
    if (needs300 && !entry.isWebgl2) continue;
    recycledCanvasPool.splice(i, 1);
    return entry;
  }
  return null;
}

function removeLiveEntry(entry: LiveContextEntry): void {
  const idx = liveNonPersistedEntries.indexOf(entry);
  if (idx >= 0) liveNonPersistedEntries.splice(idx, 1);
}

function activeLiveContextCount(): number {
  return liveNonPersistedEntries.length + livePersistedStates.size;
}

function totalLiveContextCount(): number {
  return activeLiveContextCount() + recycledCanvasPool.length;
}

function evictOffscreenContextsIfNeeded(
  keep?: LiveContextEntry,
  incomingVisible = false,
  { recycleVictims = true } = {},
): void {
  const countFn = recycleVictims ? activeLiveContextCount : totalLiveContextCount;
  if (countFn() < MAX_LIVE_NON_PERSISTED_CONTEXTS) return;
  if (!recycleVictims && recycledCanvasPool.length > 0) {
    drainRecycledCanvasPool(0);
  }
  for (
    let i = 0;
    i < liveNonPersistedEntries.length && countFn() >= MAX_LIVE_NON_PERSISTED_CONTEXTS;
    i += 1
  ) {
    const cand = liveNonPersistedEntries[i];
    if (cand !== keep && !cand.isInView()) {
      liveNonPersistedEntries.splice(i, 1);
      i -= 1;
      cand.hibernate(recycleVictims);
    }
  }
  // If still at the hard WebGL context ceiling and an on-screen stage needs a slot,
  // evict the furthest non-persisted context so visible stages never starve.
  while (incomingVisible && countFn() >= HARD_MAX_LIVE_CONTEXTS && liveNonPersistedEntries.length > 0) {
    let victimIdx = -1;
    let maxDist = -1;
    for (let i = 0; i < liveNonPersistedEntries.length; i += 1) {
      const cand = liveNonPersistedEntries[i];
      if (cand === keep) continue;
      const dist = cand.distanceFromViewport();
      if (dist > maxDist) {
        maxDist = dist;
        victimIdx = i;
      }
    }
    if (victimIdx < 0) break;
    const [victim] = liveNonPersistedEntries.splice(victimIdx, 1);
    victim.hibernate(recycleVictims);
  }
}

function supportsTextureApi(gl: WebGLRenderingContext | WebGL2RenderingContext): boolean {
  return (
    typeof gl.createTexture === 'function' &&
    typeof gl.bindTexture === 'function' &&
    typeof gl.texImage2D === 'function' &&
    typeof gl.texParameteri === 'function' &&
    typeof gl.uniform1i === 'function'
  );
}

function readPosterImg(hostEl: HTMLElement | null | undefined): HTMLImageElement | null {
  if (!hostEl || typeof hostEl.querySelector !== 'function') return null;
  return hostEl.querySelector<HTMLImageElement>('.shader-surface__poster img');
}

function readPosterSrc(img: HTMLImageElement | null | undefined): string {
  if (!img) return '';
  return img.currentSrc || (typeof img.getAttribute === 'function' ? img.getAttribute('src') : '') || '';
}

function resetToFallbackPixelTexture(
  gl: WebGLRenderingContext | WebGL2RenderingContext,
  state: PersistedGpuState,
): void {
  if (!supportsTextureApi(gl)) return;
  if (!state.texture) {
    state.texture = gl.createTexture();
  }
  if (!state.texture) return;
  gl.bindTexture(gl.TEXTURE_2D, state.texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RGBA,
    1,
    1,
    0,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    new Uint8Array([18, 18, 22, 255]),
  );
  state.texWidth = 1;
  state.texHeight = 1;
  state.hasPhotoTexture = false;
  state.uploadedSrc = '';
}

export function mountShaderSurface(host: HTMLElement, options: ShaderSurfaceOptions = {}): () => void {
  const initialCanvas = host.querySelector<PersistedCanvas>('canvas');
  if (!initialCanvas) return () => {};
  let canvas: PersistedCanvas = initialCanvas;

  const hasImage = Boolean(options.hasImage || host.dataset?.shaderHasImage === 'true');
  const focusUv = parseFocusUv(options.focus ?? host.dataset?.shaderFocus);
  const readShellReducedMotion = (): boolean =>
    Boolean(typeof document !== 'undefined' && document.documentElement?.dataset?.baselineReducedMotion === 'true');
  const readMediaReducedMotion = (): boolean =>
    Boolean(
      typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    );
  const reducedMotion = Boolean(
    readShellReducedMotion() || (options.reducedMotion ?? readMediaReducedMotion()),
  );

  // Zero-WebGL-context fast path while an image poster is under reduced motion; listeners stay attached
  // so disabling reduced motion (or toggling Studio Shell Inspect -> Reduced motion) dynamically hydrates WebGL.
  if (reducedMotion && hasImage) {
    if (host.dataset) {
      delete host.dataset.shaderTextureReady;
      host.dataset.shaderReduced = 'static';
    }
    canvas.__baselineShaderState?.disposeGpu?.();
  } else if (host.dataset) {
    delete host.dataset.shaderReduced;
  }

  const preset: ShaderPresetName =
    options.preset && options.preset in SHADER_PRESETS ? options.preset : 'caustics';
  const maxDpr = Math.min(2, Math.max(1, options.maxDpr ?? 1.5));
  const defaultSpeed = Number.isFinite(options.speed) ? Number(options.speed) : 1;
  const defaultIntensity = Number.isFinite(options.intensity) ? Number(options.intensity) : 1;
  const defaultRigAmplitude = Number.isFinite(options.rigAmplitude) ? Number(options.rigAmplitude) : 0.35;
  const defaultWipeProgress = Number.isFinite(options.wipeProgress) ? Number(options.wipeProgress) : -1;

  const readCssNumber = (prop: string): number | undefined => {
    if (typeof window === 'undefined' || typeof window.getComputedStyle !== 'function') return undefined;
    const readFrom = (target: Element | null | undefined): string => {
      if (!target) return '';
      try {
        return window.getComputedStyle(target)?.getPropertyValue?.(prop)?.trim() || '';
      } catch {
        return '';
      }
    };
    const raw = readFrom(host) || readFrom(typeof document !== 'undefined' ? document.documentElement : null);
    if (!raw || !/^-?(?:\d+\.?\d*|\.\d+)$/.test(raw)) return undefined;
    const n = Number.parseFloat(raw);
    return Number.isFinite(n) ? n : undefined;
  };

  const readDataNumber = (key: string): number | undefined => {
    const raw = host.dataset?.[key];
    if (raw === undefined || raw === '') return undefined;
    const n = Number.parseFloat(raw);
    return Number.isFinite(n) ? n : undefined;
  };

  let colorA = resolveTokenRgb(host, options.colorA || '--color-page', [0.07, 0.07, 0.09]);
  let colorB = resolveTokenRgb(host, options.colorB || '--color-surface', [0.14, 0.14, 0.17]);
  let colorAccent = resolveTokenRgb(host, options.colorAccent || '--color-action', [0.76, 0.48, 0.28]);
  let parallaxScale = 1;
  let activeSpeed = defaultSpeed;
  let activeIntensity = defaultIntensity;
  let activeRigAmplitude = defaultRigAmplitude;
  let activeWipeProgress = defaultWipeProgress;

  const refreshTokens = () => {
    colorA = resolveTokenRgb(host, options.colorA || '--color-page', [0.07, 0.07, 0.09]);
    colorB = resolveTokenRgb(host, options.colorB || '--color-surface', [0.14, 0.14, 0.17]);
    colorAccent = resolveTokenRgb(host, options.colorAccent || '--color-action', [0.76, 0.48, 0.28]);
    const rawParallax = Number.parseFloat(
      window.getComputedStyle(document.documentElement).getPropertyValue('--motion-parallax').trim(),
    );
    parallaxScale = Number.isFinite(rawParallax) ? Math.min(3, Math.max(0, rawParallax)) : 1;
    activeSpeed = readCssNumber('--shader-speed') ?? readDataNumber('shaderSpeed') ?? defaultSpeed;
    activeIntensity = readCssNumber('--shader-intensity') ?? readDataNumber('shaderIntensity') ?? defaultIntensity;
    activeRigAmplitude =
      readCssNumber('--shader-rig-amplitude') ?? readDataNumber('shaderRigAmplitude') ?? defaultRigAmplitude;
    const cssWipe = readCssNumber('--shader-wipe');
    const dataWipe = readDataNumber('shaderWipe');
    // A root-level auto sentinel (--shader-wipe: -1) must not clobber an explicit static component prop (wipeProgress >= 0).
    activeWipeProgress =
      cssWipe !== undefined && (cssWipe >= 0 || dataWipe === undefined || dataWipe < 0)
        ? cssWipe
        : (dataWipe ?? defaultWipeProgress);
  };
  refreshTokens();

  let activePreset: ShaderPresetName = preset;
  const resolveLivePreset = (): ShaderPresetName => {
    const raw = host.dataset?.shaderPreset;
    return raw && raw in SHADER_PRESETS ? (raw as ShaderPresetName) : preset;
  };
  const shaderSourcesFor = (presetName: ShaderPresetName) => {
    const frag = (options.fragment && options.fragment.trim()) || SHADER_PRESETS[presetName];
    const is300 = frag.trimStart().startsWith('#version 300 es');
    return { frag, vert: is300 ? VERTEX_300 : VERTEX_100, is300 };
  };

  const computePageScrollProgress = (): number => {
    const scrollEl = typeof document !== 'undefined' ? document.documentElement : null;
    const scrollH = Number(scrollEl?.scrollHeight);
    const winH = Number(window.innerHeight);
    const sy = Number(window.scrollY);
    if (!Number.isFinite(scrollH) || !Number.isFinite(winH) || !Number.isFinite(sy)) return 0;
    const maxScroll = Math.max(0, scrollH - winH);
    return maxScroll > 0 ? Math.min(1, Math.max(0, sy / maxScroll)) : 0;
  };

  const canDeferOffscreen =
    !options.persist &&
    typeof IntersectionObserver === 'function' &&
    typeof Element !== 'undefined' &&
    host instanceof Element;

  const isNearViewport = (): boolean => {
    if (typeof host.getBoundingClientRect !== 'function') return true;
    const r = host.getBoundingClientRect();
    if (!r) return true;
    if (r.width <= 0 && r.height <= 0) return false;
    const vh = (typeof window !== 'undefined' && Number(window.innerHeight)) || 900;
    return r.bottom >= -VIEWPORT_MARGIN_PX && r.top <= vh + VIEWPORT_MARGIN_PX;
  };

  const distanceFromViewport = (): number => {
    if (typeof host.getBoundingClientRect !== 'function') return 0;
    const r = host.getBoundingClientRect();
    if (!r || (r.width <= 0 && r.height <= 0)) return Number.POSITIVE_INFINITY;
    const vh = (typeof window !== 'undefined' && Number(window.innerHeight)) || 900;
    const center = (r.top + r.bottom) * 0.5;
    return Math.abs(center - vh * 0.5);
  };

  const initialPersisted = options.persist ? canvas.__baselineShaderState : undefined;
  let gpu = undefined as PersistedGpuState | undefined;
  let width = 1;
  let height = 1;
  let savedElapsed = 0;
  let savedPtrX = 0.5;
  let savedPtrY = 0.5;
  let targetPtrX = initialPersisted?.ptrX ?? 0.5;
  let targetPtrY = initialPersisted?.ptrY ?? 0.5;
  let targetPtrVel = 0;
  let ptrVelocity = 0;
  let scrollProgress = computePageScrollProgress();
  let targetVelocity = 0;
  let velocity = 0;
  let lastNow = performance.now();
  let rafId = 0;
  let inView = !canDeferOffscreen || isNearViewport();
  let contextLost = false;
  let contextLostAt = 0;
  let contextLostTimer: ReturnType<typeof setTimeout> | null = null;
  let hostDetached = false;
  let liveReduced = Boolean(reducedMotion);
  let externallyPaused = Boolean(document.documentElement?.dataset?.baselineMotionPaused === 'true');
  let canvasListenerController: AbortController | null = null;
  let detachHostFn: (() => void) | null = null;

  const posterImg = hasImage ? readPosterImg(host) : null;
  let corsFailedSrc = '';

  const setupGeometry = () => {
    if (!gpu?.compiled || !gpu.buffer) return;
    const gl = gpu.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, gpu.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const posLoc = gl.getAttribLocation(gpu.compiled.program, 'a_pos');
    if (posLoc >= 0) {
      gl.enableVertexAttribArray(posLoc);
      gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);
    }
  };

  const applyPreset = (nextPresetName: string | undefined) => {
    if (options.fragment && options.fragment.trim()) return;
    const target: ShaderPresetName =
      nextPresetName && nextPresetName in SHADER_PRESETS ? (nextPresetName as ShaderPresetName) : preset;
    if (target === activePreset && gpu?.compiled) return;
    activePreset = target;
    if (!gpu || gpu.disposed || contextLost) return;
    const { frag: nextFrag, vert: nextVert } = shaderSourcesFor(target);
    const nextCompiled = compileProgram(gpu.gl, nextVert, nextFrag);
    if (!nextCompiled) return;
    if (gpu.compiled) {
      gpu.gl.deleteProgram(gpu.compiled.program);
      gpu.gl.deleteShader(gpu.compiled.vs);
      gpu.gl.deleteShader(gpu.compiled.fs);
    }
    gpu.compiled = nextCompiled;
    gpu.vertexSrc = nextVert;
    gpu.fragmentSrc = nextFrag;
    setupGeometry();
  };

  const syncSize = (): boolean => {
    if (!gpu || gpu.disposed) return false;
    const rect = host.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
    const nextW = Math.max(1, Math.round(rect.width * dpr));
    const nextH = Math.max(1, Math.round(rect.height * dpr));
    const changed = canvas.width !== nextW || canvas.height !== nextH;
    if (changed) {
      canvas.width = nextW;
      canvas.height = nextH;
    }
    width = nextW;
    height = nextH;
    gpu.gl.viewport(0, 0, width, height);
    return changed;
  };

  interface ShaderRedrawDetail {
    time?: number;
    scroll?: number;
    preset?: string;
    wipeProgress?: number;
    rigAmplitude?: number;
    intensity?: number;
    speed?: number;
  }

  const drawFrame = (dtSec: number, overrides?: ShaderRedrawDetail | null) => {
    if (hostDetached || contextLost || !gpu?.compiled || gpu.disposed) return;
    const gl = gpu.gl;
    const canTexture = supportsTextureApi(gl);
    const effectiveSpeed = Number.isFinite(overrides?.speed) ? Number(overrides!.speed) : activeSpeed;
    const effectiveIntensity = Number.isFinite(overrides?.intensity)
      ? Number(overrides!.intensity)
      : activeIntensity;
    const effectiveRigAmplitude = Number.isFinite(overrides?.rigAmplitude)
      ? Number(overrides!.rigAmplitude)
      : activeRigAmplitude;
    const effectiveWipeProgress = Number.isFinite(overrides?.wipeProgress)
      ? Number(overrides!.wipeProgress)
      : activeWipeProgress;
    let resolvedWipeProgress = effectiveWipeProgress;
    if (activePreset === 'wipe' && effectiveWipeProgress < 0) {
      if (liveReduced) {
        resolvedWipeProgress = hasImage ? 1 : 0.5;
      } else if (typeof host.getBoundingClientRect === 'function') {
        const vh = Math.max(1, window.innerHeight || 900);
        const rect = host.getBoundingClientRect();
        if (rect && Number.isFinite(rect.top) && rect.height > 0) {
          const scrollEl = typeof document !== 'undefined' ? document.documentElement : null;
          const scrollH = Number(scrollEl?.scrollHeight);
          const sy = Number(window.scrollY) || 0;
          const maxScroll = Number.isFinite(scrollH) ? Math.max(0, scrollH - vh) : null;
          const minReachableTop = maxScroll !== null ? rect.top + sy - maxScroll : null;
          if (hasImage) {
            const startY = vh * 1.02;
            const endY =
              minReachableTop !== null
                ? Math.min(startY - 1, Math.max(vh * 0.42, minReachableTop + 4))
                : vh * 0.42;
            resolvedWipeProgress = Math.min(1, Math.max(0, (startY - rect.top) / Math.max(1, startY - endY)));
          } else {
            const spanEndTop =
              minReachableTop !== null
                ? Math.min(vh - 1, Math.max(-rect.height, minReachableTop + 4))
                : -rect.height;
            resolvedWipeProgress = Math.min(1, Math.max(0, (vh - rect.top) / Math.max(1, vh - spanEndTop)));
          }
        }
      }
    }

    if (dtSec > 0) {
      gpu.elapsed += dtSec * effectiveSpeed;
      gpu.ptrX += (targetPtrX - gpu.ptrX) * 0.08;
      gpu.ptrY += (targetPtrY - gpu.ptrY) * 0.08;
      ptrVelocity += (targetPtrVel - ptrVelocity) * 0.14;
      targetPtrVel *= 0.88;
      velocity += (targetVelocity - velocity) * 0.12;
      targetVelocity *= 0.92;
    }

    const effectiveTime = Number.isFinite(overrides?.time) ? Number(overrides!.time) : gpu.elapsed;
    const effectiveScroll = Number.isFinite(overrides?.scroll) ? Number(overrides!.scroll) : scrollProgress;

    const p = gpu.compiled.program;
    gl.useProgram(p);
    gl.uniform1f(gl.getUniformLocation(p, 'u_time'), effectiveTime);
    gl.uniform2f(gl.getUniformLocation(p, 'u_resolution'), width, height);
    gl.uniform2f(gl.getUniformLocation(p, 'u_pointer'), gpu.ptrX, gpu.ptrY);
    gl.uniform1f(gl.getUniformLocation(p, 'u_pointer_velocity'), ptrVelocity);
    gl.uniform1f(gl.getUniformLocation(p, 'u_scroll'), effectiveScroll);
    gl.uniform1f(gl.getUniformLocation(p, 'u_velocity'), velocity);
    gl.uniform1f(gl.getUniformLocation(p, 'u_intensity'), effectiveIntensity * parallaxScale);
    gl.uniform1f(gl.getUniformLocation(p, 'u_speed'), effectiveSpeed);
    gl.uniform1f(gl.getUniformLocation(p, 'u_rig_amplitude'), effectiveRigAmplitude);
    gl.uniform1f(gl.getUniformLocation(p, 'u_wipe_progress'), resolvedWipeProgress);
    gl.uniform3f(gl.getUniformLocation(p, 'u_color_a'), colorA[0], colorA[1], colorA[2]);
    gl.uniform3f(gl.getUniformLocation(p, 'u_color_b'), colorB[0], colorB[1], colorB[2]);
    gl.uniform3f(gl.getUniformLocation(p, 'u_color_accent'), colorAccent[0], colorAccent[1], colorAccent[2]);
    if (canTexture && gpu.texture) {
      if (typeof gl.activeTexture === 'function' && gl.TEXTURE0 !== undefined) {
        gl.activeTexture(gl.TEXTURE0);
      }
      gl.bindTexture(gl.TEXTURE_2D, gpu.texture);
      gl.uniform1i(gl.getUniformLocation(p, 'u_texture'), 0);
      gl.uniform2f(gl.getUniformLocation(p, 'u_tex_resolution'), gpu.texWidth, gpu.texHeight);
      gl.uniform2f(gl.getUniformLocation(p, 'u_tex_focus'), focusUv[0], 1 - focusUv[1]);
      gl.uniform1f(gl.getUniformLocation(p, 'u_has_texture'), gpu.hasPhotoTexture ? 1 : 0);
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    host.dataset.shaderReady = 'true';
  };

  const uploadTextureFromSource = (
    source: TexImageSource,
    srcKey: string,
    natW: number,
    natH: number,
    allowCorsRetry: boolean,
  ) => {
    if (hostDetached || contextLost || !gpu || !supportsTextureApi(gpu.gl)) return;
    const gl = gpu.gl;
    try {
      if (!gpu.texture) {
        gpu.texture = gl.createTexture();
      }
      if (!gpu.texture) return;
      gl.bindTexture(gl.TEXTURE_2D, gpu.texture);
      if (typeof gl.pixelStorei === 'function' && gl.UNPACK_FLIP_Y_WEBGL !== undefined) {
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1);
      }
      // WebGL1 NPOT-safe parameters (no mipmaps, CLAMP_TO_EDGE + LINEAR).
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      if (typeof gl.getError === 'function') gl.getError();
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
      if (typeof gl.getError === 'function') {
        const texErr = gl.getError();
        if (texErr && texErr !== (gl.NO_ERROR ?? 0)) {
          throw new Error('texImage2D failed');
        }
      }
      gpu.texWidth = Math.max(1, natW);
      gpu.texHeight = Math.max(1, natH);
      gpu.hasPhotoTexture = true;
      gpu.uploadedSrc = srcKey;
      host.dataset.shaderTextureReady = 'true';
      drawFrame(0);
    } catch {
      if (allowCorsRetry && srcKey && typeof Image === 'function') {
        const retryImg = new Image();
        retryImg.crossOrigin = 'anonymous';
        retryImg.onload = () => {
          if (hostDetached) return;
          uploadTextureFromSource(
            retryImg,
            srcKey,
            retryImg.naturalWidth || natW,
            retryImg.naturalHeight || natH,
            false,
          );
        };
        retryImg.onerror = () => {
          corsFailedSrc = srcKey;
          if (gpu) resetToFallbackPixelTexture(gpu.gl, gpu);
          delete host.dataset.shaderTextureReady;
        };
        retryImg.src = srcKey;
        return;
      }
      corsFailedSrc = srcKey;
      resetToFallbackPixelTexture(gl, gpu);
      delete host.dataset.shaderTextureReady;
    }
  };

  const syncPosterTexture = () => {
    if (!hasImage || !posterImg || hostDetached || contextLost || !gpu || !supportsTextureApi(gpu.gl)) return;
    if (!posterImg.complete || posterImg.naturalWidth <= 0 || posterImg.naturalHeight <= 0) return;
    const currentSrc = readPosterSrc(posterImg);
    if (!currentSrc || currentSrc === corsFailedSrc) return;
    if (gpu.hasPhotoTexture && gpu.uploadedSrc === currentSrc && gpu.texture) {
      host.dataset.shaderTextureReady = 'true';
      return;
    }
    uploadTextureFromSource(posterImg, currentSrc, posterImg.naturalWidth, posterImg.naturalHeight, true);
  };

  const bindPersistedSwapGuard = () => {
    if (!options.persist || !gpu || gpu.swapCheckBound) return;
    gpu.swapCheckBound = true;
    const activeGpu = gpu;
    const onAfterSwap = () => {
      const connected = canvas.isConnected !== undefined ? canvas.isConnected : host.isConnected !== false;
      if (!connected) {
        activeGpu.disposeGpu();
        return;
      }
      // Synchronously reconcile photo VRAM and canvas visibility during astro:after-swap
      // (before View Transition ::view-transition-new snapshots or PageCurtain uncover, and before astro:page-load).
      if (activeGpu.hasPhotoTexture) {
        const incomingHost =
          typeof canvas.closest === 'function' ? canvas.closest<HTMLElement>('[data-shader-surface]') : null;
        const incomingHasImage = incomingHost?.dataset?.shaderHasImage === 'true';
        const incomingImg = incomingHasImage ? readPosterImg(incomingHost) : null;
        const incomingSrc =
          incomingImg && incomingImg.complete && incomingImg.naturalWidth > 0 && incomingImg.naturalHeight > 0
            ? readPosterSrc(incomingImg)
            : '';
        if (incomingHasImage && incomingHost && incomingSrc && incomingSrc === activeGpu.uploadedSrc) {
          if (incomingHost.dataset) incomingHost.dataset.shaderTextureReady = 'true';
        } else {
          resetToFallbackPixelTexture(activeGpu.gl, activeGpu);
          if (!incomingHasImage && typeof activeGpu.gl.clearColor === 'function' && typeof activeGpu.gl.clear === 'function') {
            const ground = incomingHost
              ? resolveTokenRgb(incomingHost, incomingHost.dataset?.shaderColorA || '--color-page', [0.07, 0.07, 0.09])
              : [0.07, 0.07, 0.09];
            activeGpu.gl.clearColor(ground[0], ground[1], ground[2], 1);
            activeGpu.gl.clear(activeGpu.gl.COLOR_BUFFER_BIT);
          }
        }
      }
    };
    activeGpu.removeSwapListener = () => {
      document.removeEventListener?.('astro:after-swap', onAfterSwap);
      document.removeEventListener?.('baseline:behaviours-refresh', onAfterSwap);
    };
    document.addEventListener('astro:after-swap', onAfterSwap);
    document.addEventListener('baseline:behaviours-refresh', onAfterSwap);
  };

  let updateLoop: () => void = () => {};
  let scheduleContextRecovery: () => void = () => {};

  const clearContextLostTimer = () => {
    if (contextLostTimer !== null) {
      clearTimeout(contextLostTimer);
      contextLostTimer = null;
    }
  };

  const bindCanvasContextListeners = (targetCanvas: PersistedCanvas) => {
    canvasListenerController?.abort();
    const ctrl = new AbortController();
    canvasListenerController = ctrl;
    targetCanvas.addEventListener(
      'webglcontextlost',
      (event) => {
        event.preventDefault();
        if (gpu?.disposed) return;
        contextLost = true;
        contextLostAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
        if (gpu) {
          gpu.texture = null;
          gpu.hasPhotoTexture = false;
          gpu.uploadedSrc = '';
        }
        delete host.dataset.shaderTextureReady;
        delete host.dataset.shaderReady;
        updateLoop();
        scheduleContextRecovery();
      },
      { signal: ctrl.signal },
    );
    targetCanvas.addEventListener(
      'webglcontextrestored',
      () => {
        clearContextLostTimer();
        if (!gpu || gpu.disposed || hostDetached) return;
        contextLost = false;
        contextLostAt = 0;
        gpu.compiled = compileProgram(gpu.gl, gpu.vertexSrc, gpu.fragmentSrc);
        gpu.buffer = gpu.gl.createBuffer();
        gpu.texture = null;
        resetToFallbackPixelTexture(gpu.gl, gpu);
        setupGeometry();
        syncSize();
        syncPosterTexture();
        drawFrame(0);
        updateLoop();
      },
      { signal: ctrl.signal },
    );
  };

  const releaseGlState = (
    state: PersistedGpuState,
    targetCanvas: PersistedCanvas,
    detachObservers: boolean,
    recycleForPool = false,
  ) => {
    if (state.disposed) return;
    state.disposed = true;
    livePersistedStates.delete(state);
    if (detachObservers) {
      state.detachHost?.();
    }
    state.detachHost = null;
    state.removeSwapListener?.();
    state.removeSwapListener = null;
    state.swapCheckBound = false;
    if (state.hostRef?.dataset) {
      delete state.hostRef.dataset.shaderTextureReady;
      delete state.hostRef.dataset.shaderReady;
    }
    state.hostRef = null;
    if (targetCanvas.__baselineShaderState === state) {
      delete targetCanvas.__baselineShaderState;
    }
    let lost = false;
    try {
      lost = Boolean(typeof state.gl.isContextLost === 'function' && state.gl.isContextLost());
    } catch {
      lost = true;
    }
    if (lost) {
      targetCanvas.__baselineNeedsFreshCanvas = true;
    } else {
      if (state.compiled) {
        state.gl.deleteProgram(state.compiled.program);
        state.gl.deleteShader(state.compiled.vs);
        state.gl.deleteShader(state.compiled.fs);
      }
      if (state.buffer) {
        state.gl.deleteBuffer(state.buffer);
      }
      if (state.texture && typeof state.gl.deleteTexture === 'function') {
        state.gl.deleteTexture(state.texture);
      }
      const canRecycleDomCanvas =
        recycleForPool &&
        !targetCanvas.__baselineNeedsFreshCanvas &&
        typeof Element !== 'undefined' &&
        targetCanvas instanceof Element &&
        Boolean(targetCanvas.parentNode) &&
        typeof targetCanvas.cloneNode === 'function' &&
        typeof targetCanvas.replaceWith === 'function' &&
        recycledCanvasPool.length < MAX_LIVE_NON_PERSISTED_CONTEXTS;
      if (canRecycleDomCanvas) {
        bindPoolLifecycleCleanup();
        const placeholder = targetCanvas.cloneNode(false) as PersistedCanvas;
        delete placeholder.__baselineShaderState;
        delete placeholder.__baselineScriptLostExt;
        delete placeholder.__baselineNeedsFreshCanvas;
        delete (placeholder as unknown as Record<string, unknown>).__auditSnap;
        delete (placeholder as unknown as Record<string, unknown>).__auditSnaps;
        targetCanvas.replaceWith(placeholder);
        canvas = placeholder;
        delete targetCanvas.__baselineShaderState;
        delete targetCanvas.__baselineScriptLostExt;
        delete targetCanvas.__baselineNeedsFreshCanvas;
        delete (targetCanvas as unknown as Record<string, unknown>).__auditSnap;
        delete (targetCanvas as unknown as Record<string, unknown>).__auditSnaps;
        const isWebgl2 =
          typeof WebGL2RenderingContext !== 'undefined' && state.gl instanceof WebGL2RenderingContext;
        recycledCanvasPool.push({ canvas: targetCanvas, gl: state.gl, isWebgl2 });
      } else {
        try {
          const stillAlive = !(typeof state.gl.isContextLost === 'function' && state.gl.isContextLost());
          if (stillAlive && typeof state.gl.getExtension === 'function') {
            const loseExt = state.gl.getExtension('WEBGL_lose_context') as LoseContextExt | null;
            if (loseExt?.loseContext) {
              targetCanvas.__baselineScriptLostExt = loseExt;
              loseExt.loseContext();
            }
          }
        } catch { /* ignore extension teardown errors */ }
      }
    }
    state.compiled = null;
    state.buffer = null;
    state.texture = null;
    state.hasPhotoTexture = false;
    state.uploadedSrc = '';
  };

  const liveEntry: LiveContextEntry = {
    isInView: () => (canDeferOffscreen ? isNearViewport() : inView),
    distanceFromViewport,
    hibernate: (recycleForPool = true) => {
      if (options.persist || !gpu || gpu.disposed) return;
      clearContextLostTimer();
      removeLiveEntry(liveEntry);
      savedElapsed = gpu.elapsed;
      savedPtrX = gpu.ptrX;
      savedPtrY = gpu.ptrY;
      canvasListenerController?.abort();
      canvasListenerController = null;
      const prev = gpu;
      const prevCanvas = canvas;
      gpu = undefined;
      contextLost = false;
      contextLostAt = 0;
      releaseGlState(prev, prevCanvas, false, recycleForPool);
      updateLoop();
    },
  };

  const ensureGpu = (): boolean => {
    if (hostDetached || (liveReduced && hasImage)) return false;
    if (gpu && !gpu.disposed) {
      if (contextLost) {
        const nowTs = typeof performance !== 'undefined' ? performance.now() : Date.now();
        if (canvas.__baselineNeedsFreshCanvas || nowTs - contextLostAt >= 200) {
          canvas.__baselineNeedsFreshCanvas = true;
          if (options.persist) {
            clearContextLostTimer();
            savedElapsed = gpu.elapsed;
            savedPtrX = gpu.ptrX;
            savedPtrY = gpu.ptrY;
            canvasListenerController?.abort();
            canvasListenerController = null;
            const prev = gpu;
            gpu = undefined;
            contextLost = false;
            contextLostAt = 0;
            releaseGlState(prev, canvas, false);
          } else {
            liveEntry.hibernate();
          }
        } else {
          return true;
        }
      } else {
        return true;
      }
    }

    const { frag: fragmentSrc, vert: vertexSrc, is300: needs300 } = shaderSourcesFor(activePreset);
    const existingPersisted = options.persist ? canvas.__baselineShaderState : undefined;
    if (existingPersisted && !existingPersisted.disposed) {
      gpu = existingPersisted;
      livePersistedStates.add(gpu);
      gpu.detachHost?.();
      gpu.detachHost = detachHostFn;
      gpu.hostRef = host;
      targetPtrX = gpu.ptrX;
      targetPtrY = gpu.ptrY;
      const isLost = typeof gpu.gl.isContextLost === 'function' && gpu.gl.isContextLost();
      const programInvalidated =
        !isLost &&
        Boolean(
          gpu.compiled &&
            typeof gpu.gl.isProgram === 'function' &&
            !gpu.gl.isProgram(gpu.compiled.program),
        );
      contextLost = isLost;
      if (isLost) {
        gpu.compiled = null;
        gpu.buffer = null;
        gpu.texture = null;
        gpu.texWidth = 1;
        gpu.texHeight = 1;
        gpu.hasPhotoTexture = false;
        gpu.uploadedSrc = '';
        gpu.vertexSrc = vertexSrc;
        gpu.fragmentSrc = fragmentSrc;
        if (host.dataset) delete host.dataset.shaderTextureReady;
      } else if (programInvalidated) {
        gpu.compiled = compileProgram(gpu.gl, vertexSrc, fragmentSrc);
        gpu.vertexSrc = vertexSrc;
        gpu.fragmentSrc = fragmentSrc;
        gpu.buffer = gpu.gl.createBuffer();
        gpu.texture = null;
        resetToFallbackPixelTexture(gpu.gl, gpu);
        if (host.dataset) delete host.dataset.shaderTextureReady;
        setupGeometry();
      } else {
        const sameFrag = gpu.fragmentSrc === fragmentSrc && Boolean(gpu.compiled);
        if (!sameFrag) {
          const nextCompiled = compileProgram(gpu.gl, vertexSrc, fragmentSrc);
          if (nextCompiled) {
            if (gpu.compiled) {
              gpu.gl.deleteProgram(gpu.compiled.program);
              gpu.gl.deleteShader(gpu.compiled.vs);
              gpu.gl.deleteShader(gpu.compiled.fs);
            }
            gpu.compiled = nextCompiled;
            gpu.vertexSrc = vertexSrc;
            gpu.fragmentSrc = fragmentSrc;
          }
        }
        if (!gpu.buffer) {
          gpu.buffer = gpu.gl.createBuffer();
        }
        if (!gpu.texture) {
          resetToFallbackPixelTexture(gpu.gl, gpu);
        }
        if (gpu.hasPhotoTexture) {
          const nextImg = hasImage ? readPosterImg(host) : null;
          const nextSrc =
            nextImg && nextImg.complete && nextImg.naturalWidth > 0 && nextImg.naturalHeight > 0
              ? readPosterSrc(nextImg)
              : '';
          if (!hasImage || !nextSrc || nextSrc !== gpu.uploadedSrc) {
            resetToFallbackPixelTexture(gpu.gl, gpu);
          }
        }
        setupGeometry();
      }
      bindCanvasContextListeners(canvas);
      syncSize();
      if (hasImage) syncPosterTexture();
      bindPersistedSwapGuard();
      return true;
    }

    const incomingVisible = options.persist || !canDeferOffscreen || isNearViewport();
    evictOffscreenContextsIfNeeded(liveEntry, incomingVisible, { recycleVictims: !options.persist });
    if (!options.persist && activeLiveContextCount() >= HARD_MAX_LIVE_CONTEXTS) {
      return false;
    }
    let recycled: RecycledCanvasEntry | null = null;
    let prevPlaceholder: PersistedCanvas | null = null;
    if (
      !options.persist &&
      typeof Element !== 'undefined' &&
      canvas instanceof Element &&
      Boolean(canvas.parentNode) &&
      typeof canvas.replaceWith === 'function'
    ) {
      recycled = popRecycledCanvas(needs300);
      if (recycled) {
        prevPlaceholder = canvas;
        // Synchronize host-specific attributes cleanly onto the recycled canvas.
        recycled.canvas.className = prevPlaceholder.className;
        const ariaHidden = prevPlaceholder.getAttribute('aria-hidden');
        if (ariaHidden !== null) recycled.canvas.setAttribute('aria-hidden', ariaHidden);
        else recycled.canvas.removeAttribute('aria-hidden');
        if (prevPlaceholder.style && recycled.canvas.style) {
          recycled.canvas.style.cssText = prevPlaceholder.style.cssText;
        }
        delete recycled.canvas.__baselineShaderState;
        delete recycled.canvas.__baselineScriptLostExt;
        delete recycled.canvas.__baselineNeedsFreshCanvas;
        delete (recycled.canvas as unknown as Record<string, unknown>).__auditSnap;
        delete (recycled.canvas as unknown as Record<string, unknown>).__auditSnaps;
        prevPlaceholder.replaceWith(recycled.canvas);
        canvas = recycled.canvas;
      }
    }
    if (!recycled) {
      // Creating a brand-new WebGL context: free any pooled idle contexts first so total browser contexts stay bounded.
      if (totalLiveContextCount() >= MAX_LIVE_NON_PERSISTED_CONTEXTS) {
        drainRecycledCanvasPool(0);
        evictOffscreenContextsIfNeeded(liveEntry, incomingVisible, { recycleVictims: false });
      }
      if (!options.persist && totalLiveContextCount() >= HARD_MAX_LIVE_CONTEXTS) {
        return false;
      }
    }
    if (!recycled && (canvas.__baselineScriptLostExt || canvas.__baselineNeedsFreshCanvas)) {
      if (typeof canvas.cloneNode === 'function' && typeof canvas.replaceWith === 'function') {
        const fresh = canvas.cloneNode(false) as PersistedCanvas;
        delete fresh.__baselineShaderState;
        delete fresh.__baselineScriptLostExt;
        delete fresh.__baselineNeedsFreshCanvas;
        canvas.replaceWith(fresh);
        canvas = fresh;
      } else {
        try {
          canvas.__baselineScriptLostExt?.restoreContext?.();
        } catch { /* ignore extension restore errors */ }
        delete canvas.__baselineScriptLostExt;
        delete canvas.__baselineNeedsFreshCanvas;
      }
    }
    const activeCanvas = canvas;
    const attrs: WebGLContextAttributes = {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'low-power',
      preserveDrawingBuffer: true,
    };
    const gl =
      recycled?.gl ||
      (activeCanvas.getContext('webgl2', attrs) as WebGL2RenderingContext | null) ||
      (!needs300 ? (activeCanvas.getContext('webgl', attrs) as WebGLRenderingContext | null) : null);
    if (!gl) return false;

    const isLost = typeof gl.isContextLost === 'function' && gl.isContextLost();
    contextLost = isLost;
    const compiled = isLost ? null : compileProgram(gl, vertexSrc, fragmentSrc);
    if (!compiled && !isLost) {
      if (host.dataset) delete host.dataset.shaderTextureReady;
      if (recycled && prevPlaceholder) {
        try {
          if (typeof recycled.canvas.replaceWith === 'function') {
            recycled.canvas.replaceWith(prevPlaceholder);
            canvas = prevPlaceholder;
          }
        } catch { /* ignore DOM restore errors */ }
        if (recycledCanvasPool.length < MAX_LIVE_NON_PERSISTED_CONTEXTS) {
          recycledCanvasPool.push(recycled);
        } else {
          loseRecycledEntry(recycled);
        }
      }
      return false;
    }

    const buffer = isLost ? null : gl.createBuffer();
    const state: PersistedGpuState = {
      gl,
      compiled,
      vertexSrc,
      fragmentSrc,
      buffer,
      texture: null,
      texWidth: 1,
      texHeight: 1,
      hasPhotoTexture: false,
      uploadedSrc: '',
      elapsed: savedElapsed,
      ptrX: savedPtrX,
      ptrY: savedPtrY,
      hostRef: host,
      detachHost: detachHostFn,
      removeSwapListener: null,
      swapCheckBound: false,
      disposed: false,
      disposeGpu: () => {
        removeLiveEntry(liveEntry);
        releaseGlState(state, activeCanvas, true);
      },
    };
    if (!isLost) {
      resetToFallbackPixelTexture(gl, state);
    } else if (host.dataset) {
      delete host.dataset.shaderTextureReady;
    }
    gpu = state;
    if (options.persist) {
      activeCanvas.__baselineShaderState = state;
      livePersistedStates.add(state);
    } else {
      removeLiveEntry(liveEntry);
      liveNonPersistedEntries.push(liveEntry);
    }
    setupGeometry();
    bindCanvasContextListeners(activeCanvas);
    syncSize();
    if (hasImage) syncPosterTexture();
    bindPersistedSwapGuard();
    return true;
  };

  scheduleContextRecovery = () => {
    clearContextLostTimer();
    if (hostDetached || !contextLost || typeof setTimeout !== 'function') return;
    if (canDeferOffscreen && !isNearViewport()) return;
    contextLostTimer = setTimeout(() => {
      contextLostTimer = null;
      if (hostDetached || !contextLost) return;
      if (canDeferOffscreen && !isNearViewport()) return;
      canvas.__baselineNeedsFreshCanvas = true;
      if (ensureGpu() && !rafId) drawFrame(0);
      updateLoop();
    }, 240);
  };

  if (inView && !(liveReduced && hasImage)) {
    if (ensureGpu()) drawFrame(0);
  }

  const onShaderRedraw = (event?: Event) => {
    if (hostDetached) return;
    const detail = (event as CustomEvent<ShaderRedrawDetail | null> | undefined)?.detail;
    if (detail) {
      if (Number.isFinite(detail.scroll)) {
        scrollProgress = Math.min(1, Math.max(0, Number(detail.scroll)));
      }
      if (Number.isFinite(detail.time)) {
        const nextTime = Math.max(0, Number(detail.time));
        savedElapsed = nextTime;
        if (gpu) gpu.elapsed = nextTime;
      }
    }
    refreshTokens();
    const requestedPreset =
      detail && typeof detail.preset === 'string' && detail.preset in SHADER_PRESETS
        ? (detail.preset as ShaderPresetName)
        : resolveLivePreset();
    if (!gpu || gpu.disposed) {
      activePreset = requestedPreset;
      if (!canDeferOffscreen || isNearViewport()) {
        inView = true;
        ensureGpu();
        updateLoop();
      }
    }
    if (!gpu || gpu.disposed) return;
    applyPreset(requestedPreset);
    syncSize();
    syncPosterTexture();
    drawFrame(0, detail ?? undefined);
  };

  const shouldAnimate = () =>
    !liveReduced && !externallyPaused && !hostDetached && !contextLost && Boolean(gpu && !gpu.disposed) && inView && document.visibilityState !== 'hidden';

  const tick = (now: number) => {
    rafId = 0;
    if (!shouldAnimate()) return;
    const livePreset = resolveLivePreset();
    if (activePreset !== livePreset) {
      applyPreset(livePreset);
    }
    const dt = Math.min(0.05, Math.max(0, (now - lastNow) / 1000));
    lastNow = now;
    drawFrame(dt);
    rafId = window.requestAnimationFrame(tick);
  };

  updateLoop = () => {
    if (shouldAnimate() && !rafId) {
      lastNow = performance.now();
      rafId = window.requestAnimationFrame(tick);
    } else if (!shouldAnimate() && rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
  };

  const localController = new AbortController();
  const activeSignal = localController.signal;
  if (options.signal && !options.persist) {
    if (options.signal.aborted) {
      removeLiveEntry(liveEntry);
      gpu?.disposeGpu();
      return () => {};
    }
    options.signal.addEventListener(
      'abort',
      () => {
        removeLiveEntry(liveEntry);
        detachHostFn?.();
        gpu?.disposeGpu();
      },
      { once: true },
    );
  }

  if (posterImg && typeof posterImg.addEventListener === 'function') {
    posterImg.addEventListener(
      'load',
      () => {
        syncPosterTexture();
      },
      { signal: activeSignal },
    );
  }

  window.addEventListener(
    'pointermove',
    (event: PointerEvent) => {
      if (hostDetached || !inView || liveReduced || externallyPaused || !gpu || gpu.disposed) return;
      const rect = host.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const nextX = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
      const nextY = 1 - Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height));
      const dx = nextX - targetPtrX;
      const dy = nextY - targetPtrY;
      targetPtrVel = Math.min(1.5, targetPtrVel + Math.hypot(dx, dy) * 3.2);
      targetPtrX = nextX;
      targetPtrY = nextY;
    },
    { passive: true, signal: activeSignal },
  );

  let sawLenis = false;
  window.addEventListener(
    'baseline:lenis',
    (event: Event) => {
      sawLenis = true;
      const detail = (event as CustomEvent<{ velocity?: number; progress?: number }>).detail;
      if (detail) {
        if (Number.isFinite(detail.velocity)) targetVelocity = Number(detail.velocity);
        if (Number.isFinite(detail.progress)) scrollProgress = Number(detail.progress);
      }
      const near = isNearViewport();
      if ((!gpu || gpu.disposed || contextLost) && near) {
        inView = true;
        if (ensureGpu() && !rafId) drawFrame(0);
        updateLoop();
      } else if (canDeferOffscreen && inView && !near) {
        inView = false;
        updateLoop();
      }
    },
    { signal: activeSignal },
  );

  let lastY = window.scrollY;
  window.addEventListener(
    'scroll',
    () => {
      const smooth = (window as Window & { smoothScroll?: { isStopped?: boolean } }).smoothScroll;
      if (sawLenis && smooth && !smooth.isStopped) return;
      const near = isNearViewport();
      if ((!gpu || gpu.disposed || contextLost) && near) {
        inView = true;
        if (ensureGpu() && !rafId) drawFrame(0);
        updateLoop();
      } else if (canDeferOffscreen && inView && !near) {
        inView = false;
        updateLoop();
      }
      if (liveReduced) return;
      const dy = window.scrollY - lastY;
      lastY = window.scrollY;
      const maxScroll = Math.max(1, (document.documentElement?.scrollHeight || 0) - (window.innerHeight || 0));
      scrollProgress = Math.min(1, Math.max(0, window.scrollY / maxScroll));
      targetVelocity = dy;
    },
    { passive: true, signal: activeSignal },
  );

  window.addEventListener(
    'baseline:tune',
    () => {
      refreshTokens();
      drawFrame(0);
    },
    { signal: activeSignal },
  );

  window.addEventListener(
    'baseline:motion-pause',
    (event: Event) => {
      const detail = (event as CustomEvent<{ paused?: boolean }>).detail;
      const nextPaused =
        detail && typeof detail.paused === 'boolean'
          ? detail.paused
          : Boolean(document.documentElement?.dataset?.baselineMotionPaused === 'true');
      externallyPaused = nextPaused;
      if (externallyPaused) {
        drawFrame(0);
      }
      updateLoop();
    },
    { signal: activeSignal },
  );

  window.addEventListener(
    'baseline:shader-redraw',
    onShaderRedraw,
    { signal: activeSignal },
  );

  document.addEventListener('visibilitychange', updateLoop, { signal: activeSignal });

  const applyReducedMotionState = (nextReduced: boolean) => {
    if (hostDetached || liveReduced === nextReduced) return;
    liveReduced = nextReduced;
    if (liveReduced && hasImage) {
      if (host.dataset) {
        delete host.dataset.shaderTextureReady;
        host.dataset.shaderReduced = 'static';
      }
      if (!options.persist && gpu && !gpu.disposed) {
        liveEntry.hibernate(false);
      } else {
        updateLoop();
      }
      return;
    }
    if (host.dataset) {
      delete host.dataset.shaderReduced;
    }
    if (!liveReduced && (!gpu || gpu.disposed) && (!canDeferOffscreen || isNearViewport())) {
      inView = true;
      ensureGpu();
    }
    if (gpu && !gpu.disposed) {
      if (hasImage) syncPosterTexture();
      drawFrame(0);
    }
    updateLoop();
  };

  if (typeof window !== 'undefined') {
    window.addEventListener(
      'baseline:reduced-motion',
      (event: Event) => {
        const detail = (event as CustomEvent<{ reduced?: boolean }>).detail;
        const shellForced =
          detail && typeof detail.reduced === 'boolean' ? detail.reduced : readShellReducedMotion();
        const baseReduced = options.reducedMotion !== undefined ? Boolean(options.reducedMotion) : readMediaReducedMotion();
        applyReducedMotionState(Boolean(shellForced || baseReduced));
      },
      { signal: activeSignal },
    );
    if (typeof window.matchMedia === 'function') {
      const rmMedia = window.matchMedia('(prefers-reduced-motion: reduce)');
      rmMedia.addEventListener?.(
        'change',
        () => {
          const baseReduced = options.reducedMotion !== undefined ? Boolean(options.reducedMotion) : rmMedia.matches;
          applyReducedMotionState(Boolean(readShellReducedMotion() || baseReduced));
        },
        { signal: activeSignal },
      );
    }
  }

  const resizeObserver = typeof ResizeObserver === 'function'
    ? new ResizeObserver(() => {
        if (hostDetached) return;
        const near = !canDeferOffscreen || isNearViewport();
        if (!gpu || gpu.disposed) {
          if (near && !(liveReduced && hasImage)) {
            inView = true;
            if (ensureGpu() && !rafId) drawFrame(0);
            updateLoop();
          }
          return;
        }
        const changed = syncSize();
        syncPosterTexture();
        if (changed && !rafId) drawFrame(0);
      })
    : null;
  if (resizeObserver && typeof Element !== 'undefined' && host instanceof Element) {
    resizeObserver.observe(host);
  }
  window.addEventListener(
    'resize',
    () => {
      if (!gpu || gpu.disposed) return;
      const changed = syncSize();
      if (changed && !rafId) drawFrame(0);
    },
    { passive: true, signal: activeSignal },
  );

  const themeObserver = typeof MutationObserver === 'function'
    ? new MutationObserver(() => {
        refreshTokens();
        if (!gpu || gpu.disposed) return;
        applyPreset(resolveLivePreset());
        if (!rafId) drawFrame(0);
      })
    : null;
  if (themeObserver && typeof Node !== 'undefined') {
    if (document.documentElement instanceof Node) {
      themeObserver.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['data-surface', 'data-palette', 'data-theme', 'class', 'style'],
      });
    }
    if (host instanceof Node) {
      themeObserver.observe(host, {
        attributes: true,
        attributeFilter: ['data-shader-preset', 'data-ground', 'data-surface', 'style'],
      });
      const groundAncestor = typeof host.closest === 'function' ? host.closest('[data-ground], [data-surface]') : null;
      if (groundAncestor && groundAncestor !== host && groundAncestor !== document.documentElement && groundAncestor instanceof Node) {
        themeObserver.observe(groundAncestor, {
          attributes: true,
          attributeFilter: ['data-ground', 'data-surface', 'style'],
        });
      }
    }
  }

  const intersectionObserver = typeof IntersectionObserver === 'function'
    ? new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (entry.target === host) {
              inView = entry.isIntersecting;
              if (entry.isIntersecting) {
                if (ensureGpu() && !rafId) drawFrame(0);
                syncPosterTexture();
              } else if (contextLost && !options.persist && gpu && !gpu.disposed) {
                canvas.__baselineNeedsFreshCanvas = true;
                liveEntry.hibernate();
              }
              updateLoop();
            }
          }
        },
        { rootMargin: '240px 0px', threshold: 0.01 },
      )
    : null;
  if (intersectionObserver) {
    try {
      intersectionObserver.observe(host);
    } catch { /* synthetic unit-test host without Element brand */ }
  }

  updateLoop();

  const detachHost = () => {
    if (hostDetached) return;
    hostDetached = true;
    clearContextLostTimer();
    localController.abort();
    canvasListenerController?.abort();
    canvasListenerController = null;
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
    resizeObserver?.disconnect();
    themeObserver?.disconnect();
    intersectionObserver?.disconnect();
  };

  detachHostFn = detachHost;
  if (gpu) {
    gpu.detachHost = detachHost;
  }

  if (options.persist) {
    bindPersistedSwapGuard();
    return detachHost;
  }

  return () => {
    removeLiveEntry(liveEntry);
    detachHost();
    gpu?.disposeGpu();
    if (activeLiveContextCount() === 0 && recycledCanvasPool.length > 0) {
      drainRecycledCanvasPool(0);
    }
  };
}
