import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  BR_CLIENT_ALLOWED_ACTIONS,
  BR_CMD_ACTIONS,
  BR_OVERLAY_MESSAGE_TYPES,
  BR_SHELL_MESSAGE_TYPES,
  createReviewServer,
  readStore,
  validateOverlayMessage,
  validateShellMessage,
} from '../scripts/design-review.mjs';
import { publishVariant } from '../scripts/lib/review-variants.mjs';
import { settleLayoutFrames } from './lib/design-review-helpers.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SCRIPT = path.join(ROOT, 'scripts', 'design-review.mjs');

test('protocol contract: every Shell, Client Mode, and Overlay postMessage type and command action is unified and handled 1-to-1', () => {
  const shellDir = path.join(ROOT, 'scripts', 'lib', 'shell');
  const overlayDir = path.join(ROOT, 'scripts', 'lib', 'overlay');
  const shellFiles = [
    ...readdirSync(shellDir).filter((f) => f.endsWith('.js')).map((f) => path.join(shellDir, f)),
    path.join(ROOT, 'scripts', 'lib', 'review-client-mode.js'),
    path.join(ROOT, 'scripts', 'lib', 'review-shell.mjs'),
  ];
  const overlayFiles = [
    ...readdirSync(overlayDir).filter((f) => f.endsWith('.js')).map((f) => path.join(overlayDir, f)),
    path.join(ROOT, 'scripts', 'lib', 'review-overlay.js'),
    path.join(ROOT, 'scripts', 'lib', 'review-overlay-dom.js'),
  ];

  const shellTypeSet = new Set(BR_SHELL_MESSAGE_TYPES);
  const cmdActionSet = new Set(BR_CMD_ACTIONS);
  const clientAllowedSet = new Set(BR_CLIENT_ALLOWED_ACTIONS);
  const overlayTypeSet = new Set(BR_OVERLAY_MESSAGE_TYPES);
  const allKnownTypes = new Set([...BR_SHELL_MESSAGE_TYPES, ...BR_OVERLAY_MESSAGE_TYPES]);

  // Every client-allowed action must be a valid canonical command action
  for (const act of BR_CLIENT_ALLOWED_ACTIONS) {
    assert.equal(cmdActionSet.has(act), true, `Client-allowed action "${act}" missing from BR_CMD_ACTIONS`);
  }

  // Extract every baseline-review:* literal, postToFrame action, and data-cmd attribute across Shell + Client Mode
  for (const file of shellFiles) {
    const src = readFileSync(file, 'utf8');
    const rel = path.relative(ROOT, file);
    for (const m of src.matchAll(/['"](baseline-review:[a-z0-9-]+)['"]/g)) {
      assert.equal(allKnownTypes.has(m[1]), true, `Unregistered message type "${m[1]}" in ${rel}`);
    }
    for (const m of src.matchAll(/type:\s*['"]baseline-review:cmd['"]\s*,\s*action:\s*['"]([a-z0-9-]+)['"]/g)) {
      assert.equal(cmdActionSet.has(m[1]), true, `Unregistered cmd action "${m[1]}" in ${rel}`);
    }
    for (const m of src.matchAll(/data-cmd="([a-z0-9-]+)"/g)) {
      assert.equal(cmdActionSet.has(m[1]), true, `Unregistered data-cmd="${m[1]}" in ${rel}`);
    }
  }

  // Client mode source may only emit client-allowed literal actions
  const clientSrc = readFileSync(path.join(ROOT, 'scripts', 'lib', 'review-client-mode.js'), 'utf8');
  for (const m of clientSrc.matchAll(/action:\s*['"]([a-z0-9-]+)['"]/g)) {
    assert.equal(clientAllowedSet.has(m[1]), true, `Client mode emits non-allowlisted action "${m[1]}"`);
  }

  // Extract every baseline-review:* literal across Overlay files and verify 100% of BR_CMD_ACTIONS have a handler in overlay/core.js
  for (const file of overlayFiles) {
    const src = readFileSync(file, 'utf8');
    const rel = path.relative(ROOT, file);
    for (const m of src.matchAll(/['"](baseline-review:[a-z0-9-]+)['"]/g)) {
      assert.equal(allKnownTypes.has(m[1]), true, `Unregistered message type "${m[1]}" in ${rel}`);
    }
    for (const m of src.matchAll(/(?:window\.parent\.postMessage|this\._postToShell)\(\s*\{\s*type:\s*['"](baseline-review:[a-z0-9-]+)['"]/g)) {
      assert.equal(overlayTypeSet.has(m[1]), true, `Overlay posts unregistered event type "${m[1]}" in ${rel}`);
    }
    if (file !== path.join(overlayDir, 'core.js')) {
      assert.equal(/window\.parent\.postMessage/.test(src), false, `Raw window.parent.postMessage bypasses _postToShell validation in ${rel}`);
    }
  }
  for (const file of readdirSync(shellDir).filter((f) => f.endsWith('.js')).map((f) => path.join(shellDir, f))) {
    if (path.basename(file) === 'events-boot.js') continue;
    const src = readFileSync(file, 'utf8');
    assert.equal(/addEventListener\(\s*['"]message['"]/.test(src), false, `Unvalidated window message listener bypasses events-boot.js in ${path.basename(file)}`);
  }

  const overlayCoreSrc = readFileSync(path.join(overlayDir, 'core.js'), 'utf8');
  const handledActions = new Set([...overlayCoreSrc.matchAll(/\bact\s*===\s*['"]([a-z0-9-]+)['"]/g)].map((m) => m[1]));
  for (const act of BR_CMD_ACTIONS) {
    assert.equal(handledActions.has(act), true, `BR_CMD_ACTIONS "${act}" has no handler in overlay/core.js`);
  }
  for (const act of handledActions) {
    assert.equal(cmdActionSet.has(act), true, `overlay/core.js handles unregistered action "${act}"`);
  }
  for (const st of BR_SHELL_MESSAGE_TYPES) {
    assert.equal(overlayCoreSrc.includes(st), true, `overlay/core.js does not handle shell message type "${st}"`);
  }

  const tuneMoodSrc = readFileSync(path.join(shellDir, 'tune-mood.js'), 'utf8');
  assert.match(tuneMoodSrc, /const resetTargets = new Set\(\[\.\.\.allPreviewFrames\(\), \.\.\.allSiteFrames\(\), \.\.\.collectRootTunerTargets\(\)\]\);/);
});

test('protocol validators: reject malformed, unknown, and client-forbidden payloads while ignoring foreign postMessage traffic', () => {
  // Foreign messages are ignored without protocol-error noise
  assert.deepEqual(validateShellMessage(null), { ok: false, ignored: true, reason: 'non-object-message' });
  assert.deepEqual(validateShellMessage(['x']), { ok: false, ignored: true, reason: 'non-object-message' });
  assert.deepEqual(validateShellMessage({ type: 'vite:hmr' }), { ok: false, ignored: true, reason: 'foreign-namespace' });
  assert.deepEqual(validateOverlayMessage('str'), { ok: false, ignored: true, reason: 'non-object-message' });
  assert.deepEqual(validateOverlayMessage({ type: 'react-devtools' }), { ok: false, ignored: true, reason: 'foreign-namespace' });

  // Unknown baseline-review:* types & actions fail loudly (ignored: false)
  assert.deepEqual(validateShellMessage({ type: 'baseline-review:bogus' }), {
    ok: false,
    ignored: false,
    reason: 'unknown-shell-type:baseline-review:bogus',
  });
  assert.deepEqual(validateShellMessage({ type: 'baseline-review:shell-ready', pane: 'tablet' }), {
    ok: false,
    ignored: false,
    reason: 'invalid-pane:tablet',
  });
  assert.deepEqual(validateShellMessage({ type: 'baseline-review:client-meta', lang: 'de' }), {
    ok: false,
    ignored: false,
    reason: 'invalid-lang:de',
  });
  assert.deepEqual(validateShellMessage({ type: 'baseline-review:cmd', action: 'navigate-to' }), {
    ok: false,
    ignored: false,
    reason: 'unknown-cmd-action:navigate-to',
  });

  // Payload shape checks
  assert.equal(validateShellMessage({ type: 'baseline-review:cmd', action: 'set-variant', remixId: '' }).ok, false);
  assert.equal(validateShellMessage({ type: 'baseline-review:cmd', action: 'set-variant', remixId: 'r-1', key: 42 }).ok, false);
  assert.equal(validateShellMessage({ type: 'baseline-review:cmd', action: 'set-variant', remixId: 'r-1', key: null }).ok, true);
  assert.equal(validateShellMessage({ type: 'baseline-review:cmd', action: 'set-variant', remixId: 'r-1', key: 'b' }).ok, true);
  assert.equal(validateShellMessage({ type: 'baseline-review:cmd', action: 'scroll-ratio', ratio: Number.NaN }).ok, false);
  assert.equal(validateShellMessage({ type: 'baseline-review:cmd', action: 'scroll-ratio', ratio: 0.5 }).ok, true);
  assert.equal(validateShellMessage({ type: 'baseline-review:cmd', action: 'motion-speed', speed: 0 }).ok, false);
  assert.equal(validateShellMessage({ type: 'baseline-review:cmd', action: 'motion-speed', speed: 0.25 }).ok, true);
  assert.equal(validateShellMessage({ type: 'baseline-review:cmd', action: 'apply-tuner', edit: {} }).ok, false);
  assert.equal(validateShellMessage({ type: 'baseline-review:cmd', action: 'apply-tuner', edit: { property: '--x', value: 1 } }).ok, true);
  assert.equal(validateShellMessage({ type: 'baseline-review:cmd', action: 'apply-mood' }).ok, false);
  assert.equal(validateShellMessage({ type: 'baseline-review:cmd', action: 'apply-store' }).ok, false);
  assert.equal(validateShellMessage({ type: 'baseline-review:cmd', action: 'apply-order', order: 'bad' }).ok, false);
  assert.equal(validateShellMessage({ type: 'baseline-review:cmd', action: 'apply-copy-preview', selector: 'h1' }).ok, false);
  assert.equal(validateShellMessage({ type: 'baseline-review:cmd', action: 'set-shader-preset', preset: 123 }).ok, false);
  assert.equal(validateShellMessage({ type: 'baseline-review:cmd', action: 'set-shader-preset', preset: '' }).ok, true);
  assert.equal(validateShellMessage({ type: 'baseline-review:cmd', action: 'jump-section' }).ok, false);
  assert.equal(validateShellMessage({ type: 'baseline-review:cmd', action: 'pin-diagnostic', selector: '' }).ok, false);

  // Client Mode firewall rejects designer-only commands and permits client-allowed commands
  for (const act of BR_CMD_ACTIONS) {
    const sample = {
      type: 'baseline-review:cmd',
      action: act,
      remixId: 'r-1',
      key: 'a',
      targets: [],
      ratio: 0.4,
      speed: 1,
      store: { comments: [] },
      mood: {},
      edit: { property: '--a', value: 1 },
      order: [],
      selector: '#hero',
      text: 'Copy',
      preset: 'wash',
    };
    assert.equal(validateShellMessage(sample, { clientMode: false }).ok, true, `Studio Shell should accept ${act}`);
    const clientRes = validateShellMessage(sample, { clientMode: true });
    if (BR_CLIENT_ALLOWED_ACTIONS.includes(act)) {
      assert.equal(clientRes.ok, true, `Client Mode should allow ${act}`);
    } else {
      assert.deepEqual(clientRes, { ok: false, ignored: false, reason: `forbidden-client-action:${act}` });
    }
  }

  // Overlay -> Shell event checks
  assert.equal(validateOverlayMessage({ type: 'baseline-review:unknown' }).ok, false);
  assert.equal(validateOverlayMessage({ type: 'baseline-review:scroll', ratio: '0.5' }).ok, false);
  assert.equal(validateOverlayMessage({ type: 'baseline-review:scroll', ratio: 0.5 }).ok, true);
  assert.equal(validateOverlayMessage({ type: 'baseline-review:sections', sections: null }).ok, false);
  assert.equal(validateOverlayMessage({ type: 'baseline-review:variant-rects', rects: {} }).ok, false);
  assert.equal(validateOverlayMessage({ type: 'baseline-review:shortcut', key: '' }).ok, false);
  assert.equal(validateOverlayMessage({ type: 'baseline-review:open-rail', tab: '' }).ok, false);
  assert.equal(validateOverlayMessage({ type: 'baseline-review:copy-applied', selector: 'h1' }).ok, false);
  assert.equal(validateOverlayMessage({ type: 'baseline-review:comment-draft' }).ok, false);
  assert.equal(validateOverlayMessage({ type: 'baseline-review:outline', headings: 'bad', controls: [] }).ok, false);
  assert.equal(validateOverlayMessage({ type: 'baseline-review:outline', headings: [], controls: [] }).ok, true);
  assert.equal(validateOverlayMessage({ type: 'baseline-review:section-dna' }).ok, false);
  assert.equal(validateOverlayMessage({ type: 'baseline-review:section-dna', payload: {} }).ok, true);
  assert.equal(validateOverlayMessage({ type: 'baseline-review:diagnostics', issues: null }).ok, false);
  assert.equal(validateOverlayMessage({ type: 'baseline-review:diagnostics', issues: [] }).ok, true);
  assert.equal(validateOverlayMessage({ type: 'baseline-review:overlay-ready', route: '/' }).ok, true);
});

test('SSE variants watcher: dynamically attaches when review-variants/ is absent at boot, survives variant-clean --all, and re-attaches cleanly', async () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'design-review-sse-variants-'));
  const storePath = path.join(dir, 'review-comments.json');
  writeFileSync(path.join(dir, 'index.html'), '<!doctype html><html><body><main><section id="hero"><h1>Hello</h1></section></main></body></html>');
  assert.equal(existsSync(path.join(dir, 'review-variants')), false, 'review-variants must not exist at server boot');

  const server = createReviewServer({ dir, port: 0, store: storePath, projectRoot: dir, noCapture: true });
  const abortCtrl = new AbortController();
  try {
    await new Promise((resolve) => server.on('listening', resolve));
    const base = `http://127.0.0.1:${server.address().port}`;

    const variantBatches = [];
    const sseRes = await fetch(`${base}/__review/events`, { signal: abortCtrl.signal });
    assert.equal(sseRes.status, 200);
    const reader = sseRes.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    const pump = (async () => {
      try {
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          let boundary;
          while ((boundary = buffer.indexOf('\n\n')) !== -1) {
            const chunk = buffer.slice(0, boundary);
            buffer = buffer.slice(boundary + 2);
            const lines = chunk.split('\n');
            const evLine = lines.find((l) => l.startsWith('event: '));
            const dataLine = lines.find((l) => l.startsWith('data: '));
            if (evLine === 'event: variants' && dataLine) {
              variantBatches.push(JSON.parse(dataLine.slice(6)).variants);
            }
          }
        }
      } catch {}
    })();

    const waitForVariantCount = async (expectedLen, label) => {
      const deadline = Date.now() + 4000;
      while (Date.now() < deadline) {
        if (variantBatches.length > 0 && variantBatches[variantBatches.length - 1].length === expectedLen) {
          return variantBatches[variantBatches.length - 1];
        }
        await new Promise((r) => setTimeout(r, 40));
      }
      assert.fail(`Timed out waiting for SSE event: variants count=${expectedLen} (${label}); got batches=${JSON.stringify(variantBatches)}`);
    };

    // 1. Initial connection delivers empty variants array
    await waitForVariantCount(0, 'initial connect');

    // 2. First publish creates review-variants/ after boot -> SSE must broadcast count=1
    publishVariant({
      storeDir: dir,
      id: 'r-boot',
      key: 'a',
      label: 'Boot Variant A',
      route: '/',
      sectionSelector: '#hero',
      sectionLabel: 'Hero',
      html: '<section class="rmx-boot-a"><h2>First published variant</h2></section>',
    });
    const afterFirst = await waitForVariantCount(1, 'first publish after empty boot');
    assert.equal(afterFirst[0].id, 'r-boot');

    // 3. variant-clean --all removes review-variants/ directory completely -> SSE must broadcast count=0
    execFileSync(process.execPath, [SCRIPT, 'variant-clean', '--all', '--store', storePath], { encoding: 'utf8' });
    assert.equal(existsSync(path.join(dir, 'review-variants')), false);
    await waitForVariantCount(0, 'variant-clean --all');

    // 4. Publishing again re-creates review-variants/ -> watcher re-attaches and SSE broadcasts count=1
    publishVariant({
      storeDir: dir,
      id: 'r-second',
      key: 'b',
      label: 'Second Variant B',
      route: '/',
      sectionSelector: '#hero',
      sectionLabel: 'Hero',
      html: '<section class="rmx-second-b"><h2>Re-created directory variant</h2></section>',
    });
    const afterSecond = await waitForVariantCount(1, 're-publish after variant-clean --all');
    assert.equal(afterSecond[0].id, 'r-second');

    abortCtrl.abort();
    await pump;
  } finally {
    abortCtrl.abort();
    server.closeAllConnections?.();
    server.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

if (process.env.BASELINE_UI_BROWSER_TESTS === '1') {
  test('browser E2E: Dual-pane route swaps & View Transitions preserve :root Tune + Shader preset, Remix Blind -> 3-up -> Keep -> variant-clean emits 0 404s & 0 leaked iframes, Rounds curtain, Motion Scrubber cross-route filmstrip, Site view, and protocol guardrails', { timeout: 120000 }, async () => {
    const { chromium } = await import('@playwright/test');
    const dir = mkdtempSync(path.join(os.tmpdir(), 'design-review-pr1-e2e-'));
    const storePath = path.join(dir, 'review-comments.json');
    writeFileSync(path.join(dir, 'AGENTS.md'), [
      '# PR 1 Hardening Fixture',
      '',
      '## Art Direction Record',
      '- **Aesthetic Lane:** Dark Atelier',
      '- **Narrative Metaphor:** Calibrated optical bench',
      '- **Typography Pairing:** Display: Georgia; Body: system-ui',
      '- **Motion Tier:** impression',
      '- **Token Physics:**',
      '  - Canvas: deep slate #101216',
      '  - Action/Accent: warm amber #f59e0b',
      '  - Borders: graphite #272a30',
      '  - Spatial Density: balanced',
      '- **Site Anti-Patterns:** Unbounded glow; Generic cards',
    ].join('\n'));

    const buildRouteHtml = ({ title, routeName, linkHref, linkText, heroId = 'hero', heroHeading }) => `<!doctype html>
<html lang="en" data-surface="dark">
<head>
  <meta charset="utf-8">
  <title>${title}</title>
  <style>
    :root {
      --color-page: #101216;
      --color-surface: #181b22;
      --color-border: #272a30;
      --color-text: #f4f4f5;
      --color-muted: #a1a1aa;
      --color-action: #f59e0b;
      --color-on-action: #18181b;
      --color-link: #fbbf24;
      --radius-card: 12px;
      --shader-intensity: 0.45;
      --motion-stagger: 60ms;
    }
    * { box-sizing: border-box; }
    body { margin: 0; background: var(--color-page); color: var(--color-text); font-family: system-ui, sans-serif; }
    header.site-header { display: flex; justify-content: space-between; align-items: center; padding: 14px 24px; border-bottom: 1px solid var(--color-border); }
    header.site-header a { color: var(--color-link); text-decoration: none; font-weight: 600; }
    main > section { min-height: 920px; padding: 48px 24px; border-bottom: 1px solid var(--color-border); position: relative; }
    .shader-box { width: 100%; height: 140px; position: relative; border-radius: var(--radius-card); overflow: hidden; background: var(--color-surface); }
    .shader-box canvas { width: 100%; height: 100%; display: block; }
  </style>
</head>
<body>
  <header class="site-header">
    <a class="brand" href="/">Bench</a>
    <nav><a id="nav-cross-link" href="${linkHref}">${linkText}</a></nav>
  </header>
  <main>
    <section id="${heroId}">
      <h1 id="page-h1">${heroHeading}</h1>
      <p>Route ${routeName} opening narrative stage.</p>
      <div id="shader-stage" class="shader-box" data-shader-surface data-shader-preset="caustics" data-shader-ready="true">
        <canvas width="320" height="140"></canvas>
      </div>
    </section>
    <section id="middle-band">
      <h2>Chapter two calibration</h2>
      <p>Tall middle section for scroll choreography verification on ${routeName}.</p>
    </section>
    <section id="closing-band">
      <h2>Chapter three colophon</h2>
      <p>Closing section below the fold on ${routeName}.</p>
    </section>
  </main>
  <script>
    window.__shaderRedrawLog = [];
    window.addEventListener('baseline:shader-redraw', (ev) => {
      window.__shaderRedrawLog.push(ev.detail || {});
    });
  </script>
</body>
</html>`;

    writeFileSync(path.join(dir, 'index.html'), buildRouteHtml({
      title: 'Home Bench',
      routeName: '/',
      linkHref: '/about',
      linkText: 'About page',
      heroHeading: 'Optical bench home',
    }));
    mkdirSyncIfNeeded(path.join(dir, 'about'));
    writeFileSync(path.join(dir, 'about', 'index.html'), buildRouteHtml({
      title: 'About Bench',
      routeName: '/about',
      linkHref: '/',
      linkText: 'Back home',
      heroHeading: 'About the optical bench',
    }));

    function mkdirSyncIfNeeded(p) {
      if (!existsSync(p)) execFileSync(process.execPath, ['-e', `require('node:fs').mkdirSync(${JSON.stringify(p)}, { recursive: true })`]);
    }

    const server = createReviewServer({ dir, port: 0, store: storePath, projectRoot: dir, noCapture: true });
    let browser;
    try {
      await new Promise((resolve) => server.on('listening', resolve));
      const base = `http://127.0.0.1:${server.address().port}`;
      browser = await chromium.launch({ headless: true });
      const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

      const pageErrors = [];
      const consoleErrors = [];
      const badResponses = [];
      page.on('pageerror', (e) => pageErrors.push(String(e)));
      page.on('console', (m) => {
        if (m.type() === 'error') consoleErrors.push(m.text());
      });
      page.on('response', (res) => {
        if (res.status() >= 400 && !res.url().includes('favicon')) {
          badResponses.push(`${res.status()} ${res.url()}`);
        }
      });

      await page.goto(`${base}/__review/shell?path=/&dual=1`, { waitUntil: 'load' });
      await page.waitForFunction(() => Boolean(
        document.getElementById('dual-frame-desktop')?.contentDocument?.getElementById('shader-stage')
        && document.getElementById('dual-frame-phone')?.contentDocument?.getElementById('shader-stage')
      ));

      // 1. Apply Mood color + :root --shader-intensity Tune slider + Shader preset override (caustics -> grain)
      await page.click('#tune-toggle');
      await page.waitForSelector('#tune-shader-preset');
      await page.evaluate(() => {
        const colorInp = document.querySelector('#mood-colors input[aria-label="--color-page"]');
        colorInp.value = '#1a1423';
        colorInp.dispatchEvent(new Event('input', { bubbles: true }));
      });
      await page.selectOption('#tune-shader-preset', 'grain');
      await page.evaluate(() => {
        const slider = document.querySelector('#tune-root-wrap input[aria-label="Shader intensity"]');
        if (!slider) throw new Error('Missing Shader intensity slider');
        slider.value = '0.85';
        slider.dispatchEvent(new Event('input', { bubbles: true }));
      });

      // Verify Send badge & manifest include shaderPresetOverride + mood + :root slider (3 pending design changes)
      await page.waitForFunction(() => Number(document.getElementById('dock-unsent')?.textContent || '0') >= 3);

      const assertBothPanesTuned = async (expectedRouteHeading) => {
        await page.waitForFunction((expH1) => {
          const dDoc = document.getElementById('dual-frame-desktop')?.contentDocument;
          const pDoc = document.getElementById('dual-frame-phone')?.contentDocument;
          if (!dDoc?.documentElement || !pDoc?.documentElement || !dDoc.body || !pDoc.body || !dDoc.defaultView || !pDoc.defaultView) {
            return false;
          }
          const dH1 = dDoc.getElementById('page-h1')?.textContent?.trim();
          const pH1 = pDoc.getElementById('page-h1')?.textContent?.trim();
          const dPreset = dDoc.getElementById('shader-stage')?.dataset?.shaderPreset;
          const pPreset = pDoc.getElementById('shader-stage')?.dataset?.shaderPreset;
          const dInt = dDoc.documentElement.style.getPropertyValue('--shader-intensity').trim();
          const pInt = pDoc.documentElement.style.getPropertyValue('--shader-intensity').trim();
          const dBg = dDoc.defaultView.getComputedStyle(dDoc.body).backgroundColor;
          const pBg = pDoc.defaultView.getComputedStyle(pDoc.body).backgroundColor;
          return dH1 === expH1 && pH1 === expH1
            && dPreset === 'grain' && pPreset === 'grain'
            && dInt === '0.85' && pInt === '0.85'
            && dBg === 'rgb(26, 20, 35)' && pBg === 'rgb(26, 20, 35)';
        }, expectedRouteHeading, { timeout: 10000 });
      };

      await assertBothPanesTuned('Optical bench home');

      // 2. Navigate to /about via Shell Route Switcher -> URL stays /about and BOTH Dual panes replay Tune + Mood + Shader preset
      await page.click('#route-label');
      await page.waitForSelector('#route-list button:has-text("/about")');
      await page.click('#route-list button:has-text("/about")');
      await assertBothPanesTuned('About the optical bench');
      assert.equal(await page.locator('#route-label').textContent(), '/about');
      assert.match(page.url(), /path=%2Fabout/);

      // 3. Click in-iframe <a href="/"> inside the 390px Phone pane (non-active pane!) -> Desktop pane must auto-sync to / with zero desync!
      await page.frameLocator('#dual-frame-phone').locator('#nav-cross-link').click();
      await assertBothPanesTuned('Optical bench home');
      assert.equal(await page.locator('#route-label').textContent(), '/');

      // 4. Simulate Astro ClientRouter View Transition swap inside Desktop pane (wiping inline root styles & resetting shader node preset)
      await page.evaluate(() => {
        const dDoc = document.getElementById('dual-frame-desktop').contentDocument;
        dDoc.documentElement.style.removeProperty('--shader-intensity');
        dDoc.getElementById('__br-mood')?.remove();
        const st = dDoc.getElementById('shader-stage');
        delete st.dataset.brInitialShaderPreset;
        st.dataset.shaderPreset = 'caustics';
        dDoc.dispatchEvent(new Event('astro:page-load'));
      });
      await assertBothPanesTuned('Optical bench home');

      // 5. Publish 3 Blind Remix variants on / (including a Title Case heading in A to verify Blind pills stay unbiased)
      publishVariant({
        storeDir: dir,
        id: 'r-hero',
        key: 'a',
        label: 'Secret Split Alpha',
        summary: 'Editorial split variant',
        grammar: 'offset',
        route: '/',
        sectionSelector: '#hero',
        sectionLabel: 'Optical bench home',
        html: '<section class="rmx-hero-a"><h2>Title Case Heading Triggering Lint</h2><div class="shader-box" data-shader-surface data-shader-preset="caustics" data-shader-ready="true"><canvas width="320" height="140"></canvas></div></section>',
        css: '.rmx-hero-a { padding: 40px 24px; }',
      });
      publishVariant({
        storeDir: dir,
        id: 'r-hero',
        key: 'b',
        label: 'Secret Monolith Beta',
        summary: 'Monolith stage with live shader',
        grammar: 'inlay',
        route: '/',
        sectionSelector: '#hero',
        sectionLabel: 'Optical bench home',
        html: '<section class="rmx-hero-b" id="kept-hero-b"><h2 id="kept-b-title">Sentence case kept hero stage</h2><div id="kept-b-shader" class="shader-box" data-shader-surface data-shader-preset="caustics" data-shader-ready="true"><canvas width="320" height="140"></canvas></div></section>',
        css: '.rmx-hero-b { padding: 40px 24px; }',
      });
      publishVariant({
        storeDir: dir,
        id: 'r-hero',
        key: 'c',
        label: 'Secret Ledger Gamma',
        summary: 'Ruled ledger stage',
        grammar: 'ledger',
        route: '/',
        sectionSelector: '#hero',
        sectionLabel: 'Optical bench home',
        html: '<section class="rmx-hero-c"><h2>Sentence case ledger candidate</h2></section>',
        css: '.rmx-hero-c { padding: 40px 24px; }',
      });

      // Wait for dynamic SSE event: variants (review-variants/ did NOT exist at server boot!)
      await page.click('#tune-close');
      await page.click('#tab-remix');
      await page.waitForSelector('#variant-bar:not([hidden])');
      const blindPills = await page.locator('#variant-pills button').allTextContents();
      assert.deepEqual(blindPills, ['Current', 'A', 'B', 'C'], 'Blind mode pills must remain pure Current | A | B | C');

      // Open 3-up Compare -> verify all 3 iframes mount variants AND inherit active :root Tune + Shader preset + Mood!
      await page.focus('#variant-compare-btn');
      await page.click('#variant-compare-btn');
      await page.waitForSelector('#remix-compare-stage:not([hidden])');
      await page.waitForFunction(() => {
        const cols = Array.from(document.querySelectorAll('#remix-compare-grid .remix-compare-col'));
        if (cols.length !== 3) return false;
        return cols.every((col) => {
          const k = col.dataset.variantKey;
          const doc = col.querySelector('iframe')?.contentDocument;
          if (!doc?.documentElement || !doc.body || !doc.defaultView || !doc.querySelector(`[data-br-variant="r-hero:${k}"]`)) return false;
          const intVal = doc.documentElement.style.getPropertyValue('--shader-intensity').trim();
          const bg = doc.defaultView.getComputedStyle(doc.body).backgroundColor;
          return intVal === '0.85' && bg === 'rgb(26, 20, 35)';
        });
      }, { timeout: 10000 });

      // Reveal labels -> pill A now displays warning badge without reloading 3-up iframes, then Escape restores focus & leaves 0 3-up iframes
      await page.click('#remix-compare-blind');
      const revealedPills = await page.locator('#variant-pills button').allTextContents();
      assert.match(revealedPills[1], /1 warn/);
      await page.keyboard.press('Escape');
      await page.waitForSelector('#remix-compare-stage', { state: 'hidden' });
      assert.equal(await page.locator('#remix-compare-grid iframe').count(), 0, 'Exiting 3-up must leave 0 leaked iframes');
      assert.equal(await page.evaluate(() => document.activeElement?.id), 'variant-compare-btn', 'Exiting 3-up must restore focus to trigger button');

      // Re-open 3-up and Keep B -> variant B stays mounted on BOTH Dual panes and records Round 1 checkpoint
      await page.click('#variant-compare-btn');
      await page.waitForSelector('#remix-compare-grid [data-compare-keep="b"]');
      await page.click('#remix-compare-grid [data-compare-keep="b"]');
      await page.waitForSelector('#remix-compare-stage', { state: 'hidden' });
      assert.equal(await page.locator('#remix-compare-grid iframe').count(), 0, 'Keep B from 3-up must leave 0 leaked iframes');
      await page.waitForFunction(() => Boolean(
        document.getElementById('dual-frame-desktop')?.contentDocument?.getElementById('kept-hero-b')
        && document.getElementById('dual-frame-phone')?.contentDocument?.getElementById('kept-hero-b')
      ));

      // 6. Rounds Wipe Curtain alignment + Current live state (kept variant B + :root --shader-intensity + grain preset + dark purple --color-page)
      await page.waitForSelector('#rounds-btn:not([hidden])');
      await page.focus('#rounds-btn');
      await page.click('#rounds-btn');
      await page.waitForSelector('#round-stage:not([hidden])');
      await page.waitForFunction(() => {
        const aDoc = document.getElementById('round-frame-after')?.contentDocument;
        return Boolean(
          aDoc?.documentElement
          && aDoc.body
          && aDoc.defaultView
          && aDoc.getElementById('kept-hero-b')
          && aDoc.documentElement.style.getPropertyValue('--shader-intensity').trim() === '0.85'
          && aDoc.getElementById('kept-b-shader')?.dataset?.shaderPreset === 'grain'
          && aDoc.defaultView.getComputedStyle(aDoc.body).backgroundColor === 'rgb(26, 20, 35)'
        );
      }, { timeout: 10000 });
      const curtainGeom = await page.evaluate(() => {
        const b = document.getElementById('round-frame-before').getBoundingClientRect();
        const a = document.getElementById('round-frame-after').getBoundingClientRect();
        const badgeL = document.getElementById('round-badge-before').getBoundingClientRect();
        return {
          sameW: Math.round(b.width) === Math.round(a.width),
          sameH: Math.round(b.height) === Math.round(a.height),
          badgeBelowFrame: badgeL.top >= a.bottom - 1,
        };
      });
      assert.deepEqual(curtainGeom, { sameW: true, sameH: true, badgeBelowFrame: true });
      await page.click('#round-exit-btn');
      await page.waitForSelector('#round-stage', { state: 'hidden' });
      assert.equal(await page.evaluate(() => document.activeElement?.id), 'rounds-btn', 'Exiting Rounds curtain must restore focus');

      // 7. Run variant-clean --id r-hero -> SSE cleans up live preview & subsequent route/Site transitions emit ZERO HTTP 404s!
      execFileSync(process.execPath, [SCRIPT, 'variant-clean', '--id', 'r-hero', '--store', storePath], { encoding: 'utf8' });
      await page.waitForFunction(() => (
        !document.getElementById('dual-frame-desktop')?.contentDocument?.getElementById('kept-hero-b')
        && !document.getElementById('dual-frame-phone')?.contentDocument?.getElementById('kept-hero-b')
      ), { timeout: 6000 });

      // 8. Site View live cards inherit :root Tune + Shader preset + Mood, and returning to Page view leaves 0 #site-grid iframes
      await page.click('#view-site-btn');
      await page.waitForSelector('#site-grid .site-card[data-route="/about"] iframe');
      await page.waitForFunction(() => {
        const doc = document.querySelector('#site-grid .site-card[data-route="/about"] iframe')?.contentDocument;
        return Boolean(
          doc?.documentElement
          && doc.body
          && doc.defaultView
          && doc.documentElement.style.getPropertyValue('--shader-intensity').trim() === '0.85'
          && doc.getElementById('shader-stage')?.dataset?.shaderPreset === 'grain'
          && doc.defaultView.getComputedStyle(doc.body).backgroundColor === 'rgb(26, 20, 35)'
        );
      }, { timeout: 10000 });
      await page.click('#view-page-btn');
      await page.waitForSelector('#dual-stage:not([hidden])');
      assert.equal(await page.locator('#site-grid iframe').count(), 0, 'Returning from Site view to Page view must unload all #site-grid iframes');

      // 9. Motion Scrubber scrub + cross-route filmstrip jump (regression test for navigateTo -> navigateRoute!)
      await page.waitForSelector('#motion-scrubber:not([hidden])');
      await page.click('#scrubber-markers .scrubber-mark[data-mark-pct="50"]');
      await page.waitForFunction(() => {
        const dWin = document.getElementById('dual-frame-desktop')?.contentWindow;
        const pWin = document.getElementById('dual-frame-phone')?.contentWindow;
        return Boolean(dWin && pWin && dWin.scrollY > 100 && pWin.scrollY > 100 && (dWin.__shaderRedrawLog?.length || 0) > 0);
      });

      // Post a motion comment on /about with a 50% pinned filmstrip frame, then click it while currently on /
      await page.evaluate(async () => {
        await fetch('/__review/comments', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            kind: 'motion',
            page: '/about',
            selector: '#middle-band',
            label: 'Chapter two calibration',
            text: 'Check 50% midpoint choreography on /about',
            motionSpec: {
              progressPct: 50,
              scrollY: 300,
              maxScrollY: 600,
              motionSpeed: 1,
              motionTier: 'impression',
              frames: [
                { progressPct: 0, scrollY: 0, pinned: false },
                { progressPct: 50, scrollY: 300, pinned: true },
                { progressPct: 95, scrollY: 570, pinned: false },
              ],
            },
          }),
        });
      });
      await page.click('#tab-notes');
      await page.waitForSelector('.motion-frame-btn[data-frame-pct="50"]');
      await page.click('.motion-frame-btn[data-frame-pct="50"]');
      await page.waitForFunction(() => {
        const dDoc = document.getElementById('dual-frame-desktop')?.contentDocument;
        const pDoc = document.getElementById('dual-frame-phone')?.contentDocument;
        const dWin = document.getElementById('dual-frame-desktop')?.contentWindow;
        const pWin = document.getElementById('dual-frame-phone')?.contentWindow;
        return Boolean(
          dDoc?.getElementById('page-h1')?.textContent?.trim() === 'About the optical bench'
          && pDoc?.getElementById('page-h1')?.textContent?.trim() === 'About the optical bench'
          && (dWin?.scrollY || 0) > 120
          && (pWin?.scrollY || 0) > 120
        );
      }, { timeout: 10000 });

      // 10. Zero protocol rejections during entire real session, then prove malformed messages are caught and blocked
      const rejectionsBeforeAttack = await page.evaluate(() => ({
        shell: window.__brProtocolRejections || [],
        desk: document.getElementById('dual-frame-desktop')?.contentWindow?.__brProtocolRejections || [],
        phone: document.getElementById('dual-frame-phone')?.contentWindow?.__brProtocolRejections || [],
      }));
      assert.deepEqual(rejectionsBeforeAttack, { shell: [], desk: [], phone: [] }, 'Normal Studio Shell session must produce 0 protocol rejections');

      const rejectionsAfterAttack = await page.evaluate(async () => {
        window.postMessage({ type: 'baseline-review:bogus-event' }, window.location.origin);
        const dWin = document.getElementById('dual-frame-desktop').contentWindow;
        dWin.postMessage({ type: 'baseline-review:cmd', action: 'nonexistent-action' }, window.location.origin);
        await new Promise((r) => setTimeout(r, 60));
        return {
          shell: window.__brProtocolRejections || [],
          desk: dWin.__brProtocolRejections || [],
        };
      });
      assert.equal(rejectionsAfterAttack.shell.length, 1);
      assert.match(rejectionsAfterAttack.shell[0].reason, /unknown-overlay-type/);
      assert.equal(rejectionsAfterAttack.desk.length, 1);
      assert.match(rejectionsAfterAttack.desk[0].reason, /unknown-cmd-action/);

      assert.deepEqual(badResponses, [], `Expected 0 HTTP >= 400 responses (including 0 stale Remix 404s), got ${badResponses.join(', ')}`);
      assert.deepEqual(pageErrors, [], `Expected 0 pageerror events, got ${pageErrors.join('; ')}`);
      assert.deepEqual(consoleErrors, [], `Expected 0 console.error events, got ${consoleErrors.join('; ')}`);
    } finally {
      await browser?.close();
      server.closeAllConnections?.();
      server.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test('browser E2E: Client Review Mode Dual route sync + protocol firewall + live Checks diagnostics (.bleed & overflow-x: clip zero false positives vs real defect recall)', { timeout: 90000 }, async () => {
    const { chromium } = await import('@playwright/test');
    const dir = mkdtempSync(path.join(os.tmpdir(), 'design-review-pr1-client-diag-'));
    const storePath = path.join(dir, 'review-comments.json');

    // Clean page using Baseline's real .bleed (100vw + calc(50% - 50vw)) AND overflow-x: clip wrappers on a tall page
    const bleedCleanHtml = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Bleed & Clip Clean Page</title>
  <style>
    * { box-sizing: border-box; }
    html, body { margin: 0; padding: 0; overflow-x: clip; font-family: system-ui, sans-serif; background: #fafaf9; color: #18181b; }
    main > section { padding: 40px 0; border-bottom: 1px solid #e4e4e7; }
    .container-shell { max-width: 960px; margin-inline: auto; padding-inline: 24px; }
    .bleed { inline-size: 100vw; max-inline-size: none; margin-inline: calc(50% - 50vw); background: #18181b; color: #fafaf9; padding-block: 36px; }
    .bleed > .container-shell { padding-inline: 24px; }
    .clipped-ornament-wrap { position: relative; overflow-x: clip; padding: 32px 24px; background: #f4f4f5; }
    .clipped-ornament-orb { position: absolute; top: 8px; right: -220px; width: 340px; height: 96px; border-radius: 999px; background: rgba(24, 24, 27, 0.08); pointer-events: none; }
    .clean-cta-btn { display: inline-flex; align-items: center; overflow: clip; padding: 10px 18px; border: 1px solid #18181b; border-radius: 8px; background: #18181b; color: #ffffff; font: 600 14px/1.2 system-ui, sans-serif; }
    .tall-runway { height: 1400px; padding: 24px; }
  </style>
</head>
<body>
  <header class="container-shell" style="padding-block:14px;display:flex;justify-content:space-between;">
    <a href="/">Studio</a>
    <a id="client-about-link" href="/about.html">About</a>
  </header>
  <main>
    <section class="bleed" id="top-bleed-section">
      <div class="container-shell">
        <h1 id="home-h1">Full viewport bleed hero</h1>
        <p>Spans 100vw cleanly across classic and overlay scrollbars without horizontal scroll or clipped copy.</p>
        <button type="button" class="clean-cta-btn">Read technical overview</button>
      </div>
    </section>
    <section id="nested-bleed-and-clip">
      <div class="container-shell">
        <h2>Centered container with nested full-bleed band</h2>
        <div class="bleed">
          <div class="container-shell">
            <p>Nested 100vw bleed band inside a 960px container column.</p>
          </div>
        </div>
      </div>
      <div class="clipped-ornament-wrap">
        <h3>Clipped decorative stage</h3>
        <p>Decorative orb extending +220px right is intentionally clipped by overflow-x: clip wrapper.</p>
        <div class="clipped-ornament-orb" aria-hidden="true"></div>
      </div>
    </section>
    <section class="tall-runway"><div class="container-shell"><p>Tall scroll runway forcing vertical scrollbar.</p></div></section>
  </main>
</body>
</html>`;

    const aboutHtml = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>About</title></head>
<body style="margin:0;font-family:system-ui,sans-serif;">
  <header style="padding:14px 24px;"><a id="back-home" href="/">Home</a></header>
  <main><section id="about-sec" style="padding:40px 24px;"><h1 id="about-h1">About our studio</h1><p id="about-copy">Editable client copy target on about route.</p></section></main>
</body>
</html>`;

    // Defective page verifying <section class="bleed"> does NOT blind section-overflow recall AND overflow-x: clip catches clipped <button> text!
    const bleedDefectsHtml = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Bleed Defects Page</title>
  <style>
    * { box-sizing: border-box; }
    html, body { margin: 0; padding: 0; overflow-x: clip; font-family: system-ui, sans-serif; }
    .bleed { inline-size: 100vw; max-inline-size: none; margin-inline: calc(50% - 50vw); padding: 32px 24px; }
    .rogue-wide-bar { width: 1920px; height: 48px; background: #ef4444; }
    .clipped-btn { display: block; width: 64px; overflow-x: clip; white-space: nowrap; padding: 8px; border: 1px solid #18181b; background: #fff; font: 600 14px/1.2 system-ui, sans-serif; }
  </style>
</head>
<body>
  <main>
    <section class="bleed" id="defective-bleed-sec">
      <h1>Bleed section with genuine defects</h1>
      <div id="rogue-wide-child" class="rogue-wide-bar"></div>
      <button type="button" id="clipped-cta-btn" class="clipped-btn">Download full technical specification</button>
    </section>
  </main>
</body>
</html>`;

    writeFileSync(path.join(dir, 'index.html'), bleedCleanHtml);
    writeFileSync(path.join(dir, 'about.html'), aboutHtml);
    writeFileSync(path.join(dir, 'defects.html'), bleedDefectsHtml);

    const server = createReviewServer({ dir, port: 0, store: storePath, projectRoot: dir, noCapture: true });
    let browser;
    try {
      await new Promise((resolve) => server.on('listening', resolve));
      const base = `http://127.0.0.1:${server.address().port}`;
      browser = await chromium.launch({ headless: true });
      const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
      const pageErrors = [];
      const badResponses = [];
      page.on('pageerror', (e) => pageErrors.push(String(e)));
      page.on('response', (res) => {
        if (res.status() >= 400 && !res.url().includes('favicon')) badResponses.push(`${res.status()} ${res.url()}`);
      });

      // Part 1: Live Checks on / (clean .bleed + overflow-x: clip) -> Checks OK (0 false positives) across BOTH 1440px and 390px panes!
      await page.goto(`${base}/__review/shell?path=/&dual=1`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => /Checked 2 pane\(s\)/.test(document.getElementById('diag-meta')?.textContent || ''), { timeout: 10000 });
      await settleLayoutFrames(page);
      await page.evaluate(async () => {
        const frames = [document.getElementById('dual-frame-desktop'), document.getElementById('dual-frame-phone')];
        await Promise.all(frames.map((f) => new Promise((resolve) => {
          const onMsg = (ev) => {
            if (ev.source === f.contentWindow && ev.data?.type === 'baseline-review:diagnostics') {
              window.removeEventListener('message', onMsg);
              resolve();
            }
          };
          window.addEventListener('message', onMsg);
          f.contentWindow.postMessage({ type: 'baseline-review:cmd', action: 'run-diagnostics' }, window.location.origin);
        })));
      });
      const cleanStatus = await page.evaluate(() => ({
        level: document.getElementById('diag-btn')?.dataset.level,
        text: document.getElementById('diag-btn')?.textContent?.trim(),
        items: document.querySelectorAll('#diag-list .diag-item').length,
      }));
      assert.deepEqual(cleanStatus, { level: 'ok', text: 'Checks OK', items: 0 }, '.bleed and intentional overflow-x: clip must produce 0 false positives');

      // Part 2: Live Checks on /defects.html -> catches rogue overflow inside <section class="bleed"> AND clipped <button> text!
      await page.goto(`${base}/__review/shell?path=/defects.html&dual=1`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => document.getElementById('diag-btn')?.dataset.level === 'error', { timeout: 10000 });
      await page.click('#diag-btn');
      await page.waitForSelector('#diag-pop:not([hidden])');
      const defectCodes = await page.evaluate(() => Array.from(document.querySelectorAll('#diag-list .diag-item')).map((li) => ({
        code: li.dataset.code || '',
        selector: li.dataset.selector || '',
      })));
      assert.ok(defectCodes.some((d) => d.code === 'overflow' && d.selector.includes('rogue-wide-child')), `Expected section overflow inside .bleed to be caught, got ${JSON.stringify(defectCodes)}`);
      assert.ok(defectCodes.some((d) => d.code === 'clipped-text' && d.selector.includes('clipped-cta-btn')), `Expected clipped <button> text inside overflow-x: clip to be caught, got ${JSON.stringify(defectCodes)}`);

      // Part 3: Client Review Mode (?mode=client) Dual route sync, Site view teardown, FR toggle, and protocol firewall
      await page.goto(`${base}/__review/shell?mode=client&path=/&dual=1`, { waitUntil: 'load' });
      await page.waitForFunction(() => Boolean(
        document.getElementById('dual-frame-desktop')?.contentDocument?.getElementById('home-h1')
        && document.getElementById('dual-frame-phone')?.contentDocument?.getElementById('home-h1')
      ));

      // Click in-iframe link in Desktop pane -> Phone pane must auto-sync to /about.html!
      await page.frameLocator('#dual-frame-desktop').locator('#client-about-link').click();
      await page.waitForFunction(() => Boolean(
        document.getElementById('dual-frame-desktop')?.contentDocument?.getElementById('about-h1')
        && document.getElementById('dual-frame-phone')?.contentDocument?.getElementById('about-h1')
      ), { timeout: 10000 });
      assert.equal(await page.locator('#route-label').textContent(), '/about.html');

      // Switch to Site view and back to Page view -> 0 leaked #site-grid iframes
      await page.click('#view-site-btn');
      await page.waitForSelector('#site-grid .site-card iframe');
      await page.click('#view-page-btn');
      await page.waitForSelector('#dual-stage:not([hidden])');
      assert.equal(await page.locator('#site-grid iframe').count(), 0, 'Client Mode must unload #site-grid iframes on returning to Page view');

      // Toggle French UI and prove designer postMessage commands are blocked by the Overlay protocol firewall in Client Mode
      await page.click('#lang-fr-btn');
      assert.equal(await page.locator('html').getAttribute('lang'), 'fr');
      const firewallCheck = await page.evaluate(async () => {
        const dWin = document.getElementById('dual-frame-desktop').contentWindow;
        const dDoc = document.getElementById('dual-frame-desktop').contentDocument;
        dWin.postMessage({
          type: 'baseline-review:cmd',
          action: 'apply-mood',
          mood: { colors: { '--color-page': '#ff0000' } },
        }, window.location.origin);
        await new Promise((r) => setTimeout(r, 60));
        return {
          hasMoodStyle: Boolean(dDoc.getElementById('__br-mood')),
          rejections: dWin.__brProtocolRejections || [],
        };
      });
      assert.equal(firewallCheck.hasMoodStyle, false, 'Client Mode overlay must block designer apply-mood commands');
      assert.equal(firewallCheck.rejections.length, 1);
      assert.equal(firewallCheck.rejections[0].reason, 'forbidden-client-action:apply-mood');

      // Client can still submit legitimate feedback cleanly
      await page.fill('#client-name', 'Claire');
      await page.click('#client-approve-btn');
      await page.click('#send-submit');
      await page.waitForSelector('#client-sent-banner:not([hidden])');
      const saved = readStore(storePath);
      assert.equal(saved.direction, 'approve');

      assert.deepEqual(badResponses, []);
      assert.deepEqual(pageErrors, []);
    } finally {
      await browser?.close();
      server.closeAllConnections?.();
      server.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test('Chromium E2E: rapid Dual-pane <ClientRouter /> swaps with persistId ShaderSurface + PageCurtain + active Tune + mid-transition Reduced Motion + Harness outline isolation', async () => {
    const { chromium } = await import('@playwright/test');
    const ts = (await import('typescript')).default;
    const { setupImpression } = await import('../scripts/setup-impression.mjs');
    const dir = mkdtempSync(path.join(os.tmpdir(), 'br-client-router-e2e-'));
    const storePath = path.join(dir, 'review-comments.json');
    const scaffoldDir = mkdtempSync(path.join(os.tmpdir(), 'br-curtain-scaffold-'));
    setupImpression({ target: scaffoldDir, transitions: true, apply: true });
    const curtainAstro = readFileSync(path.join(scaffoldDir, 'src', 'components', 'PageCurtain.astro'), 'utf8');
    rmSync(scaffoldDir, { recursive: true, force: true });
    const curtainScriptRaw = /<script>([\s\S]*?)<\/script>/.exec(curtainAstro)?.[1] ?? '';
    const curtainJs = ts
      .transpileModule(curtainScriptRaw, {
        compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
      })
      .outputText;
    const shaderJs = ts
      .transpileModule(readFileSync(path.join(ROOT, 'src', 'lib', 'shader-surface.ts'), 'utf8'), {
        compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
      })
      .outputText.replace(/export\s*\{[^}]*\};?/g, '').replace(/export\s+/g, '');

    writeFileSync(path.join(dir, 'PRODUCT.md'), [
      '# Studio Brief',
      '## Lead Message',
      '- Architectural light instruments for public rooms (approved)',
      '## Assumptions',
      '- Confirmed brass hardware tolerance',
    ].join('\n'));

    const buildClientRouterRoute = (routePath, headingId, headingText) => `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${headingText}</title>
  <style data-route-head="${routePath}">
    :root {
      --color-page: #0c0e14;
      --color-surface: #161a24;
      --color-text: #f4f6fa;
      --color-action: #58a6ff;
      --shader-intensity: 1;
      --motion-scrub: 1;
    }
    body { margin: 0; background: var(--color-page); color: var(--color-text); font-family: system-ui, sans-serif; }
    main { padding: 32px; }
    section { min-height: 2200px; }
    .page-curtain { position: fixed; inset: 0; z-index: 9999; pointer-events: none; background: #f4f6fa; opacity: 0; transform: scaleY(0); }
    html[data-baseline-reduced-motion="true"] .page-curtain { display: none !important; }
    .shader-host { position: relative; width: 320px; height: 180px; }
    .shader-host canvas { width: 100%; height: 100%; display: block; }
  </style>
</head>
<body>
  <div class="page-curtain" data-page-curtain data-mode="curtain" data-duration="0.46" data-state="idle" aria-hidden="true"></div>
  <header style="padding:16px 32px;display:flex;gap:16px;">
    <a id="nav-home" href="/">Home</a>
    <a id="nav-about" href="/about.html">About</a>
    <a id="nav-contact" href="/contact.html">Contact</a>
  </header>
  <main>
    <section id="stage">
      <h1 id="${headingId}">${headingText}</h1>
      <div id="persist-shader" class="shader-host" data-shader-surface data-shader-preset="caustics" data-shader-persist="true">
        <canvas data-astro-transition-persist="hero-shader"></canvas>
      </div>
    </section>
  </main>
  <script id="review-tuner" type="application/json">${JSON.stringify([
    { targetSelector: ':root', property: '--shader-intensity', label: 'Shader intensity', min: 0, max: 3, step: 0.1, unit: '' },
    { targetSelector: ':root', property: '--motion-scrub', label: 'Motion scrub', min: 0, max: 3, step: 0.1, unit: '' },
  ])}</script>
  <script type="module">
    ${curtainJs}
    ${shaderJs}
    const mountPersisted = () => {
      const host = document.getElementById('persist-shader');
      if (host) mountShaderSurface(host, { preset: 'caustics', persist: true });
    };
    mountPersisted();
    if (!window.__clientRouterSimBound) {
      window.__clientRouterSimBound = true;
      window.__clientRouterNavigate = async (targetPath, { holdMs = 0 } = {}) => {
        const html = await (await fetch(targetPath)).text();
        const nextDoc = new DOMParser().parseFromString(html, 'text/html');
        const prepEv = new Event('astro:before-preparation', { cancelable: true });
        prepEv.loader = async () => {
          if (holdMs > 0) await new Promise((r) => setTimeout(r, holdMs));
        };
        document.dispatchEvent(prepEv);
        await prepEv.loader();

        const swapEv = new Event('astro:before-swap');
        swapEv.newDocument = nextDoc;
        document.dispatchEvent(swapEv);

        // Simulate Astro swapRootAttributes + swapHeadElements + transition:persistswapBody
        for (const attr of Array.from(document.documentElement.attributes)) {
          document.documentElement.removeAttribute(attr.name);
        }
        for (const attr of Array.from(nextDoc.documentElement.attributes)) {
          document.documentElement.setAttribute(attr.name, attr.value);
        }
        for (const headChild of Array.from(document.head.querySelectorAll('style'))) {
          headChild.remove();
        }
        for (const nextStyle of Array.from(nextDoc.head.querySelectorAll('style'))) {
          document.head.appendChild(nextStyle.cloneNode(true));
        }

        const persistedCurtain = document.querySelector('[data-page-curtain]');
        const persistedCanvas = document.querySelector('canvas[data-astro-transition-persist="hero-shader"]');
        document.body.innerHTML = nextDoc.body.innerHTML;
        if (persistedCurtain) {
          const freshCurtain = document.querySelector('[data-page-curtain]');
          if (freshCurtain) freshCurtain.replaceWith(persistedCurtain);
        }
        if (persistedCanvas) {
          const freshCanvas = document.querySelector('canvas[data-astro-transition-persist="hero-shader"]');
          if (freshCanvas) freshCanvas.replaceWith(persistedCanvas);
        }
        history.pushState({}, '', targetPath);
        document.dispatchEvent(new Event('astro:after-swap'));
        mountPersisted();
        document.dispatchEvent(new Event('astro:page-load'));
      };
    }
  </script>
</body>
</html>`;

    writeFileSync(path.join(dir, 'index.html'), buildClientRouterRoute('/', 'h1-home', 'Home Kinetic Monument'));
    writeFileSync(path.join(dir, 'about.html'), buildClientRouterRoute('/about.html', 'h1-about', 'About Optical Bench'));
    writeFileSync(path.join(dir, 'contact.html'), buildClientRouterRoute('/contact.html', 'h1-contact', 'Contact Foundry Desk'));

    const server = createReviewServer({ dir, port: 0, store: storePath, projectRoot: dir, noCapture: true });
    let browser;
    try {
      await new Promise((resolve) => server.on('listening', resolve));
      const base = `http://127.0.0.1:${server.address().port}`;
      browser = await chromium.launch({ headless: true });
      const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
      const pageErrors = [];
      const badResponses = [];
      page.on('pageerror', (e) => pageErrors.push(String(e)));
      page.on('response', (res) => {
        if (res.status() >= 400 && !res.url().includes('favicon')) badResponses.push(`${res.status()} ${res.url()}`);
      });

      await page.goto(`${base}/__review/shell?path=/&dual=1`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => Boolean(
        document.getElementById('dual-frame-desktop')?.contentDocument?.getElementById('h1-home')
        && document.getElementById('dual-frame-phone')?.contentDocument?.getElementById('h1-home')
      ));

      // Tag persisted WebGL canvas identity on Desktop before ClientRouter swaps
      await page.evaluate(() => {
        const dDoc = document.getElementById('dual-frame-desktop').contentDocument;
        const c = dDoc.querySelector('canvas[data-astro-transition-persist="hero-shader"]');
        c.__e2ePersistTag = 'persisted-hero-gl';
      });

      // Open Tune panel and set :root Tune --shader-intensity = 2.4
      await page.click('#tune-toggle');
      await page.waitForSelector('#tune-root-wrap input[aria-label="Shader intensity"]');
      await page.evaluate(() => {
        const slider = document.querySelector('#tune-root-wrap input[aria-label="Shader intensity"]');
        slider.value = '2.4';
        slider.dispatchEvent(new Event('input', { bubbles: true }));
      });
      await page.waitForFunction(() => (
        document.getElementById('dual-frame-desktop')?.contentDocument?.documentElement?.style?.getPropertyValue('--shader-intensity')?.trim() === '2.4'
      ));

      // Rapid back-and-forth <ClientRouter /> swaps in Desktop pane (/ -> /about.html -> / -> /contact.html)
      // BEFORE Phone pane can settle, then start a held swap to /about.html and toggle Inspect -> Reduced motion mid-curtain!
      await page.evaluate(async () => {
        const dWin = document.getElementById('dual-frame-desktop').contentWindow;
        await dWin.__clientRouterNavigate('/about.html');
        await dWin.__clientRouterNavigate('/');
        await dWin.__clientRouterNavigate('/contact.html');
        const midNav = dWin.__clientRouterNavigate('/about.html', { holdMs: 140 });
        await new Promise((r) => setTimeout(r, 45));
        // Toggle Inspect -> Reduced motion mid-PageCurtain covering transition!
        document.querySelector('[data-cmd="reduced-motion"]').click();
        await midNav;
      });

      // Both Dual panes, #route-label, and URL ?path= MUST converge on /about.html with 0 desync!
      await page.waitForFunction(() => {
        const dDoc = document.getElementById('dual-frame-desktop')?.contentDocument;
        const pDoc = document.getElementById('dual-frame-phone')?.contentDocument;
        const pOverlay = pDoc?.querySelector('baseline-review-overlay');
        return Boolean(
          dDoc?.getElementById('h1-about')
          && pDoc?.getElementById('h1-about')
          && pOverlay?._shellHosted === true
          && document.getElementById('route-label')?.textContent === '/about.html'
        );
      }, { timeout: 10000 });
      await settleLayoutFrames(page);

      const postSwapState = await page.evaluate(() => {
        const dWin = document.getElementById('dual-frame-desktop').contentWindow;
        const dDoc = document.getElementById('dual-frame-desktop').contentDocument;
        const pWin = document.getElementById('dual-frame-phone').contentWindow;
        const pDoc = document.getElementById('dual-frame-phone').contentDocument;
        const canvas = dDoc.querySelector('canvas[data-astro-transition-persist="hero-shader"]');
        const curtain = dDoc.querySelector('[data-page-curtain]');
        return {
          urlPath: new URL(window.location.href).searchParams.get('path'),
          deskShaderIntensity: dDoc.documentElement.style.getPropertyValue('--shader-intensity').trim(),
          phoneShaderIntensity: pDoc.documentElement.style.getPropertyValue('--shader-intensity').trim(),
          deskReducedAttr: dDoc.documentElement.dataset.baselineReducedMotion || '',
          deskReducedStyle: Boolean(dDoc.getElementById('__br-reduced-motion')?.isConnected),
          phoneReducedAttr: pDoc.documentElement.dataset.baselineReducedMotion || '',
          curtainState: curtain?.dataset?.state || '',
          curtainDisplay: curtain ? dWin.getComputedStyle(curtain).display : '',
          persistedTag: canvas?.__e2ePersistTag || '',
          shaderReady: dDoc.getElementById('persist-shader')?.dataset?.shaderReady || '',
          shellRejections: window.__brProtocolRejections || [],
          deskRejections: dWin.__brProtocolRejections || [],
          phoneRejections: pWin.__brProtocolRejections || [],
        };
      });

      assert.equal(postSwapState.urlPath, '/about.html', 'Shell URL ?path= must settle on final rapid ClientRouter route');
      assert.equal(postSwapState.deskShaderIntensity, '2.4', 'Desktop :root Tune --shader-intensity must survive ClientRouter root swap');
      assert.equal(postSwapState.phoneShaderIntensity, '2.4', 'Phone :root Tune --shader-intensity must replay onto synced peer route');
      assert.equal(postSwapState.deskReducedAttr, 'true', 'Desktop data-baseline-reduced-motion must survive ClientRouter swap');
      assert.equal(postSwapState.deskReducedStyle, true, 'Desktop #__br-reduced-motion stylesheet must re-attach after ClientRouter head swap');
      assert.equal(postSwapState.phoneReducedAttr, 'true', 'Phone must inherit active reduced-motion toggle across route sync');
      assert.equal(postSwapState.curtainState, 'idle', 'PageCurtain must abort and reset to idle when reduced-motion engages mid-transition');
      assert.equal(postSwapState.curtainDisplay, 'none', 'PageCurtain must hide under html[data-baseline-reduced-motion="true"]');
      assert.equal(postSwapState.persistedTag, 'persisted-hero-gl', 'persistId ShaderSurface must retain persisted canvas across ClientRouter swaps');
      assert.equal(postSwapState.shaderReady, 'true');
      assert.deepEqual(postSwapState.shellRejections, []);
      assert.deepEqual(postSwapState.deskRejections, []);
      assert.deepEqual(postSwapState.phoneRejections, []);

      // Open Site view (mounting /, /about.html, /contact.html cards) and Harness tab:
      // background Site cards must NOT clobber active route's Heading & Claim Spine (/about.html -> "About Optical Bench")!
      await page.click('#tune-close');
      await page.click('#tab-harness');
      await page.waitForFunction(() => (document.getElementById('harness-content')?.textContent || '').includes('About Optical Bench'));
      await page.click('#view-site-btn');
      await page.waitForSelector('#site-grid .site-card iframe');
      await settleLayoutFrames(page);
      const harnessAfterSiteCards = (await page.locator('#harness-content').textContent()) || '';
      assert.match(harnessAfterSiteCards, /About Optical Bench/, 'Harness Heading & Claim Spine must preserve active route outline while Site cards load');
      assert.doesNotMatch(harnessAfterSiteCards, /Contact Foundry Desk/, 'Background Site view cards must not clobber active route outline');
      await page.click('#view-page-btn');
      assert.equal(await page.locator('#site-grid iframe').count(), 0);
      await page.waitForSelector('#motion-scrubber', { state: 'visible' });
      await page.click('#scrubber-play-btn');
      assert.equal(
        await page.locator('#scrubber-play-btn').getAttribute('aria-pressed'),
        'true',
        'Returning from Site view must not poison scrubberMaxScrollY from hidden 0x0 stage iframes',
      );
      await page.click('#scrubber-play-btn');
      assert.equal(await page.locator('#scrubber-play-btn').getAttribute('aria-pressed'), 'false');

      // Pause motion -> ClientRouter swap -> Unpause motion must leave ZERO orphaned <style data-baseline-review-pause> tags!
      await page.evaluate(async () => {
        document.querySelector('[data-cmd="pause-motion"]')?.click();
        await new Promise((r) => setTimeout(r, 60));
        const dWin = document.getElementById('dual-frame-desktop').contentWindow;
        await dWin.__clientRouterNavigate('/');
        await new Promise((r) => setTimeout(r, 80));
      });
      const pauseStylesWhilePaused = await page.evaluate(() => (
        document.getElementById('dual-frame-desktop')?.contentDocument?.querySelectorAll('style[data-baseline-review-pause]').length ?? -1
      ));
      assert.equal(pauseStylesWhilePaused, 1, 'Paused ClientRouter swap must adopt existing pause stylesheet instead of duplicating it');
      await page.evaluate(async () => {
        document.querySelector('[data-cmd="pause-motion"]')?.click();
        await new Promise((r) => setTimeout(r, 60));
      });
      const pauseStylesAfterUnpause = await page.evaluate(() => (
        document.getElementById('dual-frame-desktop')?.contentDocument?.querySelectorAll('style[data-baseline-review-pause]').length ?? -1
      ));
      assert.equal(pauseStylesAfterUnpause, 0, 'Unpausing after ClientRouter swap must remove all data-baseline-review-pause stylesheets');

      // Overflow inside a GSAP .pin-spacer > section must be counted once (never double-counted via main > div)
      const pinSpacerIssues = await page.evaluate(async () => {
        const dDoc = document.getElementById('dual-frame-desktop').contentDocument;
        const overlay = dDoc.querySelector('baseline-review-overlay');
        const main = dDoc.querySelector('main');
        const prevHtmlOverflow = dDoc.documentElement.style.overflowX;
        const prevBodyOverflow = dDoc.body.style.overflowX;
        dDoc.documentElement.style.overflowX = 'clip';
        dDoc.body.style.overflowX = 'clip';
        const spacer = dDoc.createElement('div');
        spacer.className = 'pin-spacer';
        spacer.style.overflow = 'visible';
        const sec = dDoc.createElement('section');
        sec.id = 'pinned-overflow-probe';
        const wide = dDoc.createElement('div');
        wide.id = 'pinned-overflow-child';
        wide.style.width = '2400px';
        wide.style.height = '40px';
        wide.textContent = 'Wide pinned track';
        sec.appendChild(wide);
        spacer.appendChild(sec);
        main.appendChild(spacer);
        const captured = await new Promise((resolve) => {
          const onMsg = (ev) => {
            if (ev.data?.type === 'baseline-review:diagnostics' && ev.data?.pane === 'desktop') {
              window.removeEventListener('message', onMsg);
              resolve(ev.data.issues || []);
            }
          };
          window.addEventListener('message', onMsg);
          overlay._runDiagnostics(true);
        });
        spacer.remove();
        dDoc.documentElement.style.overflowX = prevHtmlOverflow;
        dDoc.body.style.overflowX = prevBodyOverflow;
        return captured.filter((i) => i.code === 'overflow' && i.selector === '#pinned-overflow-child');
      });
      assert.equal(pinSpacerIssues.length, 1, `Pinned section overflow must be reported once, got ${JSON.stringify(pinSpacerIssues)}`);

      assert.deepEqual(badResponses, []);
      assert.deepEqual(pageErrors, []);
    } finally {
      await browser?.close();
      server.closeAllConnections?.();
      server.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });
}
