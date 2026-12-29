# Motion and effects toolbox

Copy-ready CSS and progressive-enhancement mechanics for sites on any motion tier (`task`, `editorial`, or `impression`). Keep [interaction techniques](interaction-techniques.md) for the perceptual rules (the first screen stays visible before script runs, split headlines carry `aria-label`, no layout shift) and [interaction motion](interaction-motion.md) for control timing.

Every pattern below belongs to `@layer components`, reads Baseline `@theme` tokens (`--duration-entrance`, `--duration-dramatic`, `--ease-snappy`, `--ease-smooth`), keeps content readable without JavaScript, and stands still under `prefers-reduced-motion: reduce`.

Register interactive behaviours once from a site script using `registerBehaviours` in `src/lib/behaviours.ts`: it sets `html[data-behaviours-ready="true"]`, passes `{ reducedMotion, signal }`, isolates individual handler failures so sibling behaviours keep mounting, mounts newly registered entries onto dynamically inserted partials or remix previews without re-running mounted pairs, tears down cleanly on `astro:before-swap` and `pagehide`, and remounts on `astro:page-load` and BFCache `pageshow`.

## 1. Masked headline or line rise

Visible at rest; when `data-behaviours-ready="true"` is active, each `.line-mask__inner` rises from below its clip box on `--ease-snappy`. Keep the full sentence in `aria-label` on the heading when splitting into multiple lines. The small negative-compensated block-end padding keeps `overflow: hidden` (and `clip-path` wipes on tight `line-height` display headings) from clipping descenders (`g`, `y`, `p`, `j`).

```css
@layer components {
  .line-mask {
    display: block;
    overflow: hidden;
    padding-block-end: 0.14em;
    margin-block-end: -0.14em;
  }

  .line-mask__inner {
    display: block;
  }

  @media (prefers-reduced-motion: no-preference) {
    html[data-behaviours-ready="true"] .line-mask__inner {
      animation: line-rise var(--duration-dramatic) var(--ease-snappy) both;
      animation-delay: calc(var(--line-index, 0) * 70ms);
    }
  }

  @keyframes line-rise {
    from {
      transform: translateY(105%);
    }
    to {
      transform: translateY(0);
    }
  }
}
```

## 2. Staggered below-the-fold reveal

Use for sections or list items below the first screen. Elements already visible in the initial viewport reveal immediately on mount instead of waiting on intersection; elements above the fold stay static so `check:quality` never flags `first-viewport-hidden` or `first-viewport-scroll-motion`. Both `:not(:focus-within)` in CSS and the `focusin` listener below ensure browser scroll-into-view during keyboard `Tab` navigation never leaves a focused control invisible at the viewport edge.

```css
@layer components {
  [data-stagger-item] {
    opacity: 1;
    transform: none;
  }

  @media (prefers-reduced-motion: no-preference) {
    html[data-behaviours-ready="true"] [data-stagger-item]:not([data-shown]):not(:focus-within) {
      opacity: 0;
      transform: translateY(1.25rem);
    }

    html[data-behaviours-ready="true"] [data-stagger-item][data-shown],
    html[data-behaviours-ready="true"] [data-stagger-item]:focus-within {
      transition:
        opacity var(--duration-entrance) var(--ease-smooth),
        transform var(--duration-entrance) var(--ease-snappy);
      transition-delay: calc(var(--stagger-index, 0) * 55ms);
    }
  }
}
```

```ts
import type { BehaviourEntry } from './behaviours';

export const staggerReveal: BehaviourEntry = [
  '[data-stagger-group]',
  (group, { reducedMotion, signal }) => {
    const items = [...group.querySelectorAll<HTMLElement>('[data-stagger-item]')];
    items.forEach((item, index) => item.style.setProperty('--stagger-index', String(index)));
    if (reducedMotion || typeof IntersectionObserver === 'undefined') {
      items.forEach((item) => { item.dataset.shown = 'true'; });
      return;
    }
    const vh = window.innerHeight || 0;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const el = entry.target as HTMLElement;
          el.dataset.shown = 'true';
          observer.unobserve(el);
        }
      },
      { rootMargin: '0px 0px -8% 0px' },
    );
    for (const item of items) {
      if (item.getBoundingClientRect().top < vh * 0.95) {
        item.dataset.shown = 'true';
      } else {
        observer.observe(item);
      }
    }
    group.addEventListener(
      'focusin',
      (event) => {
        const target = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-stagger-item]') : null;
        if (target && !target.dataset.shown) {
          target.dataset.shown = 'true';
          observer.unobserve(target);
        }
      },
      { signal },
    );
    signal.addEventListener('abort', () => observer.disconnect(), { once: true });
    return () => observer.disconnect();
  },
];
```

## 3. Sticky split with scroll-linked media swap

Two columns on desktop where one pane stays sticky while steps scroll past and swap the active `[data-split-plate]`; stacks as ordinary image-above-copy blocks on narrow screens.

```css
@layer components {
  .sticky-split {
    display: grid;
    gap: var(--spacing-grid);
  }

  .sticky-split__media {
    display: grid;
  }

  .sticky-split__plate {
    grid-area: 1 / 1;
    opacity: 0;
    transition: opacity var(--duration-base) var(--ease-smooth);
  }

  .sticky-split__plate[data-active="true"] {
    opacity: 1;
  }

  @media (min-width: 48rem) {
    .sticky-split {
      grid-template-columns: minmax(0, 1fr) minmax(0, 1.1fr);
      align-items: start;
    }

    .sticky-split__media {
      position: sticky;
      inset-block-start: calc(var(--header-height, 0px) + var(--spacing-m));
    }
  }
}
```

```ts
import type { BehaviourEntry } from './behaviours';

export const stickySplit: BehaviourEntry = [
  '[data-sticky-split]',
  (root, { signal }) => {
    const plates = [...root.querySelectorAll<HTMLElement>('[data-split-plate]')];
    const steps = [...root.querySelectorAll<HTMLElement>('[data-split-step]')];
    if (!plates.length || !steps.length || typeof IntersectionObserver === 'undefined') return;
    const activate = (key: string | undefined) => {
      plates.forEach((plate) => {
        plate.dataset.active = plate.dataset.splitPlate === key ? 'true' : 'false';
      });
    };
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.find((entry) => entry.isIntersecting);
        if (visible) activate((visible.target as HTMLElement).dataset.splitStep);
      },
      { rootMargin: '-35% 0px -45% 0px' },
    );
    steps.forEach((step) => observer.observe(step));
    signal.addEventListener('abort', () => observer.disconnect(), { once: true });
    return () => observer.disconnect();
  },
];
```

## 4. Pointer-tracked surface spotlight

Gated to `@media (hover: hover) and (pointer: fine)` and disabled under `reducedMotion`. Writes `--spot-x` and `--spot-y` directly on each card rather than on a large ancestor so style recalculation stays scoped to one card.

```css
@layer components {
  .spot-card {
    position: relative;
    overflow: hidden;
  }

  @media (hover: hover) and (pointer: fine) {
    .spot-card::after {
      content: "";
      position: absolute;
      inset: 0;
      pointer-events: none;
      opacity: 0;
      background: radial-gradient(
        18rem circle at var(--spot-x, 50%) var(--spot-y, 50%),
        var(--color-action-subtle),
        transparent 70%
      );
      transition: opacity var(--duration-base) var(--ease-smooth);
    }

    .spot-card:hover::after {
      opacity: 1;
    }
  }
}
```

```ts
import type { BehaviourEntry } from './behaviours';

export const surfaceSpotlight: BehaviourEntry = [
  '.spot-card',
  (card, { reducedMotion, signal }) => {
    if (reducedMotion) return;
    card.addEventListener(
      'pointermove',
      (event) => {
        const rect = card.getBoundingClientRect();
        card.style.setProperty('--spot-x', `${Math.round(event.clientX - rect.left)}px`);
        card.style.setProperty('--spot-y', `${Math.round(event.clientY - rect.top)}px`);
      },
      { signal, passive: true },
    );
  },
];
```

## 5. Clip-path image wipe and angled bands

Animate `clip-path` only inside `@media (prefers-reduced-motion: no-preference)` and trigger via an `IntersectionObserver` toggle or hover/focus state. Keep angled band cuts shallower on narrow screens (`--clip-depth: 1.5rem` below `48rem`) so text keeps its inner padding.

```css
@layer components {
  .band-angled {
    --clip-depth: 1.5rem;
    padding-block: calc(var(--spacing-section) + var(--clip-depth));
    clip-path: polygon(0 var(--clip-depth), 100% 0, 100% calc(100% - var(--clip-depth)), 0 100%);
  }

  @media (min-width: 48rem) {
    .band-angled {
      --clip-depth: 3.5rem;
    }
  }

  @media (prefers-reduced-motion: no-preference) {
    html[data-behaviours-ready="true"] [data-wipe]:not([data-shown]) {
      clip-path: inset(0 0 100% 0);
    }

    html[data-behaviours-ready="true"] [data-wipe][data-shown] {
      clip-path: inset(0 0 0 0);
      transition: clip-path var(--duration-dramatic) var(--ease-snappy);
    }
  }
}
```

## 6. Scroll-driven parallax or scale

Keep scroll-driven rules below the first viewport so elements never render partially settled on initial paint. Always write `animation-name`, `animation-timing-function`, and `animation-fill-mode` as longhands beside `animation-timeline: view()` so production CSS minification does not fold them into an invalid shorthand (`check:css` enforces this).

```css
@layer components {
  @media (prefers-reduced-motion: no-preference) {
    @supports (animation-timeline: view()) {
      .parallax-plate img {
        animation-name: plate-drift;
        animation-timing-function: linear;
        animation-fill-mode: both;
        animation-timeline: view();
        animation-range: entry 0% exit 100%;
      }
    }
  }

  @keyframes plate-drift {
    from {
      transform: translateY(-4%) scale(1.06);
    }
    to {
      transform: translateY(4%) scale(1.06);
    }
  }
}
```

## 7. Stacked sticky cards

Apply sticky stacking only from `@media (min-width: 48rem)` where the viewport has room for stacked headers, falling back to an ordinary vertical gap on phones. Use `.card-pile` below instead of the shipped `.stack-cards` / `.stack-card` helper in `global.css` when narrow mobile viewports need an unstacked vertical gap and `var(--header-height, 0px)` header clearance.

```css
@layer components {
  .card-pile {
    display: grid;
    gap: var(--spacing-m);
  }

  @media (min-width: 48rem) {
    .card-pile__item {
      position: sticky;
      inset-block-start: calc(var(--header-height, 0px) + var(--spacing-m) + var(--stack-index, 0) * 1.5rem);
    }
  }
}
```

## 8. SVG stroke draw on scroll

Compute `pathLength="1"` on the SVG `<path>` so `stroke-dasharray: 1` works without measuring pixel path lengths in JavaScript.

```css
@layer components {
  @media (prefers-reduced-motion: no-preference) {
    @supports (animation-timeline: view()) {
      .stroke-draw {
        stroke-dasharray: 1;
        stroke-dashoffset: 1;
        animation-name: draw-line;
        animation-timing-function: linear;
        animation-fill-mode: both;
        animation-timeline: view();
        animation-range: entry 15% cover 55%;
      }
    }
  }

  @keyframes draw-line {
    to {
      stroke-dashoffset: 0;
    }
  }
}
```

## 9. Multi-plane layered hero depth (CSS parallax without WebGL)

Use on hero-led showcase briefs where spatial depth beyond a single flat photograph serves the subject, without adding WebGL or a client framework.

- **Prepare real compositing planes:** create a clean background plate with the extracted subject removed and reconstructed (so differential scroll never reveals a duplicate subject or hole), a genuine alpha-channel subject cutout inspected against contrasting backgrounds to eliminate matte halos, a semantic HTML typography plane, and a subtle rear or foreground atmospheric plane.
- **Separate layer rates with composited `transform`:** drive differential depth inside `@media (prefers-reduced-motion: no-preference)` and `@supports (animation-timeline: view())` using longhand `animation-name`, `animation-timing-function`, and `animation-fill-mode`. Keep the first screen visibly composed on initial load before scroll begins.
- **Anchor shared contact points:** give a person standing on terrain or a product resting on a plinth a shared contact-point pivot and matching base translation so scaled layers stay physically grounded instead of floating.
- **Art-direct mobile separately:** adjust crop, focal pivot, travel distance, and plane order at narrow widths (placing display copy above the subject on phones even when desktop type passes behind the subject).
- **Hold a complete poster fallback and readable contrast:** render a settled static poster composition until every layer asset has loaded, keep essential headings and calls to action as semantic HTML with a directional corner scrim behind text rather than dimming the whole photograph, and collapse to a static composition with zero extra pinned scroll height under `prefers-reduced-motion: reduce`.
