---
bump: none
platforms: [emdash, static]
areas: [skills, docs]
adoption: none
visible: no
database: no
---

# Tighten docs and skill guidance for research, motion, accessibility, and mockup review

- Documented the public Apple iTunes Search API lookup recipe for cross-sector app screenshot research in `site-art-direction/references/interaction-research.md`, preserving returned URL extensions.
- Added the URL-mode three-proof reconstruction gate (*Observation + Basis + Consequence*) and `DESIGN.md` `git diff` preservation/pruning check in `site-art-direction/references/external-prompt-adaptation.md` and `docs/project-context.md`.
- Tightened `astro-site-design/references/interaction-motion.md` performance diagnosis with FLIP read/write batching, explicit `rAF` stop conditions + `AbortSignal` cleanup, `IntersectionObserver` off-screen pausing, one-time `blur() <= 8px`, and `will-change` cleanup.
- Added concise guidance bullets covering device-frame legibility (`capability-routing.md`), accessibility edge cases (`accessibility.md`), `100dvh` and `safe-area-inset-*` (`responsive-architecture.md`), paginated self-canonical URLs (`docs/site-working-rules.md`), multi-form token sweeps (`token-handoff.md`), rewrite-on-undo `Settled Treatments` and iframe overscroll/portal-transform notes (`design-iteration.md`), one-retry search cap and anti-clobber output naming (`world-building.md`), six-step mockup diff order (`visual-mockup-workflow.md`), and a lean reference-loading guideline (`site-art-direction/SKILL.md`).

## For sites

Documentation and skill guidance only; no code, runtime, or schema change.
