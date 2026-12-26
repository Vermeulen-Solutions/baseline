---
bump: patch
platforms: [emdash, static]
areas: [components, tooling, skills]
adoption: sync
visible: no
database: no
files: [src/lib/behaviours.ts, src/lib/shader-surface.ts, src/components/AmbientVideo.astro]
---

# Harden interactive design review and section captures for Motion Tier: impression

`design:review` Pause Motion now deterministically freezes and resumes CSS/WAAPI animations, `gsap.globalTimeline`, `Lenis` smooth-scroll inertia (syncing `scrollTo` cleanly before stop and start so `scrollY` never jumps), `<ShaderSurface>` WebGL `requestAnimationFrame` loops (`baseline:motion-pause` + `preserveDrawingBuffer: true`), and `<AmbientVideo>` playback without corrupting `ScrollTrigger` scrub progress. Element picking, inline copy editing, selector generation, and note Jump / `review-capture` scroll restoration now skip GSAP `.pin-spacer` wrappers, unwrap `SplitText` line/word masks to semantic headings, pass through transparent `[data-z-plane]` shells covering deeper `[data-z-sandwich]` content, and route programmatic jumps through `Lenis` + `ScrollTrigger.update()`. Section Remix (`Current | A | B | C`) and `Layers` reorder cleanly tear down and reinitialize `ScrollTrigger`, `SplitText`, and progressive behaviours (`baseline:behaviours-refresh`) so swapped variants never leak triggers or leave `[data-motion-opening]` elements stuck at `opacity: 0`. `review:capture-sections` now preserves `.curtain-stack` rounded-header headroom (`--curtain-overlap`), captures `main > .pin-spacer > section` stages, waits for `[data-shader-ready]` / `[data-shader-texture-ready]` frames (flagging `shader-not-ready`), and matches viewport-relative comments with `scrollY` offsets in `--compare` reports. Six remaining legacy "four-act" references across `.agents/skills/` are aligned to the five-act (`Act I` through `Act V` Closing Curtain) `impression` architecture.

## For sites

Existing sites do not change visual appearance automatically; updates arrive through `sync:baseline` on static profiles or `sync:site-skills` and `site:files` on EmDash sites. Existing `Motion Tier: impression` sites that want the `window.__baselineMotion` `teardown`/`reinit`/`refresh` hooks and pause-safe `SmoothScroll.astro` guards can adopt the updated shared files and re-run `npm run setup:impression -- --target . --force --apply` (matching their recorded `--no-lenis`, `--transitions`, or `--webgl` flags).
