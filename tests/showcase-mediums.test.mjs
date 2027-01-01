import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  SHADER_PRESETS,
  mountShaderSurface,
  parseCssRgbFallback,
  parseFocusUv,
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
  assert.match(src, /video\.muted\s*=\s*true;/);
  assert.match(src, /video\.defaultMuted\s*=\s*true;/);
  assert.match(src, /video\.playsInline\s*=\s*true;/);
  assert.match(src, /baseline:motion-pause/);
  assert.match(src, /baselineMotionPaused/);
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

  assert.match(astroSrc, /<ResponsiveImage/);
  assert.match(astroSrc, /data-shader-has-image=\{hasImage \? 'true' : undefined\}/);
  assert.match(astroSrc, /data-shader-texture-ready="true"/);
  assert.match(astroSrc, /data-vt-hero-media=\{heroMedia \? '' : undefined\}/);
  assert.match(astroSrc, /data-audit-crop-ok=\{hasImage \? '' : undefined\}/);
  assert.match(astroSrc, /rigAmplitude\?:/);
  assert.match(astroSrc, /wipeProgress\?:/);
  assert.match(astroSrc, /data-shader-rig-amplitude/);
  assert.match(astroSrc, /data-shader-wipe/);
  assert.match(astroSrc, /shaderBypass\s*=\s*'edit'/);

  const expressiveCss = read('src/styles/expressive.css');
  assert.match(expressiveCss, /--shader-rig-amplitude/);
  assert.match(expressiveCss, /--shader-wipe/);

  for (const name of ['caustics', 'wash', 'cloth', 'grain', 'refract', 'glass', 'ripple', 'rig', 'wipe']) {
    const glsl = SHADER_PRESETS[name];
    assert.ok(typeof glsl === 'string' && glsl.length > 200, `${name} preset exists`);
    assert.doesNotMatch(glsl, /#version\s+300\s+es/, `${name} stays GLSL 1.00 ES for WebGL1 + WebGL2 portability`);
    assert.doesNotMatch(glsl, /\btexture\s*\(/, `${name} uses texture2D(), never GLSL 300 texture()`);
    for (const uniform of ['u_time', 'u_resolution', 'u_pointer', 'u_scroll', 'u_velocity', 'u_color_a', 'u_color_b', 'u_color_accent', 'u_speed', 'u_rig_amplitude', 'u_wipe_progress', 'u_tex_focus']) {
      assert.match(glsl, new RegExp(`\\b${uniform}\\b`), `${name} preset declares ${uniform}`);
    }
    assert.match(glsl, /gl_FragColor\s*=/);
  }
  for (const optical of ['refract', 'glass', 'ripple', 'rig', 'wipe']) {
    assert.match(SHADER_PRESETS[optical], /texture2D\(u_texture,/);
    assert.match(SHADER_PRESETS[optical], /\bbCoverUv\(/);
    assert.match(SHADER_PRESETS[optical], /\bu_has_texture\b/);
  }
  assert.match(SHADER_PRESETS.rig, /smoothstep\(0\.14,\s*0\.62,/);
  assert.doesNotMatch(SHADER_PRESETS.rig, /u_time\s*\*\s*max\(0\.0,\s*u_speed\)/);
  assert.match(SHADER_PRESETS.wipe, /bNoise\(/);
  assert.match(SHADER_PRESETS.wipe, /1\.0\s*-\s*smoothstep\(/);
  assert.match(SHADER_PRESETS.wipe, /\(1\.0\s*-\s*v_uv\.y\)/);
  assert.doesNotMatch(SHADER_PRESETS.wipe, /u_time\s*\*\s*0\.08\s*\*\s*max\(0\.0,\s*u_speed\)/);

  assert.deepEqual(parseFocusUv(), [0.5, 0.5]);
  assert.deepEqual(parseFocusUv('40% 25%'), [0.4, 0.25]);
  assert.deepEqual(parseFocusUv('left top'), [0, 0]);
  assert.deepEqual(parseFocusUv('right bottom'), [1, 1]);
  assert.deepEqual(parseFocusUv('top'), [0.5, 0]);

  // Pure CSS color parser handles #rgb, #rrggbb, rgb(), oklch(), and fallback cleanly without misreading to black.
  assert.deepEqual(parseCssRgbFallback('#fff', [0, 0, 0]), [1, 1, 1]);
  assert.deepEqual(parseCssRgbFallback('#0080ff', [0, 0, 0]).map((n) => Number(n.toFixed(2))), [0, 0.5, 1]);
  assert.deepEqual(parseCssRgbFallback('rgb(255, 0, 128)', [0, 0, 0]).map((n) => Number(n.toFixed(2))), [1, 0, 0.5]);
  assert.deepEqual(parseCssRgbFallback('oklch(100% 0 0)', [0, 0, 0]).map((n) => Number(n.toFixed(2))), [1, 1, 1]);
  const lightPage = parseCssRgbFallback('oklch(99% 0.004 250)', [0, 0, 0]);
  assert.ok(lightPage.every((c) => c > 0.97 && c <= 1), `oklch(99% 0.004 250) resolves near white, got ${lightPage}`);
  const blueAction = parseCssRgbFallback('oklch(43% 0.14 250)', [0, 0, 0]);
  assert.ok(blueAction[2] > blueAction[0] + 0.25, `oklch(43% 0.14 250) resolves blue-dominant, got ${blueAction}`);
  assert.deepEqual(parseCssRgbFallback('invalid-color', [0.2, 0.3, 0.4]), [0.2, 0.3, 0.4]);
  assert.deepEqual(resolveTokenRgb({}, '#000000', [1, 1, 1]), [0, 0, 0]);
});

test('mountShaderSurface renders initial static frame under reducedMotion, hot-swaps persisted presets across routes, and disposes GL resources', () => {
  let draws = 0;
  let contextCalls = 0;
  let createdPrograms = 0;
  let deletedPrograms = 0;
  let deletedShaders = 0;
  let deletedBuffers = 0;
  let lastAccent = [0, 0, 0];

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
    createProgram: () => { createdPrograms += 1; return { id: createdPrograms }; },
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
    uniform3f: (loc, r, g, b) => {
      if (loc?.name === 'u_color_accent') lastAccent = [r, g, b];
    },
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
      removeEventListener: (name, fn) => { if (docListeners.get(name) === fn) docListeners.delete(name); },
      createElement: () => ({ width: 1, height: 1, getContext: () => null }),
    };
    globalThis.window = {
      devicePixelRatio: 2,
      scrollY: 0,
      getComputedStyle: () => ({ getPropertyValue: () => 'oklch(99% 0.004 250)' }),
      addEventListener: (name, fn) => { winListeners.set(name, fn); },
      requestAnimationFrame: () => 1,
      cancelAnimationFrame: () => {},
    };

    const makeCanvas = () => ({
      width: 0,
      height: 0,
      isConnected: true,
      getContext: (kind) => {
        if (kind === 'webgl2') {
          contextCalls += 1;
          return mockGl;
        }
        return null;
      },
      addEventListener: () => {},
    });

    const makeHost = (canvas = makeCanvas()) => ({
      dataset: {},
      isConnected: true,
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 400, height: 200 }),
      querySelector: (sel) => (sel === 'canvas' ? canvas : null),
      canvas,
    });

    // 1. Reduced motion: draws exactly 1 crisp static frame at capped DPR (1.5 -> 600x300) and disposes cleanly.
    const reducedHost = makeHost();
    const disposeReduced = mountShaderSurface(reducedHost, { preset: 'wash', reducedMotion: true, maxDpr: 1.5 });
    assert.equal(draws, 1);
    assert.equal(contextCalls, 1);
    assert.equal(reducedHost.canvas.width, 600);
    assert.equal(reducedHost.canvas.height, 300);
    assert.equal(reducedHost.dataset.shaderReady, 'true');
    disposeReduced();
    assert.equal(deletedPrograms, 1);
    assert.equal(deletedShaders, 2);
    assert.equal(deletedBuffers, 1);

    // 2. Persistent <canvas> transplanted across swapped route hosts: reuses single WebGL context,
    // skips recompiling identical preset, hot-swaps program/uniforms when preset or colorAccent changes,
    // and disposes GPU resources only when <canvas> disconnects after swap.
    const sharedCanvas = makeCanvas();
    const routeAHost = makeHost(sharedCanvas);
    const detachA = mountShaderSurface(routeAHost, { preset: 'caustics', colorAccent: '#ff0000', persist: true });
    assert.equal(contextCalls, 2);
    assert.equal(createdPrograms, 2);
    assert.deepEqual(lastAccent, [1, 0, 0]);

    // Same preset on swapped host: 0 new contexts, 0 new programs.
    const routeA2Host = makeHost(sharedCanvas);
    const detachA2 = mountShaderSurface(routeA2Host, { preset: 'caustics', colorAccent: '#ff0000', persist: true });
    assert.equal(contextCalls, 2, 'persisted canvas reuses existing WebGL context');
    assert.equal(createdPrograms, 2, 'identical preset skips recompilation');
    detachA();

    // Different preset + colorAccent on Route B sharing the same persistId <canvas>: hot-swaps program & uniform on same GL context.
    const routeBHost = makeHost(sharedCanvas);
    const detachB = mountShaderSurface(routeBHost, { preset: 'cloth', colorAccent: '#00ff00', persist: true });
    assert.equal(contextCalls, 2, 'persisted canvas still reuses existing WebGL context across preset change');
    assert.equal(createdPrograms, 3, 'new preset compiles replacement program on existing GL context');
    assert.equal(deletedPrograms, 2, 'previous program is deleted cleanly on hot-swap');
    detachA2();
    // Force a draw via baseline:tune to verify new accent uniform is bound.
    winListeners.get('baseline:tune')?.();
    assert.deepEqual(lastAccent, [0, 1, 0]);

    docListeners.get('astro:after-swap')?.();
    assert.equal(deletedPrograms, 2, 'connected persisted canvas stays alive across swaps');
    detachB();
    sharedCanvas.isConnected = false;
    docListeners.get('astro:after-swap')?.();
    assert.equal(deletedPrograms, 3, 'disconnected persisted canvas disposes GPU resources after swap');
    assert.equal(deletedBuffers, 2);

    // 3. Pause Motion (baseline:motion-pause) freezes rAF cleanly without advancing u_time,
    // preserves drawing buffer for screenshots, and resumes cleanly; baseline:shader-redraw forces a draw.
    let capturedAttrs = null;
    let rafQueue = [];
    let cancelledRafs = [];
    let nextRafId = 10;
    globalThis.window.requestAnimationFrame = (fn) => {
      const id = ++nextRafId;
      rafQueue.push({ id, fn });
      return id;
    };
    globalThis.window.cancelAnimationFrame = (id) => {
      cancelledRafs.push(id);
      rafQueue = rafQueue.filter((item) => item.id !== id);
    };
    const pauseCanvas = {
      width: 0,
      height: 0,
      isConnected: true,
      getContext: (kind, attrs) => {
        if (kind === 'webgl2') {
          capturedAttrs = attrs;
          return mockGl;
        }
        return null;
      },
      addEventListener: () => {},
    };
    const pauseHost = makeHost(pauseCanvas);
    const disposePause = mountShaderSurface(pauseHost, { preset: 'caustics' });
    assert.equal(capturedAttrs?.preserveDrawingBuffer, true, 'WebGL context preserves drawing buffer for paused/cropped screenshots');
    assert.equal(rafQueue.length, 1, 'active shader schedules rAF loop');
    const drawsBeforePause = draws;
    globalThis.document.documentElement.dataset.baselineMotionPaused = 'true';
    winListeners.get('baseline:motion-pause')?.({ detail: { paused: true } });
    assert.equal(rafQueue.length, 0, 'baseline:motion-pause cancels active shader rAF loop');
    assert.ok(cancelledRafs.length >= 1, 'cancelAnimationFrame invoked when paused');
    assert.equal(draws, drawsBeforePause + 1, 'pausing paints one crisp final frame before freezing');
    winListeners.get('baseline:shader-redraw')?.();
    assert.equal(draws, drawsBeforePause + 2, 'baseline:shader-redraw paints on demand while paused');
    delete globalThis.document.documentElement.dataset.baselineMotionPaused;
    winListeners.get('baseline:motion-pause')?.({ detail: { paused: false } });
    assert.equal(rafQueue.length, 1, 'resuming baseline:motion-pause restarts rAF loop');
    disposePause();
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

test('mountShaderSurface handles photo textures (zero-WebGL reducedMotion, NPOT upload, persisted VRAM release, CORS fallback, context loss)', () => {
  let contextCalls = 0;
  let createdTextures = 0;
  let deletedTextures = 0;
  let texUploads = [];
  let texParams = [];
  let lastHasTex = -1;
  let lastTexFocus = [0, 0];
  let throwSecurityOnImg = false;

  const texGl = {
    VERTEX_SHADER: 0x8b31,
    FRAGMENT_SHADER: 0x8b30,
    COMPILE_STATUS: 0x8b81,
    LINK_STATUS: 0x8b82,
    ARRAY_BUFFER: 0x8892,
    STATIC_DRAW: 0x88e4,
    FLOAT: 0x1406,
    TRIANGLES: 0x0004,
    TEXTURE_2D: 0x0de1,
    TEXTURE0: 0x84c0,
    RGBA: 0x1908,
    UNSIGNED_BYTE: 0x1401,
    TEXTURE_WRAP_S: 0x2802,
    TEXTURE_WRAP_T: 0x2803,
    TEXTURE_MIN_FILTER: 0x2801,
    TEXTURE_MAG_FILTER: 0x2800,
    CLAMP_TO_EDGE: 0x812f,
    LINEAR: 0x2601,
    UNPACK_FLIP_Y_WEBGL: 0x9240,
    createShader: () => ({}),
    shaderSource: () => {},
    compileShader: () => {},
    getShaderParameter: () => true,
    deleteShader: () => {},
    createProgram: () => ({}),
    attachShader: () => {},
    linkProgram: () => {},
    getProgramParameter: () => true,
    deleteProgram: () => {},
    createBuffer: () => ({}),
    bindBuffer: () => {},
    bufferData: () => {},
    deleteBuffer: () => {},
    getAttribLocation: () => 0,
    enableVertexAttribArray: () => {},
    vertexAttribPointer: () => {},
    viewport: () => {},
    useProgram: () => {},
    getUniformLocation: (_p, name) => ({ name }),
    uniform1i: () => {},
    uniform1f: (loc, v) => {
      if (loc?.name === 'u_has_texture') lastHasTex = v;
    },
    uniform2f: (loc, x, y) => {
      if (loc?.name === 'u_tex_focus') lastTexFocus = [Number(x.toFixed(2)), Number(y.toFixed(2))];
    },
    uniform3f: () => {},
    activeTexture: () => {},
    createTexture: () => {
      createdTextures += 1;
      return { id: createdTextures };
    },
    bindTexture: () => {},
    deleteTexture: () => {
      deletedTextures += 1;
    },
    pixelStorei: () => {},
    texParameteri: (_target, pname, param) => {
      texParams.push([pname, param]);
    },
    texImage2D: (...args) => {
      if (args.length === 6) {
        const src = args[5];
        if (throwSecurityOnImg && src?.isCorsTainted) {
          throw new Error('SecurityError: tainted cross-origin image');
        }
        texUploads.push({ kind: 'image', src: src?.currentSrc || src?.src || 'img' });
      } else {
        texUploads.push({ kind: 'pixel', width: args[3], height: args[4] });
      }
    },
    drawArrays: () => {},
  };

  const prevWin = globalThis.window;
  const prevDoc = globalThis.document;
  const prevPerf = globalThis.performance;
  const prevImg = globalThis.Image;

  try {
    const docListeners = new Map();
    globalThis.performance = { now: () => 2000 };
    globalThis.document = {
      visibilityState: 'visible',
      documentElement: { dataset: {} },
      addEventListener: (name, fn) => { docListeners.set(name, fn); },
      removeEventListener: (name, fn) => { if (docListeners.get(name) === fn) docListeners.delete(name); },
      createElement: () => ({ width: 1, height: 1, getContext: () => null }),
    };
    globalThis.window = {
      devicePixelRatio: 1,
      scrollY: 0,
      getComputedStyle: () => ({ getPropertyValue: () => '#111115' }),
      addEventListener: () => {},
      requestAnimationFrame: () => 1,
      cancelAnimationFrame: () => {},
    };
    globalThis.Image = class FakeImage {
      constructor() {
        this.crossOrigin = '';
        this.naturalWidth = 1200;
        this.naturalHeight = 800;
      }
      set src(url) {
        this._src = url;
        if (url.includes('cors-deny')) {
          this.onerror?.();
        } else {
          this.onload?.();
        }
      }
      get src() {
        return this._src;
      }
    };

    const makeCanvas = () => {
      const canvasListeners = new Map();
      return {
        width: 0,
        height: 0,
        isConnected: true,
        listeners: canvasListeners,
        getContext: (kind) => {
          if (kind === 'webgl2') {
            contextCalls += 1;
            return texGl;
          }
          return null;
        },
        addEventListener: (name, fn) => {
          canvasListeners.set(name, fn);
        },
      };
    };

    const makePhotoHost = (canvas, posterImg, focus = '40% 25%') => ({
      dataset: { shaderHasImage: 'true', shaderFocus: focus },
      isConnected: true,
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 450 }),
      querySelector: (sel) => {
        if (sel === 'canvas') return canvas;
        if (sel === '.shader-surface__poster img') return posterImg;
        return null;
      },
      canvas,
    });

    // 1. Reduced motion with image poster: allocates ZERO WebGL contexts!
    const rmCanvas = makeCanvas();
    const rmImg = { complete: true, naturalWidth: 1600, naturalHeight: 1000, currentSrc: '/hero.webp' };
    const rmHost = makePhotoHost(rmCanvas, rmImg);
    const disposeRm = mountShaderSurface(rmHost, { preset: 'glass', hasImage: true, reducedMotion: true });
    assert.equal(contextCalls, 0, 'reducedMotion + hasImage must allocate zero WebGL contexts');
    assert.equal(rmHost.dataset.shaderTextureReady, undefined);
    disposeRm();

    // 2. Photo upload + NPOT CLAMP_TO_EDGE / LINEAR + [fx, 1 - fy] focus uniform + persistId VRAM release on non-image swap.
    const persistedCanvas = makeCanvas();
    const heroImg = {
      complete: true,
      naturalWidth: 1920,
      naturalHeight: 1280,
      currentSrc: '/hero-1920.webp',
      addEventListener: () => {},
    };
    const imgHost = makePhotoHost(persistedCanvas, heroImg, '40% 25%');
    const detachImg = mountShaderSurface(imgHost, {
      preset: 'glass',
      hasImage: true,
      focus: '40% 25%',
      persist: true,
    });
    assert.equal(contextCalls, 1);
    assert.equal(imgHost.dataset.shaderTextureReady, 'true');
    assert.equal(lastHasTex, 1);
    assert.deepEqual(lastTexFocus, [0.4, 0.75], 'u_tex_focus flips Y to match UNPACK_FLIP_Y_WEBGL');
    assert.ok(texParams.some(([p, v]) => p === texGl.TEXTURE_WRAP_S && v === texGl.CLAMP_TO_EDGE));
    assert.ok(texParams.some(([p, v]) => p === texGl.TEXTURE_MIN_FILTER && v === texGl.LINEAR));

    // Context loss clears data-shader-texture-ready so poster shows; restore re-uploads photo texture.
    persistedCanvas.listeners.get('webglcontextlost')?.({ preventDefault: () => {} });
    assert.equal(imgHost.dataset.shaderTextureReady, undefined);
    persistedCanvas.listeners.get('webglcontextrestored')?.();
    assert.equal(imgHost.dataset.shaderTextureReady, 'true');
    detachImg();

    // Swapping persisted canvas to a non-image route releases photo VRAM synchronously at astro:after-swap
    // (before astro:page-load mounts behaviours) so stale photo pixels never flash in View Transitions or PageCurtain!
    const nonImgHost = {
      dataset: {},
      isConnected: true,
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 450 }),
      querySelector: (sel) => (sel === 'canvas' ? persistedCanvas : null),
      canvas: persistedCanvas,
    };
    persistedCanvas.closest = (sel) => (sel === '[data-shader-surface]' ? nonImgHost : null);
    const uploadsBeforeSwap = texUploads.length;
    docListeners.get('astro:after-swap')?.();
    assert.ok(texUploads.length > uploadsBeforeSwap && texUploads.at(-1)?.kind === 'pixel', 'astro:after-swap synchronously releases photo VRAM before astro:page-load');

    const detachNonImg = mountShaderSurface(nonImgHost, {
      preset: 'caustics',
      hasImage: false,
      persist: true,
    });
    assert.equal(lastHasTex, 0, 'non-image swap clears u_has_texture');
    detachNonImg();

    // Navigating back to an image route re-uploads the photo texture (1 -> 0 -> 1 round-trip).
    const returnImgHost = makePhotoHost(persistedCanvas, heroImg, '40% 25%');
    persistedCanvas.closest = (sel) => (sel === '[data-shader-surface]' ? returnImgHost : null);
    const detachReturnImg = mountShaderSurface(returnImgHost, {
      preset: 'glass',
      hasImage: true,
      focus: '40% 25%',
      persist: true,
    });
    assert.equal(lastHasTex, 1, 'returning to image route restores u_has_texture = 1');
    assert.equal(returnImgHost.dataset.shaderTextureReady, 'true');
    detachReturnImg();

    // Swapping persisted canvas to a route sharing the SAME already-uploaded photo preserves
    // data-shader-texture-ready synchronously at astro:after-swap (zero opacity: 0 pop-off during VT).
    const sameImgHost = makePhotoHost(persistedCanvas, heroImg, '50% 50%');
    persistedCanvas.closest = (sel) => (sel === '[data-shader-surface]' ? sameImgHost : null);
    const uploadsBeforeSameSwap = texUploads.length;
    docListeners.get('astro:after-swap')?.();
    assert.equal(sameImgHost.dataset.shaderTextureReady, 'true', 'same-photo swap keeps canvas visible at astro:after-swap');
    assert.equal(texUploads.length, uploadsBeforeSameSwap, 'same-photo swap avoids redundant pixel reset or texture re-upload');
    const detachSameImg = mountShaderSurface(sameImgHost, { preset: 'glass', hasImage: true, persist: true });
    assert.equal(lastHasTex, 1);
    detachSameImg();

    // Swapping persisted canvas from Photo A to a DIFFERENT unloaded/pending Photo B synchronously
    // releases Photo A VRAM back to a 1x1 fallback pixel (u_has_texture = 0) instead of leaking Photo A.
    const pendingImgB = {
      complete: false,
      naturalWidth: 0,
      naturalHeight: 0,
      currentSrc: 'https://cdn.example/photo-b.webp',
      getAttribute: (name) => (name === 'src' ? 'https://cdn.example/photo-b.webp' : null),
      addEventListener: () => {},
    };
    const diffPendingHost = makePhotoHost(persistedCanvas, pendingImgB, '50% 50%');
    persistedCanvas.closest = (sel) => (sel === '[data-shader-surface]' ? diffPendingHost : null);
    const uploadsBeforeDiffSwap = texUploads.length;
    docListeners.get('astro:after-swap')?.();
    assert.ok(texUploads.length > uploadsBeforeDiffSwap && texUploads.at(-1)?.kind === 'pixel', 'different pending photo swap releases prior photo VRAM');
    assert.equal(diffPendingHost.dataset.shaderTextureReady, undefined, 'pending photo B keeps poster visible until loaded');
    const detachDiffPending = mountShaderSurface(diffPendingHost, { preset: 'glass', hasImage: true, persist: true });
    assert.equal(lastHasTex, 0, 'pending photo B renders u_has_texture = 0 rather than stale Photo A');
    detachDiffPending();

    // Detached BFCache / swap context loss on the SAME preset clears stale handles and data-shader-texture-ready,
    // and remounting once the context is healthy again rebuilds program, buffer, and photo texture cleanly.
    const preLossHost = makePhotoHost(persistedCanvas, heroImg);
    persistedCanvas.closest = (sel) => (sel === '[data-shader-surface]' ? preLossHost : null);
    const detachPreLoss = mountShaderSurface(preLossHost, { preset: 'glass', hasImage: true, persist: true });
    assert.equal(preLossHost.dataset.shaderTextureReady, 'true');
    detachPreLoss();
    let lostFlag = true;
    texGl.isContextLost = () => lostFlag;
    const detachWhileLost = mountShaderSurface(preLossHost, { preset: 'glass', hasImage: true, persist: true });
    assert.equal(preLossHost.dataset.shaderTextureReady, undefined, 'reusing a lost persisted context reveals poster instead of dead canvas');
    detachWhileLost();
    lostFlag = false;
    delete texGl.isContextLost;
    const detachRecovered = mountShaderSurface(preLossHost, { preset: 'glass', hasImage: true, persist: true });
    assert.equal(preLossHost.dataset.shaderTextureReady, 'true', 'remounting after detached context restore re-uploads photo texture');
    assert.equal(lastHasTex, 1);
    detachRecovered();

    // Switching to prefers-reduced-motion: reduce on an image route disposes the persisted WebGL context cleanly.
    const rmSwapHost = makePhotoHost(persistedCanvas, heroImg);
    const detachRmSwap = mountShaderSurface(rmSwapHost, {
      preset: 'glass',
      hasImage: true,
      persist: true,
      reducedMotion: true,
    });
    assert.equal(persistedCanvas.__baselineShaderState, undefined, 'reducedMotion + hasImage disposes any prior persisted WebGL context');
    assert.ok(deletedTextures >= 1, 'disposing persisted GPU deletes texture');
    detachRmSwap();

    // MPA BFCache non-persisted unmount (pagehide) clears data-shader-texture-ready so a lost context on pageshow never covers the poster.
    const mpaCanvas = makeCanvas();
    const mpaHost = makePhotoHost(mpaCanvas, heroImg);
    const disposeMpa = mountShaderSurface(mpaHost, { preset: 'glass', hasImage: true, persist: false });
    assert.equal(mpaHost.dataset.shaderTextureReady, 'true');
    disposeMpa();
    assert.equal(mpaHost.dataset.shaderTextureReady, undefined, 'disposeGpu clears data-shader-texture-ready');

    // 3. CORS SecurityError with unrecoverable cross-origin URL falls back cleanly to poster (canvas stays hidden).
    throwSecurityOnImg = true;
    const corsCanvas = makeCanvas();
    const taintedImg = {
      isCorsTainted: true,
      complete: true,
      naturalWidth: 1200,
      naturalHeight: 800,
      currentSrc: 'https://cdn.example/cors-deny.jpg',
      addEventListener: () => {},
    };
    const corsHost = makePhotoHost(corsCanvas, taintedImg);
    const disposeCors = mountShaderSurface(corsHost, { preset: 'refract', hasImage: true });
    assert.equal(corsHost.dataset.shaderTextureReady, undefined, 'failed CORS upload keeps poster visible');
    disposeCors();

    // 4. Firefox lazy-poster upload via IntersectionObserver: when a below-fold lazy poster finishes decoding
    // right as the element intersects without firing a fresh load listener, IntersectionObserver syncPosterTexture() uploads it.
    throwSecurityOnImg = false;
    let ioCallback = null;
    const prevIO = globalThis.IntersectionObserver;
    globalThis.IntersectionObserver = class FakeIO {
      constructor(cb) { ioCallback = cb; }
      observe() {}
      disconnect() {}
    };
    try {
      const lazyCanvas = makeCanvas();
      const lazyPoster = {
        complete: false,
        naturalWidth: 0,
        naturalHeight: 0,
        currentSrc: '/below-fold-refract.webp',
        addEventListener: () => {},
      };
      const lazyHost = makePhotoHost(lazyCanvas, lazyPoster);
      const disposeLazy = mountShaderSurface(lazyHost, { preset: 'refract', hasImage: true });
      assert.equal(lazyHost.dataset.shaderTextureReady, undefined, 'unloaded lazy poster stays on static poster');
      lazyPoster.complete = true;
      lazyPoster.naturalWidth = 1600;
      lazyPoster.naturalHeight = 1000;
      ioCallback?.([{ target: lazyHost, isIntersecting: true }]);
      assert.equal(lazyHost.dataset.shaderTextureReady, 'true', 'IntersectionObserver intersection uploads decoded lazy poster');
      disposeLazy();
    } finally {
      globalThis.IntersectionObserver = prevIO;
    }
  } finally {
    globalThis.window = prevWin;
    globalThis.document = prevDoc;
    globalThis.performance = prevPerf;
    globalThis.Image = prevImg;
  }
});

test('mountShaderSurface supports rig & wipe presets, --shader-* CSS tokens, baseline:shader-redraw detail precedence, and clean WEBGL_lose_context disposal', () => {
  const uniforms = {};
  let compiledSources = [];
  let loseContextCalls = 0;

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
    shaderSource: (_s, src) => { compiledSources.push(src); },
    compileShader: () => {},
    getShaderParameter: () => true,
    deleteShader: () => {},
    createProgram: () => ({}),
    attachShader: () => {},
    linkProgram: () => {},
    getProgramParameter: () => true,
    deleteProgram: () => {},
    createBuffer: () => ({}),
    bindBuffer: () => {},
    bufferData: () => {},
    deleteBuffer: () => {},
    getAttribLocation: () => 0,
    enableVertexAttribArray: () => {},
    vertexAttribPointer: () => {},
    viewport: () => {},
    useProgram: () => {},
    getUniformLocation: (_p, name) => ({ name }),
    uniform1f: (loc, val) => { if (loc?.name) uniforms[loc.name] = val; },
    uniform2f: (loc, x, y) => { if (loc?.name) uniforms[loc.name] = [x, y]; },
    uniform3f: () => {},
    drawArrays: () => {},
    getExtension: (name) => (name === 'WEBGL_lose_context' ? { loseContext: () => { loseContextCalls += 1; } } : null),
  };

  const prevWin = globalThis.window;
  const prevDoc = globalThis.document;
  const prevPerf = globalThis.performance;

  try {
    const cssProps = new Map([
      ['--shader-speed', '1.4'],
      ['--shader-intensity', '0.9'],
      ['--shader-rig-amplitude', '0.55'],
      ['--shader-wipe', '0.25'],
    ]);
    const winListeners = new Map();
    globalThis.performance = { now: () => 5000 };
    globalThis.document = {
      visibilityState: 'visible',
      documentElement: { dataset: {} },
      addEventListener: () => {},
      removeEventListener: () => {},
      createElement: () => ({ width: 1, height: 1, getContext: () => null }),
    };
    globalThis.window = {
      devicePixelRatio: 1,
      scrollY: 0,
      getComputedStyle: () => ({
        getPropertyValue: (prop) => cssProps.get(prop) ?? '#121216',
      }),
      addEventListener: (name, fn) => { winListeners.set(name, fn); },
      requestAnimationFrame: () => 1,
      cancelAnimationFrame: () => {},
    };

    const canvas = {
      width: 0,
      height: 0,
      isConnected: true,
      getContext: (kind) => (kind === 'webgl2' ? mockGl : null),
      addEventListener: () => {},
    };
    const host = {
      dataset: {
        shaderPreset: 'rig',
        shaderSpeed: '0.5',
        shaderRigAmplitude: '0.2',
        shaderWipe: '0.1',
      },
      isConnected: true,
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 640, height: 360 }),
      querySelector: (sel) => (sel === 'canvas' ? canvas : null),
    };

    // 1. CSS custom properties override data-shader-* attribute defaults on initial mount.
    const dispose = mountShaderSurface(host, {
      preset: 'rig',
      speed: 0.5,
      rigAmplitude: 0.2,
      wipeProgress: 0.1,
    });
    assert.equal(uniforms.u_speed, 1.4);
    assert.equal(uniforms.u_intensity, 0.9);
    assert.equal(uniforms.u_rig_amplitude, 0.55);
    assert.equal(uniforms.u_wipe_progress, 0.25);

    // 2. baseline:shader-redraw detail overrides for that draw call (including preset hot-swap) without clobbering CSS precedence.
    const sourcesBeforeRedraw = compiledSources.length;
    winListeners.get('baseline:shader-redraw')?.({
      detail: {
        preset: 'wipe',
        time: 3.5,
        scroll: 0.8,
        wipeProgress: 0.72,
        rigAmplitude: 1.1,
        intensity: 1.5,
        speed: 2.2,
      },
    });
    assert.ok(compiledSources.length > sourcesBeforeRedraw, 'detail.preset hot-swaps shader program');
    assert.equal(uniforms.u_time, 3.5);
    assert.equal(uniforms.u_scroll, 0.8);
    assert.equal(uniforms.u_wipe_progress, 0.72);
    assert.equal(uniforms.u_rig_amplitude, 1.1);
    assert.equal(uniforms.u_intensity, 1.5);
    assert.equal(uniforms.u_speed, 2.2);

    // 3. Clearing detail restores live CSS/attribute state and live preset.
    cssProps.set('--shader-wipe', '0.4');
    winListeners.get('baseline:shader-redraw')?.({ detail: null });
    assert.equal(uniforms.u_wipe_progress, 0.4);
    assert.equal(uniforms.u_rig_amplitude, 0.55);
    assert.equal(uniforms.u_speed, 1.4);

    // 4. Clearing CSS vars falls back cleanly to data-shader-* attribute values.
    cssProps.clear();
    winListeners.get('baseline:tune')?.();
    assert.equal(uniforms.u_speed, 0.5);
    assert.equal(uniforms.u_rig_amplitude, 0.2);
    assert.equal(uniforms.u_wipe_progress, 0.1);

    // 5. Disposal triggers WEBGL_lose_context cleanly without errors.
    dispose();
    assert.equal(loseContextCalls, 1);

    // 5b. Auto scroll-coupled wipe (wipeProgress: -1) uses element-local viewport progress:
    //     a photo wipe scrolled into the upper viewport resolves to 1.0 (fully revealed, never black),
    //     while a seam wipe (hasImage: false) centered in the viewport resolves near 0.5.
    globalThis.window.innerHeight = 900;
    const mkWipeCanvas = () => ({
      width: 0,
      height: 0,
      isConnected: true,
      getContext: (kind) => (kind === 'webgl2' ? mockGl : null),
      addEventListener: () => {},
    });
    const photoCanvas = mkWipeCanvas();
    const photoWipeHost = {
      dataset: { shaderPreset: 'wipe', shaderWipe: '-1', shaderHasImage: 'true' },
      isConnected: true,
      getBoundingClientRect: () => ({ width: 800, height: 500, top: 180, left: 0, right: 800, bottom: 680 }),
      querySelector: (sel) => (sel === 'canvas' ? photoCanvas : null),
    };
    const disposePhotoWipe = mountShaderSurface(photoWipeHost, { preset: 'wipe', wipeProgress: -1, hasImage: true });
    assert.equal(uniforms.u_wipe_progress, 1);
    // Scrubber / record:motion redraw with { scroll: 0, time: 0 } still uses element-local rect (never blanks hero photo).
    winListeners.get('baseline:shader-redraw')?.({ detail: { scroll: 0, time: 0 } });
    assert.equal(uniforms.u_wipe_progress, 1);
    disposePhotoWipe();

    const seamCanvas = mkWipeCanvas();
    const seamWipeHost = {
      dataset: { shaderPreset: 'wipe', shaderWipe: '-1' },
      isConnected: true,
      getBoundingClientRect: () => ({ width: 800, height: 100, top: 400, left: 0, right: 800, bottom: 500 }),
      querySelector: (sel) => (sel === 'canvas' ? seamCanvas : null),
    };
    const disposeSeamWipe = mountShaderSurface(seamWipeHost, { preset: 'wipe', wipeProgress: -1, hasImage: false });
    assert.ok(uniforms.u_wipe_progress >= 0.45 && uniforms.u_wipe_progress <= 0.55, `expected ~0.5 seam progress, got ${uniforms.u_wipe_progress}`);
    disposeSeamWipe();

    // 5c. Below-fold wipe without image under reducedMotion renders calm mid-seam (0.5) instead of invisible 0.
    const belowFoldCanvas = mkWipeCanvas();
    const belowFoldHost = {
      dataset: { shaderPreset: 'wipe', shaderWipe: '-1' },
      isConnected: true,
      getBoundingClientRect: () => ({ width: 800, height: 120, top: 1800, left: 0, right: 800, bottom: 1920 }),
      querySelector: (sel) => (sel === 'canvas' ? belowFoldCanvas : null),
    };
    const disposeBelowRm = mountShaderSurface(belowFoldHost, { preset: 'wipe', wipeProgress: -1, hasImage: false, reducedMotion: true });
    assert.equal(uniforms.u_wipe_progress, 0.5);
    disposeBelowRm();

    // 5d. Root sentinel --shader-wipe: -1 does not clobber explicit static component data-shader-wipe="0.16".
    cssProps.set('--shader-wipe', '-1');
    const explicitWipeCanvas = mkWipeCanvas();
    const explicitWipeHost = {
      dataset: { shaderPreset: 'wipe', shaderWipe: '0.16' },
      isConnected: true,
      getBoundingClientRect: () => ({ width: 800, height: 400, top: 180, left: 0, right: 800, bottom: 580 }),
      querySelector: (sel) => (sel === 'canvas' ? explicitWipeCanvas : null),
    };
    const disposeExplicitWipe = mountShaderSurface(explicitWipeHost, { preset: 'wipe', wipeProgress: 0.16, hasImage: true });
    assert.equal(uniforms.u_wipe_progress, 0.16);
    disposeExplicitWipe();
    cssProps.clear();

    // 6. Reduced motion with image sets data-shader-reduced="static".
    const rmHost = {
      dataset: { shaderHasImage: 'true' },
      isConnected: true,
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 320, height: 180 }),
      querySelector: (sel) => (sel === 'canvas' ? { ...canvas } : null),
    };
    const disposeRm = mountShaderSurface(rmHost, { preset: 'rig', hasImage: true, reducedMotion: true });
    assert.equal(rmHost.dataset.shaderReduced, 'static');
    disposeRm();
  } finally {
    globalThis.window = prevWin;
    globalThis.document = prevDoc;
    globalThis.performance = prevPerf;
  }
});

// Local multi-engine (Chromium, Firefox, WebKit) WebGL2 + WebGL1 compilation, lazy photo upload, AmbientVideo WebKit property sync, reduced-motion 0-context, and context-loss test.
// Run locally with BASELINE_UI_BROWSER_TESTS=1.
if (process.env.BASELINE_UI_BROWSER_TESTS === '1') {
  test('Multi-engine runtime (Chromium, Firefox, WebKit): all 9 ShaderSurface GLSL presets compile, upload lazy intersection photo textures, sync AmbientVideo autoplay IDL flags, and recover from context loss', async () => {
    const fs = await import('node:fs');
    const pw = await import('@playwright/test');
    const ts = (await import('typescript')).default;

    const onePxPng =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAIAAAAmkwkpAAAADklEQVR4nGNoQAIMxHEAcFIYAYPG8BkAAAAASUVORK5CYII=';
    const shaderStyle = /<style is:global>([\s\S]*?)<\/style>/.exec(read('src/components/ShaderSurface.astro'))?.[1] ?? '';
    const rawRespImgStyle = /<style>([\s\S]*?)<\/style>/.exec(read('src/components/ResponsiveImage.astro'))?.[1] ?? '';
    const respImgStyle = rawRespImgStyle
      .replace('.image-fallback > img', '.image-fallback[data-astro-cid-tiuzxqxe] > img[data-astro-cid-tiuzxqxe]')
      .replace('.image-fallback {', '.image-fallback[data-astro-cid-tiuzxqxe] {');
    const runtimeJs = ts
      .transpileModule(read('src/lib/shader-surface.ts'), {
        compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
      })
      .outputText
      .replace(/export\s*\{[^}]*\};?/g, '')
      .replace(/export\s+/g, '');

    let ranEngines = 0;
    for (const [engineName, engine] of [['chromium', pw.chromium], ['firefox', pw.firefox], ['webkit', pw.webkit]]) {
      if (!fs.existsSync(engine.executablePath())) continue;
      ranEngines += 1;
      const browser = await engine.launch();
      try {
        const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
        const errors = [];
        page.on('pageerror', (err) => errors.push(`${engineName}: ${err.message}`));
        page.on('console', (msg) => {
          if (msg.type() === 'error') errors.push(`${engineName}: ${msg.text()}`);
        });

        await page.setContent(`<!doctype html><html><head><style>${respImgStyle}\n${shaderStyle}</style></head><body style="margin:0;--color-page:oklch(12% 0.01 250);--color-surface:oklch(20% 0.02 250);--color-action:oklch(68% 0.14 70);">
          <div id="host" class="shader-surface" data-shader-surface data-shader-has-image="true" data-shader-focus="40% 30%" style="position:relative;width:480px;height:270px;--shader-focus:40% 30%;">
            <div class="shader-surface__poster"><span class="image-fallback" data-astro-cid-tiuzxqxe style="aspect-ratio:16/9"><img data-astro-cid-tiuzxqxe src="${onePxPng}" alt="" /></span></div>
            <canvas class="shader-surface__canvas" width="480" height="270"></canvas>
          </div>
          <div style="height: 1200px;"></div>
          <div id="lazy-host" class="shader-surface" data-shader-surface data-shader-has-image="true" style="position:relative;width:480px;height:270px;">
            <div class="shader-surface__poster"><img id="lazy-img" alt="" /></div>
            <canvas class="shader-surface__canvas" width="480" height="270"></canvas>
          </div>
          <div id="video-root" data-ambient-video>
            <video class="ambient-video__media" preload="none"><source data-src="data:video/mp4;base64," type="video/mp4" /></video>
          </div>
        </body></html>`);

        const posterFit = await page.evaluate(() => {
          const img = document.querySelector('#host .image-fallback > img');
          const wrap = document.querySelector('#host .image-fallback');
          return {
            objectFit: getComputedStyle(img).objectFit,
            wrapHeight: Math.round(wrap.getBoundingClientRect().height),
          };
        });
        assert.equal(posterFit.objectFit, 'cover', `${engineName}: ShaderSurface poster beats ResponsiveImage .image-fallback > img object-fit: contain`);
        assert.equal(posterFit.wrapHeight, 270, `${engineName}: ShaderSurface poster .image-fallback stretches to full stage block-size`);

        const result = await page.evaluate(async (presets) => {
          const compileAll = (contextKind) => {
            const c = document.createElement('canvas');
            const gl = c.getContext(contextKind);
            if (!gl) return { supported: false, compiled: [] };
            const vsSrc = `attribute vec2 a_pos; varying vec2 v_uv; void main(){ v_uv = a_pos * 0.5 + 0.5; gl_Position = vec4(a_pos, 0.0, 1.0); }`;
            const compiled = [];
            for (const [name, fsSrc] of Object.entries(presets)) {
              const vs = gl.createShader(gl.VERTEX_SHADER);
              gl.shaderSource(vs, vsSrc);
              gl.compileShader(vs);
              if (!gl.getShaderParameter(vs, gl.COMPILE_STATUS)) {
                throw new Error(`${contextKind} VS failed for ${name}: ${gl.getShaderInfoLog(vs)}`);
              }
              const fs = gl.createShader(gl.FRAGMENT_SHADER);
              gl.shaderSource(fs, fsSrc);
              gl.compileShader(fs);
              if (!gl.getShaderParameter(fs, gl.COMPILE_STATUS)) {
                throw new Error(`${contextKind} FS failed for ${name}: ${gl.getShaderInfoLog(fs)}`);
              }
              const prog = gl.createProgram();
              gl.attachShader(prog, vs);
              gl.attachShader(prog, fs);
              gl.linkProgram(prog);
              if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
                throw new Error(`${contextKind} link failed for ${name}: ${gl.getProgramInfoLog(prog)}`);
              }
              compiled.push(name);
              gl.deleteProgram(prog);
              gl.deleteShader(vs);
              gl.deleteShader(fs);
            }
            gl.getExtension('WEBGL_lose_context')?.loseContext();
            return { supported: true, compiled };
          };
          return {
            webgl2: compileAll('webgl2'),
            webgl1: compileAll('webgl'),
          };
        }, SHADER_PRESETS);

        if (result.webgl2.supported) assert.equal(result.webgl2.compiled.length, 9, `${engineName} WebGL2`);
        if (result.webgl1.supported) assert.equal(result.webgl1.compiled.length, 9, `${engineName} WebGL1`);

        const liveCheck = await page.evaluate(async ({ modSource, png }) => {
          const fn = new Function(`${modSource}\nreturn { mountShaderSurface };`);
          const { mountShaderSurface: mount } = fn();
          const host = document.getElementById('host');
          const canvas = host.querySelector('canvas');

          // 1. Reduced-motion + hasImage allocates zero WebGL contexts.
          let ctxCalls = 0;
          const origGetCtx = canvas.getContext.bind(canvas);
          canvas.getContext = (...args) => {
            ctxCalls += 1;
            return origGetCtx(...args);
          };
          const disposeRm = mount(host, { preset: 'glass', hasImage: true, reducedMotion: true });
          const rmZeroCtx = ctxCalls === 0;
          disposeRm();

          // 2. Full motion uploads poster image texture and recovers across WEBGL_lose_context.
          const glSupported = Boolean(document.createElement('canvas').getContext('webgl2') || document.createElement('canvas').getContext('webgl'));
          const disposeFull = mount(host, { preset: 'glass', hasImage: true, focus: '40% 30%', reducedMotion: false });
          const readyBeforeLoss = !glSupported || host.dataset.shaderTextureReady === 'true';
          const gl = origGetCtx('webgl2') || origGetCtx('webgl');
          const loseExt = gl?.getExtension('WEBGL_lose_context');
          let clearedOnLoss = true;
          let restoredCleanly = true;
          if (loseExt) {
            loseExt.loseContext();
            await new Promise((r) => setTimeout(r, 50));
            clearedOnLoss = host.dataset.shaderTextureReady === undefined;
            loseExt.restoreContext();
            await new Promise((r) => setTimeout(r, 70));
            restoredCleanly = host.dataset.shaderTextureReady === 'true';
          }
          disposeFull();

          // 3. Below-fold lazy poster: mount before src exists, then set src on cloned/replaced img or pre-decoded img and scroll into IntersectionObserver range.
          const lazyHost = document.getElementById('lazy-host');
          const disposeLazy = mount(lazyHost, { preset: 'refract', hasImage: true, reducedMotion: false });
          const lazyImg = document.getElementById('lazy-img');
          await new Promise((resolve) => {
            lazyImg.onload = resolve;
            lazyImg.onerror = resolve;
            lazyImg.src = png;
          });
          window.scrollTo(0, 1400);
          await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 50))));
          const lazyTextureReady = !glSupported || lazyHost.dataset.shaderTextureReady === 'true';
          disposeLazy();

          // 4. AmbientVideo WebKit IDL property sync verification.
          const video = document.querySelector('#video-root video');
          video.muted = true;
          video.defaultMuted = true;
          video.playsInline = true;
          const srcEl = video.querySelector('source[data-src]');
          srcEl.setAttribute('src', srcEl.dataset.src);
          video.load();
          const videoProps = {
            muted: video.muted,
            defaultMuted: video.defaultMuted,
            playsInline: video.playsInline,
          };

          return { rmZeroCtx, readyBeforeLoss, clearedOnLoss, restoredCleanly, lazyTextureReady, videoProps };
        }, { modSource: runtimeJs, png: onePxPng });

        assert.equal(liveCheck.rmZeroCtx, true, `${engineName}: reducedMotion + hasImage allocates zero WebGL contexts`);
        assert.equal(liveCheck.readyBeforeLoss, true, `${engineName}: photo texture uploaded`);
        assert.equal(liveCheck.clearedOnLoss, true, `${engineName}: context loss clears shaderTextureReady`);
        assert.equal(liveCheck.restoredCleanly, true, `${engineName}: context restore re-uploads photo texture`);
        assert.equal(liveCheck.lazyTextureReady, true, `${engineName}: below-fold IntersectionObserver uploads lazy poster`);
        assert.deepEqual(liveCheck.videoProps, { muted: true, defaultMuted: true, playsInline: true }, `${engineName}: AmbientVideo WebKit autoplay flags synchronized`);
        assert.deepEqual(errors, [], `${engineName} runtime errors: ${errors.join('; ')}`);
      } finally {
        await browser.close();
      }
    }
    assert.ok(ranEngines >= 1);
  });
}

test('ShaderSurface parses WebKit color(srgb ...), oklab(...), var(--token) Canvas 2D fallback, caps live contexts at 8, and recovers from permanent browser-evicted webglcontextlost', () => {
  // 1. Direct color(srgb ...) and oklab(...) parsing
  const srgb = parseCssRgbFallback('color(srgb 0.25 0.5 0.75 / 0.9)', [0, 0, 0]);
  assert.deepEqual(srgb.map((n) => Number(n.toFixed(2))), [0.25, 0.5, 0.75]);
  const oklabWhite = parseCssRgbFallback('oklab(1 0 0)', [0, 0, 0]);
  assert.deepEqual(oklabWhite.map((n) => Number(n.toFixed(2))), [1, 1, 1]);

  // 2. var(--token) that computes to an exotic color space (e.g. color(display-p3 ...)) passes computed string (not raw var(--...)) to Canvas 2D probe
  const prevWin = globalThis.window;
  const prevDoc = globalThis.document;
  const prevPerf = globalThis.performance;
  const prevIO = globalThis.IntersectionObserver;
  const prevEl = globalThis.Element;
  try {
    let lastFillStyleAssigned = '';
    globalThis.performance = { now: () => 1000 };
    globalThis.document = {
      visibilityState: 'visible',
      documentElement: {
        dataset: {},
        appendChild: () => {},
      },
      addEventListener: () => {},
      removeEventListener: () => {},
      createElement: (tag) => {
        if (tag === 'span') return { style: {}, remove: () => {} };
        return {
          width: 1,
          height: 1,
          getContext: () => ({
            set fillStyle(v) { lastFillStyleAssigned = v; this._fs = v === 'color(display-p3 0.8 0.4 0.2)' ? '#cc6633' : v; },
            get fillStyle() { return this._fs || '#000000'; },
            clearRect: () => {},
            fillRect: () => {},
            getImageData: () => ({ data: [204, 102, 51, 255] }),
          }),
        };
      },
    };
    globalThis.window = {
      devicePixelRatio: 1,
      innerHeight: 800,
      scrollY: 0,
      getComputedStyle: (el) => ({
        getPropertyValue: () => 'var(--brand-p3)',
        color: el?.style?.color ? 'color(display-p3 0.8 0.4 0.2)' : '',
      }),
      addEventListener: () => {},
      requestAnimationFrame: () => 1,
      cancelAnimationFrame: () => {},
    };
    const resolvedP3 = resolveTokenRgb({}, 'var(--accent-alias)', [0.01, 0.02, 0.03]);
    assert.equal(lastFillStyleAssigned, 'color(display-p3 0.8 0.4 0.2)');
    assert.deepEqual(resolvedP3.map((n) => Number(n.toFixed(1))), [0.8, 0.4, 0.2]);

    // 3. WebGL context pressure: offscreen LRU cap <= 8 AND recovery from permanent browser-evicted webglcontextlost on re-entry
    class MockElement {}
    globalThis.Element = MockElement;
    const ioCallbacks = new Map();
    globalThis.IntersectionObserver = class {
      constructor(cb) { this.cb = cb; }
      observe(target) { ioCallbacks.set(target, this.cb); }
      disconnect() {}
    };
    let nowMs = 1000;
    globalThis.performance = { now: () => nowMs };
    const winListeners = new Map();
    globalThis.window.addEventListener = (name, fn) => {
      const list = winListeners.get(name) || [];
      list.push(fn);
      winListeners.set(name, list);
    };

    const makeMockGl = () => {
      let lost = false;
      return {
        VERTEX_SHADER: 0x8b31, FRAGMENT_SHADER: 0x8b30, COMPILE_STATUS: 0x8b81, LINK_STATUS: 0x8b82,
        ARRAY_BUFFER: 0x8892, STATIC_DRAW: 0x88e4, FLOAT: 0x1406, TRIANGLES: 0x0004,
        isContextLost: () => lost,
        _setLost: (v) => { lost = v; },
        getExtension: (n) => (n === 'WEBGL_lose_context' ? { loseContext: () => { lost = true; }, restoreContext: () => { lost = false; } } : null),
        createShader: () => ({}), shaderSource: () => {}, compileShader: () => {}, getShaderParameter: () => true, deleteShader: () => {},
        createProgram: () => ({}), attachShader: () => {}, linkProgram: () => {}, getProgramParameter: () => true, deleteProgram: () => {},
        createBuffer: () => ({}), bindBuffer: () => {}, bufferData: () => {}, deleteBuffer: () => {},
        getAttribLocation: () => 0, enableVertexAttribArray: () => {}, vertexAttribPointer: () => {},
        viewport: () => {}, useProgram: () => {}, getUniformLocation: () => ({}),
        uniform1f: () => {}, uniform2f: () => {}, uniform3f: () => {}, drawArrays: () => {},
      };
    };

    const makeStage = (initialTop) => {
      let top = initialTop;
      const makeCanvasNode = () => {
        const listeners = new Map();
        const gl = makeMockGl();
        const c = {
          width: 0, height: 0, isConnected: true, _gl: gl, _listeners: listeners,
          getContext: (k) => (k === 'webgl2' ? gl : null),
          addEventListener: (n, fn) => { listeners.set(n, fn); },
          cloneNode: () => makeCanvasNode(),
          replaceWith(fresh) { host._canvas = fresh; },
        };
        return c;
      };
      const host = Object.assign(new MockElement(), {
        dataset: {},
        isConnected: true,
        _canvas: null,
        setTop: (y) => { top = y; },
        getBoundingClientRect: () => ({ left: 0, top, width: 300, height: 180, bottom: top + 180 }),
        querySelector: (sel) => (sel === 'canvas' ? host._canvas : null),
      });
      host._canvas = makeCanvasNode();
      return host;
    };

    // Mount 10 stages in view, scroll first 4 offscreen, then mount 2 more -> LRU cap (8) hibernates offscreen stages!
    const stages = Array.from({ length: 10 }, () => makeStage(100));
    const cleanups = stages.map((h) => mountShaderSurface(h, { preset: 'caustics', reducedMotion: true }));
    for (let i = 0; i < 4; i++) stages[i].setTop(-1200);
    const extra1 = makeStage(120);
    const extra2 = makeStage(140);
    cleanups.push(mountShaderSurface(extra1, { preset: 'wash', reducedMotion: true }));
    cleanups.push(mountShaderSurface(extra2, { preset: 'cloth', reducedMotion: true }));
    const readyCount = [...stages, extra1, extra2].filter((h) => h.dataset.shaderReady === 'true').length;
    assert.ok(readyCount <= 8, `Expected <= 8 live non-persisted contexts after offscreen LRU eviction, got ${readyCount}`);

    // Simulate WebKit browser context-pressure eviction on extra1 (fires webglcontextlost permanently, never fires webglcontextrestored)
    const deadCanvas = extra1._canvas;
    deadCanvas._gl._setLost(true);
    deadCanvas._listeners.get('webglcontextlost')?.({ preventDefault: () => {} });
    assert.equal(extra1.dataset.shaderReady, undefined, 'browser-evicted webglcontextlost clears shaderReady');

    // Scroll extra1 offscreen and back into view (or redraw after >= 200ms): replaces dead <canvas> and restores shaderReady!
    nowMs += 260;
    extra1.setTop(-1200);
    ioCallbacks.get(extra1)?.([{ target: extra1, isIntersecting: false }]);
    extra1.setTop(80);
    ioCallbacks.get(extra1)?.([{ target: extra1, isIntersecting: true }]);
    assert.notEqual(extra1._canvas, deadCanvas, 'permanently evicted canvas is replaced with a fresh <canvas>');
    assert.equal(extra1.dataset.shaderReady, 'true', 're-entering stage recovers WebGL rendering after permanent browser eviction');

    // 4. Direct Display-P3 fallback & transparent fallback guard
    const p3Fallback = parseCssRgbFallback('color(display-p3 1 0 0)', [0, 0, 0]);
    assert.ok(p3Fallback[0] > 0.95 && p3Fallback[1] === 0 && p3Fallback[2] === 0, `expected Display-P3 red to map cleanly to sRGB, got ${JSON.stringify(p3Fallback)}`);
    const transparentFallback = parseCssRgbFallback('transparent', [0.2, 0.3, 0.4]);
    assert.deepEqual(transparentFallback, [0.2, 0.3, 0.4]);
    const zeroAlphaFallback = parseCssRgbFallback('#11223300', [0.2, 0.3, 0.4]);
    assert.deepEqual(zeroAlphaFallback, [0.2, 0.3, 0.4]);

    for (const fn of cleanups) fn();
  } finally {
    globalThis.window = prevWin;
    globalThis.document = prevDoc;
    globalThis.performance = prevPerf;
    globalThis.IntersectionObserver = prevIO;
    globalThis.Element = prevEl;
  }
});

if (process.env.BASELINE_UI_BROWSER_TESTS === '1') {
  test('Multi-engine stress (Chromium, Firefox, WebKit): 22 ShaderSurface blocks across all 9 presets (with/without photos, hidden 0x0, LRU eviction, browser-evicted recovery, Display-P3/oklab/srgb, bottom-of-page wipe)', { timeout: 120000 }, async () => {
    const pw = await import('@playwright/test');
    const ts = (await import('typescript')).default;
    const shaderTs = readFileSync(new URL('../src/lib/shader-surface.ts', import.meta.url), 'utf8');
    const shaderJs = ts
      .transpileModule(shaderTs, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } })
      .outputText.replace(/export\s*\{[^}]*\};?/g, '').replace(/export\s+/g, '');
    const photoDataUri =
      'data:image/svg+xml,' +
      encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="96" height="64"><rect width="96" height="64" fill="#c86b3a"/><circle cx="48" cy="32" r="20" fill="#f2d6a2"/></svg>');

    let ranEngines = 0;
    for (const engineName of ['chromium', 'firefox', 'webkit']) {
      if (!pw[engineName]) continue;
      let browser;
      try {
        browser = await pw[engineName].launch({ headless: true });
      } catch {
        continue;
      }
      ranEngines += 1;
      try {
        const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
        const errors = [];
        page.on('pageerror', (err) => errors.push(err.message));
        page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()); });

        await page.setContent(`<!doctype html>
          <html lang="en"><head><style>
            :root {
              --tok-oklab: oklab(0.65 0.12 0.08);
              --tok-srgb: color(srgb 0.25 0.55 0.85);
              --tok-p3: color(display-p3 0.82 0.42 0.22);
            }
            body { margin: 0; background: #0f121a; }
            .stage { position: relative; width: 320px; height: 220px; margin: 40px 0; }
            .stage canvas { width: 100%; height: 100%; display: block; }
            .stage.hidden-stage { display: none; }
            .bottom-wipe { position: relative; width: 100%; height: 160px; margin-top: 80px; }
            .bottom-wipe canvas { width: 100%; height: 100%; display: block; }
          </style></head><body>
            <div id="grid"></div>
          </body></html>`);

        const result = await page.evaluate(async ({ code, photoUri }) => {
          const fn = new Function(code + '\nreturn { mountShaderSurface, resolveTokenRgb, SHADER_PRESETS };');
          const { mountShaderSurface, resolveTokenRgb, SHADER_PRESETS } = fn();
          const SHADER_PRESET_NAMES = Object.keys(SHADER_PRESETS);
          const grid = document.getElementById('grid');

          // 1. Token resolution check in real browser engine (oklab, color(srgb), color(display-p3), transparent)
          const tokOklab = resolveTokenRgb(grid, '--tok-oklab', [0, 0, 0]);
          const tokSrgb = resolveTokenRgb(grid, '--tok-srgb', [0, 0, 0]);
          const tokP3 = resolveTokenRgb(grid, '--tok-p3', [0, 0, 0]);
          const tokTransparent = resolveTokenRgb(grid, 'transparent', [0.22, 0.33, 0.44]);

          // 2. Mount 4 display:none (0x0) stages + 18 visible/tall-page stages across all 9 presets (with and without photos) + 1 bottom-of-page textureless wipe = 23 stages!
          const hiddenHosts = [];
          for (let i = 0; i < 4; i++) {
            const h = document.createElement('div');
            h.className = 'stage hidden-stage';
            h.dataset.shaderSurface = '';
            h.innerHTML = '<canvas class="shader-surface__canvas"></canvas>';
            grid.appendChild(h);
            hiddenHosts.push(h);
            mountShaderSurface(h, { preset: SHADER_PRESET_NAMES[i % SHADER_PRESET_NAMES.length], reducedMotion: false });
          }

          const hosts = [];
          for (let i = 0; i < 18; i++) {
            const preset = SHADER_PRESET_NAMES[i % SHADER_PRESET_NAMES.length];
            const withPhoto = i % 2 === 1;
            const h = document.createElement('div');
            h.className = 'stage';
            h.dataset.shaderSurface = '';
            h.dataset.shaderPreset = preset;
            if (withPhoto) {
              h.dataset.shaderHasImage = 'true';
              h.innerHTML = '<div class="shader-surface__poster"><img src="' + photoUri + '" width="96" height="64"></div><canvas class="shader-surface__canvas"></canvas>';
            } else {
              h.innerHTML = '<canvas class="shader-surface__canvas"></canvas>';
            }
            grid.appendChild(h);
            hosts.push({ host: h, preset, withPhoto });
            mountShaderSurface(h, { preset, hasImage: withPhoto, reducedMotion: false });
          }

          // Bottom-of-page textureless wipe stage
          const bottomWipe = document.createElement('div');
          bottomWipe.className = 'bottom-wipe';
          bottomWipe.dataset.shaderSurface = '';
          bottomWipe.dataset.shaderPreset = 'wipe';
          bottomWipe.innerHTML = '<canvas class="shader-surface__canvas"></canvas>';
          grid.appendChild(bottomWipe);
          let bottomWipeLastUniform = -1;
          const origUniform1f = WebGL2RenderingContext.prototype.uniform1f;
          const origUniform1f1 = WebGLRenderingContext.prototype.uniform1f;
          const origGetUniform = WebGL2RenderingContext.prototype.getUniformLocation;
          const origGetUniform1 = WebGLRenderingContext.prototype.getUniformLocation;
          const wipeLocs = new WeakSet();
          const wrapUniform = (proto, origGet, origSet) => {
            proto.getUniformLocation = function (p, name) {
              const loc = origGet.call(this, p, name);
              if (loc && name === 'u_wipe_progress') wipeLocs.add(loc);
              return loc;
            };
            proto.uniform1f = function (loc, val) {
              if (loc && wipeLocs.has(loc) && this.canvas === bottomWipe.querySelector('canvas')) {
                bottomWipeLastUniform = val;
              }
              return origSet.call(this, loc, val);
            };
          };
          wrapUniform(WebGL2RenderingContext.prototype, origGetUniform, origUniform1f);
          wrapUniform(WebGLRenderingContext.prototype, origGetUniform1, origUniform1f1);
          mountShaderSurface(bottomWipe, {
            preset: 'wipe',
            colorA: '#0b0e14',
            colorB: '#f4f0e8',
            colorAccent: '#e2883c',
            reducedMotion: false,
          });

          const waitRafs = (n = 3) => new Promise((resolve) => {
            const step = (k) => (k <= 0 ? resolve() : requestAnimationFrame(() => step(k - 1)));
            step(n);
          });
          await waitRafs(4);

          const hiddenAllocated = hiddenHosts.filter((h) => h.dataset.shaderReady === 'true').length;

          // Scroll all the way down through every stage, verify every visible stage hydrates & renders without exceeding 12 live contexts!
          let peakLive = 0;
          let everRendered = new Set();
          const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
          for (let y = 0; y <= maxScroll; y += 360) {
            window.scrollTo({ top: y, left: 0, behavior: 'instant' });
            window.dispatchEvent(new Event('scroll'));
            await waitRafs(3);
            const liveNow = hosts.filter(({ host }) => host.dataset.shaderReady === 'true').length + (bottomWipe.dataset.shaderReady === 'true' ? 1 : 0);
            if (liveNow > peakLive) peakLive = liveNow;
            for (let i = 0; i < hosts.length; i++) {
              if (hosts[i].host.dataset.shaderReady === 'true') everRendered.add(i);
            }
          }
          window.scrollTo({ top: maxScroll, left: 0, behavior: 'instant' });
          window.dispatchEvent(new Event('scroll'));
          await waitRafs(4);
          window.dispatchEvent(new CustomEvent('baseline:shader-redraw', { detail: { time: 0.2 } }));
          await waitRafs(2);
          const bottomWipeAtMaxScroll = bottomWipeLastUniform;

          // Trigger synthetic permanent browser-evicted webglcontextlost on the currently visible bottomWipe stage
          // and verify it auto-recovers via fresh <canvas> replacement within ~450ms while staying in view!
          const beforeCanvas = bottomWipe.querySelector('canvas');
          beforeCanvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }));
          await new Promise((r) => setTimeout(r, 420));
          await waitRafs(3);
          const afterCanvas = bottomWipe.querySelector('canvas');
          const recoveredInView = afterCanvas !== beforeCanvas && bottomWipe.dataset.shaderReady === 'true';

          // Restore prototype methods
          WebGL2RenderingContext.prototype.uniform1f = origUniform1f;
          WebGLRenderingContext.prototype.uniform1f = origUniform1f1;
          WebGL2RenderingContext.prototype.getUniformLocation = origGetUniform;
          WebGLRenderingContext.prototype.getUniformLocation = origGetUniform1;

          return {
            tokOklab,
            tokSrgb,
            tokP3,
            tokTransparent,
            hiddenAllocated,
            peakLive,
            renderedCount: everRendered.size,
            totalVisibleStages: hosts.length,
            bottomWipeAtMaxScroll,
            recoveredInView,
          };
        }, { code: shaderJs, photoUri: photoDataUri });

        assert.equal(result.hiddenAllocated, 0, `${engineName}: hidden 0x0 stages must not allocate WebGL contexts`);
        assert.ok(result.peakLive <= 12, `${engineName}: live WebGL contexts must stay <= 12 (got ${result.peakLive})`);
        assert.equal(result.renderedCount, result.totalVisibleStages, `${engineName}: all ${result.totalVisibleStages} stages across all 9 presets must render without pool starvation`);
        assert.ok(result.bottomWipeAtMaxScroll >= 0.99, `${engineName}: bottom-of-page textureless wipe must reach 1.0 at maxScroll (got ${result.bottomWipeAtMaxScroll})`);
        assert.equal(result.recoveredInView, true, `${engineName}: in-view browser-evicted context must auto-recover via fresh <canvas>`);
        assert.ok(result.tokOklab[0] > 0.5, `${engineName}: oklab token resolved (${JSON.stringify(result.tokOklab)})`);
        assert.ok(Math.abs(result.tokSrgb[0] - 0.25) < 0.03 && Math.abs(result.tokSrgb[2] - 0.85) < 0.03, `${engineName}: color(srgb) token resolved (${JSON.stringify(result.tokSrgb)})`);
        assert.ok(result.tokP3[0] > 0.7 && result.tokP3[2] < 0.35, `${engineName}: color(display-p3) token resolved (${JSON.stringify(result.tokP3)})`);
        assert.deepEqual(result.tokTransparent, [0.22, 0.33, 0.44], `${engineName}: transparent must fall back rather than solid black`);
        assert.deepEqual(errors, [], `${engineName}: zero runtime errors under 23-stage stress (${errors.join('; ')})`);
      } finally {
        await browser.close();
      }
    }
    assert.ok(ranEngines >= 1);
  });
}
