---
bump: patch
platforms: [emdash, static]
areas: [styles, components]
adoption: sync
visible: no
database: no
---

# Guard fixed-surface sites against stale localStorage and emit filter-change event

Follows up on the Phase B stacked evaluation (`Atelier Vaudoyer` + `Chambre Basse`):

- Guards `SiteShell.astro` and `src/lib/theme.ts` so a page declaring a fixed `surface="dark"` / `surface="light"` without any `[data-surface-toggle]` or `[data-theme-select]` control (or locking dark mode via `darkReaderLock={true}` before `<body>` parses) ignores stale `localStorage['baseline:surface']` left by another site on the same origin (such as localhost preview ports).
- Re-syncs surface inside `initPage()` once the DOM body is ready, preserving explicit programmatic `applyTheme()` calls and sites that include a surface toggle.
- Dispatches a bubbling `baseline:filter-change` `CustomEvent` (`{ category, visibleCount, totalCount }`) on `[data-filter-root]` right after `SiteShell.astro` toggles `hidden` / `aria-pressed` so `aria-live` listeners read settled state.
- Notes in `src/styles/global.css` that dark `[data-ground]` blocks on light-default sites should override `--color-action` and `--color-on-action` explicitly when placing buttons inside them.

## For sites

Nothing required. Dark-first sites without a surface toggle automatically stop inheriting stale `'light'` preferences from other sites served on the same localhost origin once synced.
