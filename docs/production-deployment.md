# Production Deployment & Cloudflare Cutover

Current EmDash target: core/auth 1.8.0, with the exactly matching Cloudflare adapter 1.8.0 on Workers only, whose `src/worker.ts` re-exports `EmDashWorker` as the default (see [Workers entry point](#workers-entry-point) and [the 1.8 guide](emdash-1.8-upgrade.md)). Auto migrations can return 503 until complete; large migrations may require explicit native migrate before promotion. Review [the 1.8 upgrade guide](emdash-1.8-upgrade.md) before upgrading an existing site.

Baseline sites can be deployed in two primary configurations:
1. **Node.js (Default Baseline):** Standalone Node server with SQLite and local media storage. Ideal for VPS hosting, Docker containers, Railway, Fly.io, or traditional infrastructure.
2. **Cloudflare Workers (Optional Target):** Serverless edge execution using Cloudflare Workers, Cloudflare D1 (SQLite at the edge), and Cloudflare R2 (object storage).

This guide details deployment procedures, edge gotchas, and the critical **DNS cutover checklist to protect client corporate email**.

---

## 1. Node.js Deployment (Default)

The default architecture has zero external cloud dependencies:

```bash
# 1. Build the production bundle
npm run build

# 2. Verify release artifact integrity
npm run check:release-artifact dist

# 3. Test running locally with environment variables
npm run start:local

# 4. In production environments, start the standalone server:
node ./dist/server/entry.mjs
```

### Environment Configuration (`.env`)
Ensure your production host has:
- `SITE_URL=https://your-site.example`: Sets canonical origin and restricts public CMS media patterns.
- `EMDASH_ENCRYPTION_KEY`: Generated via `npx emdash secrets generate`; escrow the complete rotation list separately from the database. `EMDASH_AUTH_SECRET` is a separate legacy/optional input, not a replacement encryption key.
- `PORT`: Server port (default 4321).
- Persistent storage for the SQLite database (`data.db`) and uploaded media (`./uploads/`).
- Optional email through the built-in SMTP provider (EmDash 1.5 or later): choose SMTP in Settings > Email, or set `EMAIL_SMTP_HOST`, `EMAIL_SMTP_USER` and `EMAIL_SMTP_PASS`. Saving credentials in the admin needs `EMDASH_ENCRYPTION_KEY`; admin settings take precedence over the environment. Port 465 uses implicit TLS, 587 uses STARTTLS and 25 is refused. Send a test email and confirm inbox delivery before relying on it for sign-in or recovery mail.
- **Backup & Disaster Recovery:** Follow [Node.js + SQLite Backup & Recovery](node-backup-restore.md) to establish automated SQLite `.backup` / `VACUUM INTO` snapshots, media synchronization, and isolated restore drills. Naive copying of `data.db` while WAL is active is strictly prohibited.

### Collaborative editing (optional, off by default)

The starter leaves `coEditing` off; the edit lock then works as before and none of this applies. To let several editors work in one entry, set `coEditing: true` in the `emdash()` options, rebuild and deploy, and check the host first:

- **Forward WebSocket upgrades** on `/_emdash/api/content/{collection}/{id}/room`. Nginx needs `proxy_http_version 1.1` with the `Upgrade` and `Connection` headers passed through for that path; Caddy's `reverse_proxy` forwards upgrades by default. Without it each browser falls back to single-editor mode after three failed connections and the server logs a `[co-editing]` warning.
- **One process per room.** Rooms live in the site's own process. Several processes on one database must route each room path to the same process, for example by hashing the path. `node:cluster` workers and PM2 cluster mode keep the edit lock instead.
- **Shutdown timeout above 5 seconds.** While rooms are open EmDash handles `SIGTERM`/`SIGINT` and exits up to 5 seconds later so edits are saved. Raise PM2 `kill_timeout` (default 1.6 seconds) or the equivalent stop timeout of the process manager or container.
- **Other WebSocket handlers** on the same server must leave room paths alone: use a `ws` server created with `noServer: true` that handles only its own paths.
- **Collections need revisions.** Co-editing applies only to collections with `revisions` in `supports`; others keep the edit lock.

After enabling it, open one entry in two browsers and confirm both avatars appear and concurrent rich text edits merge. API clients see different conflicts while an entry is co-edited: a co-edited entry has no edit lock, `_rev` writers get `409 CONFLICT` more often, and MCP publish/unpublish/schedule/discard conflict while a room holds unsaved edits. Workers sites need the `EMDASH_ROOMS` Durable Object binding and room class exports instead; follow the official Cloudflare co-editing guide.

---

## 2. Cloudflare Workers Deployment

When deploying to Cloudflare Workers, Astro compiles templates for serverless edge isolates, EmDash connects to Cloudflare D1, and media is stored in Cloudflare R2.

The commands here are Wrangler commands, which Baseline sites use. The Cloudflare CLI (`cf`, 1.0 since December 2026) is not yet for site projects; its equivalents and pitfalls are in [Cloudflare CLI and Wrangler](cloudflare-cli.md).

### Workers entry point

Scheduled Workers Cache purges require EmDash's `EmDashWorker` class as the Worker's default export in `src/worker.ts`:

```ts
export {
	EmDashWorker as default,
	EmDashRoom,
	EmDashRoomSite,
	PluginBridge,
} from "@emdash-cms/cloudflare/worker";
```

A site with its own `fetch` or `scheduled` handler extends `EmDashWorker` instead and calls `invalidateViaDefaultEntrypoint: true` in `createScheduledHandler` so cache purges stay on the default entrypoint. `npx emdash doctor` recognizes the class export and flags legacy object-style exports.

### Recovery and release gates

Follow the site's normal verified build/deploy commands and EmDash's [update guide](https://docs.emdashcms.com/deployment/updating/) for upgrades. Preserve supported runtime `auto` migrations where configured. A separate `emdash migrate` pipeline and API token are needed only when the site's workflow or an actual migration requires them. Retain the previous compatible Worker artifact and smoke-check the deployed behavior.

Smoke the deployed origin, not only the local build. `GET /_emdash/api/health` reports the running EmDash version; public HTML should carry the intended cache policy (Baseline uses `Cache-Control: no-cache` and no automatic page validator); `/_emdash/admin` should return the native login flow rather than a setup page. When both a custom domain and a `workers.dev` hostname are exposed, check both; a passing custom domain does not prove the alternate hostname or its bindings.

For a release that changes emitted Worker code, bundling, server-side dependencies, middleware, bindings or routing, consider the optional [Cloudflare Worker candidate smoke check](cloudflare-worker-candidate.md) when a candidate can be exercised safely against its configured resources. A zero-traffic candidate is not isolated staging; do not use it to rehearse incompatible or data-changing migrations.

When an upgrade work order lists added core migrations, a migration is observed pending, or a release requires a data-changing project action, obtain a database recovery point before starting/deploying the application. On D1, record the current Time Travel bookmark with existing Wrangler authentication. Retain matching application/media/key recovery versions, reusing existing media/key versions when unchanged. A fresh R2 copy, extra backup bucket, independent offline escrow or full SQL export is not a blanket release requirement. See [Cloudflare backup and restore](cloudflare-backup-restore.md) for the applicable migration and recovery procedure.

Follow [Edge cache and deploy lifecycle](edge-cache-lifecycle.md) for explicit public HTML caching (`3600` seconds for typical sites, `300` seconds for frequent editorial updates), no HTML SWR, client toolbar, seven-day asset carry-forward, asset exclusions, robots caching, placement and scheduled publication acceptance. Root Node caching stays disabled.

### Initial setup lockdown

Never reset/reseed production or delete users to repair authentication. An empty or half-reset database can reopen public administrator creation. Protect bootstrap traffic with Access/maintenance restrictions, attach the canonical production domain, set the effective public URL, then complete first admin setup on that domain before opening traffic. Do not set up the production database on an unrelated workers.dev origin.

Run `npm run check:production-setup -- --url https://your-site.example` after deployment and recovery. It requires the real setup-status API to return success with `data.needsSetup=false`. A 200 setup SPA, 404, Access login or redirect alone proves nothing. If Access protects the API, verify the same JSON through an authorized session and record that evidence separately; the anonymous probe remains unverified. In passkey mode the flag and users must exist; external auth may complete before first user provisioning, so verify its actual login/policy too. Restrict setup page/API paths after bootstrap through an external access rule that survives DB loss, then test restrictions signed out; preserve public media, normal admin authentication and required OAuth callbacks.

### Critical Edge Gotchas

#### A. Cloudflare D1 100-Column Limit & Schema Parity
Cloudflare D1 enforces a hard limit of **100 columns per database table**.
* Run `npm run check:schema-budget` against the local database before building or migrating; a missing database is **not measured**. `db:diff` requires an explicit closed SQLite snapshot and saved reference, or a fully identified remote target. It does not select D1 automatically, synchronize content or apply migrations. See [Database Workflow](database-workflow.md) for capture/compare commands and the separate remote-export availability considerations.
* Baseline's strict **50-column physical schema budget** ensures tables stay well below D1's limit even with generated columns and metadata.

#### B. The Media Deployment Disconnect (`wrangler deploy` ≠ Media Upload)
Running `wrangler deploy` uploads compiled Astro application code and serverless functions, but **never uploads local media files**.
* If you imported a WordPress site or uploaded photos locally, those files reside in `./uploads/`.
* After verified local ingestion, stage the actual CMS storage keys and synchronize that object tree using explicit target flags ([Native Image Delivery](image-delivery.md)):
  ```bash
  # Create objects/ and staging.json from a verified prepared/ingested stage; no cloud upload:
  npm run media:migrate-wp -- --stage-r2 --stage .emdash/backups/wp-prepared-001 --out .emdash/backups/r2-stage-001

  # Offline plan (default):
  npm run media:sync-r2 -- --config ./wrangler.toml --env production --account <account-id> --bucket <r2-bucket> --uploads .emdash/backups/r2-stage-001/objects --manifest .emdash/backups/r2-stage-001/staging.json

  # Execute the reviewed create-only upload with R2 credentials supplied securely:
  npm run media:sync-r2 -- --apply --config ./wrangler.toml --env production --account <account-id> --bucket <r2-bucket> --uploads .emdash/backups/r2-stage-001/objects --manifest .emdash/backups/r2-stage-001/staging.json --journal .emdash/backups/r2-sync-001/journal.json
  ```
* The offline plan makes no R2 requests. Apply requires `R2_ACCESS_KEY_ID` and `R2_SECRET_ACCESS_KEY`; it verifies bytes/headers and refuses conflicting existing objects. Uploading objects does not transfer CMS records or establish production content parity.

#### C. Persistent Session Storage for Forms
Serverless worker isolates do not share memory across requests.
* Astro in-memory sessions vanish between isolates, causing form recovery and CSRF tokens to fail.
* Configure Astro persistent session storage (using Cloudflare KV or D1) before enabling public form recovery (`docs/forms-adoption.md`).

#### D. Native Image Optimization Binding
Ensure `wrangler.toml` (or `wrangler.jsonc`) configures Cloudflare Images binding:
```toml
[images]
binding = "IMAGES"
```
And `astro.config.mjs` configures:
```javascript
cloudflare({ imageService: 'cloudflare-binding' })
```

#### E. Workers plan limits

EmDash runs on the Workers Free plan; only sandboxed registry plugins need Workers Paid, for the Worker Loader binding ([EmDash plugin sandbox](https://docs.emdashcms.com/deployment/plugin-sandbox/)). Free allows 10 ms of CPU time per request and 100,000 requests a day ([Workers limits](https://developers.cloudflare.com/workers/platform/limits/)). Time spent waiting on D1, R2 or KV does not count as CPU time, so a render that waits on many queries can still fit.

Baseline's Cloudflare cache provider (`src/lib/cloudflare-cache-provider.mjs`) runs inside the Worker so it can skip the cache for signed-in and query-string requests and key HTML per build; every page view, cached or not, is therefore a Worker request and counts toward the daily limit. EmDash's documented Workers Cache sits in front of the Worker instead, so its hits do not run the Worker ([EmDash on Cloudflare](https://docs.emdashcms.com/deployment/cloudflare/#workers-cache)); `docs/edge-cache-lifecycle.md` explains why Baseline uses its own provider.

Read the Worker's CPU time, compressed bundle size (EmDash 1.8 trimmed the core bundle under the Workers Free 3 MiB gzipped script ceiling), and request counts in the Cloudflare dashboard (the Worker's **Metrics**) before choosing a plan. Move a site to Workers Paid when its CPU time per request approaches 10 ms, its traffic approaches the daily limit, or it needs sandboxed plugins. From EmDash 1.8, session and preview cookies on HTTPS origins use the `__Host-` prefix, operators can purge the route cache manually from Settings -> Cache or `npx emdash cache invalidate`, `notFoundLog: false` disables built-in 404 request logging when edge logs suffice, and `generator: false` suppresses the `<meta name="generator" content="EmDash 1" />` tag if a site opts out. Record the plan and the measured numbers in the project notes.

#### F. Cold renders on D1

A page the cache cannot answer is rendered by the Worker, and each EmDash query it makes is a round trip to D1; a page with many sequential reads pays that distance every time. Measure before tuning: `npm run check:live -- --origin <url> --timing` reports cold (every page cache bypassed) and warm response times per page and the `cf-placement` header. Smart Placement, which runs the Worker near the database, is a measured site decision (`docs/edge-cache-lifecycle.md`). After every deploy the HTML cache starts empty (keys are per build), so the first request to each page in each Cloudflare location pays a cold render; a warm-up cannot run from GitHub Actions while Bot Fight Mode is on (see the cutover skill). Node.js with a local SQLite file does not have this cost: its reads are local.

---

## 3. Staging & Multi-Environment Architecture

For smaller sites (Express track, `<= 6` routes), in-app Draft mode and local preview are often sufficient. For active, high-traffic client sites or complex schema changes, establishing an isolated staging environment is strongly recommended to enable client review before production release.

### A. Cloudflare Workers Staging Blueprint (`wrangler.jsonc`)

Cloudflare Workers natively supports environment isolation. Staging should use **distinct D1 databases and R2 buckets** to ensure testing never mutates production data:

```jsonc
{
  "name": "client-site",
  "compatibility_date": "2026-03-01",
  "main": "./src/worker.ts",
  "d1_databases": [
    {
      "binding": "DB",
      "database_name": "client-site-prod-db",
      "database_id": "<PRODUCTION_D1_DATABASE_ID>"
    }
  ],
  "r2_buckets": [
    {
      "binding": "MEDIA",
      "bucket_name": "client-site-prod-media"
    }
  ],
  "vars": {
    "ENVIRONMENT": "production",
    "SITE_URL": "https://client-site.com"
  },
  "env": {
    "staging": {
      "name": "client-site-staging",
      "routes": [
        { "pattern": "staging.client-site.com", "custom_domain": true }
      ],
      "d1_databases": [
        {
          "binding": "DB",
          "database_name": "client-site-staging-db",
          "database_id": "<STAGING_D1_DATABASE_ID>"
        }
      ],
      "r2_buckets": [
        {
          "binding": "MEDIA",
          "bucket_name": "client-site-staging-media"
        }
      ],
      "vars": {
        "ENVIRONMENT": "staging",
        "SITE_URL": "https://staging.client-site.com"
      }
    }
  }
}
```

Deploying to staging is simply:
```bash
# 1. Compile bundle
npm run build

# 2. Deploy to staging environment
npx wrangler deploy --env staging
```

### B. SEO Protection (Noindex Rule on Staging)

> [!WARNING]
> Search engines must never index your staging environment. Indexing staging domains or `*.workers.dev` URLs creates duplicate content penalties, leaks unreleased marketing campaigns, and confuses search ranking.

To guarantee search engines ignore the staging environment, combine the native status with an edge rule:
1. **Native site status (EmDash 1.5 or later):** a site created through setup starts in staging and adds `noindex, nofollow` to every page that renders `<EmDashHead>`, which Baseline's `Base.astro` does. Leave a staging environment in that state and never select **Go live** on it. A staging site created before 1.5 has no status and is live: select **Switch back to staging** in Settings > General > Site Status. Site transfer does not copy the status in either direction, so importing production content keeps a staging target in staging, and a production target stays in whatever state it was set up in.
2. **Cloudflare Transform Rule (Recommended as well):** the native tag covers HTML pages only, not media, feeds or routes that do not render `<EmDashHead>`. In Cloudflare Dashboard for your staging hostname (`staging.client-site.com`), add an **HTTP Response Header Modification Rule**:
   * Header Name: `X-Robots-Tag`
   * Value: `noindex, nofollow`
3. **Environment Variable Guard (optional, site-owned):** the starter does not implement this. If a site adds it, ensure templates or site shells emit `<meta name="robots" content="noindex, nofollow" />` whenever `ENVIRONMENT === 'staging'` or when the request hostname does not match `SITE_URL`.

### C. Data Synchronization (Cloning Production Content to Staging)

**Site export is a content transfer, not disaster recovery.** It excludes users, passkeys, credentials, plugin secrets/settings/state and some operational settings. Import requires a configured administrator and an empty content area; never clear production to make a transfer fit. Authenticate each CLI origin with `emdash login` and create the ignored transfers directory first.

Use EmDash's whole-site export and import to populate a separate empty staging target:

```bash
# 1. Export a portable content package
npx emdash site export --url https://client-site.com --output .emdash/transfers/prod-clone.emdash

# 2. Analyze the empty staging target; review exclusions and principal mapping
npx emdash site import .emdash/transfers/prod-clone.emdash --analyze --url https://staging.client-site.com
# 3. Execute with the plan digest returned by analysis
npx emdash site import .emdash/transfers/prod-clone.emdash --plan <reviewed-plan-digest> --confirm --url https://staging.client-site.com
```

### D. Staging-to-Production Promotion Workflow

When rolling out Day-2 changes through staging:
1. **Develop & Verify Locally:** Implement changes, run `npm run verify`, and test locally.
2. **Deploy to Staging:** Run `npx wrangler deploy --env staging` (and apply staging D1 migrations if schema changed).
3. **Client Sign-off:** Share `staging.client-site.com` for client review and visual confirmation.
4. **Promote to Production:**
   * Follow the existing migration mode. If the release adds migrations, has known pending migrations or requires data-changing actions, record the applicable database recovery point before deployment. Use explicit migration commands only when the site's workflow or the migration requires them; reuse unchanged media/key recovery versions.
   * Deploy the verified production Worker: `npx wrangler deploy`
   * On first launch, select **Go live** on production (Settings > General > Site Status) and confirm an ordinary public page has no `noindex` robots tag. Promotion deploys code; it never changes the site status of either environment.
   * Smoke-check the changed routes and compare required environment bindings. Re-run publish/purge or scheduled-post acceptance when the release changes those behaviors or during initial launch acceptance.

---

## 4. The DNS Cutover Checklist (Protect Corporate Mail)

One of the most dangerous and common errors web agencies make during site launch is switching a client's domain nameservers or root A-records without preserving their existing mail and verification records.

> [!CAUTION]
> Changing nameservers or root DNS blindly will immediately break the client's corporate email (Google Workspace, Microsoft 365), causing lost business communications and severe downtime.

Follow this sequential cutover checklist:

### Step 1: Record Existing DNS Ground Truth
Before touching nameservers, query and save all active DNS records from the client's existing provider:

```sh
# Query MX records (Mail Exchanger)
nslookup -type=MX your-domain.com

# Query SPF TXT records
nslookup -type=TXT your-domain.com

# Query DKIM records (e.g. google._domainkey or selector1._domainkey)
nslookup -type=TXT google._domainkey.your-domain.com

# Query DMARC policy
nslookup -type=TXT _dmarc.your-domain.com
```

Record the exact values in your launch notes:
- **MX Records:** e.g., `10 aspmx.l.google.com`, `20 alt1.aspmx.l.google.com`, or `example-com.mail.protection.outlook.com`.
- **SPF Records:** e.g., `v=spf1 include:_spf.google.com ~all` or `v=spf1 include:spf.protection.outlook.com -all`.
- **DKIM Records:** Selector CNAME or TXT keys.
- **DMARC Records:** `v=DMARC1; p=reject; ...`.
- **Domain Verification Tokens:** `google-site-verification=...`, Microsoft 365 `MS=...`, Apple Pay verification files.

### Step 2: Pre-populate Cloudflare DNS
Add all existing mail, DKIM, DMARC, and verification records to Cloudflare's DNS table **before** updating nameservers at the domain registrar:
- Mark all mail-related records (MX, SPF, DKIM, autodiscover) as **DNS-only (Grey Cloud)**. Never proxy mail traffic through Cloudflare's orange cloud.
- Configure root (`@`) and `www` CNAME records pointing to your Worker deployment.

### Step 3: Switch Nameservers & Verify
1. Update nameservers at the registrar to point to Cloudflare (or update A/CNAME records with TTL lowered to 300s per [Migration Cutover](migration-cutover.md)).
2. Immediately send test emails to and from a corporate address (e.g., `contact@your-domain.com`) to verify that inbound and outbound mail flows without rejection or bouncebacks.
3. Verify SSL certificate issuance and HTTPS connectivity on the custom domain.
4. Run live verification against the production URL:
   ```sh
   npm run migration:verify -- --manifest audit/url-inventory.json --scope url
   ```
5. Log in to `/_emdash/admin` on the production URL to verify CMS administration, and complete the [Client & Editor Handoff](editor-handoff.md).
