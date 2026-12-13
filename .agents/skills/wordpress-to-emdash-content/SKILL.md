---
name: wordpress-to-emdash-content
description: Migrate WordPress content, media, and form workflows into EmDash and Astro, including choosing the importer, reviewing mappings, and classifying form replacements. Use for migration work, not Astro visual design or theme implementation.
---

# WordPress content migration to EmDash

Use EmDash's supported importer for WordPress content before manually rebuilding existing pages. Keep content import separate from Astro design/theme work. This skill covers the source inventory, import, media preparation, and content verification; use the Astro site design workflow to recreate the presentation.

## Prepare the migration

1. Establish the client's WordPress dashboard access and preserve the site's existing database/uploads backup and recovery arrangements. Do not assume FTP or hosting-panel access or require a local uploads directory for the normal exporter/media-copy flow. Follow `docs/wordpress-migration.md` for dashboard setup, private credentials, portable source capture and fallback exports; a content capture is not a full database/plugin backup. For Elementor sites, offer a dashboard Website Template kit export by default as an optional design reference. Skip it when the client does not want to retain or reuse the design; the EmDash Exporter remains the normal content/media path. Use `migration:wordpress assess` to inventory the captured source and inspect the kit ZIP when the owner supplied one; review recovered copy, unsupported widgets and source exclusions before planning. It does not generate Elementor layouts automatically. Record the canonical origin, permalink patterns, redirects, menus, post types, taxonomies, plugin-owned fields, representative content, and behaviors that are not content records (forms, search, widgets, integrations, and plugin workflows). Record the active theme and builders—especially Blocksy, Stackable, and Elementor—and inspect their global settings, templates, reusable blocks/widgets, and responsive rules; see the builder-specific audit below. Record whether the site is multilingual and identify its language plugin and version—expect Polylang on this user's sites, but check rather than assume. Also record language codes/locales, default language, translation relationships, locale-specific slugs/URLs, menus, taxonomy terms, and which custom post types and taxonomies are configured as translatable. Decide which need replacements.
2. Inventory media before transfer: identify used and unused assets, dimensions, formats, file sizes, duplicates, and missing alt text. Decide whether oversized or unsuitable files should be resized, compressed, converted, or omitted. The EmDash importer copies attachment bytes and deduplicates identical bytes; it does not optimize images. Plan optimization before importing/copying media and preserve a source-to-optimized URL mapping for references.
3. Keep the WordPress origin available through import and final media verification.

## Choose and run the import

Consult the current [Migrate from WordPress](https://docs.emdashcms.com/migration/from-wordpress/) and [Content import](https://docs.emdashcms.com/migration/content-import/) docs before operating the importer.

Before bulk import, agree the default language and initial translation scope, configure the destination's native locales, then prove the actual imported record locale with a representative disposable/scoped import. This applies even to a single-language source. Follow `docs/wordpress-migration.md`'s language preflight and `migration:check-locale` on native CLI/REST readbacks. French-looking prose or HTML does not establish French record metadata. Missing/mismatched locale stops the batch; preserve a populated destination and plan a supported repair rather than resetting or reimporting duplicates. Inspect each language's editor/public route and translation group before expansion.

For multilingual sources, consult EmDash's [internationalization guide](https://docs.emdashcms.com/guides/internationalization/) before importing. Configure the target Astro locales and default locale first. For Polylang, inspect its configured languages and URL mode, language assignments and translation links on posts and terms, per-language menus, translated strings, and relevant custom-field/ACF settings. Check whether translated URL slugs or language-specific media are in use; available behavior can differ between Polylang and Polylang Pro. The [Polylang language setup](https://polylang.pro/documentation/support/guides/configure-the-languages/) and [multilingual post types and taxonomies](https://polylang.pro/documentation/support/guides/multilingual-custom-post-types-and-taxonomies/) docs describe these source settings. Verify the current EmDash importer preserves the source's translated records and translation relationships; do not assume Polylang metadata or language-plugin relationships are imported just because each post is present. During analysis and import, check locale mapping, per-language slugs, and whether entries are linked as translations. If relationship mapping is missing or ambiguous, pause and document a mapping/recovery plan before importing rather than creating unrelated duplicates. Preserve per-locale statuses and review fallback and URL behavior in Astro.

**Crucial Architecture Rule:** Multilingual content in EmDash must ALWAYS use the native row-per-locale model linked via `translation_group` / `translationOf`. **NEVER** map translations into duplicate field columns on a single entry (e.g. `title_en`, `content_en`, `facilities_en`, or a custom language string field). Doing so breaks EmDash's visual editor, prevents independent publishing per language, creates unmanageable forms as languages scale, and breaks native { locale } content queries. See docs/internationalization.md.

- Prefer EmDash's admin at `/_emdash/admin/import/wordpress`.
- Prefer the first-party EmDash Exporter installed from its official packaged release ZIP through Plugins → Add New → Upload Plugin; dashboard search may have no listing. Use Tools → EmDash Migration to generate a migration key, or the documented application-password flow. The native wizard can import supported content/settings and download media from their source URLs without FTP or a separate media-download plugin.
- Otherwise export WXR XML using WordPress Tools → Export → All content and upload it. WXR includes attachment metadata and source URLs, not media bytes. The native media step or the portable `migration:wordpress capture --wxr` command can download the listed attachments while the source stays available.
- Entering a public WordPress URL alone only probes/counts content. It does not import directly from the REST API.

Treat a dashboard ZIP media downloader as a fallback for offline recovery or failed direct downloads, not a required extra plugin. Keep WXR/exporter metadata alongside any ZIP; inspect archive paths and reconcile attachment IDs before using the older local-directory media pipeline. A ZIP alone does not preserve content relationships. For static destinations use the portable guide through `new-site-workflow`; this CMS skill does not authorize installing EmDash dependencies into them.

Review analysis and mappings before preparing schema: post types, collection targets, field compatibility, authors, taxonomies, custom-field suggestions, reusable sections, and attachments. Schema preparation adds compatible collections/fields; it does not change the type of an incompatible existing field.

WXR imports posts, pages, custom post types, supported taxonomies, reusable blocks, authors/bylines, and attachments. The Exporter can additionally fetch authenticated content and supported comments, menus, settings, SEO, and matching custom meta/ACF fields. Do not assume arbitrary plugin data, serialized PHP, repeaters, shortcodes, page-builder markup, or every SEO/plugin field converts correctly.

### Pre-import and post-import migration traps

Check these four items around every WordPress import before moving to Astro template work:

- **Starter `pages` schema compatibility:** Keep `pages` using `portableText` during the WordPress import; adding a `blocks` or `sections` field beforehand can cause the importer to mark `pages` incompatible. Add page-section `blocks` fields after importing, and give `pages` a dual template that renders structured sections when populated and falls back to the imported body so every page renders from day one.
- **Immutable collection slugs:** Imported custom post types keep their WordPress post-type slugs (for example `cpt_faq`). Display labels can be changed later, while underlying collection slugs stay fixed in EmDash; choose clean target collection slugs in the importer mapping before running the batch.
- **Unmapped SEO plugins and plugin-owned redirects:** The importer recognizes only Yoast and Rank Math (and leaves even those outside the native SEO panel). Other SEO plugins land as raw postmeta, and redirects stored inside WordPress SEO or redirect plugins do not appear in WXR or Exporter payloads. Enable EmDash's native SEO panel (`"seo"` in `supports` / `hasSeo: true`) on every routable collection, copy reviewed SEO values into native SEO through the content API, and export redirect tables from WordPress admin before retiring WordPress.
- **Post-import settings, menus, and collection URL patterns:** Inspect imported site settings (`title`, `tagline`) for double-encoded HTML entities; align imported WordPress menu names with the menu names queried by Astro templates; and set each collection's `urlPattern` to match preserved WordPress routes (such as `/{slug}/` or `/{section}/{slug}/`) so EmDash's sitemap and admin links match public routes.

### Identify implicit content types

A WordPress custom post type is only one signal that something deserves its own content model. During the source audit, inspect repeated or independently managed material in page content, ACF repeaters, builder sections and reusable blocks, plugin-owned tables or endpoints, menus, widgets, and rendered archive/detail patterns. Examples include projects, properties, team members, events, products, testimonials, galleries, and offices that may currently be embedded in ordinary pages.

Create a content-candidate register before finalizing the EmDash schema. For each candidate, record:

- the candidate name and the evidence that it is a distinct editorial entity;
- the source location and extraction path, including whether the data is a post, custom field, builder block, plugin record, REST response, or rendered-only pattern;
- the record grain and cardinality, including ordering, grouping, taxonomy, relationships, and locale behavior;
- the proposed EmDash collection, fields, relationships, route needs, and editor ownership;
- the migration method: importer mapping, custom extraction/migration script, manual entry, or deliberate exclusion;
- confidence, unresolved questions, and the acceptance checks required after migration.

For a substantial migration, keep the register in `audit/content-candidate-register.md` and link it from `AGENTS.md`. For a small migration, a focused section in `AGENTS.md` is sufficient.

Classify every repeated editorial element as an EmDash collection, page/Portable Text content, a site setting, plugin or integration data, or deliberately excluded content. Do not create a collection only because markup repeats: use one when editors need to manage records independently or the site needs to query, filter, order, relate, or link them. If the source exposes only raw HTML or opaque plugin storage, the importer will not infer its meaning reliably; document and implement the extraction or mapping explicitly, preserving source identifiers where they are needed for retries and verification.

### Schema design, semantic typing & relational modeling

A successful migration does not merely copy raw WordPress postmeta shapes; it provides a clean, maintainable content model and an intuitive editing environment for the client's team.

1. **Semantic Field Typing over Stringly-Typed Dumping:**
   - **Enums & Choices:** Never leave fixed categories, partner types, tiers, statuses, or roles as free-text strings. Convert them to `select` or `multiSelect` fields with explicit options, labels, and a default that matches the most common source value (e.g. `partner` vs `sponsor`, or `full-time` vs `contract`).
   - **Routable vs Non-Routable:** Explicitly designate `routable: false` on collections that do not have their own public URLs (e.g. `sessions`, `membership_submissions`, `contact_messages`, `slider_items`). This avoids forcing editors to fill in meaningless URL slugs for internal or embedded records.
   - **Rich Text vs Plain Text:** Strip legacy WordPress shortcodes and HTML wrapper markup when mapping to `portableText` or plain `text`.

2. **First-Class Relational Modeling (EmDash Relations & References):**
   - **Stop Embedding Repeated Operational Entities:** Do NOT dump repeated schedules, sessions, shifts, linked venues, rosters, or documents into raw JSON textareas or bloated repeaters inside the parent record.
   - **Extract and Relate:**
     - **1:N Operational Child Collections:** E.g. `events` -> `sessions` or `departments` -> `teams`. The parent collection holds a multi-entry reference field (`relationSide: "parent"`), and the child references the parent (`relationSide: "child"`, single entry).
     - **Shared Master Data / Lookups:** E.g. `locations` (offices, venues, facilities) or `categories`. Never hardcode repeated venue names as free-text strings across child rows. Create a master data collection and bind child records via a `reference` field.
     - **N:M Cross-Entity Relations:** E.g. `people` (speakers, leads, contributors) <-> `projects` / `events`. Use bidirectional relations where each side reflects its role cleanly.
   - **Automatic Cross-Locale Resolution:** EmDash relations (`_emdash_content_references`) link entries using translation groups (`parent_group` and `child_group`). A relationship established in one language binds automatically across all locales without manual re-linking or duplicate arrays.

3. **Admin Audience, Language Strategy & Form Polish:**
   - **Identify the Client's Working Language:** Determine the primary administrative language of the client's editors (e.g., French for a Swiss or French client, Dutch for a Netherlands business, or English for a global agency).
   - **Programmatic Slugs vs Display Labels:**
     - **Slugs** MUST remain clean, standardized ASCII / kebab-case / English conventions (`sessions`, `title`, `phone`, `kind`, `sort_order`, `url`) for API stability, frontend queries, and database column consistency.
     - **Display Labels** (`label`, `label_singular`), **field labels** (`field.label`), **select option labels**, and **admin group folders** (`nav_group`) MUST be authored in the client's working language.
   - **Admin Organization & Polish:**
     - Group collections into 2–4 logical collapsible sidebar folders (`nav_group`), e.g. *Editorial Content*, *Organization & Teams*, *Forms & Submissions* (translated into the client's working language).
     - Assign appropriate Phosphor icons and helpful descriptions so non-technical client team members immediately understand what each content type represents.
   - **Post-Import Form Hygiene & Schema Pruning:**
     - WordPress imports inevitably leave scratch columns and legacy markers (e.g. `asset` holding `wordpress-attachment:123`, `legacy_id`, serialized JSON dumps, raw HTML blocks).
     - Once structured fields and relations are hydrated (e.g. raw attachments hydrated to structured media objects, legacy sessions migrated to child collections), **prune or retire legacy fields from `_emdash_fields`**.
     - Editors must NEVER be confronted with intimidating raw JSON textareas containing legacy multilingual fields (`period_en`, `day_en`) or obsolete WordPress markers.

### Theme and page-builder audit

Treat the rendered WordPress site as the visual/behavior reference and the builder configuration as supporting evidence. Content import does not migrate the theme, builder design system, templates, or responsive behavior. Inspect the source front end at desktop and mobile sizes, and inspect the WordPress settings/templates when available; record the site-wide shell separately from page content.

- **Blocksy:** inspect Customizer/global colors and typography, content/container widths, header and footer builder layouts, sticky or transparent header behavior, archive/single templates, sidebars, and responsive visibility/spacing. Note whether Blocksy Companion or Pro features provide content conditions, hooks, or custom templates.
- **Stackable:** inspect global color/typography/spacing presets, design system settings, block defaults, reusable designs/patterns, and responsive controls such as stacking order, visibility, and alignment. Record each section's content roles and hierarchy, not its nested Stackable wrapper markup.
- **Elementor:** inspect Site Settings/global tokens, Theme Builder templates and display conditions, global widgets, reusable templates, dynamic tags/fields, responsive breakpoints and per-device overrides, popups, and widget-specific interactions. Identify Elementor Pro features and third-party widgets whose behavior or data needs a replacement.
- **GeneratePress / GenerateBlocks:** inspect global palette and typography presets, GeneratePress Elements/hooked layouts, dynamic template placeholders (`{{post_title}}`, `{{post_meta ...}}`) that remain unresolved in imported HTML, Query Loop blocks whose repeated rows vanish on import leaving orphaned headings or dead carousel/accordion controls, and builder scratch draft pages (such as "Styles" or "Table") to classify and remove.

Other builders by storage pattern:

- **Block themes and block suites (WordPress Full Site Editing / FSE, Kadence, Spectra):** inspect `theme.json`, template post types (`wp_template`, `wp_template_part`, `wp_global_styles`, `kadence_element`), block menus (`wp_navigation`) that classic menu imports can miss, empty dynamic `core/query` or post-grid loops, and built-in block forms.
- **Shortcode-wrapped builders (Divi, WPBakery):** page text is wrapped inside nested shortcodes (`[et_pb_*]`, `[vc_*]`), so extract copy from rendered HTML or a deliberate shortcode-stripping pass rather than trusting raw `post_content`.
- **Postmeta-stored builders (Bricks, Breakdance, Oxygen):** page bodies can import empty while real copy lives in builder postmeta (such as `_bricks_page_content_2` or `_breakdance_data`); inspect builder metadata and rendered pages before treating a page as blank.

### High-volume builder-HTML detail pages

Choose the conversion strategy by page count and ongoing editorial ownership rather than leaving raw builder HTML unstyled or rewriting dozens of pages by hand:

- **Small page count:** rebuild each entry directly in native collection fields and Portable Text.
- **Active site with 30+ builder-HTML detail pages that editors will keep updating:** after taking a verified backup, run a one-time revision-safe API conversion script to normalize recurring builder patterns (duplicate hero photos/titles already rendered by the template, bold paragraphs standing in for headings, FAQ blocks, comparison lists, and dead query-loop or carousel chrome) into native Portable Text or custom blocks, then scan 100% of migrated entries for unrecognized `htmlBlock` remnants and inherited source copy-paste errors.
- **Archived or frozen site whose content will not grow:** a bounded render-time reshaper in the Astro template may normalize the stored builder HTML while leaving entries untouched; verify it by running 100% of stored bodies through the reshaper and failing on unrecognized markup.

For each distinct page archetype, separate global tokens and shared components from one-off editorial layout. Record meaningful interactions, responsive changes, source assets, and settings/templates that could not be inspected. Do not recreate builder wrapper trees or blindly port generated CSS into Astro. Use the route-by-route screenshots and preserve/improve/replace record in the Astro visual-audit workflow to rebuild the visual language with semantic HTML, shared tokens, and reusable components.

Run content import, then media copy and URL rewrite. Use the optimized media mapping if assets were prepared separately. Review failed media downloads and broken references; byte-identical retries are deduplicated.

### Media Library preparation, ingestion & reference verification

Audit imported assets and unresolved attachment markers separately from filenames. A WordPress suffix such as `-scaled` is not evidence that an original can be renamed or deleted. A copied public URL does not by itself establish Media Library ownership or an editable native field reference.

Before public handoff:

1. Follow `docs/image-delivery.md`: inventory with `npm run media:migrate-wp -- --source <uploads-path> --source-id <stable-id> --metadata <reviewed-attachments.json> --out .emdash/backups/wp-plan-001`. Metadata uses the version-1 attachment projection, not raw WXR/REST payloads. Review `manifest.json`; planning performs no CMS requests.
2. Prepare with the same source/ID/metadata plus `--prepare --out .emdash/backups/wp-prepared-001`. Review `plan.json`, `prepared.json`, quarantines and archived originals. Do not infer renames/deletions from suffixes; equal bytes do not collapse distinct attachment/locale metadata. Use a new destination except for an explicit identical `--prepare --resume`.
3. Ingest only into the selected local instance with `--apply-local --stage .emdash/backups/wp-prepared-001 --url <loopback-url>` and securely supplied `EMDASH_TOKEN`. Verify actual returned media IDs, storage keys, metadata and bytes. The retired `media:organize` helper exits 2 without mutation; folder creation and filename cleanup are not supplied by this pipeline.
4. Map source attachments to native references through supported content APIs with fresh revisions, preserving field/locale, captions and order. Verify the real Media Picker and public rendering; do not write internal CMS tables or invent media object shapes.
5. For Cloudflare, `--stage-r2 --stage .emdash/backups/wp-prepared-001 --out .emdash/backups/r2-stage-001` creates `objects/` and `staging.json` after verified ingestion. Use the image-delivery runbook's explicit config/environment/account/bucket `media:sync-r2` plan/apply commands with that receipt and a private apply journal. R2 upload does not transfer CMS records; cloud acceptance remains separate.

## Verify and hand off

Include editor-facing library organization and independently managed link records in acceptance. Plan descriptive filenames and useful native folders before upload; read back filename/folder/alt/caption metadata and partner/club/download destinations, then inspect native browsing/search and public links. Preparation, stored-byte savings and responsive delivery are separate outcomes. Before declaring an operation blocked, inspect installed APIs and established project patterns; a version-specific metadata repair needs its own recovery/rehearsal plan and must not revive the retired generic SQL organizer. Where installed, `migration:check-library` checks supplied native expectations/readbacks without writes; see `docs/migration-review.md`.

Inspect article headings, paragraphs, lists, credits, galleries and blank blocks, not only wording/route counts. Where installed, `migration:check-editorial` supplies bounded Portable Text/HTML advisories and optional normalized text comparison; intentional poetry remains explicit. Never auto-rewrite ambiguous prose or call a clear scan editorial approval. Preserve source/history, dates/bylines and ordered media, then verify actual native save/reload/publication and the rendered route after normalization.

Resume from the existing source capture, operator plan and phase receipts. Separate native importer ownership from supplemental prepared-media mapping; reconcile native operation status and current destination IDs/revisions before retrying uncertain writes. Do not reset a populated target or blindly reimport to bypass a missing receipt. Link exclusions/conflicts and refresh the existing checkpoint at promotion, without a second orchestration system.

### Gallery migration acceptance

For galleries, distinguish the Media Library assets, album/image membership and order, the editing workflow, and public presentation. Inspect the installed EmDash version: native Portable Text gallery blocks support bulk media selection and contextual captions/alt; image repeater support is version-dependent. Do not assume a separate `gallery` schema field exists or install a plugin just because an older source says native galleries are unavailable.

- Map every source attachment ID/key/URL to a canonical target media ID/provider reference. Copying files into `public/` and rendering them through a static URL map does **not** register them in the Media Library. Preserve the mapping, original order, contextual metadata, covers, locales, and intentional repeated positions.
- Trial one complete album in the editor: select/upload multiple images, reorder, edit captions/alt, save, reload, preview, and publish. Verify that a newly selected CMS image appears on the public page without editing code. Raw JSON text fields, WordPress marker strings inside image fields, and manual numeric position fields are not sufficient gallery-editor acceptance.
- Use one canonical editable gallery source. For repairs, retain the old payload as a recovery snapshot, fence writes against concurrent edits, and migrate through supported schema/content/media APIs. A seed edit does not change the schema of an existing instance.
- Reconcile album/image counts and ordered source identities, and verify every media reference and available target file. Store the actual source URL or storage key alongside the native reference: Cloudflare media IDs can differ from storage filenames. Check actual rendered preview/full-image URLs, not only Media Library API URLs. Report unresolved references explicitly; never substitute unrelated stock/fallback photos to conceal an unresolved gallery image.
- Test the largest real album before selecting a single gallery block versus separate image records and an album manager. Shared frontend components and lightboxes do not fix bulk editorial workflows. Code deployment and remote media/content transfer remain separate operations.
- For mixed portrait/landscape albums, use the starter's uncropped justified rows as the public default, with lazy previews and PhotoSwipe. Preserve source and keyboard order; avoid filling gaps by cropping artworks or reordering photos. Trial the final incomplete row, captions, and desktop-to-mobile resizing inside the real page container. Fixed columns remain an explicit component option, and the non-JavaScript fallback must retain every image and its full-image link. See `docs/gallery-workflow.md` for the reusable component contract.

See the starter's `audit/gallery-evaluation-and-repair-plan.md` and `audit/gallery-migration-case-study.md` for the evaluated options and the legacy WordPress migration pilot findings; those audits are evidence, not a mandatory client schema.

Compare counts by source post type and proposed collection, locale, and status; inspect representative translation groups across every source language as well as Gutenberg, Classic Editor, shortcode, and page-builder content. For each content candidate, verify required fields, ordering, relationships, taxonomy assignments, source identifiers, and intended routes. Create or edit representative entries in EmDash and confirm the public Astro loop renders the updated data. Check images, rewritten URLs, alt text, authors/bylines, taxonomies and their translations, locale-specific menus/settings where applicable, and every old URL that needs a redirect. Confirm translations are linked in EmDash, keep their intended per-language publication states, and verify fallback behavior. WordPress `pending`, `private`, `future`, `trash`, and unknown statuses may import as drafts; review before publishing. WordPress scheduled dates and visibility rules are not reconstructed.

For a partial retry, inspect the import results and slugs. Existing entries match on collection, slug, and locale, not WordPress ID, so a changed slug can create a duplicate. Consult `docs/importer-fidelity-matrix.md` for runtime-verified behavior on blocks, SEO overrides, and retry non-synchronization. Keep the source and backup until the migrated site is verified and rollback is no longer needed.

### Automated Migration Acceptance & Content Reconciliation
Run `npm run migration:verify -- --scope full --manifest audit/url-inventory.json` to verify:
1. Every legacy URL disposition (200 retained, 301 redirected without loops, or 410 removed).
2. Canonical URLs, robots tags, and `<title>`/description metadata.
3. Zero broken internal links, missing images, unrendered Gutenberg comments, or raw shortcodes.
4. Content inventory reconciliation: proving that source vs target entity counts match by type, locale, and status, and relationships are preserved (`docs/migration-content-inventories.md`).
5. Before final DNS switchover, execute the pre-cutover content freeze and snapshot delta reconciliation per `docs/migration-cutover.md`.

The importer transfers content, not the WordPress theme, PHP templates, public URL routing, form behavior, widgets, or plugin workflows. Do not call a selective manual reconstruction a complete migration. Report the content-candidate register, import counts by source and target type, skipped/failed items, unresolved fields or candidates, media work, source-to-target identifiers, and behavioral replacements before handing off to Astro implementation. Include the route inventory, repeatable content types, and verified purpose of meaningful media/links in that handoff; the Astro design skill uses these alongside full-page visual references to build and check every route.

### Post-import handoff

After importing content and preparing media, report the outcome in chat and continue with the recommended preparation; this is an adaptable example, not a menu to wait on:
> **WordPress content import complete**
> - **Imported:** [counts by source and target type; skipped or failed items]
> - **Still open:** [unresolved fields or content candidates, media work, behavioral replacements]
>
> Next is the post-import preparation, in this order:
> 1. **Clean admin forms:** turn WordPress custom fields and repeaters into clear EmDash admin forms (`emdash-content-modeling`).
> 2. **Verify media:** check image dimensions, alt text, captions and native media references; use the manifest-driven preparation/ingestion workflow where needed (`media:migrate-wp`).

Do both steps before Stage 4 art direction. The Stage 3 gate in `new-site-workflow` requires every content candidate to be classified, and styling raw imported data designs against shapes that the cleanup then changes. Defer media verification only when the user asks for that, and record it as deferred with its owner. Ask a question only when a consequential choice is open, for example which of two models a repeated element should become.

## Forms: classify before replacing

Do not migrate WordPress forms as third-party embed widgets or iframes. Use accessible native HTML and the site's Tailwind design tokens/components; the first-party forms plugin's server-rendered Astro `Form`/`FormEmbed` components are eligible native rendering. During the audit, inspect each form's actual configuration and workflow, not just the visible fields or plugin name. Inventory every contact CTA separately: record its label and location, whether it opens a popup/modal, reveals an inline form, navigates to a contact page, or directly opens email, and implement and verify that observed interaction. Never replace a form or popup CTA with a `mailto:` link unless direct email is the source behavior or the client explicitly chooses it.

| Tier | Use when | Default replacement |
| --- | --- | --- |
| **1 — simple** | Contact/inquiry form; validation is field-local; no submission history, cross-submission rules, inventory, hard cap, or client inbox is needed. | Native Astro `<form>` posting directly to a client-owned, currently suitable form-to-email SaaS. No application DB writes. |
| **2 — stateful** | Hard quotas, deduplication, spot/inventory counts, conditional server validation, submission lifecycle, searchable client inbox, or export is required. | Evaluate the opt-in `@emdash-cms/plugin-forms` against every required behavior on the released version and target runtime. Use its native rendering and inbox when verified; otherwise use the custom Astro Action/EmDash collection recipe for uncovered requirements. Enforce quota and dedupe atomically; don't use a non-atomic count-then-insert as the authority. |

For capped registrations, read the native-plugin selection and release acceptance guidance in [`references/forms.md`](references/forms.md#tier-2-choose-native-plugin-or-custom-workflow) before choosing a backend. Submission limits proposed in EmDash #4420 are pending release and verification, not an available capability certified by Baseline. Keep the plugin optional and preserve existing providers; do not install a prototype or build a parallel capacity counter merely to prepare for the release.

Use these heuristics: inspect Gravity Forms/WS Form/WPForms/Contact Form 7 settings, add-ons, conditional rules, notification recipients, export/history needs, and integrations. Ask whether the rule depends on other submissions or whether the client must retrieve/manage records later. A visual counter or “limit submissions” option alone is not enough to classify it—determine whether it is a real server-enforced cap. If every submission only sends an email and disappears, keep it Tier 1 even if the form has several fields. If there is payment, file upload, sensitive data, signatures, CRM ownership, or an external system acting as the source of truth, stop and document that integration separately instead of forcing it into either tier.

Read [`references/forms.md`](references/forms.md) for the native form, Astro Action, EmDash collection, quota/deduplication, email, privacy, and CSV export recipes. For a Tier 1 form, ask the client which provider they prefer before implementation; if they have no preference, compare suitable current services and present the tradeoffs for a choice. Do not infer consent to a provider from an example in the reference. Before coding, check the current Astro Actions guide and EmDash seed, collection, content, and REST API docs. The REST API OpenAPI document from the target EmDash site is authoritative for exact request and response schemas. Do not invent a universal `ctx.db`, Astro Action database binding, SQL adapter API, or undocumented EmDash helper.

## Image-quality diagnosis and recovery

Before blaming import optimization for softness, compare decoded oriented pixels and native dimensions with the actual export originals; file hashes may differ only because metadata was stripped. Search for larger originals versus WordPress derivatives, measure rendered width and pixel density, and inspect the browser's selected responsive source. Preserve small originals without enlargement or repeated lossy encoding. Keep official logo artwork/colors and suitable local grounds; readable locale-specific alt text should use verified source context, never invented pictured identities/action. Apply content corrections through APIs with backups/revision checks while preserving media identities, captions and order. See docs/reusable-public-patterns.md when using this starter's image preparation.

Form failures should preserve allowlisted non-secret answers in private short-lived sessions, expose reason-specific localized feedback and field links, and align native/server date formats. Put fees/documents/preparation before forms at mobile widths. Treat this separately from the agreed storage/email-provider workflow; recovery utilities alone do not deliver or store submissions.

## Engineering verification loop

Run the verification sequence in the site's `AGENTS.md` (*Verify and hand off* on the EmDash foundation, *Verification and release* on generated static sites) before handoff; `new-site-workflow` holds the full sequence and its reasons. Check each command against `package.json` first, and do not add CMS tooling to satisfy an unavailable command.
