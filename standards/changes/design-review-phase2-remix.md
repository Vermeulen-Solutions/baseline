---
bump: minor
platforms: [emdash, static]
areas: [tooling]
adoption: sync
visible: no
database: no
---

# Add in-place section Remix variants with native @scope CSS and 0ms Dual switching

Adds the AI-first **`Remix`** workflow to `npm run design:review`. Owners can click any section, pick optional intent chips (`Bolder`, `Calmer`, `Asymmetric`, `Editorial`, `Tighter`, `More spacious`, `High contrast`, `Cardless`) and a prompt, and request 2 or 3 layout variants without modifying `src/`. Agents publish self-contained HTML+CSS fragments under `review-variants/<id>/` via `variant-publish`; styles are validated against global selectors (`:root`, `html`, `body`), keyframes are hoisted and prefixed per variant, and CSS is wrapped in native `@scope ([data-br-variant="<id>:<key>"])`. The outer shell displays a live SSE-pushed **`Current | A | B | C`** switcher bar that swaps both `Dual` panes in lockstep with zero rebuild wait, plus **`Keep <X>`**, **`Iterate`**, and **`Discard`** actions that wake `design:review -- wait`.

## For sites

No migration required. Syncing upgrades `npm run design:review` and updates the design-iteration reference.
