---
bump: patch
platforms: [emdash, static]
areas: [dependencies]
adoption: manual
visible: no
database: no
packages: [@cloudflare/workers-types@5.20261127.1, @types/node@24.19.4, @typescript-eslint/parser@8.74.0, eslint-plugin-astro@3.2.2]
---

# Dependency update: lint and type tooling (4 packages)

Renovate moved these versions in Baseline on branch `renovate/lint-and-type-tooling`; its pull request links each release's notes.

- `@cloudflare/workers-types` 5.20261116.1 to 5.20261127.1 (minor, `package.json`)
- `@types/node` 24.19.2 to 24.19.4 (patch, `package.json`)
- `@typescript-eslint/parser` 8.72.2 to 8.74.0 (minor, `package.json`)
- `eslint-plugin-astro` 3.2.1 to 3.2.2 (patch, `package.json`)

## For sites

Each site keeps its own lockfile and decides when to follow. To match Baseline, run `npm install --save-dev --save-exact @cloudflare/workers-types@5.20261127.1 @types/node@24.19.4 @typescript-eslint/parser@8.74.0 eslint-plugin-astro@3.2.2` in EmDash sites, and `npm install --save-dev --save-exact @types/node@24.19.4 @typescript-eslint/parser@8.74.0 eslint-plugin-astro@3.2.2` in static sites, then `npm run verify` and `npm run build`.
