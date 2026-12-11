---
bump: minor
platforms: [emdash, static]
areas: [tooling, skills, docs]
adoption: sync
visible: no
database: no
---

# Add local browser review comments, 3D/film capability routes and brownfield audit proof gate

Added `npm run design:review` (`scripts/design-review.mjs` and `scripts/lib/review-overlay.js`) so owners can pin comments directly on HTML concepts (`--dir`) or proxied local Astro previews (`--proxy`) without needing the OpenDesign desktop app. Updated `design-iteration.md` and `AGENTS.md` to use HTML/browser concepts with `design:review` as the default review surface while retaining OpenDesign, OpenPencil, Brilliant and Penpot as named alternatives. Also added context-dependent 3D/hardware/film pointers in `capability-routing.md` and the three-proof falsification gate (`Contract`, `Runtime`, `Correction`) plus `Inherit` / `Verify` / `Exclude` scope tracking in `site-maintenance.md`.

## For sites

Run your skill and shared-file sync (`sync:site-skills` / `sync:baseline`), add `"design:review": "node scripts/design-review.mjs"` to `package.json` if adopting the local review server on an existing site, and update the Design iteration surface paragraph in `AGENTS.md` if you want `design:review` listed as the default comment surface.
