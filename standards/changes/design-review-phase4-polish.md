---
bump: minor
platforms: [emdash, static]
areas: [tooling]
adoption: sync
visible: no
database: no
---

# Design review canvas Phase 4: fast-loop polish

Hoists the section/block Remix composer into the outer full-size shell, adds outer-dock `Order` (live section reorder preview + `kind: "reorder"` comment) and `State` (pinned focus rings + `<details>` open/close) controls, suppresses overlay pins during Playwright crop captures via `?__br_nocap=1`, fixes the duplicate `<select>` chevron on `#variant-select`, offsets open drawers above the active Remix bar, and adds a safe dry-run-default `apply-token` CLI command for writing single CSS token updates.

## For sites

No migration required. Syncing upgrades `npm run design:review` in place with zero changes to site pages or CSS.
