---
bump: none
platforms: [emdash, static]
areas: [tooling]
adoption: none
visible: no
database: no
---

# Follow Astro's printed loopback origin in static profile tests

`scripts/loopback-port.mjs` adds a `printedLoopbackOrigin` helper that strips ANSI color codes and extracts the `Local http://127.0.0.1:<port>` origin printed by Astro's dev server. `tests/static-pilot.integration.mjs` now polls that printed origin instead of assuming the probed port stayed free until Vite bound it.

## For sites

Nothing. This fixes a CI port-race flake in Baseline's own static profile integration test.
