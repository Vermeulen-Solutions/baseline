import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  SHADER_PRESETS,
  mountShaderSurface,
  parseCssRgbFallback,
  resolveTokenRgb,
} from '../src/lib/shader-surface.ts';

const read = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');

test('AmbientVideo ships ResponsiveImage poster, muted lazy-hydrated loop, reduced-motion/saveData/_edit guards, and WCAG toggle', () => {
  const src = read('src/components/AmbientVideo.astro');
  assert.match(src, /<ResponsiveImage\s+src=\{poster\}/);
  assert.match(src, /<video\s+class="ambient-video__media"\s+muted\s+loop\s+playsinline\s+preload="none"/);
  assert.match(src, /data-src=\{entry\.src\}/);
  assert.match(src, /@layer components/);
  assert.match(src, /:where\(\.ambient-video\)/);
  assert.match(src, /min-block-size:\s*2\.75rem/);
  assert.match(src, /@media \(hover: hover\)/);
  assert.match(src, /@media \(prefers-reduced-motion: no-preference\)/);
  assert.match(src, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(src, /saveData/);
  assert.match(src, /has\('_edit'\)/);
  assert.match(src, /emdash-toolbar/);
  assert.match(src, /IntersectionObserver/);
  assert.doesNotMatch(src, /#[0-9a-f]{3,8}\b/i, 'AmbientVideo CSS uses design tokens only');
});

test('ShaderSurface presets expose coupled time, pointer, scroll, velocity, and token uniforms', () => {
  const astroSrc = read('src/components/ShaderSurface.astro');
  assert.match(astroSrc, /@layer components/);
  assert.match(astroSrc, /:where\(\.shader-surface\)/);
  assert.match(astroSrc, /data-astro-transition-persist=\{persistId \|\| undefined\}/);
  assert.doesNotMatch(astroSrc, /'transition:persist':/, 'must emit data-astro-transition-persist directly instead of spreading uncompiled directive');
  assert.match(astroSrc, /has\('_edit'\)/);
  assert.match(astroSrc, /emdash-toolbar/);

  for (const name of ['caustics', 'wash', 'cloth', 'grain']) {
    const glsl = SHADER_PRESETS[name];
    assert.ok(typeof glsl === 'string' && glsl.length > 200, `${name} preset exists`);
    for (const uniform of ['u_time', 'u_resolution', 'u_pointer', 'u_scroll', 'u_velocity', 'u_color_a', 'u_color_b', 'u_color_accent']) {
      assert.match(glsl, new RegExp(`\\b${uniform}\\b`), `${name} preset declares ${uniform}`);
    }
    assert.match(glsl, /gl_FragColor\s*=/);
  }

  // Pure CSS RGB color parser handles #rgb, #rrggbb, rgb(), and fallback cleanly.
  assert.deepEqual(parseCssRgbFallback('#fff', [0, 0, 0]), [1, 1, 1]);
  assert.deepEqual(parseCssRgbFallback('#0080ff', [0, 0, 0]).map((n) => Number(n.toFixed(2))), [0, 0.5, 1]);
  assert.deepEqual(parseCssRgbFallback('rgb(255, 0, 128)', [0, 0, 0]).map((n) => Number(n.toFixed(2))), [1, 0, 0.5]);
  assert.deepEqual(parseCssRgbFallback('invalid-color', [0.2, 0.3, 0.4]), [0.2, 0.3, 0.4]);
  assert.deepEqual(resolveTokenRgb({}, '#000000', [1, 1, 1]), [0, 0, 0]);
});

test('mountShaderSurface renders initial static frame under reducedMotion, persists across swaps, and disposes GL resources', () => {
  let draws = 0;
  let deletedPrograms = 0;
  let deletedShaders = 0;
  let deletedBuffers = 0;

  const mockGl = {
    VERTEX_SHADER: 0x8b31,
    FRAGMENT_SHADER: 0x8b30,
    COMPILE_STATUS: 0x8b81,
    LINK_STATUS: 0x8b82,
    ARRAY_BUFFER: 0x8892,
    STATIC_DRAW: 0x88e4,
    FLOAT: 0x1406,
    TRIANGLES: 0x0004,
    createShader: () => ({}),
    shaderSource: () => {},
    compileShader: () => {},
    getShaderParameter: () => true,
    deleteShader: () => { deletedShaders += 1; },
    createProgram: () => ({}),
    attachShader: () => {},
    linkProgram: () => {},
    getProgramParameter: () => true,
    deleteProgram: () => { deletedPrograms += 1; },
    createBuffer: () => ({}),
    bindBuffer: () => {},
    bufferData: () => {},
    deleteBuffer: () => { deletedBuffers += 1; },
    getAttribLocation: () => 0,
    enableVertexAttribArray: () => {},
    vertexAttribPointer: () => {},
    viewport: () => {},
    useProgram: () => {},
    getUniformLocation: (_p, name) => ({ name }),
    uniform1f: () => {},
    uniform2f: () => {},
    uniform3f: () => {},
    drawArrays: () => { draws += 1; },
  };

  const prevWin = globalThis.window;
  const prevDoc = globalThis.document;
  const prevPerf = globalThis.performance;

  try {
    const winListeners = new Map();
    const docListeners = new Map();
    globalThis.performance = { now: () => 1000 };
    globalThis.document = {
      visibilityState: 'visible',
      documentElement: { dataset: {} },
      addEventListener: (name, fn) => { docListeners.set(name, fn); },
      createElement: () => ({ width: 1, height: 1, getContext: () => null }),
    };
    globalThis.window = {
      devicePixelRatio: 2,
      scrollY: 0,
      getComputedStyle: () => ({ getPropertyValue: () => '#121316' }),
      addEventListener: (name, fn) => { winListeners.set(name, fn); },
      requestAnimationFrame: () => 1,
      cancelAnimationFrame: () => {},
    };

    const makeHost = () => {
      const canvas = {
        width: 0,
        height: 0,
        getContext: (kind) => (kind === 'webgl2' ? mockGl : null),
        addEventListener: () => {},
      };
      return {
        dataset: {},
        getBoundingClientRect: () => ({ left: 0, top: 0, width: 400, height: 200 }),
        querySelector: (sel) => (sel === 'canvas' ? canvas : null),
        canvas,
      };
    };

    // 1. Reduced motion: draws exactly 1 crisp static frame at capped DPR (1.5 -> 600x300) and disposes cleanly.
    const reducedHost = makeHost();
    const disposeReduced = mountShaderSurface(reducedHost, { preset: 'wash', reducedMotion: true, maxDpr: 1.5 });
    assert.equal(draws, 1);
    assert.equal(reducedHost.canvas.width, 600);
    assert.equal(reducedHost.canvas.height, 300);
    assert.equal(reducedHost.dataset.shaderReady, 'true');
    disposeReduced();
    assert.equal(deletedPrograms, 1);
    assert.equal(deletedShaders, 2);
    assert.equal(deletedBuffers, 1);

    // 2. Persistent surface: second mount on the same persisted host is an idempotent no-op, and astro:after-swap disposes when disconnected.
    const persistHost = { ...makeHost(), isConnected: true };
    const noopCleanup = mountShaderSurface(persistHost, { preset: 'caustics', persist: true });
    assert.equal(draws, 2);
    const secondMount = mountShaderSurface(persistHost, { preset: 'caustics', persist: true });
    assert.equal(draws, 2, 'persisted host skips re-initializing WebGL context across route swaps');
    noopCleanup();
    secondMount();
    docListeners.get('astro:after-swap')?.();
    assert.equal(deletedPrograms, 1, 'connected persisted host stays alive across swaps');
    persistHost.isConnected = false;
    docListeners.get('astro:after-swap')?.();
    assert.equal(deletedPrograms, 2, 'disconnected persisted host disposes GPU resources after swap');
  } finally {
    globalThis.window = prevWin;
    globalThis.document = prevDoc;
    globalThis.performance = prevPerf;
  }
});

test('IndexList supports previewMode="floating" cursor tracking and vtTitle morph opt-in while keeping inline default intact', () => {
  const indexSrc = read('src/components/IndexList.astro');
  assert.match(indexSrc, /previewMode\?:\s*'inline'\s*\|\s*'floating'/);
  assert.match(indexSrc, /vtTitle\?:\s*boolean/);
  assert.match(indexSrc, /data-preview-floating=\{isFloatingPreview \? '' : undefined\}/);
  assert.match(indexSrc, /data-vt-title=\{vtTitle && item\.href \? '' : undefined\}/);
  assert.match(indexSrc, /--index-pointer-x/);
  assert.match(indexSrc, /--index-pointer-y/);
  assert.match(indexSrc, /pointerleave/);
});
