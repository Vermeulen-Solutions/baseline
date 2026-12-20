---
bump: patch
platforms: [emdash, static]
areas: [tooling]
adoption: sync
visible: no
database: no
---

# Split `scripts/design-review.mjs` into overview, store, and server modules

Extracted route discovery/overview probing (`scripts/lib/review-overview.mjs`) and comment store/sanitization/formatting (`scripts/lib/review-store.mjs`) out of `scripts/design-review.mjs`. `design-review.mjs` re-exports every moved public symbol and retains CLI parsing, loopback guards, HTTP/WebSocket serving, and remix endpoints.

## For sites

Nothing required; `sync:baseline` copies the two new sibling modules alongside `scripts/design-review.mjs`.
