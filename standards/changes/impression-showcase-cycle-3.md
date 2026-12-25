---
bump: minor
platforms: [emdash, static]
areas: [components, tooling, skills, docs]
adoption: sync
visible: no
database: no
files: [src/styles/expressive.css, src/lib/page-transition-script.ts, src/lib/shader-surface.ts, src/components/AmbientVideo.astro]
---

# Spatial section-continuity primitives, multi-beat pinned choreography guards, and cross-engine showcase hardening

`src/styles/expressive.css` adds three opt-in spatial section-continuity primitives (`.curtain-stack` / `[data-curtain-stack]` with `--curtain-overlap: calc(var(--curtain-radius) + var(--spacing-2xs))` and `overflow: clip` so descendant `position: sticky` stages continue to pin cleanly, `.aperture-expand` / `[data-aperture-expand]`, and `.ground-shift` / `[data-ground-shift]` with `html.motion-prep` / `data-motion-ready="true"` guarded CSS `view()` fallbacks and EmDash editor resets), paired in `setup:impression` (`src/lib/motion.ts`) with five `MotionKit` helpers: `curtainStack()`, `apertureExpand()` (with a `< 85%` first-fold guard), `groundShift()` (with pixel-normalized entry and exit reveal shares), `zSandwich()` (counter-gliding X and Y depth planes with a settle buffer), and `stageBeats()` (weighted multi-beat timelines with sequential zero-overlap caption crossfades). `audit:composition` and `audit:motion` enforce `[data-z-sandwich]` word integrity (`z-sandwich-word-bisection` and `text-covered` when an opaque cutout slices a display word into fragments shorter than four letters without counter-gliding X/Y reveal across `1440px` and `1366x768`), detect under-choreographed tall pinned stages (`single-beat-pin`), and reject root `html`/`body`/`main` `data-audit-void-ok` blanket exemptions while preserving section-scoped exemptions. Cross-browser hardening across Chromium, Firefox, and WebKit makes active `<PageCurtain />` swaps skip native View Transitions unconditionally while suppressing header and scoped `view-transition-name` promotion, hardens `src/lib/page-transition-script.ts` with Firefox `ViewTransition` rejection silencing (`.then(clear, clear)`), WebKit detached-entry `window.navigation.entries()` traversal direction recovery, and live `document.documentElement` lookup, triggers lazy below-fold poster texture uploads on `IntersectionObserver` entry plus `texImage2D` GL-error fallback in `src/lib/shader-surface.ts`, and synchronizes `muted` / `defaultMuted` / `playsInline` IDL properties before `video.load()` in `src/components/AmbientVideo.astro`.

## For sites

Existing sites do not change visual appearance automatically; updates arrive through `sync:baseline` on static profiles or `sync:site-skills` and `site:files` on EmDash sites. Existing `Motion Tier: impression` sites that want the new spatial continuity classes, cross-engine View Transition / WebGL / autoplay fixes, or `MotionKit` `curtainStack()`, `apertureExpand()`, `groundShift()`, `zSandwich()`, and `stageBeats()` helpers can adopt the four updated shared files and re-run `npm run setup:impression -- --target . --force --apply` (matching their recorded `--no-lenis`, `--transitions`, or `--webgl` flags).
