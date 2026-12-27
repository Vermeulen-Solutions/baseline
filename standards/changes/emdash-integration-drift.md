---
bump: patch
platforms: [emdash, static]
areas: [tooling, skills, docs]
adoption: sync
visible: no
database: no
---

# Align EmDash 1.8.0 runtime, scripts, skills, and docs across all integration surfaces

Fixes concrete EmDash 1.8.0 integration drift found by an end-to-end audit against the installed `emdash@1.8.0` and `@emdash-cms/auth@1.8.0` packages:

- **CSP `__Host-` session cookies:** `src/lib/content-security-policy.ts` now skips CSP on `__Host-astro-session`, `__Host-emdash_session`, and `__Host-emdash-edit-mode` cookies used by EmDash 1.8.0 production HTTPS builds so signed-in editors are not blocked when `CSP_MODE` is enabled.
- **Normalized media thumbnails & segment-safe storage keys:** `src/plugins/editorial-order/` adds `orderImageUrl()` to resolve EmDash 1.8.0 normalized local media payloads (`previewUrl` / `meta.storageKey` / `src` / `url`) instead of reading a removed `.url` field; `src/lib/photo-gallery.ts` adds `localMediaFileUrl()` (segment-encoding valid multi-segment storage keys while rejecting traversal segments) plus `previewUrl` fallback, also used by `src/components/EditorialImage.astro`.
- **Route error handling & multilingual `/llms.txt`:** `src/pages/[slug].astro`, `src/pages/posts/[slug].astro`, `src/pages/index.astro`, `src/pages/posts/index.astro`, `src/pages/category/[slug].astro`, `src/pages/tag/[slug].astro`, and `src/pages/llms.txt.ts` rethrow `getEmDashEntry()` / `getEmDashCollection()` query errors before setting cache hints or rewriting `/404`, and `src/pages/llms.txt.ts` encodes `entry.id` per path segment so locale-prefixed IDs preserve slashes.
- **Database and admin API scripts:** `scripts/cms-admin-metadata.mjs` sends `widget: ""` when clearing a field widget (matching EmDash 1.8.0 `updateFieldBody`'s `z.string().optional()`), respects `XDG_CONFIG_HOME`, `customHeaders`, `EMDASH_HEADERS` (ignoring blank/whitespace lines and shielding reserved protocol headers), and `EMDASH_TOKEN` ahead of dev-bypass on loopback servers; `scripts/upload-prepared-media.mjs` trims blank lines in `EMDASH_HEADERS`; `scripts/cms-roundtrip.mjs` reads all `Set-Cookie` headers and sends partial `data` patches; `scripts/db-seed-safe.mjs` cleans `_emdash_revision_prune_queue`, `_emdash_content_references`, `_emdash_entry_locks`, `_emdash_rooms`, `_emdash_room_updates`, `_emdash_comments`, `_emdash_comment_reactions`, `_emdash_editorial_threads`, and `_emdash_editorial_comments` on `--reset`; `scripts/db-export-seed.mjs` also guards `validation.targetCollection` reference fields; `scripts/check-editorial-content.mjs` honors `EMDASH_SITE_URL`; and `scripts/create-mcp-token.mjs` removes stale `EmDash 1.3` wording.
- **Skills and docs:** removes nonexistent `npx emdash plugins add`, `--d1` on `mcp:token`, `settings:write` (corrected to `settings:manage`), and kebab-case field-slug claims; updates local `auth.json` key format (`path:<project root>#<origin>`), Astro/Node pin numbers in `docs/edge-cache-lifecycle.md`, and the `__Host-` session/auth cookie transition behavior in `docs/emdash-1.8-upgrade.md` and `docs/emdash-overlap.md`.

## For sites

Run `npm run sync:baseline` (or take the next Baseline standards release) to receive the updated `src/lib/content-security-policy.ts`, `src/lib/photo-gallery.ts`, `src/components/EditorialImage.astro`, `src/plugins/editorial-order/`, scripts, skills, and docs. Existing EmDash sites with custom routes or `/llms.txt` should ensure `getEmDashEntry()` and `getEmDashCollection()` errors are rethrown and locale-prefixed `entry.id` segments are encoded individually.
