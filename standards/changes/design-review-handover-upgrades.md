---
bump: minor
platforms: [emdash, static]
areas: [tooling, skills]
adoption: copy
visible: no
database: no
files: [scripts/design-review.mjs, scripts/lib/review-context.mjs, scripts/lib/review-shell.mjs, scripts/lib/review-shell-client.js, scripts/lib/review-shell.css, scripts/lib/review-overlay.js, scripts/lib/review-overlay-dom.js, scripts/lib/review-store.mjs, scripts/lib/review-variants.mjs]
---

# Upgrade Studio Shell review canvas with ground-aware section inserts, Harden token snap hints, and EmDash CMS block promotion

Extends `npm run design:review` Studio Shell with three handover-oriented improvements while preserving freeform `Explore` mode and zero static-profile regressions: expands `DEFAULT_SECTION_SUGGESTIONS` (keeping `World` items first and filtering banned archetypes through `isBannedByRecord`), extracts site-declared `[data-ground="<name>"]` preview swatches and `platformProfile` into `/__review/context`, and adds a compact Target ground picker in `+ Add section` persisting `targetGround`; adds live `Harden`-mode nearest-token snap hints and one-click `Snap` buttons beside `Element tune` sliders and `Macro dials` (hidden in `Explore` mode) recording snapped token names in `tunerChanges`; and adds an EmDash-only `"Editable as CMS block"` toggle on `Keep` (Remix variants, `+ Add section`, and Notes composer, hidden on `static` and `static-sveltia` sites) persisting `promoteToBlock: true` and rendering a `CMS block` pill on note cards and in `design:review -- list --json`.

## For sites

Additive and backwards-compatible across EmDash and static profiles. Sites adopting the Studio Shell upgrades can copy the updated `scripts/design-review.mjs` and `scripts/lib/review-*.{mjs,js,css}` files via `npm run site:files -- --site <path> --apply` and refresh skills with `npm run sync:site-skills`.
