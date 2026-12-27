---
bump: minor
platforms: [emdash, static]
areas: [components, skills, docs]
adoption: copy
visible: no
database: no
files: [src/components/Carousel.astro, src/lib/carousel.ts, tests/carousel.test.mjs]
---

# Add opt-in accessible Carousel primitive

Adds the opt-in `Carousel` primitive (`src/components/Carousel.astro` and `src/lib/carousel.ts`) upgrading `.reel-snap` with a CSS `scroll-snap` track and a lightweight progressive controller providing WCAG 2.5.1 and 2.5.7 single-press previous/next controls with focus-preserving `aria-disabled` boundary states, track and indicator keyboard navigation, RTL-safe scrolling across Chromium, Firefox, and WebKit, optional slide counter and indicators announced via `Announcer`, `prefers-reduced-motion` instant scroll, a zero-JS scrollable fallback, and `AbortSignal` teardown across Astro View Transitions and BFCache restoration. Existing pages are unaffected until a site imports `Carousel`.

## For sites

Opt-in: nothing changes on existing sites. Sites that want an accessible horizontal carousel can adopt `src/components/Carousel.astro` and `src/lib/carousel.ts` via `npm run site:files -- --site <path> --apply --files src/components/Carousel.astro,src/lib/carousel.ts` and sync updated skills (`npm run sync:site-skills`).
