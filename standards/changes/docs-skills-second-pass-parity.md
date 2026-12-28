---
bump: patch
platforms: [emdash, static]
areas: [docs, skills]
adoption: sync
visible: no
database: no
---

# Close second-pass documentation and skill coverage polish items

Added missing skill pointers for `db:seed:safe` (`emdash-content-modeling/SKILL.md`), `parity:html`, `check:pr`, and `code:map` (`new-site-workflow/references/site-maintenance.md`), and `audit:modern-web` (`astro-site-design/references/native-platform.md`); updated `CONTRIBUTING.md` (Node `26.15.1` plus `code:map` and `check:pr`); enriched Sections 3 and 4 of `docs/prompt-library.md` with Taste Compass, `design:craft`, `--dark-first`, `--text-display*`, APCA `--color-subtle`, and `[data-ground]`/`[data-palette]` parity checks; and linked `src/plugins/README.md` from `docs/README.md`.

## For sites

Run `npm run sync:site-skills` (EmDash) or `npm run sync:baseline` (static) on the next update to refresh the updated skill references; no site runtime, template, or database changes are required.
