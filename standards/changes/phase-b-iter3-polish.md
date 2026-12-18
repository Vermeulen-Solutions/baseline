---
bump: patch
platforms: [emdash, static]
areas: [tooling, components]
adoption: sync
visible: no
database: no
---

# Reserve IndexList hover-preview clearance, layer review popovers above drawers, and exclude site-brand links from nav-weight checks

Updates `src/components/IndexList.astro` so wide rows with fine-pointer hover previews reserve `padding-inline-end` clearance for `.index-list__preview` (while exposing `--index-preview-size` and `--index-lead-size` custom properties), preventing floating thumbnails from covering right-aligned row metadata. Sets explicit z-index ordering in `scripts/lib/review-overlay.js` so `.popover` dialogs (`z-index: 5`) render above `.drawer` and `.tuner` panels (`z-index: 3`), and excludes `.site-brand`, `.brand`, and `rel="home"` anchors in `scripts/audit-ui.mjs` (`headerNavGroups` / `navWeightMismatch`) so a bold header wordmark is not falsely compared against sibling nav links.

## For sites

Run `npm run sync:baseline` to receive the updated `src/components/IndexList.astro`, `scripts/lib/review-overlay.js`, and `scripts/audit-ui.mjs`.
