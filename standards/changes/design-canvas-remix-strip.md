---
bump: minor
platforms: [emdash, static]
areas: [tooling]
adoption: sync
visible: no
database: no
---

# In-place Remix A/B/C staging strip in Studio Shell v3

Adds a full-resolution (`100%`-scale) floating staging strip projected directly above each ready remix section in the outer canvas overlay (`#remix-strip-layer`):

- Shows the section label, `Current | A | B | C` (or `None | A` for `mode: "insert"` previews), and a `Keep` action synced with the right-rail `Remix` tab and both `Dual` panes.
- Tracks section bounding rectangles from the preview iframe via `set-variant-targets` and `baseline-review:variant-rects` only when ready remixes exist on the current route, keeping normal scroll overhead at zero.
- Stays readable and crisp at `37%` / `48%` `Dual` zoom and automatically hides in `Site` view or when a remixed section scrolls out of view.

## For sites

Nothing. Sites pick up the updated review tooling automatically when they sync Baseline standards.
