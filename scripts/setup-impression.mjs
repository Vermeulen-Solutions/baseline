#!/usr/bin/env node
/**
 * Opt-in scaffold for Motion Tier: impression (GSAP Astro runtime by default, with opt-in Lenis,
 * Codrops Interlude, and pure-CSS PinnedScene add-ons).
 * Dry-run by default; pass --apply to write files. Never modifies package.json or runs npm install.
 *
 * Usage:
 *   node scripts/setup-impression.mjs --target . [--lenis] [--css-scene] [--interlude-src ../interlude-src] [--transition curtain] [--no-budget] [--force] [--apply] [--json]
 */

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const PINNED_LENIS = 'lenis@1.3.28';
export const PINNED_GSAP = 'gsap@3.15.1';
export const IMPRESSION_SCRIPT_BUDGET_KB = 200;
export const TESTED_INTERLUDE_COMMIT = '9754ce545a1528fdb73f7e10fdcceb29527d094f';

const VALID_TRANSITION_RE = /^[a-z0-9-]+$/;

const MOTION_TS = `/**
 * Shared GSAP impression runtime for Astro (Motion Tier: impression).
 * Handles gsap.context() / gsap.matchMedia() reduced-motion cleanup, Astro page swaps,
 * BFCache restores, EmDash visual-editor bypass, and optional Lenis ScrollTrigger sync.
 */
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import { CustomEase } from 'gsap/CustomEase';

export interface MotionDefaults {
  ease: string;
  duration: number;
  stagger: number;
}

export interface MotionContext {
  gsap: typeof gsap;
  ScrollTrigger: typeof ScrollTrigger;
  SplitText: typeof SplitText;
  CustomEase: typeof CustomEase;
  defaults: MotionDefaults;
  reducedMotion: boolean;
}

export type MotionSetup = (ctx: MotionContext) => void | (() => void);

export const MOTION_DEFAULTS: MotionDefaults = {
  ease: 'power3.out',
  duration: 0.8,
  stagger: 0.06,
};

let pluginsRegistered = false;
let lenisSynced = false;

function ensurePlugins(): void {
  if (pluginsRegistered) return;
  gsap.registerPlugin(ScrollTrigger, SplitText, CustomEase);
  pluginsRegistered = true;
}

export function inEditMode(): boolean {
  return (
    new URLSearchParams(location.search).has('_edit') ||
    Boolean(document.getElementById('emdash-toolbar'))
  );
}

function syncLenis(): void {
  if (lenisSynced) return;
  const bind = () => {
    const w = window as typeof window & {
      smoothScroll?: { on?: (event: string, fn: () => void) => void };
    };
    if (w.smoothScroll && typeof w.smoothScroll.on === 'function') {
      w.smoothScroll.on('scroll', () => ScrollTrigger.update());
    }
  };
  bind();
  document.addEventListener('baseline:lenis', bind);
  lenisSynced = true;
}

export function refreshScrollTriggers(): void {
  if (typeof window === 'undefined' || inEditMode()) return;
  ensurePlugins();
  ScrollTrigger.refresh();
}

export function registerMotion(
  setup: MotionSetup,
  overrides: Partial<MotionDefaults> = {},
): () => void {
  if (typeof window === 'undefined') return () => {};

  const defaults: MotionDefaults = { ...MOTION_DEFAULTS, ...overrides };
  let mm: gsap.MatchMedia | null = null;
  let customCleanup: (() => void) | null = null;

  const teardown = () => {
    if (customCleanup) {
      try {
        customCleanup();
      } finally {
        customCleanup = null;
      }
    }
    if (mm) {
      mm.revert();
      mm = null;
    }
    delete document.documentElement.dataset.motionReady;
  };

  const mount = () => {
    teardown();
    if (inEditMode()) return;
    ensurePlugins();
    syncLenis();

    document.documentElement.dataset.motionReady = 'true';
    mm = gsap.matchMedia();

    mm.add('(prefers-reduced-motion: no-preference)', () => {
      const cleanup = setup({
        gsap,
        ScrollTrigger,
        SplitText,
        CustomEase,
        defaults,
        reducedMotion: false,
      });
      if (typeof cleanup === 'function') customCleanup = cleanup;
      return () => {
        if (typeof cleanup === 'function') cleanup();
      };
    });

    mm.add('(prefers-reduced-motion: reduce)', () => {
      const cleanup = setup({
        gsap,
        ScrollTrigger,
        SplitText,
        CustomEase,
        defaults,
        reducedMotion: true,
      });
      if (typeof cleanup === 'function') customCleanup = cleanup;
      return () => {
        if (typeof cleanup === 'function') cleanup();
      };
    });

    document.fonts?.ready.then(() => {
      if (mm) ScrollTrigger.refresh();
    });
  };

  const onPageShow = (event: PageTransitionEvent) => {
    if (event.persisted) mount();
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mount, { once: true });
  } else {
    mount();
  }

  document.addEventListener('astro:page-load', mount);
  document.addEventListener('astro:before-swap', teardown);
  window.addEventListener('pagehide', teardown);
  window.addEventListener('pageshow', onPageShow);

  return () => {
    document.removeEventListener('astro:page-load', mount);
    document.removeEventListener('astro:before-swap', teardown);
    window.removeEventListener('pagehide', teardown);
    window.removeEventListener('pageshow', onPageShow);
    teardown();
  };
}
`;

const SMOOTH_SCROLL_ASTRO = `---
/** Optional smoothed wheel scrolling (recorded in the Art Direction Record). */
---
<script>
  import Lenis from 'lenis';
  import 'lenis/dist/lenis.css';

  const w = window as typeof window & { smoothScroll?: Lenis };
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  // With Interlude page transitions: is the transition layer covering the page?
  const covered = () => {
    const layer = document.querySelector<HTMLElement>('[data-interlude]');
    return Boolean(layer && layer.dataset.state && layer.dataset.state !== 'idle');
  };

  function start() {
    if (reducedMotion.matches) return;
    // The visual editor scrolls natively (check _edit client-side too, because Astro.cache ignores query strings).
    if (new URLSearchParams(location.search).has('_edit') || document.getElementById('emdash-toolbar')) return;
    w.smoothScroll = new Lenis({
      autoRaf: true,
      anchors: true,
      allowNestedScroll: true,
      stopInertiaOnNavigate: true,
    });
    document.dispatchEvent(new CustomEvent('baseline:lenis', { detail: w.smoothScroll }));
    if (covered()) w.smoothScroll.stop();
  }

  start();
  reducedMotion.addEventListener?.('change', () => {
    w.smoothScroll?.destroy();
    w.smoothScroll = undefined;
    if (!reducedMotion.matches) start();
  });
  document.addEventListener('astro:before-preparation', () => w.smoothScroll?.stop());
  document.addEventListener('astro:after-swap', () => {
    w.smoothScroll?.destroy();
    w.smoothScroll = undefined;
    start();
  });
  document.addEventListener('interlude:idle', () => w.smoothScroll?.start());
</script>
`;

const PINNED_SCENE_ASTRO = `---
/**
 * Progressive-enhancement CSS sticky pinned scene (no JS required).
 * Works on Motion Tier: editorial (CSS-only) or alongside GSAP on Motion Tier: impression.
 * Pass 3+ slots: slot="plate-1", slot="plate-2", slot="plate-3" (plus optional title).
 */
interface Props {
  id?: string;
  title?: string;
}

const { id = 'pinned-scene', title = '' } = Astro.props;
const titleId = \`\${id}-title\`;
---
<section class="impression-scene bleed" id={id} aria-labelledby={title ? titleId : undefined}>
  <div class="impression-scene__stage">
    {title && <h2 class="impression-scene__title" id={titleId}>{title}</h2>}
    <div class="impression-scene__plate" data-plate="1">
      <slot name="plate-1" />
    </div>
    <div class="impression-scene__plate" data-plate="2">
      <slot name="plate-2" />
    </div>
    <div class="impression-scene__plate" data-plate="3">
      <slot name="plate-3" />
    </div>
  </div>
</section>

<style>
  @layer components {
    /* Stacked readable fallback when scroll-driven animations are unsupported or reduced motion is on. */
    .impression-scene__stage {
      display: grid;
      gap: var(--spacing-content, 2rem);
      padding: var(--spacing-section, 4rem) var(--spacing-container, 1.5rem);
      background: var(--color-page, var(--color-surface, #0b0b0d));
    }

    .impression-scene__title {
      margin: 0;
    }

    .impression-scene__plate {
      position: relative;
      background: var(--color-page, var(--color-surface, #0b0b0d));
    }

    @media (prefers-reduced-motion: no-preference) {
      @supports (animation-timeline: view()) {
        .impression-scene {
          block-size: 300svh;
          view-timeline-name: --impression-scene;
          view-timeline-axis: block;
        }

        .impression-scene__stage {
          position: sticky;
          inset-block-start: 0;
          block-size: 100svh;
          overflow: clip;
          padding: 0;
          gap: 0;
        }

        .impression-scene__title {
          position: absolute;
          inset-block-start: var(--spacing-content, 2rem);
          inset-inline-start: var(--spacing-container, 1.5rem);
          z-index: 4;
        }

        .impression-scene__plate {
          grid-area: 1 / 1;
          inline-size: 100%;
          block-size: 100%;
          display: grid;
          align-content: end;
          animation-timing-function: linear;
          animation-fill-mode: both;
          animation-timeline: --impression-scene;
        }

        .impression-scene__plate[data-plate="1"] {
          z-index: 1;
          animation-name: impression-plate-first;
          animation-range: contain 0% contain 26%;
        }

        .impression-scene__plate[data-plate="2"] {
          z-index: 2;
          animation-name: impression-plate-mid;
          animation-range: contain 28% contain 54%;
        }

        /* Non-overlapping ranges prevent brief double-caption collisions; plate 3 holds past 74%. */
        .impression-scene__plate[data-plate="3"] {
          z-index: 3;
          animation-name: impression-plate-last;
          animation-range: contain 56% contain 74%;
        }
      }
    }

    @keyframes impression-plate-first {
      0% { opacity: 1; transform: scale(1); }
      75% { opacity: 1; transform: scale(1.03); }
      100% { opacity: 0; transform: scale(1.05); }
    }

    @keyframes impression-plate-mid {
      0% { opacity: 0; transform: translateY(3rem); }
      18% { opacity: 1; transform: translateY(0); }
      82% { opacity: 1; transform: translateY(0); }
      100% { opacity: 0; transform: translateY(-2rem); }
    }

    @keyframes impression-plate-last {
      0% { opacity: 0; transform: translateY(3rem); }
      100% { opacity: 1; transform: translateY(0); }
    }
  }
</style>
`;

export function patchInterludeConfig(source, transition) {
  if (!VALID_TRANSITION_RE.test(transition)) {
    throw new Error(`Invalid transition name: ${transition}`);
  }
  if (/defaultTransition\s*:\s*['"][^'"]+['"]/.test(source)) {
    return source.replace(/defaultTransition\s*:\s*['"][^'"]+['"]/, `defaultTransition: '${transition}'`);
  }
  return source;
}

export function patchInterludeComponent(source) {
  let out = source;
  if (!out.includes('@layer components')) {
    out = out.replace(
      /(<style\s+is:global[^>]*>)([\s\S]*?)(<\/style>)/,
      (_, open, body, close) => `${open}\n@layer components {\n${body.trim()}\n}\n${close}`,
    );
  }
  // Guard client-side against EmDash visual editor (Astro.cache can serve cached HTML on ?_edit=1).
  if (!out.includes('emdash-toolbar') && /^\s*startInterlude\(\);/m.test(out)) {
    out = out.replace(
      /^(\s*)startInterlude\(\);/m,
      "$1const inEditMode = () => new URLSearchParams(location.search).has('_edit') || Boolean(document.getElementById('emdash-toolbar'));\n$1if (!inEditMode()) startInterlude();",
    );
  }
  return out;
}

/**
 * Avoid DOM ParentNode.append() collisions with @cloudflare/workers-types' HTMLRewriter Element type
 * on EmDash Cloudflare Workers sites.
 */
export function patchInterludeForWorkers(fileName, source) {
  if (fileName === 'helpers.ts') {
    return source.replace(/\bcontext\.root\.append\(/g, 'context.root.appendChild(');
  }
  if (fileName === 'old-page.ts') {
    return source.replace(/\b(kept|copy)\.append\(/g, '$1.appendChild(');
  }
  if (fileName === 'media.ts') {
    return source.replace(/\bscope:\s*ParentNode\b/g, 'scope: HTMLElement | Document');
  }
  return source;
}

function writeOrPlan(actions, targetRoot, relPath, content, { apply, force }) {
  const dest = path.resolve(targetRoot, relPath);
  if (!dest.startsWith(path.resolve(targetRoot) + path.sep)) {
    throw new Error(`Refusing to write outside target directory: ${relPath}`);
  }
  const exists = fs.existsSync(dest);
  if (exists && !force) {
    actions.push({ path: relPath, action: 'skip-existing' });
    return;
  }
  actions.push({ path: relPath, action: exists ? 'overwrite' : 'write' });
  if (apply) {
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, content, 'utf8');
  }
}

function planBudgetUpdate(actions, targetRoot, { apply, force, scriptKB = IMPRESSION_SCRIPT_BUDGET_KB }) {
  const relPath = 'page-budget.json';
  const dest = path.resolve(targetRoot, relPath);
  const exists = fs.existsSync(dest);
  if (!exists) {
    const content = JSON.stringify(
      {
        limits: {
          scriptKB,
          _why: 'impression tier: GSAP runtime and plugins',
        },
      },
      null,
      2,
    ) + '\n';
    actions.push({ path: relPath, action: 'write' });
    if (apply) fs.writeFileSync(dest, content, 'utf8');
    return;
  }
  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(dest, 'utf8'));
  } catch {
    actions.push({ path: relPath, action: 'skip-existing' });
    return;
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    actions.push({ path: relPath, action: 'skip-existing' });
    return;
  }
  const current = parsed.limits?.scriptKB;
  if (typeof current === 'number' && current >= scriptKB && !force) {
    actions.push({ path: relPath, action: 'skip-existing' });
    return;
  }
  const next = {
    ...parsed,
    limits: {
      ...(parsed.limits && typeof parsed.limits === 'object' ? parsed.limits : {}),
      scriptKB,
      _why: parsed.limits?._why || 'impression tier: GSAP runtime and plugins',
    },
  };
  actions.push({ path: relPath, action: 'update' });
  if (apply) fs.writeFileSync(dest, JSON.stringify(next, null, 2) + '\n', 'utf8');
}

export function setupImpression(options = {}) {
  const target = path.resolve(options.target || process.cwd());
  const apply = Boolean(options.apply);
  const force = Boolean(options.force);
  const withMotion = options.withMotion !== false;
  const withBudget = options.withBudget !== false;
  const withLenis = Boolean(options.withLenis);
  const withScene = Boolean(options.withScene);
  const transition = String(options.transition || 'curtain');
  const interludeSrc = options.interludeSrc ? path.resolve(options.interludeSrc) : null;

  if (!VALID_TRANSITION_RE.test(transition)) {
    throw new Error(`Invalid transition name "${transition}". Use lowercase letters, digits, and hyphens only.`);
  }
  if (!fs.existsSync(target) || !fs.statSync(target).isDirectory()) {
    throw new Error(`Target directory does not exist: ${target}`);
  }

  const actions = [];
  const warnings = [];

  if (withMotion) {
    writeOrPlan(actions, target, 'src/lib/motion.ts', MOTION_TS, { apply, force });
  }
  if (withBudget) {
    planBudgetUpdate(actions, target, { apply, force });
  }
  if (withLenis) {
    writeOrPlan(actions, target, 'src/components/SmoothScroll.astro', SMOOTH_SCROLL_ASTRO, { apply, force });
  }
  if (withScene) {
    writeOrPlan(actions, target, 'src/components/PinnedScene.astro', PINNED_SCENE_ASTRO, { apply, force });
  }

  if (interludeSrc) {
    const libDir = path.join(interludeSrc, 'src/lib/interlude');
    const compFile = path.join(interludeSrc, 'src/components/Interlude.astro');
    const cfgFile = path.join(interludeSrc, 'src/interlude.config.ts');
    const transDir = path.join(interludeSrc, 'src/transitions');
    const licenseFile = path.join(interludeSrc, 'LICENSE');

    for (const req of [libDir, compFile, cfgFile, transDir]) {
      if (!fs.existsSync(req)) {
        throw new Error(`Interlude source is missing required path: ${req}`);
      }
    }

    const libFiles = fs.readdirSync(libDir).filter((f) => f.endsWith('.ts') && f !== 'webgl.ts').sort();
    for (const f of libFiles) {
      const content = patchInterludeForWorkers(f, fs.readFileSync(path.join(libDir, f), 'utf8'));
      writeOrPlan(actions, target, `src/lib/interlude/${f}`, content, { apply, force });
    }
    if (fs.existsSync(licenseFile)) {
      writeOrPlan(actions, target, 'src/lib/interlude/LICENSE', fs.readFileSync(licenseFile, 'utf8'), { apply, force });
    }

    const patchedComp = patchInterludeComponent(fs.readFileSync(compFile, 'utf8'));
    writeOrPlan(actions, target, 'src/components/Interlude.astro', patchedComp, { apply, force });

    const wantedTransitions = [...new Set(['curtain', 'wipe', transition])];
    for (const name of wantedTransitions) {
      const srcTrans = path.join(transDir, `${name}.ts`);
      if (!fs.existsSync(srcTrans)) {
        if (name === transition) {
          throw new Error(`Requested transition not found in Interlude source: ${srcTrans}`);
        }
        warnings.push(`Optional transition not found: ${name}.ts`);
        continue;
      }
      writeOrPlan(actions, target, `src/transitions/${name}.ts`, fs.readFileSync(srcTrans, 'utf8'), { apply, force });
    }

    const patchedCfg = patchInterludeConfig(fs.readFileSync(cfgFile, 'utf8'), transition);
    writeOrPlan(actions, target, 'src/interlude.config.ts', patchedCfg, { apply, force });
  }

  const deps = [];
  if (withMotion || interludeSrc) deps.push(PINNED_GSAP);
  if (withLenis) deps.push(PINNED_LENIS);

  const nextSteps = [];
  if (deps.length) {
    nextSteps.push(`npm install --save-exact ${deps.join(' ')}`);
  }
  if (withMotion) {
    nextSteps.push(
      'Import registerMotion from "../lib/motion" in your site script or layout, and author opening, typographic, and ScrollTrigger beats inside gsap.context() / gsap.matchMedia().',
    );
  }
  if (withLenis) {
    nextSteps.push(
      'In src/layouts/Base.astro: import SmoothScroll from "../components/SmoothScroll.astro" and place <SmoothScroll slot="body-end" /> inside <SiteShell>.',
    );
  }
  if (interludeSrc) {
    nextSteps.push(
      'In src/layouts/Base.astro: import ClientRouter from "astro:transitions" and Interlude from "../components/Interlude.astro"; set pageTransitions="none" and prefetch="off" on <SiteShell>, place <ClientRouter /> first inside slot="head", and <Interlude slot="body-start" /> before header.',
    );
    nextSteps.push(
      'In src/styles/global.css: add --interlude-color inside the existing :root block, keep body { overflow-x: clip; }, and add main:focus:not(:focus-visible) { outline: none; } inside @layer components.',
    );
  }
  nextSteps.push(
    'Verify live scrolling, hover feel, and reduced motion in npm run design:review, then run npm run audit:composition and npm run check:quality.',
  );

  return { target, apply, transition, withMotion, withBudget, withLenis, withScene, actions, warnings, nextSteps };
}

function parseArgs(argv) {
  const opts = {
    apply: false,
    force: false,
    withMotion: true,
    withBudget: true,
    withLenis: false,
    withScene: false,
    json: false,
    transition: 'curtain',
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--apply') opts.apply = true;
    else if (arg === '--force') opts.force = true;
    else if (arg === '--lenis') opts.withLenis = true;
    else if (arg === '--css-scene') opts.withScene = true;
    else if (arg === '--no-scene') opts.withScene = false;
    else if (arg === '--no-budget') opts.withBudget = false;
    else if (arg === '--no-motion') opts.withMotion = false;
    else if (arg === '--json') opts.json = true;
    else if (arg === '--target') opts.target = argv[++i];
    else if (arg === '--interlude-src') opts.interludeSrc = argv[++i];
    else if (arg === '--transition') opts.transition = argv[++i];
    else if (arg === '--help' || arg === '-h') opts.help = true;
    else throw new Error(`Unknown flag: ${arg}`);
  }
  return opts;
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (isMain) {
  try {
    const opts = parseArgs(process.argv.slice(2));
    if (opts.help) {
      console.log('Usage: node scripts/setup-impression.mjs --target <dir> [--lenis] [--css-scene] [--interlude-src <dir>] [--transition curtain] [--no-budget] [--no-motion] [--force] [--apply] [--json]');
      process.exit(0);
    }
    const result = setupImpression(opts);
    if (opts.json) {
      console.log(JSON.stringify(result, null, 2));
    } else {
      console.log(`${result.apply ? 'Applied' : 'Dry run'} for ${result.target}`);
      for (const a of result.actions) console.log(`  [${a.action}] ${a.path}`);
      for (const w of result.warnings) console.log(`  [note] ${w}`);
      console.log('\nNext steps:');
      for (const step of result.nextSteps) console.log(`  - ${step}`);
    }
  } catch (err) {
    console.error(`setup-impression failed: ${err.message}`);
    process.exit(1);
  }
}
