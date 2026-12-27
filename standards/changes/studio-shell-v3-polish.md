---
bump: patch
platforms: [emdash, static]
areas: [tooling]
adoption: sync
visible: no
database: no
---

# Polish Studio Shell v3 review feedback, Dual scaling, and variant UX

Studio Shell v3 (`npm run design:review`) now keeps persistent post-send and agent-progress status visible (`Sent · waiting for agent`, `Agent working (x/y)`, `Round complete`), renders agent replies alongside explicit `Draft` / `Sent` / `Working` lifecycle badges separated from note kind, and shows a collapsible "Resolved last round" changelog when review items resolve.

Variant `Keep` decisions now distinguish `insert` from `remix` promotions in both store metadata and the top status pill, `#insert-composer` adds an explicit anchor-section selector, `mode: "insert"` previews carry distinct labels, floating staging strips avoid colliding with each other or section headings, Dual mode scales responsively without crushing Desktop to 17% (including across `Dual -> 1440 -> Dual`), exiting `Tune` cleanly clears selection and hover overlays, `Mark Keep` preserves typed note text, `Edit text` syncs cleanly across `Full` and `Dual` modes, and `Long copy` keeps header brand wordmarks inside `<nav>` intact at `390px`.

## For sites

Sync the updated `scripts/design-review.mjs` and `scripts/lib/review-*` tooling with `npm run sync:baseline` (or re-run on the next standards update). No site routes, styles, or database schemas change.
