---
bump: patch
platforms: [emdash, static]
areas: [dependencies]
adoption: manual
visible: no
database: no
packages: [@playwright/test@1.65.2]
---

# Dependency update: @playwright/test 1.65.1 to 1.65.2

Renovate moved this version in Baseline on branch `renovate/playwright-monorepo`; its pull request links each release's notes.

- `@playwright/test` 1.65.1 to 1.65.2 (patch, `package.json`)
- The visual contract (`tests/visual/contract.mjs`) now pins 1.65.2 too. `npm run test:visual` and `audit:pilot` stopped before starting while the contract still named 1.65.1. Both versions bundle Chromium revision 1255, and the Windows suite matched every reference image unchanged.

## For sites

Each site keeps its own lockfile and decides when to follow. To match Baseline, run `npm install --save-dev --save-exact @playwright/test@1.65.2` in the site, then `npm run verify` and `npm run build`. A site that runs the visual suite also sets `playwright: '1.65.2'` in its `tests/visual/contract.mjs`; its reference images need no renewal.
