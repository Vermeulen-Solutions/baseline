---
bump: none
platforms: [emdash, static]
areas: [docs]
adoption: none
visible: no
database: no
---

# Add composed, handoff, and minimal-load skill evals (`evals/composed/`)

Adds 15 maintainer-only composed and minimal-load skill evaluation cases under `evals/composed/` covering minimal-load restraint (`site-copy`, local spacing tweaks, domain cutovers without provider churn), cross-skill handoffs, Stage 5 non-linear backtracks to Stages 3 and 4, `Reuse or cut first` scope pushback, `static` and `static-sveltia` vs. `emdash` profile boundaries, and example-guided art-direction and brief-reconciliation judgment. Extends `tests/skill-evals.test.mjs` to validate `evals/composed/` frontmatter, skill and `examples/` references, disjoint `load`/`do_not_load` sets, verbatim `Source:` citations, and relative links, and cross-links the suite in `docs/skill-writing.md`, `docs/workflow-replay.md`, and `evals/skills/README.md`.

## For sites

Maintainer evaluation suite and documentation only; no runtime, skill, or site-sync changes.
