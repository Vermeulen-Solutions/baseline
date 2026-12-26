---
bump: minor
platforms: [emdash, static]
areas: [tooling]
adoption: sync
visible: no
database: no
---

# Surface brief confidence and `[guess]` assumptions in `design:review`'s Harness tab

`npm run design:review` now parses `PRODUCT.md` in `scripts/lib/review-context.mjs` to render a compact **Brief & Assumptions** card inside Studio Shell's `Harness` tab, surfacing unconfirmed `[guess]` items from `## Assumptions`, out-of-scope boundaries from `Capabilities and Constraints -> Deferred or excluded`, and claim confidence context from `## Evidence on Hand`, `## Positioning`, `## Decisions and open questions`, and `## Placeholders`. Owners can click `Confirm`, `Reject`, or `Undo` on each `[guess]` item directly beside the live preview (`POST /__review/assumptions/decision`, queued in the pre-`Send` manifest and persisted in `review-comments.json`), and agents apply human-decided outcomes deterministically to `PRODUCT.md` with `npm run design:review -- apply-assumption <id|--all>`.

## For sites

Nothing beyond taking the updated `scripts/design-review.mjs`, `scripts/lib/review-*.mjs`, `scripts/lib/review-shell.*`, and `docs/design-canvas.md` files through `sync:baseline`. Sites without `PRODUCT.md` or with older review stores without `assumptionDecisions` load cleanly.
