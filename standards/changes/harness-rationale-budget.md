---
bump: minor
platforms: [emdash, static]
areas: [tooling]
adoption: sync
visible: no
database: no
---

# `Why:` rationale support on settled exemplars and `check:skills -- --budget` diagnostics

`scripts/check-art-direction.mjs` now validates `- **Why:**` rationale lines inside `audit/settled/<slug>.md` exemplars (warning when omitted on existing exemplars and enforcing presence under `--strict-rationale`), and `scripts/check-skill-wording.mjs` adds `npm run check:skills -- --budget` to report maintained skill line/word totals, oversized reference files (`> 250` lines), and restated long sentences across reference files so future pruning passes trim bloat without dropping the reasons behind rules.

## For sites

Nothing beyond taking the updated `scripts/check-art-direction.mjs` and skill documentation through `sync:baseline`. Existing `audit/settled/<slug>.md` exemplars without `- **Why:**` continue to pass with a non-blocking advisory unless `--strict-rationale` is passed.
