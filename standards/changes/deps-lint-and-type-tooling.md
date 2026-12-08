---
bump: patch
platforms: [emdash, static]
areas: [dependencies]
adoption: manual
visible: no
database: no
packages: [@cloudflare/workers-types@5.20261203.1, eslint@10.16.0, eslint-plugin-astro@3.2.3]
---

# Dependency update: lint and type tooling (3 packages)

Renovate moved these versions in Baseline on branch `renovate/lint-and-type-tooling`; its pull request links each release's notes.

- `@cloudflare/workers-types` 5.20261127.1 to 5.20261203.1 (minor, `package.json`)
- `eslint` 10.15.0 to 10.16.0 (minor, `package.json`)
- `eslint-plugin-astro` 3.2.2 to 3.2.3 (patch, `package.json`)

## For sites

Each site keeps its own lockfile and decides when to follow. To match Baseline, run `npm install --save-dev --save-exact @cloudflare/workers-types@5.20261203.1 eslint@10.16.0 eslint-plugin-astro@3.2.3` in EmDash sites, and `npm install --save-dev --save-exact eslint@10.16.0 eslint-plugin-astro@3.2.3` in static sites, then `npm run verify` and `npm run build`.
