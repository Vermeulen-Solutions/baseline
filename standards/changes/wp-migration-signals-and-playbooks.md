---
bump: minor
platforms: [emdash, static]
areas: [skills, tooling, content-model, docs]
adoption: copy
visible: no
database: no
files: [scripts/migration-html.mjs, scripts/check-quality.mjs, tests/check-quality.test.mjs, seed/seed.json]
---

# WordPress migration token/entity checks, pages SEO default, and rebuild playbooks

`migration-html.mjs` and `check:quality` now detect unresolved builder or SEO template tokens (`{{...}}`, `%%...%%`, `%title%`) and literal double-encoded HTML entities (`&#8217;`, `&amp;`) outside code blocks, and `seed/seed.json` enables `"seo"` on the starter `pages` collection. The WordPress migration, content-modeling, production-cutover, and Astro site-design skills and guides add pre/post-import guardrails (starter `pages` compatibility, immutable collection slugs, unmapped SEO plugins and redirect exports, GeneratePress/GenerateBlocks auditing, high-volume builder-HTML conversion strategies, composable section blocks, domain-allowlisted embed checks at cutover, WCAG enforcement on faithful rebuilds, and avoiding country flag emojis).

## For sites

Take the skill updates through the normal sync and copy `scripts/migration-html.mjs`, `scripts/check-quality.mjs`, and `tests/check-quality.test.mjs` into the site. Existing EmDash sites with a live `pages` collection can enable EmDash's native SEO panel (`hasSeo`) through the admin or schema API when migrating or adding per-page SEO metadata; `seed/seed.json` applies to new installs.
