---
bump: minor
platforms: [emdash, static]
areas: [tooling, styles]
adoption: copy
files: [scripts/audit-ui.mjs, scripts/css-contracts.mjs, scripts/design-system.mjs, src/styles/global.css, tests/audit-ui.test.mjs, tests/css-contracts.test.mjs, tests/token-contract.test.mjs, docs/commands.md]
visible: no
database: no
---

# Add rendered UI audit checks, CSS guardrails, APCA/border token math, and glass accessibility fallbacks

`npm run audit:ui` now flags uncompiled arbitrary Tailwind classes (`dead-arbitrary-class`), mixed header navigation link weights (`nav-weight-mismatch`), misaligned single-line flex controls or banners (`control-misaligned`), and collapsed containers that still leave descendants in the tab order (`collapsed-focus-leak`). `npm run check:css` adds advisory guardrails for stacked opacity on muted text (`double-dimming`), unrecovered outline removal (`unguarded-outline-none`), body text on solid action fills (`polarity-mismatch`), and nested bordered cards (`nested-card-border`), while `npm run design:tokens` reports APCA `Lc` values alongside WCAG ratios, enforces dark-surface luminance ordering, and checks explicit control borders against WCAG 1.4.11 (`>= 3.0:1`). `src/styles/global.css` adds opaque `@media (prefers-reduced-transparency: reduce), (prefers-contrast: more)` and `@media (forced-colors: active)` fallbacks for `.surface-glass` and `:where([data-sticky-header][data-scrolled])`.

## For sites

- Run `npm run site:files -- --site <path>` to adopt the updated `scripts/audit-ui.mjs`, `scripts/css-contracts.mjs`, `scripts/design-system.mjs`, and shared test suites.
- Existing sites that customize `src/styles/global.css` and use `.surface-glass` or `[data-sticky-header][data-scrolled]` should add opaque `@media (prefers-reduced-transparency: reduce), (prefers-contrast: more)` and `@media (forced-colors: active)` rules inside `@layer components` so glass surfaces remain readable when translucency is reduced or forced colors are active.
