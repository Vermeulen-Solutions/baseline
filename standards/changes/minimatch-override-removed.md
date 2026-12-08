---
bump: patch
platforms: [emdash, static]
areas: [dependencies]
adoption: manual
visible: no
database: no
packages: [eslint-plugin-jsx-a11y-x@0.2.1]
---

# Lint tooling no longer needs the minimatch override

The `minimatch` 11.0.5 override in `package.json` was a security pin for the lint tooling, and 11.0.5 now has advisories of its own (GHSA-cf2h-pxjq-68xw, high; GHSA-c859-jr93-m5j4 and GHSA-hqmv-qgp3-jx75, medium; 11.0.8 then has GHSA-3924-r96c-gp9w, low, fixed in 11.0.10). The override is gone: `eslint-plugin-jsx-a11y-x` 0.2.1 replaces its `minimatch ^10` dependency with `picomatch`, and eslint, `@eslint/config-array` and `@typescript-eslint/typescript-estree` already declare `minimatch ^11`, so the lockfile resolves minimatch 11.0.10 with no pin. Development tooling only; nothing in a built site changes.

- `eslint-plugin-jsx-a11y-x` 0.2.0 to 0.2.1 (patch, `package.json`)
- `overrides.minimatch` removed from `package.json`; `minimatch` 11.0.5 to 11.0.10 in the lockfile

## For sites

Each site keeps its own lockfile. In the site's `package.json`, delete the `minimatch` entry under `overrides` (and the `overrides` block if it is then empty). Then run `npm install --save-dev --save-exact eslint-plugin-jsx-a11y-x@0.2.1` and `npm update minimatch`, and check that `npm ls minimatch` shows 11.0.10 or later and `npm audit` reports no minimatch advisory. Run `npm run verify` and `npm run build` before committing the lockfile. A site still on an older `eslint-plugin-jsx-a11y-x` that declares `minimatch ^10` keeps the override instead and raises it to `11.0.10`.
