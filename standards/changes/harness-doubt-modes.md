---
bump: minor
platforms: [emdash, static]
areas: [tooling]
adoption: sync
visible: no
database: no
---

# Reviewer `DOUBT` pins, imported floor findings, and `explore`/`harden` modes in `design:review`

`npm run design:review` now supports first-class reviewer doubts (`kind: "doubt"`, `raise-doubt` CLI, `POST /__review/comments/:id/answer`, `?` canvas pins, and a `Needs your call` section in `Notes`) so independent reviewers route objective floor failures back to the builder while escalating genuine trade-offs directly to the owner on the live canvas. It also adds `import-findings` (`GET /__review/diagnostics`) to surface `audit:ui` / `audit:composition` / `audit:motion` / `check:quality` JSON reports inside `Checks`, `--mode explore|harden` (defaulting to `explore` under `audit/visual-concepts/` and `harden` on live routes), and explicit temporary rule-loosening guidance when `direction: rethink` is sent.

## For sites

Nothing beyond taking the updated `scripts/design-review.mjs` and `scripts/lib/review-*.mjs` files through `sync:baseline`.
