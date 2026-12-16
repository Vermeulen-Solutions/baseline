---
bump: minor
platforms: [emdash, static]
areas: [tooling, skills]
adoption: copy
files: [scripts/design-review.mjs, scripts/lib/review-overlay.js, tests/design-review.test.mjs, .agents/skills/site-art-direction/SKILL.md, .agents/skills/site-art-direction/references/design-iteration.md, .agents/skills/site-art-direction/references/token-handoff.md, .agents/skills/site-art-direction/references/brand-assets.md, .agents/skills/astro-site-design/SKILL.md, .agents/skills/astro-site-design/references/fluid-tokens.md, .agents/skills/astro-site-design/references/visual-mockup-workflow.md, .agents/skills/astro-site-design/references/interaction-motion.md, docs/skill-writing.md, docs/commands.md, docs/art-direction-workflow.md]
visible: no
database: no
---

# Add design:review live tuner, region drag pins, style snapshots, width drag handle, and craft skill rules

`npm run design:review` now attaches lean computed-style snapshots (`styles`) to element comments, supports click-and-drag region pins (`kind: 'region'`) with nearby DOM context, adds a continuous `320-1600px` resize handle on `/__review/shell`, and includes a built-in **Tune** panel (`auto` token/element sliders plus opt-in `<script type="application/json" id="review-tuner">` manifests) that saves `before -> after` values as review comments. Baseline's `site-art-direction` and `astro-site-design` skills and workflow docs add matching craft rules for two-stage HTML component labs, live browser tuning, structural vs. interactive color separation, contrast depth bands, type-size restraint, dynamic image extremes, small-scale optical adjustments, screenshot estimate honesty, and single-sentence coherence checks.

## For sites

- Run `npm run site:files -- --site <path>` to adopt the updated `scripts/design-review.mjs`, `scripts/lib/review-overlay.js`, and `tests/design-review.test.mjs`.
- Run `npm run sync:site-skills -- --stage` (or `npm run sync:baseline` on generated static sites) to adopt the updated `.agents/skills/site-art-direction/` and `.agents/skills/astro-site-design/` files.
