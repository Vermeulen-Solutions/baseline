---
bump: patch
platforms: [emdash, static]
areas: [dependencies]
adoption: manual
visible: no
database: no
packages: [@astrojs/node@11.2.1, astro@7.5.2]
---

# Dependency update: astro monorepo (2 packages)

Renovate moved these versions in Baseline on branch `renovate/astro-monorepo`; its pull request links each release's notes.

- `@astrojs/node` 11.2.0 to 11.2.1 (patch, `package.json`)
- `astro` 7.5.1 to 7.5.2 (patch, `package.json`)

## For sites

`@astrojs/node` and `astro` are runtime versions that standards releases certify. Baseline runs ahead of its last release until the next one certifies them, so sites take them with that release, when the site audit expects them.

When the site takes that release, run `npm install --save-exact @astrojs/node@11.2.1 astro@7.5.2` in EmDash sites, and `npm install --save-exact astro@7.5.2` in static sites, then `npm run verify` and `npm run build`.
