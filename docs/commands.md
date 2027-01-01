# Command reference

[Back to Baseline](../README.md) · [Getting started](getting-started.md)

Run npm commands from the project that owns the work. This reference distinguishes the root EmDash foundation from generated static projects. Read the installed package.json: an unavailable CMS command is not a reason to add CMS dependencies to a static site. In Windows PowerShell, use npm.cmd and npx.cmd.

## Everyday work

| Command | Scope | Purpose |
| --- | --- | --- |
| `npm run dev` | All profiles | Start Astro and print local development destinations |
| `npm run verify` | All profiles | Run the installed profile's complete verification suite |
| `npm run build` | All profiles | Build production output for the configured runtime |
| `npm run preview` | All profiles | Serve the built output locally; run `check:quality` and `audit:ui` against it, never against the dev server |
| `npm run verify:commit` | Root EmDash | Fast pre-commit static gate: staged-file syntax/template lint plus parallel docs, skills, standards, CSS, art-direction, i18n-facts and token checks |
| `npm run verify:fast` | Root EmDash | Lint, CSS/art-direction/token checks and the unit test tier |
| `npm run verify:site` | EmDash client sites | Downstream site checks (lint scripts/templates, CSS/art-direction, `check:i18n-facts`, `design:tokens`, typecheck) without Baseline maintainer tests |
| `npm run design:tokens` | All profiles | Audit colors (WCAG 2.1, OKLab lightness-only contrast fix suggestions, APCA `Lc` readout, dark elevation monotonicity, WCAG 1.4.11 control borders, `--dark-first` polarity synthesis), typography, fonts, fluid values, `[data-ground]` contrast (including `--ground-action` / `--ground-on-action` `on-action-on-action`) with seed-to-CSS parity, curated `[data-palette]` WCAG presets, and applicable editing bindings |
| `npm run design:artifact-check` | All profiles, when installed | Opt-in source preflight for current HTML concepts/exports ([artifact lint](artifact-lint.md)) |
| `npm run search:index` | All profiles, when search is configured | Optional post-build Pagefind index of public HTML; needs an exact `pagefind` devDependency ([site search](search.md)) |
| `npm run test:design` | All profiles | Run the installed design-contract tests |
| `npm run typecheck` | All profiles | Astro/TypeScript diagnostics and applicable schema preflight |
| `npm test` | All profiles | Run the installed test suite |

In the root, full verify includes lint, CSS/art-direction/token checks, the core test suite (`unit` and `rehearsal`) and typecheck. Heavy database, D1, migration, importer and downstream site-audit harnesses live in the separate `ops` tier (`npm run test:ops`, or `npm run test:all` for all three tiers; CI runs `ops` in parallel). `test:unit`, `test:rehearsal` and `test:ops` select tiers independently. [CONTRIBUTING.md](../CONTRIBUTING.md) covers test classification, CI budgets and maintainer acceptance.

Use `npm run design:tokens -- --init-client --lane <lane>` to initialize a real client site. The Art Direction Record it writes holds the lane's defaults under a marker comment; `check:art-direction --require-*` fails until the record is the site's own and the comment is deleted. It also applies the strict theme: Tailwind's default colour, type-size, radius and shadow namespaces are cleared at the top of `@theme` so only the site's tokens compile. An existing site adopts it on its own with `npm run design:tokens -- --strict-theme --write`, after `npm run check:css -- --guardrails` shows it uses none of those defaults. Read [art direction](art-direction-workflow.md) and the [design framework](design-framework.md) before writing/calibrating tokens.

`design:tokens -- --json` includes `fontLoading.preflight` with bounded local reference/case/format checks, role mappings and unresolved-source advice. See [font preflight](font-preflight.md); static source validation does not replace actual rendered-font readback. For a scoped design change, omit `--write` to preview the candidate, then review the exact CSS change and apply the same arguments. The installed `site-art-direction/references/token-handoff.md` describes this handoff without a new importer.

## Before handoff

For the root EmDash foundation:

```sh
npm run doctor
npm run verify
npm run build
npm run audit:html
npm run check:dev-tools
```

audit:html checks emitted HTML and, where needed, captures linked public SSR responses from the local production CMS. Missing published content or broken navigation fails the audit. See [HTML integrity](html-integrity.md) for capture limits and snapshot inspection. `npm run setup:hooks` installs the supplemental local doctor/verify:commit pre-commit hook.

For generated static and static-sveltia projects:

```sh
npm run verify
npm run build
npm run check:dev-tools
```

check:dev-tools confirms that development styleguide/fixture markers are absent from production output. Follow the generated site's README for its exact loop. Deploy only verified production output; dist-fixtures/ is not deployable.

Review public routes, narrow reflow, keyboard focus, images and relevant editing journeys in a browser. EmDash editing changes need actual typing/save/reload checks. Sveltia handoff needs real authentication, upload, save, rebuild and sign-out. Neither a green check nor a generated calibration record proves those observations.

## Discovery and diagnostics

| Command | Scope | Purpose |
| --- | --- | --- |
| `npm run doctor` | Root EmDash | Dependency-free Node/SQLite, shell and workspace preflight; warns about files Baseline has retired |
| `npm run baseline:inspect -- --json` | All profiles | Discover installed commands, entry points and declared core props; `--tree [subpath] [--depth N]` runs a bounded directory walk |
| `npm run baseline:inspect -- --structure --json` | All profiles, when installed | Inspect bounded source relationships and repeated-render observations; runtime behavior remains unverified |
| `npm run baseline:index` | All profiles, when installed | Write a machine-generated structural Markdown index (`audit/project-index.md` by default; pass `-- --markdown` for stdout, `-- --write-index <path>` for a custom relative path, or `-- --check [path]` to verify it is up to date) |
| `npm run code:map` | Root EmDash tooling | Read-only AST index for JS/MJS/TS modules (`scripts/`, `src/lib/`): summary table, `--file <path>`, `--symbol <name>` callers and `--slice <path> <symbol>`, all hard-capped at 16,000 chars for text and JSON |
| `npm run audit:page -- --url <loopback-public-url> --out <fresh-report-directory>` | All profiles, opt-in local | Record controlled public-page loading/resource and rendered-font evidence ([scope](page-performance.md)) |
| `npm run check:docs` | Root EmDash | Check documentation Markdown for unwrapped paragraphs, verify relative links and `#anchors` in `docs/`, the root documents and maintained skills resolve, and enforce the `AGENTS.md` single-file byte budget (warn >16 KB, fail >20 KB); part of `lint` |
| `npm run check:skills` | Root EmDash | Check the wording of Baseline's own skills and agent instructions: branches left to the agent's judgment ("when possible", "if needed"), capitalised commands, a `SKILL.md` over 500 lines or without a third-person description. Findings older than the check are recorded in `audit/skill-wording-debt.json`; see [skill writing](skill-writing.md); part of `lint` |
| `npm run check:dev-tools` | All profiles | Check production development-tool isolation |
| `npm run build:analyze` | Root EmDash | Build and inspect client JavaScript ownership |
| `npm run start:local` | Root EmDash | Run the built Node artifact using the local .env |
| `npm run audit:site -- --root ../my-site` | Root EmDash tooling | Diagnose an older npm- or pnpm-based downstream repository without changing it |
| `npm run audit:modern-web -- [path]` | Root EmDash tooling, opt-in | Advisory scan for legacy web patterns using a pinned `modern-web-guidance`, with telemetry off; needs network on first run, never a gate. Review findings against `astro-site-design/references/native-platform.md` |

Doctor accepts `-- --json`; use `npm --silent run doctor -- --json` for JSON-only output, or `node scripts/doctor.mjs --json` if npm itself cannot start. It bounds its probes and may report unavailable observations rather than a failure. NO_COLOR disables colored output. Inspection is optional, source-derived discovery with [declared pilot limits](project-inspection.md). See also [client bundle maintenance](client-bundles.md) and [downstream audits](site-standards-audit.md).

## WordPress source capture and conversion

`npm run migration:wordpress -- --help` is available on all new profiles. Use `probe` or `capture` for the first-party WordPress exporter/WXR source, `assess` for source/field coverage and optional Elementor kit inspection, `plan` for the installed profile's output, and `apply` for a reviewed static plan. `acceptance` generates a reviewed manifest/checklist for the shared `migration:verify` engine. Supply migration credentials privately through the environment. See [dashboard migration](wordpress-migration.md) for output directories, conflict preservation, media handling, native EmDash handoff and existing-site adoption.

## Image preparation commands

| Command | Profiles | Purpose |
| --- | --- | --- |
| `npm run media:prepare -- --source <file-or-directory> --out <ignored-stage>` | All | Prepare stored image copies (plus magic-byte-verified `.mp4` and `.webm` ambient video loops via `--preset preserve --reason`) locally for greenfield builds or day-2 maintenance |
| `npm run media:upload -- --stage <stage> --url <origin> --metadata <file>` | EmDash | Upload eligible prepared files and verify stored bytes/metadata with a destination-bound receipt |

See [media preparation](media-preparation.md) for presets, per-file exceptions, profile-specific staging, editorial metadata and interrupted-upload recovery.

## CMS schema and migrations

These commands belong to the root EmDash tooling, not generated static sites.

| Command | Purpose |
| --- | --- |
| `npm run check:i18n-facts [-- --db <file>] [--report] [--parity]` | EmDash, multilingual | Facts are entered once: fails on each translatable field that holds a fact (by type or name), from the local database; `--parity` runs a read-only check for missing locale variants and stale translations; exceptions with reasons in `audit/i18n-facts-exceptions.json` ([internationalization](internationalization.md#field-definitions-facts-are-entered-once-required)). Part of `verify` and `verify:fast` |
| `npm run check:schema-budget` | Measure physical collection width before build/typecheck (runs automatically via `prebuild` and `pretypecheck` hooks) |
| `npm run db:diff` | Compare offline SQLite/D1 schema parity and column budgets |
| `npm run db:seed:safe -- [--apply] [--no-fill] [--reset <slug>]` | EmDash local/preview seed helper: dry-run by default; creates missing entries, fills only empty fields on live rows, and preserves edits and trashed rows ([database workflow](database-workflow.md)) |
| `npm run migration:check-library -- --help` | Compare supplied native media/folder/link readbacks with reviewed expectations |
| `npm run migration:check-editorial -- --help` | Flag suspicious Portable Text/HTML structure and changed wording without rewriting prose |
| `npm run db:check-backup -- --help` | Check an existing Node snapshot against the configured source and reviewed native inventory; never creates a database |
| `npm run check:hosted-auth -- --help` | Probe reviewed EmDash session/validation guards (through 1.8.0; see [release trust](release-trust.md)) with no credentials before owner setup |
| `npm run media:migrate-wp` | Prepare/import WordPress media and stage media storage operations |
| `npm run rehearse:importer` | Rehearse WordPress importer fidelity against synthetic fixtures |

Read the [database workflow](database-workflow.md), [image delivery](image-delivery.md), [migration acceptance contract](migration-acceptance.md) and [importer fidelity matrix](importer-fidelity-matrix.md) before using their operations. Database/media writes and production migration remain separately scoped tasks. CMS content API/MCP setup and scoped local-token help are documented in [agent configuration](agent-documentation.md).

The backup/authentication checks are EmDash-only opt-in commands; they do not certify content equality, a restore drill or a successful owner login. Read `docs/release-trust.md` in the EmDash foundation for supported inputs and remaining acceptance. Generated static sites omit that CMS-only runbook and these commands.

## Visual regression and maintenance

`npm run test:visual` uses the pinned local renderer and the reviewed image references for the system it runs on (Windows, macOS or Linux). Follow [visual regression](visual-regression.md); screenshot comparisons do not run in automated CI or production builds. `npm run check:cache` is the explicit local production cache/build rehearsal for the Node foundation; it refuses CI/GitHub Actions and does not certify Workers cache. When a shell exports `CI=true`, unset it for that local run rather than weakening the guard.

Root `npm run check:ci-fast` measures the fast checks plus a normal build/release gate, enforces the 60-second budget and writes .emdash/checks/ci-fast.{json,log}. It includes the documentation format check, and when a step fails it prints the end of that step's output and names the steps that did not run. `npm run test:profiles` independently installs/verifies/builds/HTTP-checks both generated static profiles. These are maintainer tools rather than generated-site delivery prerequisites.

For dependency proposals, `npm run check:upstream` reviews available framework, adapter, EmDash and Node updates; Renovate opens pull requests for the pinned ones, and runs `node scripts/dependency-note.mjs` to write each change note. Source updates for static sites use `sync:baseline` with an immutable reference. Skill updates are deliberate staged operations, not routine new-clone setup. Follow [reviewed upstream maintenance](automated-upstream-updates.md), [Baseline updates](baseline-updates.md) and [skill synchronization](skill-synchronization.md).

## Further commands

Commands that the workflow and skills name but the sections above do not. Scope says where a command exists: "Root tooling" runs from a Baseline checkout, usually against another site or origin, and does not ship in generated sites. A site generated before a command was added needs the reviewed adoption in [Baseline updates](baseline-updates.md) before it has it.

### Design and review

| Command | Scope | Purpose |
| --- | --- | --- |
| `npm run check:art-direction` | All profiles | Art-direction gate: validates `AGENTS.md` record against changed visual source (`--require-record`, `--require-references`, `--require-comparison`) ([art direction](art-direction-workflow.md)) |
| `npm run design:prompt-check -- <file>` | All profiles | Preflight an external design prompt before it informs a concept |
| `npm run design:watch -- --dir <folder>` | All profiles | Open changed top-level concept HTML files; a file opener, not a live-reload server |
| `npm run design:review -- serve --dir <folder> \| --proxy <url> [--mode explore\|harden\|client] [--client-share] [--client-token <secret>] [--client-host <host>] [--routes <list>] [--compare-url <url>] [--strict-port] [--open]` | All profiles | Studio Shell v3 browser review server for HTML concepts and live Astro/Worker routes: `Dual` `1440px`/`390px` side-by-side preview, `Site` bird's-eye overview (merging imported audit error/warning counts onto route cards), **Taste Compass** (4-up live direction explorer), **Settle & Carry Across** visual DNA cards, **Round Time Machine** before/after wipe curtain, **Blind `A/B/C` 3-up Remixing** with auto-dealt `design:layout` grammars and variant quality warnings (neutral count in Blind mode), **Focal-Point & Real-Pixel Contrast Inspector**, **0%–100% Motion Scrubber** with slow-motion, live `baseline:shader-redraw` sync, `pathSpec` stops, and 5-frame filmstrips, live silent-defect `Checks` (`clipped-text`, `stuck-invisible`, `squeezed-column`, `upscaled-image`, `unready-canvas`) plus imported P0 findings with `Jump` / `Pin` / `Pin route note`, reversible CMS stress-test presets, `Explore | Harden` posture with nearest-token `Snap` hints, `Notes | Harness | Remix | Layers` rail (`Heading & Claim Spine` + `DOUBT -> PERSON` in `Harness`, 15-type ground-aware `+ Add section`, human-gated learnings, EmDash-only `"Editable as CMS block"` toggle), top-bar `Tune` drawer (auto-discovered `--shader-*` sliders and `rig` / `wipe` preset switcher for `ShaderSurface`), live `Agent ready` heartbeat + fast-path CLI helpers (`progress`, `apply-copy`, `apply-focal`, `apply-token --scope`, `import-findings`, `snapshot --clip <out>`), and zero-setup **Client Review Mode** (`?mode=client` / `--client-share`, `EN | FR`, read-only Cloudflare Tunnel isolation) ([design canvas](design-canvas.md)) |
| `npm run check:quality -- --base <origin> --sitemap` | All profiles, against a built site; needs local Chromium | Enforce `page-budget.json` weight (resolving `260 KB` decoded script budgets on `Motion Tier: impression`, or `300 KB` with `ogl`, plus `firstScreenKB`/`scrolledKB` attribution), `blank-screen` and `first-viewport-hidden` (`2200ms` `html.motion-prep` opening settle window and Lenis scroll sync), CLS, JSON-LD, meta, SERP pixel widths (`title-pixels`, `description-pixels`), `title-suffix`, `canonical-preview-host`, `runtime-glitch`, `empty-control`, `empty-heading`, `heading-skip`, CSP, copy/telling (`copyAllow`, `--copy-outline`, `--only copy-outline`), numeric/absolute claim checks (`--strict-claims`, `advisories[]`, excluding enumerated `#1` item labels), axe WCAG, share-image, launch-readiness and editorial heading/alt checks (`--only pre-consent` with `--allow-origin` / `--allow-cookie`, `--init`; reports `notChecked`; [editor handoff](editor-handoff.md#keep-editors-content-accessible-after-launch)) |
| `npm run audit:ui -- --base <origin> --routes <list>` | All profiles, against any origin; needs local Chromium | Rendered UI audit across breakpoints (`--widths auto`) plus `--sweep` (continuous width overflow sweep), `--reduced-motion` (animations still running under reduced motion), `--noscript` (blank or overflowing pages with JavaScript off), and P0 `blank-screen` checks (`--no-blank-check` to opt out): overflow, self-clipped non-ellipsis controls/headings, enlarged phone text (exempting container-fitted `.display-fit` / `cqi` wordmarks `>= 48px` from inline pixel multiplication at `text:1.5` and `text:2`), contrast (recording un-scrimmed `<canvas>` and positioned `<img>` stages under `media` skips while checking opaque scrims), hover states, clipped/cropped images, empty bands, dead arbitrary classes, nav weight mismatch, misaligned flex controls, and collapsed or `opacity: 0; pointer-events: none` stacked-panel focus leaks; prints and writes an explicit `notChecked` list |
| `npm run audit:composition -- --base <origin> --routes <list>` | All profiles, against any origin; needs local Chromium | Inspect served pages against the Art Direction Record (bare page, missing world motion/grid/header/impression mechanics, `[data-z-sandwich]` `>= 72px` word integrity, `spec-ledger-overload` restraint, soft photos, stranded punctuation, viewport density summary, reference comparison via `--references` with `STUDIO_LEVEL` retired on `impression`, and exported `structuralDivergence()` cross-site comparison metrics) |
| `npm run audit:motion -- --base <origin> --routes <list>` | All profiles, against any origin; needs local Chromium | Deterministic motion glitch audit using real wheel scroll profiles, a full-page geometry sweep, and a reduced-motion pass (`blank-screen` unless `--no-blank-check` is passed, `hero-fouc-flash`, `tween-conflict-snap`, `sticky-dead-zone`, `continuous-text-overlap`, `blank-stage-hole`, `pinned-stage-clip`, `interactive-filter-stuck`, `smooth-scroll-conflict`, `transform-percent-double-offset`, `dynamic-soft-photo`, `reduced-motion-stuck`, `sticky-header-slice`, `asymmetric-column-void` rejecting root `data-audit-void-ok`, `gpu-surface-budget`, `frame-pacing-jank`, `z-sandwich-word-bisection`, `single-beat-pin`; `--widths`, `--no-laptop`, `--max-raf-p95`, `--json`, `--out`) |
| `npm run design:sheet -- --images <page.png>,<reference.png>[,…] --out <sheet.jpg>` | All profiles; needs Sharp | Side-by-side comparison sheet (`--screens`, `--labels`) for Stage 5 comparison |
| `npm run design:look -- --base <origin> --routes <routes>` / `--check` | All profiles; needs Playwright and Sharp | Cut pages into screen-height sheets under `audit/look/` with a `look.md` review sheet; `--check` passes once every screen and scorecard item is answered |
| `npm run setup:impression -- --target <dir> [--no-lenis] [--transitions] [--transition curtain] [--webgl] [--css-scene] [--interlude-src <dir>] [--force] [--apply] [--json]` | All profiles | Dry-run-first scaffold for `Motion Tier: impression`: writes `src/lib/motion.ts` (`gsap@3.15.1` with `lagSmoothing(0)`, post-registrar reduced-motion tween/ScrollTrigger settling, and `MotionKit` helpers including `scrollState`, `pointerTo`, `magnetic`, `cursorFollower`, `curtainStack`, `apertureExpand`, `groundShift`, `zSandwich`, `stageBeats`, live `--motion-*` Tune hooks, and `isIncomingMorph`), `MotionHead.astro` (`2200ms` morph-aware FOUC gate), `SmoothScroll.astro` (ticker-coupled `lenis@1.3.28` enabled by default; `--no-lenis` opt-out), and `page-budget.json` (`scriptKB: 260`, or `300` when `--webgl` adds `ogl@1.0.11`); `--transitions` scaffolds a self-contained GSAP `PageCurtain.astro` over `<ClientRouter />` without external clones, `--interlude-src` scaffolds patched Interlude files, and `--css-scene` writes CSS-only `PinnedScene.astro` (with inactive-plate `visibility: hidden`, `--header-height` clearance, release-phase stage-title fade, and `#emdash-toolbar` visual-editor fallback) |
| `npm run serve:static -- --dir <folder> [--port 4400]` | All profiles | Local static server for concept HTML or built `dist/` during captures and composition checks |
| `npm run design:icons -- search <word> [--sets <set>]` / `get <set:name>[,…] --out <folder>` | All profiles; needs network | Search and import open-licence SVG icons from Iconify, recording attributions in `CREDITS.md` |
| `npm run design:world -- search "<thing1>; <thing2>" [--source commons\|met\|cma\|vam\|nasa\|all] [--no-sheet]` / `get <A3,B5\|id>[,…]` / `palette <folder>` / `faces <kind> --text "<line>"` / `layers <page address>` / `digest <url\|path>` / `grid <image>` / `crop <image>` / `pick <image>` | All profiles; network / Sharp / Chromium per subcommand | Gather site world materials and measure references: batched multi-query open-archive search writing numbered contact sheets by default (`search`/`get` resolving lettered tile refs via `search-index.json`; V&A stays look-only), image color extraction (`palette`), open typeface specimens (`faces`), rendered layer inspection (`layers`), page style digests with 2× hover pairs and used-versus-unused `@keyframes` (`digest`), and Sharp pixel helpers (`grid`/`crop`/`pick`) |
| `npm run design:layout -- [--kind <kind>] [--media <media>] [--tier <tier>] [--sections <list>] [--avoid <ids>] [--seed N]` | All profiles; no browser | Emit paired desktop and phone CSS `grid-template-areas` opening blueprints and a non-repeating middle/closing section sequence using abstract slots (`T/C/N/W/S/D/A/L`), auto-detecting `Motion Tier` from `AGENTS.md` to deal borderless showcase openings and `stage`/`diptych`/`index`/`curtain` cadences on `impression` |
| `npm run design:craft -- <sign\|gradient\|ink\|layout\|aperture\|iso> [options]` | All profiles; pure Node for `sign`/`gradient`/`iso`, offline Playwright for `ink`/`layout`/`aperture` (optional lazy local ONNX or `GEMINI_API_KEY` segmentation for `aperture`, Sharp optional for cutout refinement) | Offline procedural craft generators: four-cut geometric SVG wordmarks (`sign`), anti-banding sculptural PNG gradients with safe text area contrast (`gradient`), two-ink halftone overprint separations (`ink`), photo-plus-copy placement studies protecting `--keep` boxes (`layout`), studio and real-room subject cutouts (`--mode light\|dark\|studio\|bottle\|room`, `--backend auto\|onnx\|gemini\|flood`, `--subject`, `--install-onnx`, `--strict-backend`) with rim defringing, ring-contrast hole detection, optional contact-shadow alpha conversion (`--contact-shadow`, `--shadow-spill`), optical-size normalization (`--optical-size`, `--pad`), `--edge-fade [px]` soft vignette/alpha feathering, `--pair <dirOrPng>` paired reference comparison sheets, `haloScore` reporting, dark/grey/white `cutout.check.png` QA strip, and bottle turns (`aperture`), and declarative 2:1 isometric SVG spot illustrations with de Casteljau turn splitting, occlusion masking, deterministic SHA-256 IDs, reduced-motion-safe plotting animation (`--static` to omit), and light/dark review sheets (`--sheet`) (`iso`) |
| `npm run icons -- [--source public/favicon.svg] [--background "#ffffff"]` | All profiles | Writes the app icons into `public/`: a 180px `apple-touch-icon.png` and a maskable 512px icon on the ground colour, and transparent 192px and 512px icons for `/site.webmanifest`. Rerun after changing the favicon |
| `npm run parity:html -- capture --base <origin> --sitemap --out <dir>` then `-- compare <before> <after>` | All profiles, against any origin; no browser | Rendered-HTML parity for changes that should not alter markup: normalizes build noise (hashed asset names, scoped-style and island ids, nonces, integrity and CSP hashes), captures each route twice to flag unstable ones, and prints a diff per changed route; exit 2 on differences |
| `npm run capture:routes -- --base <origin> --routes <list> --out <dir>` | All profiles, against any origin; needs a local Chromium | Before/after full-page and viewport captures, optionally with a concept CSS overlay. For reference research, `--decline-consent` answers a cookie banner with its reject button; a bot wall or a page that does not load is reported as SKIPPED and the run goes on  `--wait <ms>` lets a preloader or intro settle before the capture. `--route-timeout <s>` (default 180) skips a route that never settles instead of hanging the run. `--record-requests` writes unique loaded asset hosts and URLs by resource type (`image`, `font`, `media`, `script`, `stylesheet`) per route to seed or check `forbidden-host` rules. Captures use reduced motion and finish every animation; `--motion` captures with full motion and adds a `load` frame, the first screen as it paints. Opt-in `--mobile-emulation` enables `isMobile`/`hasTouch` at 2× DPR on phone widths (`< 500px`) and `--dpr <1..4>` overrides device scale factor explicitly; default 1× captures stay unchanged. |
| `node scripts/annotate-shot.mjs <in.png> --out <out.png> --box x1,y1,x2,y2[,label] \| --boxes <file.json>` | All profiles; needs Sharp | Draw numbered, edge-aware bounding-box callouts onto a captured PNG screenshot without modifying the input |
| `npm run record:motion -- --base <origin> --route <path> [--path <spec>] (--out <clip.gif\|webm\|mp4> \| --filmstrip <strip.png>)` | All profiles; needs local Chromium (`ffmpeg` optional for GIF/MP4) | Record a real route, `--wheel` scroll sweep, or `--path <spec>` scroll/time keyframes with headless Chromium to GIF, WebM, or H.264 MP4 (`--out`, default 12 fps GIF / 30 fps MP4, atomic `.part` writes, optional `ffprobe` timing verification) and/or composite an annotated PNG filmstrip contact sheet (`--filmstrip`, `--filmstrip-frames 2..24`, works without `ffmpeg`) |
| `npm run review:capture-sections -- --base <origin> --routes <list> --out <dir>` / `--compare <beforeDir> <afterDir> --out <file.html>` / `--serve [<file.html>]` | Root maintainer tooling | Capture cropped component and section screenshots (`1440`, `390`, hiding `astro-dev-toolbar`, rehydrating in-view LRU `<ShaderSurface>` contexts per crop, and flagging `.bleed` descendant overflow, self-clipped `<button>`/`<summary>` controls, wrapped headers, and `overlay-occlusion`) into `manifest.json` and `summary.md`; generate an interactive Before / After HTML comparison page (`--compare`, `--comments`, `--title`) with Side-by-side, Flip, and Diff overlay modes, `Changed only` default filter, `% pixels shifted` badges, `What changed` callouts, lightbox, and comments; and serve it over loopback HTTP (`--serve`, `--port`, `--strict-port`) |
| `npm run cms:admin-metadata -- --base <origin> --plan <file>` | Root EmDash | Print, then with `--apply` write and read back, reviewed admin metadata: field widgets, labels, added select options, list columns, quick create ([editor experience](editor-experience.md)) |
| `npm run audit:cms-roundtrip` | Root tooling, disposable EmDash copy only | Check edit targets, save, publish and public reload without touching real content (supports `@head:title`, `@head:description`, `@head:og:title` target suffixes) |
| `npm run fixtures:build` / `fixtures:serve` | All profiles | Build and serve isolated styleguide fixtures ([styleguide fixtures](styleguide-fixtures.md)); never deploy the output |
| `npm run test:visual:update` / `test:visual:sensitivity` / `test:visual:functional` | Root EmDash, local (Windows, macOS, Linux) | Update reviewed screenshots explicitly, prove the comparison detects a change, and run functional browser checks ([visual regression](visual-regression.md)) |
| `npm run check:visual-cleanup` | Root EmDash | Confirm the visual harness left no owned processes or temporary state behind |
| `npm run check:visual-references` | Root EmDash | Verify visual regression reference hashes against the visual manifest and report unrenewed visual changes (`--notice-base <ref>`) |

### Checks and build helpers

| Command | Scope | Purpose |
| --- | --- | --- |
| `npm run lint:scripts` / `lint:templates` / `check:css` | All profiles | Script syntax, Astro accessibility lint, CSS layer/spacing contracts and token guardrails (`--guardrails`, `--strict-guardrails`; part of `verify`) |
| `npm run check:pr` / `check:contracts` | All profiles | Read-only head-SHA merge-readiness audit (`--base`, `--no-gh`, `--json`) and `audit/contracts/*.md` Agreement-to-Proof validator |
| `npm run check:release-artifact` | All profiles | Confirm the build output matches the configured profile; also runs automatically after `build` (`postbuild`) and before `start` (`prestart`, `prestart:local`) |
| `npm run build:timings` | All profiles | Build with Astro timing output |
| `npm run check:native-images` | Root EmDash, Node with local media | Disposable fixture check of responsive image output, including media uploaded after the build; needs port 4332 |
| `npm run check:cache` | Root EmDash | Local memory-cache rehearsal of the cache contracts; does not certify Workers Cache |
| `npm run check:production-setup` | Root EmDash | Read the deployed setup status; passes only on the actual JSON `needsSetup: false` |
| `npm run check:live -- --origin <url> [--strict-seo] [--links] [--max-pages <n>] [--timing] [--expect-text <text>] [--expect-header <name:value>]` | Root EmDash tooling (against any deployed site) | Read-only GET check over deployed sitemap/stylesheets, canonical/hreflang/robots SEO checks (`--strict-seo`), internal redirect/depth/orphan/sitemap-missing link graph (`--links`), post-deploy expectations (`--expect-text`, `--expect-header`), explicit `notChecked` reporting, and response timing (`--timing`; run locally, not in CI) |
| `npm run db:local-copy -- --from <export.sql> --to <dir> --origin <url>` | EmDash, Workers | Production content on the local dev server: load a `db:export-d1` copy into a separate SQLite file with every media file and the active plugin bundles, and print the `npm run dev` command that serves it; `./data.db` is not touched ([Cloudflare recovery](cloudflare-backup-restore.md#production-content-on-the-local-dev-server)) |
| `npm run db:rehearse` | EmDash, Workers | Load a `db:export-d1` copy into a fresh local D1 with the active plugin bundles, print the exact `wrangler dev` command, then `--compare` row counts after the first request; see [Cloudflare recovery](cloudflare-backup-restore.md#portable-copy-and-a-local-upgrade-rehearsal) |
| `npm run check:emdash-current` | Root EmDash, opt-in local | Built integration rehearsal of the installed EmDash version on a disposable project |
| `npm run check:docs-mcp [-- --out <path> [--overwrite]]` | Root EmDash | Read-only transport check of the configured documentation MCP servers; prints the results as JSON and writes no file. `--out` saves them to a new file (use a new dated `audit/` folder for a receipt); an existing file under `audit/` is refused unless `--overwrite` is also given, so a run never rewrites an earlier receipt |
| `npm run assets:retain` | Root EmDash, Workers | Merge previous build assets into the new adapter output so cached pages keep loading their files |
| `npm run test:site-audit` | Root EmDash | Run the site-standards audit tests |

### Site audits and updates

| Command | Scope | Purpose |
| --- | --- | --- |
| `npm run audit:modernize -- --recipe <id>` | Root EmDash tooling | Plan, apply or roll back one bounded modernization recipe on an older site ([site standards audit](site-standards-audit.md)) |
| `npm run update:plan` | Root tooling | Classify upstream changes for a reviewed existing-site update, and report retired files the site still has ([Baseline updates](baseline-updates.md)) |
| `npm run audit:baseline` | Root EmDash tooling | Read-only inventory of a project's package and lockfile state; observations, not certification |
| `npm run update:all` | Root EmDash | Collect upstream updates and run the staged skill synchronization ([automated upstream updates](automated-upstream-updates.md)) |
| `npm run sync:emdash-skills` / `sync:site-skills` / `sync:upstream-skills` | Root EmDash | Stage reviewed skill snapshots; staging is not permission to overwrite local drift ([skill synchronization](skill-synchronization.md)) |
| `npm run init:profile -- --profile static|static-sveltia --out <new-directory>` | Root | Generate a static project into an empty directory ([platform profiles](platform-profiles.md)) |
| `npm run site:register` | Root EmDash | Record a new or launched site in the private registry, or leave a pending-registration artifact ([site registry](site-registry.md)) |
| `npm run fleet:status -- --config <private fleet.json>` | Root tooling | Read-only table of every site in a private fleet list: Git state, kind, hosting, versions, and each Baseline site against the pinned standards: dependencies, skills and helpers, plus an explicit `Not checked and why` / `notChecked` list ([site registry](site-registry.md#fleet-status)) |
| `npm run fleet:drift -- --config <private fleet.json> --out <private folder>` | Root tooling | What sites changed in Baseline-owned skills and pinned helpers: each file is known (some Baseline version), changed or added. Writes a patch per changed or added file against the site's adopted release, and a `DRIFT.md` summary, to a folder outside Baseline and the sites. Never opens a pull request: patches carry site content |
| `npm run sync:baseline -- --ref <sha>`, then `-- --apply <sha>` | Generated static profiles | Stage, review and apply a bounded update of installed shared files from an immutable Baseline commit; never adds new paths, scripts or packages ([Baseline updates](baseline-updates.md#bounded-synchronization-for-generated-static-sites)) |
| `npm run patterns:sync -- --list \| --plan \| --add <slug> \| --update \| --detach <slug> \| --remove <slug>` | All profiles | Manage Git-backed or local agency pattern packs (token-bound Astro components, EmDash `blockType` JSON snippets, styleguide fixtures) with `synced` vs `detached` ownership, dry-run default (`--apply` to write), local-edit protection, and `--json` output ([pattern packs](pattern-packs.md)) |
| `npm run site:files -- --site <path> [--files a,b] [--apply]` | Root tooling | Compare and update Baseline-owned code against this checkout (`current`, `behind`, `edited`, `missing`, `blocked`); `--apply` replaces `behind` files (saving backups under `.baseline/backups/`) and writes `edited` incoming files to `.baseline/incoming/` ([Baseline updates](baseline-updates.md#taking-a-standards-release)) |
| `npm run standards:change -- --slug <name>` | Root tooling | Write a change note for a change sites receive ([standards releases](standards-releases.md)) |
| `npm run standards:check` | Root tooling | Validate change notes; with `--base <ref>`, require one when shipped files changed; `--list` shows pending notes |
| `npm run standards:release -- --version <x.y.z> --source-commit <sha>` | Root tooling | Turn the notes into release notes, pin the distribution and the release digest; the release is finished only once it is tagged and published as a GitHub release ([standards releases](standards-releases.md#cutting-a-release)) |
| `npm run mcp:token` | Root EmDash | Create a personal access token for the site MCP endpoint |
| `npm run workflow:replay` | Root maintainer | Replay a recorded workflow brief against a disposable project ([workflow replay](workflow-replay.md)) |

### Data, media and rehearsals

These commands read the site's Wrangler configuration and run Wrangler. On a project with `cloudflare.config.ts` (the Cloudflare CLI, `cf`) they stop rather than read a Wrangler file `cf` ignores; see [Cloudflare CLI and Wrangler](cloudflare-cli.md).

| Command | Scope | Purpose |
| --- | --- | --- |
| `npm run db:export-seed` | Root EmDash | Export the local content model and content as a seed for new installs; not a migration ([database workflow](database-workflow.md)) |
| `npm run db:export-d1` / `db:pull-remote` | Root EmDash, Workers | Verified SQL copy of a D1 database, including FTS5 search tables, for rehearsal and comparison ([Cloudflare recovery](cloudflare-backup-restore.md#portable-copy-and-a-local-upgrade-rehearsal)); or a snapshot for offline comparison |
| `npm run media:sync-r2` | Root EmDash, Workers | Plan, then explicitly apply, staged media storage keys to R2 ([image delivery](image-delivery.md)) |
| `npm run migration:verify -- --manifest <file>` | All profiles | Migration acceptance: bounded HTTP checks of declared URLs, redirects, metadata and references, with offline replay and inventory reconciliation ([migration acceptance](migration-acceptance.md)) |
| `npm run migration:guardrails -- --guardrails <file> --base-url <origin>` | All profiles | Evaluate cited rendered-DOM migration guardrails (`required-text`, `forbidden-text`, `required-link`, `links-resolve`, `forbidden-host`, `editable-text` on EmDash) against `--base-url` or `--captures` ([migration acceptance](migration-acceptance.md)) |
| `npm run migration:extract-motion -- (--url <url> \| --html <file>)` | All profiles | Extract literal Webflow IX2/IX3, Framer appear/scroll/text animations and module-referenced media/fonts without browser execution |
| `npm run migration:check-locale` | Root EmDash | Check that migrated entries carry the expected native locale metadata and optional `--groups` `translation_group` linkage |
| `npm run rehearse:search` / `rehearse:media` / `audit:pilot` | Root maintainer, local only | Synthetic rehearsals of search, media preparation and the site audit on owned disposable data |
