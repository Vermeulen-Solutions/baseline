---
bump: patch
platforms: [emdash, static]
areas: [tooling, skills]
adoption: sync
visible: no
database: no
---

# Fix audit false positives, CLI reply flags, and variant QA coverage

Follows up on the Phase B stacked evaluation (two synthetic trial briefs):

- Fixes contradictory `world-motion` summary logging in `scripts/audit-composition.mjs` (`else if (named.length && !worldMotion)`).
- Broadens `audit-composition.mjs` `header-world` fact detection to recognize numeric unit specs (such as `180 seats`, `RT60 1.45s`, `CHF`, `dB`, `Hz`, `km`) and `[data-header-fact]`.
- Excludes custom-prefixed brand links (`*-brand`, `brand*`) from `nav-weight-mismatch` in `scripts/audit-ui.mjs`.
- Accepts `--note "<text>"` on `design:review reply` alongside positional `<id> "<text>"` and prints a verification summary line on `variant-publish --verify`.
- Extends `checkVariantQuality()` color checks to cover `oklch()`, `oklab()`, `rgb()`, and `hsl()` literals alongside hex colors when zero `var(--color-*)` tokens are referenced.
- Adds macOS/serif system font families (`Iowan Old Style`, `Palatino`, `Palatino Linotype`, `Baskerville`, `Charter`) to `scripts/design-system.mjs`.
- Updates `section-remix.md` to require heading-first `390px` DOM order, `Full`-width (`3+1` orphan) wrap checks, and dark-mode contrast checks when a surface toggle is present.

## For sites

Nothing required. Sites pick up the updated audit scripts and skill guidance automatically when syncing Baseline standards.
