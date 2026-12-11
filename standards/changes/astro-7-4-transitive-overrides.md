---
bump: patch
platforms: [emdash, static]
areas: [dependencies]
adoption: manual
visible: no
database: no
---

# Pin Astro 7.4.14 transitive plugin and runtime overrides

Baseline pins `astro@7.4.14`, whose dependencies declare `@astrojs/vite-plugin-astro` (`^0.1.4`) and `@astrojs/runtime` (`^0.1.3`). When Astro published `astro@7.5.0` on `2026-12-10`, it also published `@astrojs/vite-plugin-astro@0.1.5` and `@astrojs/runtime@0.1.4`. Fresh `npm install` runs (including generated static profiles) resolved those newer minor versions alongside `astro@7.4.14`, causing `astro build` to fail with `Cannot find the built path for /src/layouts/SiteShell.astro?astro&type=script&index=0&lang.ts`. Adding exact `overrides` for `@astrojs/vite-plugin-astro` (`0.1.4`) and `@astrojs/runtime` (`0.1.3`) in `package.json` and `profiles/dependency-inventory.json` restores clean installs across all profiles until upgrading to `astro@7.5.0`.

## For sites

Sites still pinned to `astro@7.4.14` (both EmDash and generated static profiles) that run `npm install` or regenerate lockfiles should add `"@astrojs/vite-plugin-astro": "0.1.4"` and `"@astrojs/runtime": "0.1.3"` under `overrides` in `package.json` and run `npm install`, or wait for a reviewed `astro@7.5.0` upgrade.
