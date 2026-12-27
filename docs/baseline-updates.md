# Keeping an existing site up to date

## Taking a standards release

Sites update to a tagged [standards release](standards-releases.md), not to `main`. Work from a Baseline checkout at the release tag (`standards-v<version>`) and the site on a maintenance branch:

1. **Read the release notes** from the site's adopted release up to the new one (`standards/releases/<version>.md`, one file per release). Each change says which platforms it affects and how a site takes it: it arrives with the site's sync, copy the named files, review and merge by hand, or it changes how pages look and needs a decision per site. The private fleet record's `adopted` field ([site registry](site-registry.md#fleet-status)) names the release to start from.
2. **Skills.** EmDash sites stage and apply `sync:site-skills` and `sync:emdash-skills`, adding a skill the notes introduce with `--stage --add-skill <name>` ([skill synchronization](skill-synchronization.md)). Static sites take installed shared files through `sync:baseline` ([bounded synchronization](#bounded-synchronization-for-generated-static-sites)) and copy new skill files by hand, because bounded sync cannot add paths.
3. **Baseline-owned code.** `npm run site:files -- --site <path>` compares the site's components, `src/lib`, layouts, scripts and tests that Baseline ships to its platform: `current`, `behind` (a version Baseline once had, so nobody edited it), `edited`, `missing` or `blocked` (the incoming version imports something the site lacks). `--apply` alone replaces every behind file and writes Baseline's version of every edited file to `.baseline/incoming/<commit>/` to merge by hand. With `--files a,b` it writes exactly the named files, behind or missing (and the incoming copy of a named edited one), and leaves every other file alone; a named file stays blocked until the files it newly imports are named with it. Either way it keeps each replaced original under `.baseline/backups/<commit>/` and records adopted files in `.baseline/owned-files.json`. Commit that receipt; keep the backup and incoming folders out of Git. Site-owned files (`Base.astro`, pages, content, configuration, `global.css`) are never candidates: merge their changes from the notes by hand. Take a helper's tests with it: a site that adopts a newer helper (`d1-export.mjs`, for example) and keeps its own older tests for it sees those tests fail; name Baseline's test file in the same `--files` list, or port its cases into the site's test file.
4. **Dependencies and owner decisions.** Install any development dependency a note names at its exact pinned version and review the lockfile. Changes that alter how pages look, and settings only the owner can choose (analytics ids, consent mode, a CSP mode), stay open decisions: list them in the site's update record rather than choosing for the owner.
5. **Verify** with the before/after evidence described below (`capture:routes`, `parity:html`), the site's own verify and build, and `check:quality` and `audit:ui` against a local build.
6. **Record** the adopted release and its date in the fleet record, and keep a short update note in the site (for example `docs/maintenance/standards-<version>-update.md`) listing what was adopted, deferred and left for the owner. `fleet:status` then reports the site as current, and `fleet:drift` lists Baseline-owned skills and pinned helpers the site has changed or added, as candidates to bring back into Baseline.

The rest of this guide covers specific migrations and the general workflow for sites too old to have these helpers. Agency pattern packs (`npm run patterns:sync`, [pattern packs](pattern-packs.md)) sync independently of `sync:baseline` and `site:files`, tracking their own `synced` vs `detached` ownership in `baseline-patterns.json`.

### Taking the visible changes on a built site

Key practices when adopting visual and CSS updates on a live site:

- **Compare like with like.**
  - Capture before and after on the same data. A site's local D1 copy can lag production by entries.
  - Build the maintenance branch's base for the before captures, then the branch for the after ones.
  - Restart `wrangler dev` after each build.
  - A site whose plugins come from a registry (for example Eventual) cannot render locally. Upload the branch as a preview version (`wrangler versions upload`), which uses the production database and takes no traffic, and compare it with production. This is safe only when the update changes no EmDash version, because a Worker on a new version migrates the production database on its first request. Then promote exactly that version with `wrangler versions deploy <id>@100%`.
- **Enlarged text.** Run `audit:ui --widths auto` and look for text off screen at 160% and 200% root size. The usual causes:
  - grid tracks of plain `1fr` (use `minmax(0, 1fr)`);
  - flex or grid items aligned to `start`, which size to their longest word (stretch them, or cap them with `max-inline-size: 100%`);
  - columns set in rem, which double with the text (cap them with `min(5.5rem, 28vw)`);
  - a header that cannot wrap.

Media queries do not follow root size, but container queries in rem do. A `@container (max-width: 16rem)` layout applies only to enlarged text. Use `overflow-wrap: break-word`, not `hyphens: auto`: hyphenation applies at normal sizes too and broke desktop mastheads.
- **Hover gating.** Wrap each rule whose selectors are all `:hover` in `@media (hover: hover)`. Leave rules that pair hover with focus alone, and skip rules already inside a hover query. A postcss walk that checks ancestors does this safely; a text search double-wraps.
- **Baseline's embeds on a bespoke palette.** `VideoEmbed` and `MapEmbed` read `--color-surface`, `--color-text`, `--color-border`, `--color-border-strong` and `--color-focus`, and style inside `@layer components`. Map the tokens on the embed's container, and restate the poster fill if the site's unlayered `img` rules win.
- **A default share image needs no production write.** A 1200×630 file in `public/`, passed as Base's fallback `image`, works per language and ships with the code.
- **Accessible names start with the visible text** (axe `label-content-name-mismatch`): language switches showing "EN" or "FR", and links whose visible text is a hostname.
- **The EmDash sitemap lists the pages collection at `/pages/<slug>`.** A site that renders its pages elsewhere needs a 301 for each (in `astro.config.mjs` `redirects`); `check:live` reports the 404s.

## Start an update

Use this workflow when asked to bring an existing site up to date with Baseline across `emdash`, `static` and `static-sveltia`. Updating one area (dependencies, skills, starter code) does not update the others. Revisit this workflow periodically or before substantial maintenance using the previous adoption record; historical per-release migration notes live under `standards/releases/` and retired paths/removals in `scripts/retired-paths.mjs`.

Open the site in your coding assistant, or open a current Baseline tooling checkout and supply the target site's path. For a site whose installed guidance predates this workflow, use the current published Baseline guide from a separate checkout; do not replace the site's instructions with the starter's AGENTS.md. The full copy-paste prompt is in the upstream [prompt library](https://github.com/Vermeulen-Solutions/baseline/blob/main/docs/prompt-library.md#bringing-an-existing-site-up-to-date). An installed site can also use this short request:

```text
Bring this site up to date with applicable current Baseline capabilities.
Follow the existing-site update workflow in docs/baseline-updates.md from a
current Baseline checkout. Compare dependencies, skills/instructions and
starter features against a recorded published Baseline commit. Preserve this
site's content, design, configuration and local work. Complete compatible
local updates and verification, report adopted/deferred/conflicting changes
and remaining acceptance, and do not deploy.
```

## Existing-site update workflow

**Before and after evidence.** Record the site's check results before changing anything, including pre-existing failures; after the update, compare counts rather than reporting existing issues as new. Capture rendered routes with `npm run capture:routes` from this checkout before and after with the same routes, then `capture:routes -- --compare <before> <after>`. It loads lazy media, waits for fonts, captures full pages plus viewport frames, and captures each route twice to flag non-deterministic content. Run `npm run parity:html -- capture --base <origin> --sitemap --out <dir>` before and after and `parity:html -- compare <before> <after>` to catch markup changes that do not move pixels. Keep evidence outside Git or gitignored.

**Rendered UI audit.** `npm run audit:ui` (from this checkout, against any local or deployed origin) checks every route at 390/768/1440:

- boxed elements whose text sits within 8 px of their edge, both at rest and **after hovering every element that has a `:hover` rule**;
- keyboard focus without a visible indicator;
- text that leaves the viewport or sits in a column a few characters wide, at the normal size and, on phone widths, with enlarged text;
- a page header whose links and buttons fold onto more rows with enlarged text than at the normal size (`large-text-header-wrapped`);
- images cut by the frame around them (`image-clipped`), for example a portrait whose leftover minimum height shows only the top of the face;
- photographs whose `object-fit: cover` frame hides more than 15% on one side (`image-cover-cropped`, threshold `--crop`); mark images meant to be cropped (backgrounds, textures) with `data-audit-crop-ok`;
- `::before`/`::after` borders, outlines or glyphs that reach outside their element and touch text or a control outside it (`decoration-overlap`);
- at widths of 1024 px and up, a gap between the content of two consecutive blocks of `<main>` on the same ground with no rule between them that exceeds 1.5 times the page's own resolved `--spacing-section` (160 px on a page without that token; `--band <px>` sets a fixed limit), as when one section's end padding stacks on the next section's start padding (`empty-band`);
- with `--contrast`: text contrast at rest and on every hovered element (`low-contrast`, `hover-low-contrast`);
- horizontal overflow, broken images, HTTP errors, console errors and failed requests.

`--widths auto` (or `auto,320,390,1440` to name the base widths) reads the breakpoints from the site's stylesheets and adds one width on each side of each, because defects that only exist between two breakpoints pass at 390/768/1440; the enlarged-text, hover, focus and contrast checks stay at the named widths, so the run grows by the per-width checks only. Use `--sitemap` (nested sitemaps are followed and hosts rewritten to `--base`) or `--routes`/`--routes-file`, and `--sample '<regex>=<n>'` to sample templated collections. It exits 2 when it finds issues. It prints one progress line per route and width and rewrites `--out` after every route, so an interrupted run keeps its findings; with the enlarged-text cases allow about half a minute per route and phone width, and audit about ten routes per run where a time limit applies. Mark a deliberate exception in markup with `data-audit-ignore`. Run it after any change to a shared ground, surface or component, and against production after a deploy: hover-only padding defects pass every rest-state check.

**Site-owned tooling.** Some sites own a checker with the same purpose but a different CLI (for example a site-specific `scripts/design-system.mjs`). Do not replace it during an update. Run Baseline's version read-only from this checkout with the site as the working directory (`node <baseline>/scripts/design-system.mjs`) and record its contract gap. Likewise, `sync:site-skills` never updates `scripts/skill-sync.mjs` itself: `--check` and `--stage` report `helper.status` (`current` or `differs`) and `notInstalled` upstream skills; stage a relevant one with `--stage --add-skill <name>`. On Windows, stop the dev server before `--apply` when files under `.agents/skills` could be locked.

**Plan the comparison with `update:plan`.** From this checkout, `npm run update:plan -- --site <site> --since <previously adopted sha> --to <target sha>` lists every upstream-changed path as `current`, `adoptable` (the site still has an older upstream version and no local edits: safe to adopt), `site-modified` (review by hand), `missing` or `removed`, normalizing line endings. It is read-only and replaces comparing files commit by commit.

**Retired files.** Bounded sync never deletes files, and `removed` only covers deletions inside the compared range, so a site that skipped an update keeps files Baseline has retired. `scripts/retired-paths.mjs` lists each retirement with its commit, files, mounts, related dependencies and removal steps. `update:plan` reports anything on that list as `retired` whatever `--since` is, including package scripts that run a retired file, and prints the removal steps per retirement. In EmDash sites `npm run doctor` warns about the same items once the list is installed. When a Baseline commit deletes a file that sites have, add it to the list in the same commit.

**Windows and Git Bash notes.** In Git Bash on Windows, set `MSYS_NO_PATHCONV=1` per command for any command that passes a route or path starting with `/` (for example `MSYS_NO_PATHCONV=1 npm run capture:routes -- --base <origin> --routes /,/contact --out <dir>`); exported globally it rewrites `/c/dev/...` script arguments, and without it Git Bash turns `/` routes into `C:/Program Files/Git/`. Directory arguments to `capture:routes`, `record:motion` and `update:plan` accept `/c/...` paths (translated to `C:/...`). Stop dev servers before steps that rename files (`skill-sync` and `assets:retain` retry briefly then report the holder). Do not pass Markdown or multi-line edits with backticks through inline `node -e` (put them in a script file). In EmDash sites, `astro dev` regenerates `emdash-env.d.ts` from the local DB (revert spurious diffs if the local DB lags). For `audit:html` on grown sites, record budget overflows as pre-existing before rerunning with `--max-resources <n>` ([HTML integrity](html-integrity.md)).

For sites too old to have standards receipts or `site:files`, resolve an immutable Baseline commit, record pre-update failures, plan changes across packages, skills and starter code, apply changes by profile (preserving calibrated CSS, site-owned files, content and secrets), run profile verification and leave an adoption record.

| Target | Integration path |
| --- | --- |
| Generated static / Sveltia with managed receipt | Stage bounded `sync:baseline` at the chosen SHA, review conflicts, then apply eligible files. Add packages, scripts, new paths and structural migrations explicitly. Preserve Sveltia repository/auth and schema/form pairing. |
| EmDash template-derived site | Review and adapt source changes against client code. Use installed EmDash/site skill helpers for their own scope; `sync:baseline` is not a CMS source updater. Preserve SSR, live edit bindings, runtime/cache behavior and real content. |
| Older site missing helpers or receipts | Compare source directly with the chosen upstream revision. Review/adopt required helper files and their dependencies together, or integrate manually. Do not run nonexistent commands, force a whole-template replacement, regenerate over the site or fabricate receipt hashes. |

### Framework upgrade checks

When an update changes EmDash, Astro or the Cloudflare adapter, apply the installed release notes and these checks before treating the site as upgraded. The mirrored `upgrading-emdash` skill describes the upstream `npx upgrade-emdash@latest` updater, which bumps every direct EmDash package and writes a `.emdash/UPGRADE.md` work order listing the release entries and the core migration delta. Use that work order as the checklist, keep Baseline's exact pins, and bring skills in through [skill synchronization](skill-synchronization.md) rather than accepting an unreviewed refresh of managed skills:

- Pin core, its exact admin/blocks/auth/Gutenberg companions, the Cloudflare adapter and any sandbox runner together. `@emdash-cms/sandbox-workerd` vendors an exact core dependency; `npm ls emdash` or `pnpm why emdash` must show one installed version. EmDash 1.8 needs sandbox runner `0.9.11` (`docs/emdash-1.8-upgrade.md`).
- On Workers with EmDash 1.5 or later: `@astrojs/cloudflare` 14.4 or newer, every imported `@emdash-cms/*` package declared, and HTML edge-cache keys per build. `audit:site` and `fleet:status` check all three; see [site standards audit](site-standards-audit.md#workers-delivery).
- Rehearse a release that runs EmDash migrations on a local copy (`db:export-d1`, then `db:rehearse`), never on a preview version bound to the production D1, and run `check:live` against every exposed hostname after the deploy. Older sites can run these from a current Baseline checkout inside the site folder (`node <baseline>/scripts/d1-rehearse.mjs`, `node <baseline>/scripts/check-live.mjs`). See [Cloudflare recovery](cloudflare-backup-restore.md#portable-copy-and-a-local-upgrade-rehearsal).
- For a pnpm site: Node 26 no longer ships Corepack, so a `pnpm` enabled through Corepack stops working after the Node upgrade (`corepack/dist/pnpm.js` not found). Install pnpm with `npm install -g pnpm@11 --force` (the force replaces only the dead Corepack shims), or run the site's pinned version with `npx pnpm@<version>`. When pnpm reports a version that exists on npm as missing (`ERR_PNPM_NO_MATCHING_VERSION`), it is reading stale cached package lists: `pnpm cache delete <package>`. A `minimumReleaseAge` cooldown also holds back same-day releases of your own packages; exempt your own scope in `minimumReleaseAgeExclude`, as EmDash's is.
- Pass the canonical origin through `emdash({ siteUrl })` in every Astro config, including a separate Worker config. Runtime `EMDASH_SITE_URL` does not cover build-time origin behavior.
- Add the release's public-HTML cache policy. EmDash 1.4 removed automatic page validators; preserve existing private/no-store and deliberate site policies rather than overwriting them.
- Re-read site-owned version guards and format assumptions. A helper written for the previous core version is not automatically compatible.
- Treat starter-derived rehearsals as templates, not site acceptance. Readiness text, collection slugs and expected content may not exist in a replaced site.
- Explicit local rehearsals may refuse to run when `CI` or `GITHUB_ACTIONS` is set. Remove the variable for that local run; do not weaken the guard.
- Record the exact branch, build/deploy command and a D1 Time Travel bookmark before deployment. `wrangler d1 export` cannot dump EmDash FTS5 databases.
- After deployment, verify `/_emdash/api/health`, the public cache headers, admin login flow and every exposed hostname.

See [EmDash 1.8 upgrade](emdash-1.8-upgrade.md) for current version-specific behavior and [Cloudflare recovery](cloudflare-backup-restore.md) for bookmark and restore procedure.

The optional `audit:site` command in a current Baseline tooling checkout diagnoses older EmDash sites without requiring them to install it. Its read-only inventory supports npm and pnpm lockfiles and marks local file/link/workspace packages separately from registry packages. Its versioned standards checks are a starting point, not a complete comparison against today's features; follow its documented runtime/evidence limits. A full update still needs the three-area comparison above. See the upstream [audit guide](https://github.com/Vermeulen-Solutions/baseline/blob/main/docs/site-standards-audit.md).

Dependency automation is also bounded: the root weekly workflow proposes in-range package/lockfile changes as a review artifact. Exact pins stay pinned; it does not merge updates, refresh skills or upgrade downstream sites. Static source proposals are manual and separate from dependency updates. See upstream [reviewed maintenance](https://github.com/Vermeulen-Solutions/baseline/blob/main/docs/automated-upstream-updates.md). There is no universal one-command migration for all historical site shapes.

## Bounded synchronization for generated static sites

`npm run sync:baseline` updates shared primitives, tokens, verification tools and the installed shared skills in generated `static` and `static-sveltia` sites. It reads upstream files as data from Baseline's fixed GitHub repository at an explicit immutable commit. It never executes an upstream generator or imports remote scripts during synchronization. The root EmDash source checkout continues using its existing CMS skill synchronization tools; it has no generated static managed-file receipt.

New projects record `https://github.com/Vermeulen-Solutions/baseline` as their source. The current generator contract and synchronization helper also accept the exact historical URL `https://github.com/Vermeulen-Solutions/emdash-baseline`. These are two names for the same trusted upstream, not configurable repositories; forks, other owners/hosts, URL suffixes and query strings are not accepted. Downloads always use the canonical `baseline` path at the requested immutable commit, regardless of the recorded name. Validation and updates preserve the original provenance record rather than rewriting generation history.

Existing sites should review and adopt the updated self-contained `scripts/sync-baseline.mjs` through their normal staged update process. The helper adds no new module/file requirement. Older helper copies still use the historical download path; if that path is unavailable, a reviewed manual helper update is needed first. Do not change an older site's provenance URL alone and expect its older validator to understand the new name.

```sh
npm run sync:baseline -- --ref <40-character-Baseline-commit-SHA>
# Review .baseline/updates/<SHA>/stage.json and files/ against your working tree.
npm run sync:baseline -- --apply <same-SHA>
npm run verify
npm run build
npm run check:dev-tools
```

Stage before applying. Files are eligible only if present in the site's installed managed-file inventory and classified as shared or client-calibrated. A Baseline file a site took by hand, without a record in `.baseline/managed-files.json`, is never staged and silently stays at the version taken; `fleet:status` then reports its skill or helper as differing. Copy the release's version and add its record (`source`, the `sha256` of the release bytes, `ownership`, `lastUpdateCommit`) so later syncs update it. New upstream paths, packages, npm scripts, profile IDs and specialist skills cannot enter via this command. Routes, content, site settings, the site-owned Base layout and Sveltia's repository/auth configuration are excluded. Structural additions require a reviewed generator migration; dependency changes require a separate package and lockfile review. This ceiling intentionally favors bounded updates over silently adopting future upstream capabilities.

Apply preflights all paths and hashes. Symlinks, traversal, altered staged bytes, metadata drift or local edits made after staging stop the apply. A file changed locally since generation or its last successful update is a conflict: the local file remains, and the incoming version stays under `files/` for manual comparison. Other eligible files can apply. There is no force-overwrite or automatic text merge. Keep your calibrated `global.css`; merge only relevant upstream changes and run token audits. A deleted local file is also a conflict, not resurrected.

A managed file whose source no longer exists at the incoming commit (Baseline retired or moved it) does not stop the update: staging lists it under `retired` in `stage.json`, with `present` saying whether the site still has it, and stages everything else. Apply never deletes it. While the site keeps the file its record stays and each update reports it again; remove it as `npm run update:plan` describes (the retired list above), and the next apply drops the record (`lastSync.retired` shows `record: removed`). A site whose installed helper predates this stops on such a file instead (`Upstream <file>: HTTP 404`); adopt the current `scripts/sync-baseline.mjs` first.

The comparison is whole-file base/local/incoming hashes, not a textual three-way merge: even edits on different lines of the same shared component are proposed for manual review. These proposals live in `.baseline/updates/<SHA>/`, not the Git index. Apply can exit successfully with conflicts preserved; check the returned conflict list before treating an update as fully adopted.

The tracked managed-file receipt records per-file update commits and `lastSync` with applied/conflicting paths. The original generation source remains intact in `baseline.config.json`. Exact starter art-gate exceptions are advanced only for unchanged infrastructure files whose old hashes matched; local client changes never receive new exemptions. Review those exception changes alongside source.

Commit the source changes, managed receipt and applicable exception updates after verification. `.baseline/updates/` is ignored local review material; it contains no credentials. To retry a revision after manual reconciliation, remove only its specific staging directory and stage again; unchanged conflicts continue to be reported because their recorded base hash is intentionally preserved.

The generated `upstream-update.yml` is a manual, read-only workflow: supply a SHA, then download the proposed patch and stage/conflict report. It applies eligible files only in its disposable checkout and runs full verification. It never pushes or opens a PR automatically. Review conflicts even when the verified subset passes; a green run does not imply every proposed file was applied. Run local synchronization to reproduce and inspect the proposal before committing. Normal CI checks all visual source so newly committed visual work cannot bypass the Art Direction Record.

The root Baseline weekly update workflow similarly produces a dependency patch after verification, rather than directly pushing to `main` or suppressing failures. CMS skill updates remain explicit, staged operations documented in `docs/skill-synchronization.md` in the full EmDash repository.
