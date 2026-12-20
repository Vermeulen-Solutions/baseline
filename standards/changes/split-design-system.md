---
bump: patch
platforms: [emdash, static]
areas: [tooling]
adoption: sync
visible: no
database: no
---

# Split `scripts/design-system.mjs` into focused modules

Extracted theme/lane constants (`scripts/lib/design-system-lanes.mjs`), fluid clamp/spacing/scale math (`scripts/lib/design-system-fluid.mjs`), and color/contrast/palette utilities (`scripts/lib/design-system-color.mjs`). `scripts/design-system.mjs` re-exports every moved symbol, reducing it from 2,203 lines to 1,155 lines with no API or CLI change.

## For sites

Nothing required; `sync:baseline` copies the three new sibling modules alongside `scripts/design-system.mjs`.
