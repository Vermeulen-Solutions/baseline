---
bump: minor
platforms: [emdash, static]
areas: [tooling, skills]
adoption: sync
visible: no
database: no
---

# Add blind multi-grammar A/B/C remixing with 3-up comparison and live photography focal-point & contrast inspector

Studio Shell (`npm run design:review`) adds two art-direction instruments while keeping the canvas focused on visual steering rather than drag-and-drop editing:

1. **Blind multi-grammar `A/B/C` remixing and 3-up comparison:** Every **`Generate now`** and queued request in **`Remix`** and **`+ Add section`** automatically deals structurally divergent `design:layout` blueprints (`layoutGrammars`) onto the request and prints them under `grammars:` in `design:review -- list` and `wait`. Multi-grammar and 3-variant remixes default to **Blind mode** (unlabeled `A | B | C` pills, canvas staging strips, and 3-up headers with labels/summaries/grammars hidden until **`Reveal`** is clicked), paired with a **3-up live section comparison stage** (`1440px` and `390px`, optional `Include Current`, and direct `Keep A/B/C` actions) and optional `--grammar` / `--blind` flags on `variant-publish`.
2. **Contextual photography focal-point and real-pixel contrast inspector:** Opening **`Inspect → Focal point & contrast`** (or clicking any `<ResponsiveImage>`, `<MediaStage>`, `<PhotoSet>`, or `<img>` in **`Tune → Pick element`**) mounts a live draggable focal-point reticle and rail pad that sync `object-position` (`--stage-focus` / `--photo-focus`) simultaneously in both `1440px` and `390px` panes. Studio Shell samples actual rendered pixels behind any overlay text (compositing intervening CSS scrims and handling cross-origin/tainted canvases gracefully) to report live WCAG 2.1 contrast and scrim warnings, and saves exact `focus="X% Y%"` coordinates as structured `kind: "focal"` review notes.

## For sites

Sync the updated `scripts/design-review.mjs`, `scripts/lib/review-*`, `docs/design-canvas.md`, and `.agents/skills/site-art-direction/references/{design-iteration,section-remix}.md` files with `npm run sync:baseline` (or on the next standards update). No site routes, styles, or database schemas change.
