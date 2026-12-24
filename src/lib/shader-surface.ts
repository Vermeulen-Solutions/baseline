/**
 * Lightweight zero-dependency WebGL2 / WebGL1 fragment-shader surface runtime (~3.6 KB).
 * Couples atmospheric backgrounds to CSS design tokens (including OKLCH), pointer proximity,
 * and Lenis / native scroll velocity, while pausing offscreen or under prefers-reduced-motion.
 */

export type ShaderPresetName = 'caustics' | 'wash' | 'cloth' | 'grain';

export interface ShaderSurfaceOptions {
  preset?: ShaderPresetName;
  fragment?: string;
  colorA?: string;
  colorB?: string;
  colorAccent?: string;
  speed?: number;
  intensity?: number;
  maxDpr?: number;
  reducedMotion?: boolean;
  persist?: boolean;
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
uniform float u_scroll;
uniform float u_velocity;
uniform float u_intensity;
uniform vec3 u_color_a;
uniform vec3 u_color_b;
uniform vec3 u_color_accent;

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
};

let probeCtx: CanvasRenderingContext2D | null | undefined;

export function parseCssRgbFallback(raw: string, fallback: readonly [number, number, number]): [number, number, number] {
  const str = String(raw || '').trim();
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(str);
  if (hex) {
    const h = hex[1];
    if (h.length === 3) {
      return [
        Number.parseInt(h[0] + h[0], 16) / 255,
        Number.parseInt(h[1] + h[1], 16) / 255,
        Number.parseInt(h[2] + h[2], 16) / 255,
      ];
    }
    return [
      Number.parseInt(h.slice(0, 2), 16) / 255,
      Number.parseInt(h.slice(2, 4), 16) / 255,
      Number.parseInt(h.slice(4, 6), 16) / 255,
    ];
  }
  const rgb = /^rgba?\(\s*(\d+(?:\.\d+)?)[,\s]+(\d+(?:\.\d+)?)[,\s]+(\d+(?:\.\d+)?)/i.exec(str);
  if (rgb) {
    return [
      Math.min(1, Math.max(0, Number(rgb[1]) / 255)),
      Math.min(1, Math.max(0, Number(rgb[2]) / 255)),
      Math.min(1, Math.max(0, Number(rgb[3]) / 255)),
    ];
  }
  return [fallback[0], fallback[1], fallback[2]];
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
  const cssValue = trimmed.startsWith('--')
    ? window.getComputedStyle(element).getPropertyValue(trimmed).trim()
    : trimmed;
  if (!cssValue) return [fallback[0], fallback[1], fallback[2]];

  const direct = /^#|^rgba?\(/i.test(cssValue) ? parseCssRgbFallback(cssValue, fallback) : null;
  if (direct) return direct;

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
  if (!probeCtx) return parseCssRgbFallback(cssValue, fallback);
  try {
    probeCtx.clearRect(0, 0, 1, 1);
    probeCtx.fillStyle = '#000000';
    probeCtx.fillStyle = cssValue;
    probeCtx.fillRect(0, 0, 1, 1);
    const px = probeCtx.getImageData(0, 0, 1, 1).data;
    return [px[0] / 255, px[1] / 255, px[2] / 255];
  } catch {
    return parseCssRgbFallback(cssValue, fallback);
  }
}

function compileProgram(
  gl: WebGLRenderingContext | WebGL2RenderingContext,
  vertexSrc: string,
  fragmentSrc: string,
): { program: WebGLProgram; vs: WebGLShader; fs: WebGLShader } | null {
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

type PersistedHost = HTMLElement & {
  __baselineShaderCleanup?: () => void;
  __baselineShaderTime?: number;
};

export function mountShaderSurface(host: HTMLElement, options: ShaderSurfaceOptions = {}): () => void {
  const persistedHost = host as PersistedHost;
  if (options.persist && persistedHost.__baselineShaderCleanup) {
    return () => {};
  }

  const canvas = host.querySelector<HTMLCanvasElement>('canvas');
  if (!canvas) return () => {};

  const preset: ShaderPresetName =
    options.preset && options.preset in SHADER_PRESETS ? options.preset : 'caustics';
  const fragmentSrc = (options.fragment && options.fragment.trim()) || SHADER_PRESETS[preset];
  const needs300 = fragmentSrc.trimStart().startsWith('#version 300 es');

  const attrs: WebGLContextAttributes = {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: 'low-power',
    preserveDrawingBuffer: false,
  };

  const gl =
    (canvas.getContext('webgl2', attrs) as WebGL2RenderingContext | null) ||
    (!needs300 ? (canvas.getContext('webgl', attrs) as WebGLRenderingContext | null) : null);
  if (!gl) return () => {};

  const vertexSrc = needs300 ? VERTEX_300 : VERTEX_100;
  let compiled = compileProgram(gl, vertexSrc, fragmentSrc);
  if (!compiled) return () => {};

  let buffer: WebGLBuffer | null = gl.createBuffer();
  const setupGeometry = () => {
    if (!compiled || !buffer) return;
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const posLoc = gl.getAttribLocation(compiled.program, 'a_pos');
    if (posLoc >= 0) {
      gl.enableVertexAttribArray(posLoc);
      gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);
    }
  };
  setupGeometry();

  const maxDpr = Math.min(2, Math.max(1, options.maxDpr ?? 1.5));
  const baseSpeed = Number.isFinite(options.speed) ? Number(options.speed) : 1;
  const baseIntensity = Number.isFinite(options.intensity) ? Number(options.intensity) : 1;

  let colorA = resolveTokenRgb(host, options.colorA || '--color-page', [0.07, 0.07, 0.09]);
  let colorB = resolveTokenRgb(host, options.colorB || '--color-surface', [0.14, 0.14, 0.17]);
  let colorAccent = resolveTokenRgb(host, options.colorAccent || '--color-action', [0.76, 0.48, 0.28]);
  let parallaxScale = 1;

  const refreshTokens = () => {
    colorA = resolveTokenRgb(host, options.colorA || '--color-page', [0.07, 0.07, 0.09]);
    colorB = resolveTokenRgb(host, options.colorB || '--color-surface', [0.14, 0.14, 0.17]);
    colorAccent = resolveTokenRgb(host, options.colorAccent || '--color-action', [0.76, 0.48, 0.28]);
    const rawParallax = Number.parseFloat(
      window.getComputedStyle(document.documentElement).getPropertyValue('--motion-parallax').trim(),
    );
    parallaxScale = Number.isFinite(rawParallax) ? Math.min(3, Math.max(0, rawParallax)) : 1;
  };
  refreshTokens();

  let width = 1;
  let height = 1;
  const syncSize = () => {
    const rect = host.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
    const nextW = Math.max(1, Math.round(rect.width * dpr));
    const nextH = Math.max(1, Math.round(rect.height * dpr));
    if (canvas.width !== nextW || canvas.height !== nextH) {
      canvas.width = nextW;
      canvas.height = nextH;
    }
    width = nextW;
    height = nextH;
    gl.viewport(0, 0, width, height);
  };
  syncSize();

  let targetPtrX = 0.5;
  let targetPtrY = 0.5;
  let ptrX = 0.5;
  let ptrY = 0.5;
  let scrollProgress = 0;
  let targetVelocity = 0;
  let velocity = 0;
  let elapsed = persistedHost.__baselineShaderTime ?? 0;
  let lastNow = performance.now();
  let rafId = 0;
  let inView = true;
  let contextLost = false;
  let disposed = false;

  const drawFrame = (dtSec: number) => {
    if (disposed || contextLost || !compiled) return;
    elapsed += dtSec * baseSpeed;
    persistedHost.__baselineShaderTime = elapsed;
    ptrX += (targetPtrX - ptrX) * 0.08;
    ptrY += (targetPtrY - ptrY) * 0.08;
    velocity += (targetVelocity - velocity) * 0.12;
    targetVelocity *= 0.92;

    const p = compiled.program;
    gl.useProgram(p);
    gl.uniform1f(gl.getUniformLocation(p, 'u_time'), elapsed);
    gl.uniform2f(gl.getUniformLocation(p, 'u_resolution'), width, height);
    gl.uniform2f(gl.getUniformLocation(p, 'u_pointer'), ptrX, ptrY);
    gl.uniform1f(gl.getUniformLocation(p, 'u_scroll'), scrollProgress);
    gl.uniform1f(gl.getUniformLocation(p, 'u_velocity'), velocity);
    gl.uniform1f(gl.getUniformLocation(p, 'u_intensity'), baseIntensity * parallaxScale);
    gl.uniform3f(gl.getUniformLocation(p, 'u_color_a'), colorA[0], colorA[1], colorA[2]);
    gl.uniform3f(gl.getUniformLocation(p, 'u_color_b'), colorB[0], colorB[1], colorB[2]);
    gl.uniform3f(gl.getUniformLocation(p, 'u_color_accent'), colorAccent[0], colorAccent[1], colorAccent[2]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    host.dataset.shaderReady = 'true';
  };

  // Paint a crisp initial frame even under prefers-reduced-motion: reduce.
  drawFrame(0);
  if (options.reducedMotion) {
    return () => {
      if (compiled) {
        gl.deleteProgram(compiled.program);
        gl.deleteShader(compiled.vs);
        gl.deleteShader(compiled.fs);
      }
      if (buffer) gl.deleteBuffer(buffer);
    };
  }

  const shouldAnimate = () => !disposed && !contextLost && inView && document.visibilityState !== 'hidden';

  const tick = (now: number) => {
    rafId = 0;
    if (!shouldAnimate()) return;
    const dt = Math.min(0.05, Math.max(0, (now - lastNow) / 1000));
    lastNow = now;
    drawFrame(dt);
    rafId = window.requestAnimationFrame(tick);
  };

  const updateLoop = () => {
    if (shouldAnimate() && !rafId) {
      lastNow = performance.now();
      rafId = window.requestAnimationFrame(tick);
    } else if (!shouldAnimate() && rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
  };

  const localController = new AbortController();
  const activeSignal = options.persist ? localController.signal : (options.signal ?? localController.signal);

  window.addEventListener(
    'pointermove',
    (event: PointerEvent) => {
      const rect = host.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      targetPtrX = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
      targetPtrY = 1 - Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height));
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
    },
    { signal: activeSignal },
  );

  let lastY = window.scrollY;
  window.addEventListener(
    'scroll',
    () => {
      if (sawLenis) return;
      const dy = window.scrollY - lastY;
      lastY = window.scrollY;
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      scrollProgress = Math.min(1, Math.max(0, window.scrollY / maxScroll));
      targetVelocity = dy;
    },
    { passive: true, signal: activeSignal },
  );

  window.addEventListener(
    'baseline:tune',
    () => {
      refreshTokens();
      if (!rafId) drawFrame(0);
    },
    { signal: activeSignal },
  );

  document.addEventListener('visibilitychange', updateLoop, { signal: activeSignal });

  canvas.addEventListener(
    'webglcontextlost',
    (event) => {
      event.preventDefault();
      contextLost = true;
      updateLoop();
    },
    { signal: activeSignal },
  );

  canvas.addEventListener(
    'webglcontextrestored',
    () => {
      contextLost = false;
      compiled = compileProgram(gl, vertexSrc, fragmentSrc);
      buffer = gl.createBuffer();
      setupGeometry();
      syncSize();
      updateLoop();
    },
    { signal: activeSignal },
  );

  const resizeObserver = typeof ResizeObserver === 'function'
    ? new ResizeObserver(() => {
        syncSize();
        if (!rafId) drawFrame(0);
      })
    : null;
  resizeObserver?.observe(host);

  const themeObserver = typeof MutationObserver === 'function'
    ? new MutationObserver(() => {
        refreshTokens();
        if (!rafId) drawFrame(0);
      })
    : null;
  themeObserver?.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-surface', 'class'],
  });

  const intersectionObserver = typeof IntersectionObserver === 'function'
    ? new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (entry.target === host) {
              inView = entry.isIntersecting;
              updateLoop();
            }
          }
        },
        { rootMargin: '160px 0px', threshold: 0.01 },
      )
    : null;
  intersectionObserver?.observe(host);

  updateLoop();

  const cleanup = () => {
    if (disposed) return;
    disposed = true;
    localController.abort();
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
    resizeObserver?.disconnect();
    themeObserver?.disconnect();
    intersectionObserver?.disconnect();
    if (compiled) {
      gl.deleteProgram(compiled.program);
      gl.deleteShader(compiled.vs);
      gl.deleteShader(compiled.fs);
      compiled = null;
    }
    if (buffer) {
      gl.deleteBuffer(buffer);
      buffer = null;
    }
    delete persistedHost.__baselineShaderCleanup;
  };

  if (options.persist) {
    persistedHost.__baselineShaderCleanup = cleanup;
    document.addEventListener(
      'astro:after-swap',
      () => {
        if (!host.isConnected) cleanup();
      },
      { signal: activeSignal },
    );
  }

  return options.persist ? () => {} : cleanup;
}
