---
bump: patch
platforms: [emdash, static]
areas: [tooling, components]
adoption: sync
visible: yes
database: no
---

# Tighten rendered audit recall, impression release choreography, bilingual static metadata, and E2E test determinism

Hardened `setup:impression` (`PinnedScene` scroll-driven stage-title release fade preventing sticky-header slicing during unpinning, plus post-registrar reduced-motion tween/ScrollTrigger settling in `motion.ts`), added per-page `language` and `lang` overrides to `PageMetadata` (`profiles/static/project/src/lib/metadata.ts`) for multilingual static routes, aligned `capture-sections` with lazy/LRU-hibernated WebGL `<ShaderSurface>` rehydration in view while adding `<button>`/`<summary>` text-clipping and `.bleed` child-overflow recall, tightened `audit:ui` (`textFitCheck` self-clipped non-ellipsis controls, `collapsedPanelFocusData` `opacity: 0; pointer-events: none` focus traps, `contrastCheck` `<canvas>`/media underlays, and `motion-prep` + Lenis scroll sync), hardened `check:quality` (`resolveFirstViewportHidden` `motion-prep` race guard, Lenis `scrollThrough` sync, and `copyTells` enumerated `#1` label handling), and replaced blind sleeps and asynchronous `kill()` teardown races across the Design Canvas E2E test suite with deterministic readiness predicates.

## For sites

Run `npm run sync:site-skills` (EmDash) or `npm run sync:baseline` (static), and re-run `npx node scripts/setup-impression.mjs --css-scene --apply` if your site uses the generated `PinnedScene.astro` or `src/lib/motion.ts`; multilingual static sites can now pass `language="fr"` (or `lang="fr"`) directly to `<Base>`.
