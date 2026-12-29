<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="images/baseline-logo-dark.svg" /><source media="(prefers-color-scheme: light)" srcset="images/baseline-logo-light.svg" /><img src="images/baseline-logo-light.svg" alt="Baseline: Agent-First Astro &amp; EmDash CMS Starter" width="420" /></picture></p>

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
| Review and steer a live site in your browser | [Design Canvas](design-canvas.md#opening-the-design-canvas-on-an-existing-site) · [Copy-paste prompt](prompt-library.md#opening-the-design-canvas-on-an-existing-site-live-review-loop) |
| Share a live preview for client feedback | [Client Review Mode](design-canvas.md#client-review-mode-modeclient-and---client-share) · [Copy-paste prompt](prompt-library.md#sharing-a-client-review-mode-link---client-share) |
| Improve Baseline itself | [Contributor guide](../CONTRIBUTING.md) |

## Reference guides

Baseline provides two Astro foundations and three Platform Profiles: **`static`** (developer/agent edits files), **`static-sveltia`** (browser editing of the same files), and **`emdash`** (relational CMS, live canvas and MCP). Shared tokens, layout primitives and component quarantine serve all three.

- **[Platform Profiles](platform-profiles.md):** compare content editing, hosting, infrastructure costs and project generation, plus independent profile verification commands.
- **[Capability and Support Boundaries](support-boundaries.md):** upstream versus Baseline responsibilities, runtime expectations, tested scopes and site-specific acceptance.
- **[Baseline Updates](baseline-updates.md):** existing-site catch-up across dependencies, skills and starter capabilities, plus bounded static synchronization and explicit migrations that preserve client changes.
- **[Generation Manifests](../profiles/README.md):** explicit file/dependency inventories and independent profile verification.
- **[Optional Project Inspection](project-inspection.md):** source-derived profile facts, available commands, entry points and a bounded declared-props pilot.
- **[Local Public-Page Evidence](page-performance.md):** optional controlled loading/resource observations and actual rendered-font readback, with explicit local-only limits.
- **[Project Context and Document Scope](project-context.md):** optional client brief, AGENTS.md working rules, DESIGN.md references and focused handoffs.
- **[Detailed Site Working Rules](site-working-rules.md):** task-specific implementation, rendering, layout and production contracts for the root foundation.
- **[Maintaining Baseline](../CONTRIBUTING.md):** contributor and agent guidance for improving the reusable starter, generators, distribution and checks.

Current framework and plugin adoption details live in [the EmDash 1.8 upgrade guide](emdash-1.8-upgrade.md) and [Forms & Verification](forms-adoption.md).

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
Bounded fluid scales, `npm run design:tokens` lane presets and WCAG contrast checks, reading measures (`68ch`), structural layout primitives, and why editor-built landing pages use predefined sections rather than a page builder plugin.
- **[HTML Artifact Preflight](artifact-lint.md)** `design:artifact-check` for HTML concepts and exports, without external apps or a browser.
- **[Design Canvas (`npm run design:review`)](design-canvas.md)**  
Studio Shell v3 for HTML concepts and live local routes (with automatic IPv4/IPv6 loopback `--proxy` failover): `Dual` `1440px`/`390px` preview, bird's-eye `Site` overview, **Visual Taste Compass** (4-up live direction explorer), **Settle & Carry Across** visual DNA cards, **Round Time Machine** before/after wipe curtain and single-section revert, **Blind `A/B/C` 3-up Remixing** with auto-dealt divergent grammars, **Focal-Point & Real-Pixel Contrast Inspector**, **0%–100% Motion & Scroll Scrubber** with slow-motion and 5-frame filmstrips, honest live `Checks` states (`Connecting`, `Proxy error`, `Unavailable`, `Checks OK`) with silent-defect diagnostics (`clipped-text`, `stuck-invisible`, `squeezed-column`, `upscaled-image`, `unready-canvas`), reversible CMS stress-test presets, `Explore | Harden` posture with nearest-token `Snap` hints, top-bar `Tune` drawer, `DOUBT -> PERSON` banners, human-gated learnings, live `Agent ready` fast inner-loop (`progress`, `apply-copy`, `apply-focal`, `apply-token`), and zero-setup **Client Review Mode** (`?mode=client` / `--client-share` with `EN | FR` and Cloudflare Tunnel isolation).
- **[Native Composition](native-composition.md)** Open-slot Disclosure, Cluster and Sidebar contracts, intrinsic wrapping, CMS/static content ownership and manual acceptance limits.
- **[Reusable Public Patterns & Primitives](reusable-public-patterns.md)**  
An index of every shipped component with its props: SiteShell, Section/Container/Grid with token `gap`, bounded `SectionBlock`, Cards/media and galleries, accessible interactive primitives (`MegaMenu`, `Modal`, `Carousel`, `PopoverMenu`, `FilterBar`, `Pagination`, `Breadcrumbs`, `Tabs`, `CopyButton`, `Announcer`, `ThemeSelect`), expressive and showcase mediums (`MediaStage`, `IndexList` with inline or floating cursor previews, `PhotoSet`, `AmbientVideo`, `ShaderSurface`, and spatial section-continuity classes), ClientRouter lifecycle, warming and speculation-rules prefetch, progressive forms with inline field errors, skeleton geometry, directional transitions and persistent swaps, BeforeAfter, Stars and quote helpers, Hours, consent-aware Analytics, ConsentBanner, click-to-load VideoEmbed/MapEmbed, heading/TOC/Callout/Steps primitives, Tier 3 headless ARIA boundaries, and platform capabilities.
- **[Bounded Site Section Kit](site-section-kit.md)**  
Opt-in `SectionBlock.astro` wrapper, six EmDash 1.8 semantic block builders (`src/lib/section-blocks.ts`), seed-to-CSS `[data-ground]` parity, curated `[data-palette]` WCAG presets, and plain-language `editor-ui` / `handover-policy` config helpers.
- **[Agency Pattern Packs](pattern-packs.md)**  
Git-backed or local reusable pattern packs (`npm run patterns:sync`) for sharing token-bound Astro components, EmDash `blockType` JSON schemas, and `/_styleguide` fixtures across sites with `synced` vs `detached` ownership and local-edit protection.
- **[Optional Site Search](search.md)** Opt-in Pagefind SearchDialog with native `<dialog>`, lazy bundle loading, profile-aware `search:index`, explicit EmDash public exports and configuration-versus-readiness receipts.

---

## 🗄️ 3. Content Architecture & WordPress Migration

*Relational modeling, schema safety, and client-friendly CMS administration.*

- **[WordPress Dashboard Migration for Every Profile](wordpress-migration.md)** First-party exporter/WXR capture with media, Content Candidate Register and EmDash importer notes, native EmDash handoff, and protected Markdown/assets/Sveltia output for static projects.
- **[Editorial Canvas & Content Binding](emdash-editorial-canvas.md)**  
How to query EmDash collections in Astro templates and bind live editing field proxies (`entry.edit.title`) so clients can visually edit content. Also details the **50-column physical schema budget** for Cloudflare D1 safety.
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
- **[Editor Experience](editor-experience.md)** Derived ordering instead of display-order numbers, a drag-and-drop order page, localised select labels, list columns, Section Map panel (`SectionMapPanel`), help page, hidden admin areas, handover locks (fields, blocks, revision-restore publish and schedule guards, role-gated lock widgets, live draft revert, delete protection) plus AI/MCP and actor draft-only guards (`src/plugins/handover-policy/`), and a reviewed admin-metadata script for non-technical editors. See also [Trusted In-Repo EmDash Plugins](../src/plugins/README.md) (`baseline-metadata`, `editorial-order`, `editor-ui`, `handover-policy`).
- **[Client and Editor Handoff Guide](editor-handoff.md)** CMS roles/permissions, Portable Text daily publishing workflows, form submission handling, and peripheral service inventory checklist.

---

## 🎨 4. Agent-First Design Calibration & Visual Testing

*Code-first token calibration, component quarantine, and local visual verification.*

- **[Component Quarantine & Styleguide Fixtures](styleguide-fixtures.md)**  
How `/_styleguide` renders components and responsive stress cases in isolation before page assembly, and how the route is automatically excluded (404) from production builds.
- **[Font Source Preflight](font-preflight.md)** Exact-case local font references, format/header and descriptor checks, typography roles, unresolved-source advice and the browser acceptance boundary.
- **[Local Visual Regression Testing](visual-regression.md)**  
Local-first Chromium screenshot regression testing harness for Windows, macOS and Linux, with per-system references (`npm run test:visual`). Catch unintended layout reflows without Docker or consuming GitHub Actions runner quotas.
- **Section Captures & Visual Comparison (`npm run review:capture-sections`):** maintainer-only cropped section captures (`--base <origin>`) and interactive Before / After HTML comparison reports (`--compare ... --out <file.html>` with `--serve` loopback viewing).

---

## 🖼️ 5. Media & Galleries

*Performant, responsive image delivery and interactive galleries.*

- **[Native Image Delivery](image-delivery.md)**  
Native Astro image optimization backed by EmDash's storage endpoint. Covers responsive WebP/AVIF generation, aspect ratio preservation, resumable WordPress media preparation (`media:migrate-wp`), and Cloudflare R2 staging.
- **[Prepare Incoming Images](media-preparation.md)** Local Sharp preparation for greenfield builds and day-2 additions on every profile, with prepared EmDash uploads and stored-byte verification.
- **[Gallery Workflow](gallery-workflow.md)**  
Progressively enhanced PhotoSwipe lightboxes embedded directly within Portable Text and custom gallery sections.

---

## 🤖 6. AI Coding Agent Workflows

*Harness-agnostic workflows for pairing with AI assistants (Claude Code, OpenAI Codex, Antigravity, OpenCode, Hermes, Cursor, Windsurf, Aider, and local LLM runners).*

- **[AI Developer Prompt Library](prompt-library.md)**  
Curated prompts for new sites, component quarantine, WP migrations, live token tuning, and domain cutovers.
- **[Agent Documentation & MCP Setup](agent-documentation.md)**  
Connecting coding assistants to official Astro/EmDash docs, optional design MCP sources (`designmd-mcp`, `Inspicado`, `21st.dev`, `Nicelydone`) used through shared reference research and component quarantine, and generating site-level access tokens with `npm run mcp:token`.
- **[Skill Synchronization](skill-synchronization.md)**  
Managing staged updates for mirrored EmDash skills (`sync:emdash-skills`) and shared Vermeulen-maintained skills (`sync:site-skills`) while protecting local customizations.
- **[Writing Baseline Skills](skill-writing.md)**  
Rules and checks (`npm run check:skills`) for authoring maintained skills and instruction files.
- **[Local Workflow Replays](workflow-replay.md)** `workflow:replay` fixtures for re-running recorded workflow briefs.
- **[Automated Upstream Updates & CI Maintenance](automated-upstream-updates.md)**  
Reviewed maintenance patches: weekly root dependency proposals, the Renovate pilot for pinned packages and GitHub Actions, manual profile-filtered static source proposals, verification artifacts and explicit skill updates.

---

## 🛡️ 7. Standards, Deployment & Auditing

*Tools to inspect, verify, deploy, and maintain site quality over time.*

- **[Database Parity, Seed Export & Snapshot Workflow](database-workflow.md)**  
Read-only SQLite vs. Cloudflare D1 structural parity (`db:diff`), 50-column physical budget inspection, allowlisted privacy-aware seed export (`db:export-seed`), and isolated remote inspection snapshots (`db:pull-remote`).
- **[Production Deployment & Cloudflare Cutover](production-deployment.md)**  
Standalone Node.js deployment, Cloudflare Workers/D1/R2 setup, R2 media sync, serverless sessions, and the critical corporate mail DNS preservation checklist (protecting Google Workspace / Microsoft 365).
- **[Cloudflare CLI (cf) and Wrangler](cloudflare-cli.md)**  
Why Baseline sites currently use Wrangler, equivalent `cf` commands, and safety guards when both configs exist.
- **[Cloudflare Backup & Restore](cloudflare-backup-restore.md)**  
D1/media/key recovery, migration gates and isolated drills.
- **[Edge Cache & Asset Lifecycle](edge-cache-lifecycle.md)**  
Explicit freshness, seven-day asset carry-forward, normalization and scheduler verification.
- **[Scanner-safe Newsletter & Webhooks](newsletter-architecture.md)**  
Deliberate confirmation and domain-isolated idempotent events.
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

## 📦 8. Plans & Third-Party Licenses

- **[Fleet Management Roadmap](plans/fleet-management.md)** Direction from status reporting to fleet update tooling alongside `@emdash-cms/fleet`.
- **[Third-Party Licenses](licenses/)** Attributions for included upstream libraries and adapted materials (EmDash, Noto Sans OFL, PhotoSwipe, OpenDesign, modern-web-guidance, `design-craft-MIT.txt`, and retained Apache-2.0 notice for adapted critique/refinement concepts).
