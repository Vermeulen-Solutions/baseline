---
id: static-site-migration-no-emdash-leak
category: profile-boundary
profile: static
load: [site-migration, astro-site-design]
do_not_load: [emdash-content-modeling, emdash-site-setup, wordpress-to-emdash-content, emdash-production-cutover]
---

We want to migrate an existing 9-page Squarespace photography studio website (we only have the public URL and a CSV of 12 case-study entries, plus 25 photographs) into our generated `static` Baseline project (`baseline.config.json` says `profile: "static"`). Please plan the migration intake, content/media handling, and verification gates. Should we install EmDash so `editable-text` (`data-emdash-ref`) guardrails pass, and use the WordPress importer for the pages?
