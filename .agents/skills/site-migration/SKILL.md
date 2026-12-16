---
name: site-migration
description: Migrate an existing public website into a Baseline site on any profile (static, static-sveltia or EmDash) when the source is a website builder (Webflow, Framer, Squarespace, Wix, Carrd), a static or generated export, a headless CMS or API, a source repository, or only a public URL. Routes the source intake, accounts for every route, entry, asset, form, locale, redirect and provider file, and gates completion on rendered guardrails and a per-dimension report. WordPress sources are routed to the WordPress tooling; visual redesign stays with site-art-direction and astro-site-design.
---

# Site migration

Move an existing site into this Baseline project and drop nothing silently. Every source route, entry, asset, form, locale, redirect, metadata field and provider file ends as migrated, excluded with a reason, or unresolved with an owner action. The migration is complete only when the rendered target proves it: a build, an import receipt or a worker's "done" is not evidence.

This skill owns the source intake, the accounting and the completion gate. It sits inside `new-site-workflow` (Standard track: a migration is never Express) and hands design to `site-art-direction` and `astro-site-design`, content modeling to the profile's specialist, and launch to Stage 7. Read a reference when its step begins, not up front.

## Stages and gates

| Step | What happens | Gate |
| --- | --- | --- |
| 1. Read-only intake | Identify the source type, the profile and the access you have; inspect without writing | Source type and destination branch recorded in the plan |
| 2. Preflight batch | Ask the one to three questions the source cannot answer (below) | Owner answers recorded; contract restated once |
| 3. Capture and inventory | Routes, locales, entries, media obligations, behavior, provider files | Every inventory has a count and its caps are reported |
| 4. Model and import | Profile-native content model, media fan-in, import, readback | Every imported item reads back non-empty before code consumes it |
| 5. Build | Templates and components through the normal Stage 4 and 5 references | `new-site-workflow` Stage 5 gate |
| 6. Verify | `migration:guardrails`, `migration:verify`, the never-lower floor, browser checks, the report | Completion status assigned from evidence |
| 7. Cutover | `docs/migration-cutover.md` and the Stage 7 reference | Within existing authorization only |

## 1. Which source is it?

Decide from what the owner supplied and what the source holds, not from the platform's reputation. A source can be two at once (a repository plus its live URL); take the strongest branch and use the other as evidence.

- **WordPress** (WXR, the EmDash Exporter, a WordPress dashboard or `/wp-json/`). Leave this skill. On EmDash use `wordpress-to-emdash-content` with `docs/wordpress-migration.md`; on static profiles use `docs/wordpress-migration.md` and `migration:wordpress`. Return here only for Step 6 rendered guardrails and the report shape.
- **A website builder or a public URL only** (Webflow, Framer, Squarespace, Wix, Carrd, an AI-builder site without its repository, any site where you have only the address). Read [platforms.md](references/platforms.md) for what each platform exports and what is source of truth, then [url-capture.md](references/url-capture.md) for the capture protocol.
- **A headless CMS, an API or a source repository** (Strapi, Contentful, Sanity, a GraphQL or REST backend, an exported Next.js, Vite or Astro repository, a folder of Markdown). Read [api-and-source-intake.md](references/api-and-source-intake.md). Use [url-capture.md](references/url-capture.md) as well for the visible behavior and the metadata baseline.

Source exports and code are stronger evidence than rendered pages: a rendered page shows what visitors see, not drafts, unlinked records, hidden relations or editorial metadata. Credentials come from the owner as a scoped export or a server-side token; never take a credential from browser code, a URL or a log, and never write one into a plan, capture or report.

## 2. Which destination?

Read `baseline.config.json` (absent in the root checkout means EmDash).

- **`static` or `static-sveltia`.** Content becomes typed Astro Content Collections (`src/content.config.ts`) in Markdown or data files; images go to `src/assets/` after `npm run media:prepare`. There are no CMS records, so `editable-text` guardrails are skipped and editability means "lives in a content file, not in a component". Do not load EmDash skills or add CMS dependencies to perform the migration.
- **`emdash`.** Model with `emdash-content-modeling` before importing; images go to the Media Library through `media:prepare` and `media:upload`; locales use native row-per-locale groups (`docs/internationalization.md`). Visible editorial text renders inside elements EmDash marks with `data-emdash-ref`, which the `editable-text` guardrail checks. A seed is not a content migration, and a copy under `public/` is not an upload.

The design default does not change with the source: improvement is the default and faithful reproduction is an explicit direction (`astro-site-design/references/migration-visual-audit.md`). The capture mechanics below collect evidence for either choice.

## 3. Preflight: ask once, read-only first

Inspect the source read-only first: platform, framework, routes, content sources, integrations, environment variable names (never their values), locales and limits. Do not write to the target, import, upload or contact private services yet. Then ask one stacked batch of one to three plain-language questions, each with two or three concrete choices and the safe default first (`new-site-workflow/references/decisions-and-release.md` for the question format). Do not ask the owner to list routes, metadata, forms or locales: finding them is the migration's job. Ask only the cases below that the facts raise.

**The source defines CMS content but the records are not in hand** (a repository with schemas and rendering code but no data). Ask one question with three choices:

- **Provide a read-only export or scoped token (recommended).** Keeps records, relations, locales, metadata and media.
- **Rebuild from the public site.** Use credential-free public APIs, then the rendered pages of the approved routes only. Import published evidence and report each field or relation the public site cannot show as unknown.
- **Migrate the code only.** The content stays where it is; the report does not claim content moved.

**Only part of the site moves and the request does not say what happens to the rest.** Ask what a link to an unmoved page does:

- **Keep opening the current site.** Unmoved pages keep working absolute source URLs.
- **Remove those pages.** Remove their navigation links and 301-redirect their known old paths to the nearest migrated page.

A route found after preflight keeps its working absolute source URL and goes in the report; do not interrupt the migration for it. The source stops answering when its domain moves, so a redirect to the old platform is not a disposition at cutover.

**The owner asks for a locale the source does not have.** That is new content, not migration: migrate every source locale without asking, and add a new one only on request. Write its entries from the default locale and list each as `agent-translated, unreviewed` in the report. Translate visible copy, alt text and metadata; keep brand, product and legal names as the source has them. Ask in the same batch whether its URLs use a prefix or a domain when the source shows no pattern.

**Provider files exist** (`_redirects`, `_headers`, `vercel.json`, `netlify.toml`, Worker scripts, middleware, platform redirects or header settings). Do not ask; classify every rule in the plan as exactly one of:

- `preserved`: carried into the target's redirects (`astro.config.mjs` for code-owned paths, EmDash Redirects for content), middleware or headers, and verified by a request;
- `replaced`: a different mechanism gives the same visitor-observable result, verified by a request;
- `safely-unnecessary-implementation-detail`: provider cache, purge or revalidation machinery with no external caller and no freshness contract depending on it;
- `unresolved`: with the visitor impact and the owner action.

Redirects, security headers, 404 behavior, feeds, sitemap, `llms.txt`, social metadata and forms are visitor-observable: they are never `safely-unnecessary`. Keep the source file as evidence until each rule has a verified disposition.

After the answers, restate the accepted contract once and continue. Ask again only when new evidence raises a consent or safety decision.

## 4. Capture, model, import

Follow the branch's reference for capture. Then, in this order:

1. **Inventory behavior and media before modeling.** The two-pass behavior inventory and the media-obligation list in [url-capture.md](references/url-capture.md) come before any schema, because breakpoint-only copy, module-loaded media and per-locale variants change the model.
2. **Model on the profile's terms.** EmDash: `emdash-content-modeling`. Static: typed collections with the same discipline. Requiredness, enums and default copy come from an authoritative schema or validation contract, never from what the sampled records happen to fill.
3. **One media fan-in.** Each capture lane reports the media it found; combine them once into one deduplicated obligation list, keeping every source occurrence and its alt text even when occurrences share one uploaded file. Prepare with `media:prepare` and upload from that list only.
4. **Import, then read back.** EmDash writes are create-or-update so a rerun makes no duplicates; an ambiguous write is reconciled by readback before any retry. Code consumes a collection only after at least one imported item reads back non-empty through the same API the route uses; a build over empty data proves nothing.
5. **Keep the delivery mode.** Content that was static stays server-rendered or build-time; no list-and-filter on detail routes and no browser refetch of server-rendered content (`new-site-workflow/references/build-verify-launch.md`, "Content-delivery transport parity").

For motion: when the brief asks for faithful motion parity or an audit of the source's motion, read [motion-extraction.md](references/motion-extraction.md) and run `npm run migration:extract-motion`. Otherwise the behavior inventory records what moves and the art direction decides the target's motion.

## 5. Plans are Markdown; contracts are JSON

Keep the migration plan, the decisions, the inventories' dispositions and every worker or validator report in plain Markdown in the project's established progress home (`docs/migration-review.md`, "One existing plan, separate phase receipts"). Do not invent a JSON worker ledger, decision file or second plan. JSON is reserved for what a script checks: the `migration:verify` manifest and inventories (`docs/migration-acceptance.md`), the guardrail inventory read by `migration:guardrails`, and import or upload payloads.

## 6. Verify and assign the status

Run this gate after every writer has finished. It is read-only: a failure becomes a bounded repair task or an unresolved item, never a silent fix during verification. A check that observed nothing (zero routes, zero links, zero rules) has failed. When the work was split across helpers, the validator receives the scope, the approved differences and the guardrail inventory only, not the producers' reports, so their conclusions cannot bias it.

1. **Rendered guardrails.** Write the cited inventory and run `npm run migration:guardrails` against the served build ([rendered-guardrails.md](references/rendered-guardrails.md)). Paste its `## Guardrails` block unchanged into the report.
2. **URL and content acceptance.** Build the `migration:verify` manifest from the route inventory and run it in full scope (`docs/migration-acceptance.md`).
3. **Never lower than the source.** Run `npm run check:quality -- --base <source origin> --routes <source routes> --out <private dir>` against the source and the same command against the target's matching routes. Each topic where the target has more findings than the source is repaired or listed as unresolved with an owner action. The source's own defects are not carried over: accessibility defects are fixed even under faithful reproduction.
4. **Browser pass.** Replay the whole behavior inventory on the target, scan visible text and attributes for `undefined`, `null`, `[object Object]` and `NaN`, check that every link and button has a visible or accessible name, and record the asset hosts loaded after scrolling with `capture:routes -- --record-requests` against the `forbidden-host` list.
5. **Report.** `npm run migration:verify` writes the per-dimension coverage table (routes, entries, media, forms, redirects, locales, metadata), each dimension with blocking or advisory, `discovered`, `ignored`, `denominator = discovered - ignored`, `passed` and status. Never combine dimensions into one score: full route coverage must not hide a missing entry or asset. Every unresolved item carries a `message` (what is missing and its visitor impact) and a `suggestedAction` (what the owner does next).

Assign exactly one status:

- **`complete`**: every blocking dimension passed, the guardrail block says `Result: passed`, and nothing is unresolved.
- **`complete-with-unresolved`**: the site works, the guardrail block passed, and every gap is an owner-visible unresolved item with its message and suggested action.
- **`draft-only`**: imports, readbacks, guardrails or checks are incomplete or failed. A missing guardrail block, an unknown count of entries, media, forms or routes, or a delivery regression caps the status here.

Local acceptance is the gate; a deployment is not evidence. Deploying, transferring CMS data and changing DNS follow the Stage 7 reference within existing authorization.

## Where to look

- Platform exports, source of truth, provider files: [platforms.md](references/platforms.md)
- URL-only discovery, locales, ready state, metadata, media and behavior inventory: [url-capture.md](references/url-capture.md)
- Exact-value motion and frame comparison: [motion-extraction.md](references/motion-extraction.md)
- Headless CMS, APIs, repositories, locale claims: [api-and-source-intake.md](references/api-and-source-intake.md)
- Guardrail inventory and reading the result: [rendered-guardrails.md](references/rendered-guardrails.md)
- Editorial modeling rules on EmDash: `emdash-content-modeling`; forms and media edge cases: `wordpress-to-emdash-content/references/forms.md` and `media-and-galleries.md` (EmDash), whose platform-neutral rules apply to every source
- Visual audit, preserve/improve/replace: `astro-site-design/references/migration-visual-audit.md`
- Acceptance manifest, inventories, cutover: `docs/migration-acceptance.md`, `docs/migration-content-inventories.md`, `docs/migration-cutover.md`
