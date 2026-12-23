# Impression tier: subject-specific kinetic choreography

Read this when the Art Direction Record selects `Motion Tier: impression` (the default tier for flagship studios, agencies, portfolios, product launches, hospitality venues, and brand sites). On `impression`, choreography is part of the site's identity rather than a stack of widgets: every primary route is built around **one subject-specific Motion Thesis** proven in the **Stage 4.5 Kinetic Sandbox** before secondary sections are assembled.

## Tier boundaries

- **`task`:** utility, documentation, directories, dashboards, and schedules. Keep pages still and direct; omit GSAP scroll choreography, Lenis, and Interlude.
- **`editorial`:** long-form publications, monographs, and reading rooms. Use display-to-body contrast, tonal ground cuts, and pure-CSS scroll-driven staging (`@supports (animation-timeline: view())`) on native scroll unless the record documents a scroll-smoothing dependency decision.
- **`impression`:** scaffold `src/lib/motion.ts`, the synchronous FOUC-free `MotionHead` gate, and `page-budget.json` (`scriptKB: 200`) with `npm run setup:impression -- --target . --apply`. Deliver one FOUC-free opening arrival and one brief-specific signature kinetic mechanism; `--lenis`, `--interlude-src`, and `--css-scene` stay explicit opt-in add-ons.
- **`custom`:** bespoke fixed-stage 2.5D worlds, WebGL/Three.js scenes, or stark zero-motion manifestos per [capability routing](../../site-art-direction/references/capability-routing.md).

Core UI controls (`<details>`, `<dialog>`, menus, disclosures, forms) stay functional without JavaScript and follow [interaction-motion.md](interaction-motion.md). Under `prefers-reduced-motion: reduce`, or when script is disabled, every word and image paints immediately in its settled readable layout.

## What to refuse on `impression`

Two template reflexes flatten `impression` sites into the same demo page and stay banned:

- **No default `left-copy + right-4:3-photo 3-step sticky slideshow`:** do not pin a split two-column block that swaps three stacked `4:3` cards beside static text (`data-plate="1..3"`).
- **No disconnected widget checklist:** do not stamp `[data-roll]` text rollers, hairline border wipes, odometer number counters, decorative `01 / 02 / 03` backdrop numerals, and `cqi` footer wordmarks together onto every site. Reserve counters, lot codes, and numerals strictly for subjects whose real artefacts carry them (catalogue registers, race bibs, hardware tolerances, architectural drawings).

## 1. Write one Motion Thesis before markup

Before writing page templates, state one sentence naming how this specific subject moves on screen, composed of **two authored pieces**:

1. **One FOUC-free opening arrival:** the hero headline and lead visual settle cleanly from initial load, gated strictly behind `html[data-motion-ready="true"]` set by the synchronous `MotionHead` head script so SSR HTML never flashes visible before hiding, and never stays invisible when JavaScript fails or reduced motion is active.
2. **One brief-specific signature kinetic mechanism** matched to the subject, letting the remaining sections breathe in confident stillness:
   - **Horizontal architectural or gallery scroll track:** an asymmetric sequence of works, elevations, or wide plates scrubbed horizontally across the viewport by vertical wheel travel (`x: () => -(track.scrollWidth - window.innerWidth)` with `invalidateOnRefresh: true`).
   - **Opposing editorial diptych parallax:** two unequal columns or paired plates moving at distinct scrub rates around an anchored typographic thesis.
   - **Z-sandwiched typography behind an alpha cutout:** monumental `--text-display*` lettering (`--z-layer-back` or middle plane) passing behind a foreground transparent subject cutout prepared with `npm run design:craft -- aperture` (`--z-layer-front`).
   - **Spatial sheet or card unfurl:** a physical dossier, programme, or specimen stack opening across scroll into its constituent sheets with deliberate `transform-origin` anchors.
   - **Interactive hardware or product instrument:** a scrub-driven or pointer-coupled inspection stage revealing real ports, acoustic curves, materials, or exploded layers of the product.

## 2. Visual mediums beyond flat rectangular boxes

Flat `4:3` photo boxes make even well-timed motion feel generic. Pair the Motion Thesis with visual assets that carry real spatial depth:

- **High-resolution full-bleed plates:** prepared with `npm run media:prepare` and sized by layout rather than CSS `transform: scale()` zoom so `srcset` delivers full pixel density (`soft-photo` floor).
- **Transparent alpha cutouts (`aperture`):** extract clean foreground products, bottles, sculptures, dishes, or architectural details offline with `npm run design:craft -- aperture <photo> --mode studio --largest --contact-shadow` so type and planes move behind the subject.
- **Two-ink and tonal plates:** build tactile print separations with `npm run design:craft -- ink` or anti-banding stage grounds with `npm run design:craft -- gradient`.
- **Subtle atmospheric loops:** muted, compressed video or canvas textures where motion lives inside the scene itself (light on water, steam, grain, workshop sparks), paused offscreen via `IntersectionObserver` and replaced by a crisp poster frame under `prefers-reduced-motion: reduce`.
- **No hand-coded multi-part SVG illustrations:** across every lane, keep inline `<svg>` strictly for UI icons (`<= 24px`), geometric brand marks (`npm run design:craft -- sign`), and real data charts.

## 3. FOUC-free head gate and transform ownership

Run `npm run setup:impression -- --target . --apply` to scaffold `src/lib/motion.ts`, `src/components/MotionHead.astro` (mounted inside `<head>` before body paint), and `page-budget.json` (`scriptKB: 200`).

### Separate opening transforms from `ScrollTrigger` targets

Never animate `transform` on the same DOM node with two competing tweens (for example an opening entrance tween and a `ScrollTrigger` scrub), and never pass `clearProps: 'transform'` on an element controlled by a `ScrollTrigger`. Clearing inline `transform` after the entrance completes snaps the element back to zero mid-scroll and fights the scrub on resize or reversal. Separate ownership with two wrappers:

- **Outer wrapper (`[data-parallax-shell]`):** owned exclusively by `ScrollTrigger` (`scrub`, `pin`, `yPercent`, or `x`).
- **Inner wrapper (`[data-hero-arrive]`):** owned exclusively by the one-shot opening arrival tween.

```css
@layer components {
  /* SSR and reduced-motion default: every element paints settled and readable. */
  .hero-stage {
    position: relative;
    overflow: clip;
  }

  /* Synchronous MotionHead sets data-motion-ready="true" in <head> only when JS runs
     and prefers-reduced-motion is no-preference, preventing FOUC without hiding no-JS HTML. */
  @media (prefers-reduced-motion: no-preference) {
    html[data-motion-ready="true"] [data-hero-arrive] {
      opacity: 0;
      transform: translate3d(0, 1.75rem, 0);
    }
  }
}
```

```ts
// Inside a page module or shared initializer wired through src/lib/motion.ts:
import { gsap, ScrollTrigger, registerMotion } from '../lib/motion';

registerMotion((root) => {
  const arriveTargets = root.querySelectorAll<HTMLElement>('[data-hero-arrive]');
  if (arriveTargets.length) {
    gsap.to(arriveTargets, {
      opacity: 1,
      y: 0,
      duration: 0.85,
      stagger: 0.08,
      ease: 'power3.out',
      overwrite: 'auto',
    });
  }

  const trackSection = root.querySelector<HTMLElement>('[data-gallery-pin]');
  const track = trackSection?.querySelector<HTMLElement>('[data-gallery-track]');
  if (trackSection && track) {
    gsap.to(track, {
      x: () => -Math.max(0, track.scrollWidth - trackSection.clientWidth),
      ease: 'none',
      scrollTrigger: {
        trigger: trackSection,
        pin: true,
        scrub: 0.6,
        start: 'top top',
        end: () => `+=${Math.max(window.innerHeight, track.scrollWidth - trackSection.clientWidth)}`,
        invalidateOnRefresh: true,
      },
    });
  }
});
```

Keep `registerMotion` callbacks scoped to `root` (`main` or `document`): `src/lib/motion.ts` wraps execution in `gsap.context()`, skips execution automatically under `prefers-reduced-motion: reduce` and inside the EmDash visual editor (`?_edit=1` or `#emdash-toolbar`), and reverts every `ScrollTrigger` and pin spacer cleanly on `<ClientRouter />` swaps and BFCache restoration. Refresh triggers after lazy fonts or dynamic images settle (`ScrollTrigger.refresh()`).

## 4. Stage 4.5 Kinetic Sandbox (build and verify before secondary sections)

Do not one-shot motion across six page sections blind. Prove the Motion Thesis in isolation during Stage 4.5 right after `/_styleguide` token calibration:

1. **Build only the Hero + the 1 Signature Kinetic Section** inside the real site shell on the local dev/preview server, using real copy and real prepared assets. Leave lower sections unbuilt until the sandbox passes.
2. **Run deterministic wheel-scroll glitch detection:** run `audit:motion` (`node scripts/audit-motion.mjs --base <origin> --routes /`) to catch FOUC flashes, pin-spacer layout jumps, horizontal overflow leaks, stuck `opacity: 0` elements, and mid-scroll text collisions under simulated wheel steps.
3. **Capture the wheel sweep and filmstrip:** run `npm run record:motion -- --base <origin> --route / --wheel --filmstrip` and inspect the filmstrip frames sequentially to verify that entry, peak, hold, and exit frames read cleanly without dead empty scroll plateaus or sudden snaps.
4. **Inspect live feel in `design:review`:** serve the sandbox through `npm run design:review`, use its **Pause/Resume** control (which pauses GSAP timelines and Lenis together at any scroll offset) and **Tune** sliders across `1440`, `1366x768`, and `390`, and verify `prefers-reduced-motion: reduce`.
5. **Expand to calm sections only after the sandbox settles:** once the Hero arrival and Signature Kinetic Section pass with zero glitches, build the remaining sections of the route in confident stillness (see [distinctive direction](../../site-art-direction/references/distinctive-direction.md#5-plan-the-pages-pacing-by-weight)).

## 5. Opt-in add-ons (`--lenis`, `--interlude-src`, `--css-scene`)

None of these three add-ons is required on `Motion Tier: impression`. Add one only when the brief earns it and name that choice in the Art Direction Record (`audit:composition` checks Lenis or Interlude only when the record opts into them, respecting `"no Lenis"` and `"without Interlude"`):

### Opt-in 1: Smoothed wheel scroll (`--lenis`)

Run `npm run setup:impression -- --target . --lenis --apply` and follow [smooth scroll](smooth-scroll.md) when continuous scrub tracks or long photographic sequences benefit from wheel inertia. Bridge `Lenis` ticks with `ScrollTrigger.update` (wired automatically by `setup:impression --lenis`), leave touch scrolling native (`syncTouch` off), and omit CSS `scroll-snap`. Leave scroll native when fast reference scanning, forms, or Hybrid enquiry tasks come first.

### Opt-in 2: Scripted route-cover page transitions (`--interlude-src`)

Default `impression` sites use zero-dependency cross-document transitions (`SiteShell transitionStyle`). When a multi-route narrative calls for a scripted curtain, wipe, or sheet transition over `<ClientRouter />`, clone Interlude (`github.com/codrops/interlude`, commit `9754ce545a1528fdb73f7e10fdcceb29527d094f`) outside the repo and run:

```bash
npm run setup:impression -- --target . --interlude-src ../interlude-src --transition curtain --apply
```

`setup:impression` excludes `webgl.ts`, wraps Interlude's global styles in `@layer components`, patches DOM helpers for Cloudflare Workers TypeScript types, and disables Interlude automatically inside the EmDash editor (`?_edit=1` or `#emdash-toolbar`). With `<ClientRouter />` active, bind page initializers through `registerMotion` (`astro:page-load`), put `data-astro-reload` on full-post forms, close open `<dialog>` elements on `interlude:leave`, define `--interlude-color` inside the existing `:root` block in `src/styles/global.css`, and verify click navigation plus browser Back/Forward at `1440` and `390` (confirming `[data-interlude]` returns to `dataset.state === "idle"`, focus moves to `<main>`, and zero `[inert]` locks remain).

### Opt-in 3: Pure-CSS `view()` sticky stage (`--css-scene`)

When a brief prefers a zero-JS CSS scroll-timeline sticky stage (`@supports (animation-timeline: view())`), scaffold `PinnedScene.astro` via `npm run setup:impression -- --target . --css-scene --apply`. Write `animation-name`, `animation-timing-function`, and `animation-fill-mode` as separate longhands (never the `animation` shorthand beside `animation-timeline`), keep step 1 painted on entry, finish the final step early enough on the track (`<= 74%`) so the settled state holds before unpinning, and verify zero overlapping captions across mid-transition scroll offsets. For layered hero depth without pinning, see [multi-plane layered hero depth](motion-effects-toolbox.md#9-multi-plane-layered-hero-depth-css-parallax-without-webgl).

## Verification before handoff

1. Run `audit:motion` (`node scripts/audit-motion.mjs --base <origin> --routes <routes>`) and `npm run record:motion -- --base <origin> --route / --wheel --filmstrip` against the built preview.
2. Run `npm run audit:composition -- --base <origin> --routes <routes>`: it verifies actual observed scroll-driven deltas, running animations, or pinned stages on `Motion Tier: impression` (an empty `registerMotion(() => {})` or bare `data-motion-ready` attribute fails `impression-motion`) alongside any recorded Lenis or Interlude opt-in.
3. Run `npm run check:quality -- --base <origin> --routes <routes> --only script-weight,first-viewport-hidden,first-viewport-scroll-motion` to confirm the `200 KB` impression script budget and first-viewport paint guarantees hold.
