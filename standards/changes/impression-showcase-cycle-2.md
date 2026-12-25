---
bump: minor
platforms: [emdash, static]
areas: [components, tooling, skills, docs]
adoption: sync
visible: no
database: no
files: [src/components/ShaderSurface.astro, src/lib/shader-surface.ts]
---

# Photo-coupled optical shaders, borderless showcase layout grammars, tactile `MotionKit` helpers, and expanded motion auditing

`<ShaderSurface>` now accepts an optional `image` (or `poster`) rendered through `<ResponsiveImage>` (`priority`, `focus`, `heroMedia`, `alt`, `sizes`) and ships three GLSL 1.00 ES optical refraction presets (`refract`, `glass`, `ripple`) alongside `caustics`, `wash`, `cloth`, and `grain`, using aspect-matched `bCoverUv()` texture framing, WebGL1 NPOT-safe `CLAMP_TO_EDGE` + `LINEAR` upload, CORS fallback, persisted VRAM release when swapping to non-image routes, and a zero-WebGL static poster fallback under `prefers-reduced-motion: reduce`. `design:layout` wires the four cover scenes (`horizon`, `macro`, `spectrum`, `habitat`), adds six borderless showcase openings (`stage-hud`, `z-sandwich`, `asymmetric-diptych`, `dark-field`, `editorial-bleed`, `kinetic-index`) and four showcase story parts (`stage`, `diptych`, `index`, `curtain`), and supports `--tier` (auto-detecting `Motion Tier` from `AGENTS.md`). `setup:impression` adds zero-allocation `magnetic()` and `cursorFollower()` helpers to `MotionKit`, preserves `html.motion-prep` across `<ClientRouter />` swaps, and suppresses Astro's non-View-Transition `[data-astro-transition-fallback]` root fade when `<PageCurtain />` is active. `design:craft -- aperture` hardens on-demand local ONNX matting across Node 26 and npm 11 via `spawnNpmSync`, `allowScripts`, trailing-slash `publicPath` resolution, child-process `libvips`/RAM isolation, and semantic-matting hole-punch protection. `audit:motion` extends stage release scrubbing, fixes micro-progress `sticky-dead-zone` bypasses while recognizing active `<canvas>`/`<video>` stages, and adds `sticky-header-slice`, `asymmetric-column-void`, `gpu-surface-budget`, and hardware-gated `frame-pacing-jank` (`--max-raf-p95`) checks.

## For sites

Existing sites do not change visual appearance automatically; updates arrive through `sync:baseline` on static profiles or `sync:site-skills` and `site:files` on EmDash sites. Existing `Motion Tier: impression` sites that want optical photo shaders (`refract`, `glass`, `ripple`), `MotionKit` `magnetic()` / `cursorFollower()` helpers, SPA `motion-prep` swap protection, or non-VT `<PageCurtain />` fallback suppression can adopt the updated `ShaderSurface` files and re-run `npm run setup:impression -- --target . --force --apply` (matching their recorded `--no-lenis`, `--transitions`, or `--webgl` flags).
