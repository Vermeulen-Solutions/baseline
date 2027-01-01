---
bump: patch
platforms: [emdash, static]
areas: [tooling]
adoption: copy
files: [scripts/lib/overlay/core.js, scripts/lib/overlay/diagnostics.js, scripts/lib/overlay/events.js, scripts/lib/overlay/focal.js, scripts/lib/overlay/mood-sections.js, scripts/lib/overlay/notes-tuner.js, scripts/lib/overlay/variants.js, scripts/lib/review-capture.mjs, scripts/lib/review-client-mode.js, scripts/lib/review-http.mjs, scripts/lib/review-overview.mjs, scripts/lib/review-shell.mjs, scripts/lib/review-variants.mjs, scripts/lib/shell/events-boot.js, scripts/lib/shell/notes-round.js, scripts/lib/shell/remix-compare.js, scripts/lib/shell/rounds-curtain.js, scripts/lib/shell/scrubber.js, scripts/lib/shell/viewport-site.js]
visible: no
database: no
---

# Harden Design Canvas HTTPS tunnel security, Dual-pane ClientRouter sync, and Studio Shell v3 resilience

`design:review -- --client-share` now allows safe cross-site top-level GET/HEAD document navigations (so clicking shared links from external apps sets the auth cookie cleanly) while blocking cross-site subresources/APIs/WebSockets, blocks direct and percent-encoded `/_styleguide` and `/_emdash` traversal paths everywhere (including `--routes`), adds auth-failure 429 rate limiting and session write caps, validates `Host` default `:443`/`:80` ports and HTTPS `Origin` scheme matching, strips `Forwarded`/`CF-Visitor`/`X-Frame-Options` and rewrites loopback `Referer`/`Location` headers, relaxes multi-policy CSP (`script-src-elem`, `'strict-dynamic'`, `frame-ancestors`, `style-src-attr`, `img-src`, `ws://[::1]:*`), redacts upstream loopback URLs on client-share 502s, rejects backslash open redirects in `safeShellPath`, and tightens HTML route extraction and `data:text/html` sanitization. Studio Shell v3 and Overlay also close Dual-pane `<ClientRouter />` `pendingNavTarget`/`peerSync` races, preserve overlay `<style>` tags and shader presets across `astro:before-swap` without double-applying stress on initial load, evict 404 variants cleanly after `variant-clean`, cancel Rounds/Compare drags on teardown, guard `scrubToPercent(NaN)` and hidden `0x0` stages, isolate Dual-pane active focus/Layers/Outline updates, wire live `#sse-dot` status, and improve `Checks` overflow recall under `overflow-x: clip` and honest Dual-pane `Connecting` badge states.

## For sites

Refresh Baseline-owned review scripts with `npm run site:files -- --site <path> --apply` (or `npm run sync:baseline` on static sites).
