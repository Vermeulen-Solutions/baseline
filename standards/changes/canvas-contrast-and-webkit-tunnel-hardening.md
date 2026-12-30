---
bump: patch
platforms: [emdash, static]
areas: [tooling, components]
adoption: copy
files: [scripts/audit-ui.mjs, scripts/lib/audit-ui-rules.mjs, scripts/lib/review-client-mode.js, scripts/lib/review-http.mjs, scripts/lib/review-overlay.js, scripts/lib/review-overview.mjs, scripts/lib/shell/viewport-site.js, scripts/setup-impression.mjs, src/lib/shader-surface.ts]
visible: no
database: no
---

# Sample canvas contrast pixels and harden WebKit and HTTPS tunnel flows

`audit:ui --contrast` now samples rendered pixels from WebGL (`ShaderSurface`) and 2D `<canvas>` grounds beneath un-scrimmed text (at rest and on hover) using preserved drawing buffers, paint-order stacking checks, and character-sized patch compositing, while keeping unmounted, undrawn, or cross-origin tainted canvases in `notChecked`. `PinnedScene` uses an ascending `contain 88% exit 6%` scroll-driven fade range so sticky titles exit cleanly under headers in WebKit and Chromium, and `ShaderSurface` caps concurrent live WebGL contexts below WebKit's ceiling, recovers browser-evicted contexts via fresh canvas replacement, and parses `oklab()`/`color(srgb ...)` plus Display-P3 custom property tokens. `design:review -- --client-share` also hardens HTTPS tunnel operation under strict `CSP_MODE=enforce` by stripping inline style hashes when relaxing loopback CSP, allowing `wss:` upgrades, passing 4xx/5xx status via `data-br-http-status` instead of an inline script, recognizing `CF-Visitor` and `Forwarded` HTTPS headers for `Secure` cookies, hiding `/_styleguide` and empty-href anchors in client route discovery, and rewriting upstream loopback `Origin` headers.

## For sites

Refresh Baseline-owned scripts and libraries with `npm run site:files -- --site <path> --apply` (or `npm run sync:baseline` on static sites). Sites that previously ran `npm run motion:setup-impression` and keep a generated `src/components/PinnedScene.astro` should change `animation-range: contain 88% exit-crossing 6%;` to `animation-range: contain 88% exit 6%;` on `.impression-scene__title`.
