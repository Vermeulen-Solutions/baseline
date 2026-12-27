---
bump: minor
platforms: [emdash, static]
areas: [components, skills, docs]
adoption: copy
visible: no
database: no
files: [src/components/PopoverMenu.astro, src/lib/popover-menu.ts, tests/popover-menu.test.mjs]
---

# Add opt-in accessible PopoverMenu primitive

Adds the opt-in `PopoverMenu` primitive (`src/components/PopoverMenu.astro` and `src/lib/popover-menu.ts`) for compact anchored floating panels such as locale switchers, share menus, calendar downloads, and contextual actions. Built on the WAI-ARIA Disclosure Popover pattern with native `popover="auto"`, progressive CSS Anchor Positioning (`anchor-name`, `position-anchor`, `position-area`, `position-try-fallbacks`) paired with a viewport-clamped positioned fallback for narrow 390px/320px viewports and RTL, Escape/outside-click/focus-leave dismissal with trigger focus restoration, zero-JS `<details>` disclosure or `fallbackHref` direct-link fallback, and `AbortSignal` teardown across Astro View Transitions and BFCache restoration. Existing pages are unaffected until a site imports `PopoverMenu`.

## For sites

Opt-in: nothing changes on existing sites. Sites that want an accessible anchored popover panel can adopt `src/components/PopoverMenu.astro` and `src/lib/popover-menu.ts` via `npm run site:files -- --site <path> --apply --files src/components/PopoverMenu.astro,src/lib/popover-menu.ts` and sync updated skills (`npm run sync:site-skills`).
