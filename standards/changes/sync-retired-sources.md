---
bump: patch
platforms: [emdash, static]
areas: [tooling]
adoption: copy
visible: no
database: no
files: [scripts/sync-baseline.mjs, tests/spacing-tokens.test.mjs, tests/visual/spacing-upgrade.mjs]
---

# sync:baseline reports retired files instead of failing

A static site generated before Baseline retired one of its managed files could no longer run `sync:baseline`: staging fetched the retired file from the new commit and stopped (`Upstream scripts/design-interchange.mjs: HTTP 404`). Staging now lists such a file under `retired` and stages the rest; apply never deletes it, and drops its record once the site has removed the file as `update:plan` describes. The site test `tests/spacing-tokens.test.mjs` no longer fails in a site that calibrated `--radius-card` to `1rem` (its preview picked that same value and saw no change). The historical upgrade rehearsal now follows the documented 0.3.0 and 0.4.0 steps (retuned text bridges, posts `updatedAt`).

## For sites

Static sites: adopt the current `scripts/sync-baseline.mjs` first (a reviewed copy, as `docs/baseline-updates.md` describes); later updates then report retired files instead of stopping. All sites: copy `tests/spacing-tokens.test.mjs`.
