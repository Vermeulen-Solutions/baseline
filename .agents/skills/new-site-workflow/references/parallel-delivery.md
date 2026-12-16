# Bounded parallel delivery

Use when the user or applicable project guidance has authorized delegation and independent work would help. This is a coordination recipe, not a requirement to create agents, use another model, duplicate a brief or pause at another checkpoint. Keep the selected profile, existing decisions and agreed release endpoint.

## Split work by dependency and owner

Commit the shared foundation (tokens, content schema, base types and layouts) on the integration branch first so parallel workers build against one settled revision instead of guessing interfaces.

Decompose the remaining work into dependency-ordered vertical slices: each slice delivers a callable route, component or workflow end to end rather than an uncallable type-only or helper-only file that nothing exercises yet.

| ID | Title | Blocked By | Parallelizable? | Owned Paths | Acceptance Check |
| --- | --- | --- | --- | --- | --- |
| S1 | [vertical slice] | — | yes | `src/pages/example.astro` | [command and expected result] |

| Work | Can progress independently | Waits for |
| --- | --- | --- |
| Content/schema planning | Route inventory, entity lifecycle, editing needs, realistic draft copy and evidence gaps in separately owned outputs | Shared field/URL decisions before dependent templates bind them |
| Route metadata and navigation planning | Search intent, title/description drafts, canonical/redirect requirements and existing-menu review | Settled route identities and authoritative facts before implementation |
| Direction and shared primitives | Representative concepts, token mapping, native component contracts and calibration under one writer | Known content shapes and the selected direction before broad rollout |
| Sibling route implementation | Separate route files using accepted shared contracts | Stable tokens, field/prop contracts, content ownership, read-back verification and representative-route proof |

While a consequential choice or build is pending, continue work that does not depend on its outcome. A route's copy draft may proceed while primitives are calibrated; sibling pages must not independently invent competing token systems or schemas to avoid waiting. Give uncertain upstream work a planning/read-only output until its implementation contract is settled.

### Collision files and media fan-in

Assign one explicit owner on the integration branch for Baseline collision files so parallel branches never conflict on shared registries: `package-lock.json`, `seed/seed.json`, `src/styles/global.css`, `src/content.config.ts`, `src/live.config.ts`, `astro.config.mjs`, `AGENTS.md` and `profiles/manifests/*`.

Route all media preparation and uploads (`media:prepare`, `media:upload`, `design:icons` / `CREDITS.md`) through a single coordinator or media owner. Parallel workers consume the verified IDs or `src/assets/` paths after read-back confirms the stored files and dimensions; confirm that schema, generated types and uploaded media read back cleanly before dependent code workers wire templates against them.

## Issue a small work packet

Use the existing brief or tracker plus a short assignment: intended result; one owner; exact writable paths or isolated instance; authoritative inputs and versions (including the current `PRODUCT.md` and the `AGENTS.md` Art Direction Record); dependencies; expected output and acceptance evidence; and explicit exclusions. State in every worker brief: stop and report instead of editing if a file outside the owned paths must change. The writer reports changed paths, source revision/contract used, checks actually run and remaining assumptions. Do not copy credentials, private session state or an entire project history into the handoff.

### Worktree isolation and single-host safety

Give each concurrent code writer its own Git worktree and branch (`git worktree add`). Never symlink or junction `node_modules` into a worktree: Windows junction/lock hazards and differing package trees corrupt installs across workspaces. Run `npm ci` inside a worktree that executes local checks, or keep stateless file edits without local builds until integration.

Assign each concurrent dev or preview server a distinct `PORT` (avoiding collisions on `4321` and `4332`). Serialize local SQLite writes, Playwright browser runs and full production builds on the integrated branch rather than running them simultaneously against shared files or ports.

Use one writer per shared file, database instance and canvas document. Other agents can inspect and return a proposed change, or write a separately owned draft. Separate page IDs in the same canvas do not imply safe concurrent document writes. Integrate schema, shared CSS/component and navigation changes through their assigned owner; do not let agents overwrite each other's fixes. Reacquire current targets after another writer's completed batch.

## Validate, repair and integrate

1. **Audit branch scope before merging:** run `git diff --name-only <base>..<worker>` (or `node scripts/check-branch-scope.mjs --base <base> --head <worker> --allow "<glob>"` when installed) on each worker branch and refuse unexpected writes to shared or unowned files.
2. **Merge and clean up:** integrate clean slices onto the integration branch, then remove finished worktrees (`git worktree remove`) and temporary branches.
3. **Blind read-only validation wave:** run an independent read-only check against the integrated diff and rendered routes before declaring completion. Give the validator only the scope, acceptance commands, diff and live routes — withhold the producer's reasoning, transcripts and pass claims so the validator reproduces and runs every `Acceptance` command fresh rather than confirming producer summaries.
4. **Batched repair:** collect the full set of validator findings and fix them in one coherent batch on the integration branch, then rerun affected checks and verification together.

The coordinating agent checks each result against current source and the agreed contract, resolves conflicts, and inspects the real integrated routes. Worker success is evidence for its bounded task; it does not establish cross-page consistency, editor round trips or release acceptance. Recheck affected consumers when a shared contract changes, and tell dependent writers which revision supersedes their input.

Freeze source writers before final verification and release. Merge the intended batches, run the installed checks (`verify`, `build`, `audit:html` where applicable) and browser/editor evidence against that integrated state, then complete the authorized commit/push/deployment endpoint. If source changes after a check, rerun the affected evidence. Keep unresolved human decisions visible while continuing independent authorized work; a queued task or running build is not a completed deliverable.

## Sequential fallback

When Git worktrees or parallel sub-agents are unavailable, execute the same dependency-ordered vertical-slice table sequentially as one slice per commit on a single feature branch, running each slice's acceptance check before starting the next slice.
