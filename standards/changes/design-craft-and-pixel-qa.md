---
bump: minor
platforms: [emdash, static]
areas: [tooling, skills]
adoption: sync
visible: no
database: no
---

# Add pixel contrast pocket/last-line checks, 1366x768 audit, taste dials, and Style Anchor

Upgrades `audit:composition` to catch localized low-contrast pockets (`3x2` sub-cell median) and busy-horizon last-line crossings (`bottom-30%` 20th percentile plus normalized luminance std dev `bgStd`) on textured grounds, and checks opening-viewport legibility and heading clearance at `1366x768` by default (`--no-laptop` opts out) without double-counting lines already flagged at the wide width. Adds soft atmospheric mood-word tells (`quiet`, `quietly`, `unhurried`, `whisper`; *feutré*, *murmure*) to `copy-tells.mjs` as habit counts, plus concise skill guidance for concept `Density` / `Variance` / `Motion` dials with plain visual physics and layout-vs-token separation (`design-iteration.md`), one-sentence `Style Anchor` plus base-plate inspection (`editorial-illustration.md`), benefit-led headings and middle-dot caps (`copy-voice.md`), and non-button selection controls (`astro-site-design/SKILL.md`).

## For sites

No migration or template edits required. `npm run audit:composition` automatically adds `1366x768` short-laptop checks and pocket/last-line pixel contrast diagnostics on the next update. Existing pages with localized low-contrast text over photos or headings pushed past `768px` height will surface new `text-unreadable` or `first-screen-heading` findings.
