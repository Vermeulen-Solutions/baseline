---
bump: patch
platforms: [emdash, static]
areas: [tooling, components, styles, skills, docs]
adoption: copy
files: [scripts/audit-composition.mjs, scripts/lib/design-system-color.mjs, src/components/AmbientVideo.astro, src/lib/behaviours.ts, src/plugins/handover-policy/admin.tsx, src/plugins/handover-policy/policy.ts, src/plugins/handover-policy/runtime.ts, src/styles/global.css, .agents/skills/astro-site-design/references/impression-motion.md, .agents/skills/astro-site-design/references/refinement-passes.md, .agents/skills/astro-site-design/references/shipped-primitives.md, .agents/skills/site-art-direction/references/capability-routing.md]
visible: no
database: no
---

# Harden reversible reduced motion, root ground cascades, composition audits, and handover scheduling

- `src/lib/behaviours.ts` and `src/components/AmbientVideo.astro` now respond reversibly to both OS `prefers-reduced-motion` changes and Studio Shell `baseline:reduced-motion` / `html[data-baseline-reduced-motion="true"]`, cleanly unmounting and remounting behaviour handlers and hiding the ambient video/toggle when reduced motion is active.
- `src/styles/global.css` and `scripts/lib/design-system-color.mjs` align `<html data-ground="...">` and nested `[data-ground]` / `[data-palette]` cascades with `design:tokens` WCAG auditing: `:root[data-ground]` maps `--color-page`, recomputes `--color-action-subtle` and Eventual primary hooks on `body:not([data-ground]):not([data-palette])` without custom-property cycles, stops leaking root `--_html-ground-action` into nested grounds, and detects `html[data-ground=...]` / `:root[data-ground=...]` blocks in `groundScopes()`.
- `scripts/audit-composition.mjs` adds viewport-sized `position: fixed` stage collision sweeps (`allowFixedStage`) for `Motion Tier: custom` 2.5D worlds, syncs `window.smoothScroll.scrollTo` and `ScrollTrigger.update` during `sceneHold()`, waits for `html.motion-prep` to clear in laptop and phone passes, and allows reduced-motion listeners to settle before sampling.
- `src/plugins/handover-policy/` enforces `policy.publish.minPublishRole` against post-schedule edits at scheduler publish time, fails closed when `ctx.users.get()` errors during post-schedule saves, merges partial post-schedule saves onto the approval snapshot rather than live data, removes render-body listener notifications in `HandoverLockPanel`, and keys fetched entry slugs by `collection:entryId`.
- Updated stale references in `docs/` and `.agents/skills/` and widened tight parallel test budgets in `tests/html-integrity.test.mjs`.

## For sites

Refresh Baseline-owned scripts, styles, and libraries with `npm run site:files -- --site <path> --apply` (or `npm run sync:baseline` on static sites). EmDash sites using the optional `src/plugins/handover-policy/` template can copy the updated `admin.tsx`, `policy.ts`, and `runtime.ts` files.
