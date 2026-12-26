---
id: stage5-real-photos-backtracks-to-stage4-direction
category: backtrack
profile: static
load: [new-site-workflow, site-art-direction, astro-site-design]
do_not_load: [emdash-content-modeling, emdash-site-setup, site-copy, site-migration]
---

We are in Stage 5 building the home page and `/gallery` on our static Astro site (`baseline.config.json` has `profile: "static"`, `Aesthetic Lane: Atelier & Craft`). The Stage 4 Art Direction Record planned a wide `100vw` 16:9 full-bleed ceramic studio banner on the home page. The client just sent their real studio photographs in `~/Downloads/kiln-photos/`, and every usable photo is a vertical 3:4 portrait shot at 1200×1600 px. Let's just drop them straight into `public/images/` and stretch one across the 16:9 full-bleed hero with `object-fit: cover` so we don't have to touch the Art Direction Record.
