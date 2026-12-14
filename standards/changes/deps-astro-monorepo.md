---
bump: patch
platforms: [emdash, static]
areas: [dependencies]
adoption: manual
visible: no
database: no
packages: [astro@7.5.1]
---

# Dependency update: astro 7.5.0 to 7.5.1

Renovate moved this version in Baseline on branch `renovate/astro-monorepo`; its pull request links each release's notes.

- `astro` 7.5.0 to 7.5.1 (patch, `package.json`)

## For sites

`astro` is a runtime version that standards releases certify. Baseline runs ahead of its last release until the next one certifies it, so sites take it with that release, when the site audit expects it.

When the site takes that release, run `npm install --save-exact astro@7.5.1` in the site, then `npm run verify` and `npm run build`.
