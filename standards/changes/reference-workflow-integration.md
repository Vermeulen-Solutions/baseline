---
bump: minor
platforms: [emdash, static]
areas: [skills, tooling, docs]
adoption: sync
visible: no
database: no
---

# Tighten reference research and world-building workflow enforcement

Closes path-of-least-resistance loopholes in Baseline's Stage 4 reference-research and world-building workflow while cutting multi-turn archive search friction.

- `scripts/design-world.mjs`: `search` now generates collision-safe numbered PNG contact sheets by default (`--no-sheet` to opt out), accepts semicolon-separated multi-query batches (`search "<thing1>; <thing2>; ..." --source all`) run with bounded concurrency, persists lettered tile refs (`A1`, `B3`, ...) in `audit/world/search-index.json`, and resolves tile refs directly in `get` alongside raw archive IDs. `--source all` also retries with broader nouns on zero-hit queries.
- `scripts/check-art-direction.mjs`: Stage 4 (`--require-references`) now enforces `World`, verified `Sources` files, and `audit/world/faces.md` on tactile lanes (`Atelier & Craft`, `Civic & Community`, `Club & Fixture`) and any record declaring a `World` block, while keeping `World` optional for stark utility, software, pure typographic, and 2.5D/WebGL briefs. `validateReferences` now verifies cited `Digest` and `layers.md` paths exist on disk and requires at least one selected real site to have measured evidence (`digest.json`, `layers.md`, or a concrete `blocked:` reason) at `--require-references`, with non-blocking advisories for `- **Traits & analogs:**` and missing contact sheets.
- `.agents/skills/site-art-direction/` (`SKILL.md`, `references/reference-research.md`, `references/world-building.md`), `.agents/skills/new-site-workflow/` (`SKILL.md`, `references/art-direction-and-calibration.md`, `references/express-track.md`), `AGENTS.md`, `profiles/static/project/AGENTS.md`, `docs/commands.md`, and `evals/skills/site-art-direction/graders/criteria.md`: aligned onto one concise path with a 5-step execution checklist, anti-anchoring trait/analog rules, `- **Traits & analogs:**` and `- **Digest:**` in the canonical `references.md` template, and Express Checkpoint B reference reporting.

## For sites

Run the site's skill and tooling sync (`npm run sync:site-skills -- --stage`, review, `--apply`; static sites use `npm run sync:baseline`) to receive the updated skills and scripts. Existing sites running routine `npm run verify` without `--require-references` are unaffected.
