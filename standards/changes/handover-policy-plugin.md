---
bump: minor
platforms: [emdash]
areas: [tooling, docs]
adoption: copy
visible: no
database: no
files: [src/plugins/handover-policy/index.ts, src/plugins/handover-policy/config.ts, src/plugins/handover-policy/policy.ts, src/plugins/handover-policy/runtime.ts, src/plugins/handover-policy/admin.tsx, src/plugins/handover-policy/styles.css, src/plugins/editor-ui/config.ts, src/plugins/editor-ui/section-map.ts, src/plugins/editor-ui/admin.tsx, src/plugins/editor-ui/styles.css, src/plugins/README.md, docs/editor-experience.md]
---

# Add handover-policy native plugin template and opt-in editor-ui Section Map panel

Adds the inactive native EmDash plugin template `src/plugins/handover-policy/` enforcing declarative post-handover governance through EmDash 1.8 hooks: per-collection and per-entry field locks (including `slug` pinning), block-level locks inside `blocks` arrays by `_type` or `_key` (delete, reorder, add and field-level locks), multi-editor `editedBy` verification, delete protection (`content:beforeDelete`), and an AI/MCP draft-only guard on both `content:beforePublish` and `content:beforeSchedule` (closing the scheduled-post loophole), paired with a container-responsive admin overview page and editor sidebar panel. Also extends `src/plugins/editor-ui/` with an opt-in `SECTION_MAP` `contentEditorPanels` sidebar panel for `blocks`-composed entries (empty by default so existing sites stay unchanged).

## For sites

Opt-in and EmDash-only: nothing changes on existing sites or static profiles. Sites that want post-handover field/block locks, MCP draft-only publishing or the `editor-ui` Section Map panel can copy the template files from `src/plugins/handover-policy/` and `src/plugins/editor-ui/`, configure their `config.ts` and register the plugin explicitly in `astro.config.mjs`.
