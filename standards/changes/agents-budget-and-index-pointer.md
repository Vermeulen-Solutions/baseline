---
bump: patch
platforms: [emdash, static]
areas: [tooling]
adoption: manual
visible: no
database: no
---

# Point AGENTS.md at `baseline:index`, add an `AGENTS.md` size budget check, and add `code:map`

Added a concise pointer to `npm run baseline:index` (`audit/project-index.md`) in both `AGENTS.md` and `profiles/static/project/AGENTS.md` so agents read the generated structural index before broad exploration. Added `checkAgentsBudget` to `scripts/check-docs-format.mjs` (warn >16 KB, fail >20 KB) to preserve single-file rule headroom for site Art Direction Records, plus a maintainer-only read-only AST module map (`npm run code:map`) hard-capped at 16,000 chars for both text and JSON output.

## For sites

Existing sites do not need any change unless they want the updated `AGENTS.md` pointer line during their next `sync:baseline` review. `code:map` and the `AGENTS.md` budget check stay maintainer-only in the Baseline source repository.
