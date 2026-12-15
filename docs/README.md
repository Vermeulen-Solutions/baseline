<p align="center"> <img src="images/baseline-logo.svg?v=2" alt="Baseline — Agent-First Astro & EmDash CMS Starter" width="420" /> </p>

# Documentation Directory

## Start here

| You want to… | Read |
| --- | --- |
| Choose a setup and run your first local site | [Getting started](getting-started.md) |
| Find a command or the final verification steps | [Command reference](commands.md) |
| Build a site with your assistant | [Prompt library](prompt-library.md) · [Delivery workflow](site-delivery-workflow.md) |
| Bring an older site up to date | [Update workflow](baseline-updates.md#existing-site-update-workflow) · [Copy-paste prompt](prompt-library.md#bringing-an-existing-site-up-to-date) |
| Take a new standards release on a site | [Taking a standards release](baseline-updates.md#taking-a-standards-release) · [Prompt](prompt-library.md#taking-a-standards-release-on-a-site) |
| Make an everyday change on a live site | [Day-2 prompt](prompt-library.md#day-2-change-on-a-live-site) |
| Improve Baseline itself | [Contributor guide](../CONTRIBUTING.md) |

## Reference guides

Baseline provides two Astro foundations and three Platform Profiles: **`static`** (developer/agent edits files), **`static-sveltia`** (browser editing of the same files), and **`emdash`** (relational CMS, live canvas and MCP). Shared tokens, layout primitives and component quarantine serve all three.

- **[Platform Profiles](platform-profiles.md):** compare content editing, hosting, infrastructure costs and project generation.
- **[Capability and Support Boundaries](support-boundaries.md):** upstream versus Baseline responsibilities, runtime expectations, tested scopes and site-specific acceptance.
- **[Baseline Updates](baseline-updates.md):** existing-site catch-up across dependencies, skills and starter capabilities, plus bounded static synchronization and explicit migrations that preserve client changes.
- **[Architecture Hardening Upgrade](architecture-hardening-upgrade.md):** generator 0.4.0, explicit existing-site additions, reviewed static patch and preservation/rollback contracts.
- **[Release and Adoption Acceptance](verification/architecture-hardening-phase-8.md):** current CMS/static rehearsals, downstream preservation evidence and explicit manual limits.
- **[Real Downstream Update Rehearsal](verification/baseline-sync-rehearsal.md):** immutable GitHub updates, rename bridging and preserved design conflicts across both static profiles and provenance forms.
- **[Generation Manifests](../profiles/README.md):** explicit file/dependency inventories and independent profile verification.
- **[Optional Project Inspection](project-inspection.md):** source-derived profile facts, available commands, entry points and a bounded declared-props pilot.
- **[Local Public-Page Evidence](page-performance.md):** optional controlled loading/resource observations and actual rendered-font readback, with explicit local-only limits.
- **[Project Context and Document Scope](project-context.md):** optional client brief, AGENTS.md working rules, DESIGN.md references and focused handoffs.
- **[Detailed Site Working Rules](site-working-rules.md):** task-specific implementation, rendering, layout and production contracts for the root foundation.
- **[Maintaining Baseline](../CONTRIBUTING.md):** contributor and agent guidance for improving the reusable starter, generators, distribution and checks.
- **[Platform Profile Verification](verification/platform-profiles.md):** milestone test results, reproduction commands and verification scope.

Current EmDash pin: 1.8.0; see [the upgrade and adoption guide](emdash-1.8-upgrade.md). Native Forms 0.2.17 remains opt-in. The [1.7](emdash-1.7-upgrade.md), [1.6](emdash-1.6-upgrade.md), [1.5](emdash-1.5-upgrade.md) and [1.4](emdash-1.4-upgrade.md) guides are retained as history.

CMS modeling, deployment, registry and migration guides below apply to `emdash` unless stated otherwise. Static Sveltia projects include their own `docs/sveltia-cms.md` for repository configuration, OAuth proxy/PAT options and native media paths.

Explore the documentation guides below, organized by workflow, design architecture, and tooling:

---

## 🚀 1. The Site Delivery Workflow

*The structured process for building client sites with AI coding assistants without chaos or drift.*

- **[Site Delivery Workflow](site-delivery-workflow.md)**  
The core 7-stage agency build process: Brief & Evidence → Platform Decisions → Content Architecture → Art Direction Gate → Component Quarantine (`/_styleguide`) → Public Implementation & Verification → Production Cutover & Launch.
- **[AI Developer Prompt Library](prompt-library.md)**  
Copy-pasteable prompt recipes for AI coding assistants to execute each workflow stage, quarantine components, bind CMS data, run local visual tests, and execute domain cutovers safely.
- **[Art Direction Workflow & The Design Gate](art-direction-workflow.md)**  
Agent instructions require saving the art-direction record before visual implementation; `npm run check:art-direction` validates changed source and the record, without proving write order.

---

## 📐 2. Design System & Layout Architecture

*Mathematical consistency over arbitrary utility classes.*

- **[Design Framework & Token Physics](design-framework.md)**  
Bounded fluid scales, root-font/inline-axis assumptions and diagnostics, reading measures (`68ch`), and structural layout primitives.
- **[Brilliant Onboarding](brilliant-onboarding.md)** Editable canvas for an owner who edits by hand, with tested native components/modes, export/undo limits and native Astro proof.
- **[Canvas Kit](canvas-kit.md)** Source-derived tokens and semantic previews for an external design canvas.
- **[HTML Artifact Preflight](artifact-lint.md)** `design:artifact-check` for HTML concepts and exports, without OpenDesign or a browser.
- **Canvas onboarding:** [OpenPencil](openpencil-onboarding.md) (local `.fig` canvas), [Penpot](penpot-onboarding.md) (shared cloud review) and optional [OpenDesign](opendesign-onboarding.md).
- **[Native Composition](native-composition.md)** Open-slot Disclosure, Cluster and Sidebar contracts, intrinsic wrapping, CMS/static content ownership and manual acceptance limits.
- **[Reusable Public Patterns & Primitives](reusable-public-patterns.md)**  
An index of every shipped component with its props: SiteShell, Section/Container/Grid with token `gap`, Cards/media and galleries, ClientRouter lifecycle, warming and speculation-rules prefetch, progressive forms with inline field errors, skeleton geometry, directional transitions and persistent swaps, accessible Tabs/CopyButton/theme controls, BeforeAfter, Stars and quote helpers, Hours, consent-aware Analytics, ConsentBanner, click-to-load VideoEmbed/MapEmbed, heading/TOC/Callout/Steps primitives, and platform capabilities.
- **[Optional Site Search](search.md)** Opt-in Pagefind SearchDialog with native `<dialog>`, lazy bundle loading, profile-aware `search:index`, explicit EmDash public exports and configuration-versus-readiness receipts.
- **[CMS Metadata Ownership Verification](verification/metadata-phase-1.md)** Shared-shell compatibility, article semantics, public-origin defaults, editor/plugin precedence, and the disposable local metadata rehearsal.
- **[Static Metadata and Safe JSON-LD](verification/metadata-phase-2.md)** Static/Sveltia ownership, public URL and image policy, independent profile verification, and explicit existing-site adoption.
- **[Foundational Interaction Journeys](verification/interactions-phase-3.md)** Local keyboard, error recovery, no-JS and motion checks across CMS/static profiles, with explicit manual AT limits.
- **[Astro Accessibility Lint](verification/template-lint-phase-4.md)** Portable parser/rules, regression probes, runtime floor and additive adoption.
- **[Native Composition Verification](verification/native-composition-phase-5.md)** Shared production specimens, real browser focus/fragment behavior and calibrated reference comparisons.
- **[Fluid Mathematics Verification](verification/fluid-tokens-phase-6.md)** Independent numerical contracts, preserved scale values and advisory resize estimates.

---

## 🗄️ 3. Content Architecture & WordPress Migration

- **[WordPress Dashboard Migration for Every Profile](wordpress-migration.md)** First-party exporter/WXR capture with media, native EmDash handoff and protected Markdown/assets/Sveltia output for static projects.

*Relational modeling, schema safety, and client-friendly CMS administration.*

- **[WordPress Content Modeling & Candidate Register](wordpress-content-modeling.md)**  
Methodology for migrating WordPress sites: hunting for implicit content entities buried in page builder blocks or ACF repeaters, relational normalization, `routable: false`, admin language strategy, and manifest-driven media preparation (`npm run media:migrate-wp`).
- **[Editorial Canvas & Content Binding](emdash-editorial-canvas.md)**  
How to query EmDash collections in Astro templates and bind live editing field proxies (`entry.edit.title`) so clients can visually edit content. Also details the **50-column physical schema budget** for Cloudflare D1 safety.
- **[EmDash 1.3 Adoption Review](emdash-1.3-upgrade-review.md)** Native AI-training policy, contributor permissions, revisions/custom editor callbacks, scoped MCP names, guest bylines and focused runtime verification.
- **[Internationalization (i18n)](internationalization.md)**  
Native row-per-locale multilingual architecture linked by translation groups, avoiding anti-pattern duplicate language columns (e.g. `title_en`).
- **[Choosing Registry Plugins](plugin-selection.md)** Reviewing permissions and Cloudflare support, needs better met in the site itself, and plugins worth considering or avoiding.
- **[Forms & Verification](forms-adoption.md)**  
Form handling, server-side recovery validation, and Cloudflare Turnstile spam protection.
- **[Editor-Facing Migration Review](migration-review.md)** Resuming a migration safely and the `migration:check-library` / `migration:check-editorial` reviews.
- **[Migration Acceptance Contract](migration-acceptance.md)** Versioned schemas, bounded live HTTP checks and offline replay.
- **[Offline Content Inventory Contracts](migration-content-inventories.md)** Explicit entity mappings, private offline snapshots and count-only reconciliation reports; editor acceptance remains separate.
- **[WordPress Importer Fidelity Matrix](importer-fidelity-matrix.md)** Runtime-tested behavior for WXR and Exporter paths across blocks, galleries, SEO, bylines, and retry non-synchronization.
- **[Migration Cutover: Content Freeze & Delta Reconciliation](migration-cutover.md)** Pre-cutover editorial freeze, snapshot-driven delta classification, slug-shift redirects, DNS switchover and rollback safety.
- **[Editor Experience](editor-experience.md)** Derived ordering instead of display-order numbers, a drag-and-drop order page, localised select labels, list columns, help page, hidden admin areas and a reviewed admin-metadata script for non-technical editors.
- **[Client and Editor Handoff Guide](editor-handoff.md)** CMS roles/permissions, Portable Text daily publishing workflows, form submission handling, and peripheral service inventory checklist.

---

## 🎨 4. Agent-First Design Calibration & Visual Testing

*Code-first token calibration, component quarantine, and local visual verification.*

- **[Design Framework, Token Presets & Page Builders](design-framework.md)**  
How `npm run design:tokens` seeds lane presets, checks 14 semantic WCAG relative-luminance contrast pairs across default/dark/restored-light surfaces, validates bounded fluid math, and why editor-built landing pages use predefined sections rather than a page builder plugin.
- **[Font Source Preflight](font-preflight.md)** Exact-case local font references, format/header and descriptor checks, typography roles, unresolved-source advice and the browser acceptance boundary.
- **[Component Quarantine & Styleguide Fixtures](styleguide-fixtures.md)**  
How `/_styleguide` renders components and responsive stress cases in isolation before page assembly, and how the route is automatically excluded (404) from production builds.
- **[Local Visual Regression Testing](visual-regression.md)**  
Local-first Chromium screenshot regression testing harness for Windows, macOS and Linux, with per-system references (`npm run test:visual`). Catch unintended layout reflows without Docker or consuming GitHub Actions runner quotas.
- **[AI-Native Visual Design, Component Sourcing & DESIGN.md Interchange](design-interchange.md)**  
Optional, surface-independent UX and design references, `DESIGN.md` exchange, visual concepts and component sourcing, followed by native CSS token validation and rendered calibration. No external design package, account or MCP connection is required.

---

## 🖼️ 5. Media & Galleries

*Performant, responsive image delivery and interactive galleries.*

- **[Native Image Delivery](image-delivery.md)**  
Native Astro 7.4 image optimization backed by EmDash's storage endpoint. Covers responsive WebP/AVIF generation, aspect ratio preservation, resumable WordPress media preparation (`media:migrate-wp`), and Cloudflare R2 staging.
- **[Prepare Incoming Images](media-preparation.md)** Local Sharp preparation for greenfield builds and day-2 additions on every profile, with prepared EmDash uploads and stored-byte verification.
- **[Gallery Workflow](gallery-workflow.md)**  
Progressively enhanced PhotoSwipe lightboxes embedded directly within Portable Text and custom gallery sections.

---

## 🤖 6. AI Coding Agent Workflows

*Harness-agnostic workflows for pairing with AI assistants (Claude Code, OpenAI Codex, Antigravity, OpenCode, Hermes, Cursor, Windsurf, Aider, and local LLM runners).*

- **[AI Developer Prompt Library](prompt-library.md)**  
Curated prompts for new sites, component quarantine, WP migrations, live token tuning, and domain cutovers.
- **[Agent Documentation & MCP Setup](agent-documentation.md)**  
Connecting coding assistants to official Astro/EmDash docs, optional design MCP sources (`designmd-mcp`, `21st.dev`, `Nicelydone`, `Stitch`) used through shared reference research and component quarantine, and generating site-level access tokens with `npm run mcp:token`.
- **[Skill Synchronization](skill-synchronization.md)**  
Managing staged updates for mirrored EmDash skills (`sync:emdash-skills`) and shared Vermeulen-maintained skills (`sync:site-skills`) while protecting local customizations.
- **[Local Workflow Replays](workflow-replay.md)** `workflow:replay` fixtures for re-running recorded workflow briefs.
- **[Automated Upstream Updates & CI Maintenance](automated-upstream-updates.md)**  
Reviewed maintenance patches: weekly root dependency proposals, the Renovate pilot for pinned packages and GitHub Actions, manual profile-filtered static source proposals, verification artifacts and explicit skill updates.
- **[Dependency Advisory Review — October 2026](dependency-review-2026-10-25.md)** Compatible Sharp/transitive patches, remaining Zod paths, profile audit results and existing-site adoption.

---

## 🛡️ 7. Standards, Deployment & Auditing

*Tools to inspect, verify, deploy, and maintain site quality over time.*

- **[Database Parity, Seed Export & Snapshot Workflow](database-workflow.md)**  
Read-only SQLite vs. Cloudflare D1 structural parity (`db:diff`), 50-column physical budget inspection, allowlisted privacy-aware seed export (`db:export-seed`), and isolated remote inspection snapshots (`db:pull-remote`).
- **[Production Deployment & Cloudflare Cutover](production-deployment.md)**  
Standalone Node.js deployment, Cloudflare Workers/D1/R2 setup, R2 media sync, serverless sessions, and the critical corporate mail DNS preservation checklist (protecting Google Workspace / Microsoft 365).
- **[Node.js + SQLite Production Backup & Disaster Recovery](node-backup-restore.md)** Consistent SQLite acquisition (.backup / VACUUM INTO), synchronized media/secret bundles, retention schedules, and isolated restore drills.
- **[Standards Releases & Change Notes](standards-releases.md)**  
Change notes for every change sites receive, `standards:check`, cutting a release with `standards:release`, tagging and publishing it, and how sites take it.
- **[Production HTML Integrity](html-integrity.md)** `audit:html` over emitted HTML and linked SSR routes.
- **[Backup Identity & Hosted Sign-In Checks](release-trust.md)** `db:check-backup` and `check:hosted-auth` for EmDash.
- **[Runtime Targets](runtime-targets.md)** Explicit Node and Workers configuration and downstream extensions.
- **[Cloudflare Worker Candidate Smoke Check](cloudflare-worker-candidate.md)** Exercising a candidate Worker before it takes production traffic.
- **[Opt-In Public-Feed Caching](public-feed-cache-integration.md)** Request-owned freshness for SSR feed pages.
- **[Client Bundle Inspection](client-bundles.md)** `build:analyze` for client JavaScript ownership.
- **[Site Standards Diagnostic Engine](site-standards-audit.md)**  
Using `npm run audit:site` to diagnose existing sites against the current certified standards release (`standards/baselines/<version>.json`, pinned in `scripts/audit-site.mjs`), and applying deterministic modernization recipes.
- **[Starter Meta-Review Process](starter-meta-review.md)**  
Methodology for recurring evaluation of upstream Astro, adapter, and EmDash releases.
- **[Where Baseline Overlaps EmDash](emdash-overlap.md)**  
The Baseline files that intercept or depend on EmDash behaviour, and what to re-check on each EmDash upgrade.
- **[Site Registry Contract](site-registry.md)**  
Private site registry conventions for agencies managing multiple client deployments.

---

## 📦 8. Starter Provenance & Historical Receipts

*Background records for maintainers and auditors.*

- **[Clean-History Public Release](public-release.md)**  
How this repository was sanitized and extracted from internal development history.
- **[Phase 3 Standards Certification](phase-3-certification.md)**  
The certification sequence each standards release follows, from the first `standards-v0.1.1` to the current release.
- **Completed plans and trials:** [font and token follow-up](font-and-token-followup-plan.md), [visual audit acceptance](visual-audit-acceptance-plan.md), [workflow delivery](workflow-delivery-followup-plan.md), [workflow replay follow-up](workflow-replay-followup-plan.md) and the [design-surface trial](design-tool-comparison-2026-10-26.md); current plans are under [plans/](plans/).
- **[Third-Party Licenses](licenses/)**  
Attributions for included upstream libraries (EmDash, Noto Sans OFL, PhotoSwipe, Impeccable).

- **[Cloudflare Backup & Restore](cloudflare-backup-restore.md):** D1/media/key recovery, migration gates and isolated drills.
- **[Edge Cache & Asset Lifecycle](edge-cache-lifecycle.md):** explicit freshness, seven-day asset carry-forward, normalization and scheduler verification.
- **[Scanner-safe Newsletter & Webhooks](newsletter-architecture.md):** deliberate confirmation and domain-isolated idempotent events.
