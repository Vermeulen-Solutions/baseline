# Impression tier: studio-grade GSAP choreography

Read this when the Art Direction Record selects `Motion Tier: impression` (the default tier for flagship studios, agencies, portfolios, product launches, hospitality venues, and brand sites). On `impression`, motion is a continuous spatial and typographic architecture across the entire site rather than either a noisy widget soup or a static brochure with one pinned box in the middle. Every route follows **one subject-specific Motion Thesis and physics grammar** proven first as **two live Astro variants inside the Stage 4.5 Kinetic Sandbox** and carried across lower sections, interactive states, the Act V Closing Curtain, and secondary routes.

## Tier boundaries and `setup:impression` defaults

- **`task`:** utility, documentation, directories, dashboards, and schedules. Keep pages still and direct; omit GSAP scroll choreography, Lenis, and scripted page curtains.
- **`editorial`:** long-form publications, monographs, and reading rooms. Use display-to-body contrast, tonal ground cuts, and pure-CSS scroll-driven staging (`@supports (animation-timeline: view())`) on native scroll unless the record documents a scroll-smoothing dependency decision.
- **`impression`:** run `npm run setup:impression -- --target . --apply` to scaffold:
  - `src/lib/motion.ts` (`gsap@3.15.1` with `gsap.ticker.lagSmoothing(0)`, `MotionKit` exposing `scrollState`, `onScrollVelocity`, `pointerTo`, `magnetic`, `cursorFollower`, `curtainStack`, `apertureExpand`, `groundShift`, `zSandwich`, `stageBeats`, `tuning`, `scrubValue`, `parallaxValue`, and `isIncomingMorph`, plus SPA `astro:before-swap` `motion-prep` continuity);
  - `src/components/MotionHead.astro` (synchronous FOUC-free head gate with a `2200ms` CSS safety fallback and automatic exemption for `[data-vt-morphed]` incoming View Transition morph targets);
  - `src/components/SmoothScroll.astro` (`lenis@1.3.28` **enabled by default**, `autoRaf: false` driven directly by `gsap.ticker` for zero two-RAF jitter; pass `--no-lenis` for form-heavy or directory-led sites, or `--lenis` explicitly);
  - `page-budget.json` (`scriptKB: 260` decoded script budget by default, or `scriptKB: 300` when `--webgl` installs `ogl@1.0.11`).
  - Cross-page routing uses repaired MPA Cross-Document View Transitions (`SiteShell transitionStyle` + `MotionHead` morph awareness) by default; pass `--transitions` to scaffold self-contained `src/components/PageCurtain.astro` (~3 KB GSAP curtain over `<ClientRouter />`, zero external clone, suppressing Astro's non-VT `[data-astro-transition-fallback]` fade automatically) whenever persistent `<ShaderSurface persistId>` or cross-route `Flip` is used (`--interlude-src` and `--css-scene` remain supported opt-ins).
- **`custom`:** bespoke fixed-stage 2.5D worlds, WebGL/Three.js scenes, or stark zero-motion manifestos per [capability routing](../../site-art-direction/references/capability-routing.md).

Core UI controls (`<details>`, `<dialog>`, menus, disclosures, forms) stay functional without JavaScript and follow [interaction-motion.md](interaction-motion.md). Under `prefers-reduced-motion: reduce`, or when script is disabled, every word, video poster, shader canvas, and image paints immediately in its settled readable layout.

## Two failure modes to refuse on `impression`

Studio showcase sites on [GSAP Showcase](https://gsap.com/showcase/) reject two opposite traps:

- **No disconnected template widget soup or multi-ledger brochure:** avoid stamping a `left-copy + right-4:3-photo 3-step sticky slideshow`, `[data-roll]` text rollers, odometer number counters, unearned `01 / 02 / 03` backdrop numerals, multiple `<dl>` specification ledgers (`spec-ledger-overload`), and a multi-column B2B sitemap footer onto showcase pages. Reserve counters, lot codes, and numerals strictly for subjects whose real artefacts carry them (catalogue registers, race bibs, hardware tolerances, architectural drawings).
- **No 80%-static motion starvation:** having one signature centerpiece peak prevents two competing gimmicks, not page-wide motion continuity. Avoid shipping a flat `{ opacity: 0, y: 18 }` hero fade, one small boxed middle widget (`min(46svh, 27rem)`), four static HTML bands below it, and zero choreography on secondary routes.

## 1. Author a Five-Act Motion Thesis (one physics grammar across the whole site)

Before writing page templates, lock **one signature `CustomEase` curve** matched to the subject's physical mass (for example `CustomEase.create('world-out', '0.22, 1, 0.36, 1')` for architectural weight or `'0.16, 1, 0.3, 1'` for machined precision, replacing generic `power3.out` defaults) and design how that grammar plays across **five coordinated acts**:

1. **Act I: Monumental opening stage (`10vw` to `25vw`), theatrical arrival (`1.2s` to `1.8s`), and hero scroll-out handoff.**
   - **Monumental display scale (`--text-display-hero` / `.display-fit`):** match the selected showcase references' measured `digest` display scale (`10vw` to `25vw`, or `96px` to `320px` on `1440px` desktop) by declaring `--text-display-hero: clamp(3rem, calc(1rem + 13vi), 18rem)` inside `@theme` (`design:tokens` exempts `--text-display*` from the `2.5x` prose ratio and supports `cqi`) or setting `.display-fit` with `--display-fit-max: 20rem` (`audit:ui` exempts container-fitted display wordmarks `>= 48px` from inline pixel multiplication at `text:1.5` and `text:2`). Give `<h1>` and the lead visual unobstructed full-bleed or Z-layered territory (`>= 60%` of the viewport width) rather than caging `<h1>` inside a narrow `<= 35%` sidebar column.
   - **Theatrical arrival (`1.2s` to `1.8s`, backed by `MotionHead`'s `2200ms` safety window and `isIncomingMorph()`):** combine a masked `SplitText` display reveal (`type: 'lines, words', mask: 'lines', autoSplit: true`), a lead visual curtain or `<AmbientVideo>` / `<ShaderSurface>` aperture settle (`clipPath: 'inset(12% 0% 0% 0%)'` to `'inset(0% 0% 0% 0%)'`), and a crisp datum or hairline rule draw (`scaleX: 0` to `1` with `transformOrigin: '0% 50%'`). When `isIncomingMorph(el)` is true on a cross-document card-to-hero navigation, skip re-hiding the morphed hero media or title so the shared element lands without a double fade.
   - **Hero scroll-out handoff:** on separate outer `[data-hero-scrub]` or `[data-curtain-under-plane]` wrappers (settled at `scrollY = 0` with `start: 'clamp(top top)', end: 'bottom top', scrub: scrubValue(0.45)`), hand the hero off spatially into Band 2 through differential multi-plane `yPercent` parallax (`parallaxValue(...)`) or a rising `.curtain-stack` overlap driven by `curtainStack(band2)` (give `curtainStack` sole transform ownership of `[data-curtain-under-plane]` so two ScrollTriggers do not compete on the same backdrop).
2. **Act II: Full-bleed `100svh` multi-beat flagship kinetic centerpiece (proven as two live Astro variants in the Stage 4.5 Kinetic Sandbox).**
   - Pick **one subject-native multi-plane mechanism** from the four studio archetypes below, letting the primary visual medium occupy the **full `100vw x 100svh` sticky stage** (`data-audit-crop-ok` on deliberate edge-to-edge full-bleed crops) with compact HUD captions or schematics docked to a corner cell (`grid-area: 1 / 1; align-self: end`) instead of shrinking photos into small centered boxes. Any pinned stage spanning `1.45x` the viewport height or more (`250svh` to `300svh` tracks) choreographs **distinct multi-beat progression** (`stageBeats()`, `zSandwich()` counter-glide, or full-bleed aperture expansion reaching at least `11%` normalized visual change before the exit hold; `audit:motion` flags static or tiny-drift pins as `single-beat-pin`):
     - **Archetype A — Scrubbed full-bleed aperture / scale-curtain stage (`[data-aperture-stage]`):** a `100svh` sticky stage where an inset architectural, `<AmbientVideo>`, or photographic plate expands smoothly to `100vw x 100svh` full bleed via scrubbed `clipPath: 'inset(14% 18% 14% 18%)'` to `'inset(0% 0% 0% 0%)'` (zero `soft-photo` upscaling because layout dimensions stay at `100%`) while monumental display planes part in opposing `xPercent` ranges.
     - **Archetype B — Synchronized hardware, product, or spatial instrument (`[data-instrument-stage]`):** couple full-stage cutout planes, lighting states, or `<ShaderSurface>` uniforms directly to live schematics (`DrawSVGPlugin`, `MorphSVGPlugin`), interpolated telemetry (`gsap.utils.mapRange` and `snap`), and sequential `stageBeats()` phase captions.
     - **Archetype C — 3-plane Z-axis depth sandwich (`[data-z-sandwich]` + `zSandwich()`):** monumental `--text-display-hero` lettering (`z-index: var(--z-layer-1)`) counter-gliding on opposing X and Y axes behind a sharp foreground transparent subject cutout prepared with `npm run design:craft -- aperture <photo> --mode room --backend auto --contact-shadow` (`z-index: var(--z-layer-2)`) while a foreground datum plane (`z-index: var(--z-layer-3)`) settles (`audit:composition` and `audit:motion` verify `[data-z-sandwich]` word integrity, flagging `z-sandwich-word-bisection` / `text-covered` whenever an opaque cutout slices a display word into visible fragments shorter than 4 letters without counter-gliding X/Y reveal across the pinned pass).
     - **Archetype D — Horizontal gallery or specimen track (`[data-gallery-pin]` + `containerAnimation`):** for four or more peer works or rooms where side-by-side comparison is the section's job; scrub the track horizontally (`ease: 'none'`, `invalidateOnRefresh: true`), attach child `ScrollTrigger`s via `containerAnimation: trackTween` for inner media counter-drift (`xPercent: -8` to `8`), and wire step buttons with `ScrollToPlugin`.
3. **Act III: Spatial section-continuity joins, floating index plates, and velocity-coupled scroll cadence.**
   - Carry the same `CustomEase` down lower bands and across secondary routes (`/about/`, `/works/`, detail pages) using the spatial continuity primitives in `src/styles/expressive.css` paired with `MotionKit`:
     - **Floating cursor-coupled index (`IndexList preview previewMode="floating" vtTitle`):** present works, rooms, or editions as a ruled index whose preview plate tracks the pointer at 60fps on fine pointers (falling back cleanly to inline focus previews for keyboard navigation) and morphs its media and `[data-vt-title]` into the detail hero. Keep `position: fixed` cursor pills (`[data-cursor-follower]`) outside any ancestor animated with `clip-path` (`groundShift` or `apertureExpand`) so `clip-path` does not establish a local fixed-positioning containing block or crop the pill. Keep at most one `<dl>` or `<table>` specification ledger per page (`spec-ledger-overload`).
     - **Curtain overlaps, aperture breaks, and pixel-normalized ground shifts (`curtainStack`, `apertureExpand`, `groundShift`):** replace flat hairline section stacks with `.curtain-stack` rising ground overlaps (`--curtain-overlap: calc(var(--curtain-radius) + var(--spacing-2xs))` so corner arcs never expose raw `<body>` wedges, paired with `curtainStack()`), `.aperture-expand` rounded-to-full-bleed plates (`apertureExpand()`, auto-skipping the entry clip when the trigger already starts above `85%` of the first viewport), and `.ground-shift` tonal bands (`groundShift()`, normalizing entry and exit reveal distance in pixels across short and tall sections alike). Pair supporting media with scrubbed `.parallax-frame` inner drift (`yPercent: -7` to `7` scaled by `parallaxValue(7)`) and subtle `onScrollVelocity(({ velocity }) => ...)` kinetic tension.
     - **Masthead splits and batch rows:** `SplitText` line-masked `<h1>` and `<h2>` entrances (`start: 'clamp(top 86%)', once: true`) and `ScrollTrigger.batch()` row entrances (`opacity: 0`, never `autoAlpha: 0`, with `focusin` reveal safety).
4. **Act IV: Tactile interactive micro-choreography.**
   - Animate filter, tab, and specimen-mode changes with **`Flip`** (`Flip.getState()` -> DOM update -> `Flip.from()`).
   - Drive zero-allocation 60fps magnetic controls, floating cursor badges, or stage drift on `@media (hover: hover) and (pointer: fine)` surfaces via **`magnetic(el, options)`**, **`cursorFollower(follower, options)`**, and **`pointerTo(el, 'x', 0.35)`** (`gsap.quickTo()`).
5. **Act V: Monumental Closing Curtain (forbidding B2B sitemap footers on showcase routes).**
   - Close every `impression` showcase route on an art-directed **Act V Closing Curtain**: a full-viewport or tall grounded threshold combining a monumental `.display-fit` (`--display-fit-max: 22rem`) wordmark or invitation, an `<AmbientVideo>` or `<ShaderSurface>` backdrop, one decisive contact or commission threshold, and a single bottom hairline holding at most 3 to 4 essential links. Avoid multi-column small-type B2B sitemap footers (`audit:composition` flags cramped `>= 10`-link `<= 15px` utility footers on `impression`).

## 2. Free GSAP 3.15+ arsenal and `MotionKit` helpers

Every GSAP plugin — including all formerly Club GSAP plugins — is **100% free for commercial use** in the public `gsap` npm package (`gsap@3.15.1` installed by `setup:impression`). Avoid adding an `.npmrc` token, private `npm.greensock.com` registry, or third-party text-splitting package. Import specialist plugins (`DrawSVGPlugin`, `MorphSVGPlugin`, `MotionPathPlugin`, `Observer`, `Draggable`, `InertiaPlugin`, `ScrollToPlugin`, `ScrambleTextPlugin`) directly from `'gsap/<Plugin>'` (using dynamic `await import('gsap/MorphSVGPlugin')` for single-route tools so total decoded script stays inside `page-budget.json`'s `260 KB` budget, or `300 KB` with `--webgl`). Consult [GreenSock's official `gsap-skills`](https://github.com/greensock/gsap-skills) (MIT) for extended plugin options.

`registerMotion((kit) => ...)` in `src/lib/motion.ts` passes these `MotionKit` helpers to your site motion module:

| `MotionKit` member | Purpose |
| --- | --- |
| `gsap`, `ScrollTrigger`, `SplitText`, `CustomEase`, `Flip` | Core engine + pre-registered free plugins with `gsap.ticker.lagSmoothing(0)` synchronized to Lenis |
| `reducedMotion` | `true` when `prefers-reduced-motion: reduce` matches |
| `scrollState` & `onScrollVelocity(cb)` | Live `{ velocity, direction, progress }` fed by `SmoothScroll.astro` (`baseline:lenis`) or native scroll fallback; returns an unsubscribe cleanup |
| `pointerTo(target, prop, duration?, ease?)` | Thin `gsap.quickTo()` helper for 60fps cursor tracking without per-move tween allocation |
| `magnetic(el, options?)` & `cursorFollower(follower, options?)` | Zero-allocation `gsap.quickTo()` tactile pull and cursor-following indicator helpers (auto-guarded on `(hover: hover) and (pointer: fine)`, reduced motion, and `?_edit`, with cached `DOMRect` and automatic lifecycle cleanup) |
| `curtainStack(over, options?)` | Scrubs `[data-curtain-under-plane]` recession (`yPercent` + `scale`) inside the preceding band while flattening `.curtain-stack` top border radii as the overlapping curtain reaches the top of the viewport |
| `apertureExpand(target, options?)` | Scrubs rounded `clipPath` inset expansion (`inset(3.5% 3.8% round 2.5rem)` -> full bleed, plus inner `[data-aperture-media]` scale `<= 1.08 -> 1`), skipping the entry clip when the trigger starts inside the top `85%` of the first viewport |
| `groundShift(section, options?)` | Scrubs a single pixel-normalized enter -> open hold -> exit tuck `clipPath` timeline across long or short tonal bands, keeping first-fold sections open on entry |
| `zSandwich(stage, options?)` | Scrubs counter-gliding X and Y depth planes (`back`, `subject` cutout with scale progression, and `front` HUD) across `1 - holdShare` plus a `1.5%` settle drift on `(min-width: 64rem)` |
| `stageBeats(stage, beats, options?)` | Distributes weighted scroll beats across `1 - holdShare`, invokes `beat.enter(tl, beatStart, beatDur)`, and crossfades sequential `beat.caption` targets (`1 -> 0` before the boundary, `0 -> 1` after) with zero mid-fade text overlap |
| `tuning`, `scrubValue(base)`, `parallaxValue(base)` | Live `--motion-scrub`, `--motion-parallax`, and `--lenis-lerp` multipliers updated whenever the owner drags Tune sliders in `npm run design:review` (`baseline:tune`) |
| `isIncomingMorph(target?)` | `true` when `[data-vt-morphed]` or active `view-transition-name` indicates an incoming shared-element View Transition so arrival timelines skip hiding morphed elements |

## 3. Showcase mediums beyond flat rectangular photo boxes

Match the selected showcase references' actual visual mediums rather than substituting flat CSS cards:

- **Atmospheric muted video plates (`<AmbientVideo>`):** stage clean `.mp4` or `.webm` loops through `npm run media:prepare -- --source <clip> --out <stage> --preset preserve --reason "Muted atmospheric hero plate"` (magic-byte verified) and render `<AmbientVideo src={...} poster={posterAsset} alt="..." priority />`. It paints the optimized `<ResponsiveImage>` poster immediately for LCP, `prefers-reduced-motion: reduce`, `saveData`, and `?_edit`, lazy-hydrates video sources via `IntersectionObserver`, pauses offscreen, and supports `controls` for WCAG 2.2.2 pause/play.
- **Token- and photo-coupled WebGL fragment shaders (`<ShaderSurface>`):** render `<ShaderSurface preset="glass" image={heroPhoto} alt="..." priority focus="50% 45%" />` for optical photo refraction, rigged sway, or scroll wipes (`refract`, `glass`, `ripple`, `rig` with `rigAmplitude`, `wipe` with `wipeProgress`, backed by a zero-LCP-penalty `<ResponsiveImage>` underlay that stays visible with zero WebGL contexts under `prefers-reduced-motion: reduce`), or `<ShaderSurface preset="caustics" speed={0.8} intensity={0.9} persistId="ground-shader" />` (`caustics`, `wash`, `cloth`, `grain`, or a custom `fragment` GLSL string) for living atmospheric grounds. Zero npm dependencies, 1x1 canvas OKLCH token resolution (`--color-page`, `--color-surface`, `--color-action`), lazy off-screen WebGL hydration (`240px` rootMargin) with 8-context off-screen LRU hibernation (12-context hard cap plus DOM WebGL canvas recycling pool) and synchronous scroll/Lenis rehydration, coupled automatically to `baseline:lenis` scroll velocity and fine-pointer velocity, DPR-capped at `1.5`, and persisting across `<ClientRouter />` swaps when `persistId` is set (keeping concurrent active GPU surfaces within `audit:motion`'s `<= 2` WebGL / `<= 3` combined plate budget).
- **Real-room and studio alpha cutouts (`design:craft -- aperture`):** extract foreground architecture, furniture, vessels, garments, or dishes from real photography with `npm run design:craft -- aperture <photo> --mode room --backend auto --subject "<noun>" --contact-shadow` (`--backend auto` tries lazy-cached local ONNX matting in `%LOCALAPPDATA%/baseline-onnx` or `~/.cache/baseline-onnx` via `--install-onnx`, then `GEMINI_API_KEY` segmentation when set, then offline edge flood-fill, all passing through alpha feathering, edge decontamination, and contact-shadow plate assembly).
- **Floating preview indexes (`<IndexList preview previewMode="floating" vtTitle />`):** replace uniform thumbnail card grids and secondary `<dl>` tables with hairline rows whose floating image plate follows the cursor with critically damped 60fps easing.
- **Two-ink prints (`design:craft -- ink`) and anti-banding grounds (`design:craft -- gradient`):** tactile halftone separations and dithered stage grounds.

## 4. Head gate, transform ownership, and modular `MotionKit` recipes

`MotionHead.astro` adds `html.motion-prep` synchronously before first paint when motion is allowed outside `?_edit` mode, hiding `[data-motion-opening]:not([data-vt-morphed], [style*="view-transition-name"])` until `initMotion()` runs your `registerMotion()` callback and sets `html[data-motion-ready="true"]` (backed by a `2200ms` CSS safety fallback so `1.2s` to `1.8s` arrivals never clip early and failed scripts never strand content invisible; under `prefers-reduced-motion: reduce`, `initMotion()` also kills any stray `ScrollTrigger`s, settles finite tweens to `1`, pauses infinite loops, and clears `[data-motion-opening]` inline styles after registrars run).

### Five GSAP execution rules that prevent runtime glitches

1. **Set initial transform offsets in `gsap.set()`, never in CSS alongside `xPercent` / `yPercent` (`transform-percent-double-offset`):** writing `.line { transform: translateY(100%); }` in CSS and then animating `gsap.to('.line', { yPercent: 0 })` leaves the initial pixel `matrix()` translation active alongside `0%`, stranding text displaced offscreen (`audit:motion` flags `transform-percent-double-offset`). Keep CSS transform-free at rest and set initial offsets via `gsap.set()` or `gsap.from()` inside `registerMotion()`.
2. **Separate opening transforms from `ScrollTrigger` targets:** avoid animating `transform` on the same DOM node from two tweens (`tween-conflict-snap`), and never pass `clearProps: 'transform'` on an element controlled by `ScrollTrigger`. Put `[data-hero-scrub]` on an outer wrapper and `[data-motion-opening]` on inner elements.
3. **Keep `SplitText` headings split-safe on all four edges:** set `text-wrap: auto` on `[data-split-heading]` targets, add descender and glyph-overhang padding on `.split-line-mask` (`padding-block-end: 0.14em; margin-block-end: -0.14em; padding-inline: 0.04em 0.08em; margin-inline: -0.04em -0.08em`), and return the tween from `onSplit(self)` with `autoSplit: true`.
4. **Stage full-bleed `100svh` sticky viewports cleanly on `1280x800` and `1440x900` (`CLS = 0`):** use CSS `position: sticky; inset-block-start: 0; block-size: 100svh; overflow: clip;` under `Header: overlay` (or offset by `var(--header-height, 0px)` under a solid sticky bar), stack multi-plate media in one grid cell (`grid-area: 1 / 1`) with `data-audit-crop-ok` on full-bleed cover plates, and dock HUD captions in normal flow (`grid-area: 1 / 1; align-self: end`) rather than shrinking the visual into a `min(46svh, 27rem)` box.
5. **Use `opacity: 0` (not `autoAlpha: 0`) on `[data-motion-row]` batch reveals and clear it inside `Flip` filters:** `autoAlpha: 0` sets `visibility: hidden` and breaks keyboard `Tab` order; clear `{ opacity: 1, y: 0, clearProps: 'visibility' }` on matched filter items before `Flip.from(..., { onComplete: () => ScrollTrigger.refresh() })`.

```css
@layer components {
  [data-split-heading],
  [data-section-split] {
    text-wrap: auto;
  }

  [data-split-heading] .split-line-mask,
  [data-section-split] .split-line-mask {
    padding-block-end: 0.14em;
    margin-block-end: -0.14em;
    padding-inline: 0.04em 0.08em;
    margin-inline: -0.04em -0.08em;
  }

  /* Full-bleed 100svh flagship stage with corner HUD overlay and stacked plates. */
  @media (min-width: 64rem) {
    .showcase-pin-track {
      block-size: 280svh;
    }

    .showcase-pin-stage {
      position: sticky;
      inset-block-start: 0;
      block-size: 100svh;
      overflow: clip;
      display: grid;
    }
  }

  .showcase-pin-stage > [data-stage-plate],
  .showcase-pin-stage > .showcase-hud {
    grid-area: 1 / 1;
  }

  .showcase-hud {
    align-self: end;
    z-index: var(--z-layer-3, 3);
    padding: var(--spacing-section-m, 2.5rem);
  }

  /* 3-plane Z-axis sandwich: monumental type behind foreground alpha cutout. */
  [data-z-sandwich] {
    position: relative;
    display: grid;
    align-items: center;
    overflow: clip;
  }

  [data-z-sandwich] > [data-z-plane] {
    grid-area: 1 / 1;
  }

  [data-z-plane="back"] { z-index: var(--z-layer-1, 1); }
  [data-z-plane="subject"] { z-index: var(--z-layer-2, 2); pointer-events: none; }
  [data-z-plane="front"] { z-index: var(--z-layer-3, 3); }

  /* Multi-beat captions stack in normal flow for no-JS, narrow screens, and reduced motion;
     share one cell only when desktop GSAP stageBeats() is mounted. */
  .showcase-beats {
    display: grid;
    gap: var(--spacing-xs, 0.75rem);
  }

  @media (min-width: 64rem) and (prefers-reduced-motion: no-preference) {
    html[data-motion-ready="true"] .showcase-beats > [data-beat-caption] {
      grid-area: 1 / 1;
    }
  }

  .parallax-frame {
    position: relative;
    overflow: clip;
    aspect-ratio: 16 / 10;
  }

  .parallax-frame > picture,
  .parallax-frame > img {
    position: absolute;
    inset-inline: 0;
    inset-block-start: -7%;
    inline-size: 100%;
    block-size: 114%;
    max-inline-size: none;
    object-fit: cover;
  }
}
```

Compose only the `MotionKit` recipes that serve your recorded five-act thesis inside `src/lib/site-motion.ts` (imported once from `Base.astro`):

```ts
// src/lib/site-motion.ts — compose only the mechanisms your brief's 5-act thesis selects
import { registerMotion } from './motion';

registerMotion(({
  gsap,
  ScrollTrigger,
  SplitText,
  CustomEase,
  Flip,
  reducedMotion,
  onScrollVelocity,
  pointerTo,
  magnetic,
  cursorFollower,
  curtainStack,
  apertureExpand,
  groundShift,
  zSandwich,
  stageBeats,
  scrubValue,
  parallaxValue,
  isIncomingMorph,
}) => {
  const cleanups: Array<() => void> = [];
  const worldEase = CustomEase.create('world-out', '0.22, 1, 0.36, 1');

  if (reducedMotion) return () => {};

  // Act I: Theatrical 1.4s arrival (morph-safe across Cross-Document View Transitions)
  const heroHeading = document.querySelector<HTMLElement>('[data-motion-opening][data-split-heading]');
  const heroMedia = document.querySelector<HTMLElement>('[data-motion-opening][data-hero-media]');
  if (heroMedia && !isIncomingMorph(heroMedia)) {
    gsap.fromTo(
      heroMedia,
      { opacity: 1, clipPath: 'inset(12% 0% 0% 0%)' },
      { clipPath: 'inset(0% 0% 0% 0%)', duration: 1.35, ease: worldEase, overwrite: 'auto' },
    );
  }
  if (heroHeading && !isIncomingMorph(heroHeading)) {
    gsap.set(heroHeading, { opacity: 1 });
    SplitText.create(heroHeading, {
      type: 'lines, words',
      mask: 'lines',
      autoSplit: true,
      aria: 'auto',
      onSplit(self) {
        self.masks?.forEach((m) => m.classList.add('split-line-mask'));
        return gsap.from(self.lines, {
          yPercent: 108,
          duration: 1.2,
          stagger: 0.075,
          ease: worldEase,
          overwrite: 'auto',
        });
      },
    });
  }

  // Act I-B: Hero scroll-out handoff scaled by live --motion-scrub & --motion-parallax Tune tokens
  const heroStage = document.querySelector<HTMLElement>('[data-hero-stage]');
  if (heroStage) {
    const backdrop = heroStage.querySelector<HTMLElement>('[data-hero-scrub="backdrop"]');
    const copy = heroStage.querySelector<HTMLElement>('[data-hero-scrub="copy"]');
    const tl = gsap.timeline({
      scrollTrigger: { trigger: heroStage, start: 'clamp(top top)', end: 'bottom top', scrub: scrubValue(0.45) },
    });
    if (backdrop) tl.to(backdrop, { yPercent: () => parallaxValue(14), ease: 'none' }, 0);
    if (copy) tl.to(copy, { yPercent: () => parallaxValue(-9), ease: 'none' }, 0);
  }

  // Act I-B -> Act II: Rising curtain overlap + multi-beat counter-gliding [data-z-sandwich] stage
  for (const over of gsap.utils.toArray<HTMLElement>('[data-curtain-stack]')) {
    curtainStack(over);
  }

  const sandwich = document.querySelector<HTMLElement>('[data-z-sandwich]');
  if (sandwich) {
    zSandwich(sandwich);
    const beatCaptions = gsap.utils.toArray<HTMLElement>('[data-beat-caption]', sandwich);
    if (beatCaptions.length >= 2) {
      stageBeats(
        sandwich,
        beatCaptions.map((caption) => ({ caption })),
      );
    }
  }

  // Act III: Aperture breaks, pixel-normalized ground shifts, velocity tension, and parallax frames
  for (const plate of gsap.utils.toArray<HTMLElement>('[data-aperture-expand]')) {
    apertureExpand(plate);
  }
  for (const band of gsap.utils.toArray<HTMLElement>('[data-ground-shift]')) {
    groundShift(band);
  }

  // Act III: Velocity-coupled kinetic tension + supporting parallax frames
  const velocityTarget = document.querySelector<HTMLElement>('[data-velocity-skew]');
  if (velocityTarget) {
    const skewTo = pointerTo(velocityTarget, 'skewY', 0.35, 'power3');
    cleanups.push(
      onScrollVelocity(({ velocity }) => {
        skewTo(gsap.utils.clamp(-3.5, 3.5, velocity * 0.002));
      }),
    );
  }

  for (const frame of gsap.utils.toArray<HTMLElement>('.parallax-frame')) {
    const media = frame.querySelector<HTMLElement>('picture, img, video');
    if (!media) continue;
    gsap.fromTo(
      media,
      { yPercent: () => parallaxValue(-7) },
      {
        yPercent: () => parallaxValue(7),
        ease: 'none',
        scrollTrigger: { trigger: frame, start: 'clamp(top bottom)', end: 'clamp(bottom top)', scrub: true },
      },
    );
  }

  // Act IV: Fine-pointer magnetic controls, cursor follower, and Flip filter safety
  for (const cta of gsap.utils.toArray<HTMLElement>('[data-magnetic]')) {
    magnetic(cta, { strengthX: 12, strengthY: 8 });
  }
  const follower = document.querySelector<HTMLElement>('[data-cursor-follower]');
  if (follower) {
    cursorFollower(follower, { scope: follower.closest('section') ?? undefined });
  }

  for (const group of gsap.utils.toArray<HTMLElement>('[data-flip-group]')) {
    const onClick = (event: Event) => {
      const trigger = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-flip-trigger]') : null;
      if (!trigger) return;
      const items = gsap.utils.toArray<HTMLElement>('[data-flip-item]', group);
      const state = Flip.getState(items);
      const filterValue = trigger.dataset.flipTrigger ?? 'all';
      for (const item of items) {
        const match = filterValue === 'all' || (item.dataset.flipCategory ?? '').split(/\s+/).includes(filterValue);
        item.hidden = !match;
        if (match) gsap.set(item, { opacity: 1, y: 0, clearProps: 'visibility' });
      }
      Flip.from(state, { duration: 0.48, ease: worldEase, nested: true, onComplete: () => ScrollTrigger.refresh() });
    };
    group.addEventListener('click', onClick);
    cleanups.push(() => group.removeEventListener('click', onClick));
  }

  return () => {
    for (const fn of cleanups) fn();
  };
});
```

## 5. Stage 4.5 Kinetic Sandbox (two live Astro variants + Tune checkpoint), then Stage 5 full-route rollout

On `Motion Tier: impression`, standalone static HTML mockups in `audit/visual-concepts/` cannot prove real GSAP timing, ticker-coupled Lenis inertia, `<AmbientVideo>`, or `<ShaderSurface>`. Fold direction comparison directly into **two live Astro variants inside the Stage 4.5 Kinetic Sandbox**:

1. **Build two structurally distinct live Astro sandbox variants (Act I + Act II):** right after `/_styleguide` token calibration and `npm run setup:impression -- --target . --apply`, deal borderless showcase layout grammars via `npm run design:layout -- --tier impression --avoid <prior-ids>` and build the site shell plus two distinct Act I Hero + Act II Flagship Stage variants on live local Astro routes (or via `design:review` section remix variants `A` and `B`) using real copy, real prepared mediums (`<AmbientVideo>`, `<ShaderSurface preset="glass|refract|ripple" image={...}>`, `design:craft -- aperture --mode room` cutouts), and two candidate kinetic postures. Leave lower sections unbuilt until the winning sandbox variant is chosen.
2. **Run deterministic wheel-scroll glitch detection:** run `npm run audit:motion -- --base <origin> --routes /` to catch FOUC flashes (`hero-fouc-flash`), CSS-vs-GSAP double transform offsets (`transform-percent-double-offset`), transform collisions (`tween-conflict-snap`), dead pinned scroll plateaus (`sticky-dead-zone`), single-beat static pins (`single-beat-pin`), bisected `[data-z-sandwich]` display words (`z-sandwich-word-bisection`), laptop-height pinned clipping at `1280x800` (`pinned-stage-clip`), releasing stage header collisions (`sticky-header-slice`), multi-column dead voids and root void-exemption misuse (`asymmetric-column-void`), concurrent WebGL/video overloads (`gpu-surface-budget`), wheel `rAF` stalls (`frame-pacing-jank`), unrevealed `Flip` + `batch()` filter items (`interactive-filter-stuck`), text overlaps, blurry mid-scroll upscaling (`dynamic-soft-photo`), and stuck reduced-motion states.
3. **Capture and read the wheel filmstrip:** run `npm run record:motion -- --base <origin> --route / --wheel --filmstrip audit/motion/sandbox-strip.png` and inspect every frame sequentially to confirm that entry, progression, peak, hold, and exit frames show coordinated multi-plane movement without frozen screens or snaps.
4. **Calibrate physics live in `npm run design:review`:** serve the sandbox through `npm run design:review -- serve --proxy http://127.0.0.1:<port> --open`, dial the built-in **Motion scrub** (`--motion-scrub`), **Motion parallax** (`--motion-parallax`), and **Lenis lerp** (`--lenis-lerp`) Tune sliders alongside **Pause/Resume** across `1440`, `1366x768`, and `390`, check `prefers-reduced-motion: reduce`, and bake the winning token values into `:root` in `src/styles/global.css`.
5. **Roll out Acts III, IV, and V across lower sections and secondary routes in Stage 5:** import `src/lib/site-motion.ts` once in `Base.astro` so primary and secondary routes share one grammar, build lower bands (`IndexList preview previewMode="floating" vtTitle`, `.parallax-frame`, `[data-band-curtain]`), close showcase routes with the **Act V Closing Curtain**, and verify every route.

## 6. Routing, WebGL, and scroll flags (`--no-lenis`, `--transitions`, `--webgl`, `--interlude-src`, `--css-scene`)

Record non-default runtime flags in the Art Direction Record (`audit:composition` checks Lenis, `PageCurtain` / Interlude, and motion deltas against the recorded `Motion Tier` line):

### Default smoothed wheel scroll (`--lenis` on by default, `--no-lenis` opt-out)

`npm run setup:impression -- --target . --apply` (or explicit `--lenis`) installs `lenis@1.3.28` and wires `SmoothScroll.astro` (`autoRaf: false` driven by `gsap.ticker`; see [smooth scroll](smooth-scroll.md)). When a hybrid site puts dense forms, timetables, or fast reference scanning ahead of narrative scroll inertia, pass `--no-lenis` and record `"no Lenis"` in the Art Direction Record.

### Cross-page routing: default MPA View Transitions vs. `--transitions` (`<PageCurtain />` + `<ClientRouter />`)

Default `impression` sites keep zero-bundle MPA Cross-Document View Transitions (`SiteShell transitionStyle` + `src/lib/page-transition-script.ts`), where `MotionHead.astro` and `isIncomingMorph()` automatically exempt `[data-vt-morphed]` elements from FOUC hiding so card-to-hero and floating-`IndexList`-to-hero morphs land cleanly.

When a multi-route showcase uses a persistent WebGL `<ShaderSurface persistId="...">`, persistent ambient audio/video, or a scripted GSAP wipe across `<ClientRouter />`, scaffold the self-contained `<PageCurtain />` (zero external repository clone required):

```bash
npm run setup:impression -- --target . --transitions --apply
```

Mount `<ClientRouter slot="head" />` and `<PageCurtain slot="body-start" />` in `Base.astro` (setting `pageTransitions="none" prefetch="off"` on `SiteShell`). `PageCurtain.astro` (~3 KB, `transition:persist="baseline-page-curtain"`) runs a clean GSAP cover/reveal across swaps, steps aside automatically for shared-element `[data-vt-card]` morph links, `?_edit`, and `prefers-reduced-motion: reduce`, aborts cleanly on rapid clicks, and emits `page-curtain:idle` so `SmoothScroll.astro` resumes seamlessly. External Codrops Interlude themes remain supported via `--interlude-src ../interlude-src --transition curtain` when a brief explicitly calls for them.

### Extended WebGL budget (`--webgl`) and pure-CSS sticky stages (`--css-scene`)

- **`--webgl`:** when a showcase layers 3D meshes or custom OGL geometry beyond zero-dependency `<ShaderSurface>`, run `npm run setup:impression -- --target . --webgl --apply` to install `ogl@1.0.11` and raise `page-budget.json` `scriptKB` from `260` to `300`. Multi-card 3D showcases keep to **one** shared offscreen `WebGLRenderer` blitted (`ctx.drawImage(offscreenCanvas, ...)`) to visible 2D `<canvas>` targets inside `IntersectionObserver` + `astro:before-swap` disposal so pages stay under browser WebGL context caps (8–16 contexts). For scroll-guided software/product showcase stages, follow [live-product.md](live-product.md).
- **`--css-scene`:** when a section prefers a zero-JS CSS scroll-timeline sticky stage (`@supports (animation-timeline: view())`), run `npm run setup:impression -- --target . --css-scene --apply` to scaffold `PinnedScene.astro` using separate `animation-*` longhands, `var(--header-height, 0px)` sticky clearance, inactive-plate `visibility: hidden` focus safety, a release-phase `.impression-scene__title` fade (`sticky-header-slice` guard), and an `#emdash-toolbar` visual-editor stacked fallback.

## Verification before handoff

1. Run `audit:motion` across **every built route** (`node scripts/audit-motion.mjs --base <origin> --routes <all-routes>`), and capture a 12-frame full-page wheel filmstrip on primary routes (`npm run record:motion -- --base <origin> --route / --wheel --filmstrip audit/motion/full-strip.png --filmstrip-frames 12`) to confirm five-act continuity from the hero through the Act V Closing Curtain.
2. Run `npm run audit:composition -- --base <origin> --routes <routes>` (`STUDIO_LEVEL` element-count targets are retired on `impression`, while active scroll-driven deltas, `[data-z-sandwich]` legibility, `<dl>` ledger restraint, and Act V Closing Curtain craft are verified).
3. Run `npm run check:quality -- --base <origin> --routes <routes> --only script-weight,first-viewport-hidden,first-viewport-scroll-motion` to confirm the `260 KB` (`300 KB` with `--webgl`) decoded script budget and `2200ms` opening paint guarantees hold.
4. Run a 4× CPU throttle load check on primary routes via `npm run audit:page -- --cpu-rate 4 --url <origin>/ --out .emdash/checks/<run>` (measuring initial load, transfer, and render cost under CPU pressure; use `audit:motion` or Playwright CDP `Emulation.setCPUThrottlingRate({ rate: 4 })` when probing live wheel-scroll and stage-transition frame pacing).
