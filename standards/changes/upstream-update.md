---
bump: patch
platforms: [emdash, static]
areas: [dependencies, skills]
adoption: sync
visible: no
database: no
---

# Weekly upstream refresh (impeccable)

Third-party skills refreshed from upstream: impeccable. Impeccable moves from 4.12.0 to 4.12.1.

Baseline's lockfile takes in-range dependency updates; certified top-level versions are unchanged unless the release notes say otherwise.

## For sites

Run the site's skill sync (`npm run sync:site-skills -- --stage`, review, `--apply`; static sites use `sync:baseline`) to receive the refreshed skills.

Nothing is required for dependencies: each site keeps its own lockfile and updates it in its own maintenance.
