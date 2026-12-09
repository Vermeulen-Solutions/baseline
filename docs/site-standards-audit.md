# Downstream site diagnosis and remediation

New JSON uses schema v3 with an `actionability` on every rule. The current validator also reads archived v2 reports without rewriting them; older v2-only readers cannot consume v3. Adopt the reader/schema/imports together. `bounded_recipe` identifies a known plan/apply recipe, never universal safety or automatic permission; `design_judgment` needs brief/rendered assessment; `verification_required` needs evidence; `review_required` is the conservative default. Status/severity and strict-exit policy retain their meaning. Token audits preserve existing fields and add classified diagnostics; fluid advisories remain advisory. Zero primitive usage alone does not justify redesigning a route. Follow-up plans separate decision types while retaining concrete selectors and options.

Start with a read-only diagnosis, review the findings, then select a supported recipe on a disposable copy or feature branch. Diagnosis never installs dependencies, evaluates target configuration, synchronizes skills, opens the live database, writes CMS content or deploys. No network is used. Remediation is a separate explicit command.

## Diagnose

```sh
npm run audit:site -- --root ../my-site
npm run audit:site -- --root ../my-site --out ../private-reports/run-001
npm run audit:site -- --root ../my-site --db-snapshot ../private-backups/closed.sqlite --strict
npm run audit:site -- --root ../my-site --d1-dump ../private-backups/d1-export.sql --strict-fails
npm run audit:site -- --root ../my-site --evidence ../private-reports/capture/bundle.json --out ../private-reports/run-002 --strict
```

JSON goes to stdout unless `--out` names a **new directory outside the target**, including through symlinks. That directory receives JSON and Markdown. Keep real site reports private; never commit them to this template. No scheduler, network check or Actions job is installed.

For a new Cloudflare D1 inspection snapshot, use the explicit-target adapter described in [Database Workflow](database-workflow.md):

```sh
npm run db:pull-remote -- --config ./wrangler.jsonc --env preview --account <explicit-account-id> --database <explicit-database-uuid> --out .emdash/backups/d1-inspection-001
npm run audit:site -- --root ../my-site --db-snapshot .emdash/backups/d1-inspection-001/inspection.sqlite --strict
```

This separately requested export requires `CLOUDFLARE_API_TOKEN` and can temporarily affect the selected D1's query availability. Diagnosis itself stays offline. Reconstruction has a bounded SQL subset; unsupported exports remain unverified rather than being executed as arbitrary SQL. The legacy `db:export-d1` helper uses Wrangler context and defaults to remote; it does not provide the explicit config/environment/account contract of `db:pull-remote`. The example above stores its snapshot in the Baseline checkout, outside `../my-site`.

Baseline accepts either a closed binary SQLite database or a raw D1 SQL export via `--db-snapshot <file>` or `--d1-dump <dump.sql>`. When a SQL dump is supplied, schema DDL is ingested into an isolated scratch SQLite database to measure physical collection widths without requiring manual conversion or loading row data.

The source is the exact standalone `standards/baselines/<version>.json` artifact of the current release (0.5.0). `STANDARD` in `scripts/audit-site.mjs` pins its version, certified commit and SHA-256, and `npm run standards:release` updates all three; a diagnosis refuses to run when the bytes do not match. `--standards-file` accepts only an identical offline artifact. Missing or changed bytes abort. Mutable main or an identical version label is insufficient; another standards version needs a reviewed resolver extension.

## Implemented coverage

| Scope | What is established | What is not established |
| --- | --- | --- |
| Package/Node | Bounded npm `package-lock.json` or pnpm `pnpm-lock.yaml` root inventory; baseline direct versions and exact declared Node policy; local file/link/workspace dependencies are identified and not compared as registry packages | Deployment runtime, general semver compatibility or a reason to downgrade newer packages |
| Astro configuration | TypeScript AST reads literal and dual-target ternary `defineConfig` output/adapter, aliased imports, React/EmDash calls and Node/Cloudflare wiring | Execution of arbitrary helpers, computed/spread/function configs, deployment or provider behavior |
| Locales/cache | Literal locale registration and unprefixed default; absent root cache config is inapplicable on the supported profile | Real translated rendering; cache hint completeness when caching is configured, which stays required/unverified |
| Managed skills | Version-2 receipt membership, required SKILL.md files, missing canonical skill names, manifest formatVersion, complete bounded managed-directory inventory, normalized hashes, missing/extra/changed files, and declared local overrides | Upstream currency or authenticity of a self-supplied receipt; unmanaged skills remain project-owned |
| Design system & quarantine | Static CSS token/rhythm primitives (`interpolate-size`, `.flow` duplicate-margin guard, `.content-grid` + `subgrid`, `.clickable-parent`/`.focus-parent`, `data-surface`, tactile `.btn--secondary`/`.btn--ghost`, the `.column-grid` page grid, `[data-ground]` named grounds, ad-hoc `clamp()` count; the optional recipes, a mono and an accent voice, glass, `.bento-grid`/`.ui-specimen`, are reported under `optionalRecipes` and never decide the status), semantic `<article>` Card vs whole-card `<a>` wrappers, `Card` `transitionName` morphing, `SiteShell` choreography (`data-surface-toggle`, `data-sticky-header`, `data-vt-loading`), `Container` breakout, route adoption of the primitives a world is built with (`worldPrimitiveUsageCount`: `.column-grid`, `data-ground`, `data-pause`, tight joins, `.display-fit`, `MediaStage`, `IndexList`, `data-arrive`) beside the optional recipes' (`recipeUsageCount`, information only), per-route usage counts for `data-reveal`, `data-sticky-header`, view-transition names and `.surface-*` classes (`design-system:primitive-usage`), and `/_styleguide` (`src/pages/_styleguide.astro` + `src/components/dev/Styleguide.astro`) presence | Runtime computed styles, contrast ratios, or visual layout quality |
| SQLite / D1 schema | Explicit offline SQLite snapshot or D1 SQL dump, actual physical widths including hidden/generated columns, definition and snapshot digests | Width inferred from seed fields, collection registry/reference integrity or content correctness |
| Build preflight | A supported schema command at the beginning of the npm prebuild hook | Proof that a database exists or that a modified helper behaves correctly |
| Delivery | Undeclared `@emdash-cms/*` imports in `src`; on Workers sites, the `@astrojs/cloudflare` version for EmDash 1.5 and per-build HTML cache keys in a site cache provider | That the Worker bundle runs, or that a cache provider without the marker is correct |
| Runtime/visual/providers | Explicit unverified findings | Successful editing/saving, accessibility conformance, form delivery, Worker/D1/R2 certification |

Dynamic/unsupported configuration is **unverified**, never a successful guess based on comments or matching text. The parser never imports a target module. Dual-runtime configurations using conditionals (e.g., `onCloudflare ? cloudflare() : node(...)` and `onCloudflare ? d1() : sqlite()`) are statically resolved against the audited `--runtime` profile. For `--runtime cloudflare-d1-r2` the capability checks read `astro.cloudflare.config.mjs` when the site has one, because the Workers build uses that file (see [Runtime Targets](runtime-targets.md)); a site with a separate Workers configuration usually spreads its Node configuration into it, which the parser cannot follow, so those checks stay unverified rather than reporting the Node adapter as a failure. Supported npm and pnpm lockfiles are read as data. If both exist, `package.json` must declare `packageManager` to select one; conflicting declarations and unsupported/malformed formats remain unverified. The pinned TypeScript and YAML parsers are explicit development dependencies; install development tooling to use the audit commands.

Skill passes mean equality to the recorded managed snapshot, not equality to today's upstream. Legacy commit-only receipts and incomplete/malformed inventories stay unverified. Intentional site customizations can be documented under `overrides` in `.emdash/site-skills.json` or `.emdash/skill-overrides.json`, reporting declared overrides rather than unexpected drift. Drift without declared overrides is a required failure with counts; local file names/content are withheld and preserved for review.

Schema measurement accepts a caller-supplied **closed, consistent offline SQLite snapshot** or a **D1 SQL export dump** (`.sql`), without WAL/SHM/journal sidecars and at most 64 MiB. A temporary private copy is opened read-only/query-only and removed afterward. The engine reads metadata, not content rows; table/column names and raw SQL are withheld. Missing DB/tables/refused evidence stays unverified; 51 physical columns fails the 50-column budget.

## Delivery rules

These rules come from updating live sites to EmDash 1.5. The certified standards profile does not cover Workers yet, so they are checked by `audit:site` and `fleet:status` rather than pinned in the standards (`scripts/workers-rules.mjs`).

### Section rhythm

One fluid section step (`--spacing-section`) is set once and used by every section; a site recalibrates it in one place rather than per page or per breakpoint, following the Bricks fluid-spacing model. Two sections on the same ground share one step: the second drops its start padding (`SiteShell sectionJoins="shared"`). Where the ground changes, both keep full padding. Named exceptions are `<Section spacing="medium|content|none">`; contextual spacing belongs to content inside text (editorial flow controls), never to sections. `audit:ui` reports a same-ground join wider than 1.5 section steps as `empty-band`. See [design framework](design-framework.md#section-rhythm-one-fluid-step-set-once).

### Declared imports

`declared-imports` warns when site source imports an `@emdash-cms/*` package that `package.json` does not declare. npm only hoists a dependency's own dependencies by accident: EmDash 1.5 nests `@emdash-cms/admin` under `emdash`, and a plugin page importing it undeclared stopped type-checking and building. Declare it at the exact version EmDash uses.

### Workers delivery

A Workers site is one with a Wrangler configuration file (`wrangler.jsonc`, `wrangler.json`, `wrangler.toml`) or a `cloudflare.config.ts` for the Cloudflare CLI; without either, these rules are not applicable.

- `workers:config-source` warns when a site has both a Wrangler file and `cloudflare.config.ts`. `cf` ignores the Wrangler file while Wrangler and Baseline's D1 and R2 tools still read it, so the two drift. Keep one; Baseline sites keep Wrangler for now ([Cloudflare CLI and Wrangler](cloudflare-cli.md)).
- `workers:astro-adapter` fails when EmDash 1.5 or newer runs with `@astrojs/cloudflare` below 14.4. EmDash 1.5 brings `sanitize-html` and PostCSS into page rendering, and older adapters leave PostCSS's `require("path")` in the Workers bundle, so every page answers 500. A local Node build does not show it; a Workers rehearsal does.
- `workers:html-cache-per-build` warns when a site's own cache provider in `src/lib` keys HTML by URL only. After a deploy, the edge cache then keeps serving the previous build's pages, which point at stylesheets the new deploy no longer has, and pages render unstyled until the entries expire. Add a per-build id to the HTML key (the Baseline provider uses `__SITE_BUILD_ID__`, defined in `astro.config.mjs`); media keys stay as they are.
- `workers:runtime-locals` fails when site code under `src` reads `locals.runtime.ctx`, `.env`, `.cf` or `.caches`. `@astrojs/cloudflare` on Astro 6 and later turns each into a getter that throws, so the request answers 500: Baseline's own media middleware read `runtime.ctx` in standards 0.9.0 to 0.11.0 and every image on a Workers site failed. Read `locals.cfContext` for `waitUntil`, `import { env } from "cloudflare:workers"` for bindings, `request.cf` and the global `caches`. `fleet:status` lists the same files.

## Stable report contract

**Installed is not used.** The `design-system:tokens-and-rhythm` and `design-system:card-and-breakout` flags detect that the stylesheet, shell and Card carry a primitive. They are `true` on a site where no route uses it. `design-system:primitive-usage` reports adoption next to them: for every public `.astro` route under `src/pages` (underscore-prefixed files and directories excluded) it counts `data-reveal`, `data-sticky-header`, view-transition names (`view-transition-name:`, `transition:name=`, `<Card transitionName=…>`, `mediaTransition(…)`, `.vt-morph`) and `.surface-elevated|glass|spotlight|grain` in the route file and the local `.astro` files it reaches through relative imports. `routes` lists the counts per route, `totals` and `routesUsing` aggregate them, and `installedButUnused` names primitives that are installed and used on no scanned route; the follow-up plan then adds a design-judgment item. The surface classes are an optional recipe, so they are counted but never listed there: installed and unused is their expected state. Routes are labelled `route-001`, `route-002`, … in the sorted order of those files, so no target filename enters the report. Limits: `SiteShell.astro` and `Card.astro` implement the primitives and are not counted as usage; script blocks and comments are ignored; non-relative (aliased) component imports are not followed and are counted in `unresolvedImportCount`; a name set only in a stylesheet appears in `stylesheetViewTransitionNameCount`, not per route; at most 300 routes are scanned (`truncated`). The rule passes whenever routes were scanned. Unused is not a defect and never changes a strict outcome.

Reports use **schemaVersion 3** (archived v2 reports still validate), documented in [the JSON Schema](../standards/site-audit-report.schema.json). The generator and Markdown/output adapters validate it. Rule IDs are unique; summary totals must match rule statuses. Invalid versions, fields, evidence paths, statuses, non-JSON values and duplicate IDs are rejected. Version 1 scaffold reports remain historical receipts; regenerate them rather than relabeling them as v2.

Each rule carries version, required/recommendation severity, expected/observed facts, evidence, confidence, applicability, remediation and verification bounds. Sensitive configuration, env, content rows, private Git paths/remotes and arbitrary package names are withheld. A rule pass proves only its stated static observation.

Ordinary invocation exits 0 after producing findings. `--strict` exits 1 for implemented required fail/unverified rules, including unsupported configuration, managed skill inventories, physical schema and opted-in caching. `--strict-fails` exits 1 only if a rule evaluates to `fail` (ideal for CI pipelines targeting profiles with unverified platform status). Usage, standards or unsafe-output errors exit 2. Recommendations can remain unverified without failing strict mode.

Markdown reports (`report.md`) automatically append a prioritized **`## Recommended follow-up plan`** grouping open findings into 5 actionable tracks:
1. **Track 1 — Synchronize skills & physical schema** (`skills:site`, `skills:emdash`, `physical-schema`)
2. **Track 2 — Modernize design-system primitives & component quarantine** (`design-system:tokens-and-rhythm`, `design-system:card-and-breakout`, `design-system:quarantine-hud`)
3. **Track 3 — Build the routes the Art Direction Record decides & calibrate on `/_styleguide`** (`breakoutPageCount`, `surfaceUsageCount`, `worldPrimitiveUsageCount`, `installedButUnused` and per-route counts in `design-system:primitive-usage`, `calibrationRecord` in `audit/component-calibration.md`)
4. **Track 4 — Evaluate framework, Node policy & prebuild alignment** (`dependency:*`, `node-policy`, `schema-prebuild`)
5. **Track 5 — Execute live browser & EmDash editor verification** (`route-capture-evidence`, `editor-save-reload`, `visual-accessibility`)

When running an audit or completing a modernization pass, agents must follow the `new-site-workflow` brownfield loop (**Audit → Propose Follow-Up Plan → Execute Approved Track → Re-Audit & Propose Next Track**) rather than stopping after a static report or primitive drop-in.

## First recipe: schema-budget-prebuild@1

This deterministic code recipe adds the schema check before an existing simple prebuild hook. It changes **only package.json**. It never executes the hook, installs packages, commits, deploys or touches CMS data/media.

Example:

```json
"prebuild": "node scripts/prepare-assets.mjs"
```

becomes:

```json
"prebuild": "npm run check:schema-budget && node scripts/prepare-assets.mjs"
```

Supported source: locked Astro **7.4.0**, EmDash **1.3.0**, `build: astro build`, the supported `check:schema-budget` command and exact reviewed hashes of both schema helper files. The hook can be absent/empty, one simple `node scripts/name.mjs` command, or one `npm run name`. Complex shell chains, modified helpers, missing tools, other versions and uncertain scripts are refused for manual review. Existing metadata and hook behavior are preserved; package JSON may be reformatted using its existing indentation/newline style. The lockfile is unchanged.

Use a clean committed feature branch, preferably a disposable clone first:

```sh
# From the tooling checkout, prepare the target copy's review branch:
git -C ../my-site-copy switch -c chore/schema-budget-preflight

# Run these from Baseline's tooling checkout:
npm run audit:modernize -- --root ../my-site-copy --recipe schema-budget-prebuild@1 --plan ../private-plans/run-001
# Inspect plan.json: recipe, revision, helper hashes, before/after package hashes and hook change.
npm run audit:modernize -- --root ../my-site-copy --apply ../private-plans/run-001/plan.json
# Inspect git diff and run the site's authorized checks separately.
npm run audit:modernize -- --root ../my-site-copy --rollback ../private-plans/run-001/plan.json
```

Without `--apply` or `--rollback`, the command only plans. Without `--plan`, JSON goes to stdout. Plans/backups must be outside the target, never overwritten, and private: the byte-exact package backup may contain project-specific script values. The plan binds target identity, branch, Git revision, original and proposed bytes, supported helper hashes and recipe version. Staged/untracked changes or unrelated tracked changes cause refusal. Main/master and detached HEAD are refused. Do not change branch/revision after review; regenerate the plan when preconditions change.

Apply uses a private backup, outside-target lock/journal and atomic package replacement. Applying the same plan twice makes no second target change. An already-correct hook is a zero-write no-op. Rollback restores the exact original bytes and refuses post-apply edits or a changed backup/revision. After committing an applied change, use a reviewed Git revert instead of this uncommitted-change rollback.

A prepared journal can finalize safely after an interrupted package rename. If a dead process left `recipe.lock`, verify it is stopped and inspect the plan/journal/backup before removing that one outside-target lock and retrying. Never delete a live lock automatically. There is no automatic rollback of unrelated work.

## Verification and pilot exit

The tests use disposable repositories to apply twice, roll back twice, reject stale/tampered plans and recover prepared journals. A real npm lifecycle test uses the real schema helper with a **synthetic build executable**: 51 columns prevents both the preserved hook and build; a valid schema allows both. This proves ordering/gating, not a second Astro runtime certification. The normal starter production build is checked separately.

For a downstream pilot, record its brief, runtime, languages, source revision, snapshot provenance and outstanding integrations. Diagnose first, select a supported recipe, preserve the before report/captures, review the branch diff, run local visual and real public/editor checks, and rehearse rollback before rollout. Do not update visual goldens to hide a finding. Preserve the original design/content requirements.

The local synthetic pilot exercises this flow; individual client acceptance is still required before general rollout. Cloudflare Worker/D1/R2 and registry/media adapters remain planned for subsequent milestones; no production data or deployment follows from diagnosis or this recipe. Browser verification stays local, outside push/PR CI and build/deployment dependencies.

## Import route and editor observations

`--evidence` reads a caller-supplied **evidenceVersion 1** bundle and its relative artifacts. It never starts a browser, fetches URLs, executes target code or contacts a CMS. Report schema remains v2. The new `route-capture-evidence` and `editor-save-reload` rules are recommendations when evidence is absent and required when explicitly supplied. Missing, stale or refused evidence therefore fails opted-in strict verification. Captures never turn the separate accessibility/provider/Cloudflare findings into passes.

The bundle has exactly these fields:

| Field | Contract |
| --- | --- |
| `evidenceVersion` | `1` |
| `capturedAt` | ISO timestamp within 30 days, no more than five minutes in the future |
| `runtime` | Same explicit audit runtime profile |
| `binding` | `targetId`, Git `revision`, and `workingTreeSHA256` from `evidenceBinding(root)` in `scripts/audit-runtime-evidence.mjs` |
| `expected` | Nonempty array of declared `{route, state, locale, viewport: {width, height}}` scopes; state is `public` or `editor` |
| `captures` | One fact per expected scope, plus `httpStatus`, `ready`, `overflow`, `consoleErrors`, `annotationCount`, and `screenshot: {path, sha256}` |
| `editors` | Array of `{route, locale, field, surface, receipt: {path, sha256}}`; an empty array cannot verify saving |

Each artifact path is relative to the bundle directory. Absolute/traversing/linked paths, missing files, changed hashes and files over 8 MiB are refused. The bundle is limited to 1 MiB, each list to 200 items, and total artifact reads to 64 MiB. Screenshots are PNG viewport captures whose header dimensions match the declared viewport; ingestion checks bytes/hash/header, not image quality or perceptual differences. Preserve full-page captures and visual diffs separately when needed. Declared coverage is explicit evidence scope, not discovery or proof that every route/state/locale was tested. Report observations retain the declared matrix, capture facts and tested field scopes without editorial values. Ingestion trusts the supplied observations as attestations; file hashes establish integrity and binding, not independent truth or source authenticity.

The binding includes exact bytes of all tracked and unignored files (bounded to 10,000 files, 8 MiB each and 256 MiB total), and a hashed checkout identity. HEAD alone cannot conceal uncommitted changes. Ignored databases, media and environment settings are outside this source binding. Collect new evidence after applying the recipe; an old bundle becomes unverified even if HEAD is unchanged. Moving to another clone requires its own binding and reviewed capture run.

Editor receipt JSON has exactly `route`, `locale`, `field`, `surface`, `beforeSHA256`, `submittedSHA256`, `reloadedSHA256`, `publicSHA256`, `saveHTTPStatus` and `restored`. The changed value must differ from the original; submitted, editor-reloaded and anonymous-public value hashes must agree; save must return 2xx; the fixture must be restored. Use `emdash-inline` or `emdash-admin` only for an actual supported editor interaction. `cms-api` receipts are counted separately and never verify editor UI saving. The declared matrix must include public and editor captures for each tested route/locale. Markers and dictionary/unannotated text remain observations only. Registration, other fields/locales, permissions, Portable Text/media fidelity and provider delivery need their own acceptance evidence. Real editorial changes must be explicitly authorized; do not perform synthetic write/restore probes against production.

## Repeat the disposable fixture pilot

On the pinned local renderer (Windows, macOS or Linux), run:

```sh
npm run audit:pilot -- --out audit/phase-4-2026-10-16/pilot-new-run
```

Choose a new output directory. This manual command refuses CI, creates and clones an older-workflow fixture on `codex/phase4-pilot`, seeds a fresh disposable EmDash database and never copies a working DB, uploads or environment credentials. It uses the current locked Node/SQLite framework profile (Astro 7.4.0 / EmDash 1.4.0); the earlier published pilot receipts were executed on 1.3.0 and are historical evidence, not a fresh run of this optional pilot on 1.4.0. The older behavior is the missing schema guard before an existing prebuild hook. Fixture skill receipts describe local inventory equality, not an upstream refresh.

The runner uses development setup only to seed/authenticate the isolated instance, then runs the normal built Node server for captures and real inline title save, publish, reload, anonymous read and restoration. It captures public home/about/post and editor about at 390, 768 and 1440 pixels before and after remediation. It supplies a closed offline seeded DB snapshot to the audit, inspects the plan, applies twice, runs measured preflight and the normal build, compares route screenshots, rolls back twice and checks exact package/source restoration and clean branch state. Both JSON and Markdown v2 reports are retained. Servers, dependency junction, disposable repositories and private DB are removed; failed server logs stay ignored locally.

Review the report findings, `reviewed-plan.json`, capture bundles/PNGs, field receipts and `verification.json`. Only synthetic/permission-cleared evidence belongs in this repository. A passed fixture rehearsal supports the bounded recipe and ingestion pipeline; it is not certification of a client site, arbitrary legacy frameworks or Cloudflare infrastructure.

Sources: [Astro cache configuration](https://docs.astro.build/en/reference/configuration-reference/#cache), [EmDash architecture/configuration](https://docs.emdashcms.com/concepts/architecture/), [Cloudflare D1 limits](https://developers.cloudflare.com/d1/platform/limits/).

## Production contracts beyond offline diagnosis

The field-hardening contract lives in [Cloudflare recovery](cloudflare-backup-restore.md), [edge lifecycle](edge-cache-lifecycle.md) and [scanner-safe forms](newsletter-architecture.md). These require live evidence; audit:site does not certify them. D1/media/key restore drills and pre-migration receipts, setup-status lockdown plus external setup restrictions, exact-case retained assets, publish/purge and cron visibility, and authenticated domain-isolated webhooks remain runtime checks.

Read CMS/raw/nested flags through isCmsFlagSet (true or 1) or isCmsFlagEnabled (nullish defaults on, otherwise explicit true/1). Do not use Boolean(value) or === true at unnormalized boundaries. EmDash 1.3 normalizes declared collection booleans, not arbitrary nested/plugin/raw rows. Malformed string flags fail closed. The local helper, metadata/URL guards, setup probe and archive behavior have unit coverage; that does not establish Cloudflare deployment success.
