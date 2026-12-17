---
bump: patch
platforms: [emdash, static]
areas: [tooling]
adoption: none
visible: no
database: no
---

# Exclude maintainer-only baseline-review-loop skill in check-merge-readiness

Aligns `SHIPPED_PATH_PATTERNS` inside `scripts/check-merge-readiness.mjs` with `scripts/standards-paths.mjs` so changes strictly inside `.agents/skills/baseline-review-loop/` do not trigger a `standards/changes/` requirement in `npm run check:pr`.

## For sites

Nothing
