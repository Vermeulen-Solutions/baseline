---
bump: minor
platforms: [emdash, static]
areas: [skills, tooling]
adoption: copy
visible: no
database: no
files: [scripts/design-world.mjs, tests/design-world.test.mjs]
---

# Add page grammars, multi-plane hero depth, motion-language spec, and 3D/font routing

Stage 4 and Stage 5 design guidance in `site-art-direction`, `astro-site-design`, and `new-site-workflow` adds five page grammars with explicit structural forbids, peak budgeting with a cold scroll-through check, a private cross-site fingerprint log for multi-site studios, a one-table motion-language spec and hierarchy, multi-plane CSS hero depth, and `3dviz-pro-max` routing for rare brief-earned vanilla Three.js scenes. `motion-effects-toolbox.md`, `impression-motion.md`, and `rollout-verification.md` also fix `.line-mask` descender clipping, ensure below-the-fold staggered reveals unhide on `focusin`, require visible entry slides and directional corner scrims on pinned scenes, warn on `EADDRINUSE` wrong-port captures, and document dark-mode optical type compensation and `color` inheritance rules; `scripts/design-world.mjs` adds `mona-sans` and `departure-mono` to `FACE_POOL`.

## For sites

Run the site's skill sync (`npm run sync:site-skills -- --stage`, review, and `--apply` on EmDash; `npm run sync:baseline` on static sites) to adopt the updated skill references, and copy `scripts/design-world.mjs` and `tests/design-world.test.mjs` when keeping local design helpers current. No layout, stylesheet, or database changes are required on finished sites.
