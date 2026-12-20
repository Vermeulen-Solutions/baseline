---
bump: minor
platforms: [emdash, static]
areas: [skills, tooling]
adoption: sync
visible: no
database: no
---

# Consolidate design skills, unbundle external critique package, and add layout/reflow probes

Removes the vendored `.agents/skills/impeccable/` package, its `.emdash/impeccable-source.json` receipt, and its sync script. The needed critique rubric, craft-floor checks, surface modes (`Persuade / Experience`, `Operate`, `Read`), data/action color discipline, empty-state copy rule, and scoped refinement verbs are now owned directly in Baseline under `.agents/skills/new-site-workflow/references/design-critique.md` and `.agents/skills/astro-site-design/references/refinement-passes.md` (with `docs/licenses/impeccable-Apache-2.0.txt` and `THIRD_PARTY_NOTICES.md` preserved).

Adds `npm run design:layout` (`scripts/design-layout.mjs`, `scripts/lib/layout-grammars/`), an abstract paired desktop and phone CSS `grid-template-areas` blueprint and non-repeating section-sequence selector with `--avoid` history exclusion and dashboard workspace/operations frames.

Adds `npm run design:craft` (`scripts/design-craft.mjs`, `scripts/lib/craft/`), five offline procedural craft generators: `sign` (four-cut geometric SVG wordmarks with container-width fallback notes), `gradient` (anti-banding WebP/PNG gradients with safe text area contrast), `ink` (two-ink halftone overprint separation), `layout` (eight-panel desktop and phone placement study protecting `--keep` boxes), and `aperture` (studio subject cutout marked with `data-craft-cut="true"` and bottle turn). All emitted CSS is wrapped in `@layer components`. `sign` and `gradient` run in pure Node; `ink`, `layout`, and `aperture` run inside an offline Playwright canvas lab with magic-byte validation. Preserves `docs/licenses/design-craft-MIT.txt`.

Hardens `audit:ui` (skips intentional alpha-masked cutouts on `image-clipped`), `audit:composition` (fixes `split-hero` detection around masked cutouts over background artwork, extends `hero-fold-cut` to sliced table/list rows, adds `hero-scrim-heavy`, `caption-leading-dot`, and 4-section `even-rhythm`), `check:art-direction -- --require-critique` (rejects `DEGRADED: single-context` unless `--allow-degraded` is passed and forbids single-context self-certification as `Excellent`), `design:world` (`faces --help`), and `express-track.md` (adds the first-screen duel, brand favicon/icons reminder, and lazy-image scroll rule).

Adds interruption testing, multi-element choreography, motion-removal hazards, and UI micro-detail guidance to `.agents/skills/astro-site-design/references/interaction-motion.md`; post-interaction layout-shift checks to `rollout-verification.md`; worst-case data hardening to `refinement-passes.md`; and copy editing tests to `.agents/skills/new-site-workflow/references/copy-voice.md`.

Extends `scripts/audit-ui.mjs` (and `scripts/lib/audit-ui-rules.mjs`) with enlarged-text checks for wrapped numbers (`large-text-number-split`), mid-word heading breaks (`large-text-word-break`), sticky bars covering active controls (`covered-action`), and exported pure helper `cropJumpDistance`. Extends `scripts/audit-composition.mjs` (and `scripts/lib/composition-rules.mjs`) with advisory opening checks (`hero-fold-cut`, `hero-opening-strip`, `hero-next-heading`, `hero-art-labels`). Adds optional `--require-critique` with `validateCritiqueReport` structural validation to `scripts/check-art-direction.mjs`. Fixes a missing `kb` import in `scripts/check-quality.mjs` (exported from `scripts/lib/quality-rules.mjs`) that crashed `check:quality` with `ReferenceError: kb is not defined`.

## For sites

EmDash sites run `npm run sync:site-skills -- --stage`, review, and `--apply`, and remove any leftover `.agents/skills/impeccable/` and `.emdash/impeccable-source.json` copies when ready. Static sites receive the updated references and audit scripts via `sync:baseline` (and copy the two new reference files when adopting them).
