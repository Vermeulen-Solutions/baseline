---
bump: minor
platforms: [emdash, static]
areas: [styles, components, tooling, skills, docs]
adoption: sync
visible: no
database: no
---

# Progressive-enhancement behaviours, choreography tokens, font preload checks, and project index

Adds `src/lib/behaviours.ts` (`mountBehaviours` and `registerBehaviours` with `AbortSignal`, View Transition swap and BFCache cleanup), a copy-ready motion and effects mechanics reference (`astro-site-design/references/motion-effects-toolbox.md`), `--duration-entrance` (`550ms`) and `--duration-dramatic` (`850ms`) choreography tokens, `scrollbar-gutter: stable` and Tailwind v4 `@source not` exclusions in `src/styles/global.css`, `criticalFonts` preloading on `SiteShell.astro` paired with basename collision and layout preload cross-checks in `font-preflight.mjs`, `npm run baseline:index` (`inspect-project.mjs --write-index`), and `npm run db:seed:safe` for non-destructive EmDash database seeding.

## For sites

Run your shared-file and skill sync (`sync:baseline` on static sites, `sync:site-skills` / `site:files` on EmDash sites) to receive the updated tokens, `SiteShell.astro`, `src/lib/behaviours.ts`, inspection/font-preflight scripts, and skill references.
