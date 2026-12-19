---
bump: minor
platforms: [emdash, static]
areas: [tooling]
adoption: sync
visible: no
database: no
---

# Add Macro Mood & Token Studio with live WCAG contrast and remix media hints

Adds an outer-shell **`Mood`** drawer to `npm run design:review` (synced across both `Dual` panes) with auto-discovered `:root` palette tokens (resolving `oklch()`/`color-mix()`/`hsl()`/`rgb()`/`#hex` via offscreen canvas), real-time WCAG 2.1 contrast badges (`AAA`, `AA`, `AA Lg`, `FAIL`), macro dials that work cleanly with `clamp()` (`Display scale`, `Vertical airiness`, `Card radius`), on-demand font pairing preview, **`Reset`**, and **`Send to agent`** (`kind: "tune"`). Also attaches real rendered `<img>` URLs (`mediaAssets`) to `kind: "remix"` requests and fixes the double native select arrow on `#variant-select`.

## For sites

No migration required. Syncing upgrades `npm run design:review` in place with zero changes to site pages or CSS.
