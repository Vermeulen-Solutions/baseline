---
bump: patch
platforms: [emdash, static]
areas: [skills, tooling]
adoption: sync
visible: no
database: no
---

# Skill hygiene, security checks, and secret-pattern coverage

Tightens skill frontmatter and static security checks, adds the untrusted-content and secret-redaction rule across instructions and skills, expands `scripts/leak-check.mjs` to detect `sk_test_` keys and baked 3-segment JWTs, and adds fast turn-1 skill evals under `evals/skills/`.

## For sites

Run `npm run sync:site-skills` (or `npm run sync:baseline` on static profiles) to pick up the fixed `openpencil-site-design` frontmatter, negative routing descriptions, and untrusted-content references. Nothing else changes on existing sites.
