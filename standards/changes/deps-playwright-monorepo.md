---
bump: patch
platforms: [emdash, static]
areas: [dependencies]
adoption: manual
visible: no
database: no
packages: [@playwright/test@1.66.0]
---

# Dependency update: @playwright/test 1.65.2 to 1.66.0

Renovate moved this version in Baseline on branch `renovate/playwright-monorepo`; its pull request links each release's notes.

- `@playwright/test` 1.65.2 to 1.66.0 (minor, `package.json`), which moves bundled Chromium from revision `1255` to `1259` (Chrome 160.0.8195.19).
- `tests/visual/contract.mjs` and `docs/visual-regression.md` move to `@playwright/test@1.66.0`, Chromium revision `1259`, and `@fontsource/noto-sans@5.3.1`.
- On Windows (Node 24.22.3), all 75 committed reference PNGs matched Chromium `1259` unchanged (0 pixels differed); `tests/visual/baselines/win32/manifest.json` records the new renderer, and `--repeat=3` (390 passed), sensitivity (10 passed), functional (77 passed), cleanup, and the E01 editor rehearsal all passed. `tests/visual/baselines/linux/manifest.json` is updated to `1.66.0` / `1259` with all 75 PNGs unchanged, assuming parity with Windows until verified on a Linux environment (`npm run test:visual`).

## For sites

Each site keeps its own lockfile and decides when to follow. To match Baseline, run `npm install --save-dev --save-exact @playwright/test@1.66.0` in the site, then `npm run verify` and `npm run build`. Sites that run the visual suite also run `npx playwright install chromium`, update `playwright` to `'1.66.0'` and `chromiumRevision` to `'1259'` in `tests/visual/contract.mjs`, and verify or renew their platform reference manifests with `npm run test:visual` / `npm run test:visual:update`.
