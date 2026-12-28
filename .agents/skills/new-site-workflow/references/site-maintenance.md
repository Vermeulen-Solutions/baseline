# Scoped site maintenance

Audit JSON v3 classifies findings as `bounded_recipe`, `design_judgment`, `verification_required` or `review_required`; current readers also accept legacy v2. Classification is not authorization or proof that a recipe's source/lock/revision preconditions hold. Treat zero expressive counts and fluid advisories as contextual leads; preserve suitable restrained layouts and explicit exceptions. Missing evidence calls for inspection, not invented data, replacement themes or automatic dependency/skill upgrades. Group the actionable plan accordingly while retaining the concrete recipes below and the user's existing implementation/release scope.

Use the sections relevant to the request. This reference maps changes across
site surfaces; the existing specialists own implementation. An isolated edit
does not need a new workflow track or a separate planning document.

## Establish the change and its owner

Read the installed profile, instructions, relevant source and current progress.
Use `baseline:inspect` when its source-derived paths help; its presence and output
are optional. Read the actual sources before treating them as current facts.
On EmDash, source and seed files do not establish the live schema or content.

Turn the request into an observable result and identify what must be preserved.
For example, “make Services 25% tighter” changes that region's gap while the
reference grid, copy and navigation stay unchanged. “Add an optional field”
keeps older entries valid and defines the public behavior when it is absent.
Resolve only consequential missing choices; continue useful independent work.
When a request implies a new page archetype, collection, or custom interactive
widget, check [Reuse or cut first](discovery-and-content.md#reuse-or-cut-first)
and present any simpler reuse or cut option alongside the requested build.

### Prove brownfield UI findings before proposing changes

Every styling or UI finding on an existing site requires three verified proofs before entering an audit report or follow-up plan:

- **Contract:** cite an explicit decision in the Art Direction Record, `src/styles/global.css`, or a direct visual/copy contradiction within the same visitor task. Repetition, a personal stylistic preference, or an omitted optional pattern does not establish a contract.
- **Runtime:** trace the actual import graph, cascade layer, and rendered route to confirm the cited token, rule, or component reaches the surface in production.
- **Correction:** state one concrete change that reuses an existing token, primitive, or pattern (or name why the existing system cannot express it).

Re-open each cited file to falsify candidates before presenting them, and cap unrequested polish proposals to the three highest-leverage verified findings. When a proposed change touches a shared token or shared component, list three consumer sets explicitly in the plan: **Inherit** (consumers that receive the change intentionally), **Verify** (sibling routes or states that need rendered re-checking), and **Exclude** (accepted local exceptions kept untouched).

### Turn an audit into a delivery plan

Follow [Audit requests and release completion](decisions-and-release.md#audit-requests-and-release-completion): an unqualified audit request asks for an actionable follow-up plan, boundaries, meaningful decisions, and release scope (commit, push, deploy target, live checks) first, without applying unrequested code or CMS changes; once authorized, carry through release without repeated continuation prompts.

### Older sites and command availability

Commands named in Baseline skills are this starter's script names. Older or receipt-free checkouts often lack newer scripts (`verify`, `verify:fast`, `doctor`, `audit:html`, `check:art-direction`, `design:tokens`, `test:design`, `sync:baseline`, `audit:page`) or `docs/` guides: inspect `package.json` `scripts` (and `commands` in `baseline:inspect --json` when installed, noting it covers core scripts only) before running any named command. When a command is absent, use the site's own equivalent from its `AGENTS.md` and `package.json` (for example `typecheck`, `test`, lint, and `build` in place of `verify`) or run manual source and browser checks and report them as manual. Never install Baseline tooling or CMS packages solely to match a script name; adding missing capabilities is a separate reviewed adoption via `docs/baseline-updates.md`.

## Route the change by scope and reversibility

Before planning, read the affected source and run `git log -n 10 --oneline` on the current branch: the plan then follows the repository's recent conventions and does not redo or undo recent work. Take the first row whose fact holds. The rows run from the heaviest to the lightest, so a two-file change to a redirect is still a contract.

| Fact about the change | Route | What exists before the first edit |
| --- | --- | --- |
| Hard to reverse or with a wide blast radius: a live schema or D1 migration, a bulk CMS write, a public URL or redirect change, an authentication, CSP or form-endpoint change, a breaking change to a shared primitive's props or defaults | [Change contract](#change-contract-agreement-to-proof) | `audit/contracts/<slug>.md` with `A1..An` paired to `P1..Pn`, rollout and rollback; `npm run check:contracts` passes |
| Spans more than one pull request or session | [Phased plan](decisions-and-release.md#phased-multi-session-plans) | the plan file, with the current phase's decisions resolved |
| Touches 4 or more files, a shared component or token, or leaves a product or edge-case question open | [Scoped plan](#scoped-plan) | the read-only scoped plan, shown in chat |
| 1 to 3 local files, undone by reverting one commit | Recipe | the matching recipe in [day-2-recipes.md](day-2-recipes.md), or the loop in this file |

A phase of a phased plan that meets the first row writes its own contract. Every route records a [rollback anchor](#record-a-rollback-anchor-before-the-first-edit) and ends with the [pinned verification table](#pin-verification-to-a-commit).

### Scoped plan

Draft it read-only: no source edits until it has been shown. Keep it to one screen.

- **Result:** the observable outcome in one sentence, and what stays unchanged.
- **Confirmed from code:** facts settled by reading source, each with its `file:line`. These are not questions for the owner.
- **Genuinely unresolved:** each open question, why its answer changes the implementation, and the recommended default.
- **Changes:** `Area | Files | Summary` rows.
- **Out of scope:** what this change leaves alone.
- **Verification:** the rows the [pinned verification table](#pin-verification-to-a-commit) will hold.

Ask the unresolved questions in chat ([decisions-and-release.md](decisions-and-release.md#decision-and-question-policy)). When authorization already covers the work and every question has a recommended default, record the defaults as assumptions and continue.

### Change contract (agreement to proof)

A contract fixes, before the first edit, what the change promises and how each promise is proven. Scope then cannot drift silently, and the proof is not chosen after the result is known. Save it as `audit/contracts/<slug>.md`:

```markdown
# <Change title>

Status: Draft
Rollback anchor: <commit SHA>; <D1 Time Travel bookmark, when production data is written>

## Scope
In: ... Out: ... Invariants: what stays true throughout (existing entries load, published URLs answer).

## Agreement
| ID | Observable requirement |
| --- | --- |
| A1 | /old-services answers 301 to /services |

## Proof
| ID | Proves | Command or observation | Status |
| --- | --- | --- | --- |
| P1 | A1 | request /old-services on the built preview and read the Location header | Unrun |

## Rollout & Rollback
1. Step, and the rollback that undoes it (returning to the anchor).

## Revision History
| Date | Change | Reason | Agreed by |
| --- | --- | --- | --- |
```

- `Status` is `Draft`, `Agreed` or `Verified`. Each proof row's status is `Pass`, `Fail`, `Blocked` or `Unrun` ([the four states](#pin-verification-to-a-commit)).
- Every `A<n>` is named in the `Proves` column of at least one proof row, and every proof row names an existing `A<n>`: a requirement without proof is a wish, and a proof without a requirement is scope nobody agreed.
- `Verified` means every proof row is `Pass` against the final commit.
- When the scope changes mid-flight, add a Revision History row and the new A and P rows before editing further. Earlier rows stay as they were, so the record shows what changed and why.

`npm run check:contracts` validates every `audit/contracts/*.md` (sections, pairing, status) and passes when the folder is absent.

### Pick the evidence for the question

Each question a change raises has a minimum check. A check from another row is not proof for this one: a green build says nothing about an editor save.

| Question the change raises | Minimum check |
| --- | --- |
| Does it still build and type-check? | `npm run verify` and `npm run build` |
| Does the page render as intended? | the built preview at 390 px and 1440 px; `audit:ui` on the changed routes |
| Does a client script run? | headless Chromium on the route with `pageerror` and `console.error` listeners, plus rapid repeated interaction |
| Can the editor still change it? | a real save, reload and public render through the content owner |
| Does an old URL still answer? | a request to the old path that reads a 301 to the new one |
| Is the copy right for the visitor? | `check:quality` on the changed routes |
| Is an endpoint safe? | invalid, unauthenticated, honeypot and rate-limited requests refused ([Day-2 hygiene rules](#day-2-hygiene-rules)) |
| Did data survive a migration? | row counts and sample records compared before and after, on a local copy first |
| Did a non-markup refactor leave rendered HTML unchanged? | `npm run parity:html -- capture` before and `-- compare` after against the built preview |

### Record a rollback anchor before the first edit

Write down the commit the change starts from (`git rev-parse HEAD`) in the plan, contract or tracker, and on EmDash with D1 a Time Travel bookmark before any production write. A rollback then has a known target instead of a guess. Until a check has run against the edited source, describe the change as "changed in code, not yet tested", never as fixed or done.

## Follow the affected surfaces

| Request | Inspect before changing | Evidence for completion |
| --- | --- | --- |
| Spacing or visual tokens | Target route, primitive controls, `global.css`, shell policy and the existing Art Direction Record | Requested geometry at several widths; unchanged reference composition, copy and navigation; applicable token diagnostics |
| Content field or type | Actual schema, existing entries, editor form, queries, detail/list templates and draft behavior | Valid/invalid values through the real loader or CMS; legacy entries still work; correct form/rendering and publication state |
| Shared component | Component, imports/consumers, wrapper defaults, slots, editorial boundaries and edit attributes | Representative consumers and styleguide states; retained accessibility, content ownership and compatible defaults |
| Public route | Route/content source, links, navigation owner, metadata and previous URL | Correct destination, discoverability, metadata and draft exclusion; 301 for a renamed or removed public URL |
| Add or upload images | Installed profile, selected destination, source files, intended use, image policy and `docs/media-preparation.md` when installed | Prepared stored copies; source archive outside the library/Git; accurate metadata and verified stored bytes or static asset paths |

Trace dependencies rather than changing every listed surface by default. State
why a surface is unaffected when that matters to understanding the result.

## Spacing and shared components

Use `astro-site-design` for implementation, the established visual gate, and the critique and polish passes in [design-critique.md](design-critique.md#day-2-changes) when the change alters rendered appearance. Preserve the site's selected direction and shell policy. `docs/design-framework.md` and `docs/native-composition.md` describe the installed controls.

Choose a primitive prop for one instance, regional aliases for a composition,
root aliases for structural spacing across the site, and the base scale only
for a global recalibration. A local Grid can use
`gap="calc(var(--layout-grid-gap) * 0.75)"`; other grids then retain their gaps.
Keep layered CSS and avoid adding flow margins to an already gapped relationship.
Preview token CLI changes before writing. A new lane preset is a broad change,
not a convenient way to adjust one section.

For a shared component, search its consumers and inspect representative uses
before changing defaults. Preserve editorial rendering, forwarded attributes,
slots and live edit targets. Prefer an instance control when the request is
local; test a shared default across the consumers it actually changes.

## Content changes by profile

- **static:** pair the typed schema with the file content, queries and templates.
  Exercise the real Astro loader, not only a separate validator. Keep existing
  entries valid when a new field is optional; omit its display when absent if
  that is the requested behavior. Preserve static routing and draft filtering.
- **static-sveltia:** follow the static path and pair the browser form in
  `public/admin/config.yml` with the schema's name, type, requiredness, bounds
  and empty-value behavior. Verify actual accepted and rejected content values.
  Rendered output and form configuration checks leave authenticated
  upload/save/commit/rebuild acceptance pending until it is observed.
- **emdash:** use `emdash-content-modeling` and the relevant building/CLI skills.
  Inspect the selected instance's schema and existing entries through supported
  tools. Preserve records with an appropriate compatible migration; use dual
  reads/backfills while old and new shapes coexist. Update queries, forms/live edit targets and
  templates together. Seed changes describe new installs and do not migrate
  live records. Include remote databases only when they are configured and in
  scope; source edits do not transfer CMS content or media.

Use request-specific boundary cases. For a requested integer from 1 through 60,
for example, accept both endpoints and reject out-of-range, fractional and
string values through the actual loader. Also build an existing entry with the
field omitted. Those boundaries are an example, not defaults for every field.

Navigation follows its actual owner: static site configuration or the selected
CMS menu records. Keep new-install seed defaults separate from those live edits.
Verify typing, save, reload and public/draft behavior when CMS edit targets change.

## Verification and a resumable handoff

For a full Baseline catch-up, use the existing-site update workflow in
`docs/baseline-updates.md` from a current published reference. Compare packages,
skills/instructions and starter capabilities separately. Bounded sync cannot add
new packages, scripts or managed paths, and EmDash skill synchronization does not
update CMS site source. Older sites without helpers/receipts need reviewed manual
integration, preserving original provenance. The versioned EmDash standards audit
is useful diagnosis but does not enumerate every current Baseline capability.
Record adopted, deferred and conflicting changes alongside actual acceptance.

### Framework upgrade checks

When a site upgrade changes EmDash, Astro or the Cloudflare adapter, apply the
installed release notes and verify:

- The core package, its exact companions, the Cloudflare adapter and any
  `@emdash-cms/sandbox-workerd` install resolve one `emdash` version
  (`npm ls emdash` / `pnpm why emdash`). The sandbox runner vendors its own core:
  EmDash 1.5 needs runner 0.9.7 (0.9.6 pulls EmDash 1.4.0); EmDash 1.6 needs 0.9.8;
  EmDash 1.7.0 needs 0.9.9, 1.7.1 needs 0.9.10, and 1.8.0 needs 0.9.11.
- After an upgrade to EmDash 1.6, run `npx emdash media repair-usage --all` once
  against the deployed site, and pass `{ locale: Astro.currentLocale }` to menu
  and taxonomy reads on multilingual sites.
- After an upgrade to EmDash 1.7 on Workers, `src/worker.ts` re-exports
  `EmDashWorker` as its default (a custom `fetch` or `scheduled` extends it),
  so scheduled publishes purge Workers Cache; `npx emdash doctor` flags the old
  object export. Scripts that sign in through `/_emdash/api/setup/dev-bypass`
  or `auth/dev-bypass` run against `astro dev` only (from EmDash 1.8 those routes are omitted from built apps, completed setup routes return 404, and HTTPS origins use `__Host-` session/preview cookies).
- On Workers with EmDash 1.5 or later, `@astrojs/cloudflare` is 14.4 or newer.
  Older adapters leave a `require("path")` in the Worker bundle and every page
  answers 500; a local Node build does not show it.
- Every `@emdash-cms/*` package the site's own source imports is declared in
  `package.json` (EmDash 1.5 no longer hoists `@emdash-cms/admin`).
- A site cache provider keys HTML edge-cache entries per build, so the deploy
  cannot serve the previous build's pages pointing at deleted stylesheets.
  `audit:site` and `fleet:status` check these three Workers rules.
- Every Astro config, including a separate Worker config, passes the canonical
  origin through `emdash({ siteUrl })`; runtime `EMDASH_SITE_URL` is not enough.
- The release's public-HTML cache policy is present. EmDash 1.4 removed
  automatic page validators; preserve private/no-store and site policies.
- Site-owned version guards and format assumptions were re-read. A helper written
  for the old core version is not automatically compatible.
- Starter-derived rehearsals are treated as templates. Readiness text, collection
  slugs and expected content may not exist in a replaced site.
- A D1 Time Travel bookmark is recorded before deployment, and a release that
  runs EmDash migrations is rehearsed first on a local copy: `npm run
  db:export-d1` (plain `wrangler d1 export` refuses EmDash's FTS5 tables), then
  `npm run db:rehearse` with the updated build and `--compare` after the first
  request. Never rehearse on a preview version bound to the production D1: it
  migrates production. Registry plugins are updated in the admin under Plugins,
  Check for updates before the core update, so the rehearsal covers them.
  Explicit local rehearsals that refuse `CI`/`GITHUB_ACTIONS` are run with the
  variable unset, not with a weakened guard.
- The exact branch, build/deploy command, deployed version and
  `/_emdash/api/health` result are recorded; every exposed hostname is checked
  with `npm run check:live -- --origin <url>` (every sitemap page and every
  stylesheet answers).
- An older site may not have `db:rehearse`, `check:live` or `audit:site`. Run
  them from a current Baseline checkout inside the site folder, for example
  `node <baseline>/scripts/d1-rehearse.mjs ...`; they read the site's own
  configuration, and `db:rehearse` also uses the site's own Wrangler. On a
  project with `cloudflare.config.ts` (the Cloudflare CLI) they stop rather
  than read a Wrangler file `cf` ignores ([Cloudflare CLI and Wrangler](https://github.com/Vermeulen-Solutions/baseline/blob/main/docs/cloudflare-cli.md) (`docs/cloudflare-cli.md` in a Baseline checkout)).
- On Node sites with local media storage, when the upgrade touches Astro, EmDash,
  Sharp or image configuration, the installed `npm run check:native-images`
  passes. It builds and serves disposable fixtures, checks responsive WebP
  output and media uploaded after the build, and removes everything it created.
  It needs port 4332 free.
- When the upgrade touches EmDash, React, the icon package or the bundler, the
  installed `npm run build:analyze` receipt is compared with the previous one
  for editor/admin bundle growth (`docs/client-bundles.md`), followed by a real
  editor select/type/save/reload check.

See `docs/emdash-1.8-upgrade.md` for current version behavior and
`docs/cloudflare-backup-restore.md` for recovery.

For image additions, use the general `media:prepare` workflow when installed;
no WordPress source metadata is needed. Inspect photographic/artwork/preserve
presets and any review findings before using eligible `upload/` copies. Static
sites add prepared files to `src/assets/`; EmDash's `media:upload` records and
verifies the selected instance's returned media IDs and stored bytes. Reconcile
an ambiguous POST before retrying. This local workflow does not intercept client
browser uploads or sweep existing media records. Older installed sites need the
explicit tooling adoption in `docs/baseline-updates.md`.

Use the installed instructions and `package.json` to select commands. Current
static profiles provide `verify`, `build` and `check:dev-tools`; EmDash uses its
doctor, verification, build and HTML-audit workflow. Older installs may differ.
Keep CMS tooling out of static projects. For upstream updates, static profiles
use reviewed `sync:baseline` candidates; EmDash uses its installed skill helpers.
Preserve provenance, local edits, conflicts and the authorized application scope.

Match acceptance to the change: inspect affected and reference compositions at
narrow/intermediate/wide widths for layout work; check real content validation,
legacy entries and editor behavior for content work. Record failed attempts and
remaining limits. A generated checklist, typecheck or build cannot establish
all rendered, editor, provider or accessibility acceptance.

If an approval or policy review rejects cleanup, keep the owned paths or process
IDs and the exact rejection in the handoff. Continue independent permitted work.
Retry only when a permitted change addresses the review's stated concern;
switching shells or APIs alone does not address a rejection. Otherwise report
cleanup as pending. Ordinary command errors, such as an unavailable executable,
can use safe recovery within the task's existing authorization.

### Reconcile completion before handoff

For a request with several deliverables, keep a compact requirement-to-evidence register in the existing tracker or handoff. Reuse its route inventory instead of creating a second required document. An isolated edit needs only a short equivalent record.

| Requested result | Route / state / scope | Implementation or decision | Observed evidence | Status / remaining action |
| --- | --- | --- | --- | --- |
| Each user deliverable, including proposals and acceptance | Named URL, viewport, editor or provider state as applicable | Changed source or preserved decision | Actual check result, capture or round trip; distinguish attempted/failed checks | Planned, implemented, verified, blocked or explicitly deferred with reason and owner |

Before a final response, reconcile every requested result against source and evidence. A proposal reconstructed after route edits does not satisfy a requested pre-implementation review. A passing build does not close browser, editorial or provider rows. Continue unfinished required work within existing authorization when supported tools/access remain available. Do not silently narrow the scope or label remaining acceptance as complete; if a real blocker requires user input or an external change, state it precisely and retain the next executable action. An agreed local-only deliverable may be complete with separately named launch acceptance pending.

When resuming, reconcile historical limitations with later results: retain failed-attempt evidence, mark superseded captures/checks and update current status. Report implementation, local automated checks, rendered behavior, CMS acceptance and deployment separately. Keep brief/design facts in their established home; record what was committed, pushed or deployed only when observed.

### Pin verification to a commit

Derive the rows from the diff, not from memory: `git diff <base>...HEAD --stat` lists every changed file, and each file belongs to at least one row. Record the commit the checks ran against, since a check run before a later commit does not cover it.

Verified at `<short SHA>` against `<base>`:

| ID | Changed files | Check | Result | Evidence |
| --- | --- | --- | --- | --- |
| V1 | `src/components/Card.astro` | `audit:ui` on `/services` at 390 and 1440 | Pass | no findings |
| V2 | `src/pages/contact.astro` | invalid submission refused | Blocked | the form provider key is not available locally; the owner can run it on the preview |

Each result is one of four states:

- **Pass:** the check ran against this commit and met its expectation.
- **Fail:** it ran and did not. The row stays until a later commit passes it.
- **Blocked:** it could not run, with the concrete reason (missing access, tool or data) and who can unblock it.
- **Unrun:** not attempted yet. A handoff that still has an Unrun row says so and does not report the work as done.

When a commit lands after the table, rerun the rows whose files it touches and update the SHA.

### Read your own diff before pushing

Before each commit or push, run `npm run check:pr` (for head-SHA merge-readiness checks when installed; use `npm run code:map` to trace `scripts/` or `src/lib/` callers before refactoring), then read `git diff <base>...HEAD` once from top to bottom and check four things:

1. Every changed file belongs to the agreed scope; no stray debug output, temporary files or unrelated reformatting.
2. The empty, error and missing-field states of the changed code are handled.
3. No secret, token, private key, local address or preview URL is in the diff.
4. Every agreed requirement (scope line, contract row or register row) has its verification row.

## Day-2 hygiene rules

- **Post-build inspection budget:** After initial launch QA, verify routine edits with `npm run verify`, `check:quality` on changed routes and `audit:ui` (at `390` and desktop widths when layout, grids, widths or navigation change). Skip full multi-screen `design:look` screenshot sheets on minor edits unless the owner reports a visual defect or the task is a broad redesign.
- **Owner copy versus interface chrome:** Wording the site owner rewords (section headings, intros, notes, button labels) belongs in CMS or site-config fields with translated fallbacks; visitor interface chrome (skip link, menu toggle label, form labels, empty states) belongs in code strings.
- **Unwired forms and sample personas:** Until a form handler is connected, render the designed form with a `disabled` submit button and a one-line notice under it stating messages are not sent yet, and ask about delivery in the closing message rather than stopping the build. For fictional sample people, render initials rather than stock stranger portraits.
- **Negative endpoint checks:** Before finishing any added or changed form handler or API endpoint, send invalid, unauthenticated, honeypot and rate-limited requests to confirm each is refused, then clear any local rate-limit state created during testing.

## Upgrading an earlier Baseline site (design & primitive modernization)

When asked to review, audit, or improve the design of a site built on an earlier version of Baseline (whether EmDash or static):

First establish whether this is primitive modernization/refinement or a significant visual overhaul. Preserve the accepted direction for refinement. A larger redesign uses the concept pass in `site-art-direction` and stages 4–6 of `new-site-workflow`, and when the owner reviews interactively proxy the live dev server through `npm run design:review -- serve --proxy <origin>` (`BASELINE_SOURCE_LOC=1`, `wait`, `Settle section` DNA cards, `Rounds` wipe curtain, and `--client-share` for client sign-off) following [Settle one section, then carry it across the site](../../site-art-direction/references/design-iteration.md#settle-one-section-then-carry-it-across-the-site); backporting utilities alone is not an overhaul. For shared agency components maintained across multiple sites, use `npm run patterns:sync` (`docs/pattern-packs.md`). Primitive flags and usage counts diagnose installed capabilities, not visual quality or mandatory per-route adoption.

Use the implementation steps below only within the selected scope. When the request is to audit first, diagnose and present the follow-up plan before backporting primitives or editing routes.

1. **Diagnose the installed primitive generation**:
   - On EmDash sites, run `npm run audit:site -- --root <site-path> --out <private-report-dir>` and inspect `design-system:tokens-and-rhythm` and `design-system:card-and-breakout` (`columnGrid`, `namedGrounds`, `tactileActionVariants`, `cardTransitionMorphing`, `siteShellChoreography`, `worldPrimitiveUsageCount`; `optionalRecipes` and `recipeUsageCount` are reported for information and are never something to add).
   - On static/Sveltia sites, run `npm run sync:baseline -- --ref <SHA>` (or inspect `src/styles/global.css`, `src/layouts/SiteShell.astro`, `src/layouts/Base.astro`, and `src/components/Card.astro`) to see which shared primitives are missing.
2. **Backport shared primitives without overwriting client identity**:
   - From a Baseline checkout, `npm run site:files -- --site <site-path>` lists which Baseline-owned code files the site has unchanged (behind), edited, or lacks. `--apply` replaces only the unchanged ones, keeps backups, and puts Baseline's version of each edited file under `.baseline/incoming/` for a hand merge; name new files with `--files` once their wiring is planned.
   - Preserve the site's calibrated `@theme` palette, `--font-display`, `--font-body`, and `AGENTS.md` `## Art Direction Record`.
   - Merge the core `@layer base` and `@layer components` blocks of `src/styles/global.css`: the `.column-grid` page grid with its `@property` placements, `[data-ground]` named grounds, `data-pause` and `data-join="tight"`, the `--reveal-name` and `--ease-world` hooks, tactile `.btn--secondary` / `.btn--ghost`, `[data-reveal]`, `[data-sticky-header]` and View Transition rules. The optional recipes (`--font-mono` / `--font-accent` voices, `.eyebrow-telemetry`, `--surface-glass`, `.bento-grid`, `.grid-hairline`, `.ui-specimen`) encode one technical-SaaS look: merge one only where the site's Art Direction Record selects it, never to make an audit flag pass.
   - Review and adapt `src/layouts/SiteShell.astro`, `src/layouts/Base.astro` (`surface` prop + `data-sticky-header`), and `src/components/Card.astro` (`transitionName` prop). Preserve client wrappers and installed defaults; do not overwrite them solely to make an audit flag pass.
3. **Conduct a live visual & layout critique before editing routes**:
   - Capture or inspect the live site (or local preview) at desktop (`1440x900`) and mobile (`390x844`).
   - Evaluate each key route against the **Visual Self-Critique Rubric** in `astro-site-design/SKILL.md` and the **Early-Baseline & Legacy Pattern -> Modern Baseline Upgrade Matrix** (`astro-site-design/references/migration-visual-audit.md`): sections stacked at full width where the record's Layout Grid places pieces, one dark band where the world has grounds, an even beat between sections, a header that is not the recorded one, equal card rows where the content is a register or a programme, and list/detail pairs for `<Card transitionName>` morphing. Run `audit:composition` on the served pages. Use these concrete defaults to diagnose and propose improvements for observed problems, not to add every pattern; document a specific accepted-brand or route-function exception rather than silently skipping a check.
   - Present the concise **Preserve / Improve / Upgrade** proposal per route before route changes. Reuse settled decisions and authorization; resolve only consequential open choices, then implement the approved scope. Calibrate applicable components on `/_styleguide` (`audit/component-calibration.md`), run installed verification/build commands, complete the affected browser/editor checks and reconcile the register above before delivery.
