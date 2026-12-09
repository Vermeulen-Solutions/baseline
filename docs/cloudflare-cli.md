# Cloudflare CLI (cf) and Wrangler

Cloudflare released its CLI, `cf`, as 1.0 on 2026-12-08 and recommends it for new and existing projects. Baseline sites keep using **Wrangler** for now. This page says why, what to avoid, how the commands Baseline's guides use map to `cf`, and what Baseline's tools do on a project configured for `cf`.

## Baseline's position

- **Sites stay on Wrangler.** A Baseline site deploys through Astro's Cloudflare adapter. The stable adapter (14.4) builds with Wrangler and `@cloudflare/vite-plugin` 1. The adapter that reads `cloudflare.config.ts` (15, with `@cloudflare/vite-plugin` 2) was still in beta when `cf` reached 1.0, and Cloudflare's own `cf` guide said Astro 6 and later did not build with `cf`. A site moves only with a standards release that certifies adapter 15 and says how; the site Renovate preset holds `@astrojs/**` and every major version until then.
- **Do not run `cf init .`, `cf dev`, `cf build`, `cf deploy` or `cf migrate` in a site.** They work from `cloudflare.config.ts`. `cf migrate` writes that file; `cf init .` sets the project up for `cf` and ignores the Wrangler file.
- **`cf` is fine for account and resource tasks** (`cf d1 list`, `cf r2 buckets list`, `cf d1 time-travel get-bookmark`, products Wrangler does not cover). These work in an unmigrated project and do not read the Wrangler file. `cf` has its own sign-in (`cf auth login`); in automation both tools read `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`.

## Differences that cause mistakes

- **D1 migrations are remote by default.** `cf d1 migrations apply` acts on the remote database unless you add `--local`. Typed the Wrangler way, it migrates production.
- **IDs, not names.** `cf` resource commands take the IDs the Cloudflare API expects (a D1 database ID, not its name) and act on remote data. `--local` works only for a few commands (`cf d1 raw`, D1 migrations, R2 objects, KV keys).
- **Modes, not environments.** `--env <name>` becomes `--mode <name>`. Without `--mode` the mode depends on the command and the bundler, so pass it every time.
- **Two configuration files that ignore each other.** Once `cloudflare.config.ts` exists, `cf` ignores the Wrangler file and Wrangler never reads `cloudflare.config.ts`. A Wrangler file left beside it can drift.
- **Traffic splits.** `cf deploy` asks before replacing an active traffic split with a 100% rollout; the [candidate check](cloudflare-worker-candidate.md) leaves such a split in place on purpose.

## Commands in Baseline's guides

Checked with `cf` 1.0.0 (`cf cli search`, `--help`). The `cf` project commands need `cloudflare.config.ts`, so on a Baseline site only the account and resource commands apply today.

| Wrangler (what the guides use) | cf 1.0 | Notes |
| --- | --- | --- |
| `wrangler deploy [--env <name>]` | `cf deploy [--mode <name>]` | Project command. |
| `wrangler versions upload` | `cf workers versions create` | Project command. |
| `wrangler versions deploy <id>@100` | `cf workers deployments create --strategy percentage --versions '[{"version_id":"<id>","percentage":100}]'` | |
| `wrangler deployments list` | `cf workers deployments list` | |
| `wrangler rollback <id>` | none; deploy the earlier version at 100% as above | |
| `wrangler tail` | `cf observability tail --worker <name>` | Needs Workers Logs on the Worker. |
| `wrangler secret put <NAME>` | `cf workers secrets update <NAME> --worker <name>` | |
| `wrangler types` | `cf workers types` | Reads `cloudflare.config.ts`. |
| `wrangler d1 execute <name> --remote --command …` | `cf d1 query <database-id> --sql …` | `cf d1 raw … --local` for a local copy. |
| `wrangler d1 time-travel info <id>` | `cf d1 time-travel get-bookmark <database-id>` | Account command; works on a Wrangler site. |
| `wrangler d1 time-travel restore <id> --bookmark …` | `cf d1 time-travel restore <database-id>` | Account command. |
| `wrangler d1 export` (through `npm run db:export-d1`) | none | Keep `db:export-d1`; it also handles EmDash's FTS5 tables. |

## Baseline's tools on a project with cloudflare.config.ts

Baseline's D1 and R2 tools read the Wrangler file and run Wrangler, and never run project code. On a project with `cloudflare.config.ts` they stop instead of reading a Wrangler file that `cf` may no longer use:

- `db:rehearse` refuses: its copy is served with `wrangler dev`, which reads the Wrangler file.
- `db:export-d1` refuses to infer the database from the Wrangler file; with `--database <name>` it runs and warns that Wrangler takes the account from the Wrangler file or `CLOUDFLARE_ACCOUNT_ID`.
- `db:local-copy` refuses to infer the R2 bucket; pass `--origin <live site>` or `--bucket <name>`.
- `db:pull-remote`, `db:diff` and `media:sync-r2` refuse a `--config` beside `cloudflare.config.ts`, and refuse a TypeScript or JavaScript `--config`.

`audit:site` and `fleet:status` count a project with either file as a Workers site. The audit's `workers:config-source` rule, and `fleet:status`, warn when both files exist.
