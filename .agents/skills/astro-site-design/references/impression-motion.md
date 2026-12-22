# Impression tier: GSAP kinetic choreography

Read this when the Art Direction Record selects `Motion Tier: impression`. On this tier, kinetic feel is part of the site's identity—used for studios, agencies, portfolios, product launches, hospitality venues, flagship brands, and any brief whose visual references rely on authored motion.

The four tiers have distinct runtimes:

- **`task`:** keep the page still and direct. Native scroll, quiet CSS state transitions, and native CSS Cross-Document View Transitions.
- **`editorial`:** pure-CSS boldness without an animation library. Native scroll, CSS Cross-Document View Transitions, and CSS scroll-driven staging (`@supports (animation-timeline: view())`) or lightweight `IntersectionObserver` reveals.
- **`impression`:** GSAP-native kinetic choreography (`gsap`, `ScrollTrigger`, `SplitText`, `CustomEase`, plus `DrawSVGPlugin` or `Flip` where the brief calls for them—all included free in `gsap@3.15.1` for commercial sites) wired through one Astro lifecycle module (`src/lib/motion.ts`). Native browser scroll and native CSS Cross-Document View Transitions are the default; smoothed scroll (`--lenis`) and scripted page transitions (`--interlude-src`) are opt-in add-ons.
- **`custom`:** bespoke 3D/WebGL (Three.js/OGL) or fixed-stage 2.5D parallax per [capability routing](../../site-art-direction/references/capability-routing.md).

Core navigation, disclosures, dialogs, and forms still stay usable without JavaScript, and every GSAP sequence runs inside `gsap.matchMedia()` so `prefers-reduced-motion: reduce` renders settled final states with zero hidden or overlapping text.

## 1. Record the four-line kinetic grammar

Before writing page templates on `Motion Tier: impression`, record a compact four-line kinetic grammar in the Art Direction Record (or `audit/blueprint.md`) so every section speaks one motion language instead of mixing unrelated fades:

1. **Curve and cadence:** one shared signature easing (for example `power3.out`, `expo.out`, or a named `CustomEase`) and one base stagger step (`0.03–0.08s`) stored in `MOTION_DEFAULTS` in `src/lib/motion.ts`.
2. **Type and control response:** how display headings arrive (`SplitText` masked line or character rises with `aria-label` preserved on the parent) and how interactive links, buttons, and rows respond on hover and focus.
3. **Scroll choreography across sections:** three or more distinct scroll-linked beats matched to the page's actual sections (for example hero depth on scroll, a pinned sticky chapter using native CSS `position: sticky` + `ScrollTrigger`, scrubbed media/card entrances, SVG stroke draws, or a scrubbed closing statement)—varying the mechanic per section instead of repeating one fade-up.
4. **Structural spine and atmosphere:** the repeating architectural thread holding the page together (for example a continuous column grid with hairline guides, section index rails, full-bleed ground flips, progressive multi-layer `backdrop-filter` edge blur, or ambient video/SVG depth).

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

### Usage in Astro

Mount page choreography from a client script imported by your layout or page:

```ts
import { registerMotion } from '../lib/motion';

registerMotion(({ gsap, SplitText, defaults, reducedMotion }) => {
  if (reducedMotion) return;

  const heroTitle = document.querySelector<HTMLElement>('[data-hero-title]');
  if (heroTitle) {
    const split = SplitText.create(heroTitle, { type: 'lines', mask: 'lines' });
    gsap.from(split.lines, {
      yPercent: 105,
      duration: defaults.duration,
      stagger: defaults.stagger,
      ease: defaults.ease,
    });
  }

  document.querySelectorAll<HTMLElement>('[data-scrub-media]').forEach((el) => {
    gsap.fromTo(
      el,
      { scale: 1.08 },
      {
        scale: 1,
        ease: 'none',
        scrollTrigger: { trigger: el, start: 'top bottom', end: 'bottom top', scrub: 0.6 },
      },
    );
  });
});
```

Authoring rules for GSAP choreography:

- Keep markup readable without JavaScript: use `gsap.from()` on mounted elements rather than hardcoding permanent `opacity: 0` in CSS, or pair any pre-paint mask with a `@media (prefers-reduced-motion: no-preference)` CSS fallback so nothing can stall hidden.
- Prefer native CSS `position: sticky; inset-block-start: 0; block-size: 100svh` inside a tall track (`250svh`–`350svh`) paired with `ScrollTrigger` over heavy DOM re-parenting, and ensure consecutive sticky chapters never overlap readable text mid-transition.
- Animate GPU-composited properties (`transform`, `opacity`, `clip-path`) and test rapid hover/click interruptions and narrow `390px` viewports live in `npm run design:review`—settle the hero and first scroll section live before building out remaining sections.

## 3. Opt-in add-ons (only when the brief calls for them)

Native browser scroll + `ScrollTrigger({ scrub: 0.6–1 })` and native CSS Cross-Document View Transitions cover most showcase sites cleanly. Add the pieces below only when the brief specifically earns them, and name them in the Art Direction Record so `audit:composition` verifies them:

- **Smoothed wheel scroll (`--lenis`):** run `npm run setup:impression -- --target . --lenis --apply` and `npm install --save-exact lenis@1.3.28`. Follow [smooth scroll](smooth-scroll.md) to place `<SmoothScroll slot="body-end" />` in `Base.astro`; `src/lib/motion.ts` subscribes to `baseline:lenis` and calls `ScrollTrigger.update()` on every frame.
- **Scripted page transitions (`--interlude-src`):** when the brief asks for custom curtains, column wipes, or page peels beyond native Cross-Document View Transitions, clone Codrops Interlude (MIT) outside the site at commit `9754ce545a1528fdb73f7e10fdcceb29527d094f` and run `npm run setup:impression -- --target . --interlude-src ../interlude-src --transition curtain --apply`. Then wire `<ClientRouter />`, `<Interlude slot="body-start" />`, `pageTransitions="none"`, `prefetch="off"`, and `--interlude-color` in `Base.astro` and `global.css` (setting `data-astro-reload` on forms that post normally, and closing modal `<dialog>` elements on `interlude:leave`).
- **Pure-CSS sticky plate stack (`--css-scene`):** run `npm run setup:impression -- --target . --css-scene --apply` to scaffold `src/components/PinnedScene.astro` (three stacked plates on a `300svh` sticky track using `@supports (animation-timeline: view())` longhand properties, finishing the last plate by `contain 70%`–`74%` so the final frame holds on screen before scrolling away).

## 4. Verify in the browser

1. Inspect live scroll pacing, easing, hover feel, and `390px` reflow in `npm run design:review` (using **Tune** controls to dial in curve and duration values).
2. Run `npm run verify` and build the preview.
3. Run `npm run audit:composition -- --base <origin> --routes <the built pages>` to confirm active kinetic execution, zero text collisions in sticky chapters, and clean `prefers-reduced-motion: reduce` settlement.
4. Run `npm run check:quality -- --base <origin> --routes <the built pages> --only script-weight,first-viewport-hidden,first-viewport-scroll-motion` to verify budget compliance and confirm opening arrivals settle cleanly.
