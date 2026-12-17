---
bump: patch
platforms: [emdash, static]
areas: [tooling, skills]
adoption: manual
visible: no
database: no
---

# Hint resolved comments in design:review list, fit narrow shell previews, and serve compare HTML

Updates `scripts/design-review.mjs` so `formatText` prints the count of resolved or dismissed comments with a `--all` hint instead of an ambiguous empty message when no open comments remain, and updates `renderReviewShell` to scale wide iframe previews (`1440px`) proportionally to fit narrow host windows without horizontal clipping while compensating resize-handle drags for the active scale.

Updates `scripts/capture-sections.mjs` with `--serve [<file.html>]` (`--port`, `--strict-port`) and exported `createComparisonServer` to serve `compare.html` and its relative crop images over loopback HTTP with `Host`, HTTP method, and path-traversal guards. Updates `.agents/skills/baseline-review-loop/` to document seed script syncing, audit `--base`/`--routes` flags, Replay reload semantics, Playwright `console.warn` verification, and `--serve` usage for viewing `compare.html`.

## For sites

Run `npm run sync:baseline` to update `scripts/design-review.mjs` and `scripts/capture-sections.mjs`.
