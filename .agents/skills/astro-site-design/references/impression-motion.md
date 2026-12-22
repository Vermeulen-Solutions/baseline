# Impression tier: GSAP kinetic choreography

Read this when the Art Direction Record selects `Motion Tier: impression`. On this tier, kinetic feel is part of the site's identity—used for studios, agencies, portfolios, product launches, hospitality venues, flagship brands, and any brief whose visual references rely on authored motion.

The four tiers have distinct runtimes:

- **`task`:** keep the page still and direct. Native scroll, quiet CSS state transitions, and native CSS Cross-Document View Transitions.
- **`editorial`:** pure-CSS boldness without an animation library. Native scroll, CSS Cross-Document View Transitions, and CSS scroll-driven staging (`@supports (animation-timeline: view())`) or lightweight `IntersectionObserver` reveals.
- **`impression`:** GSAP-native kinetic choreography (`gsap`, `ScrollTrigger`, `SplitText`, `CustomEase`, plus `DrawSVGPlugin` or `Flip` where the brief calls for them—all included free in `gsap@3.15.1` for commercial sites) wired through one Astro lifecycle module (`src/lib/motion.ts`). Native browser scroll and native CSS Cross-Document View Transitions are the default; smoothed scroll (`--lenis`) and scripted page transitions (`--interlude-src`) are opt-in add-ons.
- **`custom`:** bespoke 3D/WebGL (Three.js/OGL) or fixed-stage 2.5D parallax per [capability routing](../../site-art-direction/references/capability-routing.md).

Core navigation, disclosures, dialogs, and forms still stay usable without JavaScript, and every GSAP sequence runs inside `gsap.matchMedia()` so `prefers-reduced-motion: reduce` renders settled final states with zero hidden or overlapping text.

## 1. Record the four-line kinetic grammar

Before writing page templates on `Motion Tier: impression`, record a compact four-line kinetic grammar in the Art Direction Record (or `audit/blueprint.md`) so every section speaks one unmistakable motion language without repeating the same layout skeleton from site to site:

1. **Curve and cadence:** one shared signature easing (for example `expo.out`, `cubic-bezier(0.16, 1, 0.3, 1)`, or a named `CustomEase`) and one base stagger step (`0.03–0.06s`) stored in `MOTION_DEFAULTS` in `src/lib/motion.ts`.
2. **Display scale, chrome, and tactile hover response:**
   - Monumental display contrast: `clamp(3.25rem, 7.5vw, 7.5rem)` with `-0.03em` to `-0.045em` tracking and `0.92–1.0` line-height, plus edge-to-edge `cqi`-fitted closing statements that span the full container width.
   - Adaptive `Header: overlay` over full-bleed heroes: float transparently over the opening viewport and switch tone (`data-header-tone="dark" | "light"`) via `ScrollTrigger` whenever the page crosses contrasting `[data-ground]` bands, so a stark light header never sits atop a dark atmospheric chamber.
   - **Tactile hover and focus choreography on every primary control:** wire primary navigation links, CTAs, and index/feature rows with real kinetic feedback (dual-layer vertical text roll, sliding hairline underline, magnetic hover shift, or pointer-tracked image preview) gated to `@media (hover: hover)` plus keyboard `:focus-visible`.
3. **Varied scroll choreography matched to the genre:** choose three or more **high-amplitude** `ScrollTrigger` beats driven by the brief—do not recycle one default `Hero → 3-plate split sticky → list` skeleton across unrelated sites, and never substitute generic `y: 24, opacity: 0` fade-ups, sub-10% micro-scales (`scale: 1.04` / `0.985`), or a tiny spinning ornament beside static text:
   - *Opening & scroll-exit depth:* masked `SplitText` display rise (`aria-label` preserved on parent) + `clip-path` and inner-image `scale: 1.18 → 1` reveal (`<= 1.1s`), paired with bold scroll-exit parallax and scale (`yPercent: 12–16`, inner `scale: 1 → 1.14`). Because `audit:composition` measures `soft-photo` under `prefers-reduced-motion: reduce` at settled `scale(1)`, transient GSAP `scale()` sweeps inside `overflow: clip` frames are safe.
   - *Product / hardware / software showcase beats:* scrubbed full-width hardware/macro zoom transitions (`scale: 1.28 → 1`), spatial card unfurls (`scale: 0.84` + subtle `rotateZ` or `clip-path` aperture opening to full crisp frame on scroll center), scrubbed spec/metric odometer counters (`snap: { textContent: 1 }` with `.tabular-nums`), or horizontal showcase tracks.
   - *Editorial / hospitality / monograph beats:* full-viewport `position: sticky` chapter stages (`260svh`–`340svh`), asymmetric photo diptychs moving at opposing scroll rates (`yPercent: -8` vs `+8`), full-width hairline `clip-path` wipes (`inset(0 100% 0 0)` → `inset(0 0% 0 0)`), and edge-to-edge scrubbed display statements (`yPercent: 45 → 0`).
   - *Zero-bleed rule for stacked `clip-path` plates:* keep every stacked plate pinned to the exact same `inset: 0` box with `y: 0` on the clipped outer frame, and apply `scale()` or vertical parallax strictly to the inner `<img>` inside `overflow: clip` so outgoing frames never peek out above an incoming wipe. Fade outgoing text completely out before incoming text arrives. Never repeat the exact same items in a second section immediately below a showcase chapter.
4. **Structural spine and atmosphere:** one unbroken architectural thread holding the page together (continuous column hairlines, recurring numbered section rails, high-contrast full-bleed photography over monochrome or disciplined chrome, or a static progressive multi-layer `backdrop-filter` edge blur). Keep section titles in real visitor/editorial language—never use internal metaphor or developer component labels as headings.

## 2. Scaffold the GSAP Astro runtime

Run `setup:impression` and install the pinned GSAP package:

```bash
npm run setup:impression -- --target . --apply
npm install --save-exact gsap@3.15.1
```

This single local command writes two things without cloning any external repository:

- **`src/lib/motion.ts`:** registers `ScrollTrigger`, `SplitText`, and `CustomEase` once, exports `MOTION_DEFAULTS`, and exports `registerMotion(setup, overrides)`:
  - skips execution inside the EmDash visual editor (`?_edit=1` or `#emdash-toolbar`);
  - sets `html[data-motion-ready="true"]` once mounted so `check:quality` allows opening arrivals that settle cleanly within `1.2s` while still failing genuinely stuck invisible heroes;
  - wraps every timeline in `gsap.matchMedia()` (`(prefers-reduced-motion: no-preference)` vs `(prefers-reduced-motion: reduce)`) so reduced motion leaves every element visible and settled;
  - reverts all `ScrollTrigger` instances, `SplitText` splits, and tweens on `astro:before-swap` and `pagehide`, remounts on `astro:page-load` and BFCache `pageshow`, and refreshes triggers after `document.fonts.ready`;
  - syncs automatically with `SmoothScroll.astro` (`ScrollTrigger.update()`) when `--lenis` is added.
- **`page-budget.json`:** raises `limits.scriptKB` to `200` for the GSAP runtime without overwriting other site budget rules.

### Authoring idioms in Astro

Mount page choreography from one client script imported by your layout or page. Combine scroll choreography, adaptive header tone, and tactile hover/focus kinetics:

```ts
import { registerMotion } from '../lib/motion';

registerMotion(({ gsap, ScrollTrigger, SplitText, defaults, reducedMotion }) => {
  if (reducedMotion) return;
  const cleanups: Array<() => void> = [];

  // 1. Opening masked SplitText rise + inner-image scale/clip arrival (settles <= 1.1s)
  const heroTitle = document.querySelector<HTMLElement>('[data-hero-title]');
  if (heroTitle) {
    if (!heroTitle.getAttribute('aria-label')) heroTitle.setAttribute('aria-label', heroTitle.textContent?.trim() ?? '');
    const split = SplitText.create(heroTitle, { type: 'lines', mask: 'lines' });
    cleanups.push(() => split.revert());
    gsap.from(split.lines, { yPercent: 110, duration: 0.9, stagger: 0.06, ease: defaults.ease });
  }

  const heroImg = document.querySelector<HTMLElement>('[data-hero-img]');
  if (heroImg) {
    gsap.fromTo(heroImg, { scale: 1.16 }, { scale: 1, duration: 1.05, ease: defaults.ease, clearProps: 'transform' });
    gsap.to(heroImg, { yPercent: 14, scale: 1.12, ease: 'none', scrollTrigger: { trigger: '[data-hero]', start: 'top top', end: 'bottom top', scrub: 0.7 } });
  }

  // 2. Adaptive overlay header tone across contrasting [data-ground] sections
  const header = document.querySelector<HTMLElement>('[data-site-header]');
  if (header) {
    document.querySelectorAll<HTMLElement>('[data-header-surface]').forEach((band) => {
      const tone = band.dataset.headerSurface ?? 'dark';
      ScrollTrigger.create({
        trigger: band,
        start: 'top 64px',
        end: 'bottom 64px',
        onEnter: () => { header.dataset.headerTone = tone; },
        onEnterBack: () => { header.dataset.headerTone = tone; },
      });
    });
  }

  // 3. Scrubbed metric counters (.tabular-nums) + spatial card aperture reveals
  document.querySelectorAll<HTMLElement>('[data-count-to]').forEach((el) => {
    const target = Number(el.dataset.countTo ?? 0);
    const suffix = el.dataset.countSuffix ?? '';
    const state = { value: 0 };
    gsap.to(state, {
      value: target,
      duration: 1.1,
      ease: defaults.ease,
      scrollTrigger: { trigger: el, start: 'top 86%', once: true },
      onUpdate: () => { el.textContent = `${Math.round(state.value)}${suffix}`; },
    });
  });

  // 4. Tactile hover/focus roll on primary nav links and CTAs
  if (window.matchMedia('(hover: hover)').matches) {
    document.querySelectorAll<HTMLElement>('[data-roll]').forEach((el) => {
      const layers = el.querySelectorAll<HTMLElement>('[data-roll-text]');
      if (layers.length < 2) return;
      const enter = () => gsap.to(layers, { yPercent: -100, duration: 0.38, ease: defaults.ease, overwrite: true });
      const leave = () => gsap.to(layers, { yPercent: 0, duration: 0.32, ease: defaults.ease, overwrite: true });
      el.addEventListener('pointerenter', enter);
      el.addEventListener('pointerleave', leave);
      el.addEventListener('focus', enter);
      el.addEventListener('blur', leave);
      cleanups.push(() => {
        el.removeEventListener('pointerenter', enter);
        el.removeEventListener('pointerleave', leave);
        el.removeEventListener('focus', enter);
        el.removeEventListener('blur', leave);
      });
    });
  }

  return () => cleanups.forEach((fn) => fn());
}, { ease: 'expo.out', duration: 0.85, stagger: 0.05 });
```

Authoring rules for GSAP choreography:

- Keep markup readable without JavaScript: use `gsap.from()` on mounted elements rather than hardcoding permanent `opacity: 0` in CSS, or pair any pre-paint mask with a `@media (prefers-reduced-motion: no-preference)` CSS fallback so nothing can stall hidden.
- Stage real photography, video, and monumental typography (`4×`–`8×` body size with tight tracking)—never build motion around hand-coded SVG product wireframes or tiny spinning icons.
- Animate GPU-composited properties (`transform`, `opacity`, `clip-path`) and test rapid hover/click interruptions and narrow `390px` viewports live in `npm run design:review`—settle the hero and first scroll section live before building out remaining sections.

## 3. Opt-in add-ons (only when the brief calls for them)

Native browser scroll + `ScrollTrigger({ scrub: 0.6–1 })` and native CSS Cross-Document View Transitions cover most showcase sites cleanly. Add the pieces below only when the brief specifically earns them, and name them in the Art Direction Record so `audit:composition` verifies them:

- **Smoothed wheel scroll (`--lenis`):** run `npm run setup:impression -- --target . --lenis --apply` and `npm install --save-exact lenis@1.3.28`. Follow [smooth scroll](smooth-scroll.md) to place `<SmoothScroll slot="body-end" />` in `Base.astro`; `src/lib/motion.ts` subscribes to `baseline:lenis` and calls `ScrollTrigger.update()` on every frame.
- **Scripted page transitions (`--interlude-src`):** when the brief asks for custom curtains, column wipes, or page peels beyond native Cross-Document View Transitions, clone Codrops Interlude (MIT) outside the site at commit `9754ce545a1528fdb73f7e10fdcceb29527d094f` and run `npm run setup:impression -- --target . --interlude-src ../interlude-src --transition curtain --apply`. Then wire `<ClientRouter />`, `<Interlude slot="body-start" />`, `pageTransitions="none"`, `prefetch="off"`, and `--interlude-color` in `Base.astro` and `global.css` (setting `data-astro-reload` on forms that post normally, and closing modal `<dialog>` elements on `interlude:leave`).
- **Pure-CSS sticky plate stack (`--css-scene`):** run `npm run setup:impression -- --target . --css-scene --apply` to scaffold `src/components/PinnedScene.astro` (three stacked plates on a `300svh` sticky track using `@supports (animation-timeline: view())` longhand properties, finishing the last plate by `contain 70%`–`74%` so the final frame holds on screen before scrolling away).

## 4. Verify in the browser

1. Inspect live scroll pacing, easing, hover feel, adaptive header tone across grounds, and `390px` reflow in `npm run design:review` (using **Tune** controls to dial in curve and duration values).
2. Run `npm run verify` and build the preview.
3. Run `npm run audit:composition -- --base <origin> --routes <the built pages>` to confirm active kinetic execution, zero text collisions in sticky chapters, and clean `prefers-reduced-motion: reduce` settlement.
4. Run `npm run check:quality -- --base <origin> --routes <the built pages> --only script-weight,first-viewport-hidden,first-viewport-scroll-motion` to verify budget compliance and confirm opening arrivals settle cleanly.
