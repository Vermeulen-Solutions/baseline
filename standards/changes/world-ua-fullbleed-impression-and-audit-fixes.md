---
bump: patch
platforms: [emdash, static]
areas: [tooling, skills, styles]
adoption: sync
visible: no
database: no
---

# Identify design-world to Wikimedia, fix full-bleed grounded main specificity, harden spacing tests and sr-only edge checks, and refine impression-motion guide

Updates `scripts/design-world.mjs` to send a policy-compliant Wikimedia `User-Agent` (`BaselineDesignWorld/1.0 (https://github.com/Vermeulen-Solutions/baseline)`) so Commons searches avoid unidentified-client HTTP 429 throttling.

Restores `.site-main` class specificity on the `automatic-v2` full-bleed `[data-ground]`/`[data-surface]` rule in `src/styles/global.css` so grounded sections expand full width without per-site `.site-main` overrides. Updates `tests/spacing-tokens.test.mjs` (`stripSiteGrounds`) so custom `[data-ground]` rules in `global.css` do not fail `--lane neutral` isolated tests, updates `scripts/audit-ui.mjs` (`edgeCheck` and `decorationObstacles`) to skip visually clipped `.sr-only` text nodes such as hidden table captions in `Hours.astro`, and refines `.agents/skills/astro-site-design/references/impression-motion.md` (`main:focus:not(:focus-visible)`, shared layout import for client-router scripts, opaque pinned-stage plate backing, and non-overlapping crossfade timing).

## For sites

Run `npm run sync:baseline` to update `scripts/design-world.mjs`, `scripts/audit-ui.mjs`, `src/styles/global.css`, `tests/spacing-tokens.test.mjs`, and the `impression-motion.md` reference.
