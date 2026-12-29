---
bump: patch
platforms: [emdash, static]
areas: [tooling, skills, docs]
adoption: sync
visible: no
database: no
---

# Converge Design Canvas, Motion, Shader, and token contracts across skills, docs, and ground diagnostics

Added a `[data-ground]` property-origin hint to `design:tokens` missing-token contrast errors (so a rule missing `--ground-bg` or `--ground-text` points directly to `--ground-*` in `[data-ground="<name>"]` rather than an unmapped `--color-surface` alias), and aligned maintained skill references and public documentation across `ShaderSurface` (`rig`, `wipe`, `rigAmplitude`, `wipeProgress`, lazy off-screen WebGL hydration, and 10-context LRU hibernation), `setup:impression` (`260 KB` default decoded script budget, `PinnedScene.astro` release-title fade and inactive-plate focus safety, and `motion.ts` post-registrar reduced-motion settling), `behaviours.ts` (per-handler error isolation and incremental late-DOM mounting), `[data-ground]` (`--ground-action` / `--ground-on-action` and `--dark-first` polarity synthesis), Studio Shell (`scripts/lib/review-protocol.mjs`, `:root` Tune and Shader preset replay across route swaps/3-up/Rounds/Site, and in-view `unready-canvas` gating), and multilingual `static` / `static-sveltia` per-page `<Base language="...">` metadata.

## For sites

Run `npm run sync:site-skills` (EmDash) or `npm run sync:baseline` (static) to receive the updated `design:tokens` ground hint, skill references, and documentation.
