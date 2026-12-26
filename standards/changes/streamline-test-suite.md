---
bump: patch
platforms: [emdash, static]
areas: [tooling]
adoption: copy
visible: no
database: no
files: [scripts/check-script-syntax.mjs, scripts/site-files.mjs]
---

# Streamline Baseline test tiers, syntax lint, pre-commit hook and static shipped tests

`scripts/check-script-syntax.mjs` now parses JavaScript modules in-process via TypeScript's parser (with a `node --check` fallback and optional explicit file arguments) instead of spawning a separate `node --check` subprocess per file, and `scripts/site-files.mjs` narrows blob history lookups to the target path before falling back to a repository-wide scan. Baseline adds an `ops` test tier (`npm run test:ops`, run in parallel in CI) for heavy database, migration and downstream-audit harnesses, slims the pre-commit hook (`setup:hooks`) to `doctor` + `verify:commit`, removes four orphaned historical pilot scripts and the redundant `typecheck` call inside Playwright, and limits generated static profiles to the 12 shared site-contract and primitive test files instead of shipping 40 Baseline CLI-tool test suites into every client repository.

## For sites

Static sites updating via `sync:baseline` receive the faster `scripts/check-script-syntax.mjs` and can remove retired Baseline CLI-tool test files under `tests/` when adopting the next standards release. EmDash sites can copy `scripts/check-script-syntax.mjs` and `scripts/site-files.mjs` and rerun `npm run setup:hooks` to upgrade the pre-commit hook to `verify:commit`.
