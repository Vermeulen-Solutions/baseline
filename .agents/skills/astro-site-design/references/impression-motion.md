# Impression tier: studio-grade GSAP choreography

Read this when the Art Direction Record selects `Motion Tier: impression` (the default tier for flagship studios, agencies, portfolios, product launches, hospitality venues, and brand sites). On `impression`, motion is a continuous spatial and typographic architecture across the entire site rather than either a noisy widget soup or a static brochure with one pinned box in the middle. Every route follows **one subject-specific Motion Thesis and physics grammar** proven first in the **Stage 4.5 Kinetic Sandbox** and carried across lower sections, interactive states, and secondary routes.

## Tier boundaries

- **`task`:** utility, documentation, directories, dashboards, and schedules. Keep pages still and direct; omit GSAP scroll choreography, Lenis, and Interlude.
- **`editorial`:** long-form publications, monographs, and reading rooms. Use display-to-body contrast, tonal ground cuts, and pure-CSS scroll-driven staging (`@supports (animation-timeline: view())`) on native scroll unless the record documents a scroll-smoothing dependency decision.
- **`impression`:** scaffold `src/lib/motion.ts`, the synchronous FOUC-free `MotionHead` gate, and `page-budget.json` (`scriptKB: 200`) with `npm run setup:impression -- --target . --apply`. Deliver a four-act page-wide kinetic arc under one signature easing curve and physics grammar across primary and secondary routes; `--lenis`, `--interlude-src`, and `--css-scene` stay explicit opt-in add-ons.
- **`custom`:** bespoke fixed-stage 2.5D worlds, WebGL/Three.js scenes, or stark zero-motion manifestos per [capability routing](../../site-art-direction/references/capability-routing.md).

Core UI controls (`<details>`, `<dialog>`, menus, disclosures, forms) stay functional without JavaScript and follow [interaction-motion.md](interaction-motion.md). Under `prefers-reduced-motion: reduce`, or when script is disabled, every word and image paints immediately in its settled readable layout.

## Two failure modes to refuse on `impression`

Studio showcase sites on [GSAP Showcase](https://gsap.com/showcase/) reject two opposite traps:

- **No disconnected template widget soup:** do not stamp the default `left-copy + right-4:3-photo 3-step sticky slideshow` (`data-plate="1..3"`), `[data-roll]` text rollers, odometer number counters, unearned `01 / 02 / 03` backdrop numerals, and `cqi` footer wordmarks together onto every site. Reserve counters, lot codes, and numerals strictly for subjects whose real artefacts carry them (catalogue registers, race bibs, hardware tolerances, architectural drawings).
- **No 80%-static motion starvation:** having one signature centerpiece peak prevents two competing gimmicks, not page-wide motion continuity. Do not ship a flat `{ opacity: 0, y: 18 }` hero fade, one isolated pinned middle widget (or a pinned viewport where 85% of the screen sits frozen while one thin SVG line moves), four dead static HTML bands below it, and zero choreography on secondary routes.

## 1. Author a Four-Act Motion Thesis (one physics grammar across the whole site)

Before writing page templates, lock **one signature `CustomEase` curve** matched to the subject's physical mass (for example `CustomEase.create('world-out', '0.22, 1, 0.36, 1')` for architectural weight or `'0.16, 1, 0.3, 1'` for machined precision, replacing generic `power3.out` defaults) and design how that grammar plays across **four coordinated acts**:

1. **Act I: Monumental opening stage, multi-beat FOUC-free arrival, and hero scroll-out handoff.**
   - **Opening spatial scale (`--text-display-hero` / `.display-fit`):** calibrate the opening headline to the selected showcase references' measured `digest` display scale (`90px` to `130px` on desktop) by declaring `--text-display-hero: clamp(2.75rem, calc(1.2rem + 6.2vi), 7.5rem)` inside `@theme` (`design:tokens` exempts `--text-display*` from the `2.5x` prose ratio and supports `cqi`) or using `.display-fit`. Give `<h1>` and the lead visual unobstructed full-bleed or multi-track territory (`>= 60%` of the viewport width, or Z-layered across the visual plane) rather than caging `<h1>` inside a narrow `<= 35%` column of a five-cell bordered grid where long words clip against vertical hairlines.
   - **Opening arrival (`gsap.timeline()`, completing full visibility within `0.9s` to `1.05s` so `check:quality` `first-viewport-hidden` clears cleanly):** combine a masked `SplitText` display reveal (`type: 'lines, words', mask: 'lines', autoSplit: true`), a lead visual curtain or aperture settle (`clipPath: 'inset(10% 0% 0% 0%)'` to `'inset(0% 0% 0% 0%)'` paired with subtle inner image counter-scale `1.07` to `1` sized by layout), and a crisp datum or hairline rule draw (`scaleX: 0` to `1` with `transformOrigin: '0% 50%'`, or `DrawSVGPlugin`). Never reduce an `impression` opening to a flat four-element `opacity` + `y` block fade.
   - **Hero scroll-out handoff:** on separate outer `[data-hero-scrub]` wrappers (starting from settled rest at `scrollY = 0` with `start: 'clamp(top top)', end: 'bottom top', scrub: true`), hand the hero off spatially into Band 2 through differential multi-plane `yPercent` parallax between headline, foreground subject, and background plate, or a rising ground curtain overlap.
2. **Act II: Flagship signature kinetic centerpiece (proven in the Stage 4.5 Kinetic Sandbox).**
   - Pick **one subject-native multi-plane mechanism** from the four studio archetypes below and vary it across builds rather than defaulting every site to a horizontal card rack:
     - **Archetype A — Scrubbed full-bleed aperture / scale-curtain stage (`[data-aperture-stage]`):** a sticky viewport stage where an inset architectural or editorial plate expands smoothly to full bleed via scrubbed `clipPath: 'inset(14% 18% 14% 18%)'` to `'inset(0% 0% 0% 0%)'` (zero `soft-photo` upscaling because layout dimensions stay at `100%`) while monumental display planes part or cross-dissolve in non-overlapping ranges.
     - **Archetype B — Synchronized hardware, product, or spatial instrument (`[data-instrument-stage]`):** couple the primary visual plane (cutout layers, exploded assembly depth, macro crop framing, or lighting planes) directly to live schematics (`DrawSVGPlugin`, `MorphSVGPlugin`), interpolated telemetry (`gsap.utils.mapRange` and `snap`), and active phase states so photograph, diagram, and data move as one instrument.
     - **Archetype C — Z-sandwiched typography behind an alpha cutout (`[data-cutout-stage]`):** monumental `--text-display-hero` lettering (`z-index: var(--z-layer-1)`) gliding behind a sharp foreground transparent subject cutout prepared with `npm run design:craft -- aperture --contact-shadow` (`z-index: var(--z-layer-2)`) while a foreground datum plane (`z-index: var(--z-layer-3)`) counter-drifts.
     - **Archetype D — Horizontal gallery or specimen track (`[data-gallery-pin]` + `containerAnimation`):** reserve for four or more peer works or rooms where side-by-side comparison is the section's job; scrub the track horizontally (`ease: 'none'`, `invalidateOnRefresh: true`), attach child `ScrollTrigger`s via `containerAnimation: trackTween` for inner photo counter-drift (`xPercent: -8` to `8`) and caption/stroke reveals, and wire step buttons with `ScrollToPlugin`.
3. **Act III: Physical band transitions and supporting scroll cadence across lower sections and secondary routes.**
   - Carry the same `CustomEase` and physical character down every remaining band of the home route and across every secondary route (`/about/`, `/suites/`, `/specifications/`, detail templates) at supporting intensity:
     - **Scrubbed band-to-band curtains and photographic frame depth:** bridge tonal ground shifts with scrubbed `[data-band-curtain]` aperture reveals (`clipPath: 'inset(7% 3% 7% 3%)'` to `'inset(0% 0% 0% 0%)'` over `start: 'clamp(top 92%)', end: 'clamp(top 28%)', scrub: true`) and scrubbed inner-image parallax (`yPercent: -7` to `7` on `position: absolute; inset-block-start: -7%; block-size: 114%` media inside `aspect-ratio` `overflow: clip` frames).
     - **Section and inner-page mastheads:** `SplitText` line-masked `<h1>` and `<h2>` entrances (`start: 'clamp(top 86%)', once: true`) paired with scrubbed or self-drawing `1px` structural hairlines (`scaleX: 0` to `1`) and geometric schematic strokes (`DrawSVGPlugin`).
     - **Coordinated row, ledger, and grid cadence (`ScrollTrigger.batch()`):** batch below-the-fold specification rows, tariff registers, and index items (`interval: 0.08, batchMax: 5, start: 'top 88%', once: true`) with `overwrite: true` and instant `focusin` reveal safety for keyboard `Tab` users.
4. **Act IV: Tactile interactive micro-choreography.**
   - Animate layout, filter, tab, specimen-mode, and disclosure state changes smoothly with **`Flip`** (`Flip.getState()` before the DOM or attribute change, `Flip.from(state, ...)` right after).
   - On `@media (hover: hover) and (pointer: fine)` expressive surfaces, drive zero-allocation pointer-coupled stage parallax, spotlight, or magnetic controls with **`gsap.quickTo()`** (keeping prices, dense tables, and form inputs steady).
   - Use `Observer` or `Draggable` + `InertiaPlugin` where direct rotary, drag, or swipe manipulation serves the subject.

## 2. Free GSAP 3.15+ plugin and utility arsenal

Every GSAP plugin — including all formerly Club GSAP plugins — is **100% free for commercial use** inside the public `gsap` npm package (`gsap@3.15.1` installed by `setup:impression`). Never add an `.npmrc` token, private `npm.greensock.com` registry, or third-party text-splitting package. `src/lib/motion.ts` pre-registers `ScrollTrigger`, `SplitText`, `CustomEase`, and `Flip` and passes them into `registerMotion()`; import and `gsap.registerPlugin(...)` any additional plugin directly from `'gsap/<Plugin>'` (use dynamic `await import('gsap/MorphSVGPlugin')` when a specialist plugin runs on one route only so total decoded script stays within `page-budget.json`'s `200 KB` ceiling). For full parameter tables across plugins, consult [GreenSock's official `gsap-skills`](https://github.com/greensock/gsap-skills) (MIT).

| Plugin or helper | Import path | Studio choreography job and key options |
| --- | --- | --- |
| `ScrollTrigger` | Pre-registered in `src/lib/motion.ts` | Pinning (`pin`, `anticipatePin: 1`), `scrub` (`true` or `0.35..0.8`), `containerAnimation` (horizontal child triggers), `ScrollTrigger.batch()` (`interval`, `batchMax`), and `clamp(...)` start/end bounds |
| `SplitText` | Pre-registered in `src/lib/motion.ts` | `SplitText.create(el, { type: 'lines, words', mask: 'lines', autoSplit: true, aria: 'auto', onSplit(self) { return tween; } })` — accessible masked typography that re-splits cleanly after webfonts load or widths resize |
| `CustomEase` | Pre-registered in `src/lib/motion.ts` | `CustomEase.create('world-out', '0.22, 1, 0.36, 1')` — locks one signature cubic-bezier or SVG-path curve across all tweens on the site |
| `Flip` | Pre-registered in `src/lib/motion.ts` | `const state = Flip.getState(targets)` -> mutate DOM/classes/filters -> `Flip.from(state, { duration: 0.5, ease, scale: true, nested: true })` for seamless layout and interactive state morphs |
| `ScrollToPlugin` | `import { ScrollToPlugin } from 'gsap/ScrollToPlugin'` | `gsap.to(window, { duration: 0.7, scrollTo: { y: targetY, offsetY: headerH }, ease })` for chapter rails and pinned-track step buttons |
| `DrawSVGPlugin` | `import { DrawSVGPlugin } from 'gsap/DrawSVGPlugin'` | `gsap.fromTo(path, { drawSVG: '0% 0%' }, { drawSVG: '0% 100%' })` on geometric schematics, architectural cross-sections, and data curves (requires visible `stroke` and `stroke-width`) |
| `MorphSVGPlugin` | `import { MorphSVGPlugin } from 'gsap/MorphSVGPlugin'` | `gsap.to(path, { morphSVG: { shape: targetD, type: 'rotational', curveMode: true } })` for smooth curve, gauge, and mark transitions across mismatched point counts |
| `MotionPathPlugin` | `import { MotionPathPlugin } from 'gsap/MotionPathPlugin'` | `motionPath: { path: '#curve', align: '#curve', alignOrigin: [0.5, 0.5], autoRotate: true }` for cursors, markers, and telemetry traces riding a real SVG path |
| `Observer` | `import { Observer } from 'gsap/Observer'` | Unified wheel, touch, and pointer velocity/direction gestures (`onUp`, `onDown`, `onLeft`, `onRight`, `tolerance`) without hijacking native scroll |
| `Draggable` + `InertiaPlugin` | `import { Draggable } from 'gsap/Draggable'` + `gsap/InertiaPlugin` | Tactile rotary dials (`type: 'rotation'`), comparison scrubbers, and bounded drag reels (`bounds`, `inertia: true`) |
| `ScrambleTextPlugin` | `import { ScrambleTextPlugin } from 'gsap/ScrambleTextPlugin'` | Technical coordinate, frequency, or cipher readouts (`scrambleText: { text, chars, revealDelay }`) on hardware and telemetry briefs |
| `gsap.quickTo()` & `gsap.utils` | Built into `gsap` core | `gsap.quickTo(el, 'x', { duration: 0.35, ease: 'power3' })` for 60fps pointer tracking; `gsap.utils.pipe()`, `clamp()`, `mapRange()`, `normalize()`, `interpolate()`, `snap()`, `distribute()`, `toArray()`, and `selector(scope)` |

## 3. Visual mediums beyond flat rectangular boxes

Flat `4:3` photo boxes make even well-timed motion feel generic. Pair the Motion Thesis with visual assets that carry real spatial depth:

- **High-resolution full-bleed and parallax-ready plates:** prepared with `npm run media:prepare` and sized via `position: absolute; inset-inline: 0; inset-block-start: -7%; inline-size: 100%; block-size: 114%; object-fit: cover;` inside an `aspect-ratio` `overflow: clip` frame (never a negative `margin-block-start: -7%`, which resolves against inline width in CSS and pulls media across headings above it, and never CSS `transform: scale()` zoom, which triggers `soft-photo` and `dynamic-soft-photo` floors).
- **Transparent alpha cutouts (`aperture`):** extract clean foreground products, bottles, sculptures, dishes, or architectural details offline with `npm run design:craft -- aperture <photo> --mode studio --largest --contact-shadow` so type and planes move behind the subject.
- **Two-ink and tonal plates:** build tactile print separations with `npm run design:craft -- ink` or anti-banding stage grounds with `npm run design:craft -- gradient`.
- **Subtle atmospheric loops:** muted, compressed video or canvas textures where motion lives inside the scene itself (light on water, steam, grain, workshop sparks), paused offscreen via `IntersectionObserver` and replaced by a crisp poster frame under `prefers-reduced-motion: reduce`.
- **No hand-coded multi-part SVG illustrations:** across every lane, keep inline `<svg>` strictly for UI icons (`<= 24px`), geometric brand marks (`npm run design:craft -- sign`), architectural/technical cross-sections, and real data charts.

## 4. FOUC-free head gate, transform ownership, and studio code blueprint

Run `npm run setup:impression -- --target . --apply` to scaffold `src/lib/motion.ts`, `src/components/MotionHead.astro` (mounted inside `<head>` before body paint), and `page-budget.json` (`scriptKB: 200`). `MotionHead.astro` adds `html.motion-prep` synchronously when motion is allowed outside `?_edit` mode, hiding `[data-motion-opening]` until `initMotion()` runs your `registerMotion()` setup and sets `html[data-motion-ready="true"]` (with a `900ms` CSS safety fallback so content never stays hidden if scripts fail).

### GSAP execution rules that prevent runtime glitches

- **Separate opening transforms from `ScrollTrigger` targets:** never animate `transform` on the same DOM node with two competing tweens (`audit:motion` flags `tween-conflict-snap`), and never pass `clearProps: 'transform'` on an element controlled by `ScrollTrigger`. Put `[data-hero-scrub]` on an outer wrapper owned by `ScrollTrigger`, and `[data-motion-opening]` on inner elements owned by the load arrival timeline.
- **Keep `SplitText` headings split-safe on all four edges:** set `text-wrap: auto` on headings split by `SplitText` (`text-wrap: balance` fights line-split wrappers), add both bottom descender room (`padding-block-end: 0.14em; margin-block-end: -0.14em`) and horizontal glyph-overhang room (`padding-inline: 0.04em 0.08em; margin-inline: -0.04em -0.08em`) on masked line wrappers so `mask: 'lines'` (`overflow: clip`) never slices descenders (`g`, `y`, `p`, `j`), trailing punctuation/commas, or tight-tracked right sidebearings, and create the tween inside `onSplit(self)` returning the animation so `autoSplit: true` cleanly re-splits after webfont load or resize.
- **Size pinned and sticky stages for `1280x800` and `1366x768` laptop heights (`CLS = 0`) and stack multi-plate frames in one cell:** prefer pure CSS `position: sticky` inside a tall track section so pin mounting adds zero layout shift. Offset sticky stages below any sticky header (`inset-block-start: var(--header-height, 0px); block-size: calc(100svh - var(--header-height, 0px)); overflow: clip;` — never `overflow-x: auto` on a GSAP-scrubbed horizontal stage, which lets diagonal trackpad gestures shift native `scrollLeft`), structure inner rows as `display: grid; grid-template-rows: auto minmax(0, 1fr) auto;` (`min-block-size: 0` on the middle track), and cap inner media frames to `max-block-size: min(46svh, 27rem); inline-size: auto; max-inline-size: 100%;` (narrowing width rather than forcing `inline-size: 100%` with `object-fit: cover`) so progress bars and footer links never clip off `768px–800px` laptop viewports (`audit:motion` flags `pinned-stage-clip` at `1280x800`). When a stage cross-dissolves or `clipPath`-wipes between two or more photographs inside one frame, overlap every plate in the same coordinate space (`grid-area: 1 / 1` inside a `display: grid` frame, or `position: absolute; inset: 0` with rising `z-index`) — leaving sibling images in normal vertical block flow pushes plate 2 below the clipped frame while captions and schematics advance.
- **Obey `ScrollTrigger` hierarchy and page order:** attach `scrollTrigger` only to a top-level `gsap.timeline({ scrollTrigger })` or top-level tween (never to a child tween inside a timeline, and never nested). Register triggers in top-to-bottom DOM order (or set `refreshPriority`), animate children inside a pinned stage rather than transforming the pinned wrapper itself, and never combine `scrub` and `toggleActions` on the same trigger.
- **Use `opacity: 0` (not `autoAlpha: 0`) on `[data-motion-row]` batch reveals and clear it inside `Flip` filters:** `autoAlpha: 0` sets `visibility: hidden`, which removes unscrolled below-the-fold links, buttons, and rows from keyboard `Tab` order (preventing `focusin` reveal from firing), assistive tech, and scripted clicks. Set `gsap.set(rows, { opacity: 0, y: 20 })` on `[data-motion-row]` items (reserving `autoAlpha: 0` strictly for genuinely closed overlays or `aria-hidden="true"` inactive slides), and whenever a `[data-flip-trigger]` mutates `item.hidden = !match`, immediately run `if (match) gsap.set(item, { opacity: 1, y: 0, clearProps: 'visibility' });` so matched items gliding up into slot 1 before scrolling render at full opacity (`audit:motion` flags `interactive-filter-stuck`), calling `ScrollTrigger.refresh()` inside `Flip.from(..., { onComplete: () => ScrollTrigger.refresh() })` after the layout tween settles. Pass `immediateRender: false` whenever a later `from()` or `fromTo()` targets a property animated by an earlier tween.

```css
@layer components {
  .hero-stage {
    position: relative;
    overflow: clip;
  }

  /* SplitText targets avoid text-wrap: balance and keep descender + inline overhang room inside line masks. */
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

  /* Laptop-safe (1280x800 / 1366x768) sticky stage below any sticky header, locked with overflow: clip. */
  @media (min-width: 64rem) {
    .kinetic-pin-section {
      block-size: 280svh;
    }

    .kinetic-pin-stage {
      position: sticky;
      inset-block-start: var(--header-height, 0px);
      block-size: calc(100svh - var(--header-height, 0px));
      overflow: clip;
      display: grid;
      grid-template-rows: auto minmax(0, 1fr) auto;
    }
  }

  /* Multi-plate aperture / cross-dissolve stack: overlap sibling plates in one cell (never normal vertical block flow). */
  .aperture-stack {
    position: relative;
    overflow: clip;
    display: grid;
  }

  .aperture-stack > [data-aperture-plate] {
    grid-area: 1 / 1;
    position: relative;
    inline-size: 100%;
    block-size: 100%;
  }

  /* Parallax media uses absolute positioning inside an aspect-ratio overflow: clip frame (zero margin-collapse). */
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

```ts
// src/lib/site-motion.ts — imported once from Base.astro so primary and secondary routes share one grammar
import { DrawSVGPlugin } from 'gsap/DrawSVGPlugin';
import { gsap as coreGsap, registerMotion } from './motion';

coreGsap.registerPlugin(DrawSVGPlugin);

registerMotion(({ gsap, ScrollTrigger, SplitText, CustomEase, Flip, reducedMotion }) => {
  const cleanups: Array<() => void> = [];
  const worldEase = CustomEase.create('world-out', '0.22, 1, 0.36, 1');

  // Act IV-A: Tactile Flip filter/mode morphing (clears batch pre-hiding on matched items; works under reducedMotion)
  for (const group of gsap.utils.toArray<HTMLElement>('[data-flip-group]')) {
    const onClick = (event: Event) => {
      const trigger = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-flip-trigger]') : null;
      if (!trigger) return;
      const items = gsap.utils.toArray<HTMLElement>('[data-flip-item]', group);
      const state = reducedMotion ? null : Flip.getState(items);
      const filterValue = trigger.dataset.flipTrigger ?? 'all';
      for (const btn of group.querySelectorAll<HTMLElement>('[data-flip-trigger]')) {
        btn.setAttribute('aria-pressed', String(btn === trigger));
      }
      for (const item of items) {
        const match = filterValue === 'all' || (item.dataset.flipCategory ?? '').split(/\s+/).includes(filterValue);
        item.hidden = !match;
        if (match && !reducedMotion) gsap.set(item, { opacity: 1, y: 0, clearProps: 'visibility' });
      }
      if (state) {
        Flip.from(state, {
          duration: 0.48,
          ease: worldEase,
          scale: false,
          nested: true,
          onEnter: (els) => gsap.fromTo(els, { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.35, ease: worldEase }),
          onComplete: () => ScrollTrigger.refresh(),
        });
      }
    };
    group.addEventListener('click', onClick);
    cleanups.push(() => group.removeEventListener('click', onClick));
  }

  if (reducedMotion) {
    return () => {
      for (const fn of cleanups) fn();
    };
  }

  // Act I-A: Multi-beat FOUC-free opening choreography (completes <= 1.0s)
  const heroHeading = document.querySelector<HTMLElement>('[data-motion-opening][data-split-heading]');
  const heroMedia = document.querySelector<HTMLElement>('[data-motion-opening][data-hero-media]');
  const heroMeta = gsap.utils.toArray<HTMLElement>('[data-motion-opening]:not([data-split-heading]):not([data-hero-media])');
  const heroRules = gsap.utils.toArray<HTMLElement>('[data-hero-rule]');

  const openTl = gsap.timeline({ defaults: { ease: worldEase } });
  if (heroMedia) {
    openTl.fromTo(
      heroMedia,
      { opacity: 1, clipPath: 'inset(10% 0% 0% 0%)' },
      { clipPath: 'inset(0% 0% 0% 0%)', duration: 0.9, overwrite: 'auto' },
      0,
    );
  }
  if (heroHeading) {
    gsap.set(heroHeading, { opacity: 1 });
    SplitText.create(heroHeading, {
      type: 'lines, words',
      mask: 'lines',
      linesClass: 'split-line',
      autoSplit: true,
      aria: 'auto',
      onSplit(self) {
        self.masks?.forEach((m) => m.classList.add('split-line-mask'));
        return gsap.from(self.lines, {
          yPercent: 108,
          duration: 0.82,
          stagger: 0.065,
          ease: worldEase,
          overwrite: 'auto',
        });
      },
    });
  }
  if (heroRules.length) {
    openTl.fromTo(heroRules, { scaleX: 0, transformOrigin: '0% 50%' }, { scaleX: 1, duration: 0.7, stagger: 0.06 }, 0.14);
  }
  if (heroMeta.length) {
    openTl.fromTo(heroMeta, { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.68, stagger: 0.06, overwrite: 'auto' }, 0.18);
  }

  // Act I-B: Hero scroll-out handoff on separate outer wrappers (settled at scrollY = 0)
  const heroStage = document.querySelector<HTMLElement>('[data-hero-stage]');
  const heroBackdrop = heroStage?.querySelector<HTMLElement>('[data-hero-scrub="backdrop"]');
  const heroCopyPlane = heroStage?.querySelector<HTMLElement>('[data-hero-scrub="copy"]');
  if (heroStage && (heroBackdrop || heroCopyPlane)) {
    const handoff = gsap.timeline({
      scrollTrigger: {
        trigger: heroStage,
        start: 'clamp(top top)',
        end: 'bottom top',
        scrub: true,
      },
    });
    if (heroBackdrop) handoff.to(heroBackdrop, { yPercent: 14, ease: 'none' }, 0);
    if (heroCopyPlane) handoff.to(heroCopyPlane, { yPercent: -8, ease: 'none' }, 0);
  }

  // Act II: Choose ONE flagship centerpiece mechanism suited to the brief (do not build all three on one page):

  // Option A — Scrubbed full-bleed aperture expansion + parting display planes (CLS = 0, zero soft-photo upscale)
  const apertureSection = document.querySelector<HTMLElement>('[data-aperture-section]');
  if (apertureSection && window.matchMedia('(min-width: 64rem)').matches) {
    const plate = apertureSection.querySelector<HTMLElement>('[data-aperture-plate]');
    const leftWord = apertureSection.querySelector<HTMLElement>('[data-aperture-word="left"]');
    const rightWord = apertureSection.querySelector<HTMLElement>('[data-aperture-word="right"]');
    const tl = gsap.timeline({
      scrollTrigger: { trigger: apertureSection, start: 'top top', end: 'bottom bottom', scrub: 0.45 },
    });
    if (plate) tl.fromTo(plate, { clipPath: 'inset(14% 18% 14% 18%)' }, { clipPath: 'inset(0% 0% 0% 0%)', ease: 'none' }, 0);
    if (leftWord) tl.to(leftWord, { xPercent: -14, ease: 'none' }, 0);
    if (rightWord) tl.to(rightWord, { xPercent: 14, ease: 'none' }, 0);
  }

  // Option B — Z-sandwiched display plane behind an alpha cutout + synchronized DrawSVG callouts
  const cutoutSection = document.querySelector<HTMLElement>('[data-cutout-section]');
  if (cutoutSection && window.matchMedia('(min-width: 64rem)').matches) {
    const backDisplay = cutoutSection.querySelector<HTMLElement>('[data-cutout-plane="back"]');
    const frontSubject = cutoutSection.querySelector<HTMLElement>('[data-cutout-plane="subject"]');
    const callouts = gsap.utils.toArray<SVGGeometryElement>('[data-cutout-callout]', cutoutSection);
    const tl = gsap.timeline({
      scrollTrigger: { trigger: cutoutSection, start: 'top top', end: 'bottom bottom', scrub: 0.45 },
    });
    if (backDisplay) tl.fromTo(backDisplay, { xPercent: 8 }, { xPercent: -8, ease: 'none' }, 0);
    if (frontSubject) tl.fromTo(frontSubject, { yPercent: 6 }, { yPercent: -4, ease: 'none' }, 0);
    if (callouts.length) tl.fromTo(callouts, { drawSVG: '0% 0%' }, { drawSVG: '0% 100%', stagger: 0.12, ease: 'none' }, 0.15);
  }

  // Option C — Pure-sticky horizontal gallery track + containerAnimation inner parallax (for 4+ peer works)
  const pinSection = document.querySelector<HTMLElement>('[data-gallery-section]');
  const pinStage = pinSection?.querySelector<HTMLElement>('[data-gallery-pin]');
  const track = pinStage?.querySelector<HTMLElement>('[data-gallery-track]');
  if (pinSection && pinStage && track && window.matchMedia('(min-width: 64rem)').matches) {
    const travel = () => Math.max(0, track.scrollWidth - pinStage.clientWidth);
    const trackTween = gsap.to(track, {
      x: () => -travel(),
      ease: 'none',
      scrollTrigger: {
        trigger: pinSection,
        start: 'top top',
        end: 'bottom bottom',
        scrub: 0.45,
        invalidateOnRefresh: true,
      },
    });
    for (const plate of gsap.utils.toArray<HTMLElement>('[data-gallery-plate]', track)) {
      const innerImg = plate.querySelector<HTMLElement>('[data-plate-parallax]');
      if (innerImg) {
        gsap.fromTo(
          innerImg,
          { xPercent: -6 },
          {
            xPercent: 6,
            ease: 'none',
            scrollTrigger: { trigger: plate, containerAnimation: trackTween, start: 'left right', end: 'right left', scrub: true },
          },
        );
      }
    }
  }

  // Act III: Physical band curtains & supporting scroll cadence across lower bands and secondary routes
  for (const curtain of gsap.utils.toArray<HTMLElement>('[data-band-curtain]')) {
    gsap.fromTo(
      curtain,
      { clipPath: 'inset(7% 3% 7% 3%)' },
      {
        clipPath: 'inset(0% 0% 0% 0%)',
        ease: 'none',
        scrollTrigger: { trigger: curtain, start: 'clamp(top 92%)', end: 'clamp(top 28%)', scrub: true },
      },
    );
  }

  for (const heading of gsap.utils.toArray<HTMLElement>('[data-section-split]')) {
    SplitText.create(heading, {
      type: 'lines',
      mask: 'lines',
      autoSplit: true,
      aria: 'auto',
      onSplit(self) {
        self.masks?.forEach((m) => m.classList.add('split-line-mask'));
        return gsap.from(self.lines, {
          yPercent: 105,
          duration: 0.72,
          stagger: 0.055,
          ease: worldEase,
          scrollTrigger: {
            trigger: heading,
            start: 'clamp(top 86%)',
            once: true,
          },
        });
      },
    });
  }

  for (const frame of gsap.utils.toArray<HTMLElement>('.parallax-frame')) {
    const media = frame.querySelector<HTMLElement>('picture, img');
    if (!media) continue;
    gsap.fromTo(
      media,
      { yPercent: -6 },
      {
        yPercent: 6,
        ease: 'none',
        scrollTrigger: {
          trigger: frame,
          start: 'clamp(top bottom)',
          end: 'clamp(bottom top)',
          scrub: true,
        },
      },
    );
  }

  for (const stroke of gsap.utils.toArray<SVGGeometryElement>('[data-draw-svg]')) {
    gsap.fromTo(
      stroke,
      { drawSVG: '0% 0%' },
      {
        drawSVG: '0% 100%',
        duration: 0.9,
        ease: worldEase,
        scrollTrigger: { trigger: stroke, start: 'clamp(top 85%)', once: true },
      },
    );
  }

  const rows = gsap.utils.toArray<HTMLElement>('[data-motion-row]').filter(
    (el) => el.getBoundingClientRect().top >= window.innerHeight * 0.94,
  );
  if (rows.length) {
    gsap.set(rows, { opacity: 0, y: 20 });
    ScrollTrigger.batch(rows, {
      interval: 0.08,
      batchMax: 5,
      start: 'top 88%',
      once: true,
      onEnter: (batch) =>
        gsap.to(batch, {
          opacity: 1,
          y: 0,
          duration: 0.62,
          stagger: 0.055,
          ease: worldEase,
          overwrite: true,
        }),
    });
    const onFocusIn = (e: FocusEvent) => {
      const row = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-motion-row]') : null;
      if (row) gsap.set(row, { opacity: 1, y: 0 });
    };
    document.addEventListener('focusin', onFocusIn);
    cleanups.push(() => document.removeEventListener('focusin', onFocusIn));
  }

  return () => {
    for (const fn of cleanups) fn();
  };
});
```

## 5. Stage 4.5 Kinetic Sandbox, then Stage 5 full-route continuity

Do not one-shot choreography blind, and do not stop choreography after the sandbox:

1. **Prove Act I + Act II in the Stage 4.5 Kinetic Sandbox first:** right after `/_styleguide` token calibration, build the site shell, the Hero (Act I multi-beat `SplitText`/curtain arrival + scroll-out handoff), and the Flagship Signature Kinetic Section (Act II) with real copy, real prepared assets, and the site's `CustomEase`. Leave lower sections unbuilt until the sandbox passes.
2. **Run deterministic wheel-scroll glitch detection:** run `npm run audit:motion -- --base <origin> --routes /` to catch FOUC flashes (`hero-fouc-flash`), transform collisions (`tween-conflict-snap`), dead pinned scroll plateaus (`sticky-dead-zone`), laptop-height pinned clipping at `1280x800` (`pinned-stage-clip`), unrevealed `Flip` + `batch()` filter items (`interactive-filter-stuck`), text overlaps, blurry mid-scroll upscaling (`dynamic-soft-photo`), and stuck reduced-motion states.
3. **Capture and read the wheel filmstrip:** run `npm run record:motion -- --base <origin> --route / --wheel --filmstrip audit/motion/sandbox-strip.png` and inspect every frame sequentially to confirm that entry, progression, peak, hold, and exit frames show coordinated multi-plane movement — verifying that the *photographic subject itself* changes or expands in sync with its active caption and `DrawSVG` schematic (never stuck on plate 1 while only captions change) — without frozen screens or sudden snaps.
4. **Inspect live feel in `design:review`:** serve the sandbox through `npm run design:review`, use its **Pause/Resume** toggle (pausing GSAP timelines and Lenis together at any scroll offset) and **Tune** sliders across `1440`, `1366x768`, and `390`, and check `prefers-reduced-motion: reduce`.
5. **Roll out Act III + Act IV across lower sections and secondary routes in Stage 5:** import the shared motion module from `Base.astro` so every route inherits the motion grammar. Wire Act III supporting scroll cadence (`[data-section-split]` headings, `.parallax-frame` depth, `[data-draw-svg]` schematics, `[data-motion-row]` batches) across the remaining bands of `/` and across every secondary route (`/about/`, `/suites/`, `/specifications/`, detail pages), plus Act IV `Flip` / `gsap.quickTo()` interactive states where controls earn them. Keep normal-flow text layout inside pinned stages (`grid-area: 1 / 1` rather than unconstrained `position: absolute` boxes) so longer copy wraps without `text-collision`.

## 6. Opt-in add-ons (`--lenis`, `--interlude-src`, `--css-scene`)

None of these three add-ons is automatic on `Motion Tier: impression`. Add one when the brief earns it and record that choice in the Art Direction Record (`audit:composition` checks Lenis or Interlude only when the record opts into them, respecting `"no Lenis"` and `"without Interlude"`):

### Opt-in 1: Smoothed wheel scroll (`--lenis`)

Run `npm run setup:impression -- --target . --lenis --apply` and follow [smooth scroll](smooth-scroll.md) when continuous scrub tracks, pinned galleries, or long photographic sequences benefit from wheel inertia (standard on most [GSAP Showcase](https://gsap.com/showcase/) narrative builds). Bridge `Lenis` ticks with `ScrollTrigger.update` (wired automatically by `setup:impression --lenis`), leave touch scrolling native (`syncTouch` off), keep `scroll-behavior: auto`, and omit CSS `scroll-snap`. Leave scroll native when fast reference scanning, forms, or Hybrid enquiry tasks come first.

### Opt-in 2: Scripted route-cover page transitions (`--interlude-src`)

Default `impression` sites use zero-dependency cross-document transitions (`SiteShell transitionStyle`). When a multi-route narrative calls for a scripted curtain, wipe, or sheet transition over `<ClientRouter />`, clone Interlude (`github.com/codrops/interlude`, commit `9754ce545a1528fdb73f7e10fdcceb29527d094f`) outside the repo and run:

```bash
npm run setup:impression -- --target . --interlude-src ../interlude-src --transition curtain --apply
```

`setup:impression` excludes `webgl.ts`, wraps Interlude's global styles in `@layer components`, patches DOM helpers for Cloudflare Workers TypeScript types, and disables Interlude automatically inside the EmDash editor (`?_edit=1` or `#emdash-toolbar`). With `<ClientRouter />` active, bind page initializers through `registerMotion` (`astro:page-load`), put `data-astro-reload` on full-post forms, close open `<dialog>` elements on `interlude:leave`, define `--interlude-color` inside the existing `:root` block in `src/styles/global.css`, and verify click navigation plus browser Back/Forward at `1440` and `390` (confirming `[data-interlude]` returns to `dataset.state === "idle"`, focus moves to `<main>`, and zero `[inert]` locks remain).

### Opt-in 3: Pure-CSS `view()` sticky stage (`--css-scene`)

When a brief prefers a zero-JS CSS scroll-timeline sticky stage (`@supports (animation-timeline: view())`), scaffold `PinnedScene.astro` via `npm run setup:impression -- --target . --css-scene --apply`. Write `animation-name`, `animation-timing-function`, and `animation-fill-mode` as separate longhands (never the `animation` shorthand beside `animation-timeline`), keep step 1 painted on entry, finish the final step early enough on the track (`<= 74%`) so the settled state holds before unpinning, and verify zero overlapping captions across mid-transition scroll offsets. For layered hero depth without pinning, see [multi-plane layered hero depth](motion-effects-toolbox.md#9-multi-plane-layered-hero-depth-css-parallax-without-webgl).

## Verification before handoff

1. Run `audit:motion` across **every built route** (`node scripts/audit-motion.mjs --base <origin> --routes <all-routes>`, not only `/`), and capture a 12-frame full-page wheel filmstrip on primary routes (`npm run record:motion -- --base <origin> --route / --wheel --filmstrip audit/motion/full-strip.png --filmstrip-frames 12`) to confirm kinetic continuity from the hero through the closing band.
2. Run `npm run audit:composition -- --base <origin> --routes <routes>`: it verifies actual observed scroll-driven deltas, running animations, or pinned stages on `Motion Tier: impression` (an empty `registerMotion(() => {})` or bare `data-motion-ready` attribute fails `impression-motion`) alongside any recorded Lenis or Interlude opt-in.
3. Run `npm run check:quality -- --base <origin> --routes <routes> --only script-weight,first-viewport-hidden,first-viewport-scroll-motion` to confirm the `200 KB` impression script budget and first-viewport paint guarantees hold.
