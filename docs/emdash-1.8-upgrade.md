# Upgrading to EmDash 1.8.0

Upgrades Baseline from EmDash 1.7.1 to 1.8.0 (`emdash` and `@emdash-cms/auth` pinned to `1.8.0`). Two core migrations are added (`101_verify_setup_owner_email` and `102_comments_content_order_index`) with no new or altered tables (`standards/emdash-1.8.0-database-tables.json` keeps the same 74 core tables and digest as 1.7.1). On a site that uses Cloudflare Workers, update `@emdash-cms/cloudflare` to `1.8.0` alongside `emdash` so core, auth and the adapter resolve one matching version. Baseline keeps `@astrojs/cloudflare` 14 and Wrangler for this release; the `@astrojs/cloudflare` 15 and `cf` CLI migration remains a separate step (`docs/cloudflare-cli.md`).

For a release audit and deployment runbook, follow [production deployment](production-deployment.md) and `.agents/skills/new-site-workflow/references/site-maintenance.md`. For a Cloudflare site, export a local D1 copy (`npm run db:export-d1`), record a D1 Time Travel bookmark before deploying, and run `npm run db:rehearse` locally first.

## Breaking changes and required site edits

- **Split hook imports (`emdash/ui/hooks`).** `EmDashHead`, `EmDashBodyStart` and `EmDashBodyEnd` are exported from the dedicated `emdash/ui/hooks` subpath (still re-exported from `emdash/ui` in 1.8.0 for compatibility). UI components such as `WidgetArea` remain in `emdash/ui`. Update `src/layouts/Base.astro` (already updated in Baseline). Note that `page:metadata` hook callbacks must return an array (`PageMetadataContribution[]`); Baseline's `src/plugins/baseline-metadata/index.ts` already returns an array.
- **Setup routes closed after completion (HTTP 404).** Once setup is complete (`isSetupKnownComplete()` after `GET /_emdash/api/setup/status`), setup-only routes (`/_emdash/api/setup`, `/_emdash/api/setup/admin`, `/_emdash/api/setup/admin/verify`) answer with HTTP `404` JSON `NOT_FOUND` instead of `400 SETUP_COMPLETE`, and production external-auth builds omit the passkey admin setup endpoints altogether. Scripts, monitors and `scripts/check-hosted-auth.mjs` now accept `404 NOT_FOUND` on completed 1.8.0 targets (and `404` on non-passkey external-auth bootstrap targets) while preserving `400 INVALID_STATE` when passkey setup is open.
- **Dev-bypass routes removed from production builds.** `/_emdash/api/setup/dev-bypass`, `/_emdash/api/auth/dev-bypass`, `/_emdash/api/setup/dev-reset` and `/_emdash/api/dev/emails` are no longer injected outside `astro dev`, so production builds return `404` instead of `403`.
- **`__Host-` session and auth cookie prefixes on HTTPS.** On production builds, the Astro session cookie switches to `__Host-astro-session` (`Secure; Path=/`, no `Domain`), and on HTTPS origins (`https:` `SITE_URL` / request protocol) auth cookies such as OAuth state and setup nonce also switch to `__Host-` prefixes. Draft preview uses the `_preview` query parameter rather than a preview cookie, and `emdash-edit-mode` remains unprefixed. Any custom Cloudflare WAF, Transform, CSP or Cache bypass rule matching old bare session/auth cookie names (beyond Baseline's generic `Cookie` header check in `src/lib/cloudflare-cache-provider.mjs` and the updated `SIGNED_IN` matcher in `src/lib/content-security-policy.ts`) must recognize `__Host-` prefixes. EmDash 1.8.0 includes a one-release transition (`adoptUnprefixedSessionCookie` / `readUnprefixedFallback`) that adopts existing unprefixed session cookies onto `__Host-astro-session` automatically; verify fresh HTTPS sign-in and keep rules updated before the fallback is removed in a future release.
- **Dark/light root classes for EmDash `<Image>`.** EmDash 1.8 scopes light/dark image switching on `emdash/ui`'s `<Image>` (internally `EmDashImage.astro`, distinct from Baseline's URL helper `src/components/EmDashImage.astro`) to `:where(:root.dark)` and `:where(:root.light)` classes on `<html>`. Baseline's `src/layouts/SiteShell.astro` and `src/lib/theme.ts` now mirror the `dark` and `light` classes on `<html>` alongside `data-surface`. Sites copying those files should take both updates so dark-mode responsive images toggle immediately.

## Opt-out defaults kept in Baseline

- **`<meta name="generator" content="EmDash 1" />`.** Rendered by `<EmDashHead>` unless a site opts out with `generator: false` in `emdash(...)` in `astro.config.mjs`.
- **404 request logging (`notFoundLog`).** Enabled by default in 1.8.0 (recording non-asset 404 paths in the database so Redirects can surface frequent misses). Sites on tight D1 write budgets or relying purely on edge analytics can disable it with `notFoundLog: false` in `emdash(...)`.

## Other behavior to know

- **Blurhash placeholders on `<Image>` and `<EmDashImage>`.** Built-in image components emit a small module script (`clearImagePlaceholders`) that clears `data-emdash-placeholder` after image load and on `astro:page-load`. Baseline's strict public CSP helper (`src/lib/content-security-policy.ts`) ignores `/_emdash/*` and already permits bundled Astro module scripts.
- **Admin security headers.** EmDash now sends `X-Frame-Options: DENY` and `Cache-Control: private, no-store` on `/_emdash/*` admin responses directly.
- **Manual route cache purge.** Settings -> Cache and `npx emdash cache invalidate` purge the configured route cache on demand; on Workers using Baseline's `cloudflare-cache-provider.mjs`, remember that anonymous per-build HTML in `caches.default` still expires at each route's `maxAge` (typically 300-3600s).
- **Workers Free bundle fit and sandboxing.** EmDash 1.8 trimmed the core bundle to stay under the Cloudflare Workers Free 3 MiB gzipped script ceiling. Sites using `@emdash-cms/sandbox-workerd` should align on `0.9.11` for 1.8.0.
- **Stricter seed content validation.** `validateSeed` now validates seed entry `data` values against each collection's declared field definitions (matching `type` and validation constraints rather than accepting arbitrary shapes).
- **Noninteractive migration fingerprint.** `npx emdash migrate` requires `--expected-target-fingerprint <digest>` when applying noninteractively (the first dry check prints the target SHA-256 fingerprint).
- **Renovate pin note.** Keep `"rolldown"` held in `.github/renovate/site.json5` (Astro 7's internal bundler override can mismatch upstream upgrades until certified together).

## Reviewed adapters

Baseline code that touches EmDash behavior is listed in [the overlap register](emdash-overlap.md). Reviewed against 1.8.0:

- `src/layouts/Base.astro` imports `EmDashHead`, `EmDashBodyStart` and `EmDashBodyEnd` from `emdash/ui/hooks`, and `WidgetArea` from `emdash/ui`.
- `src/lib/cloudflare-cache-provider.mjs`, `src/lib/private-safe-memory-cache.mjs` and `src/middleware.ts` check `Cookie` headers generically without hardcoding bare session/auth cookie names, and handle 404 rewrites cleanly.
- `scripts/emdash-reviewed.mjs` moves `REVIEWED_EMDASH` to `1.8.0` with `standards/emdash-1.8.0-database-tables.json`.
- `scripts/check-hosted-auth.mjs` preserves `1.3.0`-`1.7.1` contracts and adds `1.8.0` `404 NOT_FOUND` completed-setup and external-auth bootstrap handling.
- `src/plugins/baseline-metadata/index.ts` returns `PageMetadataContribution[]` cleanly from `page:metadata`.

## Optional forms

Rehearsed target moves to `@emdash-cms/plugin-forms@0.2.17` on EmDash `1.8.0` (`@cloudflare/kumo` `2.19.0`). See [forms adoption](forms-adoption.md).

## Evidence for this upgrade

Run locally on Windows with Node.js 26.13.1 (and Node.js 24.22.3 for the Playwright visual renderer) against `emdash@1.8.0` and `@emdash-cms/auth@1.8.0` on Node/SQLite and local media:

- `npm ls emdash` and `npm ls @cloudflare/kumo` show one copy each (`emdash@1.8.0`, `@cloudflare/kumo@2.19.0`); `npm run sync:emdash-skills -- --check` reports the mirrored skills current. `npx emdash seed --validate seed/seed.json` reports valid.
- Existing database: a copy of a starter database seeded with `emdash@1.7.1` (99 applied migrations ending `100_options_prefix_index`, 89 tables, 273 indexes) was migrated with `npx emdash migrate --expected-target-fingerprint ...`. Both `101_verify_setup_owner_email` and `102_comments_content_order_index` applied (`101` total applied migrations); tables remained 89 and indexes 273; `PRAGMA integrity_check` returned `ok` with 0 foreign-key errors; no row count changed outside `_emdash_migrations`; `npx emdash migrate --check` then passed (`Pending: none`). Against the release build, `/`, `/posts`, `/posts/welcome`, `/about` and `/_emdash/api/health` (`1.8.0`) returned `200`, both dev-bypass routes returned `404`, and `checkHostedAuth` passed both before setup completion (`400 INVALID_STATE`) and after completion (`404 NOT_FOUND`).
- On that migrated disposable copy, `npm run audit:html` passed across 9 SSR responses (`1103.6ms`).
- Rehearsals: `check:emdash-current` (12/12 checks), `rehearse:importer`, `check:cache` (9/9 checks) and `node tests/forms.integration.mjs` (8/8 checks against `@emdash-cms/plugin-forms@0.2.17`) passed.
- `npm run verify` (`806` unit tests, `178` rehearsal tests, lint, CSS, art-direction, i18n-facts, design:tokens and `astro check`), `npm run build`, `npm run check:dev-tools`, `npm run test:profiles` (`static`: 418 tests, `static-sveltia`: 419 tests) and `npm run standards:check -- --base origin/main` passed.
- Windows visual suite (`npm run test:visual` on Node.js 24.22.3): `130 passed`, `50 skipped` (viewport/mode-scoped specs), `0 failed` across 390, 768 and 1440 (`8.6m`), including all page captures/reference comparisons and `primitives.spec.mjs` root typecheck.

Sources: [EmDash 1.8 announcement](https://emdashcms.com/blog/emdash-1-8), [core 1.8.0 release](https://github.com/emdash-cms/emdash/releases/tag/emdash%401.8.0), [update guide](https://docs.emdashcms.com/deployment/updating/), [Cloudflare deployment](https://docs.emdashcms.com/deployment/cloudflare/).
