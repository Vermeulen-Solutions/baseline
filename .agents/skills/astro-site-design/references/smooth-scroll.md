# Smooth scroll (optional add-on)

Read this when the Art Direction Record explicitly opts into smoothed wheel scrolling (for example on a long, scroll-scrubbed `Motion Tier: impression` showcase). Native browser scroll paired with GSAP `ScrollTrigger({ scrub: 0.6–1 })` already gives smooth inertia without hijacking trackpad or wheel physics, so Lenis is an opt-in dependency decision—never a requirement on `impression`, `editorial`, or `task` tiers.

## When to reach for it

| Reach for it | Leave the scroll native |
|---|---|
| A long, image-led or scroll-scrubbed showcase where the brief explicitly wants weighted wheel inertia across full-viewport chapters | Sites where native scroll + `ScrollTrigger` scrub already carries the feel cleanly |
| The Art Direction Record names `Lenis` as a recorded dependency decision | Local services, booking and shop flows, forms, timetables, documentation, news, or motion-sensitive audiences |

## How

[Lenis](https://github.com/darkroomengineering/lenis) (MIT) wraps the window's own scroll so `position: sticky`, anchors, find-in-page, and scroll animations keep working. Touch screens keep native scroll (`syncTouch` stays off), and `prefers-reduced-motion: reduce` disables smoothing automatically. It adds about 6 KB compressed.

Scaffold `src/components/SmoothScroll.astro` with `npm run setup:impression -- --target . --lenis --apply`, then install the pinned package:

```bash
npm install --save-exact lenis@1.3.28
```

Place `<SmoothScroll slot="body-end" />` once inside `<SiteShell>` in `src/layouts/Base.astro`. The scaffolded component dispatches `baseline:lenis` whenever a Lenis instance starts; `src/lib/motion.ts` listens for that event and binds `lenis.on('scroll', () => ScrollTrigger.update())` so GSAP `ScrollTrigger` stays locked to every smooth-scroll frame.

```astro
---
/** Optional smoothed wheel scrolling (recorded in the Art Direction Record). */
---
<script>
  import Lenis from 'lenis';
  import 'lenis/dist/lenis.css';

  const w = window as typeof window & { smoothScroll?: Lenis };
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  // With Interlude page transitions: is the transition layer covering the page?
  const covered = () => { const layer = document.querySelector<HTMLElement>('[data-interlude]'); return Boolean(layer && layer.dataset.state && layer.dataset.state !== 'idle'); };

  function start() {
    // Respect prefers-reduced-motion explicitly (do not re-instantiate on astro:after-swap).
    if (reducedMotion.matches) return;
    // The visual editor scrolls natively (check _edit client-side too, because Astro.cache ignores query strings).
    if (new URLSearchParams(location.search).has('_edit') || document.getElementById('emdash-toolbar')) return;
    w.smoothScroll = new Lenis({
      autoRaf: true,
      anchors: true, // in-page links glide too
      allowNestedScroll: true, // menus, lists and lightboxes that scroll inside themselves stay native
      stopInertiaOnNavigate: true,
    });
    document.dispatchEvent(new CustomEvent('baseline:lenis', { detail: w.smoothScroll }));
    // Started under a page transition's cover: still until the page is shown.
    if (covered()) w.smoothScroll.stop();
  }

  start();
  reducedMotion.addEventListener?.('change', () => {
    w.smoothScroll?.destroy();
    w.smoothScroll = undefined;
    if (!reducedMotion.matches) start();
  });
  // With <ClientRouter />: no gliding under a page change. The swap replaces the <html> classes Lenis
  // keeps its state in, so a fresh instance starts on the new page (a kept one stays stopped).
  document.addEventListener('astro:before-preparation', () => w.smoothScroll?.stop());
  document.addEventListener('astro:after-swap', () => {
    w.smoothScroll?.destroy();
    w.smoothScroll = undefined;
    start();
  });
  // Interlude has uncovered the new page: scroll again. Without Interlude this event never fires.
  document.addEventListener('interlude:idle', () => w.smoothScroll?.start());
</script>
```

Two settings to leave alone:

- **`autoToggle`** stops Lenis while the page has `overflow: hidden`. Under `<ClientRouter />` the swap wipes the classes it depends on, and the next page can no longer be scrolled with the wheel. Put `data-lenis-prevent` on any modal area that scrolls independently.
- **`syncTouch`** smooths touch scrolling too; it fights the phone's own inertia and is unstable on older iOS.

Lenis does not support CSS `scroll-snap` (leave snapping out of a smoothed page) and stops gliding over an `<iframe>` such as an embedded map; put `data-lenis-prevent` on any element that should scroll natively when `allowNestedScroll` does not catch it.

## Check it on the built site

On the preview (`npm run build`, then serve), at 1440 wide:

- a wheel step glides smoothly and `ScrollTrigger` scrubbed positions stay in lockstep with no jitter, and under `reducedMotion: 'reduce'` it lands at once;
- the skip link still moves focus to the main content, and Page Down and the arrow keys scroll;
- at 390 wide with touch, the page scrolls natively and the menu opens and scrolls;
- after a page change (cross-document, or `<ClientRouter />` and the back button), the new page scrolls with the wheel, and going back restores the position.

Record `Lenis` on the Art Direction Record's `Motion Tier` or `Decisions` line alongside `lenis@1.3.28` so `audit:composition` verifies it.
