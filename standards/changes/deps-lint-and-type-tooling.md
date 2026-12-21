---
bump: patch
platforms: [emdash, static]
areas: [dependencies]
adoption: manual
visible: no
database: no
packages: [@cloudflare/workers-types@5.20261217.1, @typescript-eslint/parser@8.76.0, eslint@10.17.0]
---

# Dependency update: lint and type tooling (3 packages)

Renovate moved these versions in Baseline on branch `renovate/lint-and-type-tooling`; its pull request links each release's notes.

- `@cloudflare/workers-types` 5.20261209.1 to 5.20261217.1 (minor, `package.json`)
- `@typescript-eslint/parser` 8.75.0 to 8.76.0 (minor, `package.json`)
- `eslint` 10.16.0 to 10.17.0 (minor, `package.json`)

## For sites

Each site keeps its own lockfile and decides when to follow. To match Baseline, run `npm install --save-dev --save-exact @cloudflare/workers-types@5.20261217.1 @typescript-eslint/parser@8.76.0 eslint@10.17.0` in EmDash sites, and `npm install --save-dev --save-exact @typescript-eslint/parser@8.76.0 eslint@10.17.0` in static sites, then `npm run verify` and `npm run build`.
