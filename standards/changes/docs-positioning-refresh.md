---
bump: none
platforms: [emdash, static]
areas: [docs, skills]
adoption: none
visible: no
database: no
---

# Refresh root positioning, Studio Shell v3 docs, primitive catalogs, and cross-links

Updates root positioning (`package.json`, `README.md`, `AGENTS.md`, `CONTRIBUTING.md`, `THIRD_PARTY_NOTICES.md`, `PRODUCT.example.md`), documents all shipped Studio Shell v3 features in `docs/design-canvas.md` and linked guides, aligns primitive and skill inventories (`docs/reusable-public-patterns.md`, `docs/site-working-rules.md`, `docs/styleguide-fixtures.md`, `.agents/skills/site-art-direction/references/capability-routing.md`), adds missing cross-links for the bounded site section kit, handover policy, agency pattern packs, and non-WordPress migrations, records `src/plugins/handover-policy/runtime.ts` in `docs/emdash-overlap.md`, and removes literal em-dashes across touched guides.

## For sites

Documentation and reference alignment only; no runtime, schema, or site-sync changes are required. Existing sites receive the updated `capability-routing.md` primitive list during normal skill synchronization.
