---
bump: patch
platforms: [emdash, static]
areas: [dependencies]
adoption: manual
visible: no
database: no
---

# Weekly upstream refresh (Sveltia CMS 5.26.1)

Baseline's lockfile takes in-range dependency updates; certified top-level versions are unchanged unless the release notes say otherwise.

Sveltia CMS, which the static-sveltia profile loads from a CDN, moves from 5.15.1 to 5.26.1. Its SRI value was recomputed from the published file, and both generated static profiles were rebuilt and served against it.

## For sites

Nothing is required for dependencies: each site keeps its own lockfile and updates it in its own maintenance.

Static Sveltia sites own `public/admin/index.html`, so the sync does not touch it. Copy the Sveltia `<script>` tag from Baseline's `profiles/static-sveltia/project/public/admin/index.html`, keeping its version and `integrity` together. If the site's `audit/design-gate-exceptions.json` lists that page and the page is otherwise unchanged, copy the new `sha256` from Baseline's entry for it. Run `npm run verify` and `npm run build`, then test sign-in, save and publish on the deployed editor. Other sites: nothing.
