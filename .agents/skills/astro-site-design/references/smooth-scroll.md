# Smooth scroll (ticker-coupled Lenis on `Motion Tier: impression`)

Read this on `Motion Tier: impression` sites (where `npm run setup:impression -- --target . --apply` scaffolds ticker-coupled Lenis by default, with `--no-lenis` available for form-heavy or directory-first sites), or when another tier records an explicit scroll-smoothing dependency decision. `npm run audit:composition` checks for `html.lenis` whenever the Art Direction Record opts into Lenis (record `"no Lenis"` and pass `--no-lenis` when keeping native scroll explicit). On `task` and `editorial` tiers, omit Lenis unless the record documents a scroll-smoothing dependency decision.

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
npm run setup:impression -- --target . --apply
# To keep native wheel scroll on form-heavy or directory-led impression sites:
npm run setup:impression -- --target . --no-lenis --apply
```

`setup:impression` installs `lenis@1.3.28` and scaffolds `src/components/SmoothScroll.astro` with `autoRaf: false` driven directly by `gsap.ticker` (with `gsap.ticker.lagSmoothing(0)` in `src/lib/motion.ts` so pinned `ScrollTrigger` stages and scrubbed captions advance on the exact same animation frame without two-RAF jitter), reading `--lenis-lerp` live from `:root` for `design:review` Tune sliders, emitting `baseline:lenis` velocity/direction updates into `MotionKit.scrollState`, bypassing the EmDash visual editor and `prefers-reduced-motion: reduce`, pausing under `[data-page-curtain]` or `[data-interlude]` route covers, and wiring `design:review`'s Pause/Resume hook (`<SmoothScroll slot="body-end" />` inside `SiteShell`):

```astro
---
/** Ticker-coupled smoothed wheel scrolling for an impression-led site. */
---
<script>
  import Lenis from 'lenis';
  import 'lenis/dist/lenis.css';

  const w = window as typeof window & {
    smoothScroll?: Lenis;
    __baselineGsap?: {
      ticker: { add: (fn: (time: number) => void) => void; remove: (fn: (time: number) => void) => void };
    };
    __baselineScrollTrigger?: { update: () => void };
  };
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const covered = () => {
    const layer = document.querySelector<HTMLElement>('[data-interlude], [data-page-curtain]');
    return Boolean(layer && layer.dataset.state && layer.dataset.state !== 'idle');
  };
  let detachRaf: (() => void) | null = null;

  function readLerp(): number {
    const raw = Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--lenis-lerp'));
    return Number.isFinite(raw) && raw > 0 && raw <= 1 ? raw : 0.1;
  }

  function attachTicker(lenis: Lenis) {
    detachRaf?.();
    if (w.__baselineGsap?.ticker) {
      const tick = (time: number) => lenis.raf(time * 1000);
      w.__baselineGsap.ticker.add(tick);
      detachRaf = () => w.__baselineGsap?.ticker.remove(tick);
      return;
    }
    let rafId = 0;
    const loop = (now: number) => {
      lenis.raf(now);
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);
    detachRaf = () => cancelAnimationFrame(rafId);
  }

  function start() {
    if (reducedMotion.matches) return;
    if (new URLSearchParams(location.search).has('_edit') || document.getElementById('emdash-toolbar')) return;
    const lenis = new Lenis({
      autoRaf: false,
      lerp: readLerp(),
      anchors: true,
      allowNestedScroll: true,
      stopInertiaOnNavigate: true,
    });
    w.smoothScroll = lenis;
    lenis.on('scroll', () => w.__baselineScrollTrigger?.update());
    attachTicker(lenis);
    if (covered()) lenis.stop();
  }

  start();
  window.addEventListener('baseline:motion-ready', () => {
    if (w.smoothScroll) attachTicker(w.smoothScroll);
  });
  document.addEventListener('astro:before-preparation', () => w.smoothScroll?.stop());
  document.addEventListener('astro:after-swap', () => {
    detachRaf?.();
    detachRaf = null;
    w.smoothScroll?.destroy();
    w.smoothScroll = undefined;
    start();
  });
  document.addEventListener('interlude:idle', () => w.smoothScroll?.start());
  document.addEventListener('page-curtain:idle', () => w.smoothScroll?.start());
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
