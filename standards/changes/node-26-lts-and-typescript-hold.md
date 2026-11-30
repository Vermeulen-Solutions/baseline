---
bump: none
---

# CI on Node 26, the current LTS line; TypeScript held at 6

CI and the dependency workflows now run on Node 26.13.1, and the guides recommend the current Node LTS line (26) instead of Node 24; the supported engine range is unchanged (`^22.23.4 || ^24.22.1 || >=26.12.1`) and the local visual renderer stays on Node 24.22.3. TypeScript 7 is held back in Renovate because `@astrojs/check` and `typescript-eslint` do not accept it yet; the reason and the revisit trigger are in `.github/renovate.json5` and `docs/automated-upstream-updates.md`. Wording and Baseline maintenance only; sites have nothing to do.
