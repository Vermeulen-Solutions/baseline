---
bump: minor
platforms: [emdash, static]
areas: [tooling]
adoption: sync
visible: no
database: no
---

# Design review Studio Shell v3: unified top bar, floating mode pill, and docked right inspector

Replaces the scattered floating drawers, 2-row wrapped bottom dock, and remaining in-iframe panels (`Tune`, `Notes`, `Send`, `Comment` composer) with one cohesive studio shell extracted to `scripts/lib/review-shell.mjs`. Adds a single-row 44px top bar (with `Inspect` popover grouping overlays and emulation), a compact centered mode pill (`Comment`, `Remix`, `Edit text`), and a docked 320px right inspector rail with four tabs: `Design` (merged Mood + element Tune), `Layers` (section order with human-readable labels and hover highlights), `Remix` (active variant switcher + hoisted composer), and `Notes` (comment composer, live note list, and Send verdict). Standalone overlay mode remains unchanged.

## For sites

No migration required. Syncing upgrades `npm run design:review` in place with zero changes to site pages or CSS.
