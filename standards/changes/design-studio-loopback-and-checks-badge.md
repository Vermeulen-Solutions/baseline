---
bump: patch
platforms: [emdash, static]
areas: [tooling]
adoption: sync
visible: no
database: no
---

# Add IPv4/IPv6 loopback failover and honest Checks badge states in Design Studio

Added automatic sibling address-family failover (`127.0.0.1` <-> `[::1]` <-> `localhost`) across `scripts/lib/review-overview.mjs` and `scripts/lib/review-http.mjs` for HTTP, WebSocket upgrade, and route-discovery requests when `design:review --proxy` hits `ECONNREFUSED`, preserving strict loopback validation and exact `Host` header forwarding. Added an upfront reachability probe in `design:review serve` (`scripts/lib/review-cli.mjs`, `scripts/design-review.mjs`) that logs the resolved loopback target or an actionable hint when neither IPv4 nor IPv6 is listening. Replaced the premature `Checks OK` default in `scripts/lib/review-shell.mjs` and `scripts/lib/shell/*` with explicit `Connecting`, `Proxy error`, and `Unavailable` badge states plus an inline stage recovery banner (`Retry now` and live SSE upstream reconnect) so `Checks OK` only renders after an HTML `200` preview mounts the review overlay and reports diagnostics.

## For sites

Run `npm run sync:site-skills` on EmDash sites (or `npm run sync:baseline` on static sites) after the next standards release to update the local `design:review` scripts.
