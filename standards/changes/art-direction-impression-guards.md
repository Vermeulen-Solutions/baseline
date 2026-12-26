---
bump: none
platforms: [emdash, static]
areas: [tooling, skills]
adoption: none
visible: no
database: no
---

# Tighten art-direction World/impression guards and fix PageCurtain TypeScript cast

Closes three gaps surfaced when evaluating why a bare, zero-reference editorial build passed default gates and when scaffolding `Motion Tier: impression --transitions`:

- Fixes `scripts/setup-impression.mjs` (`PageCurtain.astro`) to type `source.closest<HTMLAnchorElement>('a[href]')` so `astro check` passes cleanly out of the box when `--transitions` is enabled.
- Updates `scripts/check-art-direction.mjs` so records that explicitly declare a `- **World:**` block must back it with verified `Sources:` files even under `--require-record`, and records declaring `Motion Tier: impression` must back it with `audit/references/references.md` even without `--require-references`.
- Clarifies in `site-art-direction` (`SKILL.md` and `references/world-building.md`) that straw-manning dark purple SaaS as the `Easy` option does not excuse defaulting to zero-media warm-cream serif broadsheets.

## For sites

Sites using `setup:impression -- --transitions` gain clean `astro check` typing on `PageCurtain.astro`. Existing sites with valid references or without `World` / `impression` records remain unaffected.
