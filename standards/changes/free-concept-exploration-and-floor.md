---
bump: minor
platforms: [emdash, static]
areas: [tooling, skills]
adoption: sync
visible: no
database: no
---

# Separate mechanical floor from style opinions, trim site-art-direction SKILL, and add word budget

Keeps Baseline's mechanical guardrails intact while trimming redundant prose and preventing future skill bloat:

- Empties `SOURCED_FLOOR` in `scripts/audit-composition.mjs` so `kicker-openings` and `accent-word` stay advisory even when `World › Sources` is recorded. Only mechanical legibility and asset-resolution checks (`soft-photo`, `text-collision`, `text-cut`, `text-squeezed`, `text-tiny`, `text-unreadable`, `text-covered`, `text-against-edge`, `placeholder-text`) block builds.
- Scopes `world-building.md` cleanly to tactile craft, venue, heritage, and club lanes (`Atelier & Craft`, `Civic & Community`, `Club & Fixture`), and trims `.agents/skills/site-art-direction/SKILL.md` from ~4,700 words to ~1,750 words while keeping every `rule-home` anchor and eval excerpt intact.
- Adds `skill-words` word-count ceiling (`5600` hard cap, `3500` advisory log) to `scripts/check-skill-wording.mjs`.

## For sites

No migration or template edits required. `audit:composition` stops blocking on `kicker-openings` and `accent-word` on sourced worlds (both remain printed as advisory signals). Existing mechanical legibility and image-resolution checks remain enforced.
