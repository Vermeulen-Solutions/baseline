---
bump: patch
platforms: [emdash, static]
areas: [tooling]
adoption: manual
visible: no
database: no
---

# Sync discovers new installed-skill references and unblocks split helper modules

`scripts/sync-baseline.mjs` now follows relative links inside already-installed skill documents (`.agents/skills/<installed-skill>/`) and stages newly added reference files without widening membership to uninstalled skills, packages, or non-skill paths, while preserving local conflicts. `scripts/site-files.mjs` now transitively adopts missing Baseline-owned `scripts/lib/` sibling modules imported by behind scripts when run without `--files`, so split modules such as `audit-ui-rules.mjs` and `quality-rules.mjs` no longer leave updated helpers blocked. Explicit `--files` keeps its strict single-list contract, and retired files continue to be reported without automatic deletion.

## For sites

Static sites pick up the updated `scripts/sync-baseline.mjs` on their next `sync:baseline` run, after which newly split reference files inside installed skills are discovered automatically. All sites benefit automatically when running `npm run site:files -- --site <path> --apply` from a Baseline checkout that includes this change.
