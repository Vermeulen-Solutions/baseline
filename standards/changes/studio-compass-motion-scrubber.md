---
bump: minor
platforms: [emdash, static]
areas: [tooling, skills]
adoption: sync
visible: no
database: no
---

# Add Visual Taste Compass 4-up explorer and Motion & Scroll-Choreography Scrubber with 5-frame filmstrip capture

Studio Shell (`npm run design:review`) adds the final two art-direction steering instruments while keeping permanent top-bar chrome unchanged:

1. **Visual Taste Compass (4-up live visual explorer):** Accessible from **`Tune → Open Taste Compass`**, **`Harness → Compass`**, and **`⌘K`** without top-bar clutter. Renders the actual page live across a 4-up thumbnail matrix (`1440px` or `390px`) driven by a 2D **`Quiet ↔ Expressive` × `Editorial ↔ Architectural`** taste pad, WCAG-safe ground/contrast/type/radius combinations, a **`Closer to that one`** convergence loop, and plain-language nudges (`warmer`, `cooler`, `tighter`, `more-air`, `bolder-type`, `quieter-type`, `higher-contrast`, `softer-contrast`, `sharper-edges`, `softer-corners`). Clicking **`Promote direction`** previews the winner live and queues a structured `kind: "compass"` review note (`compassSpec`) to update `src/styles/global.css` and the Art Direction Record in `AGENTS.md`.
2. **Motion & Scroll-Choreography Scrubber (mini video timeline):** Auto-surfaces on `Motion Tier: impression` and `custom` pages (or when `MotionHead` runtime / `--motion-scrub`, `--motion-parallax`, `--lenis-lerp` tokens are detected) while keeping ordinary `task` and `editorial` sites unobstructed, with a manual toggle in **`Inspect → Motion scrubber`** and **`⌘K`**. Syncs a **0% to 100% scroll-progress scrubber** across Desktop (`1440px`) and Phone (`390px`) panes with clickable `load`, `25%`, `50%`, `95%`, and live section seam markers, adds **`0.25×` / `0.5×` / `1×` slow-motion** across GSAP timelines, WAAPI animations, and CSS transitions/animations without double-slowing token durations, and lets the owner click **`Pin this frame`** to save a `kind: "motion"` note with an automatic **5-frame Playwright motion filmstrip** (`review-captures/<id>-f1.png` through `f5.png`) streamed into the Notes card and printed in `design:review -- list`.

## For sites

Sync the updated `scripts/design-review.mjs`, `scripts/lib/review-*`, `docs/design-canvas.md`, and `.agents/skills/site-art-direction/references/design-iteration.md` files with `npm run sync:baseline` (or on the next standards update). No site routes, styles, or database schemas change.
