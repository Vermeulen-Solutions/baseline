---
bump: minor
platforms: [emdash, static]
areas: [skills]
adoption: sync
visible: no
database: no
---

# Add Stage 5 Interactive Pre-Flight sweep before owner review and Brief 4 to phase-b evaluation

Adds a bounded Interactive Pre-Flight pass to Stage 5 (`new-site-workflow/references/build-verify-launch.md` and `impeccable-passes.md`) requiring `--sweep`, `--reduced-motion`, `--noscript`, `--contrast`, `check:quality`, and a single live-state browser sweep (mobile menu drawer, filters/tabs, `#id` anchor clearance, hover occlusion, and zero console errors) before presenting `design:review` to the owner. Also adds Brief 4 (Kinetic Sound & Light Pavilion with `Motion Tier: custom` and `Layout Grid: freeform`) to `baseline-review-loop/references/phase-b-design-evaluation.md`.

## For sites

Run `npm run sync:baseline` (static) or `npm run sync:site-skills` / `npm run sync:emdash-skills` to update `new-site-workflow` and `baseline-review-loop` skill references.
