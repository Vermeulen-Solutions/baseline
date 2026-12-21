---
bump: minor
platforms: [emdash, static]
areas: [tooling, styles, skills, docs]
adoption: none
visible: no
database: no
---

# Add CSS AST guardrails, i18n formatting checker, rendered table probe, bilingual microcopy tells, and guidance

- Added advisory PostCSS AST guardrails in `scripts/css-contracts.mjs` (`scale-zero-entrance`, `starting-style-discrete`, `missing-transform-origin`, `height-transition`, `cursor-none-ungated`, `cursor-url-no-fallback`, `cursor-grab-no-grabbing`, `glass-on-glass`, `animated-backdrop-filter`) with unit tests in `tests/css-contracts.test.mjs`.
- Added standalone static checker `scripts/check-i18n-format.mjs` (plus `tests/check-i18n-format.test.mjs`) to flag missing locales in `Intl`/`toLocale*`, glued currency literals including `CHF` and `fr.`, money `.toFixed(2)`, manual `* 100 + "%"` percents, naive ternary plurals, base-1024 division with SI byte labels, `new Intl.*` inside loops, date parsing/DST traps, and `<time>` elements missing `datetime`.
- Added a rendered DOM table probe in `scripts/audit-ui.mjs` and `scripts/lib/audit-ui-rules.mjs` (`table-sticky-collapse`, `table-sticky-transparent`, `table-grid-no-keyboard`, `table-numeric-unaligned`, `table-hover-only-action`) that runs only on pages containing `<table>` or `[role="grid"]`.
- Extended `scripts/copy-tells.mjs` with bilingual EN and FR microcopy tells (vague button/link labels checked against control text, generic errors, `"Are you sure?"` / `"Êtes-vous sûr"`, and parenthesized plurals) and added optional `copyTerms` / `glossary` consistency support to `scripts/lib/quality-rules.mjs` and `scripts/check-quality.mjs`.
- Added `.agents/skills/astro-site-design/references/data-tables.md` (with routing in `SKILL.md` and registration in `profiles/manifests/shared.json`), expanded `docs/internationalization.md` with an `Intl` Formatting Sheet, expanded `interaction-motion.md` and `interaction-techniques.md` with concrete motion and list/streaming mechanics, added EN/FR interface microcopy and casing contracts to `copy-voice.md` and `refinement-passes.md`, and recorded canonical homes in `docs/skill-writing.md`.

## For sites

Optional tooling and documentation additions only; existing checks remain advisory and no site layout, runtime, or schema change is required.
