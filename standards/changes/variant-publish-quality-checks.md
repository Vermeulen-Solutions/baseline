---
bump: minor
platforms: [emdash, static]
areas: [tooling]
adoption: sync
visible: no
database: no
---

# Static quality checks and Playwright --verify/--strict on variant-publish

Expands remix quality checks in `scripts/lib/review-variants.mjs` and `scripts/design-review.mjs` so mobile responsiveness and brand-drift issues are caught before review:

- Adds `checkVariantQuality()` static warnings for fixed multi-column CSS grids without responsive fallbacks, unwrapped `display: flex` rows, hardcoded wide `width`/`min-width` (`>= 420px`), animations missing `prefers-reduced-motion: reduce`, hardcoded color literals without `var(--color-*)` tokens, and reused host wrapper classes (`.hero`, `.features`, `.pricing`, etc.).
- Adds `verifyVariantRendered()` and `--verify` / `--strict` flags on `variant-publish` (with loopback `--url` support) to render each variant in headless Chromium at `390px` and `1440px` and detect horizontal overflow, squeezed multi-column rows (`< 150px` cards), tiny text (`< 11px`), broken images, and runtime errors.
- Updates `docs/design-canvas.md` and `.agents/skills/site-art-direction/references/section-remix.md`.

## For sites

Nothing. Sites pick up the updated review CLI and quality checks automatically when they sync Baseline standards.
