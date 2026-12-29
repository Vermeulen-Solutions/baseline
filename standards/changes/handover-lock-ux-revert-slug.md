---
bump: patch
platforms: [emdash]
areas: [tooling, docs]
adoption: manual
visible: no
database: no
---

# Add lock-aware admin field widgets, selective one-click draft revert, and revision-restore help note

Exported role-gated field widgets (`locked-text`, `locked-choice`, and `read-only`) from `src/plugins/handover-policy/admin.tsx` (registered in `runtime.ts`) so non-admin editors see locked fields as non-editable controls with an inline lock badge and explanation while `ADMIN` accounts keep full editing controls. Upgraded `HandoverLockPanel` and `inspectDraftLocks()` (`policy.ts`) to compare `editorDraft.get()` (including `slug` and `blocks`) against the saved entry baseline in real time, warning immediately when a locked field, block, or URL slug is modified and providing a one-click **Revert locked changes** button via `editorDraft.patch()` that preserves valid copy and media edits. Updated `HELP` in `src/plugins/editor-ui/config.ts` to explain how restoring older revisions interacts with locked fields and protected layout sections.

## For sites

Sites using `src/plugins/handover-policy/` or `src/plugins/editor-ui/` should merge the updated template files and optionally assign `site-handover-policy:locked-text`, `site-handover-policy:locked-choice`, or `site-handover-policy:read-only` to locked top-level fields via `seed/seed.json` and `npm run cms:admin-metadata`.
