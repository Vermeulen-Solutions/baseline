---
bump: patch
platforms: [emdash, static]
areas: [tooling, skills]
adoption: manual
visible: no
database: no
---

# Offset review drawers below top-vp-bar, harden Windows store I/O, and add visual before/after compare page

Updates `scripts/lib/review-overlay.js` so `.drawer` and `.tuner` position via `--br-drawer-top`, clearing the top-right `.top-vp-bar` when `.top-vp-bar` shifts below a sticky site header in Full mode so top-right close buttons remain clickable.

Updates `scripts/design-review.mjs` (`readStore` and `writeStore`) with unique temporary filenames and bounded backoff retries on transient `EPERM` / `EBUSY` / `EACCES` lock errors during concurrent Windows polling (`design:review wait` + `/__review/send`).

Updates `scripts/capture-sections.mjs` with `--compare <beforeDir> <afterDir> [--comments <store>] [--title <text>] --out <file>` to generate a self-contained Before / After HTML comparison page with side-by-side and flip views, route/width/changed-only filters, click-to-zoom lightbox, and pinned review comments.

## For sites

Run `npm run sync:baseline` to update `scripts/lib/review-overlay.js`, `scripts/design-review.mjs`, and `scripts/capture-sections.mjs`.
