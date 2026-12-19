---
bump: minor
platforms: [emdash, static]
areas: [tooling]
adoption: sync
visible: no
database: no
---

# Design review Add section (`kind: "insert"`) flow

Adds an AI-first `+ Add section` workflow inside Studio Shell v3's `Layers` tab (plus hover `+` insertion dividers between sections), supporting `Before | After` placement, 12 section-type chips, optional direction notes, and `2 | 3` variants. Extends `variant-publish` and `review-variants.mjs` with `--mode replace|insert` and `--position before|after` so new section previews reuse the existing `@scope` variant switcher (`None | A | B | C`) with zero extra page mutation until accepted.

## For sites

No migration required. Syncing upgrades `npm run design:review` in place with zero changes to site pages or CSS.
