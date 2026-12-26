---
bump: minor
platforms: [emdash, static]
areas: [tooling]
adoption: sync
visible: no
database: no
---

# Context-first Studio Shell and site-derived canvas options in `design:review`

`npm run design:review` now serves the site's design harness context (`GET /__review/context` and allowlisted `audit/settled/` + `audit/references/` assets) directly inside Studio Shell v3. The inspector opens on `Notes` by default beside a new `Harness` tab (showing the Art Direction Record, `Decisions`, `Site Anti-Patterns`, `Settled Treatments` thumbnails, `[guess]` assumptions, and selected references), moves token and motion sliders to a top-bar `Tune` toggle (`t`), and seeds `+ Add section` chips and font preview candidates from the site's own `World` inventory, `Typography Pairing`, and `audit/world/faces.md` instead of hardcoded SaaS boilerplate.

## For sites

Nothing beyond taking the updated `scripts/design-review.mjs` and `scripts/lib/review-*.mjs` files through `sync:baseline`. Sites without an `Art Direction Record` or `World` block continue to work with neutral structural section defaults and `Keep site fonts`.
