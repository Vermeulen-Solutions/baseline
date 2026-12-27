---
bump: minor
platforms: [emdash, static]
areas: [tooling, docs]
adoption: copy
visible: no
database: no
files: [scripts/sync-patterns.mjs, docs/pattern-packs.md]
---

# Add Git-backed agency pattern packs CLI (`patterns:sync`)

Adds a self-contained CLI (`scripts/sync-patterns.mjs`, invoked via `npm run patterns:sync`) and guide (`docs/pattern-packs.md`) for sharing reusable token-bound Astro components, EmDash `blockType` JSON snippets, and `/_styleguide` fixtures across client sites from any local or Git-checked-out pattern pack directory without an external cloud registry. Patterns declare validated manifests (`pattern.json`), platform compatibility (`emdash` / `static`), optional `requiredTokens` checked against `src/styles/global.css`, and strict path-containment and forbidden-target guards. Each site tracks installed patterns in `baseline-patterns.json` with LF-normalized SHA-256 hashes and explicit `synced` vs `detached` ownership modes, dry-run defaults (`--apply` to mutate), local-edit protection with incoming/backup staging under `.baseline/`, and zero-lock-in client offboarding via `--detach`.

## For sites

Opt-in and backwards-compatible: nothing changes on existing sites until you run `patterns:sync`. Sites adopting agency pattern packs can copy `scripts/sync-patterns.mjs` and `docs/pattern-packs.md` (for example with `npm run site:files -- --site <path> --files scripts/sync-patterns.mjs --apply`), add `"patterns:sync": "node scripts/sync-patterns.mjs"` to `package.json`, and follow `docs/pattern-packs.md`.
