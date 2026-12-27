# Schema design, relational modeling, and migration traps

Read when classifying imported WordPress postmeta/custom fields, cleaning up post-import EmDash admin forms, or checking schema traps around a WordPress import.

## Pre-import and post-import migration traps

Check these four items around every WordPress import before moving to Astro template work:

- **Starter `pages` schema compatibility:** keep `pages` using `portableText` during the WordPress import; adding a `blocks` or `sections` field beforehand can cause the importer to mark `pages` incompatible. Add page-section `blocks` fields after importing, and give `pages` a dual template that renders structured sections when populated and falls back to the imported body so every page renders from day one.
- **Immutable collection slugs:** imported custom post types keep their WordPress post-type slugs (for example `cpt_faq`). Display labels can be changed later, while underlying collection slugs stay fixed in EmDash; choose clean target collection slugs in the importer mapping before running the batch.
- **Unmapped SEO plugins and plugin-owned redirects:** the importer recognizes only Yoast and Rank Math (and leaves even those outside the native SEO panel). Other SEO plugins land as raw postmeta, and redirects stored inside WordPress SEO or redirect plugins do not appear in WXR or Exporter payloads. Enable EmDash's native SEO panel (`"seo"` in `supports` / `hasSeo: true`) on every routable collection, copy reviewed SEO values into native SEO through the content API, and export redirect tables from WordPress admin before retiring WordPress.
- **Post-import settings, menus, and collection URL patterns:** inspect imported site settings (`title`, `tagline`) for double-encoded HTML entities; align imported WordPress menu names with the menu names queried by Astro templates; and set each collection's `urlPattern` to match preserved WordPress routes (such as `/{slug}/` or `/{section}/{slug}/`) so EmDash's sitemap and admin links match public routes.

## Semantic typing and relational modeling

A clean migration provides a maintainable content model and intuitive editing forms rather than copying raw WordPress postmeta shapes.

1. **Semantic field typing over stringly-typed dumping:**
   - **Enums and choices:** convert fixed categories, partner types, tiers, statuses, or roles to `select` or `multiSelect` fields with explicit string `validation.options` and a default matching the most common source value (use a custom field widget such as `src/plugins/editor-ui/` when editors need localized display labels distinct from stored option values).
   - **Routable vs. non-routable:** set `routable: false` on collections without public URLs (for example `sessions`, `membership_submissions`, `contact_messages`, `slider_items`) so editors are not forced to fill meaningless slugs.
   - **Rich text vs. plain text:** strip legacy WordPress shortcodes and HTML wrapper markup when mapping to `portableText` or plain `text`.

2. **First-class relational modeling (EmDash relations and references):**
   - **Stop embedding repeated operational entities:** do not dump repeated schedules, sessions, shifts, linked venues, rosters, or documents into raw JSON textareas or bloated repeaters inside a parent record.
   - **1:N operational child collections:** e.g. `events` -> `sessions` or `departments` -> `teams` (parent holds multi-entry reference `relationSide: "parent"`; child references parent with `relationSide: "child"`).
   - **Shared master data / lookups:** e.g. `locations` or `categories` bound via a `reference` field instead of repeating free-text venue names across child rows.
   - **N:M cross-entity relations:** e.g. `people` <-> `projects` / `events` with bidirectional references.
   - **Cross-locale resolution:** EmDash relations (`_emdash_content_references`) link entries via translation groups (`parent_group` and `child_group`), so a link established in one language binds automatically across locales.

3. **Admin audience, language strategy, and form polish:**
   - **Working language:** identify the editors' primary language (French, Dutch, English, etc.).
   - **Slugs vs. display labels:** keep programmatic collection and field slugs ASCII `snake_case` English (`/^[a-z][a-z0-9_]*$/`, for example `sessions`, `title`, `phone`, `kind`, `sort_order`, `url`) for query and schema stability; author display labels (`label`, `label_singular`, `field.label`, widget option labels, `nav_group`) in the client's working language.
   - **Admin organization:** group collections into 2 to 4 collapsible sidebar folders (`nav_group`), assign Phosphor icons, and write helpful descriptions.
   - **Post-import form hygiene and pruning:** once raw attachments, legacy IDs, serialized JSON dumps, or obsolete multilingual markers (`period_en`, `day_en`) are migrated into structured fields and relations, prune or retire those scratch fields from `_emdash_fields` so editors never see raw legacy dumps.
