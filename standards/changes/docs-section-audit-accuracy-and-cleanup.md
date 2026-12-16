---
bump: none
platforms: [emdash, static]
areas: [docs]
adoption: none
visible: no
database: no
---

# Fix stale documentation, dead paths and historical migration clutter

Update docs across the repository after a section-level audit: align design-surface instructions to the browser `design:review` default, neutralize club-flavored i18n examples, fix broken links/anchors/image refs and code contradictions, scrub old version pins and historical migration blocks (including trimming `docs/baseline-updates.md` and making `scripts/retired-paths.mjs` self-contained).

## For sites

Nothing. Existing sites keep their own files until reviewed updates.
