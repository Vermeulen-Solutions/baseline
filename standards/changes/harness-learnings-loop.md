---
bump: minor
platforms: [emdash, static]
areas: [tooling]
adoption: sync
visible: no
database: no
---

# Human-gated Learnings loop and active rule pruning in `design:review`

`npm run design:review` now includes a human-gated evaluation loop (`scripts/lib/review-learnings.mjs`, `propose-learning`, `suggest-learnings`, `learnings`, `apply-learning`, and `retire-rule`) surfaced inside Studio Shell's `Harness` tab. Agents can stage candidate learnings with mandatory rationale (`--why`) and evidence, while only the owner can click `Promote`, `One-off`, or `Reject` (or `Loosen` / `Retire` on active `Settled Treatments` and `Site Anti-Patterns`) before clicking `Send`; `apply-learning` refuses unapproved entries and enforces non-motif guardrails on `craft-instinct` proposals.

## For sites

Nothing beyond taking the updated `scripts/design-review.mjs`, `scripts/lib/review-*.mjs`, and `scripts/check-art-direction.mjs` files through `sync:baseline`. Existing review stores without `learnings` or `retirements` arrays load cleanly.
