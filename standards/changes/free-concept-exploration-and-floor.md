---
bump: minor
platforms: [emdash, static]
areas: [tooling, skills]
adoption: sync
visible: no
database: no
---

# Separate mechanical floor from style opinions and add Phase A free concept exploration

Opens up Baseline's design range without lowering its engineering bar:

- Empties `SOURCED_FLOOR` in `scripts/audit-composition.mjs` so `kicker-openings` and `accent-word` stay advisory even when `World › Sources` is recorded. Only mechanical legibility and asset-resolution checks (`soft-photo`, `text-collision`, `text-cut`, `text-squeezed`, `text-tiny`, `text-unreadable`, `text-covered`, `text-against-edge`, `placeholder-text`) block builds.
- Adds `.agents/skills/site-art-direction/references/free-concept-exploration.md` (Phase A free exploration in isolated HTML with minimal context, followed by Phase B engineering translation into Baseline tokens, Astro primitives, and EmDash edit proxies once the owner selects a direction).
- Scopes `world-building.md` cleanly to tactile craft, venue, heritage, and club lanes (`Atelier & Craft`, `Civic & Community`, `Club & Fixture`), and trims `.agents/skills/site-art-direction/SKILL.md` from ~4,700 words to under ~1,900 words while resolving the contradiction between blanket chrome bans and real studio references.
- Adds `skill-words` word-count ceiling (`5600` hard cap, `3500` advisory) to `scripts/check-skill-wording.mjs`.

## For sites

No migration or template edits required. `audit:composition` stops blocking on `kicker-openings` and `accent-word` on sourced worlds (both remain printed as advisory signals). Existing mechanical legibility and image-resolution checks remain enforced.
