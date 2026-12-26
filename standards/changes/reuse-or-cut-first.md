---
bump: patch
platforms: [emdash, static]
areas: [skills]
adoption: sync
visible: no
database: no
---

# Add reuse-or-cut-first scope check to Stage 1, Stage 3, and Day-2 workflows

Adds a canonical **Reuse or cut first** step in `.agents/skills/new-site-workflow/references/discovery-and-content.md` and wires it into Stage 1, Stage 3 (`brief-platform-content.md`, `express-track.md`, `SKILL.md`), `emdash-content-modeling`, `day-2-recipes.md`, and `site-maintenance.md`. Whenever a brief, migration inventory, or day-2 request implies a new page archetype, collection, or custom interactive widget, the agent checks whether an existing route, existing collection (respecting EmDash's 50-physical-column D1 budget), or native/shipped primitive can absorb it with a small adjustment, and presents that simpler reuse-or-cut option alongside the requested build.

## For sites

Arrives with the next skill sync (`sync:site-skills` on EmDash sites or `sync:baseline` on static sites). No runtime, template, or database change is required.
