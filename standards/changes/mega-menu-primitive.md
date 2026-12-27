---
bump: minor
platforms: [emdash, static]
areas: [components, skills, docs]
adoption: copy
visible: no
database: no
files: [src/components/MegaMenu.astro, src/lib/mega-menu.ts, tests/mega-menu.test.mjs]
---

# Add opt-in accessible MegaMenu navigation primitive

Adds the opt-in `MegaMenu` primitive (`src/components/MegaMenu.astro` and `src/lib/mega-menu.ts`) implementing the WAI-ARIA Disclosure Navigation pattern with open named slots, localized labels, native `popover="auto"` panels on desktop, `<details name>` zero-JS and mobile disclosure fallback below `--breakpoint-md`, safe-triangle hover bridge with touch isolation, Escape/focus-leave dismissal, and View Transitions / BFCache teardown. Existing headers and routes are unaffected until a site imports `MegaMenu`.

## For sites

Opt-in: nothing changes on existing sites. Sites that want a multi-level header mega menu can adopt `src/components/MegaMenu.astro` and `src/lib/mega-menu.ts` via `npm run site:files -- --site <path> --apply --files src/components/MegaMenu.astro,src/lib/mega-menu.ts` and sync updated skills (`npm run sync:site-skills`).
