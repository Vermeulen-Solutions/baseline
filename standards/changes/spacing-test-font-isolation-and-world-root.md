---
bump: patch
platforms: [emdash, static]
areas: [tooling, skills]
adoption: sync
visible: no
database: no
---

# Isolate custom fonts in init-client test and clarify :where(:root) in world-building

Updates `tests/spacing-tokens.test.mjs` so the `--init-client` record-guard test uses `plain` (`withSystemFaces(css)`) like its sibling tests, preventing downstream sites with custom Fontsource families in `@theme` from failing isolated temp-directory font preflight during `npm test`.

Clarifies `.agents/skills/site-art-direction/references/world-building.md` so `--reveal-name` is set in the existing `:root` block or inside `:where(:root)` in `@layer components` rather than adding a second bare `:root` block that triggers `Ambiguous token scope: root` in `npm run design:tokens`.

## For sites

Run `npm run sync:baseline` to update `tests/spacing-tokens.test.mjs` and `.agents/skills/site-art-direction/references/world-building.md`.
