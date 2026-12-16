# Media Library Preparation, Galleries & Image Quality

Read this reference when preparing WordPress media uploads (`media:migrate-wp`), migrating photo galleries/albums, or diagnosing blurry or mis-oriented images on migrated routes. See `../SKILL.md` for content import and collection modeling.

## Media Library preparation, ingestion & reference verification

Audit imported assets and unresolved attachment markers separately from filenames. A WordPress suffix such as `-scaled` is not evidence that an original can be renamed or deleted. A copied public URL does not by itself establish Media Library ownership or an editable native field reference.

Before public handoff:

1. Follow `docs/image-delivery.md`: inventory with `npm run media:migrate-wp -- --source <uploads-path> --source-id <stable-id> --metadata <reviewed-attachments.json> --out .emdash/backups/wp-plan-001`. Metadata uses the version-1 attachment projection, not raw WXR/REST payloads. Review `manifest.json`; planning performs no CMS requests.
2. Prepare with the same source/ID/metadata plus `--prepare --out .emdash/backups/wp-prepared-001`. Review `plan.json`, `prepared.json`, quarantines and archived originals. Do not infer renames/deletions from suffixes; equal bytes do not collapse distinct attachment/locale metadata. Use a new destination except for an explicit identical `--prepare --resume`.
3. Ingest only into the selected local instance with `--apply-local --stage .emdash/backups/wp-prepared-001 --url <loopback-url>` and securely supplied `EMDASH_TOKEN`. Verify actual returned media IDs, storage keys, metadata and bytes. Folder creation and filename cleanup are not supplied by this pipeline.
4. Map source attachments to native references through supported content APIs with fresh revisions, preserving field/locale, captions and order. Verify the real Media Picker and public rendering; do not write internal CMS tables or invent media object shapes.
5. For Cloudflare, `--stage-r2 --stage .emdash/backups/wp-prepared-001 --out .emdash/backups/r2-stage-001` creates `objects/` and `staging.json` after verified ingestion. Use the image-delivery runbook's explicit config/environment/account/bucket `media:sync-r2` plan/apply commands with that receipt and a private apply journal. R2 upload does not transfer CMS records; cloud acceptance remains separate.

## Gallery migration acceptance

For galleries, distinguish the Media Library assets, album/image membership and order, the editing workflow, and public presentation. Inspect the installed EmDash version: native Portable Text gallery blocks support bulk media selection and contextual captions/alt; image repeater support is version-dependent. Do not assume a separate `gallery` schema field exists or install a plugin just because an older source says native galleries are unavailable.

- Map every source attachment ID/key/URL to a canonical target media ID/provider reference. Copying files into `public/` and rendering them through a static URL map does **not** register them in the Media Library. Preserve the mapping, original order, contextual metadata, covers, locales, and intentional repeated positions.
- **Alt text fidelity across deduplicated assets:** preserve explicit empty `alt=""` on decorative images, never substitute a filename as alt text, flag any generated fallback alt text in the migration report, and retain per-occurrence alt text and placement identity when several usages share one deduplicated uploaded asset.
- Trial one complete album in the editor: select/upload multiple images, reorder, edit captions/alt, save, reload, preview, and publish. Verify that a newly selected CMS image appears on the public page without editing code. Raw JSON text fields, WordPress marker strings inside image fields, and manual numeric position fields are not sufficient gallery-editor acceptance.
- Use one canonical editable gallery source. For repairs, retain the old payload as a recovery snapshot, fence writes against concurrent edits, and migrate through supported schema/content/media APIs. A seed edit does not change the schema of an existing instance.
- Reconcile album/image counts and ordered source identities, and verify every media reference and available target file. Store the actual source URL or storage key alongside the native reference: Cloudflare media IDs can differ from storage filenames. Check actual rendered preview/full-image URLs, not only Media Library API URLs. Report unresolved references explicitly; never substitute unrelated stock/fallback photos to conceal an unresolved gallery image.
- Test the largest real album before selecting a single gallery block versus separate image records and an album manager. Shared frontend components and lightboxes do not fix bulk editorial workflows. Code deployment and remote media/content transfer remain separate operations.
- For mixed portrait/landscape albums, use the starter's uncropped justified rows as the public default, with lazy previews and PhotoSwipe. Preserve source and keyboard order; avoid filling gaps by cropping artworks or reordering photos. Trial the final incomplete row, captions, and desktop-to-mobile resizing inside the real page container. Fixed columns remain an explicit component option, and the non-JavaScript fallback must retain every image and its full-image link. See `docs/gallery-workflow.md` for the reusable component contract.

See the starter's `audit/gallery-evaluation-and-repair-plan.md` and `audit/gallery-migration-case-study.md` for the evaluated options and the legacy WordPress migration pilot findings; those audits are evidence, not a mandatory client schema.

## Image-quality diagnosis and recovery

Before blaming import optimization for softness, compare decoded oriented pixels and native dimensions with the actual export originals; file hashes may differ only because metadata was stripped. Search for larger originals versus WordPress derivatives, measure rendered width and pixel density, and inspect the browser's selected responsive source. Preserve small originals without enlargement or repeated lossy encoding. Keep official logo artwork/colors and suitable local grounds; readable locale-specific alt text should use verified source context, never invented pictured identities/action. Apply content corrections through APIs with backups/revision checks while preserving media identities, captions and order. See `docs/reusable-public-patterns.md` when using this starter's image preparation.
