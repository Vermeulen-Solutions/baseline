# EmDash 1.7 upgrade

The EmDash foundation now pins `emdash` and its directly used `@emdash-cms/auth` to **1.7.1**. Core brings matching admin, blocks and Gutenberg conversion packages at 1.7.1; `@cloudflare/kumo` stays at 2.19.0. Astro stays on the 7.4 line. Static/Sveltia projects do not acquire CMS or forms dependencies. Baseline goes straight to 1.7.1 rather than 1.7.0: the patch release adds one small migration and fixes, among others, Cloudflare image crops, CLI logins against local servers and contributor saves racing a publish. The [1.6 guide](emdash-1.6-upgrade.md) is retained as history; its rules still apply unless this page says otherwise.

## Existing sites

Adopt this as a reviewed dependency and source update, preserving site-owned configuration, content, translations, plugins and calibration. **This release migrates the database twice.** `099_editorial_comments` adds the tables `_emdash_editorial_threads` and `_emdash_editorial_comments` with five indexes. `100_options_prefix_index` adds one index (`idx_options_name_nocase`) on SQLite and D1 only. Both run under the default `auto` migration mode, and no existing table or row changes. Capture the configured database with its media and encryption-key recovery references first, and rehearse against an isolated restore as for 1.6. Never reset a database to repair upgrade or authentication issues.

- **Update the whole graph together.** Pin `emdash` and `@emdash-cms/auth` at 1.7.1. Workers sites pin `@emdash-cms/cloudflare@1.7.1`, which requires exactly core 1.7.1 and Kumo 2.19.0. An `@emdash-cms/sandbox-workerd` runner moves to **0.9.10**, which depends on core 1.7.1 (0.9.9 goes with 1.7.0 and 0.9.8 with 1.6.0). `@emdash-cms/auth-atproto` now needs core 1.7.0 or later. Confirm one installed core copy with `npm ls emdash`. The 1.5 note on npm refusing with `ERESOLVE` from an installed graph still applies: uninstall the adapter, install core, then reinstall the adapter.
- **The sandbox runner's sharp and undici.** sandbox-workerd lists `miniflare` as an optional dependency with a caret range (`^4.20250408.0`), so the sharp, undici and ws versions come from whichever Miniflare the lockfile holds, not from the runner. A lockfile that resolved an older Miniflare keeps its sharp 0.35.2 after the runner moves. Run `npm update miniflare` with the runner update (current Miniflare depends on sharp 0.35.5, undici 7.30 and ws 8.23), then check `npm ls sharp undici ws`.
- **Plugins that render admin UI still need Kumo exactly 2.19.0.** Forms moves to **0.2.16** (0.2.15 stops form changes and submission counts overwriting each other; 0.2.16 fixes CSV exports, `accept` checks on file fields and the accessible names of radio and checkbox groups). Field Kit, AI Moderation and AI Search move with core as before.
- **Workers: switch `src/worker.ts` to the class entry point.** See [Workers entry point](#workers-entry-point). Without it, scheduled publishes still publish, but pages EmDash caches in Workers Cache are not purged by them.
- **Development endpoints answer only under `astro dev`.** See [Development endpoints](#development-endpoints). A site whose own scripts call `/_emdash/api/setup/dev-bypass`, `auth/dev-bypass`, `setup/dev-reset`, `dev/emails`, `dev/scheduled-tasks` or `typegen` against a built server must run them against `astro dev` instead.
- **Cloudflare Access sites.** New accounts are stored with a lowercase email, so people whose Access email has capitals can sign in for the first time. The setup and passkey routes (`/_emdash/api/setup/admin`, `setup/admin/verify` and the OAuth sign-in routes) answer `400 NOT_SUPPORTED` outside `astro dev`, because Access creates the users; keep `autoProvision` on until the first admin has signed in. If members of the directory can create or rename groups, set `matchGroupsBy: "id"` in `access({...})` and key `roleMapping` by group ID; the `[cf-access] Identity from Access` log line shows each group's `id`. The OAuth consent page now checks Access on every request.
- **Set `siteUrl` on sites behind a proxy, and sign in from that host.** GitHub, Google and Microsoft sign-ins are now bound to the browser and host that started them: a sign-in started on `www.` when `siteUrl` is the bare domain fails with `invalid_state`. The OAuth consent page rejects a form posted across origins, so a site whose proxy terminates HTTPS must set `siteUrl` (or `EMDASH_SITE_URL`) to the public address. On Cloudflare, 1.7.1 no longer reads `X-Forwarded-For` when `CF-Connecting-IP` is missing; list a proxy's header in `trustedProxyHeaders` if requests reach the Worker without it.
- **Scripts that address entries by slug on multilingual sites.** A change addressed by a slug that exists in more than one locale now fails with `AMBIGUOUS_LOCALE` (400) unless it names a locale. The CLI's `content delete`, `publish`, `unpublish`, `schedule` and `restore` accept `--locale`; changes addressed by ID are unaffected.
- **Stored URLs with other schemes.** The `src`, `url` and `previewUrl` of image and file values now accept only `http:`, `https:` and paths. Existing entries are not changed and still render, but saving or duplicating one fails until the field is corrected. Templates that put an older stored URL into an `href` pass it through `sanitizeHref()`; Baseline's starter does not render such fields.
- **CLI logins against local servers** (1.7.1). `emdash login` for a `localhost`, `127.0.0.1` or `[::1]` URL now applies to that exact port. The first command against a local URL moves an existing login to it; to use another local port (a `db:local-copy` server next to the normal one, for example), run `emdash login --url <url>` for it. The CLI also follows redirects only on the same origin, so pass the final URL (`https://www.…` rather than `http://…`).
- **Sites in `check` migration mode** apply `099` and `100` with `emdash migrate` before the new build can initialize; in `manual` mode the 1.7.1 index is optional.

After deployment, `GET /_emdash/api/health` reports the running version. Record a D1 Time Travel bookmark before a Workers deployment as before; see [Cloudflare recovery](cloudflare-backup-restore.md), and rehearse with `npm run db:export-d1` and `npm run db:rehearse`. For a Node site, copy the database and run `npx emdash migrate --status --database <copy>`, then `npx emdash migrate --database <copy> --expected-target-fingerprint <fingerprint>`, after `npm run build` has written `.emdash/migrations.json`.

## Template changes

Baseline's starter pages need no change for 1.7. Two site-owned files may:

### Workers entry point

Scheduled Workers Cache purges need EmDash's new `EmDashWorker` class as the Worker's default export. Replace the object-style default export in `src/worker.ts` with:

```ts
export {
	EmDashWorker as default,
	EmDashRoom,
	EmDashRoomSite,
	PluginBridge,
} from "@emdash-cms/cloudflare/worker";
```

`PluginBridge` is harmless without sandboxed plugins, and `EmDashRoomSite` is needed only with co-editing, but exporting both keeps the file the same on every site. A site with its own `fetch` or `scheduled` handler extends the class instead:

```ts
import {
	createScheduledHandler,
	EmDashRoom,
	EmDashRoomSite,
	EmDashWorker,
	handleRoomUpgrade,
	PluginBridge,
} from "@emdash-cms/cloudflare/worker";

export { EmDashRoom, EmDashRoomSite, PluginBridge };

export default class extends EmDashWorker {
	async fetch(request: Request) {
		const upgrade = handleRoomUpgrade(request, this.env);
		if (upgrade) return upgrade;
		// The site's own routing
		return super.fetch(request);
	}

	async scheduled(controller: ScheduledController) {
		return createScheduledHandler({
			generalCron: "* * * * *",
			invalidateViaDefaultEntrypoint: true,
		})(controller, this.env, this.ctx);
	}
}
```

Leave out `scheduled` unless the site needs its own. When it is overridden, `generalCron` matches `triggers.crons` in the Wrangler config, and `invalidateViaDefaultEntrypoint: true` keeps the purge on the default entrypoint (Workers Cache purges are scoped to the entrypoint that makes them). The old object export with `scheduled: createScheduledHandler()` keeps working; it only misses the purge. `npx emdash doctor` recognises the class form and prints a migration hint for the object form. Deploy, then confirm with `wrangler tail` that the cron still fires.

With Baseline's `src/lib/cloudflare-cache-provider.mjs`, the purge reaches the wrapped route-cache provider (`cacheCloudflare()`). The anonymous HTML copies the provider keeps in `caches.default` are not tagged and still expire after their `maxAge`, as [edge cache lifecycle](edge-cache-lifecycle.md) describes.

### Content security policy and isolated HTML blocks

Isolated HTML blocks now render in a second sandboxed frame inside the block's frame. A site policy with `base-uri 'none'` stops them loading; Baseline's optional policy (`src/lib/content-security-policy.ts`) sends `base-uri 'self'`, which they accept. If a policy blocks the block's styles, the block stays 150 pixels tall. A site that enforces a policy and uses isolated HTML blocks checks one such block on a built page. Block scripts that messaged `top` use `parent.postMessage()`.

## Development endpoints

Before 1.7, EmDash treated any build whose `NODE_ENV` was not `production` as development. It now uses the `astro dev` command itself, for `auth/dev-bypass`, `setup/dev-bypass`, `setup/dev-reset`, `dev/emails`, `dev/scheduled-tasks`, `typegen`, the external-auth passkey fallback, the console email provider, the relaxed admin policy and `Server-Timing` on API responses. In a build they answer `403`.

Baseline's rehearsals were already shaped this way. `check:dev-tools`, `check:emdash-current`, `check:cache`, the Forms and metadata rehearsals, `audit:pilot` and the visual suite (`tests/visual/site.mjs`) complete setup under `astro dev`, then stop it and serve the release build; `rehearse:importer`, `workflow:replay`, `audit:cms-roundtrip` and `cms:admin-metadata` run against `astro dev` throughout. The ones run for this upgrade are listed under [Evidence](#evidence-for-this-upgrade). `media-migrate-wp.mjs --apply-local --dev-bypass` needs `astro dev`; against a built server, pass a token in `EMDASH_TOKEN`. To sign in to a local copy of production content (`db:local-copy`), the dev server is still the place.

## Behavior to know

- **Responsive images without `siteUrl`.** On pages rendered on demand, `<Image>` and `<Gallery>` from `emdash/ui` now produce resized WebP renditions and a `srcset` without a configured site URL: through sharp on Node, or through the Cloudflare Images binding (`IMAGES`, added by `@astrojs/cloudflare` with the default image service) on Workers. When the binding fails, for example after the Images Free plan's 5,000 monthly transformations, the original is served. Prerendered pages still need `siteUrl`. In Baseline this concerns the featured images in `PostListItem.astro`, `posts/index.astro` and `posts/[slug].astro`; Portable Text images go through Baseline's own `EditorialImage` pipeline as before. 1.7.1 makes Cloudflare renditions honour `fit` and `position`, so a `fit="cover"` image now crops on Workers as it did on Node.
- **Image endpoint on Node.** `/_image` limits concurrent transforms (`503` with `Retry-After` when too many wait), fetches remote images itself only from `image.domains` and `image.remotePatterns`, returns the original above 4,000 pixels for stored media, and serves an SVG opened directly as a download.
- **Route cache and images.** The route cache no longer stores `304` responses, or any response other than `200` from the image endpoint. `src/lib/media-edge-cache.mjs` already stores only `200`, so Baseline's edge copy is unchanged.
- **Edit mode is never cacheable.** Every response rendered with the toolbar's edit mode on is sent `Cache-Control: private, no-store`, including feeds and JSON routes, and on sites with `toolbar: false`.
- **API responses** in production no longer carry `Server-Timing`, and requests under an Astro `base` now get the same authentication and checks as unprefixed paths.
- **Saves that change nothing** (1.7.1) store no revision and keep `_rev`; **Publish now** no longer saves first when there are no edits. An automated test that relies on a no-op update to move `_rev` must change a field.
- **The visual editor** reads and saves rich text with the admin editor's schema, keeps block, span and link `_key`s, and leaves tables, galleries, embeds, videos and plugin blocks as they are. Links extended over neighbouring text are joined on the next save.
- **`emdash types`** types each blocks field as the union of its block types, matching `emdash-env.d.ts`; a generated name that clashed gets a number suffix (`PageContentBlock2`).
- **Content API for narrow roles.** Subscribers no longer see `_rev`, `version` or `draftRevisionId`, menu items linking to unpublished entries, or unresolved term assignments. `GET /_emdash/api/content/{collection}/authors` includes `email` only for admins. Public comment endpoints answer `404` for drafts and trashed entries.
- **Plugins.** `comment:beforeCreate` can change only `authorName`, `authorEmail`, `body` and `metadata`. Raw plugin routes that redirect after a write return `303`. Sandboxed `putMany()` on D1 commits in chunks of 100 (1.7.1). IPv6 visitors are counted per /64 network for reactions and rate limits, so comment `ipHash` values change for them.
- **Media uploads** (1.7.1) count the whole request body against `maxUploadSize` plus 64 KB and answer `413` beyond it.
- **WordPress imports** keep media alt text and captions, term parents and Polylang translations, list menus before the import and report skipped ones. Media imported before this release keeps its empty alt text.

## For editors

- **Editorial comments.** Staff can leave review threads on an entry, a field, a block or a passage of text: select text and choose **Comment**, or press Ctrl+Alt+M (⌘⌥M on a Mac). Threads are private to staff, never appear on the site, and can be resolved and reopened. Type `@` to mention someone; mentions and replies are emailed only when the site has an email provider. Contributors can comment without edit access; Editors and Admins can resolve and delete any thread.
- **Comments on the page.** In edit mode on the site, each editable element shows a badge with its open threads, and its comment button opens the conversation beside it, with **Open in admin**.
- **Dashboard.** Counts sit in one **Overview** card, **Recent Activity** is the main column and **Content** moves to the side on wide screens. With more than three collections, the extra **New** buttons move into **More**.
- **Avatars** draw from more colour palettes, so generated avatars change colour once after the update.
- **Fewer surprises when saving.** A new entry whose automatic slug is taken gets a number added instead of a save error, and publishing an unchanged draft no longer adds an empty revision (1.7.1).

Update a site's editor guide where it describes reviewing drafts; see [editor experience](editor-experience.md).

## Reviewed adapters

Baseline code that overlaps EmDash behaviour is listed in [the overlap register](emdash-overlap.md). Reviewed against 1.7.1: the media file route and `EmDashHead` are unchanged; the image endpoint's new `Cache-Control` applies only to images that are not EmDash media; the route cache's new refusal of `304` and non-`200` image responses matches `media-edge-cache.mjs`; the visual-editing comments page lives under `/_emdash/`, which the public policy and the speculation rules already skip; and the class Worker's purge calls the configured cache provider's `invalidate`, which Baseline's Cloudflare provider passes through to the wrapped provider.

`scripts/emdash-reviewed.mjs` now names 1.7.1, with `standards/emdash-1.7.1-database-tables.json` (74 tables: the 72 of 1.6.0 and the two editorial tables). `setup/admin/verify` keeps its session, setup-complete, state and nonce guard order, with one new first guard: a site that signs in through an external provider answers `NOT_SUPPORTED` outside `astro dev`. The hosted-auth probe accepts that answer for 1.7.1 and reports `externalAuth: true`, and keeps 1.6.0 in its reviewed list. `export-seed` now also exports media nested in Portable Text and repeater sub-fields as seed media references; `db:export-seed` still marks such candidates with its portability warning. Multipart `POST /_emdash/api/media` reads the body with the upload limit and answers `413` beyond it, and `GET /_emdash/api/media/{id}` is unchanged. Snapshots, ledgers and receipts written by a 1.6.0 adapter carry that identity and are refused by the 1.7.1 adapter; regenerate them rather than editing the identity.

## Optional forms

The evaluated target is `@emdash-cms/plugin-forms@0.2.16`, which requires Kumo 2.19.0 and core 0.38.0 or later. It remains opt-in: install the exact version, add `formsPlugin()` to the existing plugins array and render `<Form>` from `@emdash-cms/plugin-forms/ui`. See [forms adoption](forms-adoption.md).

## Evidence for this upgrade

Run locally on Windows with Node.js 26.13.1 against the installed 1.7.1 packages, Node/SQLite and local media:

- `npm ls emdash` and `npm ls @cloudflare/kumo` show one copy each (EmDash 1.7.1, Kumo 2.19.0); `npm run sync:emdash-skills -- --check` reports the mirrored skills current.
- Existing database: a copy of a starter database in the 1.6.0 state (last migration `098_user_last_login`) was migrated with `npx emdash migrate`. Both migrations applied; tables went from 87 to 89 and indexes from 168 to 174; `PRAGMA integrity_check` returned `ok` with no foreign-key errors; no row count changed outside `_emdash_migrations` and the new empty tables; `emdash migrate --check` then passed. The release build served `/`, `/posts`, `/posts/welcome`, `/about` and `/_emdash/api/health` (version 1.7.1) from that copy, and answered `403` to both dev-bypass routes.
- On that copy under `astro dev`, `audit:cms-roundtrip` saved, published, reloaded and restored a post title through its edit proxy.
- Rehearsals: `check:dev-tools`, `check:emdash-current` (role boundaries, edit locks, revision diff and restore, inline toolbar links), `check:cache`, the Forms rehearsal with 0.2.16, the metadata rehearsal and `rehearse:importer` pass. Two needed changes for 1.7: the editor rehearsal makes a real change before its stale-write check (a no-op save no longer moves `_rev`) and accepts a cleared image as absent rather than `null`; the importer rehearsal expects the new `skipped` count for menus.
- `npm run verify`, `npm run build`, `npm run test:profiles` and `npm run standards:check -- --base origin/main` pass.
- Afterwards the visual contract moved to Playwright 1.65.2 (same Chromium revision 1255). Under Node 24.22.3, `audit:pilot` then passed: build, site audit, modernize plan/apply/rollback and the schema budget on a seeded database. The Windows visual suite also ran:
  - Every page capture and every reference comparison matched unchanged at 390, 768 and 1440.
  - One run reached the ten-minute global limit, so the remaining 1440 tests ran as a second pass.
  - The only failure was the gallery root typecheck. Its `astro check` did not finish inside the 90 s cap, and alone it took 78 s with 0 errors. It is one of the two tests that time out under load.

Sources: [EmDash 1.7 announcement](https://emdashcms.com/blog/emdash-1-7), [core 1.7.0 release](https://github.com/emdash-cms/emdash/releases/tag/emdash%401.7.0), [core 1.7.1 release](https://github.com/emdash-cms/emdash/releases/tag/emdash%401.7.1), [Cloudflare adapter 1.7.0 release](https://github.com/emdash-cms/emdash/releases/tag/%40emdash-cms%2Fcloudflare%401.7.0), [update guide](https://docs.emdashcms.com/deployment/updating/), [Cloudflare deployment](https://docs.emdashcms.com/deployment/cloudflare/). Package pins and API behavior must be rechecked for later upgrades.
