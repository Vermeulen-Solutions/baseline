---
bump: patch
platforms: [emdash]
areas: [tooling]
adoption: copy
files: [scripts/rehearse-importer.mjs]
visible: no
database: no
---

# Follow Astro fallback loopback ports in rehearse-importer

If another process claims the reserved loopback port between `availableLoopbackPort()` and `astro dev` startup, Vite falls back sequentially to `port + 1`. `scripts/rehearse-importer.mjs` now updates its target `origin` from `printedLoopbackOrigin(logs.join(''))` (matching `tests/static-pilot.integration.mjs`), and the importer fixture's `preload.mjs` allows loopback fallback ports within `cmsPort..cmsPort+16` while still rejecting external origins and unrelated ports.

## For sites

Nothing is required unless the site runs `rehearse:importer` locally; sites that copied `scripts/rehearse-importer.mjs` can refresh it via `site:files`.
