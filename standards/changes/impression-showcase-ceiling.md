---
bump: minor
platforms: [emdash, static]
areas: [components, styles, tooling, skills, docs]
adoption: sync
visible: no
database: no
files: [src/components/AmbientVideo.astro, src/components/ShaderSurface.astro, src/lib/shader-surface.ts, src/components/IndexList.astro, src/layouts/SiteShell.astro, src/lib/page-transition-script.ts, src/styles/expressive.css]
---

# Raise the `Motion Tier: impression` showcase ceiling with ambient mediums, ticker-coupled Lenis, and calibrated studio gates

`setup:impression` now enables ticker-coupled `Lenis` (`autoRaf: false` driven by `gsap.ticker` with `lagSmoothing(0)`) by default (`--no-lenis` opt-out), raises the decoded script budget to `240 KB` (`300 KB` with `--webgl` / `ogl@1.0.11`), extends `MotionHead` and `first-viewport-hidden` to a `2200ms` morph-aware opening window (`[data-vt-morphed]`), and adds `--transitions` to scaffold a self-contained GSAP `PageCurtain.astro` over `<ClientRouter />` without cloning external repositories. Baseline also ships `AmbientVideo.astro` (paired with `media:prepare --preset preserve --reason` magic-byte verification for `.mp4` and `.webm`), zero-dependency WebGL `ShaderSurface.astro` (`caustics`, `wash`, `cloth`, `grain`), `IndexList` `previewMode="floating"` and `vtTitle`, `design:craft -- aperture --mode room --backend auto` (lazy local ONNX matting and optional `GEMINI_API_KEY` segmentation with flood-fill fallback), `--display-fit-max` on `.display-fit`, live `--motion-scrub` / `--motion-parallax` / `--lenis-lerp` sliders in `design:review`, `transform-percent-double-offset` detection in `audit:motion`, and streamlined `impression` workflow gates (folding standalone HTML concepts into two live Stage 4.5 Kinetic Sandbox variants, retiring `STUDIO_LEVEL` element counts on `impression`, capping Stage 5 comparison moves at 1 to 3 structural/scale/medium moves where subtractions count, and replacing the B2B Nielsen table on `impression` showcase routes with a 5-axis Studio Spatial & Kinetic Feel Check).

## For sites

Existing sites do not change visual appearance automatically; updates arrive through `sync:baseline` on static profiles or `sync:site-skills` and `site:files` on EmDash sites. Existing `Motion Tier: impression` sites that want ticker-coupled Lenis, the `240 KB` script budget, morph-safe `MotionHead`, or `<PageCurtain />` can re-run `npm run setup:impression -- --target . --apply` (adding `--no-lenis`, `--transitions`, or `--webgl` to match their Art Direction Record) and adopt `AmbientVideo.astro`, `ShaderSurface.astro`, or `IndexList` `previewMode="floating"` where their direction calls for them.
