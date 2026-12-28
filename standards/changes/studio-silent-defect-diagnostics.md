---
bump: minor
platforms: [emdash, static]
areas: [tooling]
adoption: sync
visible: no
database: no
---

# Harden Studio Shell live diagnostics and capture-sections against silent layout defects

Studio Shell (`npm run design:review`) and `scripts/capture-sections.mjs` now catch layout defects that previously stayed hidden behind `Checks OK` when `overflow: hidden` or `overflow-x: clip` masked page-level horizontal scroll:

1. **Expanded Studio Shell live diagnostics (`scripts/lib/review-overlay.js`, `scripts/lib/review-shell-client.js`, `scripts/lib/review-shell.css`):** Detects `clipped-text` (visible headings, paragraphs, list items, and links extending past an `overflow-x: hidden|clip` ancestor or viewport edge, plus vertically clipped fixed-height `overflow-y: hidden|clip` text boxes), `stuck-invisible` (visible-height headings, cards, or sections in view stuck at `opacity: 0`), `squeezed-column` (multi-column prose `< 150px` wide at `<= 480px`), `upscaled-image` (`> 2×` natural width on raster images), and `unready-canvas` (`[data-shader-surface]` canvases not ready or zero-sized), while excluding intentional `text-overflow: ellipsis`, `-webkit-line-clamp`, `.sr-only`, `aria-hidden` / `hidden`, closed `<details>`, horizontal scrollers, and off-screen carousel/marquee slides.
2. **Interactive `Checks` popover (`Jump` and `Pin`):** Every element-scoped item in `#diag-pop` carries its selector and pane (`desktop` / `phone`), with one-click **Jump** to activate the pane, scroll to, and highlight the offending element and **Pin** to open the `Notes` composer pre-targeted to that element with the diagnostic text.
3. **Matching `scripts/capture-sections.mjs` flags and maintainer review-loop checks:** `evaluateSectionMetrics()` adds `clipped-text`, `squeezed-column`, and `stuck-invisible` flags, and `.agents/skills/baseline-review-loop/` requires a Silent Defect Recall Check cross-checking live `Checks` against `capture-sections.mjs` and `audit:ui`.

## For sites

Sync the updated `scripts/lib/review-overlay.js`, `scripts/lib/review-shell-client.js`, `scripts/lib/review-shell.css`, and `docs/design-canvas.md` files with `npm run sync:baseline` (or on the next standards update). No site routes, styles, or database schemas change.
