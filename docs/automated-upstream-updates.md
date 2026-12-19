# Reviewed upstream maintenance

Baseline maintenance workflows produce verified proposals for review. The root upstream review runs weekly; when dependency, third-party skill or Sveltia CMS pin updates pass verification, it opens or updates a Pull Request on `automation/upstream-update` (or an Issue if Pull Request creation is restricted by repository policy) pointing to review documentation, package changes, skill diffs and the pin change. [Renovate](#renovate-pinned-packages-and-github-actions) proposes the exact-pinned packages, GitHub Actions and workflow Node versions that the weekly review leaves alone, and the same workflow proposes [tooling and security updates in site repositories](#renovate-for-site-repositories). Generated static profile maintenance workflows remain manual and read-only.

## Root Baseline dependency and skill proposals

The root [upstream-update.yml](../.github/workflows/upstream-update.yml) runs every Monday at 08:37 UTC and supports manual dispatch:

```sh
gh workflow run upstream-update.yml --repo Vermeulen-Solutions/baseline
```

It installs the existing lockfile with `npm ci --no-audit --no-fund`, proposes in-range dependency changes with `npm update --save --no-audit --no-fund`, checks third-party skills with `npm run sync:upstream-skills`, moves the Sveltia CMS pin (below), then proves the resulting lockfile with another clean `npm ci`. It leaves exact version pins alone: [Renovate](#renovate-pinned-packages-and-github-actions) proposes those.

The candidate checkout runs `npm run verify`, `npm run build`, and `npm run test:profiles`. Root verification includes script syntax, art direction, token audits, unit tests, Astro typecheck and the applicable schema budget preflight. Both generated static profiles receive independent installation, verification, builds and HTTP checks. The workflow does not fabricate a SQLite dummy table or run screenshot regression.

The final steps upload `upstream-dependency-review` containing `upstream-update.patch` from `git diff --binary`. When all verification checks pass and updates are proposed, the workflow stages the updates on `automation/upstream-update` and opens or updates a Pull Request with verification evidence and review guidelines. If GitHub Actions PR creation is restricted under repository settings, it opens an Issue instead. An unchanged candidate produces an empty patch and creates neither a branch nor a notification.

Inspect the Pull Request (or download the artifact from the Actions run), review changelogs against [starter meta-review](starter-meta-review.md) and [skill synchronization](skill-synchronization.md), and merge when satisfied. Failed candidate runs remain proposals, upload diagnostic artifacts, and do not open a Pull Request.

## Renovate: pinned packages and GitHub Actions

`npm update` moves only packages declared with a range. Most of Baseline's direct dependencies are exact pins, so previously they moved only when someone ran `npm run check:upstream` and acted on it. The same was true of the action versions and the `node-version` in workflows.

[Renovate](https://docs.renovatebot.com/) now proposes those. It runs self-hosted from [renovate.yml](../.github/workflows/renovate.yml) with the repository config in [renovate.json5](../.github/renovate.json5):

- **What it proposes:** exact-pinned npm packages (patch and minor), GitHub Actions and the Node version in workflows, including the workflow templates under `profiles/`. Ranged packages, transitive updates, third-party skills and the Sveltia pin stay with the weekly review above; Renovate only reports the majors of ranged packages. The `engines` range and the reviewed `overrides` are left alone.
- **When:** new pull requests open on Mondays (UTC), only for releases at least three days old. The workflow runs twice a day (03:23 and 15:23 UTC) so open pull requests are rebased and Dependency Dashboard ticks are acted on. GitHub can start scheduled runs hours late, so the window covers all of Monday: a morning-only window was missed when the 06:00 run started near 15:00. At most five Renovate pull requests are open at once, with no hourly cap on opening them. To get proposals at another time, tick them on the dashboard or run the workflow by hand.
- **What waits for you:** major updates and every EmDash update (`emdash`, `@emdash-cms/*`) are listed on the **Dependency Dashboard** issue and open a pull request only when ticked there. An EmDash pull request carries a reminder to write the upgrade guide and rehearse the database migrations first.
- **Security fixes (decided 2026-12-08):** Renovate reads the OSV vulnerability database as well as the repository's Dependabot alerts, because GitHub's alerts missed three minimatch advisories that OSV listed. Each fix opens its own pull request at once, labelled `security`, at the lowest fixed version, without waiting for Monday, the three-day release age or a dashboard tick. It also reaches what the rules turn off, so a vulnerable `overrides` entry gets a proposal; its change note tells a site to raise the same entry rather than install the package.
- **Held back, with the reason in `renovate.json5`:** TypeScript stays on 6 (decided 2026-11-30). `@astrojs/check` 0.9.12, which runs `astro check`, accepts only TypeScript 5 or 6, and `@typescript-eslint/*` 8.75.0 only `<6.1.0`, so npm cannot install 7 beside them. When both accept 7, remove the rule and tick TypeScript 7 on the dashboard; `npm run check:upstream` keeps listing it meanwhile.
- **Grouping:** EmDash packages move together, the Astro packages move together, lint and type tooling share one pull request, and GitHub Actions share one.
- **Change notes:** CI requires a standards change note for anything sites receive. After updating the files and before committing, Renovate runs `node scripts/dependency-note.mjs`, which writes `standards/changes/deps-<branch>.md`: what moved, the platforms from `profiles/dependency-inventory.json`, and the `npm install --save-exact` command a site runs to follow. Updates that touch only CI workflows get no note, because CI asks for none. The script uses Node built-ins only, because Renovate's clone has no `node_modules`.
- **Certified runtime versions:** Astro, its adapters and React are versions a standards release certifies. Merging their pull requests moves Baseline ahead of its last release, which the self-audit accepts because the note names each exact version (`packages:`); the next release certifies them and sites take them then. See [runtime versions between releases](standards-releases.md#runtime-versions-between-releases).
- **Checks:** Renovate pushes as a GitHub App, so its branches start the normal `Design and build checks`. Nothing merges automatically; review each pull request and its linked release notes as you would the weekly one.

### One-time setup

The workflow runs only in `Vermeulen-Solutions/baseline`, and only once a repository variable names the App, so merging it before the App exists does nothing. Sites created from the template copy the workflow and config, but neither runs there: the config is written for Baseline's maintainers, not for a site.

1. Create a GitHub App owned by the organization (Settings > Developer settings > GitHub Apps > New GitHub App). Turn off its webhook. Repository permissions: **Contents**, **Pull requests**, **Issues**, **Workflows** and **Commit statuses** read and write; **Checks** and **Dependabot alerts** read; **Metadata** read (always on). Workflows write lets it update action versions; Issues write lets it keep the Dependency Dashboard.
2. Install the App on the `baseline` repository. Add site repositories only when turning on the [site job](#turning-on-the-site-job).
3. Generate a private key. Add its full contents as the repository secret `RENOVATE_APP_PRIVATE_KEY`, and the App's client ID as the repository variable `RENOVATE_APP_CLIENT_ID` (Settings > Secrets and variables > Actions).
4. Run the workflow once as a dry run (`gh workflow run renovate.yml -f dry_run=true`) and read the log for the updates it found. Then run it without `dry_run`, or wait for the next Monday. The first real run opens the Dependency Dashboard issue.

To pause Renovate, disable the workflow (`gh workflow disable renovate.yml`); open pull requests stay until closed. This also stops the site job below.

## Renovate for site repositories

The same workflow has a second job, `sites`, that proposes updates in the site repositories. It runs in Baseline's public repository, so the runs themselves cost no Actions minutes; only the checks a private site repository runs on the pull request do, so each site gets at most one tooling pull request a week.

- **Which repositories:** every repository where the organization's Renovate App is installed, except Baseline. The job's global config, [fleet.json5](../.github/renovate/fleet.json5), turns on Renovate's autodiscover, which reads the App installation's repository list, so no site is named in this public repository. Installing the App on a site repository adds the site; removing it takes the site out. Every repository the App can reach gets the site preset, so install it on site repositories only.
- **Policy:** the shared preset [site.json5](../.github/renovate/site.json5). Sites carry no Renovate config of their own and get no onboarding pull request.
- **Which files:** the site's own manifests only. `audit/` and `.emdash/` are skipped: they keep records such as copies of package files from trials, staged checks and backups, which no build installs, and a security advisory against such a copy would otherwise open a pull request that changes only the record.
- **Held back until a standards release:** the certified runtime versions. That is Astro with its adapters and integrations (`@astrojs/*` except `@astrojs/check`), EmDash with `@emdash-cms/*`, its plugins, `@vermeulen.solutions/**`, `rolldown`, and `@cloudflare/kumo`, React and React DOM, and Node (`node-version` in workflows, `.nvmrc`). Major versions, the `engines` range and `overrides` wait too: they land in Baseline first and reach sites with a release. Tailwind is certified as a range (`tailwindcss` in `standards/manifest.json`), so updates inside that range are proposed. `tests/renovate-site-preset.test.mjs` fails when the manifest certifies an exact version the preset does not hold.
- **What it proposes:** minor and patch updates to everything else, such as lint and type tooling, Playwright, Wrangler, sharp and the GitHub Actions in the site's workflows. A range stays as written and only the lockfile moves, as `npm update` does; an exact pin moves to the new exact version.
- **When:** all of it in one pull request per site, `chore(deps): update site tooling`, opened on Mondays (UTC) for releases at least three days old. Outside Monday an open pull request is left alone, and it is rebased only when it conflicts, so the site's checks run about once a week for it.
- **Security fixes:** Renovate reads the OSV vulnerability database, so a site needs no Dependabot setting. Each fix opens its own pull request at once, at the lowest fixed version, labelled `security`, and it also reaches held packages: a security fix does not wait for a release. For a certified runtime package the pull request says so; check the fix against Baseline, and for EmDash rehearse the migrations first (`npm run db:export-d1`, then `npm run db:rehearse`).
- **No change notes:** a site has no `standards/changes/` and its CI asks for none. Change notes tell sites what Baseline changed; a site's own update needs only its pull request, which links each release's notes.
- **An exception for one site:** add `.github/renovate-site.json5` to that site's repository; Renovate merges it over the preset, and the exception stays private with the site. It is the only config file the job reads in a site, so a copy of Baseline's own `.github/renovate.json5` there is ignored.
- **Review:** nothing merges automatically. Where a site runs no checks on pull requests, run `npm ci`, `npm run verify` and `npm run build` in the site before merging, and record the update in the site's maintenance log as usual.
- **Optional site pull-request CI:** private site repositories often omit `design-checks.yml` to avoid spending paid Actions minutes and rely on local verification during fleet and standards updates (plus before merging Renovate pull requests). Teams that prefer automated checks on every pull request (including Renovate's weekly tooling and security proposals) can copy `.github/workflows/design-checks.yml` from this starter (or from `profiles/static/project/.github/workflows/design-checks.yml` for static sites) into the site repository; the shared preset caps tooling proposals at one weekly pull request to limit CI minutes.

### Turning on the site job

The job is skipped until the repository variable `RENOVATE_SITES` is set, so merging it changes nothing.

1. Install the organization's Renovate App on the site repositories (organization Settings > GitHub Apps > the App > Configure > Repository access > Only select repositories), keeping `baseline` selected. The App's permissions need no change.
2. Set the repository variable `RENOVATE_SITES` to `dry-run` and run the job (`gh workflow run renovate.yml -f target=sites`). Its log lists the repositories it found and, for each, the updates it would propose.
3. Set `RENOVATE_SITES` to `on`. The next Monday's runs open the first pull requests. Check the site repositories' Actions minutes after the first week.

To pause the sites alone, set `RENOVATE_SITES` to `off`; any value other than `dry-run` or `on` skips the job.

### Site repositories under another account

While the App is private, GitHub lets only the organization that owns it install it, so a site repository under a personal account is out of reach. Either:

- transfer the repository to the organization (simplest: one installation, and nothing changes in the job); or
- make the App public (App settings > Advanced; anyone could then install it, but it acts only where installed), install it on that account, and set the repository variable `RENOVATE_SITE_OWNERS` to a JSON list of the accounts, such as `["Vermeulen-Solutions", "other-account"]`. The job then runs once per account, each with that account's installation token.

## Sveltia CMS pin

The `static-sveltia` profile loads the editor from a CDN in `profiles/static-sveltia/project/public/admin/index.html`: an exact `@sveltia/cms@x.y.z` URL with a SHA-384 Subresource Integrity value. It is not an npm dependency, so `npm update` never sees it. `npm run check:upstream` reads the pinned version from that page and reports it under `pins` as `update-available` when npm's latest release is newer.

The weekly job runs `node scripts/sveltia-pin.mjs --apply`. It downloads the exact file the page will load from unpkg, refuses to continue unless jsDelivr serves identical bytes, computes `sha384-<base64>` from those bytes and rewrites three things together: the URL version and `integrity` attribute, the version named in the profile's `docs/sveltia-cms.md`, and the reviewed design-gate hash for the admin page in `audit/design-gate-exceptions.json`. It moves that hash only while it still matches the page it is replacing; a stale or hand-edited exception stops the update for a person to review. Any failure writes nothing. The pin change is then a proposal like every other: it reaches a Pull Request only after `npm run verify`, `npm run build` and `npm run test:profiles` pass, and the Pull Request shows the old and new script lines. Review the [Sveltia CMS releases](https://github.com/sveltia/sveltia-cms/releases) between the two versions before merging; Sveltia is still in beta and minor releases can change behavior.

To check or move the pin by hand:

```sh
node scripts/sveltia-pin.mjs --check
node scripts/sveltia-pin.mjs --apply
node scripts/sveltia-pin.mjs --apply --version 5.8.0
npm run test:profiles
```

Generated sites own their `public/admin/index.html`, so `sync:baseline` does not move their pin. The weekly change note tells a site to copy the new `<script>` tag (version and integrity together) and, when the page is otherwise unchanged, the new gate hash.

## Independent verification of the automation branch

The scheduled workflow now mints an installation token from the organization's Renovate GitHub App (`RENOVATE_APP_CLIENT_ID` / `RENOVATE_APP_PRIVATE_KEY`) when configured, so its pushes and pull requests trigger normal `pull_request` checks directly. If the App is not configured and the workflow falls back to `GITHUB_TOKEN`, GitHub may hold the proposal's `pull_request` checks ("Design and build checks") at "This workflow requires approval from a maintainer" until a maintainer chooses **Approve and run workflows** on the pull request; runs from this bot started without approval until 30 November 2026, and #228 was the first one held. The hold protects nothing here: the branch is in this repository, was produced by Baseline's own workflow, and the checks can only read the repository. Approve it, then review the checks and the diff as usual. Until someone approves it, the proposal has no `pull_request` checks. [automation-verification.yml](../.github/workflows/automation-verification.yml) stays available via manual `workflow_dispatch` (its daily schedule was retired once App tokens were wired in): it resolves the `automation/upstream-update` head and re-runs `npm run verify`, `npm run build` and `npm run test:profiles` on that exact commit through `actions/checkout` with an explicit `ref` and full history (`fetch-depth: 0`, like the producing run, because some unit tests read older commits of a file). It only acts while an open pull request matches the branch head unless dispatched with `force`.

The outcome is published as the `automation-branch-gate` commit status, which appears in the proposal's checks list and can be required in branch protection. Commit statuses are per commit, so a new force-push needs a fresh run and an unverified head stays visibly unverified rather than inheriting an earlier pass. The scheduled job is an independent execution of the same gate, not a stronger claim: scheduled workflows pause after 60 days without repository activity and can be delayed under load, and the producing run remains the first gate. Review the diff as before; this evidence does not replace changelog review.

## Generated static-site source proposals

Generated `static` and `static-sveltia` projects have a different [workflow template](../profiles/static/project/.github/workflows/upstream-update.yml). It is manual only and takes a full immutable 40-character Baseline commit SHA. It stages `sync:baseline`, applies eligible files in its disposable checkout, and runs `npm run verify`, `npm run build`, and `npm run check:dev-tools`.

Its `baseline-update-review` artifact contains the proposed patch, staged files and conflict report, and managed-file receipt. Local customizations remain conflicts; a green run can mean only the nonconflicting subset passed. Inspect `stage.json` and the receipt's applied/conflicting paths, then reproduce the review locally before committing. These workflows update bounded shared source and selected skills, not dependencies, client routes, content or admin settings. Review dependency upgrades separately with the site's own lockfile.

See [Baseline updates](baseline-updates.md) for staging, conflict handling, repository-rename compatibility and verification commands. Neither static profile runs EmDash skill synchronization, schema budgets or database fixtures.

## Explicit skill updates

Third-party skill updates (Impeccable and upstream EmDash mirrors) can also be checked and synced explicitly:

```sh
npm run sync:upstream-skills -- --check
npm run sync:upstream-skills
npm run sync:emdash-skills -- --check
npm run sync:site-skills -- --check
node scripts/sync-impeccable-skill.mjs --check
```

The EmDash/site helpers default to staging when invoked without `--check`; they do not silently replace managed skills. Follow [reviewed skill synchronization](skill-synchronization.md) for candidate review, exact-path conflict resolution, apply and recovery. Review Impeccable's provenance and license when intentionally refreshing its curated distribution. Static sites use their profile-filtered `sync:baseline` instead.
