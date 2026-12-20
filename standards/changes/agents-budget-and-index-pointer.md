---
bump: patch
platforms: [emdash, static]
areas: [tooling]
adoption: manual
visible: no
database: no
---

# Point AGENTS.md at `baseline:index`, trim AGENTS.md, add size budget check, and add `code:map`

Added a concise pointer to `npm run baseline:index` (`audit/project-index.md`) in both `AGENTS.md` and `profiles/static/project/AGENTS.md` and trimmed duplicated prose in `AGENTS.md` (18,109 B to ~11.6 KB) and the shared `Design iteration surface` section in `profiles/static/project/AGENTS.md` so both stay under the 16 KB warn threshold. Added `checkAgentsBudget` to `scripts/check-docs-format.mjs` (warn >16 KB, fail >20 KB), plus a maintainer-only read-only AST module map (`npm run code:map`) hard-capped at 16,000 chars for both text and JSON output.

## For sites

Existing sites do not need any change unless they want the updated `AGENTS.md` pointer line during their next `sync:baseline` review. `code:map` and the `AGENTS.md` budget check stay maintainer-only in the Baseline source repository.
