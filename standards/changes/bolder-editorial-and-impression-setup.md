---
bump: minor
platforms: [emdash, static]
areas: [tooling, skills]
adoption: sync
visible: no
database: no
---

# Make editorial defaults bolder and add opt-in setup:impression scaffold

Separates `task`, `editorial`, and `impression` motion posture across `impression-motion.md`, `astro-site-design/SKILL.md`, and `design-iteration.md`: `editorial` now defaults to `Variance 7, Motion 5, Density 5` with pure-CSS scroll-driven staging (`@supports (animation-timeline: view())`) and full-bleed tonal flips without requiring Lenis or Interlude, while `task` stays restrained. Adds `loud` + `impression` cover/choreography patterns (unobstructed hero, edge-to-edge display type interacting with hero pixels, kinetic seams/diagonal wipes, poster closing) and introduces `scripts/setup-impression.mjs` (`npm run setup:impression`) to scaffold `SmoothScroll.astro`, a CSS-only `PinnedScene.astro`, and patched non-WebGL Interlude files dry-run-first.

## For sites

No migration or template edits required. Existing sites receive the updated skill guidance and `npm run setup:impression` on the next sync. New `Motion Tier: impression` builds can run `npm run setup:impression -- --target . --interlude-src ../interlude-src --transition curtain --apply` instead of copying and patching Interlude files manually.
