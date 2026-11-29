---
bump: minor
platforms: [emdash, static]
areas: [tooling, skills, docs]
adoption: sync
visible: no
database: no
---

# Audits, the rubric, migrations and concepts stop asking for the optional SaaS recipes

The update and review paths graded sites on having Baseline's optional software recipes (a mono and an accent voice, glass, bento, the UI specimen), which the utilities doc says encode one look for sites whose record selects it.

- **Site audit:** `design-system:tokens-and-rhythm` passes on the core contracts, now including `.column-grid` and `[data-ground]`; the recipes are reported under `optionalRecipes` and never decide the status. `card-and-breakout` counts `worldPrimitiveUsageCount` (placed pieces, grounds, pauses, fitted lines, stages, indexes, staged arrivals) beside `recipeUsageCount` (information only). `primitive-usage` no longer lists the surface classes as installed but unused. The follow-up plan and Track 3 point at the record's decisions.
- **Update recipe:** `site-maintenance.md` and the prompt library merge the core primitives and add a recipe only where the Art Direction Record selects it.
- **Rubric:** the Visual Self-Critique Rubric is six points checked against the record (grounds and surfaces, placement and rhythm, type, header and actions, signature, motion), each naming the `audit:composition` finding that measures it, in one canonical copy in `astro-site-design`; the other copies link to it. It keeps the first rubric's questions: no two neighbouring sections with one layout, one clearly primary action, each surface step a real step, real contrast between display and body, and no clipped text or one-word last lines at 375, 768 and 1440px.
- **Migrations and concepts:** the migration upgrade table speaks in world terms (grounds, placement, rhythm, content as its object, the recorded header). The OpenDesign design system (plugin 0.2.0) covers the seven lanes, named grounds and the column grid, and its HTML recipe example takes its values from the site instead of a cream, serif and bento look.

## For sites

The skill sync brings the guidance; the audit scripts come with the next reviewed update. A site's audit may change status: `tokens-and-rhythm` now warns where `.column-grid` or `[data-ground]` is missing (merge them from `global.css`) and stops warning where only the recipes were missing. Reinstall the OpenDesign plugin (`od plugin install --source <folder>`) to get version 0.2.0.
