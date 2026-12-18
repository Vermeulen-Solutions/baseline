---
bump: minor
platforms: [emdash, static]
areas: [tooling, skills]
adoption: sync
visible: no
database: no
---

# Loosen art-direction floors, de-template design skills, and enforce universal legibility checks

Moves stylistic and template-shape checks (`bare-page`, `world-motion`, `impression-motion`, `layout-grid`, `header-world`) in `scripts/audit-composition.mjs` from exit-1 floors to advisory prompts while promoting text legibility (`LEGIBILITY_FLOOR`) and `soft-photo` to universal floors across every site. Relaxes `scripts/check-art-direction.mjs` so `Motion Tier`, `Layout Grid`, `Header`, `World` (`WORLD_BAR.inventory` reduced to 3, 0+ CSS `@keyframes`), `Sources`, and `faces.md` are brief-driven optional record entries (`custom`, `freeform`, `minimal`, `overlay`, `none` accepted) alongside a genre-neutral reference exemplar check (`first screen`, `type`, `composition`, or `craft` at 3). Updates `site-art-direction`, `astro-site-design`, `AGENTS.md`, `capability-routing.md`, and docs to replace generic template defaults with subject-led design discipline and document 2.5D multi-plane parallax and build-time Nano Banana 3 perception routes.

## For sites

Run `npm run sync:baseline` to update `scripts/audit-composition.mjs`, `scripts/check-art-direction.mjs`, and the maintained skills and rules. Existing Art Direction Records remain valid without edits.
