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

Newly generated sites receive the modular layout automatically through `profiles/manifests/shared.json`. Existing sites upgrading from pre-modularization `design:review` should copy the new `scripts/lib/` files (`scripts/lib/review-http.mjs`, `scripts/lib/review-cli.mjs`, `scripts/lib/shell/*`, and `scripts/lib/overlay/*`) alongside the updated `scripts/design-review.mjs`, `scripts/lib/review-shell.mjs`, and `scripts/lib/review-overlay.js` via `npm run site:files -- --site <path> --apply` (bounded `sync:baseline` updates existing managed files and reports the removed monoliths as retired without copying brand-new non-skill files), then delete the retired `scripts/lib/review-shell-client.js`, `scripts/lib/review-shell.css`, and (if present) `tests/design-review.test.mjs` files flagged by `npm run doctor` / `npm run update:plan`. No site routes, styles, or database schemas change.
