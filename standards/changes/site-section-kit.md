---
bump: minor
platforms: [emdash, static]
areas: [components, tooling, docs, skills]
adoption: copy
visible: no
database: no
files: [src/components/SectionBlock.astro, src/lib/section-blocks.ts, scripts/design-system.mjs, scripts/lib/design-system-color.mjs, docs/site-section-kit.md]
---

# Add bounded site section kit, seed-to-CSS ground parity, and curated brand palette auditing

Adds the opt-in bounded section wrapper `src/components/SectionBlock.astro` and pure helper module `src/lib/section-blocks.ts` (shared across EmDash and static profiles with zero CMS runtime imports): bounded normalization of `ground`, `spacing`, `variant`, and `width` onto Baseline's existing `<Section>`, `<Container>`, `data-ground`, `data-surface`, `data-pause`, `data-join="tight"`, and `data-block-variant` contracts while stripping raw inline styles; six opt-in EmDash 1.8 `blocks` schema builders (`editorial_band`, `collection_list`, `testimonials_proof`, `faq_disclosure`, `pricing_comparison`, `cta_band`); and plain-language `editor-ui` (`CHOICES`, `SECTION_MAP`) and `handover-policy` lock integration helpers. Also extends `scripts/design-system.mjs` and `scripts/lib/design-system-color.mjs` with seed-to-CSS `[data-ground]` parity auditing (`auditSeedGroundParity`, `--seed`, `seedGroundParity` in `--json`) and automatic WCAG AA contrast auditing for site-declared `html[data-palette="<name>"]` / `[data-palette="<name>"]` curated brand palettes (`palettes` in `--json`).

## For sites

Opt-in and backwards-compatible: nothing changes on existing sites or the neutral starter seed. Sites adopting editor-assembled sections or curated brand palettes can copy `src/components/SectionBlock.astro`, `src/lib/section-blocks.ts`, `scripts/design-system.mjs`, and `scripts/lib/design-system-color.mjs` via `npm run site:files -- --site <path> --apply`, sync updated skills (`npm run sync:site-skills`), and follow `docs/site-section-kit.md`.
