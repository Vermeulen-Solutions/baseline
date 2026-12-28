---
bump: none
platforms: [emdash, static]
areas: [tooling]
adoption: none
visible: no
database: no
---

# Narrow Sveltia guide version matcher to the pin sentence

`scripts/sveltia-pin.mjs` now matches `The admin HTML pins Sveltia **x.y.z**` instead of any bold `Sveltia **x.y.z**` mention, so historical version notes in `profiles/static-sveltia/project/docs/sveltia-cms.md` no longer cause `sveltia-pin --apply` (and the weekly upstream workflow) to fail. `tests/sveltia-pin.test.mjs` now also verifies `rewriteGuideVersion` against the checked-in guide.

## For sites

Nothing. This fixes Baseline's own weekly Sveltia CMS pin automation.
