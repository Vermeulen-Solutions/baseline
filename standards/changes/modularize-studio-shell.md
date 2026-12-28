---
bump: patch
platforms: [emdash, static]
areas: [tooling]
adoption: sync
visible: no
database: no
---

# Modularize Studio Shell runtime, CSS, server, and review test suite

Studio Shell (`npm run design:review`) is now organized into focused zero-bundler modules while keeping 100% of existing exports, CLI flags, HTTP endpoints, and runtime behavior intact:

- `scripts/lib/shell/*.js` (11 feature modules) and `scripts/lib/shell/shell-*.css` (5 cascade-ordered stylesheets) replace the monolithic `review-shell-client.js` and `review-shell.css`, assembled cleanly at serve time by `scripts/lib/review-shell.mjs` (`loadShellClientBundle()` and `loadShellCssBundle()`).
- `scripts/lib/overlay/*.js` (8 feature modules) attach onto `BaselineReviewOverlay.prototype` inside the slim `scripts/lib/review-overlay.js` orchestrator, assembled by `loadOverlayBundle()`.
- `scripts/lib/review-http.mjs` and `scripts/lib/review-cli.mjs` separate HTTP routing/proxy/security and CLI subcommands behind the slim `scripts/design-review.mjs` public entrypoint.
- Client Review Mode FR now uses crisp `À modifier` with auto-height pill sizing (`.client-verdict-grid .chip`) so the verdict pill stays single-line and never clips at 1440px or 390px.

## For sites

Sync the updated `scripts/design-review.mjs` and `scripts/lib/` tooling (including `scripts/lib/shell/`, `scripts/lib/overlay/`, `scripts/lib/review-http.mjs`, and `scripts/lib/review-cli.mjs`) with `npm run sync:baseline`. No site routes, styles, or database schemas change.
