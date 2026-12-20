---
bump: patch
platforms: [emdash, static]
areas: [tooling]
adoption: sync
visible: no
database: no
---

# Split `audit-ui.mjs`, `audit-composition.mjs`, and `capture-sections.mjs`

Extracted pure rule modules into `scripts/lib/audit-ui-rules.mjs` and `scripts/lib/composition-rules.mjs` (both `shared`), and extracted the comparison HTML report builder into `scripts/lib/capture-sections-report.mjs` (`maintainer-only`). All three entrypoints keep browser probes intact and re-export every moved public symbol with no API or CLI change.

## For sites

Nothing required; `sync:baseline` copies `audit-ui-rules.mjs` and `composition-rules.mjs` alongside their entrypoints.
