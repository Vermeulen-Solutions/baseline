---
bump: minor
platforms: [emdash, static]
areas: [tooling, skills]
adoption: sync
visible: no
database: no
---

# Add empty-heading and heading-skip checks to check:quality and expand Stage 5 pre-flight

Adds `empty-heading` and `heading-skip` checks (with exported `headingOutlineIssues` helper) to `scripts/check-quality.mjs` so unguarded empty headings and non-editorial skipped heading levels (such as `h1` to `h3`) are caught automatically alongside `multiple-h1` and `content-heading-skip`. Also extends the Stage 5 Interactive Pre-Flight checklist in `new-site-workflow/references/build-verify-launch.md` to verify filtered views hide outer grid/flex wrappers without ghost gaps and stacked mobile tables keep column labels readable and aligned with desktop `<thead>` headers.

## For sites

Run `npm run sync:baseline` (static) or `npm run sync:site-skills` / `npm run sync:emdash-skills` to update `check-quality.mjs` and the `new-site-workflow` skill reference.
