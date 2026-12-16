---
bump: minor
platforms: [emdash, static]
areas: [skills, tooling, docs]
adoption: sync
visible: no
database: no
---

# Generalized site-migration skill and rendered migration guardrails

Added the distributed `site-migration` skill across all profiles (`emdash`, `static`, `static-sveltia`) for non-WordPress website-builder, headless-CMS/API, repository and URL-only migrations, along with `npm run migration:guardrails` (`scripts/check-migration-guardrails.mjs`) for cited rendered-DOM guardrail checks and `npm run migration:extract-motion` (`scripts/extract-motion.mjs`) for literal Webflow IX2/IX3 and Framer motion extraction. Updated `migration-report.mjs`, `check-migration-locale.mjs` and `capture-routes.mjs` with non-aggregated per-dimension coverage tables, uploaded-media validation, unresolved action requirements, `translation_group` linkage verification and `--record-requests` asset-host capture.

## For sites

Run `npm run sync:site-skills` (on EmDash sites) or `npm run sync:baseline` (on generated static sites) to pick up the `site-migration` skill, updated migration/content references, guardrail/motion scripts and updated `package.json` scripts.
