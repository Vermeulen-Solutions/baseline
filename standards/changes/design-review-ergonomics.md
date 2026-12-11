---
bump: patch
platforms: [emdash, static]
areas: [tooling, docs]
adoption: sync
visible: no
database: no
---

# Add viewport switcher, --open flag and multi-element selection to design:review

`npm run design:review` now accepts `--open` on `serve`, provides a built-in `390`/`768`/`1440`/Full responsive preview shell at `/__review/shell` so owners can mark phone and tablet widths directly without DevTools, and supports `Shift+click` multi-element selection when leaving a group comment.

## For sites

Run your shared-file sync (`sync:baseline` or copy `scripts/design-review.mjs` and `scripts/lib/review-overlay.js`) to receive the updated review overlay and CLI.
