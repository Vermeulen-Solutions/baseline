# Standards 0.3.0 certification evidence (2026-11-18)

Scope: Node/SQLite/local storage with the pinned Windows Chromium, on the representative starter CMS contracts, as for 0.2.0. The certified source is commit `f87db802d0c2992d618f9ed2f887c91fa0c9634e` (tree `d565e6d38a0f84ab3c2010924dc72de0d056889f`). Machine-readable receipts are in [verification.json](verification.json). Release notes: [standards/releases/0.3.0.md](../../standards/releases/0.3.0.md).

## Version decision

`check:upstream` on 18 November: Astro 7.4.12, EmDash 1.5.0, the official adapters and React are current, so the 0.2.1 runtime carries over unchanged. Deferred: `@cloudflare/workers-types` 5.20261117.1 (daily types), `@typescript-eslint/parser` 8.73.0 (lint tooling, left for the weekly reviewed proposal), and the majors already deferred in 0.2.0 (`@types/node` 26, `parse5` 8, TypeScript 7). A newer EmDash upstream skill commit (`e7608c6`) is left for the weekly reviewed proposal.

What changed is distributed source, tooling and skills: the design-system iteration (tokens, headings, Card and Grid), delivery tools, the editor-experience guide, Impeccable 4.9.2 and the release tooling itself (change notes and distribution pins).

## Clean-checkout rehearsals

A fresh clone of the source commit (with the machine's global `core.autocrlf=true`), `npm ci`, then each check:

| Step | 22.23.4 | 24.22.3 |
| --- | --- | --- |
| `doctor`, `npm ci` | pass | pass |
| `verify` (lint, notes, CSS, art direction, tokens, unit and rehearsal tiers, typecheck) | pass | pass |
| `build`, `check:release-artifact`, `check:schema-budget` | pass | pass |
| `check:dev-tools` | pass | pass |
| `check:ci-fast` | pass, 59 s | pass, 56 s |
| `audit:html` after `npx emdash seed seed/seed.json` | pass | pass |

## Local visual suite (Windows, Node 24.22.3, Playwright 1.65.1, Chromium 1255)

Against the committed reference images (renewed and reviewed with the design-system iteration in `43a16a0`): 112 passed in 7.1 minutes, one run.

## Findings during certification

- The first candidate (`3caf2e0`) failed `verify` in both clean clones. The global `core.autocrlf=true` gave the clones a CRLF `global.css`, and the resize-text token test matched LF line endings only. Fixed in `77a9ae7`; the whole unit tier then passed in a CRLF clone. Contributors on Windows with that default would have hit the same failure.
- On that first candidate `check:dev-tools` (Node 22) failed on a Google font fetch error and `audit:html` (Node 24) hit its SSR snapshot deadline, both while site builds ran on the same machine. Both passed on the certified commit with nothing else running.

## Not covered

- The Workers/D1/R2 profile stays unverified as a certified profile. The four Workers sites' EmDash 1.5 migrations were rehearsed on local copies and deployed one by one; see each site's maintenance record.
- The editor rehearsal, `check:emdash-current` and the existing-database restore drill were not rerun: the runtime dependencies, database schema and editor code are unchanged since 0.2.0, whose receipts ([2026-11-16](../certification-2026-11-16/README.md)) remain valid.
- The visual suite ran once; `--repeat=3` and the sensitivity run were not repeated.

## Standards 0.4.0 (2026-11-18)

Certified source: commit `64f8827e93ecb5bd1095f60cbf1e193d94f8411b`. Machine record: [verification-0.4.0.json](verification-0.4.0.json). Runtime dependencies (Astro 7.4.12, EmDash 1.5.0, the adapters) and the database schema are unchanged from 0.3.1; deferred updates are development tooling only (TypeScript 7.0.2, type packages, a lint parser) and the upstream EmDash skills refresh.

Clean clones on Windows with `core.autocrlf=true`, Node 22.23.4 and 24.22.3: doctor, `npm ci`, verify, build, release artifact, schema budget, dev tools, ci-fast, seed, seeded build and `audit:html` all pass. The first candidate (`37ae0fd`) failed verify and ci-fast in both clones: four tests matched source with LF line endings. Fixed in `64f8827` (tests normalize what they read); verify (343 s and 374 s) and ci-fast then passed in both clones. The two commits differ only in those four tests and a change note.

Visual suite (Windows, Node 24.22.3, Playwright 1.65.1): 111 passed; the gallery root-typecheck behavior test timed out under load (its child process killed) and passed alone in 15.5 s, as during the 0.4.0 work. Not covered: the Workers/D1/R2 profile (unchanged scope), the editor rehearsal and restore drill (editor and schema unchanged), repeated visual runs.

## Standards 0.8.0 (2026-11-24)

Certified source: commit `2fe1b0e9278f988b508e98f8978c8afc9d5b971e`. Machine record: [verification-0.8.0.json](verification-0.8.0.json). A minor release after 0.7.0 that moves the runtime: EmDash and `@emdash-cms/auth` 1.6.0 (Kumo 2.19.0, one migration that adds `users.last_login_at`), with the design rounds since 0.7.0 (PRs #160–#179). Astro 7.4.12 and the adapters are unchanged. `check:upstream` on 24 November also offered Astro 7.4.13 and `@astrojs/node` 11.1.14; both are deferred to keep this release to the EmDash change.

Clean clones on Windows with `core.autocrlf=true`, Node 22.23.4 and 24.22.3: doctor, `npm ci`, verify, build, release artifact, schema budget, dev tools, seed, seeded build and `audit:html` all pass. The full sequence ran on the first candidate `ce8126f`; verify and build were rerun in the same clones on the release commit `7b05a86` after two fixes found here (below). `check:ci-fast` passed all ten checks on both and exceeded its 60 s local budget (101 s and 95 s).

Because the runtime changed, the EmDash rehearsals that 0.3.0–0.7.0 could reuse were rerun against 1.6.0: `check:emdash-current` (roles, edit locks, revision diff and restore, inline toolbar links), forms with 0.2.14, metadata, importer, cache, dev tools, infrastructure and the generated profiles. Existing-database upgrade: a starter database in the 1.5.0 state was backed up and migrated in place by the first 1.6.0 run (`098_user_last_login` applied, row counts unchanged apart from the 404 log and the migration record).

Visual suite (Windows, Node 24.22.3, Playwright 1.65.1): 129 passed and no reference image differed; the sensitivity self-test timed out under load and passed alone, as in 0.4.0–0.7.0.

Found during certification and fixed before the release: a test that matched multi-line source with LF line endings failed in the CRLF clones (`e97252d`), and the visual suite showed that the new `[hidden]` rule kept inactive tab panels from printing (`2fe1b0e`, note "Inactive tab panels print again").

Not covered: the Workers/D1/R2 profile (each Workers site rehearses its own database with `db:export-d1` and `db:rehearse` before deploying 1.6), collaborative editing, the SMTP provider and sandboxed plugins.

## Standards 0.7.0 (2026-11-20)

Certified source: commit `dcf4a99744685eecb98ca74c4e55750452aa1a3c`. Machine record: [verification-0.7.0.json](verification-0.7.0.json). A minor release after 0.6.0 (PRs #156–#158); runtime dependencies, development dependencies and the database schema are unchanged.

Clean clones on Windows with `core.autocrlf=true`, Node 22.23.4 and 24.22.3, on `ca60235` (the tree of the certified merge commit): doctor, `npm ci`, verify, build, release artifact, schema budget, dev tools, seed, seeded build and `audit:html` all pass. `check:ci-fast` passed all ten checks on both and exceeded its 60 s local budget (113 s and 131 s).

Visual suite (Windows, Node 24.22.3, Playwright 1.65.1), now part of the Certify step: 129 passed and no reference image differed; the gallery root-typecheck test timed out under load and passed alone in 18.4 s, as in 0.4.0–0.6.0.

## Standards 0.6.0 (2026-11-20)

Certified source: commit `22948b4ce371e7caff923ea2eeca954cbaa2bdc8`. Machine record: [verification-0.6.0.json](verification-0.6.0.json). A minor release from the design sprints (PRs #130–#154). Runtime dependencies (Astro 7.4.12, EmDash 1.5.0, the adapters), development dependencies and the database schema are unchanged from 0.5.1. `check:upstream` on 20 November found Astro 7.4.13, @astrojs/node 11.1.14, TypeScript 7.0.2 (major) and Impeccable 4.10.0 available; all are deferred.

Clean clones on Windows with `core.autocrlf=true`, Node 22.23.4 and 24.22.3, on `bfd469c` (the certified commit minus PR #154, which only renews local visual reference images): doctor, `npm ci`, verify (358 s and 487 s), build, release artifact, schema budget, dev tools, seed, seeded build and `audit:html` all pass. `check:ci-fast` passed every check on both but exceeded its 60 s local budget (124 s and 114 s) with a design sprint running on the same machine.

Visual suite (Windows, Node 24.22.3, Playwright 1.65.1): against the 0.5.1 references, home, posts and the styleguide differed at 390, because PR #141 moved the reading measure and line height to unclassed list items, and the run stopped at its three-failure limit. The suite does not run in CI, so the sprints' starter changes reached main without renewed references. The references were renewed and reviewed image by image (#154: 17 changed, 18 expressive references added to the hash record); against them 129 passed. The sensitivity self-test timed out once under load and passed alone (8 of 8); the gallery root-typecheck test timed out under load during the renewal and passed alone in 15.7 s, as in 0.4.0–0.5.1.

## Standards 0.5.1 (2026-11-18)

Certified source: commit `377e9a856432531bc96acb2008e0a8ebe0fc7237`. Machine record: [verification-0.5.1.json](verification-0.5.1.json). A patch on 0.5.0 that fixes what taking the visible changes on six built sites found. Runtime and development dependencies and the database schema are unchanged.

Clean clones on Windows with `core.autocrlf=true`, Node 22.23.4 and 24.22.3: doctor, `npm ci`, verify (338 s and 273 s), build, release artifact, schema budget, dev tools, seed, seeded build and `audit:html` all pass. `check:ci-fast` passed every check but exceeded its 60 s local budget again (78 s and 69 s; unit tests 53 s and 48 s). Speeding up the fast tier stays a follow-up.

Visual suite (Windows, Node 24.22.3, Playwright 1.65.1) on the certified commit: 111 passed. The gallery root-typecheck behavior test timed out under load and passed alone in 16.6 s, as in 0.4.0 and 0.5.0. Not covered: the Workers/D1/R2 profile, the editor rehearsal and the restore drill (editor and schema unchanged).

## Standards 0.5.0 (2026-11-18)

Certified source: commit `004e89bc15f7805b91cd335bd08a95a106798510`. Machine record: [verification-0.5.0.json](verification-0.5.0.json). Runtime dependencies (Astro 7.4.12, EmDash 1.5.0, the adapters) and the database schema are unchanged from 0.4.0. One development dependency was added: `@axe-core/playwright` 4.14.0 for the accessibility scan in `check:quality`.

Clean clones on Windows with `core.autocrlf=true`, Node 22.23.4 and 24.22.3: doctor, `npm ci`, verify (274 s and 251 s), build, release artifact, schema budget, dev tools, seed, seeded build and `audit:html` all pass. `check:ci-fast` passed every check it runs but exceeded its 60 s local budget. The first runs shared the machine with site staging work (81 s and 66 s). Run alone, Node 24 took 60 s and passed, and Node 22 took 65 s, with unit tests at 44 s. Speeding up the fast tier is a follow-up.

Visual suite (Windows, Node 24.22.3, Playwright 1.65.1): 111 passed. The gallery root-typecheck behavior test timed out under load (its child process was killed) and passed alone in 15.4 s, as in 0.4.0. The first run failed in setup: the visual stage did not copy the new `scripts/static-csp.mjs`. The harness now copies every module the config imports (PR 108), and the counts above are from that run. Not covered: the Workers/D1/R2 profile (unchanged scope), the editor rehearsal and restore drill (editor and schema unchanged), and repeated visual runs.

## Standards 0.9.0 (2026-11-26)

Certified source: commit `2e333091fe6bc61aea66db1f59d4a57f7c1aeee8` (tree `eca7b627ee442a56764dc0450bfad6c5d9c0f00a`). Machine record: [verification-0.9.0.json](verification-0.9.0.json). A minor release after 0.8.0 with the runtime unchanged (Astro 7.4.12, EmDash 1.6.0, the adapters): design guidance, multilingual facts entered once (`check:i18n-facts`), `db:local-copy`, page-change motion and fixes (PRs #180-#191).

Clean clones from GitHub on Windows with `core.autocrlf=true`, Node 22.23.4 and 24.22.3, one at a time: doctor, `npm ci`, verify, build, release artifact, schema budget, dev tools, seed, seeded build and `audit:html` all pass; `check:ci-fast` passed every check but ran over its 60 s local budget (127 s and 100 s), as since 0.5.0. The certified commit was the first candidate.

Visual suite (Windows, Node 24.22.3, Playwright 1.65.1): 130 passed, none failed, 50 skipped by design (each test runs in one viewport project), in 7.0 minutes; no reference image asked to be renewed.

Version decision (`check:upstream`, 26 November): EmDash 1.6.0 is current; Astro 7.4.13 and `@astrojs/node` 11.1.14, the tooling updates, Kumo 2.19.1 (EmDash's admin pins 2.19.0 exactly), Impeccable 4.11.0 and Sveltia CMS 0.273.1 are left to the weekly upstream refresh.

Not covered: the Workers/D1/R2 profile as a certified profile (the EmDash 1.6 site upgrades were rehearsed on local copies and recorded per site); the editor rehearsal, `check:emdash-current` and the restore drill were not rerun, since the runtime, schema and editor code are unchanged since 0.8.0.

## Standards 0.10.0 (2026-11-27)

Certified source: commit `da877ac1c0e5a79aa73e62987c326553b42892cb` (tree `ab8fc29cddd5bf87b9a74d3a62c3f3fc928e06d4`). Machine record: [verification-0.10.0.json](verification-0.10.0.json). A minor release after 0.9.0 with the runtime unchanged (Astro 7.4.12, EmDash 1.6.0, the adapters) and nothing changed under `src/`, `profiles/` or the package files: design guidance, advisory findings in `audit:composition` and `check:css`, `design:world -- layers` and two fixes (PRs #193-#198).

Clean clones from GitHub on Windows with `core.autocrlf=true`, Node 22.23.4 and 24.22.3, one at a time: doctor, `npm ci`, verify, build, release artifact, schema budget, dev tools, seed, seeded build and `audit:html` all pass; `check:ci-fast` passed every check but ran over its 60 s local budget (122 s and 114 s), as since 0.5.0. The certified commit was the first candidate.

Visual suite (Windows, Node 24.22.3, Playwright 1.65.1): 129 passed, 1 failed, 50 skipped by design (each test runs in one viewport project), in 8.1 minutes. The failure was the gallery root typecheck, whose typecheck did not finish within its 90 s limit inside the full run; it is one of the two tests [standards releases](../../docs/standards-releases.md) lists as timing out under load, and it passed in 16 s when run alone. No picture comparison failed and no reference image asked to be renewed.

Version decision (`check:upstream`, 27 November): EmDash 1.6.0 is current; Astro 7.4.13 and `@astrojs/node` 11.1.14, the tooling updates, Kumo 2.19.1 (EmDash's admin pins 2.19.0 exactly) and Impeccable 4.11.1 are left to the weekly upstream refresh. The check reported `@sveltia/cms` 5.0.0 against the pinned 0.271.2, a jump of several major versions in one day: not adopted, and to be read in the weekly refresh before any move.

Not covered: the Workers/D1/R2 profile as a certified profile; the editor rehearsal, `check:emdash-current` and the restore drill were not rerun, since the runtime, schema and editor code are unchanged since 0.8.0. The new guidance (the opening format, the hero budget, the read of a reference page's layers) was not tried on a trial build, and the limits behind the new advisory findings were not measured on ranked pages or on a site.

## Standards 0.11.0 (2026-11-29)

Certified source: commit `e6c2c12a2dbaf360d2e9a8222904b8bf5cbdd4dc` (tree `b24034ba2dd8e358f6b628730c5e6c51a7cd82ed`). Machine record: [verification-0.11.0.json](verification-0.11.0.json). A minor release after 0.10.0. The runtime moves by a patch: Astro 7.4.13 and `@astrojs/node` 11.1.14, which Renovate pinned between releases; EmDash 1.6.0 is unchanged. The release adds design primitives with the decisions that choose them (the column grid, named grounds, pauses and tight joins, the world's reveal and easing hooks, card zoom off by default; the record's Layout Grid and Header lines with checks in `audit:composition`), stops the site audit, the self-critique rubric, the migration table and the OpenDesign design system from asking every site for the optional SaaS recipes, maps Baseline's tokens onto the Eventual plugins' style hooks, and adds the Renovate pilot (PRs #200-#210).

Clean clones from GitHub on Windows with `core.autocrlf=true`, Node 22.23.4 and 24.22.3, one at a time: doctor, `npm ci`, verify, build, release artifact, schema budget, dev tools, seed, seeded build and `audit:html` all pass; `check:ci-fast` passed every check but ran over its 60 s local budget (98 s and 92 s), as since 0.5.0. The certified commit was the first candidate.

Visual suite (Windows, Node 24.22.3, Playwright 1.65.1): 130 passed, none failed, 50 skipped by design (each test runs in one viewport project), in 6.9 minutes. No picture comparison failed and no reference image asked to be renewed; the references renewed in PRs #206 and #208 for the new styleguide specimens matched.

Version decision (`check:upstream`, 29 November): EmDash 1.6.0, Astro 7.4.13 and `@astrojs/node` 11.1.14 are current, and this release certifies the two Astro pins. Eleven tooling updates, Kumo 2.19.1 (EmDash's admin pins 2.19.0 exactly) and Impeccable 4.12.0 are left to Renovate and the weekly upstream refresh. `@sveltia/cms` 5.0.4 against the pinned 0.271.2 is not adopted and is to be read before any move.

Not covered: the Workers/D1/R2 profile as a certified profile; the editor rehearsal, `check:emdash-current` and the restore drill were not rerun, since EmDash, the schema and editor code are unchanged since 0.8.0 (the Astro patch is covered by the clean clones, builds, HTML audit and visual suite). The new design decisions were not tried on a trial build, and the thresholds behind `layout-grid`, `header-world`, `arrow-links` and `even-rhythm` were measured on the starter and the styleguide only.

## Standards 0.11.1 (2026-11-29)

Certified source: commit `c9e9a34523ed7128ef8741523d20506b0acddca3` (tree `5604cd30dd806f91d5f98d39fb9dea4b9ae2377d`). Machine record: [verification-0.11.1.json](verification-0.11.1.json). A patch release after 0.11.0 with the runtime unchanged (Astro 7.4.13, `@astrojs/node` 11.1.14, EmDash 1.6.0), found while a Workers site took 0.11.0: the media middleware reads the execution context from `locals.cfContext` (on Astro 6+ `locals.runtime.ctx` throws under `@astrojs/cloudflare`, so every image on a Workers site answered 500 since 0.9.0), media edge copies are stored under a marked key so the year-long copies of the pre-0.9.0 code are never served, and a new Workers rule (`workers:runtime-locals` in `audit:site`, listed by `fleet:status`) finds site code that reads the removed runtime locals (PR #212).

Clean clones from GitHub on Windows with `core.autocrlf=true`, Node 22.23.4 and 24.22.3, one at a time: doctor, `npm ci`, verify, build, release artifact, schema budget, dev tools, seed, seeded build and `audit:html` all pass; `check:ci-fast` passed every check but ran over its 60 s local budget, as since 0.5.0. Visual suite (Node 24.22.3): 130 passed, none failed, 50 skipped by design; no reference asked to be renewed. The fix itself was proved on a Workers site's local runtime: before, `/_image` answered 500; after, with the site's old edge cache in place, the first request went to the origin with `public, max-age=0, must-revalidate` and the second was an edge `HIT` with the same header.

Not covered: the Workers/D1/R2 profile as a certified profile (the fix was proved on one site locally, not in production); the editor rehearsal, `check:emdash-current` and the restore drill (EmDash, schema and editor code unchanged since 0.8.0).

## Standards 0.12.0 (2026-11-30)

Certified source: commit `630cf14864d1ff5270e3fcd27a67813d4dfc20f4` (tree `14d2dffab3eb19c229216a6b101e1f1891bab7ce`). Machine record: [verification-0.12.0.json](verification-0.12.0.json). A minor release after 0.11.1 with the certified runtime unchanged (Astro 7.4.13, `@astrojs/node` 11.1.14, EmDash 1.6.0): CI and the dependency workflows move to Node 26.13.1, the current LTS line; parse5 8.1.1; the weekly third-party skill refresh and Sveltia CMS 5.1.0 in the static-sveltia profile; dependency patches; design checks run once per change; Renovate runs on Baseline, and runtime pins may run ahead of a release by name (PRs #200–#222).

Clean clones from GitHub on Windows with `core.autocrlf=true`, Node 22.23.4, 24.22.3 and 26.13.1 (the new CI pin), one at a time: doctor, `npm ci`, verify, build, release artifact, schema budget, dev tools, seed, seeded build and `audit:html` all pass; `check:ci-fast` passed every check but ran over its 60 s local budget, as since 0.5.0. Visual suite (Node 24.22.3): 130 passed, none failed, 50 skipped by design; a first run on a loaded machine hit the suite's 600 s limit during the gallery root typecheck, and the rerun on an idle machine passed every test. No reference asked to be renewed.

Version decision (`check:upstream`, 30 November): the certified runtime is current. TypeScript 7.0.2 is held at 6.0.3 because `@astrojs/check` 0.9.12 and `typescript-eslint` 8.74.0 do not accept it yet (Renovate holds it, with the revisit trigger). postcss 8.5.34, sharp 0.35.6, eslint 10.16.0, `eslint-plugin-astro` 3.2.3 and the newest Workers types are inside Renovate's three-day wait.

Not covered: the Workers/D1/R2 profile as a certified profile; the editor rehearsal, `check:emdash-current` and the restore drill (EmDash, schema and editor code unchanged since 0.8.0).

## Standards 0.13.0 (2026-12-09)

Certified source: commit `9c1b5c64230b31b4fabf6e6c49679263f1b8f3af` (tree `55ab8e41210fa2692d813e504f15bda17ee994a7`). Machine record: [verification-0.13.0.json](verification-0.13.0.json). A minor release after 0.12.0 that moves the runtime: EmDash, `@emdash-cms/auth` and the Cloudflare adapter 1.7.1 (migrations `099_editorial_comments` and `100_options_prefix_index`; Kumo stays 2.19.0, which 1.7.1 pins), Forms 0.2.16, Astro 7.4.14 and `@astrojs/node` 11.1.15. It also recognises Cloudflare CLI (`cf`) projects, renders an editor's Heading 1 as `h2` and checks editor content in `check:quality`, supports development on macOS and Linux, and carries Playwright 1.65.2, the R2 media metadata fix, the docs MCP check fix, the weekly upstream refresh and dependency patches (PRs #224–#244).

Clean clones from GitHub on Windows with `core.autocrlf=true`, Node 22.23.4, 24.22.3 and 26.13.1, one at a time: doctor, `npm ci`, verify, build, release artifact, schema budget, dev tools, seed, seeded build and `audit:html` all pass; `check:ci-fast` passed all ten checks and ran over its 60 s local budget, as since 0.5.0 (a site update ran on the same machine). Visual suite (Node 24.22.3): 130 passed, none failed, 50 skipped by design, on the first run; no reference asked to be renewed.

Because the runtime changed, the EmDash rehearsals were rerun on the certified commit (Node 24.22.3 clone): `check:emdash-current` (roles, edit locks, revision diff and restore, inline toolbar links save and reload), the importer rehearsal and `check:cache` pass. Existing databases: a starter database in the 1.6.0 state was migrated in PR #241 (099 and 100 applied, integrity ok, no row changes outside the migration log), and a Workers site's production D1 export, loaded with `db:rehearse` and served by its 1.7.1 Worker build, migrated from 97 to 99 migrations with two new empty tables, integrity ok, no foreign-key violations and no table losing rows; every sitemap page answered 200.

Version decision (`check:upstream`, 9 December): EmDash 1.7.1, Astro 7.4.14 and `@astrojs/node` 11.1.15 are current and certified here. Kumo 2.20.0 is held at 2.19.0, which EmDash 1.7.1 pins exactly. The newest Workers types, `@fontsource/noto-sans` 5.3.1, `@typescript-eslint/parser` 8.75.0 and Sveltia CMS 5.6.8 are left to Renovate; TypeScript 7.0.2 stays held at 6.0.3.

Not covered: the Workers/D1/R2 profile as a certified profile (each Workers site rehearses its own database before deploying 1.7.1); collaborative editing, editorial comments beyond the inline editor rehearsal, the SMTP provider and sandboxed plugins.

## Standards 0.14.0 (2026-12-14)

Certified source: commit `82035e20eb6f3cea9fba65f7dfc4fc3042be8225` (tree `63549de3de67970af93a8de34affd0812ffd1b79`). Machine record: [verification-0.14.0.json](verification-0.14.0.json). A minor release after 0.13.0 that moves Astro to 7.5.1, `@astrojs/node` to 11.2.0 and `@astrojs/react` to 7.1.10 (dropping the temporary Astro 7.4.14 overrides), updates Playwright to 1.66.0 (Chromium 1259) and removes global `html { scrollbar-gutter: stable; }`. It also adds local browser review (`design:review`), the progressive-enhancement behaviours runtime and motion toolbox, WordPress migration playbooks and builder failure modes, the text-outcomes table before markup, design craft, routing, verification, font-subsetting and prompt-library upgrades, optional Inspicado MCP reference integration, the weekly upstream refresh (Impeccable 4.13.14 and Sveltia CMS 5.8.0), the dependency-note non-clobbering fix, off-peak workflow schedules and dependency patches (PRs #246-#268).

Clean clones from GitHub on Windows with `core.autocrlf=true`, Node 22.23.4, 24.22.3 and 26.15.0 (the current CI pin), one at a time: doctor, `npm ci`, verify, build, release artifact, schema budget, dev tools, seed, seeded build and `audit:html` all pass; `check:ci-fast` passed all ten checks and ran over its 60 s local budget, as since 0.5.0. Visual suite (Node 24.22.3): 130 passed, none failed, 50 skipped by design in 7.1 minutes on the first run; no picture comparison failed and no reference image asked to be renewed.

Because the Astro runtime and adapters changed, the EmDash rehearsals were rerun on the certified commit (Node 24.22.3 clone): `check:emdash-current` (39.8 s, all 12 checks), `rehearse:importer` (21.1 s) and `check:cache` (45.4 s, 9 checks) pass. EmDash stays on 1.7.1 with no database migrations since 0.13.0.

Version decision (`check:upstream`, 14 December): Astro 7.5.1, `@astrojs/node` 11.2.0, `@astrojs/react` 7.1.10, EmDash 1.7.1, Playwright 1.66.0, Sveltia CMS 5.8.0 and Node 26.15.0 are current and certified here. EmDash 1.8.0 and `@emdash-cms/auth` 1.8.0 (published 14 December) are deferred to a dedicated upgrade PR after reviewing migrations and plugin compatibility; `@astrojs/cloudflare` v15 stays deferred while `@emdash-cms/cloudflare` peers on Wrangler. Kumo 2.21.0 is held at 2.19.0, which EmDash 1.7.1 pins; TypeScript 7.0.2 stays held at 6.0.3; `@cloudflare/workers-types` 5.20261211.1, `@typescript-eslint/parser` 8.76.0 and eslint 10.17.0 are left to Renovate's three-day wait.

Not covered: the Workers/D1/R2 profile as a certified profile; the Linux Playwright 1.66.0 manifest (updated pending verification on Linux); collaborative editing, the SMTP provider and sandboxed plugins.

## Standards 0.15.0 (2026-12-15)

Certified source: commit `52546b1280aa515ae97c814abc6c6898934b038b` (tree from PR #271). Machine record: [verification-0.15.0.json](verification-0.15.0.json). A minor release after 0.14.0 upgrading `emdash` and `@emdash-cms/auth` from 1.7.1 to 1.8.0 (two core migrations, `101_verify_setup_owner_email` and `102_comments_content_order_index`; 74 core tables unchanged), splitting hook imports in `src/layouts/Base.astro` to `emdash/ui/hooks`, mirroring `.dark`/`.light` root classes in `src/layouts/SiteShell.astro` and `src/lib/theme.ts`, updating `scripts/check-hosted-auth.mjs` for 1.8.0 `404 NOT_FOUND` setup-complete and external-auth bootstrap handling, aligning the `@emdash-cms/plugin-forms` rehearsal with 0.2.17, updating `tests/database-tooling.test.mjs` for stricter `validateSeed` field typing, holding `rolldown` in `.github/renovate/site.json5`, and routing the importer fixture through `emdash.egress.defaultTransport` on Node 22 and 24 (PRs #270-#271).

Clean clones from GitHub on Windows with `core.autocrlf=true`, Node 22.23.4, 24.22.3 and 26.15.0, one at a time: doctor, `npm ci`, verify, build, release artifact, schema budget, seed, seeded build and `audit:html` all pass on all three Node versions; `check:dev-tools` passed on the first run on Node 24.22.3 and 26.15.0 and passed on a standalone rerun after an initial 23 s exit 1 on Node 22.23.4; `check:ci-fast` passed all ten inner checks on all three Node versions while exceeding its 60 s local budget (159.673 s, 130.334 s, 119.084 s), as since 0.5.0. Visual suite (Windows, Node 24.22.3, Playwright 1.66.0): 130 passed, 0 failed, 50 skipped by design in 8.4 minutes on the first run; no reference image differed or asked to be renewed.

Finding during certification: first candidate `67343f0` passed Linux CI but failed `tests/migration-pilot.test.mjs` in the Node 22.23.4 and 24.22.3 clean clones because EmDash 1.8.0 `hostFetch` selected `createNodeHostTransport()` on Node 22/24, bypassing `tests/fixtures/importer-fidelity/site/preload.mjs`'s `globalThis.fetch` loopback stub. Setting `globalThis[Symbol.for('emdash.egress.defaultTransport')]` in PR #271 (`52546b1`) resolved it, and all three clones then passed `verify`.

Because EmDash moved to 1.8.0, all EmDash rehearsals were rerun on the certified commit (Node 24.22.3 clone): `check:emdash-current` (all 12 checks), `rehearse:importer` (WXR and Exporter protocol parity with 0 external requests) and `check:cache` (9 checks) passed; on PR #270, `tests/forms.integration.mjs` passed 8/8 checks against `@emdash-cms/plugin-forms@0.2.17`, and a disposable `1.7.1` starter database migrated cleanly to `1.8.0` via `npx emdash migrate --expected-target-fingerprint` (101 applied migrations, 89 tables, 273 indexes, `PRAGMA integrity_check` ok, 0 foreign-key errors, `404` on release dev-bypass routes, and `checkHostedAuth` verified both before setup completion and at 404 after completion).

Version decision (`check:upstream`, 15 December): Astro 7.5.1, `@astrojs/node` 11.2.0, `@astrojs/react` 7.1.10, EmDash 1.8.0, `@emdash-cms/auth` 1.8.0, Playwright 1.66.0, Sveltia CMS 5.8.0 and Node 26.15.0 are current and certified here (`@emdash-cms/sandbox-workerd` 0.9.11 matches EmDash 1.8.0). `@astrojs/cloudflare` v15 stays deferred while `@emdash-cms/cloudflare` peers on Wrangler; Kumo 2.21.0 stays held at 2.19.0; TypeScript 7.0.2 stays held at 6.0.3; Workers types, `@typescript-eslint/parser`, eslint 10.17.0 and `impeccable` 4.13.16 are left to Renovate and the weekly upstream sync.

Not covered: the Workers/D1/R2 profile as a certified profile (each Workers site rehearses its own D1 export locally with `db:export-d1` and `db:rehearse` before deploying 1.8.0); the Linux Playwright 1.66.0 manifest (updated pending verification on Linux); collaborative editing, the SMTP provider and sandboxed plugins.

## Standards 0.16.0 (2026-12-16)

Certified source: commit `ba13f6d288d4b92a2291c035b2421363b3edbd88` (tree from PR #290). Machine record: [verification-0.16.0.json](verification-0.16.0.json). A minor release after 0.15.0 with the runtime and EmDash database schema unchanged (Astro 7.5.1, `@astrojs/node` 11.2.0, `@astrojs/react` 7.1.10, EmDash 1.8.0, React 19.3.1): upgrades `design:review` with live token/type/spacing tuning, region drag pins, style snapshots, width drag resize, inline copy diffs, quick tags, send verdict, shell replay, auto-port fallback, two-way SSE sync, Astro source mapping, runtime/a11y context capture and motion pause; expands rendered UI audit checks (`audit:ui`), CSS guardrails, APCA/border token math and `.surface-glass` accessibility fallbacks (`prefers-reduced-transparency` and `forced-colors`); hardens release/supply-chain contracts and component/admin polish; generalizes `partnersFromEntries` and retires `CMSPartnersPanel.astro` and `media:organize`; speeds up `verify` and `site:files`; and consolidates skills, docs and classic WordPress theme porting guidance (PRs #273-#290).

Clean clones from GitHub on Windows with `core.autocrlf=true`, Node 22.23.4, 24.22.3 and 26.15.0, one at a time: doctor, `npm ci`, `verify` (158 s, 162 s, 139 s), `build`, `check:release-artifact`, `check:schema-budget`, `check:dev-tools`, `check:ci-fast` (56 s, 50 s, 40 s, all exiting 0 inside the 60 s local budget), `seed`, seeded `build` and `audit:html` all passed on the first run on all three Node versions. Visual suite (Windows, Node 24.22.3, Playwright 1.66.0): 131 passed, 0 failed, 52 skipped by design in 5.7 minutes on the first run; no reference image differed or asked to be renewed.

Because EmDash, the database schema and the editor runtime are unchanged since Standards 0.15.0, the 0.15.0 EmDash rehearsals (`check:emdash-current`, `rehearse:importer`, `check:cache`, forms 0.2.17 integration and the `1.7.1 -> 1.8.0` migration rehearsal) remain valid.

Version decision (`check:upstream`, 16 December): Astro 7.5.1, `@astrojs/node` 11.2.0, `@astrojs/react` 7.1.10, EmDash 1.8.0, Playwright 1.66.0, Sveltia CMS 5.8.0 and Node 26.15.0 remain certified. Astro 7.5.2 and `@astrojs/node` 11.2.1 (15 December) and `@sveltia/cms` 5.9.0 (16 December) are deferred inside the three-day release window; `@cloudflare/kumo` 2.21.0 stays held at 2.19.0; TypeScript 7.0.2 stays held at 6.0.3; Workers types 5.20261214.1, `@typescript-eslint/parser` 8.76.0, eslint 10.17.0 and `impeccable` 4.13.16 are left to Renovate and the weekly upstream sync.

Not covered: the Workers/D1/R2 profile as a certified profile; the Linux Playwright 1.66.0 manifest (updated pending verification on Linux); collaborative editing, the SMTP provider and sandboxed plugins.

## Standards 0.17.0 (2026-12-19)

Certified source: commit `b0da462cc711a1d1d9bb2b159a9086695b9f2a88` (tree `6ae58f2308c5604f086342ee578b2e69d7d88bb7`, PR #329). Machine record: [verification-0.17.0.json](verification-0.17.0.json). A minor release after 0.16.0 with the runtime and EmDash database schema unchanged (Astro 7.5.1, `@astrojs/node` 11.2.0, `@astrojs/react` 7.1.10, EmDash 1.8.0, React 19.3.1): ships Design Canvas Studio Shell v3 (unified top bar, floating mode pill, docked right inspector, Dual and Compare views, live Mood and Token Studio, in-place section and block Remix variants, `+ Add section` insert flow, reorder and state controls, and seven MVP fixes), dedicated Design Canvas documentation with generic sample screenshots, bolder editorial defaults and opt-in `setup:impression` scaffold, creative-freedom and free-concept exploration workflow updates, pixel QA and Stage 5 interactive preflight checks, site-migration guardrails, SEO/privacy/quality checks, skill hygiene and trimming, and renewed Windows visual baselines (PRs #292-#329).

Clean clones from GitHub on Windows with `core.autocrlf=true`, Node 22.23.4, 24.22.3 and 26.15.0, one at a time: Node 22.23.4 and 26.15.0 passed all eleven steps on the first run (`verify` 166 s and 138 s; `check:ci-fast` 53 s and 46 s, both inside the 60 s local budget). Node 24.22.3 passed ten of eleven steps on the first run (`verify` 145 s); `check:ci-fast` failed once at `tests/design-review.test.mjs:1342` (`fetch /__review/variants`) and passed all ten inner checks on a standalone rerun (`unit-tests` 35.971 s, `normal-build` 30.852 s, total 92.301 s, exceeding the 60 s local budget). Visual suite (Windows, Node 24.22.3, Playwright 1.66.0, Chromium 1259): 124 passed, 59 skipped by design, 0 failed in 8.3 minutes after renewing 15 stale `win32` `expressive-*.png` baselines and `tests/visual/baselines/win32/manifest.json` in PR #329. Sensitivity self-test: 10 passed, 14 skipped, 0 failed in 1.1 minutes.

Because EmDash, the database schema and the editor runtime are unchanged since Standards 0.15.0, the 0.15.0 EmDash rehearsals (`check:emdash-current`, `rehearse:importer`, `check:cache`, forms 0.2.17 integration and the `1.7.1 -> 1.8.0` migration rehearsal) remain valid.

Version decision (`check:upstream`, 19 December): Astro 7.5.1, `@astrojs/node` 11.2.0, `@astrojs/react` 7.1.10, EmDash 1.8.0, Playwright 1.66.0, Sveltia CMS 5.8.0 and Node 26.15.0 remain certified. Astro 7.5.2 and `@astrojs/node` 11.2.1 (15 December), `@playwright/test` 1.66.1 (17 December) and `@sveltia/cms` 5.12.0 (19 December) are left to Renovate and the next runtime review; `@cloudflare/kumo` 2.22.0 stays held at 2.19.0; TypeScript 7.1.2 stays held at 6.0.3; Workers types 5.20261217.1, `@typescript-eslint/parser` 8.76.0, eslint 10.17.0 and `impeccable` 4.13.16 are left to Renovate and the weekly upstream sync.

Not covered: the Workers/D1/R2 profile as a certified profile; the Linux Playwright 1.66.0 manifest (updated pending verification on Linux); collaborative editing, the SMTP provider and sandboxed plugins.


## Standards 0.19.0 (2026-12-21)

Certified source: commit `b4abda14175adb975cacf5c9f0ea63445938d0b4` (tree `338fd2f9ed6fef8ba0a8557e65bcdb75abe8a8b6`, PR #376). Machine record: [verification-0.19.0.json](verification-0.19.0.json). A minor release after 0.18.0 updating Astro to 7.5.2, `@astrojs/node` to 11.2.1, Playwright to 1.66.1 (Chromium revision 1260), `eslint` to 10.17.0, `@typescript-eslint/parser` to 8.76.0, Sveltia CMS to 5.15.1 (in `static-sveltia`), and EmDash upstream skill mirrors, plus design-workflow, reference-research, settle-one-section, craft, security, audit, and module-split improvements (PRs #355-#374, #376). EmDash 1.8.0 and its database schema are unchanged.

Clean clones from GitHub on Windows with `core.autocrlf=true`, one Node version at a time: Node 26.15.0 passed all eleven steps on `b4abda14` (`verify` 167 s, `ci-fast` 49 s inside the 60 s local budget, `audit:html` 2 s passing 9 HTML files). Node 22.23.4 and 24.22.3 ran all eleven steps on `48eacb73` (`verify` 177 s and 166 s; `ci-fast` inner checks passed at 63.79 s and 60.732 s), caught the `leak-check.mjs` false positive on `_astro/lib.*.js`, and passed both `tests/leak-check.test.mjs` (5/5) and `audit:html` (9 HTML files) after PR #376 (`b4abda14`). Visual suite (Windows, Node 24.22.3, Playwright 1.66.1, Chromium 1260): 124 passed, 59 skipped by design, 0 failed (5.9 minutes) with zero PNG diffs; `win32/manifest.json` updated in PR #374. Sensitivity self-test on `48eacb73`: 10 passed, 14 skipped, 0 failed (1.2 minutes).

Because Astro moved to 7.5.2 and `@astrojs/node` to 11.2.1, `rehearse:importer` (Astro 7.5.2, EmDash 1.8.0, 0 external requests) and `check:cache` (9 checks) were rerun on Node 24.22.3 and passed. EmDash 1.8.0, `@emdash-cms/auth` 1.8.0, schema tables, and editor runtime remain unchanged since Standards 0.15.0.

Finding during certification: `audit:html` on `48eacb73` failed across all three Node versions because `INTERNAL_HOST_PATTERN` in `scripts/leak-check.mjs` matched a dot-joined C# syntax-highlighter keyword list (`...interface.internal.is.lock...`) inside EmDash's compiled client bundle. Fixed in PR #376 (`b4abda14`) with a negative lookahead rejecting trailing identifier labels on non-URL matches and a regression test in `tests/leak-check.test.mjs`.

Version decision (`check:upstream`, 21 December): Astro 7.5.2, `@astrojs/node` 11.2.1, `@astrojs/react` 7.1.10, EmDash 1.8.0, `@emdash-cms/auth` 1.8.0, React 19.3.1, Playwright 1.66.1 (Chromium 1260), Sveltia CMS 5.15.1, `eslint` 10.17.0, `@typescript-eslint/parser` 8.76.0, and Node 26.15.0 are certified here. Releases published on 21 December (Astro 7.5.3, `@astrojs/node` 11.2.2, `@astrojs/react` 7.1.11, `@sveltia/cms` 5.16.0, `@typescript-eslint/parser` 8.77.0) are left to Renovate and the next weekly upstream review. `@cloudflare/kumo` 2.22.0 stays held at 2.19.0 (pinned by EmDash 1.8.0); TypeScript 7.1.2 stays held at 6.0.3.

Not covered: the Workers/D1/R2 profile as a certified profile; the Linux Playwright 1.66.1 / Chromium 1260 manifest (updated pending verification on Linux); collaborative editing, the SMTP provider, and sandboxed plugins.

## Standards 0.21.0 (2026-12-28)

Certified source: commit `e83cc73d7e8d7a07f4f21342afb4e08f4d1c7f0a` (tree `e8bef5a196bd9df7db19bec10c7f5df67e73fc8c`, PR #446). Machine record: [verification-0.21.0.json](verification-0.21.0.json). A minor release after 0.20.0 upgrading Astro to 7.5.3, `@astrojs/node` to 11.2.2, `@astrojs/react` to 7.1.11, `@cloudflare/workers-types` to 5.20261223.1, `@typescript-eslint/parser` to 8.77.0, Sveltia CMS to 5.26.1 (in `static-sveltia`), and CI Node to 26.15.1, alongside Studio Shell v3 review/client-mode/Taste Compass/Motion Scrubber/Settle and Carry/modularization upgrades, impression showcase cycles 1 to 3, opt-in accessible primitives (`Carousel`, `FilterBar`, `MegaMenu`, `Modal`/`Drawer`, `PopoverMenu`, `Pagination`, `Breadcrumbs`), the bounded Site Section Kit, the `handover-policy` plugin, Git-backed agency pattern packs (`patterns:sync`), the standalone `site-copy` skill, harness context/doubt/learnings/rationale loops, and `visual-fonts.css` / `sveltia-pin` fixes (PRs #388-#446). EmDash 1.8.0 and its database schema are unchanged.

Clean clones from GitHub on Windows with `core.autocrlf=true`, one Node version at a time: Node 26.15.1, 24.22.3, and 22.23.4 all passed all eleven steps on `e83cc73d` (`verify` 109 s, 121 s, 125 s; `check:ci-fast` 48 s, 57 s, 57 s inside the 60 s local budget; seeded `audit:html` 9 HTML files). Visual suite (Windows, Node 24.22.3, Playwright 1.66.1, Chromium 1260): 152 passed, 94 skipped by design, 0 failed (6.3 minutes) with zero PNG diffs on the first run. Sensitivity self-test: 10 passed, 14 skipped, 0 failed (1.4 minutes).

Because Astro moved to 7.5.3, `@astrojs/node` to 11.2.2, and `@astrojs/react` to 7.1.11, `rehearse:importer` (Astro 7.5.3, EmDash 1.8.0, 0 external requests) and `check:cache` (9 checks) were rerun on Node 24.22.3 and passed. EmDash 1.8.0, `@emdash-cms/auth` 1.8.0, schema tables, and the editor runtime remain unchanged since Standards 0.15.0.

Findings during certification: first candidate `4cd2705a` exposed an Astro 7.5.3 per-page CSS chunk splitting (`#19098`) regression where injected `/_expressive*` fixture routes no longer received `src/dev/visual-fonts.css` (`Noto Sans`), causing `expressive-stage.png` to fall back to the system font. Importing `../../dev/visual-fonts.css` explicitly in `ExpressiveDemo.astro` and `ExpressiveCompare.astro` (matching `Styleguide.astro`) and verifying loaded `Noto Sans` faces in `tests/visual/expressive.spec.mjs` (PR #446, `e83cc73d`) restored exact pixel parity across all 152 visual tests.

Version decision (`check:upstream`, 28 December): Astro 7.5.3, `@astrojs/node` 11.2.2, `@astrojs/react` 7.1.11, EmDash 1.8.0, `@emdash-cms/auth` 1.8.0, React 19.3.1, Playwright 1.66.1 (Chromium 1260), Sveltia CMS 5.26.1, `@cloudflare/workers-types` 5.20261223.1, `@typescript-eslint/parser` 8.77.0, and Node 26.15.1 are certified here. `@cloudflare/kumo` 2.22.0 stays held at 2.19.0 (pinned by EmDash 1.8.0); TypeScript 7.1.2 stays held at 6.0.3; `@fontsource/noto-sans` 6.0.1 waits on release-age/major evaluation. Three upstream transitive `npm audit` advisories (`parse5` <=8.1.0 via `@emdash-cms/gutenberg-to-portable-text`, `domutils` <=4.0.2 via `htmlparser2`/`css-select`, and `css-what` <=8.0.0 via `svgo`/`css-select`) are tracked for upstream EmDash and `svgo` releases without adding local overrides.

Not covered: the Workers/D1/R2 profile as a certified profile; the Linux Playwright 1.66.1 / Chromium 1260 manifest (updated pending verification on Linux); collaborative editing, the SMTP provider, and sandboxed plugins.
