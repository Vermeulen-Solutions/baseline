---
bump: patch
platforms: [emdash, static]
areas: [tooling]
adoption: sync
visible: no
database: no
---

# Fix Studio Shell v3 Round 4 bugs from Phase B evaluation

Follows up on the Phase B stacked evaluation (two synthetic trial briefs):

- Clears iframe `_tunerEdits` via `clear-tuner-changes` after `Design -> Send changes` or `Send review` saves pending design updates, preventing duplicate `Design studio` entries.
- Re-syncs and clears stale Remix staging strip rectangles when switching between `Dual`, `Full`, and viewport widths (`applyWidth`, `setMode`, `syncFit`).
- Resets horizontal scroll offsets on `Site -> Page` return and widens `Site Both` card layout (`minmax(min(100%, 480px), 1fr)` / `minmax(84px, 22%)`) so phone previews do not clip.
- Syncs top-bar route label, `?path=`, `Layers`, `Live checks`, and Remix targets on in-iframe route changes reported in `baseline-review:state` and `overlay-ready`.
- Refreshes `Layers` (`_postSections()`) immediately after `setStress()` / `Exit stress`.
- Captures `Edit text` keydown events in capture phase and ignores shell Alt/key shortcuts while `_activeCopyEdit` is active.
- Suppresses synthetic CLS during live Remix variant swaps and eagerly decodes variant `<img>` nodes to prevent black flash frames in `Full` mode.

## For sites

Nothing required. Sites pick up the updated review tooling automatically when syncing Baseline standards.
