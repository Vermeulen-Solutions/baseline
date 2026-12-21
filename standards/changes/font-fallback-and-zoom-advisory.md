---
bump: minor
platforms: [emdash, static]
areas: [tooling]
adoption: sync
visible: no
database: no
---

# Emit CLS fallback font snippets from design:world faces and warn on long-word zoom minimums

`scripts/design-world.mjs` (`design:world faces`) now measures the loaded display face's advance-width ratio against its generic fallback inside Chromium (falling back to category defaults when Chromium is unavailable) and writes a copy-paste metric-matched `@font-face` fallback block plus a `Base.astro` `criticalFonts` `?url` WOFF2 import snippet into `audit/world/faces.md`.

`scripts/design-system.mjs` (`design:tokens`) now adds an advisory (`checkLongWordZoomAdvisories`) when `--lang` (or the locale auto-detected from `src/config/site.ts` / `astro.config.mjs`) is `fr`, `de`, or `nl` and `--text-step-4` or `--text-step-5` has a minimum above `1.85rem`, catching potential 390px 200%-zoom overflow or mid-word breaks at Stage 4.

## For sites

No migration required. Run `npm run design:world -- faces` when choosing a new display face to get the fallback `@font-face` and `criticalFonts` snippet, and pass `--lang <code>` (or rely on site config detection) with `npm run design:tokens`.
