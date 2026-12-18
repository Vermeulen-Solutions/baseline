---
bump: patch
platforms: [emdash, static]
areas: [tooling, styles]
adoption: sync
visible: no
database: no
---

# Gate sticky-header transitions for reduced motion and align audit-ui and tuner controls

Wraps `:where([data-sticky-header])` transitions inside `@media (prefers-reduced-motion: no-preference)` in `src/styles/global.css`, finishes pre-existing finite animations before `emulateMedia({ reducedMotion: 'reduce' })` in `scripts/audit-ui.mjs` so transient pre-emulation transitions do not produce false positives, and sets `step="0.1"` on `[data-send-mark]` in `scripts/lib/review-overlay.js` so tenth-point marks validate cleanly.

## For sites

Run `npm run sync:baseline` (static) or `npm run sync:site-skills` / `npm run sync:emdash-skills` to bring in the updated `global.css` and tooling checks.
