---
bump: patch
platforms: [emdash, static]
areas: [docs, tooling]
adoption: sync
visible: no
database: no
---

# Align Playwright 1.66.1 visual contract, Sveltia 5.15.1 notes, and Astro 7.5.2 docs

Aligns local visual regression contract pins and documentation with the dependency updates merged before cutting Standards 0.19.0:

- Updates `tests/visual/contract.mjs` and `docs/visual-regression.md` from `@playwright/test` `1.66.0` (Chromium revision `1259`) to `1.66.1` (Chromium revision `1260`), updates the Windows visual baseline manifest (`tests/visual/baselines/win32/manifest.json`) after running the visual suite locally under Node `24.22.3` (124 passed, 59 skipped, 0 failed, zero PNG changes), updates `tests/visual/baselines/linux/manifest.json` to match the contract (pending verification on Linux), and fixes `tests/visual/helpers.mjs` so `settlePage` re-reads `scrollHeight` and non-duplicate animated marquee images clipped outside narrow viewports load eagerly before readiness checks (while keeping inert hidden clones untouched and reporting incomplete image details on failure).
- Documents Sveltia CMS `5.10.0+` default-on `media_library.image_creation` tools (camera, screenshot, QR code, and AI image generation), the optional `5.12.0` AI Assistant panel, and the `5.14.0` (`GHSA-w7f3-r8fp-jrj2`) and `5.15.1` (`GHSA-fc9r-38qf-3874`) security fixes including SVG `accept` refusal in `profiles/static-sveltia/project/docs/sveltia-cms.md`.
- Updates `Astro 7.5.1` references to `Astro 7.5.2` in `.agents/skills/astro-site-design/references/native-platform.md`, `docs/importer-fidelity-matrix.md`, and `docs/site-standards-audit.md`.

## For sites

Nothing required. EmDash sites pick up updated skill text on the next skill sync; static Sveltia sites should review `media_library.image_creation` in `public/admin/config.yml` when moving to Sveltia `5.15.1` if they want camera, screenshot, QR code, or AI image generation disabled.
