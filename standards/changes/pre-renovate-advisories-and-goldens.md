---
bump: patch
platforms: [emdash, static]
areas: [styles, tooling]
adoption: sync
visible: no
database: no
---

# Clear CSS/i18n advisories, guard skipped transitions, and add workflow skill evals

Clears the four newly introduced CSS guardrail advisories (`cursor: grabbing` on `editorial-order` drag items/handles and `transform-origin: center` on `:where(dialog)` and `:where(dialog[open])`), marks the three intentional UTC date lines in `src/lib/form-recovery.ts` and `src/lib/sitemap.ts` with `i18n-format-exempt` comments, fixes `src/lib/page-transition-script.ts` to measure cross-document reveal budget from the navigation timing entry (`responseStart - startTime`) and absorb `skipTransition()` promise rejections on `ready`, `finished`, and `updateCallbackDone`, uses `behavior: 'instant'` in `tests/visual/helpers.mjs` `settlePage` scrolling, and adds turn-1 eval criteria for the three-proof visual-drift gate and single-variable `/_styleguide` isolation.

## For sites

Nothing required; `sync:baseline` delivers the updated stylesheet, plugin stylesheet, and transition script.
