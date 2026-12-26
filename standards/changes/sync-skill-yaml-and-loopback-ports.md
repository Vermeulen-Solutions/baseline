---
bump: patch
platforms: [emdash, static]
areas: [tooling]
adoption: sync
visible: no
database: no
---

# Discover sibling skill manifests in static sync and harden loopback port binding

Extends bounded skill discovery in `scripts/sync-baseline.mjs` to discover each skill's sibling `agents/openai.yaml` alongside `SKILL.md` when present upstream, and hardens ephemeral loopback port allocation in `scripts/design-review.mjs` and `scripts/loopback-port.mjs` to stay inside the Fetch-safe dynamic range (`49152–65535`) without repeating recently bound ports in the same process.

- `scripts/sync-baseline.mjs`: seeds every skill declared in `baseline.config.json` (`SKILL.md`, sibling `agents/openai.yaml`, and linked references/examples) when not yet managed, staging sibling `agents/openai.yaml` cleanly when present upstream, skipping it when absent, and preserving local conflicts.
- `scripts/design-review.mjs`: binds `port: 0` inside the Fetch-safe dynamic loopback range (`49152–65535`) with retries on `EADDRINUSE` and `EACCES`, restores `server.emit` once listening, and shares the in-process dynamic-port tracker with `scripts/loopback-port.mjs`, avoiding Windows `bad port` errors under `fetch()`.
- `scripts/loopback-port.mjs`: avoids handing out recently used ports in the same Node process (shared with `scripts/design-review.mjs` without adding an import) so sequential loopback servers do not collide with cached HTTP/1.1 keep-alive sockets in `fetch()`'s global pool.

## For sites

Update `scripts/sync-baseline.mjs` and `scripts/design-review.mjs` (and `scripts/loopback-port.mjs` on EmDash sites) on your next sync. Static sites opting into a skill such as `site-copy` in `baseline.config.json` now receive its sibling `agents/openai.yaml` automatically during `sync:baseline` without copying it by hand. No template, runtime, or database change is required.
