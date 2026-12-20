---
bump: minor
platforms: [emdash, static]
areas: [skills, tooling]
adoption: sync
visible: no
database: no
---

# Consolidate design skills, unbundle external critique package, and add layout/reflow probes

Removes the vendored `.agents/skills/impeccable/` package, its `.emdash/impeccable-source.json` receipt, and its sync script. The needed critique rubric, craft-floor checks, and scoped refinement verbs are now owned directly in Baseline under `.agents/skills/new-site-workflow/references/design-critique.md` and `.agents/skills/astro-site-design/references/refinement-passes.md` (with `docs/licenses/impeccable-Apache-2.0.txt` and `THIRD_PARTY_NOTICES.md` preserved).

Adds interruption testing, multi-element choreography, motion-removal hazards, and UI micro-detail guidance to `.agents/skills/astro-site-design/references/interaction-motion.md`; post-interaction layout-shift checks to `rollout-verification.md`; worst-case data hardening to `refinement-passes.md`; and copy editing tests to `.agents/skills/new-site-workflow/references/copy-voice.md`.

Extends `scripts/audit-ui.mjs` (and `scripts/lib/audit-ui-rules.mjs`) with enlarged-text checks for wrapped numbers (`large-text-number-split`), mid-word heading breaks (`large-text-word-break`), sticky bars covering active controls (`covered-action`), and exported pure helper `cropJumpDistance`. Extends `scripts/audit-composition.mjs` (and `scripts/lib/composition-rules.mjs`) with advisory opening checks (`hero-fold-cut`, `hero-opening-strip`, `hero-next-heading`, `hero-art-labels`). Adds optional `--require-critique` with `validateCritiqueReport` structural validation to `scripts/check-art-direction.mjs`. Fixes a missing `kb` import in `scripts/check-quality.mjs` (exported from `scripts/lib/quality-rules.mjs`) that crashed `check:quality` with `ReferenceError: kb is not defined`.

## For sites

EmDash sites run `npm run sync:site-skills -- --stage`, review, and `--apply`, and remove any leftover `.agents/skills/impeccable/` and `.emdash/impeccable-source.json` copies when ready. Static sites receive the updated references and audit scripts via `sync:baseline` (and copy the two new reference files when adopting them).
