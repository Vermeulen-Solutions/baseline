---
bump: minor
platforms: [emdash, static]
areas: [tooling, skills, docs]
adoption: copy
visible: no
database: no
files: [scripts/infrastructure-io.mjs, scripts/workers-rules.mjs, scripts/d1-export.mjs, scripts/d1-rehearse.mjs, scripts/d1-local-copy.mjs]
---

# Recognise Cloudflare CLI (cf) projects; sites stay on Wrangler

Cloudflare's CLI, `cf`, reached 1.0 on 2026-12-08. A project migrated to it keeps its configuration in `cloudflare.config.ts`; `cf` then ignores the Wrangler file, and Wrangler never reads `cloudflare.config.ts`. Baseline knew only the Wrangler file, so on such a project `audit:site` skipped the Workers rules, `fleet:status` reported no hosting, and the D1 and R2 tools would have read a Wrangler file that might be out of date.

- `audit:site` and `fleet:status` count a project with either file as a Workers site. The new non-required rule `workers:config-source`, and `fleet:status`, warn when both files exist.
- `db:rehearse` refuses on a `cf` project; `db:export-d1` and `db:local-copy` refuse to infer the database or bucket from the Wrangler file there; `db:pull-remote`, `db:diff` and `media:sync-r2` refuse a `--config` beside `cloudflare.config.ts` or a script as `--config`.
- `docs/cloudflare-cli.md` sets out Baseline's position (sites keep Wrangler until a standards release certifies Astro's Cloudflare adapter 15, which reads `cloudflare.config.ts` and is still in beta), the differences that cause mistakes (`cf d1 migrations apply` is remote by default; `--mode` replaces `--env`; IDs instead of names) and the `cf` equivalents of the Wrangler commands Baseline's guides use, checked against `cf` 1.0.0. The site-setup, production-cutover and site-maintenance skills point to it.

## For sites

Copy the listed scripts if the site has them (`npm run site:files -- --site <path> --apply`); the skill sync brings the skill changes. Keep using Wrangler. Do not run `cf init`, `cf migrate`, `cf dev`, `cf build` or `cf deploy` in the site; `cf` is fine for account and resource tasks such as `cf d1 time-travel get-bookmark`.
