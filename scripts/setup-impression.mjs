#!/usr/bin/env node
/**
 * Opt-in scaffold for Motion Tier: impression (GSAP Astro runtime + FOUC-free head gate,
 * plus opt-in Lenis smooth scroll, Interlude transitions, and CSS-only PinnedScene).
 * Dry-run by default; pass --apply to write files. Never modifies package.json or runs npm install.
 *
 * Usage:
 *   node scripts/setup-impression.mjs --target . [--lenis] [--css-scene] [--interlude-src ../interlude-src] [--transition curtain] [--force] [--apply] [--json]
 */

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const PINNED_LENIS = 'lenis@1.3.28';
export const PINNED_GSAP = 'gsap@3.15.1';
export const TESTED_INTERLUDE_COMMIT = '9754ce545a1528fdb73f7e10fdcceb29527d094f';
export const IMPRESSION_SCRIPT_BUDGET_KB = 200;

const VALID_TRANSITION_RE = /^[a-z0-9-]+$/;

export const MOTION_HEAD_ASTRO = `---
/**
 * FOUC-free opening gate for Motion Tier: impression.
 * Place inside <head> (slot="head" of SiteShell) before stylesheets or scripts.
 * Adds html.motion-prep synchronously only when motion is allowed and not in _edit mode,
 * with a 900ms CSS safety fallback so above-the-fold content never stays hidden if JS fails.
 */
---
<script is:inline>
  (() => {
    try {
      const root = document.documentElement;
      if (root.dataset.motionReady === 'true') return;
      const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const editing = new URLSearchParams(location.search).has('_edit');
      if (!reduced && !editing) root.classList.add('motion-prep');
    } catch {}
  })();
</script>
<style is:global>
  @layer components {
    @media (prefers-reduced-motion: no-preference) {
      html.motion-prep:not([data-motion-ready="true"]) [data-motion-opening] {
        opacity: 0;
        animation: baseline-motion-reveal 0.01s linear 900ms forwards;
      }

      @keyframes baseline-motion-reveal {
        to {
          opacity: 1;
          visibility: visible;
        }
      }
    }
  }
</style>
`;

export const MOTION_RUNTIME_TS = `/**
 * GSAP Astro runtime for Motion Tier: impression.
 * Registers ScrollTrigger, SplitText, CustomEase, and Flip inside gsap.context() and gsap.matchMedia(),
 * cleans up on astro:before-swap / BFCache pageshow, bypasses EmDash _edit mode, syncs with
 * baseline:lenis scroll events, and exposes window.__baselineMotion for design:review and audit:motion.
 */
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import { CustomEase } from 'gsap/CustomEase';
import { Flip } from 'gsap/Flip';

gsap.registerPlugin(ScrollTrigger, SplitText, CustomEase, Flip);

export interface MotionKit {
  gsap: typeof gsap;
  ScrollTrigger: typeof ScrollTrigger;
  SplitText: typeof SplitText;
  CustomEase: typeof CustomEase;
  Flip: typeof Flip;
  reducedMotion: boolean;
}

export type MotionRegistrar = (kit: MotionKit) => void | (() => void);

export interface BaselineMotionHandle {
  gsap: typeof gsap;
  ScrollTrigger: typeof ScrollTrigger;
  SplitText: typeof SplitText;
  CustomEase: typeof CustomEase;
  Flip: typeof Flip;
}

declare global {
  interface Window {
    __baselineMotion?: BaselineMotionHandle;
  }
}

const registrars = new Set<MotionRegistrar>();
let activeMatchMedia: gsap.MatchMedia | null = null;
let activeContext: gsap.Context | null = null;
let lenisListener: (() => void) | null = null;
let listenersBound = false;

function isEditMode(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  return new URLSearchParams(window.location.search).has('_edit') || Boolean(document.getElementById('emdash-toolbar'));
}

function markMotionReady(): void {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.motionReady = 'true';
  document.documentElement.classList.remove('motion-prep');
}

export function teardownMotion(): void {
  if (lenisListener && typeof window !== 'undefined') {
    window.removeEventListener('baseline:lenis', lenisListener);
    lenisListener = null;
  }
  if (activeMatchMedia) {
    activeMatchMedia.revert();
    activeMatchMedia = null;
  }
  if (activeContext) {
    activeContext.revert();
    activeContext = null;
  }
  for (const trigger of ScrollTrigger.getAll()) {
    trigger.kill();
  }
}

export function initMotion(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  window.__baselineMotion = { gsap, ScrollTrigger, SplitText, CustomEase, Flip };

  teardownMotion();

  if (isEditMode()) {
    markMotionReady();
    return;
  }

  activeContext = gsap.context(() => {
    activeMatchMedia = gsap.matchMedia();
    activeMatchMedia.add(
      {
        full: '(prefers-reduced-motion: no-preference)',
        reduce: '(prefers-reduced-motion: reduce)',
      },
      (context) => {
        const reducedMotion = Boolean(context.conditions?.reduce);
        const cleanups: Array<() => void> = [];

        if (reducedMotion) {
          gsap.set('[data-motion-opening]', { clearProps: 'opacity,transform,visibility,clipPath' });
        }

        for (const setup of registrars) {
          const cleanup = setup({ gsap, ScrollTrigger, SplitText, CustomEase, Flip, reducedMotion });
          if (typeof cleanup === 'function') cleanups.push(cleanup);
        }

        return () => {
          for (const cleanup of cleanups) cleanup();
        };
      },
    );
  });

  lenisListener = () => ScrollTrigger.update();
  window.addEventListener('baseline:lenis', lenisListener);

  markMotionReady();
  document.fonts?.ready?.then(() => ScrollTrigger.refresh()).catch(() => {});
}

export function registerMotion(setup: MotionRegistrar): () => void {
  registrars.add(setup);
  if (typeof document !== 'undefined' && document.documentElement.dataset.motionReady === 'true') {
    initMotion();
  }
  return () => {
    registrars.delete(setup);
  };
}

function bindLifecycle(): void {
  if (listenersBound || typeof window === 'undefined' || typeof document === 'undefined') return;
  listenersBound = true;
  document.addEventListener('astro:before-swap', teardownMotion);
  document.addEventListener('astro:page-load', initMotion);
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) initMotion();
  });
  window.addEventListener('pagehide', teardownMotion);
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initMotion, { once: true });
  } else {
    initMotion();
  }
}

bindLifecycle();

export { gsap, ScrollTrigger, SplitText, CustomEase, Flip };
`;

const SMOOTH_SCROLL_ASTRO = `---
/** Smoothed wheel scrolling for an impression-led site (recorded in the Art Direction Record). */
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
    const lenis = new Lenis({
      autoRaf: true,
      anchors: true,
      allowNestedScroll: true,
      stopInertiaOnNavigate: true,
    });
    lenis.on('scroll', (event) => {
      window.dispatchEvent(new CustomEvent('baseline:lenis', { detail: event }));
    });
    w.smoothScroll = lenis;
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
 * Works on both Motion Tier: editorial (CSS-only) and Motion Tier: impression.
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

export function mergePageBudget(existingText, { scriptKB = IMPRESSION_SCRIPT_BUDGET_KB, force = false } = {}) {
  if (existingText === null || existingText === undefined) {
    const fresh = {
      _note: 'Motion Tier: impression script budget (GSAP core + plugins).',
      limits: { scriptKB },
    };
    return { action: 'write', content: JSON.stringify(fresh, null, 2) + '\n' };
  }
  let parsed;
  try {
    parsed = JSON.parse(existingText);
  } catch (err) {
    throw new Error(`Existing page-budget.json is not valid JSON: ${err.message}`);
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Existing page-budget.json must contain a JSON object');
  }
  const limits = parsed.limits && typeof parsed.limits === 'object' && !Array.isArray(parsed.limits)
    ? { ...parsed.limits }
    : {};
  const current = limits.scriptKB;
  if (!force && typeof current === 'number' && Number.isFinite(current) && current >= scriptKB) {
    return { action: 'skip-existing', content: existingText };
  }
  const merged = {
    ...parsed,
    limits: {
      ...limits,
      scriptKB: force ? scriptKB : Math.max(scriptKB, Number.isFinite(current) ? current : 0),
    },
  };
  return { action: force ? 'overwrite' : 'merge', content: JSON.stringify(merged, null, 2) + '\n' };
}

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

export function setupImpression(options = {}) {
  const target = path.resolve(options.target || process.cwd());
  const apply = Boolean(options.apply);
  const force = Boolean(options.force);
  const withLenis = Boolean(options.lenis);
  const withCssScene = Boolean(options.cssScene);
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

  // Default scaffold: GSAP Astro runtime, FOUC-free head gate, and page-budget.json (scriptKB: 200).
  writeOrPlan(actions, target, 'src/lib/motion.ts', MOTION_RUNTIME_TS, { apply, force });
  writeOrPlan(actions, target, 'src/components/MotionHead.astro', MOTION_HEAD_ASTRO, { apply, force });

  const budgetDest = path.resolve(target, 'page-budget.json');
  const existingBudget = fs.existsSync(budgetDest) ? fs.readFileSync(budgetDest, 'utf8') : null;
  const budgetPlan = mergePageBudget(existingBudget, { scriptKB: IMPRESSION_SCRIPT_BUDGET_KB, force });
  actions.push({ path: 'page-budget.json', action: budgetPlan.action });
  if (apply && budgetPlan.action !== 'skip-existing') {
    fs.writeFileSync(budgetDest, budgetPlan.content, 'utf8');
  }

  // Opt-in smooth scrolling (Lenis dispatching baseline:lenis).
  if (withLenis) {
    writeOrPlan(actions, target, 'src/components/SmoothScroll.astro', SMOOTH_SCROLL_ASTRO, { apply, force });
  }

  // Opt-in CSS-only PinnedScene.
  if (withCssScene) {
    writeOrPlan(actions, target, 'src/components/PinnedScene.astro', PINNED_SCENE_ASTRO, { apply, force });
  }

  // Opt-in Interlude page transitions (omitting --interlude-src emits no warning).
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

  const installPkgs = [PINNED_GSAP, ...(withLenis ? [PINNED_LENIS] : [])];
  const nextSteps = [
    `npm install --save-exact ${installPkgs.join(' ')}`,
    'In src/layouts/Base.astro: place <MotionHead slot="head" /> before stylesheets/scripts and import "../lib/motion" in a client <script>.',
    'Mark opening arrival targets with data-motion-opening and register timelines via registerMotion() from src/lib/motion.ts.',
    ...(withLenis
      ? ['Import SmoothScroll from "../components/SmoothScroll.astro" and render <SmoothScroll slot="body-end" /> (dispatches baseline:lenis to sync ScrollTrigger).']
      : []),
    ...(interludeSrc
      ? [
          'In src/layouts/Base.astro: import ClientRouter from "astro:transitions" and Interlude from "../components/Interlude.astro", set pageTransitions="none" and prefetch="off" on <SiteShell>, place <ClientRouter /> inside slot="head", and <Interlude slot="body-start" /> before header.',
          'In src/styles/global.css: add --interlude-color inside the existing :root block, keep body { overflow-x: clip; }, and add main:focus:not(:focus-visible) { outline: none; } inside @layer components.',
        ]
      : []),
    'Verify motion timing and zero glitches with npm run audit:motion and npm run audit:composition.',
  ];

  return {
    target,
    apply,
    transition,
    lenis: withLenis,
    cssScene: withCssScene,
    withScene: withCssScene,
    actions,
    warnings,
    nextSteps,
  };
}

export function parseArgs(argv) {
  const opts = {
    apply: false,
    force: false,
    lenis: false,
    cssScene: false,
    json: false,
    transition: 'curtain',
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--apply') opts.apply = true;
    else if (arg === '--force') opts.force = true;
    else if (arg === '--lenis') opts.lenis = true;
    else if (arg === '--css-scene') opts.cssScene = true;
    else if (arg === '--no-scene') opts.cssScene = false;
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
      console.log('Usage: node scripts/setup-impression.mjs --target <dir> [--lenis] [--css-scene] [--interlude-src <dir>] [--transition curtain] [--no-scene] [--force] [--apply] [--json]');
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
