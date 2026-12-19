---
bump: minor
platforms: [emdash, static]
areas: [tooling]
adoption: sync
visible: no
database: no
---

# Studio Shell v3 UX polish, shortcut reliability, and unified pre-Send manifest

Addresses the UX-focused Owner Persona audit findings on Studio Shell v3 (`npm run design:review`):

- Fixes `Dual` desktop scaling to compute deterministically from `stage.clientWidth` inside a fixed `minmax(0, 1fr) 390px` grid so Desktop and Phone panes never collapse or overlap after route switches, `Site -> Page`, or inline edits.
- Constrains `.order-list`, `.order-item`, `.order-item__label`, and `.insert-slot` inside the `320px` `Layers` rail so long section titles truncate cleanly without clipping `↓` buttons or headings.
- Adds reliable shell and iframe-forwarded keyboard shortcuts (`C`, `R`, `E`, `G`, `P`, `1`-`5`, `[`/`]`, `?`, `Cmd/Ctrl+K`, and `Esc` to exit active tools), plus a lightweight Command Palette & shortcut cheat-sheet dialog.
- Enforces mutual exclusion across `Comment`, `Remix`, and `Edit text` in both the shell and iframe state sync, truly disables `Edit text` while stressed, adds a one-click `Exit stress` pill, and clears stale stress hints when returning to `Real`.
- Mirrors inline `Edit text` updates across both `Dual` panes, restores original text on `Dismiss` for copy notes, widens copy-diff previews to 120 chars with word-boundary ellipsis, hides the overlapping in-iframe `pickHint` pill when hosted in the shell, offsets hover badges above section tops, and suppresses synthetic CLS from shell viewport resizes and inline edits.
- Adds explicit `Scope: Site-wide tokens` / `Route: <path>` pills, removes duplicate `Card radius` from `rootTokens`, gives CSS tokens plain-English labels with an `Advanced tokens` disclosure, surfaces shared cross-site notes in `Site` view (`Shared N` pill and banner), and adds a unified pre-`Send` change manifest that packages unsent notes, Design overrides, and section reorders before waking the agent.

## For sites

Nothing. Sites pick up the updated review tooling automatically when they sync Baseline standards.
