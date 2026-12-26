# EmDash content modeling contrast examples

Concrete Good-vs-Bad schema pairs for `emdash-content-modeling`. Canonical rules and brownfield migration steps live in [SKILL.md](../SKILL.md), [references/versioned-blocks.md](../references/versioned-blocks.md), and [references/schema-evolution-checklist.md](../references/schema-evolution-checklist.md).

---

## 1. Normalized collections vs. bloated flat tables (D1 50-column budget)

Every EmDash collection table must stay inside Cloudflare D1's 50-physical-column preflight budget (including system columns). Flattening shared entities into numbered columns blows past the budget and forces editors to retype the same address or person on every row.

### Bad: monolithic table with repeated entity columns (breaks normalization and column budget)

```json
{
  "slug": "workshops",
  "fields": [
    { "slug": "title", "type": "text" },
    { "slug": "teacher_1_name", "type": "text" },
    { "slug": "teacher_1_bio", "type": "text" },
    { "slug": "teacher_1_photo", "type": "image" },
    { "slug": "teacher_2_name", "type": "text" },
    { "slug": "venue_name", "type": "text" },
    { "slug": "venue_address", "type": "text" },
    { "slug": "venue_map_url", "type": "url" },
    { "slug": "session_1_day", "type": "text" },
    { "slug": "session_1_time", "type": "text" },
    { "slug": "session_2_day", "type": "text" },
    { "slug": "session_2_time", "type": "text" }
  ]
}
```

### Good: compact first-class collections linked by native references

- **`workshops`** (8 fields): `title` (`string`), `summary` (`text`), `body` (`portableText`), `category` (`select`), `fee_chf` (`number`, `translatable: false`), `photo` (`image`, `translatable: false`), `instructors` (`reference` -> `people`, `translatable: false`), `venue` (`reference` -> `venues`, `translatable: false`).
- **`people`** (5 fields): `name` (`string`), `role` (`string`), `bio` (`text`), `photo` (`image`, `translatable: false`), `email` (`string`, `translatable: false`).
- **`venues`** (5 fields): `name` (`string`), `address` (`text`, `translatable: false`), `map_url` (`url`, `translatable: false`), `access_notes` (`text`), `photo` (`image`, `translatable: false`).
- **`sessions`** (6 fields): `workshop` (`reference` -> `workshops`), `weekday` (`select`), `start_time` (`string`), `end_time` (`string`), `capacity` (`integer`), `starts_on` (`datetime`) — all fact fields `translatable: false`.

All field slugs use snake_case (`/^[a-z][a-z0-9_]*$/`). When loading a detail entry, scope `references` to the relations that template renders, and destructure `{ entry }` / `{ entries }` from EmDash's query result:

```ts
// Good: listing query destructures { entries }; detail query scopes references
const { entries: workshops } = await getEmDashCollection('workshops', { locale });
const { entry: workshop } = await getEmDashEntry('workshops', slug, {
  locale,
  references: { instructors: { limit: 10 }, venue: { limit: 1 } },
});
```

---

## 2. Native row-per-locale vs. language-suffixed columns

### Bad: locale-suffixed columns and snake_case group lookup

```json
{
  "fields": [
    { "slug": "title_fr", "type": "text" },
    { "slug": "title_en", "type": "text" },
    { "slug": "summary_fr", "type": "text" },
    { "slug": "summary_en", "type": "text" }
  ]
}
```

```ts
// Bad: EmDash exposes camelCase `translationGroup`, not `translation_group`
const groupKey = entry.data.translation_group ?? entry.id;
```

### Good: one row per locale with `translation_group` ULID and camelCase read

```json
{
  "fields": [
    { "slug": "title", "label": "Title", "type": "string", "required": true, "translatable": true },
    { "slug": "summary", "label": "Summary", "type": "text", "translatable": true, "options": { "rows": 3 } }
  ]
}
```

```ts
// Good: matches EmDash's hydrated property name so locales stay paired
const groupKey = entry.data.translationGroup ?? entry.id;
```

---

## 3. Non-translatable facts (`translatable: false`)

Only human prose is translated. Every fact field is created with `translatable: false` at creation time (`npm run check:i18n-facts` enforces this), because changing an existing field to non-translatable later requires a migration.

### Bad: facts left translatable (locales drift when a price or weekday changes)

```json
[
  { "slug": "title", "label": "Title", "type": "string", "translatable": true },
  { "slug": "fee_chf", "label": "Fee (CHF)", "type": "number", "translatable": true },
  { "slug": "weekday", "label": "Weekday", "type": "select", "validation": { "options": ["tuesday", "thursday"] }, "translatable": true },
  { "slug": "phone", "label": "Phone", "type": "string", "translatable": true },
  { "slug": "photo", "label": "Photo", "type": "image", "translatable": true }
]
```

### Good: prose translatable, every fact entered once in neutral form

```json
[
  { "slug": "title", "label": "Title", "type": "string", "required": true, "translatable": true },
  { "slug": "summary", "label": "Summary", "type": "text", "translatable": true, "options": { "rows": 3 } },
  { "slug": "fee_chf", "label": "Fee (CHF)", "type": "number", "translatable": false },
  { "slug": "weekday", "label": "Weekday", "type": "select", "validation": { "options": ["tuesday", "thursday"] }, "translatable": false },
  { "slug": "phone", "label": "Phone", "type": "string", "translatable": false },
  { "slug": "photo", "label": "Photo", "type": "image", "translatable": false },
  { "slug": "venue", "label": "Venue", "type": "reference", "validation": { "targetCollection": "venues", "multiple": false }, "translatable": false }
]
```

Render neutral stored values (`"tuesday"`, `fee_chf: 45`) per locale in Astro using `Intl` helpers rather than storing localized strings in the database.

---

## 4. Composable section blocks vs. block sprawl

### Bad: 16 single-purpose layout blocks copied from a page builder

```text
allowedTypes: [
  "hero_light", "hero_dark", "hero_split",
  "services_3_col", "services_4_col", "services_list",
  "team_cards", "team_compact", "faq_narrow", "faq_wide",
  "cta_banner_light", "cta_banner_dark", "photo_left", "photo_right", ...
]
```

**Why this fails:** Editors face a wall of nearly identical block names, and every design adjustment forces edits across a dozen renderers.

### Good: two composable block types with bounded variants

```json
{
  "blockTypes": [
    {
      "slug": "collection_list",
      "label": "Collection List",
      "currentVersion": 1,
      "versions": [
        {
          "version": 1,
          "fields": [
            { "slug": "heading", "label": "Heading", "type": "string" },
            { "slug": "source", "label": "Source", "type": "select", "validation": { "options": ["workshops", "people", "venues"] } },
            { "slug": "layout", "label": "Layout", "type": "select", "validation": { "options": ["index", "grid", "table"] } },
            { "slug": "note", "label": "Note", "type": "text" }
          ]
        }
      ]
    },
    {
      "slug": "content_band",
      "label": "Content Band",
      "currentVersion": 1,
      "versions": [
        {
          "version": 1,
          "fields": [
            { "slug": "variant", "label": "Variant", "type": "select", "validation": { "options": ["statement", "media_stage", "prose"] } },
            { "slug": "heading", "label": "Heading", "type": "string" },
            { "slug": "body", "label": "Body", "type": "portableText" },
            { "slug": "media", "label": "Media", "type": "image" }
          ]
        }
      ]
    }
  ]
}
```

Per-subfield `translatable` flags are omitted because EmDash localizes blocks at the entry/blocks-field level, not per block sub-field. Adding another `layout` or `variant` option later is a compatible update; changing or removing an existing field follows [references/versioned-blocks.md](../references/versioned-blocks.md).

---

## 5. Live-field safety (brownfield schema changes)

| Change on a live EmDash site | Bad (fails or corrupts live data) | Good (safe on SQLite + D1) |
| --- | --- | --- |
| **Adding a new field to a live collection** | Creating `{ slug: "badge", required: true }` or toggling `required`/`unique` on an existing field (`FIELD_UPDATE_REQUIRES_MIGRATION`). | Create `{ slug: "badge", required: false }`, explain expectations in the field label, and handle empty values cleanly in the Astro template. |
| **Updating `supports` on an SEO-enabled collection** | Sending `supports: ["no-scheduling"]` alone, which omits `"seo"` and silently switches off the SEO panel (`hasSeo`). | Send the complete `supports` list (including `"seo"`) or pass `hasSeo: true` explicitly in every collection update. |
| **Enforcing short copy inside a repeater** | Putting `maxLength: 80` on a repeater sub-field (EmDash silently drops sub-field length rules). | State the target length in the label and make the template tolerate overflow, or promote the item to a collection / top-level field where `maxLength` is enforced. |
| **Reading booleans and writing dates in scripts** | Checking `entry.data.featured === true` (fails on SQLite `0`/`1`) or writing `"2026-10-03"` into a `datetime` field (rejected on content writes). | Normalize with `Boolean(entry.data.featured)` and write full ISO timestamps with offset (`"2026-10-03T00:00:00.000Z"`). |
| **Retiring a deprecated field** | Running `ALTER TABLE ... DROP COLUMN` directly on production D1 before verifying dual-read removal. | Back up with `npm run db:export-d1`, rehearse via `npm run db:rehearse`, keep dual-read fallbacks live during rollout, then prune the field from `_emdash_fields` without dropping historical columns. |
