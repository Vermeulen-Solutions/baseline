---
name: emdash-content-modeling
description: Architect, normalize, refine, and migrate EmDash content models for both greenfield builds and active brownfield sites. Covers relational design vs embedded fields, versioned block rendering and evolution, enum constraints, entity variant decomposition, schema migration scripts, dual-read template compatibility, multi-database parity (SQLite, D1, seed), field pruning, and menu synchronization.
---

# EmDash Content Modeling & Schema Evolution

Design and evolve content schemas, relationships, and data pipelines for Astro + EmDash sites.

For a versioned `blocks` field, read [references/versioned-blocks.md](references/versioned-blocks.md) before designing renderers or changing its block types/content. It covers exhaustive retained-version dispatch, fingerprint-bound schema updates, activation, and identity-preserving content migration. Use the native block schema/content APIs for this path; the relational SQL protocol below does not apply to block-type registry records. Keep the existing seed/CLI workflow for site setup and reproducibility; a changed seed is not a live migration.

This skill operates in two distinct situations:
1. **Greenfield Architecture:** Designing clean, normalized collections, fields, and relations during initial site setup (Stage 3 of `new-site-workflow`).
2. **Brownfield Evolution:** Refactoring, normalizing, or pruning content models on an **existing site with live data** across local SQLite, remote Cloudflare D1, and reproducible seeds.

---

## 1. Core Architectural Principles

### Relational vs. Embedded Decision Tree
Do not bury entities in unstructured JSON repeaters, ad-hoc text fields, or delimiter-separated strings (e.g. `"Lead Designer · Product Manager"`) if those entities require independent lifecycle management.

| Pattern | When to Use | EmDash Implementation |
|---|---|---|
| **Dedicated Collection + Relation** | Entity is shared, cross-linked, filtered, or has its own metadata (e.g. Locations/Venues, Schedule Sessions, People/Team Members, Documents, Partners). | Distinct collection + `_emdash_relations` + `_emdash_content_references` |
| **Strict Select / Enum Field** | Value belongs to a closed, predictable set (e.g. Status: `draft`/`published`/`archived`; Tiers: `platinum`/`gold`/`community`; Days: `monday`–`sunday`; Categories: `article`/`case-study`/`announcement`). | Field `type: "select"` with explicit `options: [...]` |
| **Repeater Field** | Lightweight, strictly private sub-items that never need to be linked elsewhere or shared between parents. | Field `type: "repeater"` |
| **Versioned Blocks Composition** | Editors need to add, remove or reorder predefined page sections, with each section's content owned by that page. | Field `type: "blocks"` with bounded `allowedTypes`; block types start at version 1. Follow [versioned-blocks.md](references/versioned-blocks.md). |
| **Fixed Fields + Page Template** | Pages follow a stable section structure; editors change content within that structure. | Typed collection fields rendered by a reusable Astro page template. |
| **Rich Text / Portable Text** | Unstructured narrative copy, long-form editorial content. | Field `type: "rich_text"` |

Choose blocks from editorial needs, not merely because a design contains reusable Astro sections. Derive the allowed section types and fields from the site's brief, real content and established design; avoid installing a generic catalogue on every site. Keep independently managed/shared entities in collections and ordinary narrative in Portable Text. When blocks are selected during an authorized site build, implementation includes their schema, version-1 Astro renderers, canonical field map and representative content; a schema-only definition does not complete the feature.

### Placement: code, settings, sections, or collections

Decide where each part of a migrated or new site lives before creating schemas:

- **Template code and CSS:** brand palette, typography, header, footer, and shared page chrome that stay uniform across routes.
- **Site settings:** global contact details, phone numbers, addresses, and shared action links reused across templates.
- **Editable page `blocks`:** landing and overview pages whose section order or section copy editors rearrange in the admin.
- **Collections read by templates and sidebars:** lists of items (such as services, locations, vehicles, packages, events, or FAQs) so adding or editing one entry updates every listing section and shared sidebar automatically. Only genuinely archived, frozen reference lists with no future edits belong in template code; live schedules and directories stay in collections.

### Composable section blocks over block sprawl

When rebuilding a page-builder site with `blocks`, favor two composable block types over 15–20 single-purpose blocks:

1. **A parameterized collection-list block** (a `source` collection selector, a `layout` select option such as grid, list, or table, plus a heading and optional note) so one block powers multiple listing designs across pages.
2. **A bounded site-section block** with named layout variants for recurring narrative and callout patterns from the site's design.

Adding a new `layout` option to an existing block type is a compatible non-breaking EmDash schema update; follow [versioned-blocks.md](references/versioned-blocks.md) for any breaking field change.

### Entity Variant & Sub-Category Decomposition (First-Class Records)
When an organization has multiple distinct variants, sub-teams, or cohorts within a high-level category (e.g. specialized departments within an agency, distinct squad age-cohorts in a sports club, or distinct service packages):
- **Avoid:** Cramming multiple variants into a single parent record using confusing "subgroup" strings or messy repeater exceptions.
- **Adopt:** Create distinct first-class collection entries for each variant. Each entry owns its own:
  - Distinct leads, managers, or contacts (via relations to `people`).
  - Distinct media assets (photos, logos, badges) and display title.
  - Distinct schedule sessions or operational times (via relations to a child collection such as `sessions` or `schedules`).
  - Distinct external link endpoints (e.g. external booking links, portal URLs, partner sites).
- **Navigation & ordering:** Keep entity variants grouped logically in navigation menus and directories (e.g. sub-departments ordered under their parent division).

### Collection options to decide explicitly (EmDash 1.5 or later)
- **Scheduling:** every collection can schedule entries unless `supports` includes `no-scheduling`. The older `scheduling` value never disabled anything and is deprecated; leaving it out does not turn scheduling off. Add `no-scheduling` to collections that should never be scheduled, such as settings-like singletons or reference data, and leave editorial collections alone. Existing schedules still run.
- **Date column:** set the collection `dateField` to `publishedAt`, `createdAt` or `updatedAt` so the admin list shows and sorts by that system timestamp. Do not add a custom date field that only duplicates one of them; keep a custom field when the date is editorial data, such as an event date.
- **Long plain text:** `options.rows` on a `text` field renders a textarea of that height. Use it for multi-line plain text instead of reaching for `rich_text`.
- **An entry rendered at `/`:** EmDash's sitemap lists every entry of an SEO-enabled collection at its URL pattern, or `/{collection}/{slug}` without one, and no pattern can map an entry to `/`. A front page built from a `pages` entry is therefore listed at `/pages/home` (and `/en/pages/home`), which 404s. Do not mark the entry `noindex`, which also hides the real front page, or turn SEO off, which removes its SEO panel. Give the route a 301 from the listed URL to `/` (Astro `redirects` in `astro.config.mjs`), and check `/sitemap.xml` after any change to collection URL patterns.
- **Seed images:** a seed can import an image stored beside it with `{ "$media": { "file": "assets/photo.jpg" } }` instead of a URL. The path must stay inside the seed directory, the file is read when the seed is applied with Node.js, and it is not bundled for deployment, so it suits starter and fixture content, not production media transfer. Prepare such images with `npm run media:prepare` first.

### Native Row-per-Locale Multilingual Architecture
- Every editorial collection must use native row-per-locale architecture: each record has a `locale` (matching the site's configured locales, e.g. `defaultLocale` and secondary locales) and a shared `translation_group` ULID.
- Cross-collection relations link parents and children via `translation_group`s so that referencing an item automatically resolves to the matching locale row in public queries.
- Never duplicate fields with language suffixes (avoid `title_en`, `description_en` columns).
- Loaded entries (`getEmDashCollection`, `getEmDashEntry`) expose the group as `data.translationGroup`, not `data.translation_group`. Code keyed on the snake-case name silently falls back to the entry id and shows one item twice across locales.
- **Facts are entered once (required).** Translations need maintenance, and maintainers will not keep two languages in step. Only prose is translatable: every field that holds a fact (times, days, dates, numbers, prices, phones, emails, addresses, bank details, links, photos, files, choice lists, switches, order, references) is created with `translatable: false`; a fact that reads differently per language (a weekday, a time's notation, a currency's position) is stored once in a neutral form and written per locale by the code. A collection that translates only its title (people, sessions, sponsors, venues) is entered once in the default locale, and other locales list those entries as a fallback. EmDash refuses to make an existing field non-translatable without a migration, so decide it when the field is created; on an existing site, read the fact from the default locale in code and trash the copies. `npm run check:i18n-facts` (in `verify`) enforces it; see `docs/internationalization.md`, "Field Definitions".

### Editor-facing fields
- Do not add a "display order" number when the order follows from the data (weekday and time, taxonomy order then name, category order then title): use `src/lib/derived-order.ts`. For a truly editorial order, keep a non-translatable number field owned by a drag-and-drop admin page (`src/plugins/editorial-order/`).
- Localise select labels with a field widget instead of renaming stored values, and set list columns, quick create and field labels with a reviewed `npm run cms:admin-metadata` plan. The two sides of a relation are one link; never model the reverse direction as a second field.
- Read [docs/editor-experience.md](https://github.com/Vermeulen-Solutions/baseline/blob/main/docs/editor-experience.md) before shaping the admin for non-technical editors.

### Field rules EmDash enforces, and the ones it does not (verified on EmDash 1.5.0)
- **Decide `required` and `unique` when a field is created.** Changing either on an existing field fails with `FIELD_UPDATE_REQUIRES_MIGRATION`, whether or not the collection has entries. Changing a field's type also needs a content migration (`FIELD_TYPE_CHANGE_REQUIRES_MIGRATION`), except between text-like types. A field added to a live collection is therefore optional; when the site needs it filled, the template enforces the rule (leave an incomplete entry out of a listing, show a fallback) and the field label says what is expected.
- **Repeater sub-fields carry no length limits.** A sub-field keeps only `slug`, `type`, `label`, `required` and `options`; a `maxLength` or other validation written on it is dropped without an error. EmDash checks each row's types, select options and required values, and enforces `minItems`/`maxItems` on the repeater itself. A component that renders sub-field text must tolerate any length (wrap, clamp visually, or truncate on purpose); state the intended length in the label. When the limit matters to the layout, use a collection or a top-level field, where `maxLength` is enforced.
- **Values written by seeds, migrations and scripts use EmDash's stored shapes.** A `datetime` value must be a full ISO timestamp with an offset (`2026-10-03T00:00:00.000Z`); a bare `2026-10-03` is rejected. Booleans are stored as 0/1, so normalise with `Boolean(value)` and never compare with `=== true`. An image value is an object with a media `id`; compare stored images by `id` and `alt`, not by URL. The SEO panel is the collection's `hasSeo` flag. When a create or update sends `supports` without `hasSeo`, EmDash derives the flag from whether `supports` contains `"seo"`, so an update that rewrites `supports` without `"seo"` switches the SEO panel off. Send the complete `supports` list, or `hasSeo` explicitly, in every collection update.

### Search metadata fields
- **Every public entry needs its own description.** Search results show about 160 characters; under about 70 says too little. A page that falls back to the site tagline shares its description with every other such page, and `npm run check:quality` reports `duplicate-description`. Give pages and collections an SEO description (EmDash's SEO panel, or a `description`/`summary` field), and make listing pages write one of their own.
- **Titles fit in about 60 characters with the site name.** When an entry's title is long, add an optional short title (a `metaTitle` text field, 40 characters or fewer) used only in `<title>`, and keep the full title on the page. Build titles in code by trying the most specific form first and falling back to shorter ones until one fits (`Name: what it is | Site`, then `Name | Site`).
- **Size summaries for their two jobs.** A summary that is both the card text and the meta description should run 110 to 160 characters. Enforce the bounds where editors type (`minLength`/`maxLength` on the field), not only in a later check.

### Testimonials and reviews
Quotes sell only while they are true, so model them to stay true.
- **Fields.** `quote` (the words exactly as written, without quote marks; long text), `name` (as the person signed), `role` (their role and organisation as they signed), `date` (the day they wrote or allowed it: the permission date), optional `context` (one honest line, for example when the quote is about an earlier version), optional `highlight` (a phrase copied out of the quote), optional `photo` (only one the person agreed to), and for a public review `source_url` (the link that opens that one review) and `rating`.
- **Never edit the words.** Keep the client's punctuation, spelling and paragraph breaks; never merge two quotes or fix grammar. `highlight` picks words out and must appear in `quote` word for word: EmDash cannot check one field against another, so check it where quotes load (`highlightProblem()` in `src/lib/quotes.ts`) and skip or fail on a mismatch. Render with `markedQuote()` and `excerpt()`, which escape but never change the text.
- **Public reviews link to the original.** A Google or other platform review shows its stars (`Stars.astro`) and links to the review itself, so a stranger can check it. Profile totals ("4.8, 23 reviews") are typed in from the profile with the date they were checked, and must never be lower than the number of reviews quoted on the site.
- **One home per quote.** Store each quote once, on the entry it is about; to show it elsewhere, reference it (a relation or an `also_on` list) instead of copying it, so nothing counts or shows it twice.
- **No self-awarded ratings in structured data.** Do not put `aggregateRating` or `review` on the site's own Organization or LocalBusiness: Google treats it as self-serving and never shows it, and `npm run check:quality` reports it. Quote reviews on the page; link to the platform for the rating.

### SSR Query Hygiene: Parallelization, Scoped References & Zero N+1 Waterfalls
- **Parallelize independent queries (`Promise.all`):** In `Base.astro`, shared page shells, and route templates, always wrap independent `getSiteSettingsWithCacheHint`, `getMenuWithCacheHint`, `getEmDashCollection`, and `getEmDashEntry` calls in `Promise.all([...])`. Sequential `await` statements multiply D1/SQLite round-trip latency during cold SSR renders and logged-in admin browsing.
- **Scope relational hydration (`references`):** `getEmDashEntry(collection, slug, { locale, references: { ... } })` hydrates **all** registered relational fields by default unless `references` is specified. On directory, card-index, or schedule pages that iterate over many entries, pass an explicit `references` filter containing only the relations rendered by that template (e.g., `{ references: { coaches: { limit: 100 } } }` or `{ references: { training_sessions: { limit: 100 }, coaches: { limit: 100 }, managers: { limit: 100 } } }` without `documents`).
- **Eliminate N+1 inverse lookups & lazy-load fallbacks:** Never run a per-entry `getEmDashCollection('people', ...)` or fallback full-table scan when the parent entry's relation (`entry.data.coaches`, `entry.data.managers`, `entry.data.documents`) is already populated. Guard fallback collection scans behind an explicit empty check (`if (!hydratedItems.length)`).
- **Preserve media `{ width, height }` metadata:** When mapping CMS media objects (`photo()`, `photoUrl()`, or custom media helpers), always record `{ width, height }` via `rememberImageDimensions(url, width, height)` so `imageSource()` never downloads raw image bytes from R2/storage during SSR just to inspect dimensions.

---

## 2. Brownfield Evolution Protocol (Existing Live Sites)

When modifying content models on an active site with existing content in SQLite (`data.db`) and Cloudflare D1 (or a legacy CMS migration), follow this zero-downtime, non-destructive sequence:

### Step 1: Audit & Backup
1. Inspect existing table schemas (`PRAGMA table_info(...)`).
2. Identify smells:
   - Repeated JSON arrays that should be relational rows.
   - Ambiguous free-text fields where editors type inconsistent strings.
   - Orphaned, confusing, or unused legacy fields (e.g. free-text location notes, scratch marker columns).
3. Create a snapshot backup before running schema modifications. On Workers, record a D1 Time Travel bookmark as the recovery point and take a verified copy with `npm run db:export-d1` (plain `wrangler d1 export` refuses databases with EmDash's FTS5 search tables). For a change that rewrites or migrates existing rows, rehearse it on that copy first with `npm run db:rehearse` and compare row counts; see `docs/cloudflare-backup-restore.md`.
4. **Present the Schema Evolution Plan to the user:**
   Do not modify tables immediately without presenting a plain-English proposal:
   > **Content Model Audit Findings**
   > We identified the following areas to improve in your database:
   > - *[Smell]*: E.g., Event schedule sessions are crammed inside free-text fields.
   > - *[Proposal]*: Extract into a dedicated `sessions` collection linked to `events`.
   >
   > **Recommended Action:**
   > 1. **(Recommended) Execute the zero-downtime migration:** Register new collections, run the migration script, and update templates with dual-read fallbacks.
   > 2. **Adjust schema proposals:** Modify proposed collection names or fields before migrating.

### Step 2: Schema Registration
1. Register new collections in `_emdash_collections`.
2. Register new or modified fields in `_emdash_fields` (including `options` for select enums).
3. Register new relations in `_emdash_relations` (e.g. `events_sessions`, `sessions_locations`).
4. Update `.emdash/schema.json` and project types (`npm run build` or `npm run typecheck`).

### Step 3: Data Migration Scripting
Write an idempotent Node.js migration script using `node:sqlite` (or `better-sqlite3` depending on environment):
1. Read existing rows from the source table.
2. Transform and generate new normalized child entries with valid ULIDs and translation groups.
3. Insert relation records into `_emdash_content_references` mapping `parent_group` to `child_group`.
4. Keep the legacy column populated as a fallback during the transition phase.

### Step 4: Backward-Compatible Astro Templates (Dual-Read Pattern)
Never break existing page rendering while migrating. Components must accept both relational data and legacy fields:

```astro
---
// Dual-read fallback pattern
const rawRelational = Astro.props.sessions || item.sessions;
const relationalRows = Array.isArray(rawRelational) && rawRelational.length
  ? rawRelational.map((s: any) => ({
      ...(s.data || s),
      location: s.data?.location_text ?? s.location_text ?? s.location
    }))
  : [];

const legacySchedule = Array.isArray(data.schedule) ? data.schedule : [];
// Prefer relational rows if populated; fall back to legacy array
const scheduleRows = relationalRows.length ? relationalRows : legacySchedule;
---
```

### Step 5: The 3-Way Multi-Environment Parity Protocol
Every schema and data change must be applied and verified across all three environments:

1. **Local SQLite (`data.db`):** Run the migration script locally. Test with `npm run dev` and `npm run typecheck`.
2. **Cloudflare D1 (`<db-binding>`):**
   - Export SQL statements or write a dedicated `.sql` migration script.
   - Execute via Wrangler: `npx wrangler d1 execute <db-name> --remote --file=scripts/<migration>.sql`.
   - Rebuild and deploy the Cloudflare Worker with the site's own build and deploy commands (look them up in `package.json`; Baseline ships no `build:cloudflare` or `deploy:cloudflare` script, and a bare `wrangler deploy` skips the site's checks).
   - Verify live rendered HTML on `workers.dev` or production domain.
   - Verify structural parity with the installed `npm run db:diff` instead of comparing schemas by hand: capture a closed, consistent local SQLite copy, then compare it against a saved snapshot or an explicit D1 target (`--config`, `--env`, `--account`, `--database`). It also enforces the 50-physical-column budget. Exit 0 is verified equal, 1 is drift, 2 is unverified. It never migrates or writes either database. See `docs/database-workflow.md`.
3. **Version-Controlled Seed (`seed/seed.json`):**
   - Sync the new collections, fields, relations, and migrated entries into `seed/seed.json`. To derive it from a database, use the installed `npm run db:export-seed` with a private allowlist policy (`docs/database-workflow.md`) rather than `npx emdash export-seed --with-content`, which would copy client content and personal data into Git. It stages a candidate and never replaces `seed/seed.json`; review the candidate and receipt, replace the file deliberately and rehearse it with `emdash seed` in a disposable database.
   - Use `npm run db:diff -- ... --seed seed/seed.json` to confirm the seed matches the database's logical schema.
   - Ensures fresh clones or team checkouts reproduce the exact evolved data model.

### Step 6: Navigation & Menu Synchronization
When splitting entities, adding new categories, or reordering items:
1. Update database menus (`_emdash_menus` and `_emdash_menu_items`) across all configured locales.
   - Set explicit `sort_order` and matching `parent_id`.
2. Update template fallback order arrays (e.g. category or directory sort order lists in layout shells).
3. Verify mobile submenus, disclosure dropdowns, and breadcrumbs.

### Step 7: Safe Field Pruning & Deprecation
Once new structures are verified live:
1. Remove deprecated field definitions from `_emdash_fields` so editors no longer see obsolete, confusing inputs in the EmDash admin UI.
2. Keep the database columns in the table (or leave them nullable) so historical backups remain restorable.
3. Document retired fields and their migration paths in the repository audit log.

---

## 3. Verification Checklist

- [ ] `npm run typecheck` passes with 0 errors across all files.
- [ ] All configured site locales render complete records without missing fields or broken links.
- [ ] `npm run check:i18n-facts` passes on a multilingual site: no fact is entered in more than one language, and each exception has its reason.
- [ ] Primary navigation and mobile disclosures display items in the correct designated order.
- [ ] Remote D1 has all relational rows and junction references (`_emdash_content_references`).
- [ ] `seed/seed.json` reflects the evolved schema and content items.
- [ ] Every cached route that now queries a new or renamed collection lists its tag in the route rule (`routeRules` tags in `astro.config.mjs`) as well as registering the query's cache hint; an edit to that collection refreshes the page within the documented window (see `docs/edge-cache-lifecycle.md`).
- [ ] Concurrent edits pass the current `_rev`; a `409 CONFLICT` means re-read fresh raw state, preserve unrelated values and reconcile before retrying. Never remove `_rev` to force a write.
- [ ] Cloudflare Worker is built and deployed (using the site's build and deploy commands from `package.json`; Baseline ships no `build:cloudflare` or `deploy:cloudflare` scripts) when Cloudflare hosting is used.

---

## 4. Schema Evolution Handoff Prompt

When the schema migration and verification checklist pass:
> **Content Modeling Complete & Verified!**
> All normalized collections, relations, and dual-read templates have been tested across local and remote databases.
>
> **Recommended Next Step:**
> - Return to `new-site-workflow`:
>   - If in a greenfield build: proceed to **Stage 4: Visual Direction & Art Direction**.
>   - If in brownfield modernization: run `npm run typecheck` and `npm run test:site-audit` to confirm all standards pass.

## Engineering verification loop

Run the verification sequence in the site's `AGENTS.md` (*Verify and hand off* on the EmDash foundation, *Verification and release* on generated static sites) before handoff; `new-site-workflow` holds the full sequence and its reasons. Check each command against `package.json` first, and do not add CMS tooling to satisfy an unavailable command.
