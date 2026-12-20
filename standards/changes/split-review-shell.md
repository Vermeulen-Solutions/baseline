---
bump: patch
platforms: [emdash, static]
areas: [tooling]
adoption: sync
visible: no
database: no
---

# Split Design Canvas shell into HTML, CSS, and client JS files

Extracted the inline `<style>` (814 lines) and `<script>` (2,633 lines) from `scripts/lib/review-shell.mjs` into `scripts/lib/review-shell.css` and `scripts/lib/review-shell-client.js`, reducing `review-shell.mjs` from 3,848 lines to 415 lines. Runtime config is passed through a single XSS-safe `window.__BR_CONFIG__` script block and `--br-frame-width` CSS custom property with no behavior change.

## For sites

Nothing required; `sync:baseline` copies the two new sibling files alongside `scripts/lib/review-shell.mjs`.
