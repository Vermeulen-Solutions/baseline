---
bump: patch
platforms: [emdash, static]
areas: [skills, tooling]
adoption: sync
visible: yes
database: no
---

# Add delegated design plan template, three-proof visual-drift gate, and `/_styleguide` isolation matrix

- Added `.agents/skills/new-site-workflow/references/design-plan-template.md` for self-contained per-change design handoffs (`Written against`, `Evidence chain`, `Design decision`, `Reuse` with `Exemplar`, per-file `Change / Preserve / Verify`, `Scope: Inherit / Verify / Exclude`, `Validation`, `Stop conditions`, and `Design documentation`), registered in `profiles/manifests/shared.json` and linked from `decisions-and-release.md` and `start-and-build-out.md`.
- Added the read-only three-proof visual-drift gate (`Contract`, `Runtime`, `Correction`), falsification pass, and top-3 finding cap under `decisions-and-release.md` › `Visual-drift audits (three-proof gate)` with a pointer from `redesign-and-overhaul.md`. Automated `check:quality`, `audit:ui`, and `lint:templates` checks stay unchanged for accessibility, HTML integrity, and functional issues.
- Updated `src/components/dev/Styleguide.astro` and `src/dev/styleguide-fixtures.ts` to add a proportional palette strip built from existing tokens, render the real `.btn`, `.btn--secondary`, and `.btn--ghost` action roles (rest and `disabled`) across default light, `data-surface="dark"`, and `data-ground="specimen-ground"` grounds, and isolate `stacked` vs `horizontal` `<Card>` layout comparisons under identical copy, metadata, media, and action text (separating stress cards cleanly). Updated `component-quarantine.md`, `docs/styleguide-fixtures.md`, and `docs/skill-writing.md`.

## For sites

Run `sync:baseline` (and `sync:site-skills`) to pick up the new skill reference and dev-only `/_styleguide` matrix. Sites maintaining local visual regression goldens for `/_styleguide` should re-inspect `styleguide.png`, `controls.png`, `controls-focus.png`, and `sensitivity-control.png` after updating `Styleguide.astro`.
