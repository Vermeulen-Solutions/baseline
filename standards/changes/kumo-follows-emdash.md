---
bump: patch
platforms: [emdash]
areas: [dependencies]
adoption: manual
visible: no
database: no
packages: [@cloudflare/kumo@2.19.0]
---

# Kumo returns to the version EmDash pins

Standards 0.12.0 moved `@cloudflare/kumo` from 2.19.0 to 2.19.1 on its own. EmDash 1.6.0's admin and blocks require exactly 2.19.0, so that installed a second copy of Kumo beside EmDash's, and plugins that peer on EmDash's exact version stopped installing: `@emdash-cms/plugin-forms` 0.2.14 fails with npm `ERESOLVE`. Baseline pins 2.19.0 again, as release 0.9.0 set out (declare Kumo at the version the EmDash admin pins). Renovate now moves Kumo only in the EmDash group, and a unit test fails when the pin differs from what the installed `@emdash-cms/admin` and `@emdash-cms/blocks` require.

## For sites

A site that followed 0.12.0 runs `npm install --save-exact @cloudflare/kumo@2.19.0`, checks that `npm ls @cloudflare/kumo` shows one copy (EmDash's entries "deduped"), then runs `npm run verify` and `npm run build`. A site still on 2.19.0 does nothing. On a later EmDash upgrade, set Kumo to the version that EmDash release requires.
