---
bump: patch
platforms: [emdash, static]
areas: [tooling, components]
adoption: copy
files: [scripts/audit-motion.mjs, scripts/audit-ui.mjs, scripts/lib/audit-ui-rules.mjs, scripts/setup-impression.mjs, src/lib/shader-surface.ts]
visible: no
database: no
---

# Harden multi-phase canvas contrast, WebKit shader recycling pool, and PinnedScene exit

`audit:ui --contrast` now samples rendered `<canvas>` and `<ShaderSurface>` frames across multiple timeline phases (catching low-contrast flashes at non-zero times and wipe midpoints), refreshes live canvas pixels on hover instead of reusing frozen rest snapshots, isolates cross-origin tainted 2D canvases so they never poison subsequent canvases on the same route, handles modern CSS stacking-context triggers (`fixed`/`sticky`, `will-change`, `view-transition-name`, `mask`, `offset-path`, `transform-style: preserve-3d`), applies canvas-branch CSS filters and sibling scrims while skipping `mix-blend-mode` safely, and recognizes descendant `.pin-spacer` / `[data-pinned]` scroll runways in `empty-band`. `ShaderSurface` adds a DOM WebGL canvas recycling pool so 20+ shader stages scroll cleanly in WebKit with zero context-ceiling errors, defers hidden `0x0` stages, attaches observers even under pool saturation, auto-recovers in-view browser-evicted contexts (including persisted stages), rebinds geometry on persisted preset hot-swaps, completes `wipe` to `1.0` on bottom-of-page seams and non-scrollable viewports, and hibernates image shaders when reduced motion turns on dynamically. `PinnedScene` completes its title fade at `contain 100%` (`contain 82% contain 100%`) before un-pinning under sticky headers and respects Studio Shell `data-baseline-reduced-motion="true"`, while `motion.ts` avoids clobbering paused infinite tweens on reduced-motion retunes and `audit:motion` respects `data-baseline-reduced-motion`.

## For sites

Refresh Baseline-owned scripts and libraries with `npm run site:files -- --site <path> --apply` (or `npm run sync:baseline` on static sites). Sites with a scaffolded `src/components/PinnedScene.astro` can update `.impression-scene__title` to `animation-range: contain 82% contain 100%;` and add `:not([data-baseline-reduced-motion="true"])` to the pinned rules.
