---
bump: minor
platforms: [emdash, static]
areas: [components, skills, docs]
adoption: copy
visible: no
database: no
files: [src/components/Pagination.astro, src/lib/pagination.ts, src/components/Breadcrumbs.astro, src/lib/breadcrumbs.ts, tests/wayfinding.test.mjs]
---

# Add zero-JS Pagination and Breadcrumbs primitives and Tier 3 widget routing boundary

Adds the opt-in zero-JS `Pagination` (`src/components/Pagination.astro`, `src/lib/pagination.ts`) and `Breadcrumbs` (`src/components/Breadcrumbs.astro`, `src/lib/breadcrumbs.ts`) wayfinding primitives, and documents the Tier 3 out-of-scope boundary for complex ARIA state machines in `.agents/skills/site-art-direction/references/capability-routing.md`. `Pagination` ships semantic `<nav aria-label>` + `<ol role="list">` markup with `aria-current="page"`, `rel="prev"`/`rel="next"`, non-linked disabled boundary controls, windowed ellipses (`siblingCount`/`boundaryCount`), localized labels, RTL-aware chevrons, and zero-specificity `:where()` styles in `@layer components`. `Breadcrumbs` ships semantic `<nav aria-label>` + `<ol role="list">` markup with `aria-current="page"` on the current/final item (plain text by default), `aria-hidden="true"` separators, opt-in XSS-safe `BreadcrumbList` JSON-LD aligned with `src/lib/structured-data.ts`, localized labels, and RTL-aware styles. Existing pages are unaffected until a site imports either component.

## For sites

Opt-in: nothing changes on existing sites. Sites that want accessible zero-JS pagination or breadcrumb trails can adopt the files via `npm run site:files -- --site <path> --apply --files src/components/Pagination.astro,src/lib/pagination.ts,src/components/Breadcrumbs.astro,src/lib/breadcrumbs.ts` and sync updated skills (`npm run sync:site-skills`).
