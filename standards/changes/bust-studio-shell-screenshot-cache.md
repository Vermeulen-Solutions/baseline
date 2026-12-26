---
bump: none
platforms: [emdash, static]
areas: [docs]
adoption: none
visible: no
database: no
---

# Rename refreshed Studio Shell v3 screenshots to bust CDN image cache

Renames the four overwritten `docs/images/review-canvas-*.png` files to `-v3` (`review-canvas-notes-v3.png`, `review-canvas-tune-v3.png`, `review-canvas-remix-v3.png`, `review-canvas-layers-v3.png`) and updates `README.md` and `docs/design-canvas.md` so GitHub's README image proxy serves the fresh Studio Shell v3 captures immediately.

## For sites

Documentation image filename refresh only; no runtime or site-sync changes.
