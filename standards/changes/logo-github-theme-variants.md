---
bump: none
platforms: [emdash, static]
areas: [docs]
adoption: none
visible: no
database: no
---

# Add explicit light and dark logo variants for GitHub themes

Split `docs/images/baseline-logo.svg` into explicit static `baseline-logo-light.svg` and `baseline-logo-dark.svg` files and switched `README.md` and `docs/README.md` to `<picture>` media matching so GitHub light and dark themes never clash with the visitor's OS color scheme.

## For sites

Nothing.
