---
bump: patch
platforms: [emdash, static]
areas: [skills, tooling]
adoption: sync
visible: no
database: no
---

# Add on-demand Good-vs-Bad contrast examples for high-judgment skill calls

Adds concise, on-demand `examples/` contrast files across four skills so builder models see concrete Good-vs-Bad pairs without bloating `SKILL.md` or restating prose rules:

- `.agents/skills/site-art-direction/examples/art-direction-contrast.md` (Art Direction Record, `Easy` -> `Ours` decisions, and Signature Moments).
- `.agents/skills/new-site-workflow/examples/planning-and-scope-contrast.md` (page briefs, section arguments, and `Reuse or cut first` scope pushback).
- `.agents/skills/astro-site-design/examples/composition-and-copy-contrast.md` (earned vs. unearned kickers, content-as-object vs. generic card grids, and interface microcopy before/after).
- `.agents/skills/emdash-content-modeling/examples/schema-modeling-contrast.md` (D1 50-column budget, row-per-locale, non-translatable facts, composable blocks vs. block sprawl, and live-field safety; EmDash-only).

Extends `scripts/check-skill-wording.mjs` (`check:skills` and `--budget`) to scan and line-budget `.agents/skills/<skill>/examples/`, registers the three cross-profile examples in `profiles/manifests/shared.json`, and updates `scripts/sync-baseline.mjs` to discover newly linked `examples/` files during static site sync.

## For sites

Arrives with the next skill and tooling sync (`sync:site-skills` on EmDash sites or `sync:baseline` on static sites). No template, runtime, or database change is required.
