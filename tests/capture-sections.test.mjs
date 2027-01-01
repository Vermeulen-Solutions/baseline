import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { request as httpRequest } from 'node:http';
import {
  DEFAULT_MAX_CROPS,
  DEFAULT_SELECTORS,
  DEFAULT_WIDTHS,
  buildComparisonReport,
  captureSections,
  computeSectionClip,
  computeSectionFlowBottom,
  createComparisonServer,
  describePairChanges,
  evaluateSectionMetrics,
  formatSummaryMarkdown,
  parseArgs,
  renderComparisonHtml,
  slugForElement,
  slugForRoute,
} from '../scripts/capture-sections.mjs';

test('parseArgs validates required options, defaults and bounds', () => {
  assert.throws(() => parseArgs(['--routes', '/']), /--base must be an http/);
  assert.throws(() => parseArgs(['--base', 'http://127.0.0.1:4321']), /--routes needs/);
  assert.throws(() => parseArgs(['--base', 'http://127.0.0.1:4321', '--routes', '/']), /--out/);
  assert.throws(() => parseArgs(['--base', 'http://127.0.0.1:4321', '--routes', 'about', '--out', 'tmp']), /must start with \//);
  assert.throws(() => parseArgs(['--base', 'http://127.0.0.1:4321', '--routes', '/', '--out', 'tmp', '--widths', '90']), /--widths/);
  assert.throws(() => parseArgs(['--base', 'http://127.0.0.1:4321', '--routes', '/', '--out', 'tmp', '--max-crops', '0']), /--max-crops/);
  assert.throws(() => parseArgs(['--bogus']), /Unknown option/);

  const parsed = parseArgs(['--base', 'http://127.0.0.1:4321/', '--routes', '/, /workshop/', '--out', '../crops']);
  assert.equal(parsed.base, 'http://127.0.0.1:4321');
  assert.deepEqual(parsed.routes, ['/', '/workshop/']);
  assert.deepEqual(parsed.widths, DEFAULT_WIDTHS);
  assert.deepEqual(parsed.selectors, DEFAULT_SELECTORS);
  assert.equal(parsed.maxCrops, DEFAULT_MAX_CROPS);
  assert.equal(parsed.motion, false);

  const scriptSource = readFileSync(new URL('../scripts/capture-sections.mjs', import.meta.url), 'utf8');
  assert.match(scriptSource, /\[data-baseline-crop-hidden\] \{ visibility: hidden !important; pointer-events: none !important; \}/);
  assert.match(scriptSource, /el\.setAttribute\('data-baseline-crop-target', String\(idx \+ 1\)\)/);
  assert.match(scriptSource, /if \(item\.tag !== 'header'\)/);
  assert.match(scriptSource, /removeAttribute\('data-baseline-crop-hidden'\)/);
  assert.match(scriptSource, /hasBleedDescendant/);
  assert.match(scriptSource, /computeSectionClip/);
  assert.match(scriptSource, /fullPage: true,\s*clip,/);

  // computeSectionClip preserves rounded curtain headroom without clipping negative-margin .curtain-stack headers
  const curtainClip = computeSectionClip({
    box: { x: 0, y: 640, width: 1440, height: 500 },
    viewportWidth: 1440,
    docHeight: 2000,
    isCurtainStack: true,
    curtainOverlapPx: 64,
  });
  assert.equal(curtainClip.x, 0);
  assert.equal(curtainClip.y, 618);
  assert.equal(curtainClip.width, 1440);
  assert.equal(curtainClip.height, 522);

  const plainClip = computeSectionClip({
    box: { x: 0, y: 640, width: 1440, height: 500 },
    viewportWidth: 1440,
    docHeight: 2000,
    isCurtainStack: false,
    curtainOverlapPx: 0,
  });
  assert.deepEqual(plainClip, { x: 0, y: 640, width: 1440, height: 500 });

  // Pinned sections wrapped in GSAP .pin-spacer contribute their spacer's outer bottom to flow gap math.
  assert.equal(computeSectionFlowBottom({ absBottom: 4385, pinSpacerBottom: 5285 }), 5285);
  assert.equal(computeSectionFlowBottom({ absBottom: 4385, pinSpacerBottom: null }), 4385);
});

test('slugForRoute and slugForElement emit deterministic filesystem-safe names', () => {
  assert.equal(slugForRoute('/'), 'home');
  assert.equal(slugForRoute('/workshop/tune-up/'), 'workshop_tune-up');
  assert.equal(slugForElement({ tag: 'header', id: '', className: 'site-header sticky', index: 1 }), '01-header-site-header');
  assert.equal(slugForElement({ tag: 'SECTION', id: 'featured-builds', className: 'py-[20px]', index: 4 }), '04-section-featured-builds');
  assert.equal(slugForElement({ tag: 'footer', index: 9 }).length <= 48, true);
});

test('evaluateSectionMetrics flags layout, header wrapping, tall headings, gaps, broken images and empty bands', () => {
  const cleanHeader = evaluateSectionMetrics({
    tag: 'header',
    box: { x: 0, y: 0, width: 1440, height: 72 },
    horizontalOverflowPx: 0,
    gapAbovePx: null,
    headingHeightPx: 0,
    imageFallbackCount: 0,
    headerRowCount: 1,
    textChars: 64,
    mediaCount: 1,
  });
  assert.deepEqual(cleanHeader.flags, []);

  const wrappedHeader = evaluateSectionMetrics({
    tag: 'header',
    box: { x: 0, y: 0, width: 390, height: 120 },
    horizontalOverflowPx: 8,
    gapAbovePx: null,
    headingHeightPx: 0,
    imageFallbackCount: 0,
    headerRowCount: 2,
    overlayOverlapCount: 0,
    textChars: 64,
    mediaCount: 0,
  });
  assert.deepEqual(wrappedHeader.flags, ['horizontal-overflow', 'wrapped-header']);

  const occludedHeader = evaluateSectionMetrics({
    tag: 'header',
    box: { x: 0, y: 0, width: 1280, height: 66 },
    horizontalOverflowPx: 0,
    gapAbovePx: null,
    headingHeightPx: 0,
    imageFallbackCount: 0,
    headerRowCount: 1,
    overlayOverlapCount: 2,
    textChars: 48,
    mediaCount: 0,
  });
  assert.deepEqual(occludedHeader.flags, ['overlay-occlusion']);

  const sectionNonHeader = evaluateSectionMetrics({
    tag: 'section',
    box: { x: 0, y: 66, width: 1280, height: 420 },
    horizontalOverflowPx: 0,
    gapAbovePx: 0,
    headingHeightPx: 48,
    imageFallbackCount: 0,
    headerRowCount: null,
    overlayOverlapCount: 1,
    textChars: 80,
    mediaCount: 1,
  });
  assert.deepEqual(sectionNonHeader.flags, []);

  const brokenHero = evaluateSectionMetrics({
    tag: 'section',
    box: { x: 0, y: 90, width: 1440, height: 720 },
    horizontalOverflowPx: 0,
    gapAbovePx: 220,
    headingHeightPx: 540,
    imageFallbackCount: 2,
    headerRowCount: null,
    textChars: 120,
    mediaCount: 2,
  });
  assert.deepEqual(brokenHero.flags, ['tall-heading', 'broken-image', 'large-gap-above']);

  const emptySection = evaluateSectionMetrics({
    tag: 'section',
    box: { x: 0, y: 900, width: 1440, height: 420 },
    horizontalOverflowPx: 0,
    gapAbovePx: 40,
    headingHeightPx: 0,
    imageFallbackCount: 0,
    headerRowCount: null,
    textChars: 8,
    mediaCount: 0,
  });
  assert.deepEqual(emptySection.flags, ['empty-band']);

  const clippedAnchorSection = evaluateSectionMetrics({
    tag: 'section',
    box: { x: 0, y: 300, width: 1440, height: 320 },
    anchorClippedCount: 2,
  });
  assert.deepEqual(clippedAnchorSection.flags, ['anchor-clipped-by-header']);

  const clippedAnchorHeader = evaluateSectionMetrics({
    tag: 'header',
    box: { x: 0, y: 0, width: 1440, height: 65 },
    anchorClippedCount: 1,
  });
  assert.deepEqual(clippedAnchorHeader.flags, []);

  const unreadyShaderSection = evaluateSectionMetrics({
    tag: 'section',
    box: { x: 0, y: 120, width: 1440, height: 640 },
    shaderPendingCount: 1,
    textChars: 60,
    mediaCount: 1,
  });
  assert.deepEqual(unreadyShaderSection.flags, ['shader-not-ready']);

  const silentDefectsSection = evaluateSectionMetrics({
    tag: 'section',
    box: { x: 0, y: 200, width: 390, height: 420 },
    horizontalOverflowPx: 0,
    clippedTextCount: 2,
    squeezedColumnCount: 1,
    stuckInvisibleCount: 1,
    textChars: 140,
    mediaCount: 0,
  });
  assert.deepEqual(silentDefectsSection.flags, ['clipped-text', 'squeezed-column', 'stuck-invisible']);
  assert.equal(silentDefectsSection.clippedTextCount, 2);
  assert.equal(silentDefectsSection.squeezedColumnCount, 1);
  assert.equal(silentDefectsSection.stuckInvisibleCount, 1);
});

test('formatSummaryMarkdown lists every crop and its flags clearly', () => {
  const md = formatSummaryMarkdown({
    base: 'http://127.0.0.1:4321',
    routes: ['/'],
    widths: [1440],
    crops: [{
      route: '/',
      width: 1440,
      label: '01-header-site-header',
      file: 'home-1440-01-header-site-header.png',
      box: { x: 0, y: 0, width: 1440, height: 72 },
      flags: ['wrapped-header'],
    }],
  });
  assert.match(md, /Captured crops: 1/);
  assert.match(md, /Flagged crops: 1/);
  assert.match(md, /wrapped-header/);
  assert.match(md, /home-1440-01-header-site-header\.png/);
});

test('capture-sections releases WebGL capability probe contexts via WEBGL_lose_context', async () => {
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../scripts/capture-sections.mjs', import.meta.url), 'utf8');
  const loseCalls = src.match(/probeGl\?\.getExtension\?\.\('WEBGL_lose_context'\)\?\.loseContext\?\.\(\)/g) ?? [];
  assert.equal(loseCalls.length, 2, 'Both initial and per-section WebGL capability probes must release their context');
});

test('parseArgs and buildComparisonReport generate self-contained Before/After HTML with change detection', () => {
  const compareOpts = parseArgs([
    '--compare', 'run/crops-before', 'run/crops-after',
    '--comments', 'run/audit/review-comments.json',
    '--title', 'Trial Compare',
    '--out', 'run/compare.html',
  ]);
  assert.deepEqual(compareOpts.compare, { before: 'run/crops-before', after: 'run/crops-after' });
  assert.equal(compareOpts.comments, 'run/audit/review-comments.json');
  assert.equal(compareOpts.title, 'Trial Compare');
  assert.equal(compareOpts.out, 'run/compare.html');
  assert.throws(() => parseArgs(['--compare', 'before', 'after']), /--out <file\.html> is required/);

  const dir = mkdtempSync(path.join(os.tmpdir(), 'capture-compare-'));
  try {
    const beforeDir = path.join(dir, 'crops-before');
    const afterDir = path.join(dir, 'crops-after');
    mkdirSync(beforeDir, { recursive: true });
    mkdirSync(afterDir, { recursive: true });

    writeFileSync(path.join(beforeDir, 'same.png'), Buffer.from('same-bytes'));
    writeFileSync(path.join(afterDir, 'same.png'), Buffer.from('same-bytes'));
    writeFileSync(path.join(beforeDir, 'hero.png'), Buffer.from('before-hero'));
    writeFileSync(path.join(afterDir, 'hero.png'), Buffer.from('after-hero-updated'));

    writeFileSync(path.join(beforeDir, 'manifest.json'), JSON.stringify({
      version: 1,
      routes: ['/'],
      widths: [1440],
      crops: [
        { route: '/', width: 1440, label: '01-header', file: 'same.png', box: { x: 0, y: 0, width: 1440, height: 66 }, flags: [] },
        { route: '/', width: 1440, label: '02-hero', file: 'hero.png', box: { x: 0, y: 66, width: 1312, height: 600 }, flags: ['broken-image'] },
      ],
    }));
    writeFileSync(path.join(afterDir, 'manifest.json'), JSON.stringify({
      version: 1,
      routes: ['/'],
      widths: [1440],
      crops: [
        { route: '/', width: 1440, label: '01-header', file: 'same.png', box: { x: 0, y: 0, width: 1440, height: 66 }, flags: [] },
        { route: '/', width: 1440, label: '02-hero', file: 'hero.png', box: { x: 0, y: 66, width: 1312, height: 440 }, flags: [] },
      ],
    }));
    const storePath = path.join(dir, 'review-comments.json');
    writeFileSync(storePath, JSON.stringify({
      mark: 8.5,
      direction: 'approve',
      sendNote: 'Verified <clean>',
      comments: [{ id: 'c-1', status: 'resolved', kind: 'copy', tags: [], text: 'Shorten heading', replies: [{ author: 'agent', text: 'Done' }] }],
    }));

    const outFile = path.join(dir, 'compare.html');
    const summary = buildComparisonReport({ beforeDir, afterDir, outFile, commentsPath: storePath, title: 'Phase A Compare' });
    assert.equal(summary.totalPairs, 2);
    assert.equal(summary.changedCount, 1);
    assert.equal(summary.beforeFlagged, 1);
    assert.equal(summary.afterFlagged, 0);

    const html = readFileSync(outFile, 'utf8');
    assert.match(html, /Phase A Compare/);
    assert.match(html, /crops-before\/hero\.png/);
    assert.match(html, /crops-after\/hero\.png/);
    assert.match(html, /Verified &lt;clean&gt;/);
    assert.match(html, /id="changed-only" checked/);
    assert.match(html, /What changed/);
    assert.match(html, /Height -160px/);
    assert.match(html, /data-view-mode="flip"/);
    assert.match(html, /data-view-mode="diff"/);
    assert.match(html, /data-diff-pct=/);
    assert.equal(typeof renderComparisonHtml, 'function');

    const described = describePairChanges({
      route: '/',
      width: 1440,
      label: '02-hero',
      changed: true,
      before: { tag: 'section', box: { x: 0, y: 66, width: 1312, height: 600 }, textChars: 120, mediaCount: 1, flags: ['broken-image'] },
      after: { tag: 'section', box: { x: 0, y: 66, width: 1312, height: 440 }, textChars: 96, mediaCount: 1, flags: [] },
    }, {
      comments: [
        { id: 'c-1', page: '/', kind: 'copy', box: { x: 10, y: 120, width: 200, height: 40 }, copyChanges: [{ before: 'Old', after: 'New' }], replies: [{ author: 'agent', text: 'Updated copy' }] },
        { id: 'c-2', page: '/other/', kind: 'element', box: { x: 10, y: 120, width: 200, height: 40 }, text: 'Wrong page' },
        { id: 'c-3', page: '/', kind: 'element', scrollY: 1400, box: { x: 10, y: 120, width: 200, height: 40 }, sectionSelector: '#curtain-band', text: 'Lower band comment should not match hero' },
      ],
    });
    assert.deepEqual(described.matchedComments.map((c) => c.id), ['c-1']);
    assert.ok(described.metricDeltas.includes('Height -160px'));
    assert.ok(described.metricDeltas.includes('Text -24 chars'));
    assert.ok(described.metricDeltas.includes('Fixed flags: broken-image'));

    const lowerDescribed = describePairChanges({
      route: '/',
      width: 1440,
      label: '03-section-curtain-band',
      changed: true,
      before: { tag: 'section', box: { x: 0, y: 1440, width: 1440, height: 520 }, textChars: 80, mediaCount: 1, flags: [] },
      after: { tag: 'section', box: { x: 0, y: 1440, width: 1440, height: 520 }, textChars: 80, mediaCount: 1, flags: [] },
    }, {
      comments: [
        { id: 'c-3', page: '/', kind: 'element', scrollY: 1400, box: { x: 10, y: 120, width: 200, height: 40 }, sectionSelector: '#curtain-band', text: 'Lower band comment matches via scrollY' },
      ],
    });
    assert.deepEqual(lowerDescribed.matchedComments.map((c) => c.id), ['c-3']);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('parseArgs and createComparisonServer serve comparison HTML and assets over loopback safely', async () => {
  const serveDirect = parseArgs(['--serve', 'run/compare.html']);
  assert.equal(serveDirect.serve, true);
  assert.equal(serveDirect.serveFile, 'run/compare.html');
  assert.equal(serveDirect.port, 4412);

  const serveOut = parseArgs(['--serve', '--out', 'run/compare.html']);
  assert.equal(serveOut.serve, true);
  assert.equal(serveOut.out, 'run/compare.html');

  const compareServe = parseArgs([
    '--compare', 'run/crops-before', 'run/crops-after',
    '--out', 'run/compare.html',
    '--serve',
    '--port', '4455',
  ]);
  assert.deepEqual(compareServe.compare, { before: 'run/crops-before', after: 'run/crops-after' });
  assert.equal(compareServe.serve, true);
  assert.equal(compareServe.port, 4455);

  assert.throws(() => parseArgs(['--serve']), /--serve requires <file\.html> or --out <file\.html>/);
  assert.throws(() => parseArgs(['--serve', 'compare.html', '--port', '99999']), /--port must be an integer between 0 and 65535/);

  const dir = mkdtempSync(path.join(os.tmpdir(), 'capture-serve-'));
  let server;
  try {
    const beforeDir = path.join(dir, 'crops-before');
    const afterDir = path.join(dir, 'crops-after');
    mkdirSync(beforeDir, { recursive: true });
    mkdirSync(afterDir, { recursive: true });
    writeFileSync(path.join(beforeDir, 'shot.png'), Buffer.from('before-png'));
    writeFileSync(path.join(afterDir, 'shot.png'), Buffer.from('after-png'));
    writeFileSync(path.join(beforeDir, 'manifest.json'), JSON.stringify({
      version: 1,
      routes: ['/'],
      widths: [1440],
      crops: [{ route: '/', width: 1440, label: '01-hero', file: 'shot.png', box: { x: 0, y: 0, width: 1200, height: 400 }, flags: [] }],
    }));
    writeFileSync(path.join(afterDir, 'manifest.json'), JSON.stringify({
      version: 1,
      routes: ['/'],
      widths: [1440],
      crops: [{ route: '/', width: 1440, label: '01-hero', file: 'shot.png', box: { x: 0, y: 0, width: 1200, height: 400 }, flags: [] }],
    }));

    const outFile = path.join(dir, 'compare.html');
    buildComparisonReport({ beforeDir, afterDir, outFile });

    server = createComparisonServer({ htmlFile: outFile, port: 0, fallbackPort: false });
    await new Promise((resolve) => server.on('listening', resolve));
    const { port } = server.address();
    const base = `http://127.0.0.1:${port}`;

    const rootRes = await fetch(`${base}/`);
    assert.equal(rootRes.status, 200);
    assert.match(rootRes.headers.get('content-type') || '', /^text\/html/);
    assert.match(await rootRes.text(), /Before \/ After Visual Comparison/);

    const fileRes = await fetch(`${base}/compare.html`);
    assert.equal(fileRes.status, 200);
    assert.match(fileRes.headers.get('content-type') || '', /^text\/html/);

    const beforeImgRes = await fetch(`${base}/crops-before/shot.png`);
    assert.equal(beforeImgRes.status, 200);
    assert.equal(beforeImgRes.headers.get('content-type'), 'image/png');
    assert.equal(await beforeImgRes.text(), 'before-png');

    const afterImgRes = await fetch(`${base}/crops-after/shot.png`);
    assert.equal(afterImgRes.status, 200);
    assert.equal(afterImgRes.headers.get('content-type'), 'image/png');
    assert.equal(await afterImgRes.text(), 'after-png');

    const rawReq = (reqPath, { method = 'GET', host = `127.0.0.1:${port}` } = {}) => new Promise((resolve, reject) => {
      const req = httpRequest({ hostname: '127.0.0.1', port, path: reqPath, method, headers: { Host: host } }, (res) => {
        res.resume();
        res.on('end', () => resolve(res.statusCode));
      });
      req.on('error', reject);
      req.end();
    });

    assert.equal(await rawReq('/../outside.png'), 403);
    assert.equal(await rawReq('/crops-before/../../outside.png'), 403);
    assert.equal(await rawReq('/compare.html', { host: `evil.example:${port}` }), 403);
    assert.equal(await rawReq('/compare.html', { method: 'POST' }), 405);
  } finally {
    server?.closeAllConnections?.();
    server?.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

if (process.env.BASELINE_UI_BROWSER_TESTS === '1') {
  test('browser: captureSections preserves .curtain-stack headroom, captures pinned sections and non-blank WebGL ShaderSurface frames, and pairs --compare accurately', { timeout: 60000 }, async () => {
    const { createServer } = await import('node:http');
    const sharp = (await import('sharp')).default;
    const ts = (await import('typescript')).default;

    const shaderRuntimeJs = ts
      .transpileModule(readFileSync(new URL('../src/lib/shader-surface.ts', import.meta.url), 'utf8'), {
        compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
      })
      .outputText
      .replace(/export\s*\{[^}]*\};?/g, '')
      .replace(/export\s+/g, '');

    const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <style>
    :root { --color-page: #d95d2b; --color-surface: #2563eb; --color-action: #facc15; --curtain-radius: 48px; --curtain-overlap: 56px; }
    * { box-sizing: border-box; }
    body { margin: 0; background: #111114; color: #f4f4f5; font-family: system-ui, sans-serif; }
    header { height: 64px; padding: 0 24px; display: flex; align-items: center; background: #18181c; }
    #hero { position: relative; min-height: 520px; padding-bottom: 56px; background: #18181c; }
    .shader-surface { position: relative; width: 100%; height: 460px; overflow: clip; }
    .shader-surface canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
    .shader-surface__content { position: relative; z-index: 2; padding: 32px; }
    .curtain-stack { position: relative; z-index: 2; margin-top: -56px; border-radius: 48px 48px 0 0; min-height: 420px; padding: 64px 32px; background: #f5f2eb; color: #18181b; box-shadow: 0 -12px 32px rgba(0,0,0,0.35); overflow: clip; }
    .ground-shift { position: relative; min-height: 400px; padding: 48px 32px; background: #1e293b; color: #f8fafc; }
    .pin-spacer { position: relative; }
    #pinned-stage { min-height: 440px; padding: 48px 32px; background: #27272a; }
    footer { min-height: 160px; padding: 32px; background: #09090b; }
  </style>
</head>
<body>
  <header><a href="/">Studio</a></header>
  <main>
    <section id="hero" class="bleed">
      <div id="hero-shader" class="shader-surface" data-shader-surface data-shader-preset="caustics">
        <canvas class="shader-surface__canvas"></canvas>
        <div class="shader-surface__content"><h1>Optical Ground</h1></div>
      </div>
    </section>
    <section id="curtain-band" class="curtain-stack" data-curtain-stack>
      <h2>Rising Curtain Join</h2>
      <p>Rounded top corners overlap the hero stage cleanly.</p>
    </section>
    <section id="ground-band" class="ground-shift" data-ground-shift>
      <h2>Ground Shift Band</h2>
      <p>Full-width tonal ground section.</p>
    </section>
    <div class="pin-spacer">
      <section id="pinned-stage">
        <h2>Pinned Stage Inside Spacer</h2>
        <p>ScrollTrigger pin-spacer wrapped section remains captured.</p>
      </section>
    </div>
  </main>
  <footer><p>Closing curtain</p></footer>
  <script>
    ${shaderRuntimeJs}
    const host = document.getElementById('hero-shader');
    if (host) {
      mountShaderSurface(host, {
        preset: 'caustics',
        colorA: '#d95d2b',
        colorB: '#2563eb',
        colorAccent: '#facc15',
        reducedMotion: false,
      });
    }
  </script>
</body>
</html>`;

    const server = createServer((_req, res) => {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end(html);
    });
    const dir = mkdtempSync(path.join(os.tmpdir(), 'capture-impression-browser-'));
    try {
      await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
      const { port } = server.address();
      const base = `http://127.0.0.1:${port}`;
      const beforeOut = path.join(dir, 'before');
      const afterOut = path.join(dir, 'after');

      const manifest = await captureSections({
        base,
        routes: ['/'],
        widths: [1280],
        selectors: [...DEFAULT_SELECTORS],
        maxCrops: 24,
        out: beforeOut,
        motion: true,
      });
      await captureSections({
        base,
        routes: ['/'],
        widths: [1280],
        selectors: [...DEFAULT_SELECTORS],
        maxCrops: 24,
        out: afterOut,
        motion: true,
      });

      const heroCrop = manifest.crops.find((c) => c.label.includes('hero'));
      const curtainCrop = manifest.crops.find((c) => c.label.includes('curtain-band'));
      const groundCrop = manifest.crops.find((c) => c.label.includes('ground-band'));
      const pinnedCrop = manifest.crops.find((c) => c.label.includes('pinned-stage'));

      assert.ok(heroCrop && heroCrop.file, 'hero shader section captured');
      assert.ok(curtainCrop && curtainCrop.file, 'curtain-stack section captured');
      assert.ok(groundCrop && groundCrop.file, 'ground-shift section captured');
      assert.ok(pinnedCrop && pinnedCrop.file, 'section inside GSAP .pin-spacer captured');
      assert.equal(heroCrop.shaderPendingCount, 0);
      assert.ok(!heroCrop.flags.includes('shader-not-ready'));
      assert.equal(curtainCrop.isCurtainStack, true);
      assert.equal(curtainCrop.curtainOverlapPx, 56);

      // Verify curtain-stack PNG includes top headroom so rounded top corners/shadow are not clipped
      const curtainMeta = await sharp(path.join(beforeOut, curtainCrop.file)).metadata();
      assert.ok(curtainMeta.height > curtainCrop.box.height, `Expected curtain PNG height (${curtainMeta.height}) > box height (${curtainCrop.box.height})`);

      // Verify WebGL ShaderSurface hero PNG painted vivid non-blank pixels (not all black/uniform)
      const heroRaw = await sharp(path.join(beforeOut, heroCrop.file)).raw().toBuffer({ resolveWithObject: true });
      const { data, info } = heroRaw;
      let vividPixels = 0;
      for (let i = 0; i < data.length; i += info.channels) {
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        if (Math.max(r, g, b) - Math.min(r, g, b) > 40) vividPixels += 1;
      }
      assert.ok(vividPixels > 5000, `Expected vivid painted WebGL pixels in hero crop, got ${vividPixels}`);

      // Verify --compare matches scrollY-pinned comment on .curtain-stack accurately
      const commentsFile = path.join(dir, 'comments.json');
      writeFileSync(commentsFile, JSON.stringify({
        comments: [{
          id: 'c-curtain',
          page: '/',
          kind: 'element',
          selector: '#curtain-band > h2',
          sectionSelector: '#curtain-band',
          scrollY: Math.max(0, curtainCrop.box.y - 40),
          box: { x: 32, y: 100, width: 320, height: 48 },
          text: 'Check rounded curtain top edge',
        }],
      }));
      const compareOut = path.join(dir, 'compare.html');
      const report = buildComparisonReport({ beforeDir: beforeOut, afterDir: afterOut, outFile: compareOut, commentsPath: commentsFile });
      assert.equal(report.totalPairs, manifest.crops.length);
      const compareHtml = readFileSync(compareOut, 'utf8');
      assert.match(compareHtml, /c-curtain/);
      assert.match(compareHtml, /Check rounded curtain top edge/);
    } finally {
      server.closeAllConnections?.();
      server.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test('browser: captureSections detects clipped-text (including split-text & overflow-y: clip), squeezed-column (including anchor cards), and below-fold stuck-invisible with --motion while avoiding false positives', { timeout: 60000 }, async () => {
    const { createServer } = await import('node:http');
    const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; font-family: system-ui, sans-serif; color: #18181b; background: #fafaf9; }
    main > section { padding: 24px 16px; border-bottom: 1px solid #e4e4e7; }
    .sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; border: 0; }
    .ellipsis-chip { max-width: 160px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .btn-sheen { display: inline-flex; position: relative; overflow: hidden; padding: 10px 16px; background: #18181b; color: #fff; text-decoration: none; }
    .btn-sheen .sheen { position: absolute; left: 120%; top: 0; width: 60px; height: 100%; }
    .carousel-wrap { position: relative; overflow: hidden; width: 100%; height: 80px; }
    .offscreen-slide { position: absolute; top: 0; left: 480px; width: 320px; }
    .v-carousel { position: relative; overflow: hidden; width: 100%; height: 56px; }
    .v-slide-1 { height: 56px; }
    .v-slide-2 { position: absolute; top: 96px; left: 0; width: 100%; height: 56px; }
    .track-clip { overflow-x: clip; width: 100%; }
    .track-inner { width: 580px; }
    .track-inner h2 { white-space: nowrap; font-size: 28px; margin: 0; }
    .squeezed-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
    .squeezed-card { display: block; padding: 6px; border: 1px solid #d4d4d8; text-decoration: none; color: inherit; }
    .spacer-band { min-height: 1100px; }
    .healthy-scrub { opacity: 0; min-height: 80px; padding: 12px; background: #dcfce7; }
    .stuck-card { opacity: 0; min-height: 80px; padding: 12px; background: #e4e4e7; }
  </style>
</head>
<body>
  <main>
    <section id="clean-band">
      <h2>Clean Mobile Section</h2>
      <p>Normal readable prose that wraps cleanly inside the 390px phone viewport without clipping.</p>
      <p class="ellipsis-chip">Intentional single-line truncated label with ellipsis</p>
      <a class="btn-sheen" href="#">View work<span class="sheen" aria-hidden="true"></span></a>
      <span class="sr-only">Screen reader only text that must never trigger clipped-text</span>
      <details>
        <summary>Closed disclosure</summary>
        <p style="white-space: nowrap; width: 900px;">Hidden inside closed details element</p>
      </details>
      <div class="carousel-wrap">
        <div><p>Visible active slide text</p></div>
        <div class="offscreen-slide"><h3>Off-screen carousel slide title far to the right</h3></div>
      </div>
      <div class="v-carousel">
        <div class="v-slide-1"><p>Active vertical slide visible cleanly.</p></div>
        <div class="v-slide-2"><p>Off-screen vertical slide below box.</p></div>
      </div>
    </section>
    <section id="clipped-band">
      <div class="track-clip">
        <div class="track-inner">
          <h2 id="sliced-heading" aria-label="Monumental Heading Sliced Cleanly Off The Right Edge Of Phone">
            <span class="split-line-mask"><span class="split-line" aria-hidden="true">Monumental Heading Sliced Cleanly Off The Right Edge Of Phone</span></span>
          </h2>
        </div>
      </div>
    </section>
    <section id="squeezed-band">
      <h2>Three Column Mobile Fault</h2>
      <div class="squeezed-grid">
        <a class="squeezed-card" href="#1"><h3>Column One</h3><p>Prose squeezed far narrower than 150px on a phone viewport.</p></a>
        <a class="squeezed-card" href="#2"><h3>Column Two</h3><p>Sibling prose column also squeezed narrow at 390px width.</p></a>
        <a class="squeezed-card" href="#3"><h3>Column Three</h3><p>Third column competing for tiny horizontal space on mobile.</p></a>
      </div>
    </section>
    <section id="spacer-band" class="spacer-band">
      <p>Spacer band pushing below-fold sections far down the document for motion scroll testing.</p>
    </section>
    <section id="healthy-scrub-band">
      <h2>Healthy Reversible Scrub Reveal</h2>
      <article id="healthy-scrub-card" class="healthy-scrub">
        <h3>Visible In View</h3>
        <p>Becomes fully opaque whenever scrolled into the viewport.</p>
      </article>
    </section>
    <section id="stuck-band">
      <h2>Stuck Invisible Reveal</h2>
      <article class="stuck-card" data-motion-opening>
        <h3>Hidden Opening Card</h3>
        <p>Stuck at opacity zero even when scrolled directly into view.</p>
      </article>
    </section>
  </main>
  <script>
    const scrub = document.getElementById('healthy-scrub-card');
    const syncScrub = () => {
      const r = scrub.getBoundingClientRect();
      scrub.style.opacity = (r.top < window.innerHeight - 40 && r.bottom > 40) ? '1' : '0';
    };
    window.addEventListener('scroll', syncScrub, { passive: true });
    syncScrub();
  </script>
</body>
</html>`;

    const server = createServer((_req, res) => {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end(html);
    });
    const dir = mkdtempSync(path.join(os.tmpdir(), 'capture-silent-defects-'));
    try {
      await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
      const { port } = server.address();
      const manifest = await captureSections({
        base: `http://127.0.0.1:${port}`,
        routes: ['/'],
        widths: [390],
        selectors: ['main > section'],
        maxCrops: 10,
        out: dir,
        motion: true,
      });

      const clean = manifest.crops.find((c) => c.label.includes('clean-band'));
      const clipped = manifest.crops.find((c) => c.label.includes('clipped-band'));
      const squeezed = manifest.crops.find((c) => c.label.includes('squeezed-band'));
      const healthyScrub = manifest.crops.find((c) => c.label.includes('healthy-scrub-band'));
      const stuck = manifest.crops.find((c) => c.label.includes('stuck-band'));

      assert.ok(clean && clipped && squeezed && healthyScrub && stuck, 'all sections captured');
      assert.deepEqual(clean.flags, [], `Clean section should have zero flags, got ${JSON.stringify(clean.flags)}`);
      assert.ok(clipped.flags.includes('clipped-text'), `Expected clipped-text on split-text #clipped-band, got ${JSON.stringify(clipped.flags)}`);
      assert.ok(clipped.clippedTextCount >= 1);
      assert.ok(squeezed.flags.includes('squeezed-column'), `Expected squeezed-column on anchor-card #squeezed-band, got ${JSON.stringify(squeezed.flags)}`);
      assert.ok(squeezed.squeezedColumnCount >= 1);
      assert.deepEqual(healthyScrub.flags, [], `Healthy reversible scroll scrub must NOT flag stuck-invisible, got ${JSON.stringify(healthyScrub.flags)}`);
      assert.ok(stuck.flags.includes('stuck-invisible'), `Expected below-fold stuck-invisible with --motion on #stuck-band, got ${JSON.stringify(stuck.flags)}`);
      assert.ok(stuck.stuckInvisibleCount >= 1);
    } finally {
      server.closeAllConnections?.();
      server.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test('captureSections rehydrates LRU-hibernated multi-shader sections in view and catches clipped buttons + .bleed child overflow', { timeout: 60000 }, async () => {
    const { createServer } = await import('node:http');
    const ts = (await import('typescript')).default;
    const shaderRuntimeJs = ts
      .transpileModule(readFileSync(new URL('../src/lib/shader-surface.ts', import.meta.url), 'utf8'), {
        compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
      })
      .outputText.replace(/export\s*\{[^}]*\};?/g, '').replace(/export\s+/g, '');

    const presets = ['caustics', 'wash', 'cloth', 'grain', 'refract', 'glass', 'ripple', 'caustics', 'wash', 'cloth', 'grain', 'refract', 'wipe'];
    const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; font-family: system-ui, sans-serif; background: #0d1017; color: #f1f5f9; overflow-x: clip; }
    main > section { position: relative; min-height: 480px; padding: 40px 28px; overflow: clip; }
    main > section.bleed { overflow: visible; width: 100vw; margin-inline: calc(50% - 50vw); min-height: 180px; }
    .shader-surface { position: absolute; inset: 0; }
    .shader-surface canvas { width: 100%; height: 100%; display: block; }
    .scrim { position: relative; z-index: 1; background: #151a24; padding: 18px; border-radius: 8px; max-width: 480px; }
  </style>
</head>
<body>
  <main>
    ${presets.map((p, idx) => `<section id="shader-sec-${idx + 1}">
      <div class="shader-surface" data-shader-surface data-shader-preset="${p}"><canvas class="shader-surface__canvas"></canvas></div>
      <div class="scrim">
        <h2>Optical Bench ${idx + 1}</h2>
        <p>Readable telemetry prose for stage ${idx + 1}.</p>
      </div>
    </section>`).join('\n')}
    <section id="button-clip-sec">
      <h2>Control Clip Probe</h2>
      <button type="button" style="display:inline-block;max-width:100px;white-space:nowrap;overflow-x:clip;padding:8px 12px;">Download Full Calibration Report PDF</button>
    </section>
    <section id="bleed-clean-sec" class="bleed">
      <h2>Clean Bleed Stage</h2>
      <p>Fits cleanly inside viewport width.</p>
    </section>
    <section id="bleed-overflow-sec" class="bleed">
      <h2>Overflowing Bleed Stage</h2>
      <div style="width:1700px;padding:12px;">Uncontained wide child inside .bleed section</div>
    </section>
  </main>
  <script>
    ${shaderRuntimeJs}
    for (const host of document.querySelectorAll('[data-shader-surface]')) {
      mountShaderSurface(host, { preset: host.dataset.shaderPreset || 'caustics' });
    }
  </script>
</body>
</html>`;

    const server = createServer((_req, res) => {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end(html);
    });
    const dir = mkdtempSync(path.join(os.tmpdir(), 'capture-lru-shaders-'));
    try {
      await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
      const { port } = server.address();
      const manifest = await captureSections({
        base: `http://127.0.0.1:${port}`,
        routes: ['/'],
        widths: [1440],
        selectors: ['main > section'],
        maxCrops: 20,
        out: dir,
        motion: false,
      });

      const shaderCrops = manifest.crops.filter((c) => c.label.includes('shader-sec-'));
      assert.equal(shaderCrops.length, 13);
      for (const crop of shaderCrops) {
        assert.equal(crop.flags.includes('shader-not-ready'), false, `Unexpected shader-not-ready on ${crop.label}: ${JSON.stringify(crop.flags)}`);
        assert.equal(crop.shaderPendingCount, 0, `Expected 0 pending shaders on ${crop.label}`);
      }

      const btnClipCrop = manifest.crops.find((c) => c.label.includes('button-clip-sec'));
      assert.ok(btnClipCrop?.flags.includes('clipped-text'), `Expected clipped-text on self-clipped <button>, got ${JSON.stringify(btnClipCrop?.flags)}`);

      const bleedClean = manifest.crops.find((c) => c.label.includes('bleed-clean-sec'));
      assert.equal(bleedClean?.flags.includes('horizontal-overflow'), false, `Clean .bleed section must not flag horizontal-overflow: ${JSON.stringify(bleedClean?.flags)}`);

      const bleedOverflow = manifest.crops.find((c) => c.label.includes('bleed-overflow-sec'));
      assert.ok(bleedOverflow?.flags.includes('horizontal-overflow'), `Overflowing child inside .bleed must flag horizontal-overflow, got ${JSON.stringify(bleedOverflow?.flags)}`);
    } finally {
      server.closeAllConnections?.();
      server.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });
}
