---
bump: minor
platforms: [emdash, static]
areas: [tooling, skills]
adoption: sync
visible: no
database: no
---

# Add Settle & Carry Across DNA workflow and Round Time Machine wipe curtain to Studio Shell

Studio Shell (`npm run design:review`) adds two art-direction workflows plus two live-review polish fixes:

1. **First-class Settle & Carry Across:** Clicking **Settle section** in `Layers` extracts a live visual DNA card (ground, rhythm, type scale, border/radius physics, media treatment, layout hint, and cropped preview) and pins it in the inspector rail via `/__review/settled`. Clicking **Carry from `<Section>`** on any sibling section in `Layers` or on another route card in `Site` view queues a structured `kind: "carry"` request instructing the agent to match the settled section's surface, typography, border/radius, and rhythm physics while diverging layout geometry.
2. **Round-by-Round Visual Time Machine:** Every **Send** and variant **Keep** automatically saves a lightweight sanitized frozen HTML+CSS checkpoint (`Round 1`, `Round 2`, …) under `review-rounds/` served at `/__review/rounds/:id/page` with `script-src 'none'`. The top-bar **Rounds** control opens a draggable/keyboard before/after wipe curtain (`Round N | Current`) paired with the pinned notes resolved between them and one-click single-section **Revert** buttons (`kind: "revert"`).
3. **Polish fixes:** Suppresses the `"Round complete"` status banner and top pill whenever unsent drafts, reopened notes, or live Tune/Layers overrides exist, and keeps compact mobile header menu-toggle controls (e.g. `<button>Menu</button>`) intact under `Long copy` stress at `390px`.

## For sites

Sync the updated `scripts/design-review.mjs`, `scripts/lib/review-*`, `.gitignore` (`audit/review-rounds/`), `docs/design-canvas.md`, and `.agents/skills/site-art-direction/references/design-iteration.md` files with `npm run sync:baseline` (or on the next standards update). No site routes, styles, or database schemas change.
