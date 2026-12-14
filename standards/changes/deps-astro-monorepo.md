---
bump: patch
platforms: [emdash, static]
areas: [dependencies]
adoption: manual
visible: no
database: no
packages: [@astrojs/node@11.2.0, @astrojs/react@7.1.10, astro@7.5.1]
---

# Dependency update: astro monorepo (3 packages)

Renovate moved these versions in Baseline on branch `renovate/astro-monorepo`; its pull request links each release's notes.

- `@astrojs/node` 11.1.15 to 11.2.0 (minor, `package.json`)
- `@astrojs/react` 7.1.9 to 7.1.10 (patch, `package.json`)
- `astro` 7.4.14 to 7.5.1 (minor, `package.json`: 7.5.0 then 7.5.1)

The temporary `@astrojs/vite-plugin-astro` (`0.1.4`) and `@astrojs/runtime` (`0.1.3`) overrides added for `astro@7.4.14` are removed from `package.json` and `profiles/dependency-inventory.json`.

## For sites

`@astrojs/node` and `@astrojs/react` and `astro` are runtime versions that standards releases certify. Baseline runs ahead of its last release until the next one certifies them, so sites take them with that release, when the site audit expects them.

When the site takes that release, remove any temporary `@astrojs/vite-plugin-astro` (`0.1.4`) and `@astrojs/runtime` (`0.1.3`) entries from `overrides` in `package.json`, run `npm install --save-exact @astrojs/node@11.2.0 @astrojs/react@7.1.10 astro@7.5.1` in EmDash sites, and `npm install --save-exact astro@7.5.1` in static sites, then `npm run verify` and `npm run build`.
