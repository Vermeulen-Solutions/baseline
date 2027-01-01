---
bump: patch
platforms: [emdash, static]
areas: [tooling, components]
adoption: copy
files: [scripts/audit-ui.mjs, scripts/capture-sections.mjs, scripts/copy-tells.mjs, scripts/lib/overlay/diagnostics.js, scripts/lib/overlay/pick-motion.js, scripts/lib/review-http.mjs, scripts/lib/review-shell.mjs, scripts/lib/shell/events-boot.js, scripts/lib/shell/scrubber.js, src/lib/shader-surface.ts]
visible: no
database: no
---

# Pass 2 adversarial hardening across shader pool lifecycle, review shell, and audit checks

- `scripts/audit-ui.mjs` & `src/lib/shader-surface.ts`: key multi-phase shader contrast snapshots on the stable `[data-shader-surface]` host instead of the recycled `<canvas>` so pages with more than 8 shader bands keep accurate contrast snapshots without cross-contamination; account for `recycledCanvasPool` in the global WebGL context ceiling, drain the pool on `astro:before-swap` / `pagehide` / empty teardown and before allocating non-recycled contexts, release image shaders with `recycleForPool = false` on reduced-motion toggle, cleanly sync attributes (`class`, `aria-hidden`, `style`) on recycled canvases, and roll back cleanly on `compileProgram` failure.
- `scripts/lib/overlay/pick-motion.js`: adopt an existing connected `<style data-baseline-review-pause>` on `<ClientRouter />` swap instead of appending a duplicate, and remove all matching pause stylesheets on Unpause.
- `scripts/lib/review-http.mjs` & `scripts/lib/review-shell.mjs`: strip query/fragment strings in `isClientBlockedSitePath`, normalize `..` segments and query strings via `URL` in `safeShellPath`, and add a session-wide `sessionAuthRateLimiter` backstop alongside per-IP `authRateLimiter`.
- `scripts/capture-sections.mjs`: release temporary WebGL capability probe contexts via `WEBGL_lose_context`.
- `scripts/copy-tells.mjs`: replace ASCII `\b` with Unicode `(?<![\p{L}\p{N}])` in `ENUMERATED_HASH_PREFIX_RE` so accented French `étape` / `Étape` prefixes match.
- `scripts/lib/overlay/diagnostics.js`: exclude `.pin-spacer` from `main > div` and deduplicate reported overflow culprits so GSAP-pinned sections are never double-counted.
- `scripts/lib/shell/scrubber.js` & `scripts/lib/shell/events-boot.js`: snap the scrubber range thumb back to `0` on non-scrollable routes and call `stopScrubberPlay()` + `renderDiagnostics()` on `overlay-ready` route transitions.

## For sites

Refresh Baseline-owned scripts and libraries with `npm run site:files -- --site <path> --apply` (or `npm run sync:baseline` on static sites).
