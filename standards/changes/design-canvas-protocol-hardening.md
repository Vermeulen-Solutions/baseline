---
bump: patch
platforms: [emdash, static]
areas: [tooling, skills]
adoption: sync
visible: yes
database: no
---

# Unify Design Canvas postMessage protocol and harden Studio Shell state machine

Unified the Studio Shell, Client Review Mode, and Overlay `postMessage` command/event contract in `scripts/lib/review-protocol.mjs` with runtime schema and client-mode allowlist validation; fixed Dual-pane route synchronization across Shell route switches, in-iframe link clicks, and View Transitions; preserved `:root` Tune slider edits and Shader preset overrides across Dual route swaps, 3-up Remix Compare, Rounds curtain, Site Overview, and pending Send manifests; fixed Kept variant persistence before `variant-clean`, dynamic SSE `review-variants/` watcher attachment/re-attachment with zero stale Remix `404`s or leaked dynamic iframes, cross-route Motion Scrubber filmstrip navigation, and live `Checks` section-overflow / clipped-text accuracy on `.bleed` and `overflow-x: clip` wrappers.

## For sites

Run `npm run sync:site-skills` (EmDash) or `npm run sync:baseline` (static) on your next update to pick up `scripts/lib/review-protocol.mjs` and the hardened `npm run design:review` Studio Shell and overlay bundles; no manual site edits or database migrations are required.
