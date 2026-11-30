---
bump: minor
platforms: [emdash, static]
areas: [dependencies, tooling]
adoption: manual
visible: no
database: no
packages: [@types/node@26.6.11]
---

# Dependency update: node, @types/node (2 packages)

Renovate moved these versions in Baseline on branch `renovate/node-26.x`; its pull request links each release's notes.

- `node` 24.22.3 to 26.13.1 (major, `profiles/static/project/.github/workflows/upstream-update.yml`)
- `node` 24.22.3 to 26.13.1 (major, `profiles/static/project/.github/workflows/design-checks.yml`)
- `@types/node` 24.19.4 to 26.6.11 (major, `package.json`)

## For sites

Each site keeps its own lockfile and decides when to follow. To match Baseline, run `npm install --save-dev --save-exact @types/node@26.6.11` in the site, then `npm run verify` and `npm run build`.

Generated sites own their copy of the workflow. If the site's copy still matches the profile, copy the changed lines from `profiles/static/project/.github/workflows/upstream-update.yml`, `profiles/static/project/.github/workflows/design-checks.yml`; otherwise nothing.
