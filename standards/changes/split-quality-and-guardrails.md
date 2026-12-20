---
bump: patch
platforms: [emdash, static]
areas: [tooling]
adoption: sync
visible: no
database: no
---

# Split `check-quality.mjs` and `check-migration-guardrails.mjs` into pure rule modules

Extracted pure SEO/a11y/consent/privacy/weight/budget rules into `scripts/lib/quality-rules.mjs` and pure HTML/text/link extractors plus guardrail evaluators into `scripts/lib/guardrails-html.mjs`. Both entrypoints re-export every moved symbol with no API or CLI change.

## For sites

Nothing required; `sync:baseline` copies both new sibling modules alongside their entrypoints.
