# Smooth scroll (opt-in `--lenis` add-on)

Read this when a `Motion Tier: impression` Art Direction Record explicitly opts into smoothed wheel scrolling (`npm run setup:impression -- --target . --lenis --apply`), or when another tier records a specific scroll-smoothing dependency decision. Smoothed wheel scrolling is an **opt-in add-on**, never an automatic requirement of `Motion Tier: impression`: many `impression` sites run GSAP and `ScrollTrigger` directly against crisp native scroll. `npm run audit:composition` checks for `html.lenis` only when the Art Direction Record explicitly opts into Lenis (record `"no Lenis"` when keeping native scroll explicit). On `task` and `editorial` tiers, omit Lenis unless the record documents a scroll-smoothing dependency decision.

## When to reach for it

| Reach for it | Leave the scroll native |
|---|---|
| The visitor comes to look and be persuaded by the work, the place or the food: an architect, a studio, a photographer, an artist's or maker's portfolio, a restaurant, caterer or hotel, a venue, an event, a launch | The visitor comes to do something or find a fact: a local service where people want the phone number and the hours, booking and shop flows, forms, timetables, documentation, news |
| Long, image-led pages whose sections are staged with the scroll | Short pages, or pages read as reference |
| The site carries `Motion Tier: impression` (or a recorded scroll-smoothing decision for World scroll-linked motions) | The audience includes many older, motion-sensitive or assistive-technology users, or the performance budget is tight (public services, health, schools' admissions pages) |

A site with both jobs (a maker whose site is a portfolio and takes commissions) decides from the record's first job; when the enquiry comes first, keep the scroll native and put the expression in the world's objects and motions. Smooth scroll on its own adds little: it pays off with the scroll-linked staging it carries, so build that first.

## How

[Lenis](https://github.com/darkroomengineering/lenis) (MIT) wraps the window's own scroll, so `position: sticky`, anchors, find-in-page and CSS scroll-driven animations (`animation-timeline: view()`) keep working. Touch screens keep their native scroll (its `syncTouch` stays off), and with `prefers-reduced-motion: reduce` it turns the smoothing off by itself. It adds about 6 KB compressed.

```bash
npm install --save-exact lenis@1.3.28
npm run setup:impression -- --target . --lenis --apply
```

`setup:impression --lenis` scaffolds `src/components/SmoothScroll.astro` (bridging `Lenis` scroll ticks to `ScrollTrigger.update` when GSAP `ScrollTrigger` is active, bypassing the EmDash visual editor and `prefers-reduced-motion: reduce`, and wiring `design:review`'s Pause/Resume hook), placed once in the layout (`<SmoothScroll slot="body-end" />` inside `SiteShell`):

```astro
---
/** Smoothed wheel scrolling for an impression-led site (recorded in the Art Direction Record). */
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

- **`autoToggle`** stops Lenis while the page has `overflow: hidden`. Under `<ClientRouter />` the swap wipes the classes it depends on, and the next page can no longer be scrolled with the wheel. Baseline's menu does not lock the page, and a modal that does can use `data-lenis-prevent` on its scrolling area.
- **`syncTouch`** smooths touch scrolling too; it fights the phone's own inertia and is unstable on older iOS.

Lenis does not support CSS `scroll-snap` (leave snapping out of a smoothed page), requires `scroll-behavior: auto` while active so native smooth anchor scrolling does not double-ease `anchors: true`, and stops gliding over an `<iframe>` such as an embedded map; put `data-lenis-prevent` on any element that should scroll natively when `allowNestedScroll` does not catch it.

## Check it on the built site

On the preview (`npm run build`, then serve), at 1440 wide:

- a wheel step glides over about a second (verify with `npm run record:motion -- --base <origin> --route / --wheel --filmstrip` and `audit:motion`), and under `reducedMotion: 'reduce'` it lands at once;
- `npm run design:review`'s **Pause/Resume** control cleanly freezes and resumes both Lenis inertia and GSAP timelines;
- the skip link still moves focus to the main content, and Page Down and the arrow keys scroll;
- scroll-driven motions and `ScrollTrigger` scrubs stay locked to the viewport without jitter (`audit:composition` reports them, and `world-motion` stays quiet);
- at 390 wide with touch, the page scrolls natively and the menu opens and scrolls;
- after a page change (cross-document, or `<ClientRouter />` and the back button), the new page scrolls with the wheel, and going back restores the position.

Record the Lenis opt-in (`lenis@1.3.28`) in the Art Direction Record (`Motion Tier` rationale or `Decisions`) so `audit:composition` verifies `html.lenis` on the built routes.
