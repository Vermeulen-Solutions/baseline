---
bump: patch
platforms: [emdash, static]
areas: [tooling]
adoption: manual
visible: no
database: no
---

# Offset Tune and Notes drawers below the top viewport bar

Updates `scripts/lib/review-overlay.js` so `.drawer` and `.tuner` position via `--br-drawer-top`, clearing the top-right `.top-vp-bar` even when `.top-vp-bar` shifts down to clear a sticky site header in Full mode. Prevents `.top-vp-bar` from occluding the top-right close buttons (`close-tuner`, `close-drawer`).

## For sites

Run `npm run sync:baseline` to update `scripts/lib/review-overlay.js` if your site uses `npm run design:review`.
