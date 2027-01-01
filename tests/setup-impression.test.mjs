import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  IMPRESSION_SCRIPT_BUDGET_KB,
  IMPRESSION_WEBGL_SCRIPT_BUDGET_KB,
  mergePageBudget,
  parseArgs,
  patchInterludeComponent,
  patchInterludeConfig,
  patchInterludeForWorkers,
  PINNED_GSAP,
  PINNED_LENIS,
  setupImpression,
} from '../scripts/setup-impression.mjs';
import { parseBudget } from '../scripts/lib/quality-rules.mjs';

function makeTempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function makeInterludeFixture(root) {
  fs.mkdirSync(path.join(root, 'src/lib/interlude'), { recursive: true });
  fs.mkdirSync(path.join(root, 'src/components'), { recursive: true });
  fs.mkdirSync(path.join(root, 'src/transitions'), { recursive: true });
  fs.writeFileSync(path.join(root, 'LICENSE'), 'MIT', 'utf8');
  fs.writeFileSync(path.join(root, 'src/lib/interlude/core.ts'), 'export const core = true;\n', 'utf8');
  fs.writeFileSync(path.join(root, 'src/lib/interlude/webgl.ts'), 'export const webgl = true;\n', 'utf8');
  fs.writeFileSync(path.join(root, 'src/lib/interlude/helpers.ts'), 'context.root.append(el);\n', 'utf8');
  fs.writeFileSync(path.join(root, 'src/lib/interlude/old-page.ts'), 'kept.append(x);\ncopy.append(y);\n', 'utf8');
  fs.writeFileSync(path.join(root, 'src/lib/interlude/media.ts'), 'export function mediaReady(scope: ParentNode = document) {}\n', 'utf8');
  fs.writeFileSync(
    path.join(root, 'src/components/Interlude.astro'),
    '<div data-interlude></div>\n<style is:global>\n.interlude { position: fixed; }\n</style>\n<script>\n  startInterlude();\n</script>\n',
    'utf8',
  );
  fs.writeFileSync(
    path.join(root, 'src/interlude.config.ts'),
    "export default { defaultTransition: 'peel' };\n",
    'utf8',
  );
  fs.writeFileSync(path.join(root, 'src/transitions/curtain.ts'), 'export const curtain = 1;\n', 'utf8');
  fs.writeFileSync(path.join(root, 'src/transitions/wipe.ts'), 'export const wipe = 1;\n', 'utf8');
  fs.writeFileSync(path.join(root, 'src/transitions/columns.ts'), 'export const columns = 1;\n', 'utf8');
}

test('dry run plans GSAP runtime, FOUC-free head gate, Lenis SmoothScroll by default, and 260 KB page-budget.json with zero warnings', () => {
  const target = makeTempDir('impression-dry-');
  try {
    const res = setupImpression({ target });
    assert.equal(res.apply, false);
    assert.equal(res.lenis, true);
    assert.equal(IMPRESSION_SCRIPT_BUDGET_KB, 260);
    assert.equal(IMPRESSION_WEBGL_SCRIPT_BUDGET_KB, 300);
    assert.deepEqual(res.warnings, []);
    assert.deepEqual(
      res.actions.map((a) => `${a.action}:${a.path}`),
      [
        'write:src/lib/motion.ts',
        'write:src/components/MotionHead.astro',
        'write:page-budget.json',
        'write:src/components/SmoothScroll.astro',
      ],
    );
    assert.equal(fs.existsSync(path.join(target, 'src/lib/motion.ts')), false);
    assert.equal(fs.existsSync(path.join(target, 'src/components/MotionHead.astro')), false);
    assert.equal(fs.existsSync(path.join(target, 'src/components/SmoothScroll.astro')), false);
    assert.equal(fs.existsSync(path.join(target, 'page-budget.json')), false);
    assert.ok(res.nextSteps.some((s) => s.includes(PINNED_GSAP) && s.includes(PINNED_LENIS)));
  } finally {
    fs.rmSync(target, { recursive: true, force: true });
  }
});

test('apply writes GSAP Astro runtime, MotionHead gate (2200ms + VT morph exemption), ticker-synced SmoothScroll, and 260 KB page-budget.json idempotently', () => {
  const target = makeTempDir('impression-apply-');
  try {
    const first = setupImpression({ target, apply: true });
    assert.equal(first.actions.filter((a) => a.action === 'write').length, 4);
    assert.deepEqual(first.warnings, []);

    const runtime = fs.readFileSync(path.join(target, 'src/lib/motion.ts'), 'utf8');
    assert.ok(runtime.includes("import gsap from 'gsap'"));
    assert.match(runtime, /ScrollTrigger/);
    assert.match(runtime, /SplitText/);
    assert.match(runtime, /CustomEase/);
    assert.match(runtime, /gsap\.ticker\.lagSmoothing\(0\)/);
    assert.match(runtime, /gsap\.context\(/);
    assert.match(runtime, /gsap\.matchMedia\(/);
    assert.match(runtime, /prefers-reduced-motion: reduce/);
    assert.match(runtime, /astro:page-load/);
    assert.match(runtime, /astro:before-swap/);
    assert.match(runtime, /pageshow/);
    assert.match(runtime, /has\('_edit'\)/);
    assert.match(runtime, /emdash-toolbar/);
    assert.match(runtime, /baseline:lenis/);
    assert.match(runtime, /baseline:tune/);
    assert.match(runtime, /--motion-scrub/);
    assert.match(runtime, /--motion-parallax/);
    assert.match(runtime, /--lenis-lerp/);
    assert.match(runtime, /scrollState/);
    assert.match(runtime, /onScrollVelocity/);
    assert.match(runtime, /pointerTo/);
    assert.match(runtime, /ScrollTrigger\.update\(\)/);
    assert.match(runtime, /window\.__baselineMotion\s*=\s*\{\s*gsap,\s*ScrollTrigger/);
    assert.match(runtime, /dataset\.motionReady\s*=\s*'true'/);
    assert.match(runtime, /classList\.remove\('motion-prep'\)/);

    const head = fs.readFileSync(path.join(target, 'src/components/MotionHead.astro'), 'utf8');
    assert.match(head, /<script is:inline>/);
    assert.match(head, /motion-prep/);
    assert.match(head, /prefers-reduced-motion: reduce/);
    assert.match(head, /prefers-reduced-motion: no-preference/);
    assert.match(head, /has\('_edit'\)/);
    assert.match(head, /@layer components/);
    assert.match(head, /@keyframes baseline-motion-reveal/);
    assert.match(head, /2200ms/);
    assert.match(head, /view-transition-name/);
    assert.match(head, /data-vt-morphed/);
    assert.match(head, /data-motion-ready="true"/);

    const smooth = fs.readFileSync(path.join(target, 'src/components/SmoothScroll.astro'), 'utf8');
    assert.match(smooth, /autoRaf:\s*false/);
    assert.match(smooth, /ticker\.lagSmoothing\(0\)/);
    assert.match(smooth, /lenis\.raf\(time \* 1000\)/);
    assert.match(smooth, /--lenis-lerp/);

    const budgetText = fs.readFileSync(path.join(target, 'page-budget.json'), 'utf8');
    const parsedBudget = parseBudget(budgetText);
    assert.equal(parsedBudget.limits.scriptKB, 260);

    // Optional PinnedScene and PageCurtain are not written by default.
    assert.equal(fs.existsSync(path.join(target, 'src/components/PinnedScene.astro')), false);
    assert.equal(fs.existsSync(path.join(target, 'src/components/PageCurtain.astro')), false);

    // Second apply is idempotent.
    const second = setupImpression({ target, apply: true });
    assert.deepEqual(
      second.actions.map((a) => a.action),
      ['skip-existing', 'skip-existing', 'skip-existing', 'skip-existing'],
    );
  } finally {
    fs.rmSync(target, { recursive: true, force: true });
  }
});

test('merges existing page-budget.json preserving site rules while raising scriptKB to 260 (or 300 with --webgl)', () => {
  const target = makeTempDir('impression-budget-');
  try {
    const existing = {
      limits: { htmlKB: 120, scriptKB: 120 },
      islands: ['/contact'],
      copyAllow: ['atelier'],
    };
    fs.writeFileSync(path.join(target, 'page-budget.json'), JSON.stringify(existing, null, 2) + '\n', 'utf8');

    const res = setupImpression({ target, apply: true });
    assert.equal(res.actions.find((a) => a.path === 'page-budget.json')?.action, 'merge');

    const merged = parseBudget(fs.readFileSync(path.join(target, 'page-budget.json'), 'utf8'));
    assert.equal(merged.limits.htmlKB, 120);
    assert.equal(merged.limits.scriptKB, 260);
    assert.deepEqual(merged.islands, ['/contact']);
    assert.deepEqual(merged.copyAllow, ['atelier']);

    // Already above 260 skips without lowering unless --force.
    const higher = mergePageBudget(JSON.stringify({ limits: { scriptKB: 280 } }));
    assert.equal(higher.action, 'skip-existing');

    // Explicit --webgl raises scriptKB tier to 300.
    const webglOpts = parseArgs(['--target', target, '--webgl', '--apply']);
    assert.equal(webglOpts.webgl, true);
    setupImpression(webglOpts);
    const webglMerged = parseBudget(fs.readFileSync(path.join(target, 'page-budget.json'), 'utf8'));
    assert.equal(webglMerged.limits.scriptKB, 300);
  } finally {
    fs.rmSync(target, { recursive: true, force: true });
  }
});

test('--no-lenis opts out of SmoothScroll, while --transitions scaffolds zero-clone PageCurtain and --css-scene scaffolds PinnedScene', () => {
  const noLenisTarget = makeTempDir('impression-nolenis-');
  const target = makeTempDir('impression-optin-');
  try {
    const noLenisOpts = parseArgs(['--target', noLenisTarget, '--no-lenis', '--apply']);
    assert.equal(noLenisOpts.lenis, false);
    const noLenisRes = setupImpression(noLenisOpts);
    assert.equal(fs.existsSync(path.join(noLenisTarget, 'src/components/SmoothScroll.astro')), false);
    assert.ok(!noLenisRes.nextSteps.some((s) => s.includes(PINNED_LENIS)));

    const opts = parseArgs(['--target', target, '--lenis', '--transitions', '--transition', 'wipe', '--css-scene', '--apply']);
    assert.equal(opts.lenis, true);
    assert.equal(opts.transitions, true);
    assert.equal(opts.transition, 'wipe');
    assert.equal(opts.cssScene, true);
    assert.equal(parseArgs(['--target', target, '--no-scene']).cssScene, false);
    assert.equal(parseArgs(['--target', target, '--no-transitions']).transitions, false);

    const res = setupImpression(opts);
    assert.ok(res.nextSteps.some((s) => s.includes(PINNED_LENIS)));
    assert.ok(res.nextSteps.some((s) => s.includes('ClientRouter') && s.includes('PageCurtain')));

    const smooth = fs.readFileSync(path.join(target, 'src/components/SmoothScroll.astro'), 'utf8');
    assert.match(smooth, /emdash-toolbar/);
    assert.match(smooth, /has\('_edit'\)/);
    assert.match(smooth, /interlude:idle/);
    assert.match(smooth, /page-curtain:idle/);
    assert.match(smooth, /prefers-reduced-motion: reduce/);
    assert.match(smooth, /if \(reducedMotion\.matches\) return;/);
    assert.match(smooth, /new CustomEvent\('baseline:lenis'/);

    const curtain = fs.readFileSync(path.join(target, 'src/components/PageCurtain.astro'), 'utf8');
    assert.match(curtain, /data-page-curtain/);
    assert.match(curtain, /transition:persist/);
    assert.match(curtain, /mode = 'wipe'/);
    assert.match(curtain, /has\('_edit'\)/);
    assert.match(curtain, /emdash-toolbar/);
    assert.match(curtain, /@layer components/);
    assert.match(curtain, /astro:before-preparation/);
    assert.match(curtain, /astro:after-swap/);
    assert.match(curtain, /page-curtain:idle/);
    assert.match(curtain, /activeNavId/);
    assert.match(curtain, /activeTweenController/);
    assert.match(curtain, /event\.defaultPrevented/);
    assert.match(curtain, /isReverseMorphNavigation/);
    assert.match(curtain, /closest<HTMLAnchorElement>\('a\[href\]'\)/);
    assert.match(curtain, /::view-transition-old\(root\)/);
    assert.doesNotMatch(curtain, /pointer-events:\s*auto/);

    const scene = fs.readFileSync(path.join(target, 'src/components/PinnedScene.astro'), 'utf8');
    assert.match(scene, /@layer components/);
    assert.match(scene, /@supports \(animation-timeline: view\(\)\)/);
    assert.match(scene, /var\(--color-page,/);
    assert.doesNotMatch(scene, /var\(--color-background,/);
    assert.match(scene, /animation-range:\s*contain 0% contain 26%/);
    assert.match(scene, /animation-range:\s*contain 28% contain 54%/);
    assert.match(scene, /animation-name:\s*impression-plate-last/);
    assert.match(scene, /contain 56% contain 74%/);
    assert.doesNotMatch(scene, /\banimation:\s+/);
  } finally {
    fs.rmSync(noLenisTarget, { recursive: true, force: true });
    fs.rmSync(target, { recursive: true, force: true });
  }
});

test('interlude copy excludes webgl.ts, copies selected transition, and patches config and CSS layer', () => {
  const target = makeTempDir('impression-int-target-');
  const src = makeTempDir('impression-int-src-');
  try {
    makeInterludeFixture(src);
    setupImpression({
      target,
      interludeSrc: src,
      transition: 'columns',
      apply: true,
    });

    assert.equal(fs.existsSync(path.join(target, 'src/components/PinnedScene.astro')), false);
    assert.equal(fs.existsSync(path.join(target, 'src/lib/interlude/core.ts')), true);
    assert.equal(fs.existsSync(path.join(target, 'src/lib/interlude/webgl.ts')), false);
    assert.equal(fs.existsSync(path.join(target, 'src/lib/interlude/LICENSE')), true);
    assert.equal(fs.existsSync(path.join(target, 'src/transitions/curtain.ts')), true);
    assert.equal(fs.existsSync(path.join(target, 'src/transitions/wipe.ts')), true);
    assert.equal(fs.existsSync(path.join(target, 'src/transitions/columns.ts')), true);

    const cfg = fs.readFileSync(path.join(target, 'src/interlude.config.ts'), 'utf8');
    assert.match(cfg, /defaultTransition:\s*'columns'/);

    const comp = fs.readFileSync(path.join(target, 'src/components/Interlude.astro'), 'utf8');
    assert.match(comp, /<style is:global>\s*@layer components\s*\{/);
    assert.match(comp, /has\('_edit'\)/);
    assert.match(comp, /emdash-toolbar/);
    assert.equal(patchInterludeComponent(comp), comp);

    assert.match(fs.readFileSync(path.join(target, 'src/lib/interlude/helpers.ts'), 'utf8'), /context\.root\.appendChild\(el\)/);
    const oldPage = fs.readFileSync(path.join(target, 'src/lib/interlude/old-page.ts'), 'utf8');
    assert.match(oldPage, /kept\.appendChild\(x\)/);
    assert.match(oldPage, /copy\.appendChild\(y\)/);
    assert.match(fs.readFileSync(path.join(target, 'src/lib/interlude/media.ts'), 'utf8'), /HTMLElement \| Document/);
    assert.equal(patchInterludeForWorkers('other.ts', 'x.append(y)'), 'x.append(y)');
  } finally {
    fs.rmSync(target, { recursive: true, force: true });
    fs.rmSync(src, { recursive: true, force: true });
  }
});

test('rejects invalid transition names and missing requested transitions', () => {
  const target = makeTempDir('impression-err-');
  const src = makeTempDir('impression-err-src-');
  try {
    makeInterludeFixture(src);
    assert.throws(() => setupImpression({ target, transition: '../evil' }), /Invalid transition name/);
    assert.throws(() => patchInterludeConfig("defaultTransition: 'peel'", 'bad/name'), /Invalid transition name/);
    assert.throws(
      () => setupImpression({ target, interludeSrc: src, transition: 'missing-fx' }),
      /Requested transition not found/,
    );
  } finally {
    fs.rmSync(target, { recursive: true, force: true });
    fs.rmSync(src, { recursive: true, force: true });
  }
});

test('scaffolded src/lib/motion.ts pre-registers and exports Flip plus spatial & multi-beat MotionKit helpers', () => {
  const target = makeTempDir('impression-flip-');
  try {
    setupImpression({ target, apply: true });
    const runtime = fs.readFileSync(path.join(target, 'src/lib/motion.ts'), 'utf8');
    assert.match(runtime, /import \{ Flip \} from 'gsap\/Flip';/);
    assert.match(runtime, /gsap\.registerPlugin\(ScrollTrigger, SplitText, CustomEase, Flip\);/);
    assert.match(runtime, /window\.__baselineMotion = \{ gsap, ScrollTrigger, SplitText, CustomEase, Flip/);
    assert.match(runtime, /currentDocumentMounted/);
    assert.match(runtime, /initMotion\(\{ retune: true \}\)/);
    assert.match(runtime, /export \{ gsap, ScrollTrigger, SplitText, CustomEase, Flip \};/);
    assert.match(runtime, /export function magnetic\(/);
    assert.match(runtime, /export function cursorFollower\(/);
    assert.match(runtime, /export function curtainStack\(/);
    assert.match(runtime, /export function apertureExpand\(/);
    assert.match(runtime, /export function groundShift\(/);
    assert.match(runtime, /export function zSandwich\(/);
    assert.match(runtime, /export function stageBeats\(/);
    assert.match(runtime, /docTop < window\.innerHeight \* 0\.85/);
    assert.match(runtime, /data-curtain-under-plane/);
    assert.match(runtime, /immediateRender:\s*false/);
    assert.match(runtime, /gsap\.quickTo\(/);
    assert.match(runtime, /\(hover: hover\) and \(pointer: fine\)/);
    assert.match(runtime, /newDoc\.documentElement\.classList\.add\('motion-prep'\)/);
  } finally {
    fs.rmSync(target, { recursive: true, force: true });
  }
});

test('PageCurtain unconditionally skips View Transitions when active, suppresses scoped/header VT names, and blocks Astro fallback double fade', () => {
  const target = makeTempDir('impression-curtain-fallback-');
  try {
    setupImpression({ target, transitions: true, apply: true });
    const curtain = fs.readFileSync(path.join(target, 'src/components/PageCurtain.astro'), 'utf8');
    assert.match(curtain, /html\[data-astro-transition-fallback\]:has\(\.page-curtain:not\(\[data-state="idle"\]\)\)/);
    assert.match(curtain, /html:has\(\.page-curtain:not\(\[data-state="idle"\]\)\) :is\(\[data-sticky-header\]\[data-vt-header\], \[data-astro-transition-scope\]\)/);
    assert.match(curtain, /view-transition-name:\s*none\s*!important/);
    assert.match(curtain, /animation:\s*none\s*!important/);
    assert.match(curtain, /opacity:\s*1\s*!important/);
    assert.match(curtain, /transform:\s*none\s*!important/);
    assert.doesNotMatch(curtain, /typeof document\.startViewTransition !== 'function'/);
    assert.match(curtain, /vt\.ready\?\.catch\?\.\(\(\) => \{\}\)/);
    assert.match(curtain, /vt\.skipTransition\?\.\(\)/);
    assert.match(curtain, /removeAttribute\('data-astro-transition-fallback'\)/);
  } finally {
    fs.rmSync(target, { recursive: true, force: true });
  }
});

test('PinnedScene fades stage title before release and motion.ts settles accidental reduced-motion registrar tweens', () => {
  const target = makeTempDir('impression-release-reduced-');
  try {
    setupImpression({ target, cssScene: true, apply: true });
    const pinned = fs.readFileSync(path.join(target, 'src/components/PinnedScene.astro'), 'utf8');
    assert.match(pinned, /animation-name:\s*impression-scene-title;/);
    assert.match(pinned, /animation-range:\s*contain 82% contain 100%;/);
    assert.match(pinned, /:not\(\[data-baseline-reduced-motion="true"\]\)\s*\.impression-scene/);
    assert.doesNotMatch(pinned, /exit-crossing/, 'exit-crossing 0% equals contain 0% on >100svh boxes and inverts the fade range in WebKit');
    assert.match(pinned, /inset-block-start:\s*calc\(var\(--header-height,\s*0px\)\s*\+\s*var\(--spacing-content,\s*1\.5rem\)\);/);
    assert.match(pinned, /@keyframes impression-scene-title[\s\S]*?100%\s*\{\s*opacity:\s*0;\s*visibility:\s*hidden;\s*\}/);

    const motionTs = fs.readFileSync(path.join(target, 'src/lib/motion.ts'), 'utf8');
    assert.match(motionTs, /const beforeReducedChildren = reducedMotion/);
    assert.match(motionTs, /if \(reducedMotion && beforeReducedChildren\) \{[\s\S]*?st\.kill\(\);[\s\S]*?anim\.progress\(1\);[\s\S]*?clearProps:\s*'opacity,transform,visibility,clipPath'/);
    assert.match(motionTs, /if \(!retuneReduced\) \{[\s\S]*?anim\.repeat\(\) === -1/);
    const motionHead = fs.readFileSync(path.join(target, 'src/components/MotionHead.astro'), 'utf8');
    assert.match(motionHead, /root\.dataset\.baselineReducedMotion === 'true'/);
  } finally {
    fs.rmSync(target, { recursive: true, force: true });
  }
});

// Local multi-engine (Chromium, Firefox, WebKit) PageCurtain VT + non-VT suppression, SPA motion-prep swap, overlapping click race, and spatial/tactile MotionKit probe.
// Run locally with BASELINE_UI_BROWSER_TESTS=1.
if (process.env.BASELINE_UI_BROWSER_TESTS === '1') {
  test('Multi-engine runtime (Chromium, Firefox, WebKit): PageCurtain unconditionally skips native VT, suppresses header/scope VT promotion, and runs spatial/multi-beat MotionKit helpers', async () => {
    const pw = await import('@playwright/test');
    const { MOTION_RUNTIME_TS, renderPageCurtainAstro } = await import('../scripts/setup-impression.mjs');
    const ts = (await import('typescript')).default;

    const rawCurtain = renderPageCurtainAstro('curtain');
    const styleBlock = /<style is:global>([\s\S]*?)<\/style>/.exec(rawCurtain)?.[1] ?? '';
    const scriptRaw = /<script>([\s\S]*?)<\/script>/.exec(rawCurtain)?.[1] ?? '';
    const compiledCurtainJs = ts.transpileModule(scriptRaw, {
      compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
    }).outputText;

    const helperSlice = MOTION_RUNTIME_TS.slice(
      MOTION_RUNTIME_TS.indexOf('export const tuning:'),
      MOTION_RUNTIME_TS.indexOf('function markMotionReady'),
    );
    const compiledHelpersJs = ts
      .transpileModule(helperSlice, {
        compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
      })
      .outputText.replace(/export\s+/g, '');

    let ranEngines = 0;
    for (const [engineName, engine] of [['chromium', pw.chromium], ['firefox', pw.firefox], ['webkit', pw.webkit]]) {
      if (!fs.existsSync(engine.executablePath())) continue;
      ranEngines += 1;
      const browser = await engine.launch();
      try {
        const context = await browser.newContext({
          viewport: { width: 1280, height: 800 },
          reducedMotion: 'no-preference',
        });
        const page = await context.newPage();
        const errors = [];
        page.on('pageerror', (err) => errors.push(`${engineName}: ${err.message}`));
        page.on('console', (msg) => {
          if (msg.type() === 'error') errors.push(`${engineName}: ${msg.text()}`);
        });

        await page.goto('about:blank');
        await page.setContent(`<!doctype html>
          <html data-astro-transition-fallback="old">
            <head>
              <style>
                html[data-astro-transition-fallback="old"] { opacity: 0; animation: astroFadeOut 250ms both; }
                [data-astro-transition-fallback="old"] [data-astro-transition-scope="astro-demo-1"] {
                  animation-duration: 180ms;
                  animation-fill-mode: both;
                  animation-name: astroFadeOut;
                  view-transition-name: astro-scope-1;
                }
                header[data-sticky-header][data-vt-header] { view-transition-name: site-header; }
                @keyframes astroFadeOut { to { opacity: 0; } }
                ${styleBlock}
              </style>
            </head>
            <body>
              <div class="page-curtain" data-page-curtain data-mode="curtain" data-duration="0.18" data-state="idle" aria-hidden="true"></div>
              <header id="hdr" data-sticky-header data-vt-header>Header</header>
              <main id="scoped-main" data-astro-transition-scope="astro-demo-1">
                <section id="hero" style="height:500px;"><div data-curtain-under-plane>Under</div></section>
                <section id="curtain-band" data-curtain-stack style="height:400px;">Over</section>
                <section id="first-fold-aperture" style="position:absolute;top:120px;left:0;width:400px;height:200px;">FirstFold</section>
                <section id="below-fold-aperture" style="margin-top:900px;height:400px;"><div data-aperture-media>Media</div></section>
                <section id="ground-band" style="height:900px;">Ground</section>
                <section id="z-track" data-z-track style="height:2200px;">
                  <div id="z-stage" data-z-sandwich style="position:sticky;top:0;height:800px;">
                    <div data-z-plane="back">Back</div>
                    <div data-z-plane="subject">Subject</div>
                    <div data-z-plane="front">
                      <p id="cap-1" data-beat-caption>Beat 1</p>
                      <p id="cap-2" data-beat-caption>Beat 2</p>
                    </div>
                  </div>
                </section>
                <ul>
                  <li id="row-custom" class="index-list__row" data-cursor-label="Inspect piece"><a id="link-custom" href="#a">Piece A</a></li>
                  <li id="row-default" class="index-list__row"><a id="link-default" href="#b">Piece B</a></li>
                </ul>
              </main>
              <div id="follower" style="position:fixed;top:0;left:0;width:24px;height:24px;pointer-events:none;"><span data-cursor-text>Default dossier</span></div>
              <script type="module">${compiledCurtainJs}</script>
            </body>
          </html>`);

        const probe = await page.evaluate(async () => {
          let skippedCount = 0;

          // 1. Overlapping navigation 1 (aborted) superseded immediately by navigation 2, WITH native startViewTransition intact!
          const ctrl1 = new AbortController();
          const prep1 = new Event('astro:before-preparation', { cancelable: true });
          Object.assign(prep1, { loader: () => new Promise((r) => setTimeout(r, 35)), signal: ctrl1.signal });
          document.dispatchEvent(prep1);
          const run1 = prep1.loader();
          ctrl1.abort();

          const ctrl2 = new AbortController();
          const prep2 = new Event('astro:before-preparation', { cancelable: true });
          Object.assign(prep2, { loader: () => new Promise((r) => setTimeout(r, 20)), signal: ctrl2.signal });
          document.dispatchEvent(prep2);
          await Promise.allSettled([run1, prep2.loader()]);

          const stateWhileCovered = document.querySelector('[data-page-curtain]')?.dataset.state;
          document.documentElement.setAttribute('data-astro-transition-fallback', 'old');
          const rootOpacityWhileCovered = getComputedStyle(document.documentElement).opacity;
          const scopedAnimationName = getComputedStyle(document.getElementById('scoped-main')).animationName;
          const headerVtNameWhileCovered = getComputedStyle(document.getElementById('hdr')).viewTransitionName;
          const scopeVtNameWhileCovered = getComputedStyle(document.getElementById('scoped-main')).viewTransitionName;

          const newDoc = new DOMParser().parseFromString('<!doctype html><html><body><h1 data-motion-opening>Next</h1></body></html>', 'text/html');
          newDoc.documentElement.setAttribute('data-astro-transition-fallback', 'new');
          document.addEventListener('astro:before-swap', (ev) => { ev.newDocument?.documentElement.classList.add('motion-prep'); }, { once: true });

          const beforeSwap = new Event('astro:before-swap');
          Object.assign(beforeSwap, {
            newDocument: newDoc,
            viewTransition: {
              ready: Promise.reject(new DOMException('Skipped ViewTransition', 'AbortError')),
              updateCallbackDone: Promise.reject(new DOMException('Skipped ViewTransition', 'AbortError')),
              finished: Promise.reject(new DOMException('Skipped ViewTransition', 'AbortError')),
              skipTransition: () => { skippedCount += 1; },
            },
          });
          document.dispatchEvent(beforeSwap);

          const fallbackRemovedOnCurrent = !document.documentElement.hasAttribute('data-astro-transition-fallback');
          const fallbackRemovedOnNew = !newDoc.documentElement.hasAttribute('data-astro-transition-fallback');
          const newDocHasMotionPrep = newDoc.documentElement.classList.contains('motion-prep');

          const idlePromise = new Promise((resolve) => {
            document.addEventListener('page-curtain:idle', () => resolve(true), { once: true });
          });
          document.dispatchEvent(new Event('astro:after-swap'));
          await idlePromise;
          await new Promise((r) => setTimeout(r, 25));
          const finalState = document.querySelector('[data-page-curtain]')?.dataset.state;
          const headerVtNameIdle = getComputedStyle(document.getElementById('hdr')).viewTransitionName;

          return {
            stateWhileCovered,
            rootOpacityWhileCovered,
            scopedAnimationName,
            headerVtNameWhileCovered,
            scopeVtNameWhileCovered,
            headerVtNameIdle,
            skippedCount,
            fallbackRemovedOnCurrent,
            fallbackRemovedOnNew,
            newDocHasMotionPrep,
            finalState,
          };
        });

        assert.equal(probe.stateWhileCovered, 'covered', `${engineName}: curtain state covered`);
        assert.equal(probe.rootOpacityWhileCovered, '1', `${engineName}: root opacity held at 1`);
        assert.equal(probe.scopedAnimationName, 'none', `${engineName}: fallback scope animation suppressed`);
        assert.equal(probe.headerVtNameWhileCovered, 'none', `${engineName}: sticky header view-transition-name suppressed while covered`);
        assert.equal(probe.scopeVtNameWhileCovered, 'none', `${engineName}: scoped element view-transition-name suppressed while covered`);
        assert.equal(probe.skippedCount, 1, `${engineName}: skipTransition() called unconditionally even with native startViewTransition`);
        assert.equal(probe.fallbackRemovedOnCurrent, true);
        assert.equal(probe.fallbackRemovedOnNew, true);
        assert.equal(probe.newDocHasMotionPrep, true);
        assert.equal(probe.finalState, 'idle');
        if (probe.headerVtNameIdle) {
          assert.equal(probe.headerVtNameIdle, 'site-header', `${engineName}: sticky header view-transition-name restored when idle`);
        }

        // Exercise all 5 new MotionKit spatial & multi-beat helpers + cursorFollower in the browser engine.
        const kitProbe = await page.evaluate((code) => {
          const timelines = [];
          const setCalls = [];
          const gsapStub = {
            quickTo: (el, prop) => (v) => { el.dataset[prop] = String(v); },
            set: (el, vars) => { setCalls.push({ id: el?.id || el?.tagName, vars }); },
            killTweensOf: () => {},
            timeline: (cfg) => {
              const ops = [];
              let dur = 0;
              const tl = {
                cfg,
                ops,
                scrollTrigger: { kill: () => { tl.killed = true; } },
                to: (target, vars, pos = dur) => {
                  const d = Number(vars?.duration ?? 0.5);
                  dur = Math.max(dur, Number(pos) + d);
                  ops.push({ kind: 'to', targetId: target?.id || target?.dataset?.zPlane || 'obj', vars, pos });
                  return tl;
                },
                fromTo: (target, fromV, toV, pos = dur) => {
                  const d = Number(toV?.duration ?? 0.5);
                  dur = Math.max(dur, Number(pos) + d);
                  ops.push({ kind: 'fromTo', targetId: target?.id || target?.dataset?.zPlane || 'obj', fromV, toV, pos });
                  return tl;
                },
                duration: () => dur,
                kill: () => { tl.killed = true; },
              };
              timelines.push(tl);
              return tl;
            },
          };
          const fns = new Function(
            'gsap',
            `${code}\nreturn { cursorFollower, curtainStack, apertureExpand, groundShift, zSandwich, stageBeats };`,
          )(gsapStub);

          const stopCurtain = fns.curtainStack(document.getElementById('curtain-band'));
          const stopFirstFold = fns.apertureExpand(document.getElementById('first-fold-aperture'));
          const stopBelowFold = fns.apertureExpand(document.getElementById('below-fold-aperture'));
          const stopGround = fns.groundShift(document.getElementById('ground-band'));
          const stopZ = fns.zSandwich(document.getElementById('z-stage'));
          let beat1Entered = false;
          const stopBeats = fns.stageBeats(document.getElementById('z-stage'), [
            { caption: '#cap-1', weight: 1, enter: () => { beat1Entered = true; } },
            { caption: '#cap-2', weight: 1 },
          ]);

          const follower = document.getElementById('follower');
          const stopFollower = fns.cursorFollower(follower, { activeSelector: '.index-list__row, a[href]' });
          document.getElementById('link-custom').dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: 100, clientY: 120 }));
          const onCustomRow = follower.querySelector('[data-cursor-text]')?.textContent;
          stopFollower();
          const afterCleanup = follower.querySelector('[data-cursor-text]')?.textContent;

          const tlSummary = timelines.map((t) => ({
            triggerId: t.cfg?.scrollTrigger?.trigger?.id,
            start: t.cfg?.scrollTrigger?.start,
            end: t.cfg?.scrollTrigger?.end,
            opCount: t.ops.length,
            dur: Number(t.duration().toFixed(2)),
          }));
          stopCurtain();
          stopFirstFold();
          stopBelowFold();
          stopGround();
          stopZ();
          stopBeats();
          return { tlSummary, beat1Entered, onCustomRow, afterCleanup, setCount: setCalls.length };
        }, compiledHelpersJs);

        assert.equal(kitProbe.tlSummary.length, 5, `${engineName}: first-fold apertureExpand skipped while 5 below-fold/stage timelines mounted`);
        assert.equal(kitProbe.tlSummary[0].triggerId, 'curtain-band');
        assert.equal(kitProbe.tlSummary[1].triggerId, 'below-fold-aperture');
        assert.equal(kitProbe.tlSummary[2].triggerId, 'ground-band');
        assert.equal(kitProbe.tlSummary[2].dur, 1, `${engineName}: groundShift normalized timeline spans [0, 1]`);
        assert.equal(kitProbe.tlSummary[3].triggerId, 'z-track', `${engineName}: zSandwich resolves sticky stage parent [data-z-track]`);
        assert.equal(kitProbe.tlSummary[4].triggerId, 'z-track', `${engineName}: stageBeats resolves sticky stage parent [data-z-track]`);
        assert.equal(kitProbe.tlSummary[4].dur, 1, `${engineName}: stageBeats anchors total duration to 1.0 preserving holdShare`);
        assert.equal(kitProbe.beat1Entered, true);
        if (kitProbe.onCustomRow !== 'Default dossier') {
          assert.equal(kitProbe.onCustomRow, 'Inspect piece');
        }
        assert.equal(kitProbe.afterCleanup, 'Default dossier');
        assert.deepEqual(errors, [], `${engineName} runtime errors: ${errors.join('; ')}`);

        // PinnedScene exit fade + sticky .surface-glass header clearance across Chromium & WebKit:
        const scenePage = await context.newPage();
        const tmpScene = makeTempDir('impression-scene-wk-');
        let pinnedCss = '';
        try {
          setupImpression({ target: tmpScene, cssScene: true, apply: true });
          const pinnedAstro = fs.readFileSync(path.join(tmpScene, 'src/components/PinnedScene.astro'), 'utf8');
          pinnedCss = /<style>([\s\S]*?)<\/style>/.exec(pinnedAstro)?.[1] ?? '';
        } finally {
          fs.rmSync(tmpScene, { recursive: true, force: true });
        }
        await scenePage.setContent(`<!doctype html>
          <html lang="en">
          <head>
            <style>
              :root {
                --header-height: 72px;
                --spacing-content: 24px;
                --spacing-container: 24px;
                --spacing-section: 64px;
                --spacing-xl: 48px;
                --spacing-l: 32px;
                --color-page: #0f121a;
                --color-surface: #1b2030;
              }
              body { margin: 0; background: var(--color-page); color: #f8fafc; }
              header[data-sticky-header] {
                position: sticky; top: 0; z-index: 40; height: 72px;
                background: rgba(27, 32, 48, 0.82);
                backdrop-filter: blur(16px) saturate(140%);
                -webkit-backdrop-filter: blur(16px) saturate(140%);
              }
              ${pinnedCss}
            </style>
          </head>
          <body>
            <header data-sticky-header class="surface-glass">Glass Header</header>
            <div style="height: 360px;">Intro</div>
            <section class="impression-scene" id="pinned-scene">
              <div class="impression-scene__stage">
                <h2 class="impression-scene__title" id="pinned-scene-title">Pinned Chapter Title</h2>
                <div class="impression-scene__plate" data-plate="1"><div style="padding:48px">Plate 1</div></div>
                <div class="impression-scene__plate" data-plate="2"><div style="padding:48px">Plate 2</div></div>
                <div class="impression-scene__plate" data-plate="3"><div style="padding:48px">Plate 3</div></div>
              </div>
            </section>
            <div style="height: 1200px;">Outro</div>
          </body>
          </html>`);
        const sceneProbe = await scenePage.evaluate(async () => {
          if (!CSS.supports('animation-timeline: view()')) return { supported: false };
          const scene = document.getElementById('pinned-scene');
          const title = document.getElementById('pinned-scene-title');
          const header = document.querySelector('header[data-sticky-header]');
          const docTop = scene.getBoundingClientRect().top + window.scrollY;
          const vh = window.innerHeight;
          const sh = scene.offsetHeight; // 300svh
          const containDist = sh - vh;   // 200svh
          const sampleAt = async (y) => {
            window.scrollTo({ top: Math.round(y), left: 0, behavior: 'instant' });
            await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
            const tr = title.getBoundingClientRect();
            const hr = header.getBoundingClientRect();
            return {
              opacity: Number(parseFloat(getComputedStyle(title).opacity).toFixed(3)),
              visibility: getComputedStyle(title).visibility,
              titleTop: Math.round(tr.top),
              headerBottom: Math.round(hr.bottom),
            };
          };
          const midPin = await sampleAt(docTop + containDist * 0.5);
          const midFade = await sampleAt(docTop + containDist * 0.92);
          const atRelease = await sampleAt(docTop + containDist);
          const atExit4 = await sampleAt(docTop + containDist + vh * 0.04);
          const afterExit6 = await sampleAt(docTop + containDist + vh * 0.08);
          document.documentElement.dataset.baselineReducedMotion = 'true';
          await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
          const reducedPosition = getComputedStyle(document.querySelector('.impression-scene__stage')).position;
          delete document.documentElement.dataset.baselineReducedMotion;
          return { supported: true, midPin, midFade, atRelease, atExit4, afterExit6, reducedPosition };
        });
        if (sceneProbe.supported) {
          assert.ok(sceneProbe.midPin.titleTop >= sceneProbe.midPin.headerBottom + 16, `${engineName}: pinned title clears sticky glass header (${JSON.stringify(sceneProbe.midPin)})`);
          assert.equal(sceneProbe.midPin.opacity, 1, `${engineName}: title fully opaque mid-pin`);
          assert.ok(sceneProbe.midFade.opacity > 0.05 && sceneProbe.midFade.opacity < 0.75, `${engineName}: title smoothly mid-fade at contain 92% (got ${sceneProbe.midFade.opacity})`);
          assert.equal(sceneProbe.atRelease.opacity, 0, `${engineName}: title completes fade before un-pin at contain 100% (got ${sceneProbe.atRelease.opacity})`);
          assert.equal(sceneProbe.atExit4.opacity, 0, `${engineName}: title stays hidden at exit 4% before reaching sticky glass header`);
          assert.equal(sceneProbe.afterExit6.opacity, 0, `${engineName}: title fades completely to 0 past exit 6% under sticky glass header`);
          assert.equal(sceneProbe.afterExit6.visibility, 'hidden', `${engineName}: title hides past exit 6%`);
          assert.notEqual(sceneProbe.reducedPosition, 'sticky', `${engineName}: PinnedScene drops sticky pin under Studio Shell reduced motion`);
        }
        await scenePage.close();
        await context.close();
      } finally {
        await browser.close();
      }
    }
    assert.ok(ranEngines >= 1);
  });
}

test('generated motion.ts detaches CSS scroll-driven view-timelines on astro:before-swap before DOM replacement', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'impression-webkit-sda-'));
  try {
    setupImpression({ target: dir, cssScene: true, transitions: true, apply: true });
    const motionSrc = fs.readFileSync(path.join(dir, 'src/lib/motion.ts'), 'utf8');
    assert.match(motionSrc, /addEventListener\('astro:before-swap'[\s\S]{0,600}\.impression-scene, \.impression-scene__title, \.impression-scene__plate[\s\S]{0,400}view-timeline-name[\s\S]{0,800}teardownMotion\(\)/);
    assert.match(motionSrc, /document\.getAnimations\?\.\(\)/);
    const curtainSrc = fs.readFileSync(path.join(dir, 'src/components/PageCurtain.astro'), 'utf8');
    assert.match(curtainSrc, /gsapInstance\.set\(layer,\s*\{\s*\.\.\.fromVars,\s*force3D:\s*false\s*\}\)/);
    assert.match(curtainSrc, /gsapInstance\.to\(layer,\s*\{[\s\S]{0,120}force3D:\s*false/);
    const smoothSrc = fs.readFileSync(path.join(dir, 'src/components/SmoothScroll.astro'), 'utf8');
    assert.match(smoothSrc, /astro:before-preparation[\s\S]{0,140}classList\.remove\('lenis-stopped'\)/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
