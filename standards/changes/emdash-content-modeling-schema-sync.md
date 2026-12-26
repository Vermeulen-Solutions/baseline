---
bump: patch
platforms: [emdash]
areas: [skills]
adoption: sync
visible: no
database: no
---

# Sync `emdash-content-modeling` schema and query guidance with EmDash 1.8.0

Replaces invalid `rich_text` field-type references in `emdash-content-modeling` with EmDash's real `portableText` type and fixes drift discovered against the installed `emdash` 1.8.0 declarations and runtime: `select`/`repeater`/`blocks` validation placement (`validation.options`, `validation.subFields`, `validation.allowedTypes`), opt-in `references` hydration on `entry.references.<field>.entries` (not `entry.data.<field>`), repeater sub-field properties (`validation.allowedMimeTypes`, `darkVariant`), ISO 8601 UTC timestamps in migration SQL, and updated EmDash 1.8.0 `url`, MCP `schema_create_field`, and `emdash types` behavior. Adds unit regression coverage checking `emdash-content-modeling` against `emdash`'s `FIELD_TYPE_TO_COLUMN` and `validateSeed()`.

## For sites

Run `npm run sync:site-skills` to refresh `.agents/skills/emdash-content-modeling/` on existing EmDash sites; no database or route changes are required.
