---
bump: patch
platforms: [emdash, static]
areas: [tooling]
adoption: copy
files: [scripts/dev-tools-integration.mjs, scripts/cms-roundtrip.mjs]
visible: no
database: no
---

# Guard optional dev fixture routes and track CMS roundtrip audit script on EmDash sites

`scripts/dev-tools-integration.mjs` now checks `existsSync(new URL(..., root))` before injecting `./src/dev/FormRecoveryFixture.astro` and `./src/dev/PrimitivesFixture.astro` in `astro:config:setup`, matching the existing guard for expressive review pages. Sites that have not adopted optional `src/dev/*` fixture pages can update `scripts/dev-tools-integration.mjs` without `astro dev` failing with `ENOENT`.

`profiles/file-inventory.json` reclassifies `scripts/cms-roundtrip.mjs` from `maintainer-only` to `emdash-only` (`static: "omit-until-explicitly-allowlisted"`), so `site:files` distributes and tracks it alongside `scripts/cms-admin-metadata.mjs` on EmDash sites while keeping static and Sveltia profiles untouched.

## For sites

Refresh Baseline-owned scripts with `npm run site:files -- --site <path> --apply` (or `npm run sync:baseline` on static sites). EmDash sites that do not yet carry `scripts/cms-roundtrip.mjs` can adopt it explicitly with `npm run site:files -- --site <path> --files scripts/cms-roundtrip.mjs --apply`.
