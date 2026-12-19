---
bump: patch
platforms: [emdash, static]
areas: [tooling]
adoption: sync
visible: no
database: no
---

# Fix 7 P0 bugs and add P1 UX polish in Studio Shell v3

Fixes the bugs caught by the Phase A Owner Persona evaluation: restricts inline `Edit text` to leaf text elements so container sections cannot be wiped, arms canvas interaction modes (`Comment`, `Remix`, `Edit text`) across both `Dual` panes and disarms cleanly on selection, clears all overlays including `Layout guides` on `Clear state overrides` and syncs toggles on `Replay`, calculates the unsent badge against `lastSentAt`, guards `Design -> Send changes` against duplicate submissions, attaches a `ResizeObserver` to keep scaled Desktop `Dual` previews fitted, and replaces `scrollIntoView` with explicit `window.scrollTo` on `Layers` jumps. Also adds richer `Open notes` cards (`tunerChanges`, `insertSpec`, `copyChanges`, tags, `Jump`, `Dismiss`), auto-switches Inspector tabs with canvas modes, shows mode hints, renames `Clear` to `Deselect`, and defaults `+ Add section` to the first section.

## For sites

No migration required. Syncing upgrades `npm run design:review` in place with zero changes to site pages or CSS.
