---
bump: patch
platforms: [emdash, static]
areas: [tooling]
adoption: sync
visible: no
database: no
---

# Fix round 3 Studio Shell v3 bugs and add Remix responsiveness guard

Follows up on the post-PR-#336 Owner Persona round:

- Fixes double-escaping of `\s` inside `truncatePreview` in `review-shell.mjs` so copy-diff previews preserve lowercase `'s'` characters, backed by a direct runtime test on the emitted script.
- Clamps the in-place Remix A/B/C staging strip within the active iframe's visible width so narrow `Dual` viewports (`~1028px`) never overlap the `Phone` pane, and hides/offsets the strip cleanly against sticky site headers when scrolled.
- Truncates the top-bar `Working on ...` pill so it cannot occlude viewport toggle buttons at narrow widths (`<= 1180px`).
- Includes pending `Design overrides` and `Section order` changes in the top-bar `Send N` badge and `SEND TO AGENT` header count.
- Fixes singular shared-note banner grammar (`1 shared cross-site note applies`).
- Hardens `apply-copy-preview` against non-leaf container elements, guards `restoreStressSnapshot` against empty snapshots, and keeps `Ctrl/Cmd+A` / `Backspace` trapped inside active `Edit text` nodes.
- Adds `checkVariantResponsiveness()` to `review-variants.mjs` so `variant-publish` warns whenever a remix declares a fixed multi-column CSS grid without `@media`, `@container`, `auto-fit`, or `auto-fill`.

## For sites

Nothing. Sites pick up the updated review tooling automatically when they sync Baseline standards.
