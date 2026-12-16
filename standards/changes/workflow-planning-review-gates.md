---
bump: minor
platforms: [emdash, static]
areas: [skills, tooling, docs]
adoption: manual
visible: no
database: no
---

# Workflow planning, parallel delivery, debugging and PR review gates

Updated the workflow, planning, parallel-delivery, debugging and pull-request review references with scope/reversibility routing, pre-edit Agreement-to-Proof contracts (`A1..An` paired to `P1..Pn`), SHA-pinned four-state verification, operational worktree/collision-file isolation, hypothesis-driven bug diagnosis, a four-lens diff review and seven-point merge-readiness gate, technical spikes, and bounded feasibility spike / post-import canvas rules. Added standalone zero-dependency Node scripts (`scripts/check-merge-readiness.mjs` as `npm run check:pr`, `scripts/check-change-contract.mjs` as `npm run check:contracts`, and `scripts/check-branch-scope.mjs`) along with unit tests and updated `PRODUCT.example.md` and governance docs.

## For sites

Sync the updated workflow and art-direction skills (`npm run sync:site-skills` on EmDash or `npm run sync:baseline` on static sites). To use the new helper scripts locally, copy `scripts/check-merge-readiness.mjs`, `scripts/check-change-contract.mjs` and `scripts/check-branch-scope.mjs` via `npm run site:files -- --site <path> --files scripts/check-merge-readiness.mjs,scripts/check-change-contract.mjs,scripts/check-branch-scope.mjs --apply` and add `"check:pr": "node scripts/check-merge-readiness.mjs"` and `"check:contracts": "node scripts/check-change-contract.mjs"` to `package.json`.
