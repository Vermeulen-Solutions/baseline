---
bump: patch
platforms: [emdash, static]
areas: [tooling, components, styles, skills]
adoption: sync
visible: no
database: no
---

# Reserve IndexList hover clearance, polish sticky/mobile menu defaults, upgrade compare.html diff views, and fix review-overlay stacking

Updates `src/components/IndexList.astro` so wide rows with fine-pointer hover previews reserve `padding-inline-end` clearance for `.index-list__preview` (while exposing `--index-preview-size` and `--index-lead-size` custom properties), preventing floating thumbnails from covering right-aligned row metadata. Updates `src/styles/global.css` and `src/layouts/SiteShell.astro` so `:has([data-sticky-header])` provides a non-JS `--header-height` fallback (`4.5rem`) and `syncStickyHeaderHeight()` tracks the actual sticky header height for `[id]` `scroll-margin-block-start` clearance, while keeping `.site-menu__panel` mobile entry translate-only without opacity bleed-through over underlying headlines.

Upgrades `scripts/lib/review-overlay.js` (`z-index: 3` on `.drawer, .tuner` and `z-index: 5` on `.popover` so dialogs never render underneath open Notes, yielding `.top-vp-bar` during active picking near top-right controls, and distinct `Comment tool` / `Pin N` labels), excludes `.site-brand`, `.brand`, and `rel="home"` anchors in `scripts/audit-ui.mjs` (`headerNavGroups` / `navWeightMismatch`), and enhances `scripts/capture-sections.mjs` with intentional `.bleed` section full-width crops, `anchor-clipped-by-header` detection, default `Changed only` filtering, per-pair `What changed` pin/delta callouts, a `Diff overlay` view mode with `% pixels shifted` badges, and loopback `--serve` instructions plus updates to `baseline-review-loop` references.

## For sites

Run `npm run sync:baseline` to receive the updated `src/components/IndexList.astro`, `src/styles/global.css`, `src/layouts/SiteShell.astro`, `scripts/lib/review-overlay.js`, `scripts/audit-ui.mjs`, `scripts/capture-sections.mjs`, and `baseline-review-loop` skill references.
