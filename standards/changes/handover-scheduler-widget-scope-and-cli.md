---
bump: patch
platforms: [emdash, static]
areas: [tooling, docs]
adoption: sync
visible: no
database: no
---

# Close post-schedule handover-policy restore bypass, scope lock widgets per entry, and widen CMS CLI loopback failover

Hardened `src/plugins/handover-policy/` so `content:beforeSchedule` records approved schedule snapshots in `ctx.kv` and `content:beforePublish` verifies `scheduler` sweeps against post-schedule `revisions/:id/restore` mutations and draft-only saves, scoped `locked-text` / `locked-choice` / `read-only` widgets to the active entry (`slugs` / `ids` and `lockOnCreate: false` on new entries), preserved per-rule `minRole` thresholds when merging multi-rule `blocks` policies during `HandoverLockPanel` draft revert, widened `cms-admin-metadata.mjs` and `cms-roundtrip.mjs` loopback failover across unavailable address-family error codes (`EADDRNOTAVAIL`, `EAFNOSUPPORT`, `ENETUNREACH`, `EHOSTUNREACH`, `ENOTFOUND`), and aligned remaining handover-policy and Studio Shell summaries across `docs/`.

## For sites

Sites that copied `src/plugins/handover-policy/` should sync `policy.ts`, `runtime.ts`, and `admin.tsx` to enforce scheduled revision-restore checks and entry-scoped lock widgets; run `npm run sync:site-skills` (or `npm run sync:baseline` on static sites) after the next standards release for the updated documentation and CMS CLI helpers.
