---
name: emdash-production-cutover
description: Move an existing EmDash site on Cloudflare Workers from preview to its production custom domain, preserving admin access and corporate mail DNS. Configure Cloudflare Email Sending or native Astro contact forms when requested.
---

# EmDash production cutover

Use this skill only for the production domain transition of an existing Cloudflare Workers site. It is not the workflow for routine Worker code deployments. For initial hosting setup, Node-to-Cloudflare migration, or CMS data transfer, use `emdash-site-setup` first. Deploying code does not transfer CMS content.

Perform only the requested work. A domain cutover does not require replacing a working email provider or third-party form service. Preserve established form requirements and integrations; consult `wordpress-to-emdash-content` when classifying a migrated form. Read [Native contact forms](references/contact-forms.md) only when implementing or replacing a form.

The deployment agent owns the configuration and checks below within existing authorization. Prefer repository configuration, Wrangler and supported APIs; do not turn routine setup into dashboard homework. Ask only for missing access/inputs or genuinely unavailable actions. A bare `wrangler deploy` is not this workflow and does not run its verification tools automatically.

## Preflight and recovery

Inspect the repository and deployed configuration. Record the following in existing deployment notes, or `audit/production-cutover.md` when no suitable record exists:

- Cloudflare account, zone, Worker, and Wrangler environment; installed Astro, Cloudflare adapter, EmDash, and Wrangler versions. Confirm the running EmDash version from `GET /_emdash/api/health`; do not infer it from a deployment date. Verify one installed core copy when a sandbox runner or the Cloudflare adapter is present.
- Current and target origins, canonical hostname (apex or `www`), and required aliases.
- Explicit `siteUrl`, `EMDASH_SITE_URL`, `SITE_URL`, Astro `site`, and CMS Site URL settings; identify conflicting overrides.
- Authentication mode, a working admin login, and recovery method. Distinguish built-in passkey/email login, OAuth, and Cloudflare Access.
- Corporate mail provider and existing MX, SPF, DKIM, and DMARC records; sender domain, accepted From address, and current email provider.
- Existing form behavior, trusted recipient source, and whether replacement is requested.
- Third-party embeds gated by domain allowlists (booking, payment, calendar, or map widgets that refuse to load on `*.workers.dev` preview origins), their preview fallback (phone, email, or direct link), and their allowed production hostnames.
- Previous deployment/version, routing and application configuration, and rollback procedure. If the cutover also applies a database/content migration, follow the relevant migration recovery steps in `docs/cloudflare-backup-restore.md`. A domain-only change does not require a new media backup, key escrow receipt or D1 migration token. Record the previous routing/auth-origin settings and a practical rollback. Site export is not DR; never reset/reseed production or remove users to repair login.

Check current official docs and installed APIs before using examples:

- [EmDash deployment](https://docs.emdashcms.com/deployment/cloudflare/), [authentication](https://docs.emdashcms.com/guides/authentication/), and [email](https://docs.emdashcms.com/guides/email/).
- [Cloudflare custom domains](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/).
- [Email domains](https://developers.cloudflare.com/email-service/configuration/domains/), [subdomains](https://developers.cloudflare.com/email-service/configuration/subdomains/), and [pricing](https://developers.cloudflare.com/email-service/platform/pricing/).

Use the project's package manager and build/deployment scripts. Deploy with Wrangler: the Cloudflare CLI (`cf`) works from `cloudflare.config.ts`, which Baseline sites do not use yet, and its `cf d1 migrations apply` acts on the remote database unless given `--local` ([Cloudflare CLI and Wrangler](https://github.com/Vermeulen-Solutions/baseline/blob/main/docs/cloudflare-cli.md) (`docs/cloudflare-cli.md` in a Baseline checkout)). Modify the selected Wrangler environment without replacing unrelated bindings, secrets, routes, or settings. Inspect configuration changes before deploying. Proceed within existing authorization; if live deployment or DNS changes are outside the request, prepare the concrete diff and procedure before requesting approval.

`wrangler d1 export` cannot dump an EmDash database that contains FTS5 virtual tables. Do not drop FTS tables or treat the failed export as a missing recovery point; use a Time Travel bookmark for the short-term recovery point, and `npm run db:export-d1` when a verified portable copy is needed (it writes to the git-ignored `.emdash/backups/` and refuses destinations Git would track). Before a release that runs EmDash migrations, rehearse it on that copy with `npm run db:rehearse`; a preview version bound to the production D1 would migrate production. See `docs/cloudflare-backup-restore.md`. `wrangler d1 time-travel info` acts on remote databases; it does not take `--remote`.

## Cutover sequence

### 1. Establish recovery before changing the authentication origin

Passkeys are bound to the domain they were registered on, and sign-in links and sessions to the configured origin, so switching the canonical origin can lock out every existing admin; a tested recovery path is the way back in. Keep the existing admin login working while configuring recovery. If built-in email login is the recovery method, activate the provider and verify actual test-email delivery and a fresh magic-link login on the current origin **before** switching the canonical authentication origin.

Retain a working provider. If Cloudflare Email Sending is requested or needed, follow the section below. An existing browser session is not proof that fresh login or recovery works.

For OAuth, verify the new callback URL with the configured provider. For Cloudflare Access, verify the target hostname's application, policy, audience, and protected EmDash paths; built-in passkey and magic-link instructions do not apply to this mode. Check the installed version's authentication behavior.

### 2. Attach the production hostname and aliases

The custom domain must be an active Cloudflare-managed zone in the Worker's account. Add the hostname to the existing Wrangler configuration, for example:

```jsonc
"routes": [
  // Retain any other required routes.
  { "pattern": "example.com", "custom_domain": true }
]
```

Before building/deploying, apply the site's adopted cache contracts in `docs/edge-cache-lifecycle.md` to the domain change: explicit HTML lifetimes, client toolbar, private/edit exclusions and asset-safe normalization. Preserve the existing migration mode; a domain cutover does not require adding a managed migration pipeline or changing runtime mode. Use EmDash core migration commands only when the site's workflow or a concrete migration requires them. Run `npm run check:cache` locally when these cache contracts change; its memory-cache rehearsal does not certify Workers Cache.

Build cleanly and run `assets:retain` on the real adapter output using a persistent site/environment archive, then deploy the merged artifact through the project's explicit config/environment. A lock conflict blocks release; recover only after the owner is known stopped. Ignore quarantined pending generations, and cleanly rebuild processed/interrupted output instead of refreshing inherited asset ages. Verify site/TLS at the new hostname before changing its authentication origin. Custom Domains provision DNS/certificates; inspect conflicts and wait for provisioning. Keep permitted preview access during diagnosis.

For an apex canonical hostname, configure proxied DNS for `www` and an edge redirect matching only `www.example.com`. Use `concat("https://example.com", http.request.uri.path)` with **Preserve query string enabled**. Use the inverse rule when `www` is canonical. Inspect existing rules to avoid loops. A 301 suits ordinary page requests; use a method-preserving redirect where required for POST/API traffic, and submit forms directly to the canonical origin.

Verify HTTP/HTTPS aliases, nested paths, and query parameters. Follow [Cloudflare's redirect configuration](https://developers.cloudflare.com/rules/url-forwarding/single-redirects/create-dashboard/).

Once every hostname answers over HTTPS, turn on HSTS at the TLS terminator (Cloudflare: SSL/TLS, Edge Certificates, HTTP Strict Transport Security). Start with a `max-age` of one day, raise it to six months after a week without problems, and include subdomains only when every subdomain serves HTTPS. Leave `preload` off: leaving the preload list again takes months. Publish `/.well-known/security.txt` (RFC 9116) with a `Contact:` the owner reads and an `Expires:` date under a year away, and add renewing it to the site's yearly maintenance; an expired file tells researchers nobody is listening.

Serve the admin on the canonical hostname, the one `siteUrl` names, so passkeys and pages share one origin and the alias redirect needs no exception. When editors' passkeys are already registered on the other hostname and the admin must stay there, the alias redirect must leave both `/_emdash/` and `/_astro/` on that host: the admin page lives under `/_emdash/`, but its scripts and every plugin's admin code load from `/_astro/`, and a browser does not follow a cross-origin redirect for a module script, so the admin stops at **Loading EmDash…** with `Failed to fetch dynamically imported module` in the console. Add both exceptions to the rule expression, for example `(http.host eq "www.example.com" and not starts_with(http.request.uri.path, "/_emdash/") and not starts_with(http.request.uri.path, "/_astro/"))`. Check that `curl -s -o /dev/null -w "%{http_code}" https://www.example.com/_astro/<a-current-chunk>.js` answers 200 while a page on that host still answers 301 to the canonical origin.

### 3. Switch the canonical origin and verify fresh admin access

Set the effective EmDash public origin to production without a trailing slash, for example `EMDASH_SITE_URL=https://example.com`. Reconcile explicit configuration and stored settings according to installed-version precedence. Update Astro's `site` and other canonical URL sources where used. Preserve database, media, secrets, and user records.

For a first production bootstrap, follow `emdash-site-setup`: protect the uninitialized deployment, attach the canonical domain and set its origin before creating an admin. For an existing site, preserve its users and recovery path. Verify `check:production-setup` reports the actual JSON `success: true` and `data.needsSetup: false`, then fresh login through the configured auth mode (note that EmDash 1.8.0 activates `__Host-` prefixed auth cookies over HTTPS, so verify fresh sign-in on the production HTTPS origin after DNS and TLS are live). A setup SPA can return 200 after completion; 404/redirect/Access login alone cannot prove lockdown. External auth can defer first-user provisioning, so verify its policy. Restrict setup page/API paths externally after bootstrap so database loss cannot reopen public ownership; preserve normal authentication/media flows. An Access-blocked probe stays unverified until checked through authorized access.

Passkeys are scoped to a relying-party ID, and authentication also checks the browser origin. A credential created for an unrelated `workers.dev` hostname cannot authenticate on the new domain. EmDash versions supporting additional allowed origins can share credentials across compatible subdomains with the same RP ID; not every origin change requires re-registration.

When a new passkey is required:

1. Open production admin login and request a magic link for the existing admin.
2. Verify that the delivered link uses production, then complete its confirmation flow.
3. Register a replacement passkey in account settings.
4. Verify passkey login from a fresh browser session before removing obsolete credentials.

Verify OAuth or Access login instead when configured. If recovery fails, stop the cutover and restore the recorded working origin, configuration and deployment, whichever of them the cutover changed. Do not reseed, delete users, or reset authentication automatically. Restoring Worker code alone may not restore CMS settings or edge rules; include those in rollback.

## Cloudflare Email Sending (when the site sends mail from Workers)

Use a dedicated sender subdomain such as `cms-mail.example.com` when the apex domain already carries corporate mail. This separates application sender authentication from corporate mail; inspect proposed DNS changes rather than promising zero interference.

Email Sending and Email Routing are distinct. Sending creates bounce MX/SPF under `cf-bounce.<sender-domain>`, DKIM under its managed selector, and DMARC for the sender domain. Routing uses inbound MX on the routed domain. Do not enable apex Email Routing or replace corporate mail records merely to send application email.

Onboard the chosen sender through **Compute > Email Service > Email Sending**. Review and use its generated DNS records; never copy placeholder keys or overwrite an existing DMARC policy with canned `p=reject`. Confirm readiness and preserve a before/after DNS inventory.

Add a binding to the selected environment:

```jsonc
"send_email": [
  {
    "name": "EMAIL",
    "allowed_sender_addresses": ["no-reply@cms-mail.example.com"]
  }
]
```

Register the native provider inside the existing EmDash configuration:

```javascript
import { cloudflareEmail } from "@emdash-cms/cloudflare/plugins";

// Inside the existing emdash({ plugins: [...] }) configuration:
cloudflareEmail({
  from: { email: "no-reply@cms-mail.example.com", name: "Site Name" },
  replyTo: "support@example.com",
})
```

Use the accepted sender and actual site identity. The default binding is `EMAIL`; verify the plugin's `binding` option if another name is needed. Deploy, activate under Extensions, and select under Settings > Email if multiple providers are active. Confirm actual delivery before using it for recovery.

Workers Paid permits arbitrary recipients subject to quotas, suppression rules, service limits, and binding restrictions. Free supports verified destination addresses; sends to verified destinations are free on both plans. Verify current account eligibility and limits. A contact inbox can be a verified destination, while invitations/recovery for other users may require Paid. Do not restrict a shared CMS binding to the contact inbox; use separate bindings when the form needs a narrower destination allowlist.

## Acceptance and delivery

Run appropriate repository typecheck/build and existing relevant checks before deploying changed code. Record observed results, unresolved limitations, and rollback instructions. Complete only applicable checks:

- Production serves the expected site with valid TLS; aliases preserve paths/queries without loops. `GET /_emdash/api/health` reports the intended EmDash version on every exposed hostname; public HTML carries the intended cache policy and the admin login flow is intact.
- The site status is live. A site created through setup on EmDash 1.5 or later starts in staging and serves `noindex, nofollow` on every page that renders `<EmDashHead>`, with every other check green. At cutover, select **Go live** in Settings > General > Site Status (or send `{ "staging": false }` to the settings API / MCP `settings_update`), then fetch an ordinary public page and confirm it has no `noindex` robots meta and no `X-Robots-Tag: noindex`, and that `/robots.txt` is cacheable again rather than `no-store`. Sites created before 1.5 are already live. Site transfer does not carry the status, so a production target that was set up and then imported into is still in staging.
- Effective canonical URL sources, magic links, canonical tags, sitemap, and robots references use the intended domain. Run `npm run migration:verify -- --scope url --manifest audit/url-inventory.json` against production to verify response statuses, canonicals, and image assets.
- For WordPress migrations, follow `docs/migration-cutover.md` for the content freeze (`T_freeze`), delta reconciliation, and rollback procedures. For Node deployments, follow `docs/node-backup-restore.md` for consistent SQLite backup acquisition, then check the closed snapshot with the installed `npm run db:check-backup -- --config astro.config.mjs --snapshot <closed-backup> --expected <private-counts.json>` before relying on it as the recovery point. Matching counts do not replace an isolated restore drill.
- Fresh admin login works through the configured mode; replacement passkey login works when required. Complete `docs/editor-handoff.md` for client roles and peripheral checklist signoff.
- Corporate mail DNS remains intact; any changed provider passes actual inbox-delivery testing.
- Existing forms retain required behavior; changed forms pass [Native contact forms](references/contact-forms.md) acceptance checks.
- Domain-allowlisted third-party embeds (booking, payment, calendar, or map widgets) load and operate on the live production hostname, replacing any preview-only fallback.
- After every deploy, run `npm run check:live -- --origin <url>` for every exposed hostname: every sitemap page must answer 200 (or redirect to one) and every stylesheet those pages use must answer 200. A failing stylesheet usually means cached HTML from the previous build; key HTML per build (`docs/site-standards-audit.md#workers-delivery`). At the domain cutover, resolve its search-facing warnings or record why each stays (sitemap URLs that redirect, canonicals, hreflang; for multilingual sites see `docs/internationalization.md`), and check the legacy URLs from the owner's search-performance export (`docs/migration-acceptance.md`).
- Run post-deploy checks from a local machine, not from GitHub Actions or another data centre. Cloudflare's Bot Fight Mode (the Free plan's bot protection) answers data-centre traffic with a challenge, and it cannot be bypassed by a WAF skip rule or a Page Rule; only turning it off, an IP Access rule for a fixed address, or Super Bot Fight Mode on a paid plan exempts a caller. A scheduled warm-up or uptime check run from a CI runner therefore measures the challenge (`cf-mitigated: challenge`, 403), not the site. Record the zone's bot setting with the deployment notes.
- At cutover and after a change to placement, cache lifetimes or the data layer, record response times with `npm run check:live -- --origin <url> --timing` (cold renders with every page cache bypassed, warm repeats, and the `cf-cache-status`/`x-astro-cache` and `cf-placement` headers). Compare runs from the same machine; use the numbers to decide Smart Placement and `maxAge` (`docs/edge-cache-lifecycle.md`).
- At cutover, build with `CSP_MODE=report` (and `CSP_SOURCES` for analytics, embeds or fonts the site loads from elsewhere). Run `npm run check:quality` and fix or allow every `csp-violation`. Switch to `CSP_MODE=enforce` after a week of clean checks, then check the visual editor while signed in; editing requests are exempt by design.
- Fill the business facts in `astro.config.mjs` under the baseline-metadata plugin's `options.organization` (type, phone, email, address, area served, Google Business Profile URL) and the social usernames in EmDash settings, so the homepage Organization graph matches the business's public listings (see docs/edge-cache-lifecycle.md).
- Before cutover, run `npm run check:quality -- --base <preview origin> --sitemap --init` once and commit the `page-budget.json` it writes, with a reason in each page's `_why`; after every deploy run `npm run check:quality -- --base <origin> --sitemap` and treat exit 2 as a release regression (a route that must be heavier gets a `pages` entry with its reason, never a raised default).
- After every deploy, run `audit:ui` from a Baseline checkout against the deployed origin (`--sitemap`, sampling templated collections) and treat exit 2 as a release regression to fix or record; then request a public page twice: the second response is an edge `X-Astro-Cache: HIT` of the **new** build (the Workers provider keys HTML by `buildId`; see `docs/edge-cache-lifecycle.md`). A previous build still being served means the cache key is not build-scoped.
- Publish and shared menu/settings changes invalidate cached pages on production (or, on the Workers Cache API layer, appear within the documented `maxAge` window that the owner has been told about); anonymous/editor/anonymous checks show no session artifacts leaking into shared HTML. Previous/current exact-case assets load, and robots reflects settings within the chosen budget. Compare preview/production origins, bindings, key/provider configuration presence, form IDs, sender domains and webhook allowlists; verify real provider delivery. Adopted newsletter workflows also pass `docs/newsletter-architecture.md` scanner/replay/domain-isolation checks.
- Selected cron triggers, a Worker entry whose default export is `EmDashWorker` from `@emdash-cms/cloudflare/worker` (or a subclass; required since EmDash 1.7 for scheduled Workers Cache purges, with manual purge available in Settings > Cache or `npx emdash cache invalidate` on EmDash 1.8+), D1/R2 bindings and `objectCache.defaultTtl` fit the publishing SLA (default object TTL is one hour). Schedule a disposable post 5–10 minutes ahead; observe actual cron logs and public list/detail visibility within the cache budget, then remove it. Record UTC times, entry ID and logs in `audit/production-cutover.md`. Leave delayed propagation pending; config alone is not a pass.

For diagnosis, use `npx wrangler tail` with the selected project/environment and correlate a deliberately initiated test. Avoid logging message bodies or magic-link tokens. API acceptance is not proof of inbox delivery. Do not retry ambiguous send failures automatically: the original may already have been accepted. Remove temporary debugging and record the deployment/configuration verified.

## Post-audit release checks

Audit fixes may include local CMS/media edits as well as code. Inventory these before release; a code deployment does not transfer them. Read production records, back them up, detect drafts/unseen edits and apply targeted patches with current revisions through supported APIs. Upload required official media and retain actual storage-key URLs; local media IDs may differ from production. Preserve unrelated fields, captions/order and publication state. Verify both locales and every shared consuming page. Retry HEAD=405 media with GET and keep query URLs in evidence; inspect actual admin state rather than matching embedded translation strings. Record working-tree versus committed release state explicitly.

## Post-Cutover Completion Prompt

When cutover verification is complete and production traffic is serving cleanly, present this final prompt:
> **Production Cutover Complete & Verified!**
> The site is live on its custom production domain with valid TLS, verified admin logins, and protected corporate mail DNS.
>
> **Recommended Final Actions:**
> 1. **Update the site registry:** Run `npm run site:register` with status `active` to record the live production repository. Stage 6 of `new-site-workflow` already requires a registry record or a pending-registration artifact for a new site; this updates it for production.
> 2. **Archive Cutover Log:** Save the completed recovery, deployment and observed acceptance receipts with rollback instructions in `audit/production-cutover.md`. Backup ownership/cadence and live acceptance must already be established before declaring completion.

## Engineering verification loop

Run the verification sequence in the site's `AGENTS.md` (*Verify and hand off* on the EmDash foundation, *Verification and release* on generated static sites) before handoff; `new-site-workflow` holds the full sequence and its reasons. Check each command against `package.json` first, and do not add CMS tooling to satisfy an unavailable command.
