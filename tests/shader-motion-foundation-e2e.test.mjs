import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { mountBehaviours, registerBehaviours } from '../src/lib/behaviours.ts';
import { SHADER_PRESETS, mountShaderSurface } from '../src/lib/shader-surface.ts';
import { setupImpression } from '../scripts/setup-impression.mjs';
import { inspectAuthorCSS, inspectCssGuardrails, inspectSourceTree } from '../scripts/css-contracts.mjs';
import { record } from '../scripts/record-motion.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('behaviours.ts isolates throwing mount and cleanup handlers and mounts late DOM additions on astro:page-load', () => {
  const docTarget = new EventTarget();
  const winTarget = new EventTarget();
  const dataset = {};
  const elements = new Map();
  const makeEl = (id) => ({ id, dataset: {} });

  const docMock = {
    readyState: 'complete',
    documentElement: { dataset },
    ownerDocument: null,
    querySelectorAll: (sel) => elements.get(sel) ?? [],
    addEventListener: docTarget.addEventListener.bind(docTarget),
    removeEventListener: docTarget.removeEventListener.bind(docTarget),
    dispatchEvent: docTarget.dispatchEvent.bind(docTarget),
  };
  const winMock = {
    matchMedia: (q) => ({ media: q, matches: false }),
    addEventListener: winTarget.addEventListener.bind(winTarget),
    removeEventListener: winTarget.removeEventListener.bind(winTarget),
    dispatchEvent: winTarget.dispatchEvent.bind(winTarget),
  };

  const prevDoc = globalThis.document;
  const prevWin = globalThis.window;
  const prevHtmlEl = globalThis.HTMLElement;
  const prevConsoleErr = console.error;
  globalThis.document = docMock;
  globalThis.window = winMock;
  delete globalThis.HTMLElement;
  console.error = () => {};

  try {
    const broken = makeEl('broken-1');
    const healthy = makeEl('healthy-1');
    const late = makeEl('healthy-2');
    elements.set('[data-broken]', [broken]);
    elements.set('[data-ok]', [healthy]);

    const log = [];
    const entries = [
      ['[data-broken]', () => { throw new Error('boom-mount'); }],
      ['[data-noisy-cleanup]', (el) => {
        log.push(`mount:${el.id}`);
        return () => { throw new Error('boom-cleanup'); };
      }],
      ['[data-ok]', (el) => {
        log.push(`mount:${el.id}`);
        return () => { log.push(`cleanup:${el.id}`); };
      }],
    ];
    elements.set('[data-noisy-cleanup]', [makeEl('noisy-1')]);

    const dispose = registerBehaviours(entries);
    assert.deepEqual(log, ['mount:noisy-1', 'mount:healthy-1']);
    assert.equal(dataset.behavioursReady, 'true');

    // Initial astro:page-load with no new elements does not double-mount or tear down healthy mounts.
    docMock.dispatchEvent(new Event('astro:page-load'));
    assert.deepEqual(log, ['mount:noisy-1', 'mount:healthy-1']);

    // Late-inserted element before astro:page-load mounts incrementally without tearing down healthy-1.
    elements.set('[data-ok]', [healthy, late]);
    docMock.dispatchEvent(new Event('astro:page-load'));
    assert.deepEqual(log, ['mount:noisy-1', 'mount:healthy-1', 'mount:healthy-2']);

    // Disposal runs all cleanups even when noisy-1's cleanup throws, and clears data-behaviours-ready.
    dispose();
    assert.ok(log.includes('cleanup:healthy-1'));
    assert.ok(log.includes('cleanup:healthy-2'));
    assert.equal('behavioursReady' in dataset, false);

    // Reversible OS matchMedia + Studio Shell baseline:reduced-motion cleanly unmounts and remounts behaviours.
    const rmMediaListeners = new Set();
    let osReduced = false;
    winMock.matchMedia = (q) => ({
      media: q,
      get matches() { return q.includes('prefers-reduced-motion') ? osReduced : false; },
      addEventListener: (_ev, fn) => rmMediaListeners.add(fn),
      removeEventListener: (_ev, fn) => rmMediaListeners.delete(fn),
    });
    const rmEvents = [];
    const rmEl = makeEl('rm-1');
    elements.set('[data-rm-probe]', [rmEl]);
    const disposeRm = registerBehaviours([
      ['[data-rm-probe]', (_el, { reducedMotion }) => {
        rmEvents.push(`mount:${reducedMotion}`);
        return () => { rmEvents.push(`cleanup:${reducedMotion}`); };
      }],
    ]);
    assert.deepEqual(rmEvents, ['mount:false']);

    // Studio Shell turns reduced motion ON via dataset + event -> cleans up false, remounts with true.
    dataset.baselineReducedMotion = 'true';
    winMock.dispatchEvent(new CustomEvent('baseline:reduced-motion', { detail: { reduced: true } }));
    assert.deepEqual(rmEvents, ['mount:false', 'cleanup:false', 'mount:true']);

    // Studio Shell turns reduced motion OFF -> cleans up true, remounts with false.
    delete dataset.baselineReducedMotion;
    winMock.dispatchEvent(new CustomEvent('baseline:reduced-motion', { detail: { reduced: false } }));
    assert.deepEqual(rmEvents, ['mount:false', 'cleanup:false', 'mount:true', 'cleanup:true', 'mount:false']);

    // OS matchMedia changes to reduce -> cleans up false, remounts with true.
    osReduced = true;
    for (const fn of rmMediaListeners) fn({ matches: true });
    assert.deepEqual(rmEvents, ['mount:false', 'cleanup:false', 'mount:true', 'cleanup:true', 'mount:false', 'cleanup:false', 'mount:true']);

    disposeRm();
    assert.equal(rmMediaListeners.size, 0, 'dispose removes matchMedia change listener');
  } finally {
    console.error = prevConsoleErr;
    globalThis.document = prevDoc;
    globalThis.window = prevWin;
    globalThis.HTMLElement = prevHtmlEl;
  }
});

test('AmbientVideo hides video plate and pause toggle under Studio Shell data-baseline-reduced-motion="true"', () => {
  const ambientSrc = read('src/components/AmbientVideo.astro');
  assert.match(ambientSrc, /html\[data-baseline-reduced-motion="true"\] \.ambient-video__media/);
  assert.match(ambientSrc, /html\[data-baseline-reduced-motion="true"\] \.ambient-video__toggle/);
});

test('global.css sticky-header --header-height fallback beats :root 0px without JS', () => {
  const css = read('src/styles/global.css');
  assert.match(css, /\n\t:root:has\(\[data-sticky-header\]\)\s*\{\r?\n\t\t--header-height:\s*4\.5rem;/);
  assert.doesNotMatch(css, /:where\(:root:has\(\[data-sticky-header\]\)\)/);
});

test('ShaderSurface bottom-of-tall-page wipe completes to 1.0 at max scroll and reduced-motion repaints on resize/tune/restore', () => {
  const uniforms = {};
  let draws = 0;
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
    uniform2f: () => {},
    uniform3f: () => {},
    drawArrays: () => { draws += 1; },
  };

  const prevWin = globalThis.window;
  const prevDoc = globalThis.document;
  const prevPerf = globalThis.performance;

  try {
    let scrollY = 0;
    const scrollHeight = 3600;
    const innerHeight = 900;
    const winListeners = new Map();
    globalThis.performance = { now: () => 1000 };
    globalThis.document = {
      visibilityState: 'visible',
      documentElement: { scrollHeight, dataset: {} },
      addEventListener: () => {},
      removeEventListener: () => {},
      createElement: () => ({ width: 1, height: 1, getContext: () => null }),
    };
    globalThis.window = {
      devicePixelRatio: 1,
      innerHeight,
      get scrollY() { return scrollY; },
      getComputedStyle: () => ({ getPropertyValue: () => '#16161c' }),
      addEventListener: (name, fn) => { winListeners.set(name, fn); },
      requestAnimationFrame: () => 1,
      cancelAnimationFrame: () => {},
    };

    // Element near bottom of 3600px tall page: docTop = 3240, so at maxScroll = 2700 its rect.top is 540 (> vh * 0.42 = 378).
    const docTop = 3240;
    for (const hasImage of [true, false]) {
      scrollY = 0;
      const canvas = {
        width: 0,
        height: 0,
        isConnected: true,
        getContext: (kind) => (kind === 'webgl2' ? mockGl : null),
        addEventListener: () => {},
      };
      const host = {
        dataset: { shaderPreset: 'wipe', shaderWipe: '-1', ...(hasImage ? { shaderHasImage: 'true' } : {}) },
        isConnected: true,
        getBoundingClientRect: () => ({
          left: 0,
          top: docTop - scrollY,
          width: 800,
          height: 300,
          bottom: docTop - scrollY + 300,
        }),
        querySelector: (sel) => (sel === 'canvas' ? canvas : null),
      };
      const dispose = mountShaderSurface(host, { preset: 'wipe', wipeProgress: -1, hasImage });
      assert.equal(uniforms.u_wipe_progress, 0, `bottom wipe (hasImage=${hasImage}) starts at 0 before entering viewport`);

      scrollY = 2520; // rect.top = 720 (mid-entry)
      winListeners.get('baseline:shader-redraw')?.({ detail: { scroll: scrollY / 2700 } });
      assert.ok(
        uniforms.u_wipe_progress > 0.25 && uniforms.u_wipe_progress < 0.85,
        `bottom wipe (hasImage=${hasImage}) reaches mid-transition at y=${scrollY}, got ${uniforms.u_wipe_progress}`,
      );

      scrollY = 2700; // 100% max scroll (rect.top = 540)
      winListeners.get('baseline:shader-redraw')?.({ detail: { scroll: 1 } });
      assert.equal(uniforms.u_wipe_progress, 1, `bottom wipe (hasImage=${hasImage}) completes to 1.0 at max scroll`);
      dispose();
    }

    // Reduced-motion atmospheric surface still repaints on viewport resize, baseline:tune, and context restore.
    let boxW = 400;
    const canvasListeners = new Map();
    const rmCanvas = {
      width: 0,
      height: 0,
      isConnected: true,
      getContext: (kind) => (kind === 'webgl2' ? mockGl : null),
      addEventListener: (name, fn) => { canvasListeners.set(name, fn); },
    };
    const rmHost = {
      dataset: { shaderPreset: 'caustics' },
      isConnected: true,
      getBoundingClientRect: () => ({ left: 0, top: 0, width: boxW, height: 240 }),
      querySelector: (sel) => (sel === 'canvas' ? rmCanvas : null),
    };
    const drawsStart = draws;
    const disposeRm = mountShaderSurface(rmHost, { preset: 'caustics', reducedMotion: true });
    assert.equal(draws, drawsStart + 1);
    boxW = 640;
    winListeners.get('resize')?.();
    assert.equal(rmCanvas.width, 640);
    assert.equal(draws, drawsStart + 2, 'resize under reducedMotion repaints resized canvas');
    winListeners.get('baseline:tune')?.();
    assert.equal(draws, drawsStart + 3, 'baseline:tune under reducedMotion repaints updated tokens');
    canvasListeners.get('webglcontextlost')?.({ preventDefault: () => {} });
    assert.equal(rmHost.dataset.shaderReady, undefined, 'context loss clears data-shader-ready');
    canvasListeners.get('webglcontextrestored')?.();
    assert.equal(rmHost.dataset.shaderReady, 'true', 'context restore under reducedMotion repaints and sets data-shader-ready');
    assert.equal(draws, drawsStart + 4);
    disposeRm();
  } finally {
    globalThis.window = prevWin;
    globalThis.document = prevDoc;
    globalThis.performance = prevPerf;
  }
});

test('setup:impression PinnedScene & PageCurtain and live-product reference CSS pass strict CSS token guardrails', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'impression-css-guard-'));
  try {
    setupImpression({ target: dir, lenis: true, transitions: true, cssScene: true, apply: true });
    const treeReport = inspectSourceTree(dir, ['src']);
    assert.deepEqual(treeReport.issues, [], `setup:impression CSS contract issues: ${JSON.stringify(treeReport.issues)}`);
    for (const rel of [
      'src/components/MotionHead.astro',
      'src/components/PageCurtain.astro',
      'src/components/PinnedScene.astro',
    ]) {
      const src = fs.readFileSync(path.join(dir, rel), 'utf8');
      assert.doesNotMatch(src, /#[0-9a-f]{3,8}\b/i, `${rel} avoids raw hex literals`);
      assert.doesNotMatch(src, /--z-layer-4\b/, `${rel} avoids undefined --z-layer-4`);
    }

    const sceneSrc = fs.readFileSync(path.join(dir, 'src/components/PinnedScene.astro'), 'utf8');
    assert.match(sceneSrc, /visibility:\s*hidden/, 'PinnedScene hides inactive plates from pointer hits and Tab focus');
    assert.match(sceneSrc, /--header-height/, 'PinnedScene title clears sticky headers');
    assert.match(sceneSrc, /#emdash-toolbar/, 'PinnedScene falls back to stacked grid in EmDash edit mode');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }

  const liveProductMd = read('.agents/skills/astro-site-design/references/live-product.md');
  const cssBlock = /```css\r?\n([\s\S]*?)```/.exec(liveProductMd)?.[1] ?? '';
  assert.ok(cssBlock.length > 80, 'live-product.md contains CSS reference block');
  assert.doesNotMatch(cssBlock, /--spacing-section-s/, 'live-product.md avoids undefined --spacing-section-s');
  assert.match(cssBlock, /grid-area:\s*1\s*\/\s*1/, 'live-product.md stacks panels in one grid cell for zero CLS');
  assert.match(cssBlock, /--header-height/, 'live-product.md sticky stage clears sticky headers');
  assert.match(liveProductMd, /registerBehaviours/, 'live-product.md uses registerBehaviours lifecycle');
  assert.deepEqual(inspectAuthorCSS(cssBlock), []);
  assert.deepEqual(inspectCssGuardrails(cssBlock, 'src/styles/live-product.css'), []);
});

if (process.env.BASELINE_UI_BROWSER_TESTS === '1') {
  test('Chromium E2E: all 9 ShaderSurface presets render real pixels across top/mid/bottom of tall page, photo vs non-photo, :root vs props, reduced-motion, _edit, context loss/restore, BFCache pageshow, behaviours-refresh, and record:motion --path', async () => {
    const { chromium } = await import('@playwright/test');

    const shaderAstro = read('src/components/ShaderSurface.astro');
    const shaderCss = /<style is:global>([\s\S]*?)<\/style>/.exec(shaderAstro)?.[1] ?? '';
    const behavioursJs = ts
      .transpileModule(read('src/lib/behaviours.ts'), {
        compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
      })
      .outputText.replace(/export\s*\{[^}]*\};?/g, '').replace(/export\s+/g, '');
    const shaderJs = ts
      .transpileModule(read('src/lib/shader-surface.ts'), {
        compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
      })
      .outputText.replace(/export\s*\{[^}]*\};?/g, '').replace(/export\s+/g, '');

    const browser = await chromium.launch();
    try {
      const context = await browser.newContext({
        viewport: { width: 1280, height: 900 },
        reducedMotion: 'no-preference',
      });
      const page = await context.newPage();
      const pageErrors = [];
      page.on('pageerror', (err) => pageErrors.push(err.message));
      page.on('console', (msg) => {
        if (msg.type() === 'error') pageErrors.push(msg.text());
      });

      // Generate a crisp 64x64 4-quadrant high-contrast PNG data URI inside the browser so photo presets
      // (refract, glass, ripple, rig, wipe) sample distinct RGB texels rather than a flat 1x1 color.
      await page.goto('about:blank');
      const photoDataUri = await page.evaluate(() => {
        const c = document.createElement('canvas');
        c.width = 64;
        c.height = 64;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#e85d35';
        ctx.fillRect(0, 0, 32, 32);
        ctx.fillStyle = '#2b7de9';
        ctx.fillRect(32, 0, 32, 32);
        ctx.fillStyle = '#f2c14e';
        ctx.fillRect(0, 32, 32, 32);
        ctx.fillStyle = '#2fb36d';
        ctx.fillRect(32, 32, 32, 32);
        return c.toDataURL('image/png');
      });

      const presets = ['caustics', 'wash', 'cloth', 'grain', 'refract', 'glass', 'ripple', 'rig', 'wipe'];
      const optical = ['refract', 'glass', 'ripple', 'rig', 'wipe'];

      // Build a 3800px tall page placing presets across top (0..700px), mid (1450..2150px), and bottom (3120..3740px),
      // with both textureless and photo-textured mounts, plus a persisted stage.
      const buildStage = (id, preset, { withPhoto = false, speed = 1, intensity = 1, rig = 0.45, wipe = -1, persist = false } = {}) => `
        <div id="${id}" class="shader-surface" data-shader-surface
          data-shader-preset="${preset}"
          data-shader-speed="${speed}"
          data-shader-intensity="${intensity}"
          data-shader-rig-amplitude="${rig}"
          data-shader-wipe="${wipe}"
          ${withPhoto ? 'data-shader-has-image="true" data-shader-focus="45% 35%"' : ''}
          ${persist ? 'data-shader-persist="true"' : ''}
          style="position:relative;width:240px;height:140px;">
          ${withPhoto ? `<div class="shader-surface__poster"><img src="${photoDataUri}" alt="" width="64" height="64" /></div>` : ''}
          <canvas class="shader-surface__canvas" aria-hidden="true" ${persist ? 'data-astro-transition-persist="hero-shader"' : ''}></canvas>
        </div>`;

      const topBand = presets.slice(0, 3).map((p) => buildStage(`top-${p}`, p)).join('\n')
        + optical.slice(0, 2).map((p) => buildStage(`top-photo-${p}`, p, { withPhoto: true })).join('\n')
        + buildStage('top-wipe-photo', 'wipe', { withPhoto: true, wipe: -1 })
        + buildStage('persisted-stage', 'caustics', { persist: true });

      const midBand = presets.slice(3, 6).map((p) => buildStage(`mid-${p}`, p)).join('\n')
        + optical.slice(2, 4).map((p) => buildStage(`mid-photo-${p}`, p, { withPhoto: true })).join('\n')
        + buildStage('mid-wipe-seam', 'wipe', { withPhoto: false, wipe: -1 });

      const bottomBand = presets.slice(6, 9).map((p) => buildStage(`bot-${p}`, p, { wipe: p === 'wipe' ? -1 : -1 })).join('\n')
        + buildStage('bot-photo-rig', 'rig', { withPhoto: true, rig: 0.6 })
        + buildStage('bot-photo-wipe', 'wipe', { withPhoto: true, wipe: -1 });

      await page.setContent(`<!doctype html>
        <html data-surface="dark">
          <head>
            <style>
              :root {
                --color-page: oklch(14% 0.02 255);
                --color-surface: oklch(22% 0.03 255);
                --color-action: oklch(74% 0.16 55);
                --motion-parallax: 1;
              }
              html[data-surface="light"] {
                --color-page: oklch(97% 0.01 85);
                --color-surface: oklch(92% 0.02 85);
                --color-action: oklch(42% 0.15 250);
              }
              body { margin: 0; background: var(--color-page); color: #f5f5f7; }
              .band { display: flex; flex-wrap: wrap; gap: 12px; padding: 24px; }
              ${shaderCss}
            </style>
          </head>
          <body>
            <section id="band-top" class="band" style="min-height: 420px;">${topBand}</section>
            <div style="height: 1050px;"></div>
            <section id="band-mid" class="band" style="min-height: 420px;">${midBand}</section>
            <div style="height: 1150px;"></div>
            <section id="band-bot" class="band" style="min-height: 420px;">${bottomBand}</section>
            <script type="module">
              ${behavioursJs}
              ${shaderJs}
              window.__shaderTest = { mountBehaviours, registerBehaviours, mountShaderSurface };
              window.__disposeBehaviours = registerBehaviours([
                ['[data-shader-surface]', (el, { signal, reducedMotion }) => {
                  const isEdit = new URLSearchParams(location.search).has('_edit') || Boolean(document.getElementById('emdash-toolbar'));
                  if (isEdit) {
                    el.dataset.shaderBypass = 'edit';
                    return;
                  }
                  delete el.dataset.shaderBypass;
                  return mountShaderSurface(el, {
                    preset: el.dataset.shaderPreset,
                    speed: Number(el.dataset.shaderSpeed || 1),
                    intensity: Number(el.dataset.shaderIntensity || 1),
                    rigAmplitude: Number(el.dataset.shaderRigAmplitude || 0.35),
                    wipeProgress: Number(el.dataset.shaderWipe ?? -1),
                    hasImage: el.dataset.shaderHasImage === 'true',
                    focus: el.dataset.shaderFocus,
                    persist: el.dataset.shaderPersist === 'true',
                    reducedMotion,
                    signal,
                  });
                }],
              ]);
            </script>
          </body>
        </html>`);

      await page.waitForFunction(() => document.documentElement.dataset.behavioursReady === 'true');

      // Helper in page context to sample a 5x5 grid of pixels via gl.readPixels on any mounted ShaderSurface.
      const pixelReport = await page.evaluate(async () => {
        const readCanvasStats = (hostId) => {
          const host = document.getElementById(hostId);
          const canvas = host?.querySelector('canvas');
          if (!host || !canvas) return { missing: true };
          if (host.dataset.shaderReady !== 'true') {
            return { ready: false, texReady: host.dataset.shaderTextureReady === 'true' };
          }
          const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
          if (!gl || gl.isContextLost()) return { contextLost: true, ready: host.dataset.shaderReady };
          const w = canvas.width;
          const h = canvas.height;
          const buf = new Uint8Array(4);
          const samples = [];
          let rSum = 0, gSum = 0, bSum = 0, aMin = 255;
          for (const fx of [0.15, 0.35, 0.5, 0.65, 0.85]) {
            for (const fy of [0.15, 0.35, 0.5, 0.65, 0.85]) {
              const x = Math.min(w - 1, Math.max(0, Math.floor(w * fx)));
              const y = Math.min(h - 1, Math.max(0, Math.floor(h * fy)));
              gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, buf);
              samples.push([buf[0], buf[1], buf[2]]);
              rSum += buf[0];
              gSum += buf[1];
              bSum += buf[2];
              aMin = Math.min(aMin, buf[3]);
            }
          }
          const n = samples.length;
          const mean = [rSum / n, gSum / n, bSum / n];
          let spread = 0;
          for (const [r, g, b] of samples) {
            spread += Math.abs(r - mean[0]) + Math.abs(g - mean[1]) + Math.abs(b - mean[2]);
          }
          return {
            width: w,
            height: h,
            ready: host.dataset.shaderReady === 'true',
            texReady: host.dataset.shaderTextureReady === 'true',
            meanLuma: Number(((mean[0] * 0.2126 + mean[1] * 0.7152 + mean[2] * 0.0722)).toFixed(2)),
            meanRgb: mean.map((v) => Number(v.toFixed(1))),
            spread: Number((spread / n).toFixed(2)),
            alphaOpaque: aMin === 255,
            sig: samples.slice(0, 6).map((s) => s.join(',')).join('|'),
          };
        };

        const waitFrames = (count = 2) =>
          new Promise((resolve) => {
            const step = (rem) => (rem <= 0 ? resolve() : requestAnimationFrame(() => step(rem - 1)));
            step(count);
          });

        // 1. Top of page (scrollY = 0): off-screen mid/bottom bands defer WebGL contexts so hero never starves!
        window.scrollTo(0, 0);
        await waitFrames(3);
        const topStats = {
          caustics: readCanvasStats('top-caustics'),
          wash: readCanvasStats('top-wash'),
          cloth: readCanvasStats('top-cloth'),
          photoRefract: readCanvasStats('top-photo-refract'),
          photoGlass: readCanvasStats('top-photo-glass'),
          topWipePhoto: readCanvasStats('top-wipe-photo'),
          botDeferredAtLoad: document.getElementById('bot-photo-wipe').dataset.shaderReady === undefined,
        };

        // 2. Scroll to middle of tall page
        const midEl = document.getElementById('band-mid');
        window.scrollTo(0, midEl.offsetTop - 160);
        window.dispatchEvent(new Event('scroll'));
        await waitFrames(4);
        const midStats = {
          grain: readCanvasStats('mid-grain'),
          refract: readCanvasStats('mid-refract'),
          glass: readCanvasStats('mid-glass'),
          photoRipple: readCanvasStats('mid-photo-ripple'),
          photoRig: readCanvasStats('mid-photo-rig'),
          midWipeSeam: readCanvasStats('mid-wipe-seam'),
        };

        // 3. Scroll so bottom wipe stages just cross the bottom edge of the viewport (wipe ~ 0.05), mid-entry (active seam), then 100% max scroll (wipe = 1.0)
        const botPhotoEl = document.getElementById('bot-photo-wipe');
        const botPhotoDocTop = botPhotoEl.getBoundingClientRect().top + window.scrollY;
        const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
        window.scrollTo(0, Math.min(maxScroll - 220, Math.max(0, botPhotoDocTop - window.innerHeight + 16)));
        window.dispatchEvent(new Event('scroll'));
        await waitFrames(4);
        const botPhotoWipeAtEntry = readCanvasStats('bot-photo-wipe');
        const botWipeEl = document.getElementById('bot-wipe');
        const botWipeDocTop = botWipeEl.getBoundingClientRect().top + window.scrollY;
        window.scrollTo(0, Math.min(maxScroll - 240, Math.max(0, botWipeDocTop - window.innerHeight + 10)));
        window.dispatchEvent(new Event('scroll'));
        await waitFrames(4);
        const botWipeAtEntry = readCanvasStats('bot-wipe');

        window.scrollTo(0, Math.max(0, maxScroll - 140));
        window.dispatchEvent(new Event('scroll'));
        await waitFrames(4);
        const botWipeMid = readCanvasStats('bot-wipe');

        window.scrollTo(0, maxScroll);
        window.dispatchEvent(new Event('scroll'));
        await waitFrames(4);
        const botStats = {
          ripple: readCanvasStats('bot-ripple'),
          rig: readCanvasStats('bot-rig'),
          wipeMid: botWipeMid,
          wipeAtEntry: botWipeAtEntry,
          wipeAtMaxScroll: readCanvasStats('bot-wipe'),
          photoRig: readCanvasStats('bot-photo-rig'),
          botPhotoWipeAtEntry,
          photoWipeAtMaxScroll: readCanvasStats('bot-photo-wipe'),
        };

        // 4. Scroll back to top (proving hibernated top-band canvases re-hydrate seamlessly!) + :root CSS tokens + Motion Scrubber
        window.scrollTo(0, 0);
        window.dispatchEvent(new Event('scroll'));
        await waitFrames(4);
        document.documentElement.dataset.baselineMotionPaused = 'true';
        window.dispatchEvent(new CustomEvent('baseline:motion-pause', { detail: { paused: true } }));
        window.dispatchEvent(new CustomEvent('baseline:shader-redraw', { detail: { time: 0.4, scroll: 0.1 } }));
        const scrubEarly = readCanvasStats('top-caustics');

        window.dispatchEvent(new CustomEvent('baseline:shader-redraw', { detail: { time: 4.2, scroll: 0.85 } }));
        const scrubLate = readCanvasStats('top-caustics');

        // Verify baseline:tune after scrub preserves scrubbed time/scroll while updating :root --shader-intensity
        document.documentElement.style.setProperty('--shader-intensity', '1.9');
        window.dispatchEvent(new CustomEvent('baseline:tune'));
        const rootOverrideStats = readCanvasStats('top-caustics');

        document.documentElement.style.removeProperty('--shader-intensity');
        window.dispatchEvent(new CustomEvent('baseline:tune'));
        const revertedPropStats = readCanvasStats('top-caustics');

        delete document.documentElement.dataset.baselineMotionPaused;
        window.dispatchEvent(new CustomEvent('baseline:motion-pause', { detail: { paused: false } }));

        // 5. WEBGL_lose_context loss -> poster fallback -> restore -> live pixel recovery
        const glassHost = document.getElementById('top-photo-glass');
        const glassCanvas = glassHost.querySelector('canvas');
        const glassGl = glassCanvas.getContext('webgl2') || glassCanvas.getContext('webgl');
        const loseExt = glassGl.getExtension('WEBGL_lose_context');
        loseExt.loseContext();
        await new Promise((r) => setTimeout(r, 40));
        const lostState = {
          ready: glassHost.dataset.shaderReady,
          texReady: glassHost.dataset.shaderTextureReady,
        };
        loseExt.restoreContext();
        await new Promise((r) => setTimeout(r, 80));
        await waitFrames(2);
        const restoredGlass = readCanvasStats('top-photo-glass');

        // 6. BFCache pagehide -> pageshow (persisted: true) on the SAME DOM hosts/canvases!
        window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }));
        const afterPageHideReady = document.getElementById('top-caustics').dataset.shaderReady;
        window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
        await waitFrames(3);
        const afterBfcacheCaustics = readCanvasStats('top-caustics');
        const afterBfcachePhoto = readCanvasStats('top-photo-refract');

        // 7. Studio Shell Remix in-place swap: baseline:behaviours-refresh on the SAME DOM!
        document.dispatchEvent(new CustomEvent('baseline:behaviours-refresh'));
        await waitFrames(3);
        const afterRefreshCaustics = readCanvasStats('top-caustics');
        const afterRefreshPhoto = readCanvasStats('top-photo-glass');

        // 8. View Transition astro:before-swap -> persisted canvas transplant + preset hot-swap -> astro:after-swap -> astro:page-load
        const persistedCanvas = document.querySelector('#persisted-stage canvas');
        document.dispatchEvent(new Event('astro:before-swap'));
        const oldPersistedHost = document.getElementById('persisted-stage');
        oldPersistedHost.dataset.shaderPreset = 'cloth';
        // Re-attach same persisted canvas (simulating Astro transition:persist transplant)
        if (!oldPersistedHost.contains(persistedCanvas)) oldPersistedHost.appendChild(persistedCanvas);
        document.dispatchEvent(new Event('astro:after-swap'));
        document.dispatchEvent(new Event('astro:page-load'));
        await waitFrames(3);
        const afterVtSwapPersisted = readCanvasStats('persisted-stage');
        const afterVtSwapNonPersisted = readCanvasStats('top-wash');

        // 9. EmDash #emdash-toolbar edit-mode bypass
        const toolbar = document.createElement('div');
        toolbar.id = 'emdash-toolbar';
        document.body.appendChild(toolbar);
        document.dispatchEvent(new CustomEvent('baseline:behaviours-refresh'));
        const editBypassAttr = document.getElementById('top-caustics').dataset.shaderBypass;
        toolbar.remove();
        document.dispatchEvent(new CustomEvent('baseline:behaviours-refresh'));
        await waitFrames(2);

        return {
          topStats,
          midStats,
          botStats,
          scrubEarly,
          scrubLate,
          rootOverrideStats,
          revertedPropStats,
          lostState,
          restoredGlass,
          afterPageHideReady,
          afterBfcacheCaustics,
          afterBfcachePhoto,
          afterRefreshCaustics,
          afterRefreshPhoto,
          afterVtSwapPersisted,
          afterVtSwapNonPersisted,
          editBypassAttr,
        };
      });

      // Assert all 9 presets across top, middle, and bottom produced opaque, non-blank, spatially varied WebGL frames!
      for (const [label, stat] of [
        ['top-caustics', pixelReport.topStats.caustics],
        ['top-wash', pixelReport.topStats.wash],
        ['top-cloth', pixelReport.topStats.cloth],
        ['top-photo-refract', pixelReport.topStats.photoRefract],
        ['top-photo-glass', pixelReport.topStats.photoGlass],
        ['top-wipe-photo', pixelReport.topStats.topWipePhoto],
        ['mid-grain', pixelReport.midStats.grain],
        ['mid-refract', pixelReport.midStats.refract],
        ['mid-glass', pixelReport.midStats.glass],
        ['mid-photo-ripple', pixelReport.midStats.photoRipple],
        ['mid-photo-rig', pixelReport.midStats.photoRig],
        ['mid-wipe-seam', pixelReport.midStats.midWipeSeam],
        ['bot-ripple', pixelReport.botStats.ripple],
        ['bot-rig', pixelReport.botStats.rig],
        ['bot-wipe-mid', pixelReport.botStats.wipeMid],
        ['bot-photo-rig', pixelReport.botStats.photoRig],
        ['bot-photo-wipe', pixelReport.botStats.photoWipeAtMaxScroll],
      ]) {
        assert.equal(stat.ready, true, `${label} must set data-shader-ready="true"`);
        assert.equal(stat.alphaOpaque, true, `${label} must render opaque alpha=255`);
        assert.ok(stat.meanLuma > 8, `${label} must not be black/blank (meanLuma=${stat.meanLuma})`);
        assert.ok(stat.spread > 0.3, `${label} must have non-flat spatial pixel variation (spread=${stat.spread})`);
      }

      // Textureless bottom wipe transitions from color_a -> glowing organic mid-seam -> completed color_b at maxScroll!
      assert.ok(
        pixelReport.botStats.wipeAtMaxScroll.meanLuma > pixelReport.botStats.wipeAtEntry.meanLuma + 12,
        `bottom seam wipe must complete ground_a -> ground_b transition (${pixelReport.botStats.wipeAtEntry.meanLuma} -> ${pixelReport.botStats.wipeAtMaxScroll.meanLuma})`,
      );

      // Off-screen bottom band defers WebGL context allocation at load, then transitions from dark ground at entry to full bright 4-quadrant photo at maxScroll!
      assert.equal(pixelReport.topStats.botDeferredAtLoad, true, 'off-screen bottom-of-page ShaderSurface defers WebGL context allocation at initial hero load');
      assert.equal(pixelReport.topStats.photoRefract.texReady, true);
      assert.equal(pixelReport.botStats.photoWipeAtMaxScroll.texReady, true);
      assert.ok(
        pixelReport.botStats.photoWipeAtMaxScroll.meanLuma > pixelReport.botStats.botPhotoWipeAtEntry.meanLuma + 35,
        `bottom photo wipe must reveal photo at max scroll (entry luma=${pixelReport.botStats.botPhotoWipeAtEntry.meanLuma} -> maxScroll luma=${pixelReport.botStats.photoWipeAtMaxScroll.meanLuma})`,
      );
      assert.ok(
        pixelReport.botStats.photoWipeAtMaxScroll.spread > 40,
        `bottom photo wipe at max scroll must show full 4-quadrant photo spread, got ${pixelReport.botStats.photoWipeAtMaxScroll.spread}`,
      );

      // Motion Scrubber & :root CSS token precedence
      assert.notEqual(pixelReport.scrubEarly.sig, pixelReport.scrubLate.sig, 'Motion Scrubber time/scroll redraw changes rendered WebGL pixels');
      assert.notEqual(pixelReport.scrubLate.sig, pixelReport.rootOverrideStats.sig, ':root --shader-intensity override changes rendered WebGL pixels');
      assert.equal(pixelReport.revertedPropStats.sig, pixelReport.scrubLate.sig, 'removing :root override reverts cleanly to scrubbed component-prop state without losing scrubbed time');

      // Context loss & restore
      assert.equal(pixelReport.lostState.ready, undefined, 'webglcontextlost clears data-shader-ready');
      assert.equal(pixelReport.lostState.texReady, undefined, 'webglcontextlost clears data-shader-texture-ready');
      assert.equal(pixelReport.restoredGlass.ready, true);
      assert.equal(pixelReport.restoredGlass.texReady, true);
      assert.ok(pixelReport.restoredGlass.spread > 20, 'webglcontextrestored recovers full photo shader pixels');

      // BFCache pagehide -> pageshow, baseline:behaviours-refresh, and astro:before-swap pixel survival
      assert.equal(pixelReport.afterPageHideReady, undefined);
      assert.equal(pixelReport.afterBfcacheCaustics.ready, true, 'BFCache pageshow recovers live WebGL context on atmospheric preset');
      assert.ok(pixelReport.afterBfcacheCaustics.meanLuma > 8 && !pixelReport.afterBfcacheCaustics.contextLost);
      assert.equal(pixelReport.afterBfcachePhoto.texReady, true, 'BFCache pageshow recovers photo texture on optical preset');
      assert.ok(pixelReport.afterBfcachePhoto.spread > 20);

      assert.equal(pixelReport.afterRefreshCaustics.ready, true, 'baseline:behaviours-refresh recovers live WebGL context');
      assert.equal(pixelReport.afterRefreshPhoto.texReady, true, 'baseline:behaviours-refresh recovers photo texture');
      assert.equal(pixelReport.afterVtSwapPersisted.ready, true, 'persisted canvas hot-swaps preset across VT swap');
      assert.equal(pixelReport.afterVtSwapNonPersisted.ready, true, 'non-persisted canvas remounts cleanly across VT swap');
      assert.equal(pixelReport.editBypassAttr, 'edit', '#emdash-toolbar triggers edit-mode bypass');

      // 10. Reduced-motion Chromium context: 0 WebGL contexts with photo, static frame + resize/surface-toggle repaint without photo!
      const rmCtx = await browser.newContext({
        viewport: { width: 960, height: 600 },
        reducedMotion: 'reduce',
      });
      const rmPage = await rmCtx.newPage();
      await rmPage.setContent(`<!doctype html>
        <html data-surface="dark">
          <head>
            <style>
              :root { --color-page: oklch(14% 0.02 255); --color-surface: oklch(22% 0.03 255); --color-action: oklch(74% 0.16 55); }
              html[data-surface="light"] { --color-page: oklch(97% 0.01 85); --color-surface: oklch(92% 0.02 85); --color-action: oklch(42% 0.15 250); }
              ${shaderCss}
            </style>
          </head>
          <body>
            ${buildStage('rm-photo', 'glass', { withPhoto: true })}
            ${buildStage('rm-atmo', 'wash', { withPhoto: false })}
            ${buildStage('rm-wipe', 'wipe', { withPhoto: false })}
            <script type="module">
              ${shaderJs}
              const photoHost = document.getElementById('rm-photo');
              const photoCanvas = photoHost.querySelector('canvas');
              let photoCtxCalls = 0;
              const origGet = photoCanvas.getContext.bind(photoCanvas);
              photoCanvas.getContext = (...a) => { photoCtxCalls += 1; return origGet(...a); };
              mountShaderSurface(photoHost, { preset: 'glass', hasImage: true });
              window.__getRmPhotoCtxCalls = () => photoCtxCalls;

              const atmoHost = document.getElementById('rm-atmo');
              mountShaderSurface(atmoHost, { preset: 'wash', hasImage: false });

              const wipeHost = document.getElementById('rm-wipe');
              mountShaderSurface(wipeHost, { preset: 'wipe', hasImage: false });
            </script>
          </body>
        </html>`);

      const rmCheck = await rmPage.evaluate(async () => {
        const host = document.getElementById('rm-atmo');
        const canvas = host.querySelector('canvas');
        const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
        const sampleCenterLuma = () => {
          const px = new Uint8Array(4);
          gl.readPixels(Math.floor(canvas.width / 2), Math.floor(canvas.height / 2), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
          return px[0] * 0.2126 + px[1] * 0.7152 + px[2] * 0.0722;
        };
        const darkLuma = sampleCenterLuma();
        // Switch theme surface dark -> light: MutationObserver must repaint even under prefers-reduced-motion: reduce!
        document.documentElement.dataset.surface = 'light';
        await new Promise((r) => setTimeout(r, 40));
        const lightLuma = sampleCenterLuma();
        // Resize host: ResizeObserver must resize & repaint without leaving a cleared transparent/black buffer!
        host.style.width = '360px';
        await new Promise((r) => setTimeout(r, 60));
        const resizedLuma = sampleCenterLuma();
        return {
          photoCtxCalls: window.__getRmPhotoCtxCalls(),
          photoReducedAttr: document.getElementById('rm-photo').dataset.shaderReduced,
          darkLuma,
          lightLuma,
          resizedWidth: canvas.width,
          resizedLuma,
        };
      });
      assert.equal(rmCheck.photoCtxCalls, 0, 'prefers-reduced-motion: reduce + photo allocates 0 WebGL contexts in Chromium');
      assert.equal(rmCheck.photoReducedAttr, 'static');
      assert.ok(rmCheck.lightLuma > rmCheck.darkLuma + 80, `reduced-motion theme switch must repaint dark->light ground (${rmCheck.darkLuma} -> ${rmCheck.lightLuma})`);
      assert.ok(rmCheck.resizedWidth >= 360 && rmCheck.resizedLuma > 120, 'reduced-motion ResizeObserver repaints resized canvas');

      // Reversible reduced-motion toggle: switching reducedMotion -> no-preference dynamically hydrates photo WebGL + texture,
      // and toggling Studio Shell baseline:reduced-motion ON settles photo back to static and wipe back to 0.5 rest frame!
      await rmPage.emulateMedia({ reducedMotion: 'no-preference' });
      const rmRehydrated = await rmPage.evaluate(async () => {
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        const photoHost = document.getElementById('rm-photo');
        const wipeHost = document.getElementById('rm-wipe');
        const hydratedCalls = window.__getRmPhotoCtxCalls();
        const hydratedReducedAttr = photoHost.dataset.shaderReduced || null;
        const hydratedTexReady = photoHost.dataset.shaderTextureReady || null;

        document.documentElement.dataset.baselineReducedMotion = 'true';
        window.dispatchEvent(new CustomEvent('baseline:reduced-motion', { detail: { reduced: true } }));
        await new Promise((r) => requestAnimationFrame(r));
        const shellReducedAttr = photoHost.dataset.shaderReduced || null;
        const wipeCanvas = wipeHost.querySelector('canvas');
        const wgl = wipeCanvas.getContext('webgl2') || wipeCanvas.getContext('webgl');
        const leftPx = new Uint8Array(4);
        const rightPx = new Uint8Array(4);
        wgl.readPixels(8, Math.floor(wipeCanvas.height / 2), 1, 1, wgl.RGBA, wgl.UNSIGNED_BYTE, leftPx);
        wgl.readPixels(wipeCanvas.width - 8, Math.floor(wipeCanvas.height / 2), 1, 1, wgl.RGBA, wgl.UNSIGNED_BYTE, rightPx);
        return {
          hydratedCalls,
          hydratedReducedAttr,
          hydratedTexReady,
          shellReducedAttr,
          wipeSplitDiff: Math.abs(leftPx[0] - rightPx[0]) + Math.abs(leftPx[1] - rightPx[1]) + Math.abs(leftPx[2] - rightPx[2]),
        };
      });
      assert.ok(rmRehydrated.hydratedCalls >= 1, 'disabling reduced-motion dynamically hydrates photo WebGL context');
      assert.equal(rmRehydrated.hydratedReducedAttr, null);
      assert.equal(rmRehydrated.hydratedTexReady, 'true', 'disabling reduced-motion uploads poster photo texture');
      assert.equal(rmRehydrated.shellReducedAttr, 'static', 'Studio Shell baseline:reduced-motion returns photo shader to static poster');
      assert.ok(rmRehydrated.wipeSplitDiff > 8, `atmospheric wipe settles to 50% split frame under baseline:reduced-motion (diff=${rmRehydrated.wipeSplitDiff})`);
      await rmCtx.close();

      assert.deepEqual(pageErrors, [], `Chromium ShaderSurface E2E runtime errors: ${pageErrors.join('; ')}`);
      await context.close();
    } finally {
      await browser.close();
    }
  });

  test('Chromium E2E: PinnedScene hit-testing, live-product 0-CLS panel switching, [data-ground] --ground-action cascade, and record:motion --path filmstrip', async () => {
    const { chromium } = await import('@playwright/test');
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pr2-foundation-e2e-'));

    try {
      setupImpression({ target: tmpDir, cssScene: true, apply: true });
      const pinnedAstro = fs.readFileSync(path.join(tmpDir, 'src/components/PinnedScene.astro'), 'utf8');
      const pinnedCss = /<style>([\s\S]*?)<\/style>/.exec(pinnedAstro)?.[1] ?? '';
      const liveProductMd = read('.agents/skills/astro-site-design/references/live-product.md');
      const liveProductCss = /```css\r?\n([\s\S]*?)```/.exec(liveProductMd)?.[1] ?? '';
      const globalCss = read('src/styles/global.css');
      // Extract @property --ground-* and [data-ground] / .btn rules without @import "tailwindcss".
      const propertyLines = globalCss.match(/@property --ground-[^\n]+/g)?.join('\n') ?? '';
      const groundSlice = globalCss.slice(
        globalCss.indexOf('/* Named grounds:'),
        globalCss.indexOf('/* Root-level daylight/dark mode'),
      );
      const btnSlice = globalCss.slice(
        globalCss.indexOf(':where(.btn) {'),
        globalCss.indexOf('/* Optional recipe: bento grid'),
      );
      const shaderJs = ts
        .transpileModule(read('src/lib/shader-surface.ts'), {
          compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
        })
        .outputText.replace(/export\s*\{[^}]*\};?/g, '').replace(/export\s+/g, '');

      const pageHtml = `<!doctype html>
        <html>
          <head>
            <meta charset="utf-8" />
            <style>
              :root {
                color-scheme: dark;
                --color-page: oklch(13% 0.02 250);
                --color-surface: oklch(18% 0.02 250);
                --color-text: oklch(95% 0.01 250);
                --color-muted: oklch(74% 0.02 250);
                --color-border: oklch(30% 0.02 250);
                --color-action: rgb(110, 190, 255);
                --color-on-action: rgb(16, 20, 28);
                --color-focus: rgb(140, 210, 255);
                --color-focus-on-dark: rgb(140, 210, 255);
                --header-height: 72px;
                --scroll-offset: 24px;
                --spacing-content: 24px;
                --spacing-container: 32px;
                --spacing-section: 64px;
                --spacing-l: 32px;
                --spacing-xl: 48px;
                --radius-control: 6px;
                --duration-fast: 150ms;
                --duration-base: 200ms;
                --ease-snappy: ease;
                --ease-smooth: ease;
                --ease-spring: ease;
                --z-raised: 1;
                --z-layer-1: 1;
                --z-layer-2: 2;
                --z-layer-3: 3;
                --z-layer-10: 10;
              }
              body { margin: 0; background: var(--color-page); color: var(--color-text); font-family: system-ui, sans-serif; }
              header[data-sticky-header] { position: sticky; top: 0; height: 72px; z-index: 40; background: rgba(18, 18, 24, 0.92); }
              ${propertyLines}
              ${groundSlice}
              ${btnSlice}
              ${pinnedCss}
              ${liveProductCss}
              [data-ground="paper"] {
                --ground-bg: rgb(246, 242, 233);
                --ground-text: rgb(28, 24, 20);
                --ground-action: rgb(32, 84, 182);
                --ground-on-action: rgb(252, 250, 246);
                --ground-scheme: light;
              }
              [data-ground="nested-dark"] {
                --ground-bg: rgb(24, 26, 34);
                --ground-text: rgb(244, 246, 250);
                --ground-scheme: dark;
              }
              [data-palette="campaign"] {
                --color-action: rgb(180, 48, 92);
                --color-on-action: rgb(255, 252, 248);
              }
            </style>
          </head>
          <body>
            <header id="sticky-hdr" data-sticky-header>Header</header>

            <section class="impression-scene bleed" id="pinned-scene">
              <div class="impression-scene__stage">
                <h2 class="impression-scene__title" id="pinned-scene-title">Pinned Chapter</h2>
                <div class="impression-scene__plate" data-plate="1">
                  <div style="padding: 48px;"><button id="cta-plate-1" class="btn" type="button">Action Plate 1</button></div>
                </div>
                <div class="impression-scene__plate" data-plate="2">
                  <div style="padding: 48px;"><button id="cta-plate-2" class="btn" type="button">Action Plate 2</button></div>
                </div>
                <div class="impression-scene__plate" data-plate="3">
                  <div style="padding: 48px;"><button id="cta-plate-3" class="btn" type="button">Action Plate 3</button></div>
                </div>
              </div>
            </section>

            <section class="live-product" data-live-product id="live-demo" style="padding: 48px;">
              <div class="live-product__controls">
                <button id="lp-tab-0" type="button" role="tab" aria-selected="true">Step 1</button>
                <button id="lp-tab-1" type="button" role="tab" aria-selected="false">Step 2</button>
              </div>
              <div class="live-product__stage" id="lp-stage">
                <div id="lp-panel-0" class="live-product__panel" data-live-panel="0" data-active="true" style="padding:24px;">
                  <p style="margin:0;height:80px;">Compact step 1 content</p>
                </div>
                <div id="lp-panel-1" class="live-product__panel" data-live-panel="1" inert style="padding:24px;">
                  <p style="margin:0;height:340px;">Tall step 2 telemetry content</p>
                </div>
              </div>
            </section>

            <section id="ground-paper" data-ground="paper" style="padding: 40px;">
              <a id="btn-paper" class="btn" href="#paper">Paper CTA</a>
              <div id="ground-nested" data-ground="nested-dark" style="padding: 24px; margin-top: 16px;">
                <a id="btn-nested" class="btn" href="#nested">Nested Dark CTA</a>
              </div>
            </section>

            <div id="record-shader" data-shader-surface data-shader-preset="caustics" style="position:relative;width:640px;height:260px;">
              <canvas style="width:100%;height:100%;display:block;"></canvas>
            </div>
            <script type="module">
              ${shaderJs}
              mountShaderSurface(document.getElementById('record-shader'), { preset: 'caustics' });
            </script>
          </body>
        </html>`;

      const server = http.createServer((_req, res) => {
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
        res.end(pageHtml);
      });
      await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
      const { port } = server.address();
      const base = `http://127.0.0.1:${port}`;

      try {
        const browser = await chromium.launch();
        try {
          const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
          await page.goto(base, { waitUntil: 'networkidle' });

          const checks = await page.evaluate(() => {
            // 1. PinnedScene: title clears 72px sticky header, and CTA in plate 1 is clickable (not blocked by invisible higher-z plates 2/3!)
            const scene = document.getElementById('pinned-scene');
            scene.scrollIntoView({ behavior: 'instant', block: 'start' });
            const hdrBottom = document.getElementById('sticky-hdr').getBoundingClientRect().bottom;
            const titleTop = document.getElementById('pinned-scene-title').getBoundingClientRect().top;
            const cta1 = document.getElementById('cta-plate-1');
            const r1 = cta1.getBoundingClientRect();
            const hitEl = document.elementFromPoint(r1.left + r1.width / 2, r1.top + r1.height / 2);
            const plate2Vis = getComputedStyle(document.querySelector('[data-plate="2"]')).visibility;
            const plate3Vis = getComputedStyle(document.querySelector('[data-plate="3"]')).visibility;

            // 2. live-product: switching between 80px and 340px panels keeps .live-product__stage height identical (0 CLS)
            const stage = document.getElementById('lp-stage');
            const p0 = document.getElementById('lp-panel-0');
            const p1 = document.getElementById('lp-panel-1');
            const heightStep0 = stage.getBoundingClientRect().height;
            const stickyTop = Number.parseFloat(getComputedStyle(stage).insetBlockStart);
            delete p0.dataset.active;
            p0.setAttribute('inert', '');
            p1.dataset.active = 'true';
            p1.removeAttribute('inert');
            const heightStep1 = stage.getBoundingClientRect().height;
            const p0VisAfter = getComputedStyle(p0).visibility;

            // 3. [data-ground] --ground-action remaps .btn on paper, does NOT leak into nested-dark ground,
            // AND root <html data-ground="..."> preserves :root --color-action when --ground-action is omitted!
            const paperBtnStyle = getComputedStyle(document.getElementById('btn-paper'));
            const paperBg = paperBtnStyle.backgroundColor;
            const paperColor = paperBtnStyle.color;
            const btnNested = document.getElementById('btn-nested');
            const nestedBtnStyle = getComputedStyle(btnNested);
            const nestedBg = nestedBtnStyle.backgroundColor;
            const nestedColor = nestedBtnStyle.color;
            const prevTransition = cta1.style.transition;
            const prevNestedTransition = btnNested.style.transition;
            cta1.style.transition = 'none';
            btnNested.style.transition = 'none';
            document.documentElement.setAttribute('data-ground', 'nested-dark');
            const rootGroundNoActionBtn = getComputedStyle(cta1);
            const rootGroundNoActionBg = rootGroundNoActionBtn.backgroundColor;
            const rootGroundNoActionColor = rootGroundNoActionBtn.color;
            document.documentElement.setAttribute('data-ground', 'paper');
            const rootGroundWithActionBtn = getComputedStyle(cta1);
            const rootGroundWithActionBg = rootGroundWithActionBtn.backgroundColor;
            const rootGroundWithActionColor = rootGroundWithActionBtn.color;
            // Nested [data-ground="nested-dark"] under <html data-ground="paper"> must STILL reset to :root --color-action (no leak from html ground)!
            const nestedUnderHtmlPaperBg = getComputedStyle(btnNested).backgroundColor;
            const htmlGroundPageVar = getComputedStyle(document.documentElement).getPropertyValue('--color-page').trim();
            const bodyEventualPrimary = getComputedStyle(document.body).getPropertyValue('--eventual-primary').trim();
            const bodyActionSubtle = getComputedStyle(document.body).getPropertyValue('--color-action-subtle').trim();
            // <body data-palette="campaign"> under <html data-ground="paper"> must have zero custom-property cycle and override action cleanly!
            document.body.setAttribute('data-palette', 'campaign');
            const bodyPaletteBtnBg = getComputedStyle(cta1).backgroundColor;
            const nestedUnderBodyPaletteBg = getComputedStyle(btnNested).backgroundColor;
            document.body.removeAttribute('data-palette');
            document.documentElement.removeAttribute('data-ground');
            cta1.style.transition = prevTransition;
            btnNested.style.transition = prevNestedTransition;

            return {
              hdrBottom,
              titleTop,
              cta1HitMatches: hitEl === cta1 || cta1.contains(hitEl),
              plate2Vis,
              plate3Vis,
              heightStep0,
              heightStep1,
              stickyTop,
              p0VisAfter,
              paperBg,
              paperColor,
              nestedBg,
              nestedColor,
              rootGroundNoActionBg,
              rootGroundNoActionColor,
              rootGroundWithActionBg,
              rootGroundWithActionColor,
              nestedUnderHtmlPaperBg,
              htmlGroundPageVar,
              bodyEventualPrimary,
              bodyActionSubtle,
              bodyPaletteBtnBg,
              nestedUnderBodyPaletteBg,
            };
          });

          assert.ok(checks.titleTop >= checks.hdrBottom, `PinnedScene title (${checks.titleTop}) must clear sticky header (${checks.hdrBottom})`);
          assert.equal(checks.cta1HitMatches, true, 'PinnedScene plate-1 CTA must receive pointer hits without invisible plate-2/plate-3 blocking it');
          assert.equal(checks.plate2Vis, 'hidden');
          assert.equal(checks.plate3Vis, 'hidden');

          assert.equal(checks.heightStep0, checks.heightStep1, 'live-product single-cell grid stage must hold 0px height delta (0.000 CLS) across panels');
          assert.ok(checks.stickyTop >= 90, `live-product sticky top (${checks.stickyTop}px) must clear 72px sticky header`);
          assert.equal(checks.p0VisAfter, 'hidden');

          assert.equal(checks.paperBg, 'rgb(32, 84, 182)', '[data-ground="paper"] --ground-action remaps .btn background');
          assert.equal(checks.paperColor, 'rgb(252, 250, 246)', '[data-ground="paper"] --ground-on-action remaps .btn ink');
          assert.equal(checks.nestedBg, 'rgb(110, 190, 255)', 'nested [data-ground] without --ground-action resets to root --color-action without inheritance leak');
          assert.equal(checks.nestedColor, 'rgb(16, 20, 28)');
          assert.equal(checks.rootGroundNoActionBg, 'rgb(110, 190, 255)', '<html data-ground="nested-dark"> without --ground-action must preserve :root --color-action');
          assert.equal(checks.rootGroundNoActionColor, 'rgb(16, 20, 28)');
          assert.equal(checks.rootGroundWithActionBg, 'rgb(32, 84, 182)', '<html data-ground="paper"> with --ground-action must remap body .btn background');
          assert.equal(checks.rootGroundWithActionColor, 'rgb(252, 250, 246)');
          assert.equal(checks.nestedUnderHtmlPaperBg, 'rgb(110, 190, 255)', 'nested [data-ground] under <html data-ground="paper"> resets to :root --color-action without leaking html --ground-action');
          assert.equal(checks.htmlGroundPageVar, 'rgb(246, 242, 233)', '<html data-ground="paper"> sets --color-page to --ground-bg');
          assert.match(checks.bodyEventualPrimary, /32,\s*84,\s*182/, '<html data-ground="paper"> recomputes --eventual-primary on body');
          assert.match(checks.bodyActionSubtle, /color-mix|oklch|rgb/, '<html data-ground="paper"> recomputes --color-action-subtle on body');
          assert.equal(checks.bodyPaletteBtnBg, 'rgb(180, 48, 92)', '<body data-palette="campaign"> under <html data-ground="paper"> overrides --color-action without a custom-property cycle');
          assert.equal(checks.nestedUnderBodyPaletteBg, 'rgb(180, 48, 92)', 'nested [data-ground] under <body data-palette="campaign"> inherits palette --_root-action');
        } finally {
          await browser.close();
        }

        // 4. Exercise record:motion --path end-to-end producing a deterministic stepped filmstrip PNG!
        const stripPath = path.join(tmpDir, 'stepped-strip.png');
        const recResult = await record({
          base,
          route: '/',
          width: 960,
          height: 540,
          seconds: 2,
          fps: 2,
          path: '0,50,100',
          filmstrip: stripPath,
          filmstripFrames: 3,
        });
        assert.equal(fs.existsSync(stripPath), true, 'record:motion --path writes filmstrip PNG');
        const pngBytes = fs.readFileSync(stripPath);
        assert.ok(pngBytes.length > 4000, `expected non-trivial filmstrip PNG, got ${pngBytes.length} bytes`);
        assert.equal(recResult.filmstrip, stripPath);
      } finally {
        await new Promise((resolve) => server.close(resolve));
      }
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
}
