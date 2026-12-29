---
bump: patch
platforms: [emdash]
areas: [tooling, content-model]
adoption: manual
visible: no
database: no
---

# Close handover-policy revision-restore bypass and add actor-level draft-only guards

Extended `evaluatePublishPolicy()` and the `content:beforePublish` / `content:beforeSchedule` hooks in `src/plugins/handover-policy/` to diff staged or restored entry data against the current live entry across all configured `lockedFields`, `editableFields` allowlists, and `blocks` lock rules (`lockDelete`, `lockReorder`, `allowAddBlocks`, `allowReorderAll`, `lockedFields`, and `editableFields`), blocking non-admin editors from overwriting protected fields or sections by restoring an older revision and publishing or scheduling it. Added `publish.draftOnlyActors` and `publish.draftOnlyUserIds` (matching user IDs or case-insensitive account emails) so automation accounts holding `EDITOR` or `ADMIN` tokens are blocked from publishing or scheduling across MCP, EmDash CLI, REST API, and admin UI alike.

## For sites

Sites using the `src/plugins/handover-policy/` plugin template should merge the updated `config.ts`, `policy.ts`, `runtime.ts`, and `admin.tsx` files, keep `CONTRIBUTOR` tokens for draft-only agents where possible, and add any elevated automation user IDs or emails to `POLICY.publish.draftOnlyActors` or `POLICY.publish.draftOnlyUserIds`.
