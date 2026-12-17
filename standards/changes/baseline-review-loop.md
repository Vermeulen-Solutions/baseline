---
bump: patch
platforms: [emdash, static]
areas: [tooling, skills]
adoption: none
visible: no
database: no
---

# Add maintainer-only baseline-review-loop exclusion and section capture helper

Adds `MAINTAINER_ONLY_SKILLS` in `scripts/standards-distribution.mjs` and excludes `baseline-review-loop` from `scripts/skill-sync.mjs` and `scripts/standards-paths.mjs` so maintainer-only evaluation harnesses never ship to client sites or surface in client `notInstalled` skill-sync prompts. Adds `scripts/capture-sections.mjs` (`npm run review:capture-sections`, classified `maintainer-only`) for cropped per-section/component screenshots and layout metrics in Baseline maintenance runs.

## For sites

Nothing
