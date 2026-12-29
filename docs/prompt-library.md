# AI Developer Prompt Library

This prompt library provides adaptable recipes for the documented Baseline workflows when pairing with AI coding assistants (Google Antigravity, Claude Code, OpenAI Codex, Cursor, Windsurf, Aider, OpenCode, or local LLMs). See [Support Boundaries](support-boundaries.md) for scoped evidence and site-specific acceptance.

Use these prompts to invoke specific Baseline features and workflows without having to remember internal commands or skill names.

Check the installed profile and `package.json` before choosing commands. Handoffs report evidence and next steps; they do not require a reply unless a consequential decision or external-action authorization is missing. The kickoff prompts below declare implementation and release scope; establish repository/branch, deployment target and authority during planning. For a local-only, discovery-only or review-at-each-stage task, state that scope explicitly.

Audit requests should produce a recommended follow-up plan with meaningful user decisions, supported by findings; they do not authorize applying every recommendation. For implementation, agree the release endpoint early: verified changes committed, pushed and deployed to named targets where applicable. Carry authorized release steps through without another continuation prompt; retain any recipe's explicit audit-only or local-only boundary. Template/library changes can end at commit/push without a site deployment.

---

## 🧭 Navigation Quick Links

- [1. Starting a New Site Project (Stage 1–4)](#1-starting-a-new-site-project), including [a start by your best model and the build-out by another](#a-start-by-your-best-model-the-build-out-by-another)
- [2. WordPress Migration & Candidate Register (Stage 1 & 3)](#2-wordpress-migration--content-modeling)
- [3. Art Direction & The Design Gate (Stage 4)](#3-art-direction--the-design-gate)
- [4. Component Sourcing & Styleguide Quarantine (Stage 4.5)](#4-component-sourcing--styleguide-quarantine)
- [5. Public Pages & EmDash Editorial Canvas (Stage 5)](#5-public-pages--emdash-editorial-canvas)
- [6. Visual Polish & Dual-Assessment Critique (Stage 5–6)](#6-visual-polish--dual-assessment-critique)
- [7. Local Visual Regression & Pre-Launch Checks (Stage 6)](#7-local-visual-regression--pre-launch-checks)
- [Surgical Polish, Performance & Review Prompts](#surgical-polish-performance--review-prompts)
- [8. Production Cutover & Corporate Email Safety (Stage 7)](#8-production-cutover--corporate-email-safety)
- [9. Brownfield Site Maintenance & Upgrades](#9-brownfield-site-maintenance--upgrades) (including [Bounded CMS Sections & Post-Handover Governance](#bounded-cms-sections--post-handover-governance), [Agency Pattern Packs](#agency-pattern-packs-patternssync), and [Non-WordPress Site Migration](#non-wordpress-site-migration-site-migration))
- [10. Design Iteration: Browser Review and Astro Rollout](#10-design-iteration-html-or-astro) (including [Opening the Design Canvas on an Existing Site](#opening-the-design-canvas-on-an-existing-site-live-review-loop) and [Client Review Mode](#sharing-a-client-review-mode-link---client-share))
- [11. Maintaining Baseline: Change Notes & Standards Releases](#11-maintaining-baseline-change-notes--standards-releases)

### Quick Lookup by Symptom

| Symptom | Prompt to run |
| --- | --- |
| Layout jumps when fonts, images, or sections load or after clicking controls | [Throttled-Network, Touch & Layout-Shift Pass](#throttled-network-touch--layout-shift-pass) |
| Mobile layout, touch targets, or slow 3G connections feel broken | [Throttled-Network, Touch & Layout-Shift Pass](#throttled-network-touch--layout-shift-pass) |
| Cannot operate menus, dialogs, or forms by keyboard, or focus vanishes on close | [Keyboard-Only Full-Flow Walkthrough](#keyboard-only-full-flow-walkthrough) |
| Web fonts are heavy (over 120 KB) or text pops in late | [Web-Font Subsetting & Splitting Pass](#web-font-subsetting--splitting-pass) |
| First load feels heavy or LCP is slow | [First-Load Weight & LCP Trim Pass](#first-load-weight--lcp-trim-pass) |
| Pinned stage freezes, snaps, clips on laptop screens, or slices text during wheel scroll | [Stage 4.5 Kinetic Sandbox & Motion Glitch Audit](#stage-45-kinetic-sandbox--motion-glitch-audit) |
| Cards or sections have redundant taglines, helper text, or filler labels | [Short Mid-Session Follow-Up Prompts](#short-mid-session-follow-up-prompts) |
| CSS, components, or scripts feel over-engineered after a pass | [Short Mid-Session Follow-Up Prompts](#short-mid-session-follow-up-prompts) |
| Same class of bug keeps recurring across recent fixes | [Short Mid-Session Follow-Up Prompts](#short-mid-session-follow-up-prompts) |
| Want to review, tweak copy/tokens, or remix sections live on an existing site | [Opening the Design Canvas on an Existing Site (Live Review Loop)](#opening-the-design-canvas-on-an-existing-site-live-review-loop) |
| Want to send a client a clean preview link for comments, copy edits, and approval | [Sharing a Client Review Mode Link (--client-share)](#sharing-a-client-review-mode-link---client-share) |
| Need editor-assembled landing sections, role-locked CMS fields/blocks, Section Map, or MCP draft-only guard | [Bounded CMS Sections & Post-Handover Governance](#bounded-cms-sections--post-handover-governance) |
| Want to reuse or sync token-bound components across multiple client sites | [Agency Pattern Packs (`patterns:sync`)](#agency-pattern-packs-patternssync) |
| Migrating from Webflow, Framer, Squarespace, Wix, Carrd, static export, or public URL | [Non-WordPress Site Migration (`site-migration`)](#non-wordpress-site-migration-site-migration) |
| Need copy, microcopy, tone, or translation edits without touching layout or CSS | [Focused Day-2 Shortcuts](#focused-day-2-shortcuts-copy-tokens-layout-refactoring-new-page-route-rename) (`site-copy`) |

---

## 1. Starting a New Site Project

Start with the [README quickstart](../README.md#quickstart) to prepare a site folder and open it as a project in your assistant. Then use the matching profile prompt and choose Express or Standard. The track-specific prompts below expand the brief once your assistant has access to the project.

### Express / Autonomous Mode Kickoff (3 Checkpoints, For Smaller Sites)
Use this prompt for a straightforward greenfield site (`<= 6` routes, `<= 3` collections, single locale), consolidating decisions into up to three checkpoints while continuing the authorized build.

```markdown
Read AGENTS.md, follow new-site-workflow under .agents/skills/ in **Express Track (3 Checkpoints)**, and build this site using consolidated checkpoints:

Detect the host OS and shell before running commands. In Windows PowerShell,
use npm.cmd and npx.cmd for all npm and npx commands.

- Client / Brand: [Insert Brand Name]
- Purpose & Routes: [E.g., 5-page architecture studio site: Home, Projects, Studio, Journal, Contact]
- Primary Audience: [E.g., Residential and cultural architecture clients]
- Aesthetic Lane / Palette: [E.g., Editorial Paper / Product-Led Minimalism, or seed accent #1B4332]
- Hosting & Locale: [E.g., Node.js + SQLite, single language (en)]
- Release scope: [Repository/branch, deployment target and authorized commit/push/deploy actions, or explicitly local-only]

Determine the profile first and work in its project directory. Complete the site and verification, then the agreed commit/push/deploy steps and live acceptance, reporting Checkpoints A–C as you go. Continue authorized work without waiting for a reply at each checkpoint; ask only for consequential missing decisions or external actions not already authorized. Record approved versus assumed choices and any acceptance still pending. Save and check the Art Direction Record, then calibrate on /_styleguide before broad page assembly.

Reuse supplied evidence for a concise strategic synthesis and priority page briefs. Draft actual representative copy and map visitor questions to answers/evidence before choosing composition. Use deeper discovery only where uncertainty warrants it; do not invent proof or restart a settled interview.
```

### Standard Agency Mode Kickoff (Full 7 Stages, For Complex Sites & Migrations)
Use this prompt for a complex multi-collection build, multi-locale site or legacy migration with detailed stage handoffs and decisions resolved when they become material.

```markdown
Read AGENTS.md, follow new-site-workflow under .agents/skills/, and guide me through the staged delivery workflow.

Detect the host OS and shell before running commands. In Windows PowerShell,
use npm.cmd and npx.cmd for all npm and npx commands.

Here is the context for this project:
- Client / Brand: [Insert Brand Name]
- Purpose / Goal: [E.g., B2B SaaS marketing site / Architecture studio portfolio]
- Primary Audience: [E.g., Prospective enterprise buyers / Creative directors]
- Brand Assets Available: [E.g., SVGs in src/assets/, brand colors: #1A1A1A and #0055FF, typography: Inter + Newsreader]
- Required Locales: [E.g., Single language (en) or Multilingual (en, de)]
- Release scope: [Repository/branch, deployment target and authorized commit/push/deploy actions, or explicitly local-only]

Begin with Stage 1 (Brief & Evidence Discovery), determine the profile, and complete the requested site and verification, then the agreed commit/push/deploy steps and live acceptance. Report stage handoffs and continue authorized work; ask only for consequential missing decisions or external actions not already authorized. Record approved versus assumed choices and any acceptance still pending. Save and check the Art Direction Record, then calibrate on /_styleguide before broad page assembly.

Use discovery-and-content.md for adaptive discovery, strategic synthesis and priority page briefs. Draft actual representative copy before composition, preserve claim/use restrictions and review content clarity alongside technical acceptance. Keep facts, recommendations and assumptions distinct and reuse existing answers.
```

### A Start by Your Best Model, the Build-Out by Another

Use these two prompts when you have a more capable model and a cheaper one. The direction, the design system and the first screen decide most of how a site looks, and they are the smaller part of the work. The two sessions can run in one coding assistant with two models or in two different assistants: they share the site folder and nothing else, and the handoff is `audit/blueprint.md`. With one model, use a kickoff prompt above instead.

Session one, the most capable model you have:

```markdown
Read AGENTS.md and follow new-site-workflow under .agents/skills/ in [Express / Standard] for the start only, as its references/start-and-build-out.md sets out.

Detect the host OS and shell before running commands. In Windows PowerShell,
use npm.cmd and npx.cmd for all npm and npx commands.

- Client / Brand: [Insert Brand Name]
- Purpose & Routes: [What the site is for and its pages]
- Primary Audience: [People]
- Brand assets, photographs and the client's own words: [Locations]
- Hosting & Locale: [E.g., static, single language (fr)]

Do Stages 1 to 4.5 in full. Then build the shell, the home page's first screen with its one working feature, and two sections under it, with the client's real words. Put every repeated form into the system, with its answer to the pointer and the keyboard on the piece itself. Run design:look and audit:composition on the home page and fix what they name.

Write audit/blueprint.md for the builder who follows you, with the headings the reference lists, and read it once literally before you finish. Add the pointer line under the Art Direction Record. Stop there: do not build the remaining sections. Report the preview URL, the checks you ran and what the blueprint leaves to build.
```

Session two, the model that does the rest, in the same folder:

```markdown
This Baseline site was started by a designer and is yours to build out. Read AGENTS.md, then follow new-site-workflow's references/start-and-build-out.md as the builder.

Detect the host OS and shell before running commands. In Windows PowerShell,
use npm.cmd and npx.cmd for all npm and npx commands.

- Release scope: [Repository/branch, deployment target and authorized commit/push/deploy actions, or explicitly local-only]

Read audit/blueprint.md twice and look at the site in a browser at 390px and 1440px before changing anything. Build the remaining sections and pages in the blueprint's order from the pieces that exist, with the client's real words. Do not change anything under "What is fixed", do not edit the tokens or the system's stylesheet to make a section work, and follow a Baseline rule over a blueprint line when they conflict.

Then run the Stage 5 passes and the Stage 6 checks on the finished pages. Tell any reviewer what is fixed. Report the preview URL, the checks actually run, every place you left the blueprint and why, and what remains.
```

### Discovery and Content Planning Only

Use this before visual work when the business argument or page content needs development. Existing supplied briefs and decisions remain inputs; discovery depth is independent of delivery track.

```text
Use new-site-workflow and its references/discovery-and-content.md to develop
this site's brief and priority page content. This task ends at copy and a
composition plan; do not build, publish or deploy the site.

Context and evidence: [brief, call notes, existing site, approved sources]
Purpose and audience: [known information, or unresolved]

Read existing decisions first. Choose core or deeper discovery from the actual
uncertainties, ask one to three related questions at a time, and continue useful
independent work while required answers are pending. Do not invent factual answers.
Record a strategic synthesis in the established context home, keeping facts,
recommendations and assumptions distinct. Keep PRODUCT.md optional.

Select a representative priority route, write its page brief and actual draft
copy, and map visitor questions to answers, evidence, sections and next actions
before proposing composition. Preserve claim/use restrictions and identify missing
material with an owner. Explain content-led departures from default layouts.
Report the draft copy, composition rationale and remaining consequential questions.
```

### Resuming a Prepared or Partly Built Site

Open the existing site folder and use this prompt after an interruption. The agent should recover the brief and completed work from the project; the optional context records do not need to be created just to resume.

```text
Continue the authorized local website build in this project.

Read AGENTS.md, the installed profile and scripts, current source, and the
existing brief and handoff when present. Reconcile saved progress with what
is actually implemented and checked, then continue the earliest unfinished
stage using the applicable checked-in skills.

Preserve established scope, supplied content, editing ownership and design
decisions. Use the current project and its lockfile. Ask only for consequential
missing decisions, and label reversible working assumptions.

Complete the remaining implementation and applicable verification, start the
preview, and finish the agreed commit/push/deploy and live checks within existing
authorization. Report the actual revisions/URLs, observed acceptance and any
concrete remaining decision or action. Respect an explicitly local-only scope.
```

### Grounded Code-to-Handover / Technical Brief

Use when onboarding to an unfamiliar codebase or writing a handover summary that cites only verified facts from the repository.

```text
Inspect this repository directly and write a concise technical handover brief grounded strictly in observed files, configuration and command output.

Cite exact file:line paths for every confirmed behavior, label every non-obvious conclusion as inferred, and write not found (never guess) for anything absent from the inspected files.

Cover four sections: (1) runtime, entry points and build configuration; (2) content models, routes and external integrations; (3) verification commands and their observed status at HEAD; and (4) unfinished items, known risks and open blockers for the next owner.
```

### Evaluating & Installing Sandboxed Registry Plugins (Stage 2)
Use this prompt when your site requires specialized functionality (e.g. event management, registration, or translation dashboards) before writing custom code.

```markdown
We are planning specialized site capabilities. Before we build custom code or relational schemas from scratch, check the curated EmDash Plugin Registry (https://plugins.emdashcms.com/) for official sandboxed plugins, following docs/plugin-selection.md for permissions, Cloudflare support and needs better met in the site itself.

Desired capability: [E.g., Event management & ticketing / Multilingual translation dashboard]

Please:
1. Check whether an existing registry plugin matches (e.g. @vermeulen.solutions/eventual for events or @swiss.ky/linguadash for translations).
2. Advise whether our hosting target (Node.js vs Cloudflare Workers) needs a sandbox runner configured (workerd or LOADER).
3. Guide me through installing the plugin from the EmDash admin Plugins / Registry UI (`/_emdash/admin/plugins`) and integrating its published data into our Astro pages.
```

---

## 2. WordPress Migration & Content Modeling

### Migrate with WordPress dashboard access

Use this prompt when the client can access WordPress but has no FTP or hosting-panel access:

```markdown
Migrate [WordPress URL] into this Baseline project's installed profile. Follow docs/wordpress-migration.md and the migration stages in new-site-workflow. Guide me through downloading the official EmDash Exporter plugin release ZIP, uploading it through Plugins → Add New → Upload Plugin and generating its migration key entirely in WordPress; use a private environment/secret channel for the key. If it cannot be installed, guide me through Tools → Export → All content. If the site uses Elementor, offer an Elementor Website Template kit export as an optional private design-reference handoff; skip it if I do not want to retain or reuse the design. Analyze the source capture and optional kit with migration:wordpress assess; review field dispositions, builder copy/assets and exclusions. Do not promise automatic Elementor layout conversion or require the kit for content/media migration. Do not require FTP or a separate media-download plugin for normal source capture.

Capture content/media with migration:wordpress, inspect source coverage and plan the installed profile's output. On EmDash use the native wizard; on static/static-sveltia use the native Markdown/assets plan and matching editor form without adding a CMS runtime. Preserve local files and identify homepage/dynamic-route conflicts, unsupported blocks, custom content models, redirects, navigation, metadata and unpublished-content handling before application. Generate migration acceptance from the capture and reviewed plan/mappings, then run migration:verify and applicable rendered/editor checks; full acceptance needs actual content/editor/design evidence. Complete the authorized local migration and applicable rendered/verification checks; deployment and source retirement are separate scope.
```

### Auditing Legacy Content & Finding Hidden Entities
Use this prompt when migrating from a WordPress or legacy CMS export.

```markdown
We are migrating our site from WordPress to EmDash. Activate the wordpress-to-emdash-content and emdash-content-modeling skills.

Here is the source export / URL: [Insert path or URL]

Please:
1. Perform a content candidate discovery audit.
2. Identify implicit operational entities trapped in ACF repeaters or page builder blocks (e.g., rosters, schedules, venues, testimonials, team members).
3. Populate audit/content-candidate-register.md classifying each candidate as a Collection, Page Content, Site Setting, or Deliberate Exclusion.
4. Ensure physical collection schema designs stay within the 50-column limit (Cloudflare D1 safety).
```

### Manifest-Driven Media Ingestion
Use this supplemental prompt to prepare and ingest an explicit offline media batch or repair. Start ordinary migrations with the dashboard workflow above.

```markdown
Help me migrate our WordPress media uploads to EmDash using npm run media:migrate-wp.

- Uploads directory: [Insert path, e.g., ../wp-content/uploads]
- Stable source ID: [Identifier retained across retries]
- Reviewed attachment metadata: [Path to metadataVersion: 1 JSON per docs/image-delivery.md]
- Local EmDash URL: [Actual loopback URL printed by Astro]
- Eventual storage: [Local media / Cloudflare R2]

Please follow docs/image-delivery.md: run read-only inventory with --source, --source-id and --metadata first. Review manifest.json, then prepare into a new ignored --out directory and inspect plan.json/prepared.json and dimensions. Use --apply-local with --stage and --url only for the selected local ingestion, with credentials supplied securely. Preserve source identity and originals; do not rename or drop files based on WordPress suffixes. Content-reference updates and --stage-r2 / media:sync-r2 plan/apply are distinct operations; retain their verification results separately.
```

### Running Migration Acceptance Verification
Use this prompt to verify that all legacy URLs, redirects, SEO tags, links, and content inventories were preserved without error.

```markdown
Run the automated migration acceptance verifier against our target site:
`npm run migration:verify -- --manifest audit/url-inventory.json --scope full`

Please:
1. Review the generated report in `.emdash/migration-acceptance/`.
2. Verify that all 301 redirects resolve without loops and preserve trailing slash / query parameters.
3. Check that canonical tags, meta descriptions, and robots tags match manifest expectations.
4. Flag any broken internal links, missing images, unrendered Gutenberg comments (`<!-- wp:... -->`), or raw shortcodes.
5. Review content inventory reconciliation totals (by type, status, and locale). If there are any missing mappings or target conflicts, explain the resolution steps before cutover.
```

---

## 3. Art Direction & The Design Gate

### Exploring Aesthetic Directions (Before Code)
Use this prompt to set a site's direction and pass the art-direction gate before any site-specific CSS is written. The steps live in the stage's own references; the prompt sends the agent there and names the gate.

```markdown
We are ready for Stage 4: Art Direction. Follow Stage 4 in
.agents/skills/new-site-workflow/references/art-direction-and-calibration.md and
the site-art-direction skill, every step in their order. Read each reference
before the step it governs. Do not shorten the stage to choosing a lane and a
palette: a lane is a starting point for tokens, not a direction.

Brand goals and personality: [E.g., Editorial craftsmanship, technical precision, high-contrast typography, restrained color palette].

Before choosing the direction, follow `site-art-direction/references/design-iteration.md`: on `task` and `editorial` sites, serve two or three structurally distinct HTML/browser concepts under `audit/visual-concepts/` with `npm run design:review` so I can pin comments directly on elements without a separate desktop app; on `Motion Tier: impression`, skip standalone static HTML concepts and fold direction comparison directly into two live Astro variants inside the Stage 4.5 Kinetic Sandbox (`npm run design:review -- serve --proxy`).

The stage has five parts, each with its own reference under
.agents/skills/site-art-direction/references/:
1. Reference research (reference-research.md): candidates found, captured and judged (including at least one live kinetic showcase benchmark from `https://gsap.com/showcase/` or a motion gallery when `Motion Tier` is `impression`, measured with `design:world -- digest` and a wheel filmstrip), the selected ones saved in audit/references/references.md.
2. The distinctive direction (distinctive-direction.md): the governing idea, Motion Tier, and the signature moments.
3. The world (world-building.md, with `npm run design:world`, for tactile lanes and briefs declaring a physical world; non-tactile briefs omit `World` and keep the three anti-template `Decisions`): what the site is made of, taken from this client's own things, procedural craft visuals where earned (`npm run design:craft` `sign`, `gradient`, `ink`, `layout`, `aperture`, `iso`), and the one working feature.
4. Two or three structurally distinct concepts side by side (`audit/visual-concepts/` on `task` and `editorial`, or two live Stage 4.5 Kinetic Sandbox Astro variants on `impression`), held against the selected references (with Studio Shell's 4-up Taste Compass available to steer mood without CSS jargon), with your recommendation.
5. Once we agree: the complete Art Direction Record in AGENTS.md with its Decisions, Motion Tier, and optional World, and the tokens in src/styles/global.css.

The gate: `npm run check:art-direction -- --require-record --require-references` passes.
```

---

## 4. Component Sourcing & Styleguide Quarantine

### Quarantining External Tailwind Blueprints (21st.dev or Community Code)
Use this prompt when bringing external React/Tailwind components into Baseline after confirming none of Baseline's shipped accessible primitives (`Carousel`, `MegaMenu`, `Modal`, `PopoverMenu`, `FilterBar`, `Pagination`, `Breadcrumbs`, `Tabs`, `Disclosure`, `SectionBlock` in [reusable public patterns](reusable-public-patterns.md)) or an installed agency pattern pack (`patterns:sync`) already covers the need. Source the blueprint only after the direction is selected; it is a reference, not a design authority.

```markdown
I want to adapt an external component blueprint into our site. Follow the 5-step Component Quarantine Protocol in .agents/skills/astro-site-design/references/component-quarantine.md and stage it on /_styleguide.

Here is the component source / blueprint:
[Paste JSX / Tailwind markup or 21st.dev reference]

Please:
1. Strip all unnecessary React / Framer Motion runtime down to zero-JS Astro markup.
2. Replace hardcoded Tailwind palette classes (e.g., bg-zinc-900, text-blue-500) with semantic tokens (var(--color-surface), var(--color-action)).
3. Upgrade fixed pixel utilities to fluid typographic steps (--text-step-*) and layout primitives (<Container>, <Grid>, or <Card>).
4. Wire EmDash live editing proxies ({...entry.edit.title}).
5. Add a test specimen to src/pages/_styleguide.astro and verify it across viewports.

Record the source URL/commit and licence, inspect its actual behavior, and note what we keep, change or refuse against our brief. Do not let the blueprint choose the visual direction, add a dependency or bypass the saved Art Direction Record.
```

### Agent-First Token Calibration & WCAG Contrast Audit
Use this prompt to seed an Aesthetic Lane preset or brand hex color, customize tokens in `src/styles/global.css`, and verify WCAG AA contrast, font loading, and edit proxies.

```markdown
Let's calibrate our design tokens in src/styles/global.css to match our Art Direction Record in AGENTS.md:

1. Initialize or update from the closest Aesthetic Lane preset or brand seed (`npm run design:tokens -- --init-client --lane <lane-id>` — add `--dark-first` for dark-first sites — or `--seed-accent <hex> --type-scale <ratio> --write`).
2. Customize the `@theme`, `:root`, `[data-surface="dark"]`, and any site-declared `[data-ground]` or `[data-palette]` tokens in `src/styles/global.css` for our brand palette, loaded font families, display scale (`--text-display*`), quiet structural ink (`--color-subtle`), and spatial density.
3. Run `npm run design:tokens -- --write-calibration` and `npm run verify` to verify WCAG AA contrast pairs (plus any `@contrast-pair` comments and curated `[data-palette]` presets), APCA `Lc` on `--color-subtle`, seed-to-CSS `[data-ground]` parity, fluid `clamp()` bounds, custom font loading, EmDash edit proxies, and `/_styleguide` swatch coverage.
```

### Stage 4.5 Kinetic Sandbox & Motion Glitch Audit
Use this prompt when `AGENTS.md` selects `Motion Tier: impression` (or when auditing pinned stages, smooth scroll, and page transitions on an existing showcase route).

```markdown
Our Art Direction Record selects `Motion Tier: impression`. Follow `.agents/skills/astro-site-design/references/impression-motion.md` and Stage 4.5 in `.agents/skills/new-site-workflow/references/art-direction-and-calibration.md`:

1. Scaffold the impression runtime with `npm run setup:impression -- --target . --apply` (ticker-coupled `lenis@1.3.28` is enabled by default; pass `--no-lenis` only when recorded for form/directory-heavy sites, `--transitions` for self-contained `PageCurtain.astro` over `<ClientRouter />` when persisting `<ShaderSurface persistId>` or cross-route `Flip`, and `--webgl` when installing `ogl@1.0.11` with the `300 KB` script budget), then install the printed exact packages.
2. Deal borderless showcase openings and cadences via `npm run design:layout -- --tier impression --avoid <prior-ids>`, prepare real showcase mediums (`AmbientVideo` via `npm run media:prepare -- --preset preserve --reason "..."`, optical or procedural `ShaderSurface`, and `npm run design:craft -- aperture <photo> --mode room --backend auto --contact-shadow` cutouts), and build the site shell plus two structurally distinct live Astro variants of Act I Hero and Act II full-bleed `100svh` Flagship Stage under one signature `CustomEase`. Leave lower sections unbuilt until we pick the winning variant.
3. Run `npm run audit:motion -- --base <origin> --routes /` until zero wheel-scroll glitches remain, and capture `npm run record:motion -- --base <origin> --route / --wheel --filmstrip audit/motion/sandbox-strip.png` to inspect every frame sequentially.
4. Serve the live route through `npm run design:review -- serve --proxy <origin> --open` so we can compare both variants, dial `--motion-scrub`, `--motion-parallax`, and `--lenis-lerp` live in Tune across `1440`, `1366x768`, and `390` (plus `prefers-reduced-motion: reduce`), bake the chosen values into `:root`, and then carry Acts III, IV, and the Act V Closing Curtain across lower sections and secondary routes.
```

---

## 5. Public Pages & EmDash Editorial Canvas

### Implementing a Public Route with Live CMS Editing
Use this prompt to build a new page template connected to EmDash.

```markdown
Let's implement the public template for the [Page Name, e.g., Case Studies / Blog Post / Team Directory] route at src/pages/[route].astro.

Before any markup, read Stage 5 in
.agents/skills/new-site-workflow/references/build-verify-launch.md and write the
page's section-by-section pacing blueprint as it asks, from the page brief, the
real copy and the World recorded in AGENTS.md.

Requirements:
1. Build each section as the object the World records for it, with our layout primitives (<Section>, <Container>, <Grid>, <Card>, <SectionBlock> for editor-assembled blocks, and .column-grid placed at the lines the record's Layout Grid names) and shipped accessible interactive primitives (Carousel, MegaMenu, Modal, PopoverMenu, FilterBar, Pagination, Breadcrumbs, Tabs, Disclosure in docs/reusable-public-patterns.md) before writing bespoke widgets. Read `.agents/skills/astro-site-design/references/astro-primitives.md`, `shipped-primitives.md`, and `baseline-utilities.md` first. A decorative utility (`.bento-grid`, `.surface-glass`, `.eyebrow-telemetry` and the like) is used only where the Art Direction Record calls for it, never because it exists.
2. Query the EmDash collection server-side.
3. Pass page identity to Base.astro, spread visual editing proxies ({...entry.edit.field}) onto editable elements, and pass `transitionName` on `<Card>` where list-to-detail morphing applies.
4. If this is an editorial article with wide pull-quotes or galleries, use `<Container breakout>` and `.content-grid`.
5. Keep client-side JavaScript to what an interaction needs.
6. Once the page renders, run the Stage 5 passes on it as `.agents/skills/new-site-workflow/references/design-critique.md` sets out (the comparison pass, the look pass, the dual-assessment critique); the prompt in section 6 below does this.
```

---

## 6. Visual Polish & Dual-Assessment Critique

### Raising a Rendered Page: the Stage 5 Passes
Use this prompt once a representative page is rendering in the browser. It changes the page: three passes, each defined in the workflow's own reference, in this order.

```markdown
Run the Stage 5 passes on our rendered [Homepage / About / Case Study] page
exactly as .agents/skills/new-site-workflow/references/design-critique.md sets
out. Read each section before running its pass, and follow it where this prompt
is shorter.

1. The comparison pass ("raise each representative page to its references"):
   the page beside its selected references on one sheet (`npm run design:sheet`),
   a fresh reviewer naming the five biggest things the references do that the
   page does not on `task` and `editorial` tiers (or 1 to 3 structural, scale,
   or medium moves where subtractions count on `Motion Tier: impression`),
   built and recorded.
   Gate: `npm run check:art-direction -- --require-comparison`.
2. The look pass ("look at every screen"): `npm run design:look`, a line for
   every screen at phone and desktop width, the faults fixed.
   Gate: `npm run design:look -- --check`.
3. The craft pass ("dual-assessment critique"): two isolated assessments (blind
   design review at 390 and 1440 wide; automated `audit:ui`, `audit:composition`,
   `check:quality`, and `check:css` evidence, plus `audit:motion` on
   `Motion Tier: impression`), saved to `audit/critique/<slug>.md`,
   each finding acted on with the matching verb in
   `.agents/skills/astro-site-design/references/refinement-passes.md`, then
   `polish`. Gate: `npm run check:art-direction -- --require-critique`.

Then `npm run audit:composition` against the served build: no floor finding.

Inspect mobile (390x844), desktop (1440x900) and relevant intermediate widths.
Make each fix in shared tokens or components. Do not invent a fact the owner has
not given; what design cannot change (photographs, missing facts, decisions)
goes into the report as owner tasks, not into another round. Use a supported
available browser if the preferred native browser fails, without bypassing a
permission/policy denial.
```

### Bounded UI / UX Critique Pass
Use this prompt for findings only: a report on a rendered page, with nothing changed.

```markdown
Critique our rendered [Homepage / About / Case Study] page and stop at the
report: change no files.

Run the dual-assessment critique in
.agents/skills/new-site-workflow/references/design-critique.md: two isolated
assessments (blind design review in a browser at 390 and 1440 wide; automated
`audit:ui`, `audit:composition`, `check:quality`, and `check:css` evidence, plus
`audit:motion` when `Motion Tier` is `impression`), one
report saved to `audit/critique/<slug>.md` with heuristic scores (or the 5-axis
Studio Spatial & Kinetic Feel Check in place of the 10-row B2B table on
`Motion Tier: impression` showcase routes, alongside the 6-point Visual
Self-Critique Rubric), the
design-specificity verdict, cognitive-load count, priority issues P0 to P3, and
persona red flags.

Inspect mobile (390x844), desktop (1440x900) and relevant intermediate widths.
Exercise adopted controls/transitions, interruption checks, keyboard focus and
reduced motion. Use a supported available browser if the preferred native
browser fails, without bypassing a permission/policy denial.

For each priority issue give the route/viewport evidence and name the refinement
verb from `.agents/skills/astro-site-design/references/refinement-passes.md`.
This request is a critique/proposal; do not assume permission for the fixes or
for a redesign.
```

---

## 7. Local Visual Regression & Pre-Launch Checks

### Running Local Screenshot Tests
Use this prompt to run and review visual regression tests without burning CI minutes.

```markdown
Please run our local visual regression test suite with `npm run test:visual`.

If there are any diffs:
1. Explain what changed visually in the captured viewports (mobile, tablet, desktop).
2. Distinguish intentional design changes from unintended layout breaks.
3. If the changes are intentional and approved, update the baselines with `npm run test:visual:update`.
4. Run `npm run typecheck` and `npm run check:dev-tools` to ensure dev tools remain excluded from production builds.
```

### Pre-Launch Quality and Launch-Readiness Checks
Use this before a launch, and after any change that touches many routes. It runs on every profile; `check:quality` and `audit:ui` need a local Chromium (`npx playwright install chromium` once).

```text
Run the pre-launch quality checks on this site and fix what they find.

Build the site and serve it locally with npm run preview, never the dev server.
Against that origin run:
- npm run check:quality -- --base <origin> --sitemap (on the first run add
  --init to write page-budget.json, then review its numbers with me);
- npm run audit:ui -- --base <origin> --sitemap --widths auto;
- on Motion Tier: impression sites, npm run audit:motion -- --base <origin>
  --routes <all routes>;
- on EmDash, npm run audit:html on the fresh build (and confirm handover-policy
  locks, revision-restore guards, role-gated lock widgets, draft-only sources /
  actors, and editor-ui SectionMapPanel if adopted); on static sites, npm run
  check:dev-tools.
- If a client or stakeholder needs final copy/visual sign-off before launch,
  offer a stripped EN/FR preview via npm run design:review -- serve --proxy
  <origin> --client-share (docs/design-canvas.md).

Treat launch-readiness findings (placeholder, default-identity,
form-no-destination, share-image) as blockers: ask me for the missing facts
instead of inventing them. Fix the other findings in source and rerun. Report
what remains, with the reason each one is kept, and which acceptance (editor
saves, form delivery, analytics on the production hostname) still needs a person.
```

---

## Surgical Polish, Performance & Review Prompts

These focused prompts complement the full stage recipes when polishing rendered pages, trimming load weight, or reviewing recent changes.

### Throttled-Network, Touch & Layout-Shift Pass

Use this on representative built pages when checking slow connections, touch behavior, or layout shifts that only appear under load or after user interaction.

```text
Run a throttled-network, touch-emulation, and layout-shift pass on our built site.

Build the site and serve it locally with npm run preview, never the dev server.
In Windows PowerShell, use npm.cmd and npx.cmd.

Test representative routes (home page and one page per archetype) at mobile (390x844) and desktop (1440x900) with browser cache disabled, Slow 3G throttling, and touch emulation enabled:
1. Record every load-time and scroll-time layout shift: content jumping when fonts, images, or sections arrive, buttons shifting before a click, or numbers changing width on update.
2. Operate primary interactive flows (mobile navigation, disclosures, tabs, filters, search, form validation errors, and View Transitions) and check for post-interaction layout shifts, stuck hover states under touch, and slow-network transition indicators (data-vt-loading).
3. Fix the root cause of each issue (explicit image dimensions or aspect-ratio frames, tabular-nums for changing numbers, preloaded or subsetted fonts, @media (hover: hover) gating) rather than masking symptoms.
4. Capture before and after evidence with npm run capture:routes (or npm run record:motion for animations/transitions), rerun npm run check:quality -- --base <origin> --routes <tested routes>, and send a summary of every fix and why.
```

### Keyboard-Only Full-Flow Walkthrough

Use this when verifying interactive keyboard navigation beyond passive resting-page Tab sweeps.

```text
Test the built site using keyboard only (no mouse) against the local npm run preview server.

On representative routes at mobile (390x844) and desktop (1440x900):
1. Tab through every interactive control on the page, open and operate mobile navigation, <dialog> modals, <Disclosure>/<details> panels, tabs, language switchers, and search overlays, and fill out and submit each form.
2. List every place where focus disappears, gets trapped, skips a control, lands behind a sticky header or bar, fails Escape dismissal, or fails to return to the triggering control on close.
3. Fix each defect with semantic native HTML (<button>, <a>, <label>, <dialog>, <details>), clear accessible names, and visible :focus-visible indicators rather than tabindex workarounds or click handlers on <div> elements.
4. Rerun npm run check:quality -- --base <origin> --routes <tested routes> and npm run audit:ui -- --base <origin> --routes <tested routes>, then report what was tested and fixed.
```

### Web-Font Subsetting & Splitting Pass

Use this when `check:quality` flags heavy font preloads (over 120 KB) or `audit:page` shows web fonts dominating first-load bytes.

```text
Optimize our web fonts to load faster without changing visual appearance, font-display, or fallback stacks. Follow docs/font-preflight.md ("Subsetting and unicode-range splitting").

1. Measure first: run npm run design:tokens -- --json and npm run audit:page against the local preview build on representative routes to record each .woff2 file size and total font bytes transferred per page.
2. Audit actual usage: identify required weights, variable-axis ranges, OpenType features, and character sets. On CMS or multilingual sites, retain the full character sets for every target locale (including accented letters, guillemets, currency signs, and punctuation) rather than subsetting only to today's static sample copy.
3. Split heavy fonts into two WOFF2 files: a small core subset preloaded via SiteShell criticalFonts, and an extended subset behind CSS unicode-range that downloads only when a page uses those code points.
4. Capture before and after screenshots with npm run capture:routes, explain any visible rendering difference, rerun npm run design:tokens -- --json and npm run audit:page, and report a before/after bytes table per font file and per page.
```

### First-Load Weight & LCP Trim Pass

Use this when tightening initial JavaScript, asset payload, and Largest Contentful Paint before launch.

```text
Measure and reduce first-load weight and Largest Contentful Paint on our built site.

1. Run npm run build, npm run build:analyze, and (against npm run preview) npm run audit:page and npm run check:quality -- --base <origin> --sitemap to baseline gzipped initial JS, page weight, and LCP per representative route.
2. Identify the heaviest client islands, stylesheets, above-the-fold images, or scripts not needed on first paint. Defer or eliminate non-critical client JavaScript while preserving native Astro HTML, loading="eager" fetchpriority="high" on the hero LCP image, and link-hover prefetching.
3. Verify with npm run verify, npm run build, and a fresh npm run audit:page and npm run check:quality run, then report a before/after table of initial JS, LCP, and total transfer bytes.
```

### Short Mid-Session Follow-Up Prompts

Paste these short prompts during implementation or review when a narrower correction is needed.

| Goal | Prompt |
| --- | --- |
| Trim redundant microcopy without losing facts | `Cut taglines, helper text, and secondary card labels that only restate the heading or layout. If a section needs extra helper copy to make sense, fix the layout instead. Preserve all factual client copy and any earned World labels.` |
| Simplify over-engineered code or CSS | `Could this be simpler? Review our recent changes for redundant wrapper elements, duplicated CSS rules, unnecessary tokens, or avoidable client JavaScript, and simplify without changing rendered behavior or visual intent.` |
| Plan verification before editing | `Before editing, how do we make this change fully verifiable (commands, browser checks, states, and edge cases)?` |
| Turn recurring fixes into lasting rules (maintenance) | `Inspect the last week of bug-fix commits and findings logs. If we were designing this area from scratch, what architectural rule, shared primitive, or automated check would prevent that class of defect permanently?` |

---

## 8. Production Cutover & Corporate Email Safety

### Cloudflare Custom Domain Cutover & Corporate Mail DNS Check
Use this prompt when taking an EmDash site live on Cloudflare Workers.

```markdown
We are ready to cut over our site from the preview environment to our custom production domain: [Insert Domain, e.g., example.com]. Activate the emdash-production-cutover skill.

Critical Constraints:
1. Do NOT disrupt existing corporate email (Google Workspace / Microsoft 365).
2. Audit existing DNS records (MX, SPF, DKIM, DMARC) before changing any nameservers or root records.
3. Guide me through attaching the custom domain in Cloudflare Wrangler.
4. Verify HTTPS/TLS certificate issuance, canonical redirects (www vs apex), and test fresh admin login at /_emdash/admin.
```

### Pre-Cutover Content Freeze, Delta Reconciliation & Disaster Recovery
Use this prompt to execute the final pre-launch content synchronization and safe backup before domain DNS switch.

```markdown
We are preparing for final DNS cutover. Follow docs/migration-cutover.md and docs/node-backup-restore.md.

Please:
1. Announce the content freeze (T_freeze) and compare our final source export against the initial baseline capture.
2. Identify any added, modified, deleted, or slug-shifted posts/pages. Reconcile them deliberately into EmDash without blindly re-running the importer (since retries skip existing records).
3. If deploying Node.js + SQLite: acquire a verified SQLite backup snapshot using `.backup` or `VACUUM INTO` (never copy live WAL files directly) and ensure media and `.env` secrets are bundled.
4. Run `npm run migration:verify -- --manifest audit/url-inventory.json --scope full` to ensure clean exit 0 before we switch DNS.
5. Review the rollback plan and lower DNS TTL to 300 seconds.
```

---

## 9. Brownfield Site Maintenance & Upgrades

Start from the installed profile, `package.json`, the site's instructions and its existing decisions. Use the applicable checked-in skills and commands, and keep optional project records optional. A scoped maintenance request can proceed from its affected stage without restarting discovery. For changes spanning several surfaces, use `new-site-workflow`'s scoped maintenance guidance; isolated edits can use their specialist directly. These recipes reuse the [spacing contracts](design-framework.md#8-contextual-spacing-maintenance), [reviewed static updates](baseline-updates.md) and [EmDash skill synchronization](skill-synchronization.md).

Choose visual intensity separately from preservation and release authority: [primitive modernization and refinement](#modernizing-an-earlier-baseline-site-primitives--refinement) keeps the accepted visual direction; [significant redesign](#significant-redesign-of-an-existing-site) explores new composition or a replacement world within explicit brand limits. For multi-deliverable work, use the existing tracker to map each requested result to source, observed evidence and current status. Continue required authorized work before final delivery; report real blockers and named external acceptance separately.

### Audit First, Then Choose the Follow-Up

Use this across design, content/schema, dependencies, configuration, workflow reviews, or whole-repo hygiene sweeps (broken paths, inconsistencies, unused code) when you want informed choices before changes. The outcome is an actionable plan; detailed audit output supports it.

```text
Audit [aspect] of [project/site] before implementing changes.

Inspect the actual source, installed setup and relevant runtime evidence.
Lead with your recommended follow-up plan: what to change, why it matters,
what to preserve, dependencies/tradeoffs and how each phase will be verified.
Give me a few meaningful decisions or alternatives, with a recommendation.
Keep the detailed report as supporting evidence; do not stop at findings.

Wait for my selection before applying recommendations. Once selected, continue
the agreed work through implementation and acceptance without repeated prompts
to continue. Include commit, push and applicable deployment in the plan; establish
the repository/branch, deployment target and release authority when we select it.
Respect any explicit local-only scope. Report the actual released revision and
live checks, or name the concrete remaining decision/action.
```

### Bringing an Existing Site Up to Date

Use this for a complete catch-up, covering packages, agent guidance and Baseline capabilities through the agreed release endpoint. Open the target site or a current Baseline checkout with access to it. The [existing-site update workflow](baseline-updates.md#existing-site-update-workflow) owns the process, including sites too old to have today's helpers or receipts. For a read-only assessment, replace the request to apply updates with "diagnose and propose only; do not modify the target." A site that has already adopted a standards release takes the next one with the [standards release prompt](#taking-a-standards-release-on-a-site) instead.

```text
Bring this existing site up to date with applicable current Baseline capabilities.

Target site: [absolute path, or the current project]
Baseline reference: [current Baseline checkout path, or resolve the published
https://github.com/Vermeulen-Solutions/baseline repository]
Release scope: [repository/branch, deployment target and authorized actions;
or explicitly local-only]

Follow the existing-site update workflow in docs/baseline-updates.md from the
current Baseline reference. Resolve and record the published immutable commit
used. Read the target's AGENTS.md, profile/receipts when present, package and
lockfile, existing design/content decisions and local changes.

Compare framework/package dependencies, agent skills and working instructions,
and Baseline components, tooling, checks and newer capabilities. Record an
adoption plan, then complete compatible local updates within this request.
Use the installed platform's update path; explicitly integrate missing files,
scripts and dependencies. Review conflicts and manually adapt client code.
If an old site lacks update tools or provenance, compare source directly and
review helper adoption without inventing receipts or replacing the template.

Work on a maintenance branch or isolated checkout and preserve uncommitted work.
Preserve branding, calibrated tokens, routes, content, CMS data/media, edit
bindings, secrets and deployment/editor configuration. Establish separate data
recovery before any required CMS migration. Keep optional or incompatible
features deferred with reasons rather than changing the site's scope.

Run applicable verification, build and HTML or production-isolation checks.
Inspect affected pages in the browser and test editing/publication when affected
and access permits. Record the Baseline revision, adopted changes, deferrals,
conflicts, actual checks, pending acceptance and recovery point in the existing
tracker or a short handoff. Complete the agreed commit/push/deploy steps after
verification, or retain a reviewable local diff when the scope is local-only.
Do not infer release authority, production content writes or DNS cutover.
```

### Taking a Standards Release on a Site

Use this when a site that already follows Baseline moves to a new tagged standards release. The [standards release steps](baseline-updates.md#taking-a-standards-release) own the process; the [existing-site prompt](#bringing-an-existing-site-up-to-date) above remains for sites too old to have adopted a release.

```text
Bring this site to Baseline standards release [version].

Site: [folder]
Baseline checkout: [path, checked out at tag standards-v<version>]
Last adopted release: [version from the fleet record, or unknown]
Release scope: [repository/branch, deployment target and authorized actions;
or explicitly local-only]

Follow "Taking a standards release" in docs/baseline-updates.md. Read every
release note in standards/releases/ from the adopted release up to [version]
and sort each change for this site's platform: arrives with the sync, copy the
named files, review and merge by hand, or a decision for the owner.

Before changing anything, record the site's current check results and capture
its routes from the Baseline checkout (capture:routes, parity:html capture).

Skills: on EmDash, stage and apply sync:site-skills and sync:emdash-skills; on
static sites, stage and apply sync:baseline at the release commit and copy new
skill files by hand. Code: run npm run site:files -- --site <folder> from the
Baseline checkout, review current, behind, edited, missing and blocked files,
then --apply (name missing files to adopt with --files). Merge edited and
site-owned files (Base.astro, global.css) by hand from .baseline/incoming/.
Install development dependencies a note pins, at the exact version.

Do not decide visible changes or owner settings (analytics ids, consent mode,
CSP mode) for the owner: list them as open decisions.

Verify with the site's verify and build, capture:routes --compare and
parity:html compare against the earlier captures, and check:quality and audit:ui
on a local build; explain every difference. Write
docs/maintenance/standards-<version>-update.md in the site (adopted, deferred,
open decisions, checks), commit .baseline/owned-files.json, and tell me what to
record as the site's adopted release in the fleet record. Complete the agreed
commit/push/deploy steps, then run check:live against the production origin.
```

### Running a Diagnostic Site Standards Audit
Use this prompt to diagnose an existing downstream EmDash project against Baseline standards.

```markdown
Please run a read-only site standards audit on our downstream repository:
`npm run audit:site -- --root [path/to/downstream-repo] --out ./audit-report`

Once the diagnosis completes:
1. Summarize any failing scopes (design system tokens, schema budget, skill drift, adapter compatibility).
2. Propose a phased, user-selectable modernization plan following Tracks 1 through 5.
3. Wait for my selection before modifying any files in the target repository.
4. Include verification, commit/push and applicable deployment in the selected
   plan. Resolve the repository/branch, deployment target and release authority
   at selection; then complete authorized release steps without another prompt.
```

### Significant Redesign of an Existing Site

Use this for a substantial visual overhaul of an existing Baseline or other site. The concept pass defines the new composition before broad implementation. Specify fixed identity elements independently of the permitted visual change; use a local-only release unless broader actions are authorized.

This remains the right recipe when revisiting an already completed redesign: reopen its visual direction while preserving the working site's content and functionality. Resume at art direction rather than repeating the initial migration. Reference research runs across `site-art-direction` and uses [Section 10](#10-design-iteration-html-or-astro) (`npm run design:review`) for browser concept and live-route review without altering the preservation and release scope below.

```text
Significantly redesign this existing site using new-site-workflow,
site-art-direction, astro-site-design and the applicable design-critique / refinement flow.

Target site: [folder and preview URL]
Baseline reference: [checkout path or immutable published revision]
Visual intensity: [significant overhaul within the brand / replacement world]
Preserve: [logo, palette/fonts if fixed, content, URLs, CMS/edit bindings,
forms, integrations and hosting configuration]
May change: [composition, hierarchy, navigation presentation, typography,
surfaces, image treatment and motion; state the brand limits]
Release scope: [repository/branch, deployment target and authorized actions;
or explicitly local-only]

Read installed instructions, profile, package scripts, lockfile, existing design
decisions and current content. Use the site's package manager and supported tools.
Inventory route archetypes and inspect the actual source at desktop and mobile.
Preserve product truth and editing ownership. Do not treat the old composition
as fixed unless listed above or mistake utility adoption for a redesign.

Find, capture and judge references before presenting concepts using
site-art-direction/references/reference-research.md (required: at least eight
candidates scored on one card, at least three selected). Candidates can include real websites,
UX references (Nicelydone, Refero or Inspicado where available), prompt libraries,
and community DESIGN.md systems. Adapt selected textual instructions, systems
and templates with external-prompt-adaptation.md and design:prompt-check. Show the
names and links/paths, what was inspected, which ideas inform each concept, and which
stylistic choices our brief excludes. Put this explanation directly in chat and
alongside the concept comparison; disclose partial reads or previews.

Develop two or three materially different concepts for a representative page
using real copy and available assets, including mobile intent. Compare audience
fit, identity continuity, readability, function and maintainability. Resolve the
direction decision before broad implementation; ask only consequential questions
not already answered. Record which previous visual decisions are superseded.

At the concept checkpoint and during live section rollout, run Astro with
`BASELINE_SOURCE_LOC=1` and serve previews through `npm run design:review`
(`--dir` for HTML concepts on `task`/`editorial`, or `--proxy` for live Astro
routes and Stage 4.5 Kinetic Sandbox variants on `Motion Tier: impression`).
Park on `npm run design:review -- wait` (`Agent ready`) so I can explore
directions in the 4-up Taste Compass, compare blind A/B/C remixes and Round
before/after wipe curtains, pin comments, edit copy inline, check photo focal
points, and settle one section before carrying its visual DNA across routes
(`site-art-direction/references/design-iteration.md`). For external stakeholder
sign-off, use Client Review Mode (`--client-share`).

Calibrate the selected system on the installed styleguide, implement one real
page per archetype and critique it in the browser before rolling it out. Keep
one requirement-to-evidence register in the existing tracker. Present requested
route proposals before their implementation. Before release, show a route
treatment table: every route marked rebuilt, restyled (shared styles only) or
unchanged, so no page is left on inherited styles without the owner knowing.
Validate saved capture dimensions, loaded content, narrow/intermediate/wide
layouts and changed interactions. Test phone widths (390 and 320) with enlarged
text as well: a larger root font size and text-only scaling, checking for text
that leaves the screen and columns squeezed to a few characters.
If native-browser access fails, discover supported built-in/connector options;
never bypass a policy denial. Test CMS save/reload when edit targets change,
using an authorized isolated copy where appropriate.

Run installed verification, build and release-isolation/HTML checks. Reconcile
every deliverable before ending: distinguish implementation, automated checks,
rendered behavior, editorial acceptance and deployment. Continue required work
within existing authorization; name real blockers and unobserved acceptance.
Finish the agreed commit/push/deploy steps and live acceptance; respect an
explicitly local-only scope and identify when no site deployment applies.
Keep content imports, production edits and DNS cutover separately authorized.
```

#### Rehearse the redesign on a copy, then take it live

When the owner wants to see a redesign before deciding on it, run the prompt above on a copy of the site (its own folder, database and Git history, committed as received before any change), with the release scope "local-only, on the copy". Review the copy interactively through `npm run design:review -- serve --proxy <origin> --open` (or share it with a client via `--client-share`) and apply requested changes there. Once they say to implement it, take it into the site with this prompt:

```text
Take the reviewed redesign from the copy into the site.

Copy: [folder], reviewed state at [commit]; it started from [commit "as received"]
Site: [folder], branch [new branch from the site's main]
Owner's changes after the review: [list, or "none"]
Release scope: [preview version only / deploy after the checks / local-only]

1. Confirm the copy's starting commit matches the site's current code (compare
   every source file, ignoring line endings). If the site has moved on, merge
   rather than copy, and say what differs.
2. Apply the copy's changes to the site's source, styles, dependencies, design
   record and concept/record files. Leave out what the copy generated from its own
   data (`emdash-env.d.ts`, built output) and capture images; they stay with the copy.
3. Correct the Art Direction Record to what the owner chose: drop what they
   removed, record what they kept from the previous direction and why, and
   remove "trial" wording.
4. Run check:art-direction, the design tests, lint, typecheck and the build.
5. Check every page the redesign touched, in every locale, against production
   data: a copy's database can hold older content than production, and a fault
   in one locale's data does not show on the copy. Where the local build cannot
   render a page, upload a preview version that takes no traffic and check that.
   Run check:quality on the touched routes and capture:routes --motion to see
   the first screen as it paints.
6. Within the release scope: deploy, run check:live, capture the live pages,
   record the deploy (version, previous version, rollback command) in the
   site's maintenance notes, merge the branch and push.
```

After launch, owner feedback on the live site goes through the same loop: change, check (including the first screen at full motion), deploy, record.

<a id="auditing--redesigning-an-earlier-baseline-site-visual--primitive-upgrade"></a>

### Modernizing an Earlier Baseline Site (Primitives & Refinement)

Use this to backport compatible primitives, audit rendered quality and refine routes within the accepted brand and composition (see the significant-redesign recipe above when changing the visual direction itself).

```markdown
Modernize the design and primitives of this earlier Baseline site while preserving its brand identity, content and CMS bindings.

- Target site folder: [path/to/site, or current project]
- Live / preview URL (optional): [origin]
- Baseline reference: [path/to/current-baseline, or https://github.com/Vermeulen-Solutions/baseline]
- Release scope: [Repository/branch, deployment target and authorized actions, or local-only]

Follow `.agents/skills/new-site-workflow/references/site-maintenance.md` and `.agents/skills/astro-site-design/references/migration-visual-audit.md`:
1. Diagnose current primitives (`npm run audit:site` on EmDash, or inspect `global.css` / `SiteShell` / `Base` / `Card` / `sync:baseline` on static).
2. Merge updated `@layer base`/`@layer components` primitives, `.column-grid`, `[data-ground]` and tactile actions without overwriting calibrated brand tokens or `AGENTS.md` `## Art Direction Record`. Add optional recipes only where selected by the record.
3. Review routes at `390x844` and `1440x900` against `astro-site-design/SKILL.md` and `audit:composition`, propose a short Preserve / Improve / Upgrade route table, then implement, calibrate on `/_styleguide`, review live in `npm run design:review -- serve --proxy <origin>` (settling one section and comparing before/after in the Round wipe curtain), run `verify`/`build`/browser checks, and deliver within the authorized release scope.
```

### Synchronizing Upstream Skills
Use this prompt to pull updated AI guidance into your project.

```markdown
Review upstream skill updates for this installed project. Read AGENTS.md,
baseline.config.json when present, package.json and the applicable update guide.

For static/static-sveltia, use the installed sync:baseline command with an
immutable Baseline commit, following docs/baseline-updates.md. Its reviewed
candidates include the installed shared skills; report other proposed files
as part of the full candidate scope. When that scope includes unrelated shared
source updates, leave it staged until the broader update is authorized. Preserve
the managed update path and its provenance records.

For emdash, use the installed sync:site-skills and sync:emdash-skills helpers
with --check for comparisons, then stage applicable candidates following
docs/skill-synchronization.md. Report the helper and notInstalled fields; stage
a skill the site should start managing with --stage --add-skill <name>. Static
sync cannot add paths, so list new skill files for a reviewed manual copy. If an
older installation lacks a helper or guide, report the available update path
before attempting changes.

Review candidate diffs, provenance, licenses, local customizations and conflicts.
Report the proposed application scope and apply within the existing
authorization; leave unresolved ownership or conflicts for review. Report
staged, applied and deferred changes accurately, then run applicable installed
checks. Preserve client-owned content, calibrated design and configuration.
```

### Day-2 Change on a Live Site

Use this for an everyday request on a site that is already built: a new page, a rebrand, a form, a language, a collection, a component, a video, a map or opening hours, or turning on analytics. The recipes live in `.agents/skills/new-site-workflow/references/day-2-recipes.md`; the more specific day-2 prompts below remain for token, layout, route and deployment work.

```text
Make this change on the site: [request, in the owner's words]

Site: [folder]   Live URL: [origin, if any]
Release scope: [repository/branch, deployment target and authorized actions;
or explicitly local-only]

Read AGENTS.md (and PRODUCT.md if the site has one), then the matching recipe
in .agents/skills/new-site-workflow/references/day-2-recipes.md. The site's own
conventions and Art Direction Record win over the recipe's examples. Check
Reuse or cut first before adding a new page archetype, collection, or custom
widget: reuse an existing route, collection, or shipped component
(docs/reusable-public-patterns.md in Baseline) when it fits, give component
labels the page's language, and do not edit a Baseline-owned file in place:
change a site copy instead.

Record decisions you made without asking under Assumptions in PRODUCT.md, and
mark facts nobody supplied with [[placeholder: …]] instead of inventing them.

Verify as the recipe says: npm run verify, a local build served with npm run
preview, npm run check:quality -- --base <origin> --routes <changed routes>,
and for visible changes audit:ui on those routes and the art-direction gate.
Then complete the agreed commit/push/deploy steps, run check:live against the
production origin after a deploy, and report what changed, the checks run and
anything I still have to provide.
```

### Focused Day-2 Shortcuts (Copy, Tokens, Layout Refactoring, New Page, Route Rename)

When your change falls cleanly into one of these common patterns (outside the general `day-2-recipes.md` prompt above), specify it directly:
- **Copy, microcopy, tone, or translations:** Use the standalone `site-copy` skill directly (loads only `PRODUCT.md` or `AGENTS.md` voice/audience facts, `.agents/skills/site-copy/references/copy-voice.md`, `page-budget.json` copy rules, and the target content file, leaving layout, tokens, and CMS skills unread), keep layout and CSS untouched, mark missing facts with `[[placeholder: …]]`, and verify with `npm run check:quality -- --base <origin> --routes <changed routes>` (`copy-tell`, `copy-glossary`, `copy-rule`, `placeholder`).
- **Global or regional token update:** Align `AGENTS.md` `## Art Direction Record`, update the smallest scope in `src/styles/global.css` (`@theme` vs `:root --layout-*` alias vs regional rule), preview with `npm run design:tokens`, verify on `/_styleguide`, and run `npm run verify` + `npm run test:design`.
- **Section layout refactor:** Compose with `<Section>`, `<Container>`, and `<Grid>` (or `.column-grid`) using layered CSS; compare the changed section against an unaffected reference across `390px`/`768px`/`1440px` and run `npm run verify`.
- **New page or section:** Add CMS/Markdown content or wrap new `.astro` routes in `Base.astro`, keep images in `src/assets/` or Media Library, update navigation owners (`src/config/site.ts` or live EmDash menus), forward `{...entry.edit.*}`, and verify `npm run verify` + `npm run check:quality -- --base <origin> --routes <new route>`.
- **Rename, move, or deprecate a route:** Register a 301 redirect in **one** place (EmDash Redirects for CMS content URLs; `astro.config.mjs` `redirects` for code-owned/static paths), update all menus/internal links, and verify `npm run verify`, `npm run audit:html`, `npm run check:quality`, and post-deploy `npm run check:live -- --origin <production URL>`.

### Day-2 Deploying Changes to Staging (Cloudflare Workers)
Use this prompt when changes are ready for client review or pre-production testing on staging. For quick visual or copy feedback without a staging deploy, you can also share a temporary read-only `EN | FR` preview directly from your local dev server with [Client Review Mode](#sharing-a-client-review-mode-link---client-share).

```markdown
We want to deploy our latest changes to our Cloudflare Workers staging environment for review.

Please:
1. Run `npm run verify` to confirm all lint, art direction, and typechecks pass.
2. Run `npm run build` to compile the production edge bundle.
3. Follow the site's existing migration mode and EmDash upgrade work order. Added/pending migrations or data-changing actions need a database recovery point before startup/deploy; on D1, record a Time Travel bookmark with existing Wrangler access. Use a separate migration command/token only if the site already uses that workflow or the migration requires it. Reuse existing media/key recovery versions when unchanged (docs/cloudflare-backup-restore.md).
4. Deploy to the staging environment:
   `npx wrangler deploy --env staging`
5. Verify the live staging URL (e.g. https://staging.client-site.com) with `npm run check:live -- --origin <staging URL>` and confirm `X-Robots-Tag: noindex` or `<meta name="robots" content="noindex">` is present.
```

### Day-2 Cloning Production Content to Staging (EmDash Site Transfer)
Use this prompt for content transfer into empty staging. Site export is not DR; it omits auth and plugin operational state. Follow docs/cloudflare-backup-restore.md for D1 + media + key recovery. Authenticate each CLI origin with emdash login and create the ignored transfers directory first.

```markdown
We need to clone current production content into our staging environment so we can test against realistic data.

Please:
1. Export the production site snapshot:
   `npx emdash site export --url https://client-site.com --output .emdash/transfers/prod-clone.emdash`
2. Prepare an empty staging content target with an administrator, analyze the package, then execute with the reviewed --plan <digest> --confirm:
   `npx emdash site import .emdash/transfers/prod-clone.emdash --analyze --url https://staging.client-site.com`
3. Verify that staging has loaded the collections, media, and menus.
```

### Day-2 Deploying Changes to Cloudflare Workers (Production)
Use this prompt when code, styling, or template changes are approved and ready to go live.

```markdown
We are ready to deploy our latest changes to Cloudflare Workers production.

Please:
1. Run `npm run verify` to confirm all lint, art direction, and typechecks pass.
2. Run `npm run build` to compile the production edge bundle.
3. Follow the site's existing migration mode and EmDash upgrade work order. Added/pending migrations or data-changing actions need a database recovery point before startup/deploy; on D1, record a Time Travel bookmark with existing Wrangler access. Use a separate migration command/token only if the site already uses that workflow or the migration requires it. Reuse existing media/key recovery versions when unchanged (docs/cloudflare-backup-restore.md).
4. Deploy the updated worker and assets:
   `npx wrangler deploy`
5. Run `npm run check:live -- --origin <production URL>` (every sitemap page and stylesheet answers 200) against every exposed hostname, then smoke-check changed production routes, assets and required bindings. Verify setup status when launching/changing authentication, and publish/purge or scheduled tasks when this release changes those features. Record unobserved acceptance honestly.
```

### Day-2 Emergency Deployment Rollback (Cloudflare Workers & D1)
Use this prompt when a newly deployed change causes production errors and must be reverted immediately.

```markdown
An emergency occurred on our live Cloudflare Workers deployment: [Describe issue, e.g., "Contact form broken" or "500 error on service pages"]. Revert production immediately.

Please:
1. Roll back the Cloudflare Worker to the previous stable release:
   `npx wrangler rollback`
2. Determine whether the release changed database/media state and whether the previous Worker can use the current database. If code rollback restores service, retain the current data. A database restore overwrites later writes: prepare the exact target, recovery bookmark and reconciliation plan before any separately authorized restore under docs/cloudflare-backup-restore.md. Restore media/keys only when their state also needs recovery.
3. Verify that the production site has returned to stable operation.
4. Report the rollback status and preserve local error logs for post-mortem debugging.
```

### Day-2 Pulling Production Content to Local Development
Use this prompt when you need to sync your local development environment with fresh content, media, or schema created by editors in production.

```markdown
We need to sync our local development environment with latest production content and media before developing new features.

Please:
1. For a Cloudflare Workers site, export production D1 and load an isolated local dev copy with media and active plugin bundles:
   `npm run db:export-d1`
   `npm run db:local-copy -- --from <export.sql> --to .emdash/local-copy --origin <production-url>`
   (Or export a `.emdash` site package and import it into an empty local target via `npx emdash site export` + `npx emdash site import --analyze` then `--plan <digest> --confirm`.)
2. If only D1 schema/row inspection is needed without media, pull a read-only D1 snapshot:
   `npm run db:pull-remote -- --config wrangler.jsonc --env production --account <account-id> --database <database-uuid> --out .emdash/backups/d1-inspection-001`
3. Start the printed `npm run dev` command (or local server) and confirm that local routes display the latest production content.
```

### Bounded CMS Sections & Post-Handover Governance
Use this prompt when wiring editor-assembled landing pages with token-bound sections and post-handover locks on an EmDash site ([site section kit](site-section-kit.md), [editor experience](editor-experience.md)).

```markdown
Read docs/site-section-kit.md and docs/editor-experience.md.
Wire only the [2 to 6 section archetypes needed by this site] using `SectionBlock.astro` and `src/lib/section-blocks.ts`, verify seed-to-CSS `[data-ground]` parity with `npm run design:tokens`, enable `SECTION_MAP` (`SectionMapPanel`) in `src/plugins/editor-ui/`, and configure `src/plugins/handover-policy/` (plus role-gated `site-handover-policy:locked-text` / `locked-choice` / `read-only` widgets via `cms:admin-metadata`) to lock structural fields (`slug`, `ground`, `spacing`) across save, publish, schedule, and revision restores, protect key pages/blocks from deletion, and enforce draft-only publishing and scheduling across `draftOnlySources` (`mcp`) and `draftOnlyActors` (`CONTRIBUTOR` primary tokens or elevated automation accounts). Rehearse editor permissions on a disposable database and report verification results.
```

### Agency Pattern Packs (`patterns:sync`)
Use this prompt to install, update, or detach reusable token-bound components from an agency pattern pack ([pattern packs](pattern-packs.md)).

```markdown
Read docs/pattern-packs.md and run `npm run patterns:sync` against [pack path, e.g. ../agency-pattern-pack]:
1. List or plan available patterns (`--list` / `--plan`), checking `requiredTokens` against `src/styles/global.css`.
2. Preview, then `--apply` the requested `--add <slug>` (in `synced` or `detached` mode), `--update`, or `--detach <slug>` for client offboarding.
3. Preserve locally edited files, verify token contrast and `npm run verify`, and report the resulting `baseline-patterns.json` state.
```

### Non-WordPress Site Migration (`site-migration`)
Use this prompt when migrating from Webflow, Framer, Squarespace, Wix, Carrd, a static export, a headless CMS/API, or a public URL into any Baseline profile ([`site-migration`](../.agents/skills/site-migration/SKILL.md)).

```markdown
Read AGENTS.md and follow `.agents/skills/site-migration/SKILL.md` on the Standard track.
Source URL or export: [source URL / repo / export path]
Target profile: [emdash / static / static-sveltia]
Account for every route, entry, asset, form, locale, redirect, and provider file; define rendered guardrails and verify the migrated build with `npm run migration:guardrails` and `npm run migration:verify`. Report the per-dimension migration summary and any unresolved items.
```

---

<a id="10-design-iteration-html-or-astro"></a>

## 10. Design Iteration: Browser Review and Astro Rollout

For a new site, overhaul, or live day-2 review, serve HTML/browser concepts (`task` and `editorial` tiers) and live local Astro routes with `npm run design:review` (**Studio Shell v3**: `Dual` `1440px`/`390px` preview, `Site` bird's-eye overview, `Explore | Harden` posture with nearest-token `Snap` hints, `Notes | Harness | Remix | Layers` rail with **Settle & Carry Across**, **Round Time Machine** wipe curtain, **Blind `A/B/C` 3-up Remix**, 15-type ground-aware `+ Add section`, top-bar `Tune` drawer with **4-up Taste Compass**, WCAG contrast, and `--motion-*` sliders, **Focal-Point & Real-Pixel Contrast Inspector**, **0%–100% Motion Scrubber**, live silent-defect `Checks`, reversible CMS stress-test presets, `DOUBT -> PERSON` calls, human-gated learnings, live `Agent ready` fast inner-loop, and zero-setup **Client Review Mode**; see [Design Canvas](design-canvas.md)). Use `site-art-direction/references/design-iteration.md` for side-by-side review and settling one section at a time. See [Art Direction Workflow](art-direction-workflow.md).

### Opening the Design Canvas on an Existing Site (Live Review Loop)

Use this prompt whenever you want to open Studio Shell on a site you already have locally and have your assistant stay on standby to apply pins, copy edits, token adjustments, focal points, and remixes in real time.

```markdown
Open the Baseline Design Canvas on this site and stay ready to handle my review rounds.

Detect the host OS and shell first. In Windows PowerShell, use npm.cmd / npx.cmd and `$env:BASELINE_SOURCE_LOC = '1'`.

1. Start the local Astro dev server with `BASELINE_SOURCE_LOC=1` in the background and confirm the printed loopback URL (do not assume port 4321 if another port was chosen).
2. Start Studio Shell proxying that dev server (`npm run design:review -- serve --proxy <origin> --open`) and share the review URL (`http://127.0.0.1:<port>/__review/shell?path=%2F&dual=1`).
3. Follow the Fast Inner-Loop protocol in `.agents/skills/site-art-direction/references/design-iteration.md`: immediately park on `npm run design:review -- wait --timeout 600` so the top bar shows `Agent ready`.
4. When I hit Send (or Generate now), acknowledge immediately with `ack` and stream short `progress "<step>"` updates, use the deterministic helpers (`apply-copy`, `apply-focal`, `apply-token --scope`) where printed in `design:review -- list`, run fast `check:css` + `lint:templates` between rounds, resolve each note, and return to `wait` until I mark Approve. Save full `verify` / `build` / `audit:ui` for final sign-off.
```

### Sharing a Client Review Mode Link (`--client-share`)

Use this prompt when you want to send a client a clean, localized (`EN | FR`) desktop + mobile preview where they can pin comments, suggest copy edits, and approve or request changes without seeing designer tools or agent internals.

```markdown
Start a shareable Client Review Mode session for this site following docs/design-canvas.md ("Client Review Mode").

- Client language: [en / fr]
- Tunnel mode: [quick trycloudflare.com URL / named Cloudflare Tunnel hostname: <host>]
- Routes to highlight (optional): [/, /about, /contact — or auto-discover]

1. Start the local Astro dev server with `BASELINE_SOURCE_LOC=1` in the background.
2. Start `npm run design:review -- serve --proxy <origin> --client-share` (pass `--client-host <host>` if using a named tunnel), then start `cloudflared tunnel --url http://127.0.0.1:<reviewPort>`.
3. Combine the tunnel's HTTPS hostname with the generated `?token=<...>` query string (append `&lang=fr` if French) and give me the ready-to-send client link without printing the raw secret into any tracked file.
4. Park on `npm run design:review -- wait --timeout 600` (or report when I tell you the client is done). When client feedback arrives (`author: "client"`), list every comment and copy suggestion for my review before applying edits, then use `apply-copy` and source updates for the approved items. Remind me to stop the tunnel when the review closes.
```

### Browser-native concept and Astro iteration, one agent

```markdown
Follow new-site-workflow, site-art-direction (`references/reference-research.md`, `references/design-iteration.md`) and astro-site-design. Keep this work in one agent unless I request a handoff.
Preserve [fixed branding/content/features], and explore [changeable scope] for [representative route].
On `task` and `editorial` tiers, compare two or three structurally distinct native HTML concepts under audit/visual-concepts/ with real copy or labeled drafts at 1440×900 and 390×844, served with `npm run design:review -- serve --dir audit/visual-concepts/<round> --open`; on `Motion Tier: impression`, fold direction comparison directly into two live Astro variants inside the Stage 4.5 Kinetic Sandbox served with `npm run design:review -- serve --proxy <origin> --open` (`astro-site-design/references/impression-motion.md`) so I can pin comments and tune `--motion-*` sliders live. Present the shortlisted references, recommended direction and open choices before broad implementation; after selection, calibrate primitives on /_styleguide, settle one section at a time with `--proxy`, roll out routes with browser checks at 390/768/1440 (plus `audit:motion` on `impression`) and finish [authorized commit/push/deploy targets, or local-only].
```

---

## 11. Maintaining Baseline: Change Notes & Standards Releases

These prompts are for work on Baseline itself ([CONTRIBUTING.md](../CONTRIBUTING.md)). Every change that reaches sites needs a change note in the same pull request (`npm run standards:change -- --slug <name> --bump <major|minor|patch|none> --title "…"`); CI runs `standards:check -- --base` and refuses shipped-file changes without one. Baseline is public: never name client sites, their domains or routes in commits, notes or docs.

### Cutting a Standards Release

```text
Cut Baseline standards release [version] from main.

Follow docs/standards-releases.md step by step. List pending notes with
npm run standards:check -- --list and confirm [version] covers the largest bump.
Certify the candidate commit (`docs/standards-releases.md#certification-sequence`) and record the
evidence; update standards/manifest.json by hand for what certification
decides, leaving standardsVersion to the script. Run npm run standards:release
with --dry-run, then for real with --source-commit <certified SHA> and a short
--title, and write the release summary, evidence and known gaps around the
generated section of standards/releases/[version].md.

Run npm run verify, commit, tag standards-v[version], and push the commit and
the tag. Then publish the GitHub release from the tag (gh release create
--verify-tag --latest) with the release notes as its body and relative links
rewritten to the tag. The release is finished only when gh release list shows
it as Latest. Report the tag, the release URL and the certified commit.
```
