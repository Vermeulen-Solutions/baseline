---
bump: minor
platforms: [emdash, static]
areas: [tooling]
adoption: manual
visible: no
database: no
---

# Reconcile brief adjectives against owner references, gate unconfirmed `[guess]` markers, and support non-motif owner craft instincts

`scripts/check-art-direction.mjs` now exports `validateBriefReconciliation` and `validateConfirmedPreferences`: Stage 4 (`--require-references`) requires a `### Brief vs. references` reconciliation block whenever `### Candidates` includes owner-supplied references, rejects unresolved `[guess]` markers inside `Resolution:` or any line of `## Art Direction Record`, and validates `### Brief vs. references` whenever the heading is present without breaking existing records that omit it. Art-direction and discovery skills (`site-art-direction`, `new-site-workflow`), `PRODUCT.example.md`, and `docs/project-context.md` document this reconciliation loop, `[guess]` tracking under `PRODUCT.md` (`## Assumptions`), and an optional non-motif owner craft instincts file (`~/.baseline/craft-instincts.md` or a linked path) that keeps reusable evaluation sensibilities separate from per-site visual worlds.

## For sites

Existing sites keep passing `check:art-direction` with no changes required. Sites adopting updated `scripts/check-art-direction.mjs` and skills via `sync:baseline` or `site:files` gain the `[guess]` guard and `### Brief vs. references` reconciliation check automatically on future directions; teams that want reusable cross-project review sensibilities can create `~/.baseline/craft-instincts.md` (strictly non-motif) and link it under `Operating Context` in `PRODUCT.md`.
