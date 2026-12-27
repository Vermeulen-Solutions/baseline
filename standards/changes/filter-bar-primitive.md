---
bump: minor
platforms: [emdash, static]
areas: [components, skills, docs]
adoption: copy
visible: no
database: no
files: [src/components/FilterBar.astro, src/lib/filter-bar.ts, tests/filter-bar.test.mjs]
---

# Add opt-in accessible FilterBar primitive

Adds the opt-in `FilterBar` primitive (`src/components/FilterBar.astro` and `src/lib/filter-bar.ts`) for progressive collection filtering and sorting on directories, archives, schedules, and catalogues. Provides zero-JS baselines via `<form method="get">` (`mode="form"`) or real `<a href>` facet links (`mode="links"`), progressively enhanced with URL query synchronization preserving unrelated parameters and browser Back/Forward (`popstate`) history, `aria-pressed` / `aria-current` state, single- and multi-facet filtering, locale- and type-aware sorting, live result-count announcements through `Announcer` (with an internal polite live-region fallback), explicit empty state and reset control with keyboard focus restoration, RTL-aware logical CSS, and `AbortSignal` teardown across Astro View Transitions and BFCache restoration. Existing pages are unaffected until a site imports `FilterBar`.

## For sites

Opt-in: nothing changes on existing sites. Sites that want a progressive collection filter and sort bar can adopt `src/components/FilterBar.astro` and `src/lib/filter-bar.ts` via `npm run site:files -- --site <path> --apply --files src/components/FilterBar.astro,src/lib/filter-bar.ts` and sync updated skills (`npm run sync:site-skills`).
