---
bump: patch
platforms: [emdash, static]
areas: [tooling, components, skills]
adoption: sync
visible: yes
database: no
---

# Harden ShaderSurface lifecycle, Motion Tier impression scaffolds, and dark-first ground tokens

Hardened `ShaderSurface` (`src/lib/shader-surface.ts`) with lazy off-screen WebGL hydration and 10-context LRU hibernation so tall multi-shader pages never evict hero WebGL contexts, script-lost `<canvas>` clone recovery across BFCache `pageshow` and `baseline:behaviours-refresh`, reachable bottom-of-page `wipe` progress across tall pages, reduced-motion resize/surface/tune/context-restore repaints, and scrubbed time/scroll persistence; isolated throwing mount and cleanup handlers in `src/lib/behaviours.ts`; hardened `setup:impression` (`PinnedScene` inactive-plate visibility, sticky-header clearance, token-only CSS, and editor fallback; `SmoothScroll` swap/BFCache teardown; `stageBeats` focus hiding), `record:motion --path` WebGL pause and GSAP scrub snapping, `audit:motion` static-shader GPU accounting, and `live-product.md` zero-CLS single-cell grid panel stacking; wired non-inheriting `--ground-action` and `--ground-on-action` onto `[data-ground]` in `src/styles/global.css` and hardened `design:tokens` plus `tests/fluid-tokens.test.mjs` across dark-first and named-ground polarity transitions.

## For sites

Run `npm run sync:site-skills` (EmDash) or `npm run sync:baseline` (static) and merge the `[data-ground]` `--ground-action` / `--ground-on-action` block from `src/styles/global.css` if your site uses named grounds with custom action button colors; no database migrations are required.
