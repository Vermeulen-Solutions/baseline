---
bump: minor
platforms: [emdash, static]
areas: [tooling, skills]
adoption: copy
files: [scripts/design-review.mjs, scripts/lib/review-overlay.js, tests/design-review.test.mjs, .agents/skills/site-art-direction/references/design-iteration.md, docs/commands.md]
visible: no
database: no
---

# Upgrade design:review with inline copy diffs, quick tags, send verdict, shell replay, auto-port fallback, and SSE sync

`npm run design:review` now supports inline copy editing (`Edit text` mode saving structured `before -> after` `copyChanges`), one-click quick-tag chips that work with or without prose notes, optional mark (`0-10`) and overall direction (`on_track`, `refine`, `rethink`) stored on `POST /__review/send`, a shell **Replay** control for re-running entrance motion, automatic next-port fallback (opt out via `--strict-port`), and `/__review/events` SSE live synchronization that also avoids opening duplicate browser tabs on `--open`. `site-art-direction` now instructs agents to treat a `rethink` direction signal as a hard pivot to orthogonal concepts rather than incremental layout polishing.

## For sites

- Run `npm run site:files -- --site <path>` to adopt the updated `scripts/design-review.mjs`, `scripts/lib/review-overlay.js`, and `tests/design-review.test.mjs`.
- Run `npm run sync:site-skills -- --stage` (or `npm run sync:baseline` on generated static sites) to adopt the updated `.agents/skills/site-art-direction/references/design-iteration.md` guidance.
