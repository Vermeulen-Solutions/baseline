---
bump: patch
platforms: [emdash, static]
areas: [tooling, skills]
adoption: manual
visible: no
database: no
---

# Avoid sticky header overlap in design:review and align #review-tuner schema and CLI guidance

Updates `scripts/lib/review-overlay.js` so the unframed top-right `.top-vp-bar` clears top sticky or fixed site headers instead of overlapping header links and controls, accepts both `var` and `variable` plus numeric `default` fallbacks in `#review-tuner` manifests, and validates `#review-tuner` once on overlay connect so malformed entries warn in the browser console before the Tune drawer is opened.

Updates `.agents/skills/site-art-direction/references/design-iteration.md` to document both `var` and `variable` in `#review-tuner`, list exact `ack`, `resolve`, `dismiss` (`--note`), and `reply` CLI flags, and explain how to close `keep`-tagged comments.

## For sites

Run `npm run sync:baseline` to update `scripts/lib/review-overlay.js` and `.agents/skills/site-art-direction/references/design-iteration.md` if your site uses `npm run design:review`.
