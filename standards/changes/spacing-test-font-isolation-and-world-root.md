---
bump: patch
platforms: [emdash, static]
areas: [tooling, skills, components, styles]
adoption: sync
visible: no
database: no
---

# Sync desktop menu disclosure accessibility, world/hours defaults, and Phase B review fixes

Synchronizes `details.site-menu` `open` state across desktop viewports (`>=48rem` when `::details-content` is supported) plus `Escape` dismissal on mobile in `src/layouts/SiteShell.astro`, scoping the mobile panel entrance animation in `src/styles/global.css` below `48rem` so desktop sync never flashes.

Updates `src/lib/opening-hours.ts` (`hour: '2-digit'` and compact `HH:MM–HH:MM` ranges), `scripts/design-world.mjs` (`get --width 1600` default so downloaded archive photos stay above the composition `soft-photo` floor), `scripts/capture-sections.mjs` (hiding sticky headers during non-header crops so sticky navigation never occludes section tops), `tests/spacing-tokens.test.mjs` (`--init-client` font isolation via `withSystemFaces`), `.agents/skills/site-art-direction/references/world-building.md` (`:where(:root)` placement for `--reveal-name`), and `.agents/skills/baseline-review-loop/references/phase-b-design-evaluation.md` (clean `dist/` preview gates and stricter anti-template grading).

## For sites

Run `npm run sync:baseline` to update `src/layouts/SiteShell.astro`, `src/styles/global.css`, `src/lib/opening-hours.ts`, `scripts/design-world.mjs`, `scripts/capture-sections.mjs`, `tests/spacing-tokens.test.mjs`, and the skills references.
