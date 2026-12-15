---
bump: minor
platforms: [emdash]
areas: [components, docs]
adoption: manual
files: [src/lib/partners.ts, docs/reusable-public-patterns.md]
visible: no
database: no
---

# Generalize `partnersFromEntries` and retire `CMSPartnersPanel.astro`

`partnersFromEntries` in `src/lib/partners.ts` now accepts configurable `fields` mappings (and `false` for `active`, `sortOrder`, or `ground` when filtering/sorting happens upstream) and forwards resolved `width` and `height` from media records into `<PartnersPanel />`. The starter no longer ships `src/components/CMSPartnersPanel.astro`, which hardcoded a `sponsors` collection schema; sites query their own EmDash collection directly and normalize rows through `partnersFromEntries`.

## For sites

- Sites that imported `src/components/CMSPartnersPanel.astro` can replace it with a direct `getEmDashCollection(...)` call and `partnersFromEntries(...)` into `<PartnersPanel partners={partners} />` (see `docs/reusable-public-patterns.md`), then delete `src/components/CMSPartnersPanel.astro`.
- Adopt `src/lib/partners.ts` via `npm run site:files -- --site <path>` to get custom field mapping support and image dimension forwarding.
