---
bump: minor
platforms: [emdash, static]
areas: [tooling, skills]
adoption: sync
visible: no
database: no
---

# Design harness evaluation, audit, and token contrast upgrades

Extends `scripts/audit-ui.mjs` with `--sweep` (continuous viewport-width overflow detection that skips intentional horizontal scroll containers), `--reduced-motion` (flagging CSS/WAAPI animations that keep running under `prefers-reduced-motion: reduce`), and `--noscript` (detecting blank or overflowing pages when JavaScript is disabled).

Updates `scripts/design-system.mjs` (`design:tokens`) to append OKLab lightness-only contrast fix suggestions to contrast failures and report advisory hue collisions when `--color-action` sits close to danger red or success green. Updates `scripts/audit-composition.mjs` (`audit:composition`) with rendered density profiling (`charsPerViewport`, `actionsPerViewport`, `medianGapPx`, `mediaShare`) and `structuralDivergence` checks across routes or concepts.

Updates `.agents/skills/new-site-workflow/references/impeccable-passes.md` to withhold automated audit outputs from Stage 5 Assessment A until after screenshot review, cross-check differences afterward (`machine-only`, `review-only`, `false-positive`), mark unobservable states `cannot evaluate`, and pass `Settled Treatments` as `must-not-flag`. Updates `.agents/skills/site-art-direction/references/design-iteration.md` with blind pairwise A/B comparison with position swap, structural divergence checks, 2-strike rule promotion, intent-to-token translation, and `audit:ui` `--sweep`, `--reduced-motion`, and `--noscript` passes, and updates `docs/commands.md`.

## For sites

Run your site's skill sync (`npm run sync:site-skills`, `npm run sync:emdash-skills`, or `npm run sync:baseline`) and `npm run site:files` to adopt the updated skills and audit scripts.
