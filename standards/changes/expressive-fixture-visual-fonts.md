---
bump: none
platforms: [emdash, static]
areas: [tooling]
adoption: none
visible: no
database: no
---

# Import visual fixture fonts explicitly in expressive dev demos

`src/components/dev/ExpressiveDemo.astro` and `src/components/dev/ExpressiveCompare.astro` now import `../../dev/visual-fonts.css` explicitly (matching `Styleguide.astro`) so Astro 7.5.3 per-page CSS chunk splitting continues to deliver the fixture `Noto Sans` faces to injected `/_expressive*` routes without affecting release builds. `tests/visual/expressive.spec.mjs` also verifies the loaded local `Noto Sans` faces in `open()`.

## For sites

Nothing. This fixes a development/fixture-only visual test regression under Astro 7.5.3.
