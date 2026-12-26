---
name: new-site-workflow
description: Coordinate new sites, full rebuilds, and maintenance spanning content models, templates or shared design in this Astro and EmDash starter, plus requested visitor-research plans and synthesis for a website. Use profile-aware stages and existing decisions; route implementation to the relevant specialist skills. Isolated component or content edits can use their specialist directly.
---

# New site workflow

Turn the neutral starter into a coherent, content-backed site by sequencing the specialist skills. This skill owns the order, decisions, and handoffs. It does not duplicate their implementation guidance.

This file is the router. It decides the track and the stage, then names the one reference to read for that stage. Read a stage reference when that stage begins, not up front: each one keeps the full instructions, handoff prompts and **Gate** for its stages.

## Profile routing applies to every stage

Read `baseline.config.json` before loading specialists. In the Baseline root, no generated receipt means the existing `emdash` application. Profile and Standard/Express track are independent decisions. Use established user decisions and approvals; ask only for missing choices. A scoped authorized maintenance task does not require replaying site handoff prompts.

- **static:** native typed Content Collections, Markdown `render()`, `getStaticPaths()`, `src/assets` and static hosting. Skip `building-emdash-site`, `emdash-content-modeling`, `emdash-site-setup`, `emdash-cli`, plugin and CMS cutover skills at every stage. No SQL budget, editor proxies, CMS registry or database backups apply.
- **static-sveltia:** same static branch, plus paired `public/admin/config.yml` and pinned admin SPA. Configure the site's GitHub repository, branch, build trigger and OAuth proxy or PAT. CMS form changes must match the Astro schema. Never add EmDash packages or specialists for browser editing.
- **emdash:** use the CMS specialists and runtime-specific instructions in the stage references. SQL, cache hints, Portable Text, `entry.edit.*`, registry and database operations in this workflow apply only here.

Shared on all profiles: `site-art-direction`, `astro-site-design`, `site-copy`, `design-critique.md`, tokens, Art Direction Record, component quarantine and browser acceptance. Consult `docs/platform-profiles.md` and `docs/baseline-updates.md`. Generated static updates use `sync:baseline`; do not invoke unavailable CMS sync commands.

## Start here

1. Read `README.md`, `AGENTS.md`, an adopted `PRODUCT.md` brief and current handoff if present, the installed tooling, and the current repository state. Missing optional records do not block work; consult the selected `DESIGN.md` only when visual decisions are open.
   Read the profile receipt and package scripts directly before dependencies are installed. Optional `baseline:inspect` requires the installed dependencies; run it after installation on an existing site, where it inventories what is already there. Use the project's existing lockfile with `npm ci`, or the first `npm install` in a newly generated static project to create its independent lockfile.
   **Commands named in these skills are Baseline's names; check `package.json` `scripts` before running any command.** On an older or receipt-free site without a named script or `docs/` guide, use the site's own equivalent from its `AGENTS.md` and scripts or a reported manual check, and never install Baseline tooling or CMS packages just to satisfy a command name; see [older sites and command availability](references/site-maintenance.md#older-sites-and-command-availability).
2. Choose the track with the decision below.
3. On `emdash`, only run `sync:emdash-skills` or `sync:site-skills -- --check` when explicitly checking for upstream skill updates or refreshing an older repository checkout (see `docs/skill-synchronization.md`). On a fresh clone, use the checked-in skills directly without a blocking sync detour.
4. Identify the earliest unfinished stage in the stage map. On resume, compare saved progress with actual source and acceptance records: a successful starter sanity build does not mean the requested site is implemented. Preserve valid decisions and completed work from earlier stages rather than restarting automatically.
5. Load each specialist skill when its stage begins. Do not load every skill up front, because unrelated instructions crowd out the ones the current stage needs.
6. Check whether the work is split between two sessions. When the owner asks for the start only (another agent or model builds the rest), or the site already has `audit/blueprint.md` with pages or sections not yet built, read [references/start-and-build-out.md](references/start-and-build-out.md): it says where the start ends, what the blueprint holds and what the builder may not change. It works in any tool, because the handoff is files in the site folder.

## Choose the track

Take the first branch that matches:

1. **The request is one stage, one surface or a scoped change** (a field, a component, spacing, a route) → no track. Start at the earliest affected stage and use [Working with partial requests](#working-with-partial-requests-and-ongoing-evolution) below.
2. **The user named a track** → use it, and say once if the scope argues for the other one.
3. **Any of these is true** → **Standard** (7 stages): a migration from an existing site; more than one locale; more than 6 route archetypes or more than 3 collections; editor roles or review workflow; relationships across collections; integrations, authentication or payments. These multiply decisions that later stages depend on, so each stage gets its own handoff.
4. **You cannot yet tell whether a condition in 3 applies** (for example the locale count, the number of collections or the editor workflow is still unknown) → Standard, and say why. Moving from Standard to Express later loses nothing; discovering mid-Express that a schema needed locales does.
5. **Otherwise** (greenfield, `<= 6` routes, `<= 3` collections, one locale, none of the conditions in 3) → **Express**: read [references/express-track.md](references/express-track.md).

Count route archetypes, not repeated entries: twelve class pages from one template are one archetype. Express consolidates decisions into up to three checkpoints; it does not waive modeling, any CLI gate (`check:art-direction`, `design:tokens`, `audit/component-calibration.md`, `verify`), quality or editor acceptance. Standard reports each stage handoff and pauses only for a missing consequential decision or a required external-action approval.

## Stage map

| Stage | Read when it begins | Load | Leave the stage only when |
| --- | --- | --- | --- |
| 1 Brief and evidence | [brief-platform-content.md](references/brief-platform-content.md#stage-1-establish-the-brief-and-evidence), [discovery-and-content.md](references/discovery-and-content.md) | — (`wordpress-to-emdash-content` for an EmDash migration) | brief (in `PRODUCT.md` on a new site), strategic synthesis and evidence inventory exist; migrations have a content-candidate register |
| 2 Platform and hosting | [brief-platform-content.md](references/brief-platform-content.md#stage-2-platform-hosting--architecture-decisions) | `emdash-site-setup` (EmDash only) | runtime, localization model and plugin sandbox decision are known or explicitly deferred |
| 3 Content and routes | [brief-platform-content.md](references/brief-platform-content.md#stage-3-model-content-and-routes); for the pages' words, [site-copy](../site-copy/SKILL.md) and [copy-voice.md](../site-copy/references/copy-voice.md) | `site-copy`; `emdash-content-modeling`, `building-emdash-site` (EmDash only) | every new page archetype, collection, and custom widget passed [Reuse or cut first](references/discovery-and-content.md#reuse-or-cut-first); every archetype and content candidate has a source, target, migration method, placement, container/breakout model, owner and chosen wayfinding primitives (including the search decision) |
| 4 Art direction | [art-direction-and-calibration.md](references/art-direction-and-calibration.md#stage-4-set-the-art-direction) | `site-art-direction` and the chosen surface skill | judged references in `audit/references/references.md` (3+ above the bar, including 1+ live kinetic showcase benchmark from `https://gsap.com/showcase/` or a motion gallery on `Motion Tier: impression`, measured with `design:world -- digest` or `layers`, chosen concept at their level), tactile lanes (`Atelier & Craft`, `Civic & Community`, `Club & Fixture`) and any `World` block backed by `npm run design:world` (`Sources` + `audit/world/faces.md`), `AGENTS.md` holding the complete Art Direction Record with `Decisions`, and `npm run check:art-direction -- --require-record --require-references` passing |
| 4.5 Calibration | [art-direction-and-calibration.md](references/art-direction-and-calibration.md#stage-45-calibrate-components-before-page-assembly) | `astro-site-design` | `audit/component-calibration.md` names the patterns ready for pages and why; on `Motion Tier: impression`, the Stage 4.5 Kinetic Sandbox folds direction comparison into two live Astro variants of Act I Hero + Act II Flagship Stage proven with `audit:motion`, `record:motion --wheel --filmstrip`, and live `--motion-*` Tune sliders in `design:review`; on interactive owner reviews, one seed section is settled on a real route via `design:review -- serve --proxy` and recorded under `Settled Treatments` (linking `audit/settled/<slug>.md`) before assembling further sections or templates |
| 5 Representative pages | [build-verify-launch.md](references/build-verify-launch.md#stage-5-implement-representative-pages) (its pacing blueprint and its table of texts that can be longer come before any page markup), [design-iteration.md](../site-art-direction/references/design-iteration.md#settle-one-section-then-carry-it-across-the-site) (settle one seed section with the owner first and carry `Settled Treatments` + `audit/settled/<slug>.md` across every page type), [design-critique.md](references/design-critique.md#stage-5-first-raise-each-representative-page-to-its-references), [delivery-evidence.md](references/delivery-evidence.md); [copy-voice.md](../site-copy/references/copy-voice.md) again when the words are set on the page | `astro-site-design` (+ `building-emdash-site` on EmDash) | representative pages work with real content at mobile, intermediate and wide viewports; settled seed treatments are carried across secondary sections and detail templates; each representative page is raised to its references (`check:art-direction -- --require-comparison`: a sheet plus five additions on `task`/`editorial`, or 1 to 3 structural, scale, or medium moves — subtractions count — on `Motion Tier: impression`, and its rows in the table of texts), passes `npm run design:look -- --check`, then has a saved critique report in `audit/critique/` (`--require-critique`), its P0/P1 issues closed or recorded |
| 6 Complete and verify | [build-verify-launch.md](references/build-verify-launch.md#stage-6-complete-and-verify), [design-critique.md](references/design-critique.md#stage-6-the-full-route-set) | `astro-site-design` | every route and state is accounted for; `check:quality` and `audit:ui` pass on the built preview or each finding is recorded with its reason; `audit:composition` has no floor finding; findings resolved or documented; checks actually run are reported |
| 7 Cutover | [build-verify-launch.md](references/build-verify-launch.md#stage-7-production-cutover-email--forms); on a Node.js host also [node-launch.md](references/node-launch.md) | `emdash-site-setup` (EmDash); `emdash-production-cutover` only for a Cloudflare Workers domain cutover | only the TLS, login, mail/form and recovery checks actually observed are reported as done |

The right-hand column summarises each **Gate**; the stage reference holds its full wording, which governs. Express Checkpoint A covers Stages 1–3, B covers 4–4.5 and C covers 5–6.

> [!CAUTION]
> **ART DIRECTION GATE:** Before Stage 5 site-specific visual implementation, save the judged references and the complete record and pass `npm run check:art-direction -- --require-record --require-references` (a small refinement of an accepted direction: `--require-record`). Follow the scope and exceptions in `AGENTS.md`; route planning is permitted earlier, visual template implementation is not. Saving to disk does not require a Git commit. CLI/CI check outcomes, not pre-write prevention.

## Decisions, questions and handoffs

The full policy, discovery questions and release rules are in [references/decisions-and-release.md](references/decisions-and-release.md). Read it before the first owner question and before any handoff. The rules that apply at every step:

- A decision is *consequential* (the stage references also say *material*) when its plausible answers lead to different routes, content models, profiles, visual directions or external actions. Anything else gets a labelled working assumption instead of a question, because each extra question delays the owner without changing the work.
- Use supplied evidence and prior answers before asking. Ask only unresolved questions whose answers change the work, one to three related questions at a time, in plain language, with a recommendation. Do not make users choose implementation details the agent can derive.
- Ask the question in chat when it becomes relevant. A question written only into a report, checklist or handoff has not been asked, because the owner reads the chat, not every file.
- When work is authorized, report the outcome and continue. Do not end with “shall I continue?” or ask “ready to build?” at each stage; reuse existing authorization.
- Each handoff states completed scope, observed evidence, unresolved decisions and the next authorized action. Label assumptions; a saved record or passing check does not establish user approval.
- Deployment, content transfer, DNS changes and external submissions need authorization that covers those actions. A Git push does not transfer CMS data, and a reachable setup page does not prove working sign-in.

### Audit requests and release completion

An unqualified audit request asks for evidence and an actionable follow-up plan: lead with the recommended next actions and the user's decisions. It does not authorize applying the findings. Include release completion in the plan (commit, push, deploy target, live acceptance) and settle who authorizes each step during planning; once release is authorized, carry it through without separate prompts. Respect explicit report-only or local-only scope. The full rules, the content-model audit and the brownfield modernization tracks are in [references/decisions-and-release.md](references/decisions-and-release.md#audit-requests-and-release-completion).

## Conditional references

Read a conditional reference only when its stated trigger holds; do not preload unrelated references to be thorough. Read only the one that matches the request:

| When | Read |
| --- | --- |
| Writing, rewriting, clarifying or translating site copy, microcopy or tone on its own (a new site loads `site-copy` at Stages 3 and 5, as the stage map says) | [site-copy](../site-copy/SKILL.md) directly: it reads only `PRODUCT.md`, [copy-voice.md](../site-copy/references/copy-voice.md), and `page-budget.json` copy rules, keeping layout, token and CMS context out of the window |
| Requested participant studies, uncertain findability or supplied research to synthesize | [references/visitor-research.md](references/visitor-research.md). Reuse settled discovery; a straightforward site does not need a new study. Distinguish actual participant evidence from owner review, agent critique and synthetic rehearsal |
| Motion, illustration, charts, editable vectors, 3D or video | [capability routing](../site-art-direction/references/capability-routing.md). Reuse the chosen surface and runtime, load installed guidance first, discover a skill only for a real gap, and test a representative result in its destination. A capability request is not a reason to switch tools or replay discovery |
| The most capable model makes the start and another builds the rest, or `audit/blueprint.md` exists | [references/start-and-build-out.md](references/start-and-build-out.md): the start ends at the first screen, its feature, two sections, `audit/settled/` exemplars and the blueprint; the build-out follows the blueprint and exemplars and keeps what is fixed |
| Delegation is authorized and work is independent | [references/parallel-delivery.md](references/parallel-delivery.md); one writer per shared file, instance or canvas |
| An everyday change on a built site: add a page, rebrand, connect a form, add a language, collection or component, show a video, map or opening hours, turn on analytics | [references/day-2-recipes.md](references/day-2-recipes.md) |
| Shaping posts, portfolio or project entries, quotes and reviews, or deciding when a section is ready to link | [references/content-patterns.md](references/content-patterns.md) |
| Privacy notice, accessibility statement, analytics or session recordings, cookie banners, or the AI-crawler decision | [references/trust-and-measurement.md](references/trust-and-measurement.md) |
| Reuse, repeated content, owner editing or page-loading evidence | [references/delivery-evidence.md](references/delivery-evidence.md) |
| Spacing, fields, shared components or routes on an existing site; completion register before handoff | [references/site-maintenance.md](references/site-maintenance.md) |
| A failing runtime behavior, regression or flaky check without a single obvious cause | [references/diagnose-bug.md](references/diagnose-bug.md) |
| Reviewing a diff or pull request, or auditing merge readiness at a commit SHA | [references/pr-review-gate.md](references/pr-review-gate.md) |
| Checking Good-vs-Bad contrast pairs for page briefs, section arguments, or `Reuse or cut first` scope pushback | [examples/planning-and-scope-contrast.md](examples/planning-and-scope-contrast.md) |
| Evaluating an unfamiliar library, API, integration or hosting limit before committing to code | [references/technical-spike.md](references/technical-spike.md) |
| Any new image, greenfield or day-2, with or without a WordPress migration | `docs/media-preparation.md`: prepare stored copies with `media:prepare`, inspect results, then add them to static `src/assets/` or upload eligible copies to the selected EmDash Media Library with verified readback. Keep source archives outside the library and Git. Older sites need explicit tooling adoption before these commands exist |

### Project context homes

Keep business context in one established home rather than duplicating facts across files: a new site writes its brief in `PRODUCT.md` linked from `AGENTS.md`, while an existing site keeps its brief where it lives; working rules and the Art Direction Record stay in `AGENTS.md`, `DESIGN.md` supports references, CSS owns shipped values, and the existing tracker or short handoff holds progress (see `AGENTS.md` and, when installed, `docs/project-context.md` / `PRODUCT.example.md`).

## Working with partial requests and ongoing evolution

If the user requests only one stage, perform that stage without forcing a complete site build. Check its upstream inputs, state any consequential assumptions, and revisit downstream stages only when the change invalidates them. A later-stage request does not authorize inventing missing brand, content, or deployment decisions.

For "bring this site up to date with Baseline" or a full starter catch-up, follow the existing-site update workflow in `docs/baseline-updates.md` from the selected current published Baseline reference. It compares packages, skills/instructions and starter capabilities; neither a skill refresh nor an audit alone completes the request. Older sites may need the guide from a separate Baseline checkout. Continue compatible authorized local updates, preserve client decisions and provenance, and record adopted/deferred capabilities and actual acceptance.

For a change spanning several files or disciplines, use this compact loop:

1. Recover the installed profile, current implementation and requested outcome. Identify what must stay unchanged: for example other grid gaps, existing entries, navigation or edit ownership.
2. Trace the affected surfaces before editing: a content field can involve schema, stored entries, editor form, queries and templates; a shared component can affect several routes. Choose the smallest change that fulfills the request (running [Reuse or cut first](references/discovery-and-content.md#reuse-or-cut-first) before adding a new page archetype, collection, or custom widget) and load only the specialists for the affected surfaces.
3. Apply within the existing authorization, keeping client-owned content/design and compatible omitted-field behavior. Use the established art-direction gate for visual changes; distinguish live CMS changes from seed defaults.
4. Verify the requested outcome and preservation with the installed commands and the rendered/editor checks for the affected surfaces. A passing build does not prove an editor save, and an earlier check does not cover later edits.
5. When work remains or will resume later, update the existing tracker or handoff with changed surfaces, checks actually completed, unresolved acceptance and the next concrete action. Link authoritative decisions rather than copying them into a new required record.

When installed, [references/site-maintenance.md](references/site-maintenance.md) expands this loop for spacing, fields, shared components and routes. Older installations can use the summary above without adding that optional reference, changing profile or restarting discovery.

When modifying, normalizing, or pruning content models on a site that already has content, do not restart from Stage 1 or wipe existing databases. Static profiles evolve file schemas and content together, validate real Markdown and Sveltia output, and keep published URLs stable. On EmDash use `emdash-content-modeling` in brownfield evolution mode: schema audits, zero-downtime data migration scripts, dual-read template fallbacks, 3-way parity (local SQLite, remote D1, seed) and menu synchronization. For an EmDash site audit against newer starter standards, follow the brownfield modernization tracks in [references/decisions-and-release.md](references/decisions-and-release.md#brownfield-site-audit-and-modernization-audit---propose-follow-up---execute---re-audit); a diagnostic report or a single primitive-backport pass is never the end of that workflow.

## Engineering verification loop

For the EmDash foundation, preflight with `npm.cmd run doctor`, use `npm.cmd run verify:fast` during edits, then run `npm.cmd run verify`, `npm.cmd run build`, `npm.cmd run audit:html` and `npm.cmd run check:dev-tools` against that fresh build before handoff. On Unix use `npm` in place of `npm.cmd`. Set up the local Git pre-commit hook once with `npm.cmd run setup:hooks`; it runs doctor and verify:fast and preserves existing hook managers. It supplements the final gate and CI; Git hooks are local and can be bypassed. The HTML audit checks emitted HTML or automatically captures linked public SSR responses from the local production CMS. Missing published content or broken navigation fails the audit; see `docs/html-integrity.md` for capture limits and snapshot inspection. For generated static profiles, inspect the installed package scripts and use their verification commands; do not add CMS tooling to satisfy an unavailable command.
