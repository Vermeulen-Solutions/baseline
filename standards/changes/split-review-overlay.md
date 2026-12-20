---
bump: patch
platforms: [emdash, static]
areas: [tooling]
adoption: sync
visible: no
database: no
---

# Split Design Canvas overlay into CSS, DOM helpers, stress helpers, and element controller

Extracted `scripts/lib/review-overlay.css` (749 lines), `scripts/lib/review-overlay-dom.js` (354 lines), and `scripts/lib/review-overlay-stress.js` (449 lines) from `scripts/lib/review-overlay.js` (5,479 -> 3,929 lines), assembled at serve time via `loadOverlayBundle()` in `scripts/design-review.mjs` over the single `/__review/overlay.js` route. Also renamed the internal `CSS` constant to `OVERLAY_CSS` so it no longer shadows `window.CSS.escape`.

## For sites

Nothing required; `sync:baseline` copies the three new sibling files alongside `scripts/lib/review-overlay.js`.
