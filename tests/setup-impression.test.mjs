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

test('dry run plans GSAP runtime, FOUC-free head gate, Lenis SmoothScroll by default, and 240 KB page-budget.json with zero warnings', () => {
  const target = makeTempDir('impression-dry-');
  try {
    const res = setupImpression({ target });
    assert.equal(res.apply, false);
    assert.equal(res.lenis, true);
    assert.equal(IMPRESSION_SCRIPT_BUDGET_KB, 240);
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

test('apply writes GSAP Astro runtime, MotionHead gate (2200ms + VT morph exemption), ticker-synced SmoothScroll, and 240 KB page-budget.json idempotently', () => {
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
    assert.equal(parsedBudget.limits.scriptKB, 240);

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

test('merges existing page-budget.json preserving site rules while raising scriptKB to 240 (or 300 with --webgl)', () => {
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
    assert.equal(merged.limits.scriptKB, 240);
    assert.deepEqual(merged.islands, ['/contact']);
    assert.deepEqual(merged.copyAllow, ['atelier']);

    // Already above 240 skips without lowering unless --force.
    const higher = mergePageBudget(JSON.stringify({ limits: { scriptKB: 260 } }));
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

test('scaffolded src/lib/motion.ts pre-registers and exports Flip alongside ScrollTrigger, SplitText, and CustomEase', () => {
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
  } finally {
    fs.rmSync(target, { recursive: true, force: true });
  }
});
