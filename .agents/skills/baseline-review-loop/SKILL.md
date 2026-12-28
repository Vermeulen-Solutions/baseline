---
name: baseline-review-loop
description: Maintainer-only evaluation harness for Baseline's browser review workflow (Phase A) and design output plus feedback fidelity (Phase B) using three isolated agents, cropped section screenshots, automated audits, and dual-assessment design critiques. Exclude from client sites.
---

# Baseline review loop (maintainer-only)

Run autonomous, bounded evaluation iterations against `npm run design:review` and Baseline's design skills without paying the cost of a full end-to-end site build on every pass. This skill stays maintainer-only inside the Baseline repository ([CONTRIBUTING.md](https://github.com/Vermeulen-Solutions/baseline/blob/main/CONTRIBUTING.md), `CONTRIBUTING.md` in a Baseline checkout) and is never distributed to client sites.

## When to read which reference

| Read when | Reference |
| --- | --- |
| Running Phase A: Studio Shell v3 controls, Silent Defect Recall Check (`clipped-text`, `stuck-invisible`, `squeezed-column`, `upscaled-image`, `unready-canvas`, and `#diag-pop` `Jump` / `Pin`), Agent Responsiveness & Turnaround Check (`Agent ready` heartbeat, fast-path `apply-copy` / `apply-focal` / `apply-token --scope`, and `Send -> wake / ack / progress / resolve` timings), Studio UX & Ergonomics Rubric, Cross-Feature Real Designer Journey (`#1`, `#2`, `#3`, `#4`, `#5`, `#7`), Shell Chrome Screenshots, Agent Handoff Clarity Audit, Footprint Telemetry, SSE `/__review/events` sync, and `wait` protocol verification | [references/phase-a-workflow-script.md](references/phase-a-workflow-script.md) |
| Running Phase B: design quality, per-section screenshots, design critiques, and Owner feedback fidelity | [references/phase-b-design-evaluation.md](references/phase-b-design-evaluation.md) |
| Compiling the end-of-iteration findings report before opening a fix pull request | [references/report-template.md](references/report-template.md) |

Also read [design iteration](../site-art-direction/references/design-iteration.md) for the canonical `npm run design:review` workflow and [design critique](../new-site-workflow/references/design-critique.md) for running the dual-assessment critique cleanly without relying on automated checks alone.

## Safety boundaries and iteration gate

- **Workspace isolation:** Never edit `C:\dev\emdash-baseline` directly during a trial run. Copy frozen trial fixtures into fresh directories under `C:\dev\baseline-trials\` and apply resulting Baseline fixes only inside an isolated Git worktree created from `main` on its own branch.
- **No `node_modules` junctions:** Install dependencies cleanly or copy a non-junctioned baseline trial fixture when spinning up an iteration folder.
- **Human gate per iteration:** Stop after every single iteration with the structured report and open pull request for owner review and merge before launching the next round. Never chain multiple unmerged fix iterations together automatically.
- **Public repo hygiene:** Keep client site names, private domains, routes, and outside studio references completely out of Baseline commits, skills, fixtures, and reports.

## Three-agent separation and Antigravity Orchestrator setup

Keep the three roles strictly isolated across separate agent contexts so the Implementer cannot read the Owner Persona script and the Owner Persona evaluates only rendered browser output. When running under Antigravity Orchestrator, assign **Gemini Neon 4 high** to Orchestrator and **Gemini Hydrogen 4 high** to Implementer:

| Role | Model / Tooling | What it sees | Owns |
| --- | --- | --- | --- |
| **Orchestrator** | Antigravity Orchestrator (**Gemini Neon 4 high**) | Baseline repo worktree, trial folder, metrics scripts, screenshots | Cloning frozen checkpoint fixtures, starting/stopping `BASELINE_SOURCE_LOC=1` Astro + `design:review` servers cleanly by PID, dispatching turns, capturing per-section screenshots and metrics, enforcing round caps, compiling the iteration report, and opening the fix PR in a worktree |
| **Implementer** | Isolated subagent (**Gemini Hydrogen 4 high**) with shell and file tools | Only the active trial site folder and Baseline's checked-in `.agents/skills/` (never the Owner Persona card or rubric) | Writing or revising concepts/sections, waiting on `npm run design:review -- wait`, processing pinned comments (`list`, `ack`, code edits, `resolve`, `reply`), and logging skill or CLI friction |
| **Owner Persona** | Built-in `browser` subagent | Only `http://127.0.0.1:<port>/__review/shell?path=/&dual=1` and the Phase A script or Phase B persona card | Operating the live Studio Shell v3 UI (`Dual | Full | 1440 | 768 | 390`, `Tune` toggle, `Inspect` popover, floating mode pill `Comment | Remix | Edit text`, and docked right inspector tabs `Notes`, `Harness`, `Remix`, `Layers`) |

Owner Persona runs inside the built-in browser subagent with zero filesystem, terminal, or code access.

## Checkpoint workflow (skip full Stage 1–7 setup)

Do not replay Stages 1 through 7 from scratch unless the iteration goal explicitly calls for a greenfield rehearsal. Instead start each run from a fast frozen checkpoint:

1. **Choose Phase A or Phase B.** Phase A targets `design:review` mechanics and takes roughly 5–10 minutes per iteration against a frozen post-Stage-4.5 checkpoint. Phase B evaluates visual quality, responsiveness, and feedback fidelity starting from Stage 4 concepts or a Stage 5 seed section using rotating compact briefs.
2. **Provision a clean run directory.** When reusing a frozen fixture, first sync updated runtime files (`scripts/design-review.mjs`, `scripts/design-layout.mjs`, and the entire `scripts/lib/` directory recursively — including `scripts/lib/layout-grammars/` alongside `review-context.mjs`, `review-shell-client.js`, `review-shell.css`, `review-shell.mjs`, `review-overlay.js`, `review-overlay-dom.js`, `review-overlay-stress.js`, `review-overlay.css`, `review-store.mjs`, `review-learnings.mjs`, `review-overview.mjs`, `review-variants.mjs`, `review-capture.mjs`, `design-system-color.mjs`, `design-system-fluid.mjs`, and `design-system-lanes.mjs` — plus updated skills/references) from `main` into the seed so the run exercises current code. Then copy the frozen fixture without junctioning `node_modules` (on Windows, use root-qualified `robocopy /XD "<seed>\.astro" "<seed>\dist"` so `node_modules\**\dist` packages stay intact), pick an unused local port pair (for example `4327` for Astro and `4527` for `design:review`), launch each server as a persistent background daemon task (`IsDaemon: true` so shell exit does not terminate child processes; record PIDs in `server-pids.json`), and confirm both ports answer before spawning the Owner Persona or Implementer. Close daemon tasks cleanly at the end of the run and verify both ports have zero `LISTENING` sockets via `netstat`.
3. **Run before-metrics on Phase B (and sanity checks on Phase A).** Capture cropped screenshots of individual headers, sections, footers, and cards at 1440px and 390px using `npm run review:capture-sections` (on `static` or `static-sveltia` trial fixtures, where client `package.json` intentionally omits `review:capture-sections`, run `node C:\dev\emdash-baseline\scripts\capture-sections.mjs` from the trial directory instead; both hide `astro-dev-toolbar` automatically during captures), alongside `npm run audit:ui -- --base <origin> --routes <routes> --widths auto`, `npm run audit:composition -- --base <origin> --routes <routes>`, `npm run check:quality -- --base <origin> --routes <routes>`, and dual-assessment critique reports under `audit/critique/`. Note that `audit:ui` and `check:quality` findings targeting `astro-dev-toolbar` alone on a `BASELINE_SOURCE_LOC=1` dev server are dev-toolbar artifacts rather than site defects.
4. **Execute bounded review turns.** Let the Implementer enter `npm run design:review -- wait` (verifying Studio Shell flips to **`Agent ready`**), dispatch the Owner Persona to `/__review/shell?path=/&dual=1` to inspect and click **Send** (note: in `Dual` mode the `1440px` pane is scaled to fit beside the `390px` phone pane and `320px` inspector rail, so frame-relative selectors or switching to `Full` keep pointer clicks accurate; all outer rail panels render at 100% scale), wake the Implementer to follow the Fast Inner-Loop protocol (immediate `ack` + `progress "<step>"`, deterministic `apply-copy` / `apply-focal` / `apply-token --scope` for mechanical pins, fast `check:css` + `lint:templates` between HMR rounds, and `resolve` on every pin including `kind: "remix"`, `kind: "insert"`, `kind: "reorder"`, and `kind: "tune"`), record `turnaround` timings (`Send -> wake`, `Send -> ack`, `Send -> first progress`, `Send -> resolve`), then send the Owner Persona back to grade fixes live (`Round 2`, max 2 review rounds per iteration unless an explicit blocker calls for 1 extra verify pass).
5. **Run after-metrics, build and mount visual diff page, close processes, and deliver gate outputs.** Re-run `npm run review:capture-sections` (or `node C:\dev\emdash-baseline\scripts\capture-sections.mjs` on static fixtures) and the automated metrics, generate and mount `<run>/compare.html` (`npm run review:capture-sections -- --compare <run>/crops-before <run>/crops-after --comments <run>/audit/review-comments.json --out <run>/compare.html`), verify `<run>/compare.html` loads cleanly in headless Chromium, stop the dev/proxy/preview servers (`432x`, `452x`, `4399`) and verify zero `LISTENING` sockets on those ports, and leave `<run>/compare.html` mounted over loopback HTTP (via `npm run review:capture-sections -- --serve <run>/compare.html --port 4412`, or `npx --yes serve <run> -l 4412` as a daemon) linking `http://127.0.0.1:4412/compare.html` at handoff so the owner can open it directly in the built-in browser (where `file://` URLs show raw HTML source). The upgraded `compare.html` defaults to `Changed only`, lists per-pair **What changed** pin/delta callouts, and offers a `Diff overlay` mode highlighting changed pixels. Run the post-run meta-audit below, compile [the iteration report](references/report-template.md), implement agreed Baseline fixes in a dedicated worktree PR, verify cleanly, and stop for owner review.

## Post-run meta-audit and owner input gate

At the end of every iteration, before finishing the report and opening the PR gate, the Orchestrator audits the harness itself across four areas without modifying `baseline-review-loop` automatically (harness updates stay proposed in the report so the rubric never silently weakens itself):

1. **Owner Persona & live `Checks` recall vs. objective audits (Silent Defect Recall Check):** compare what Studio Shell's live `Checks` pill (`#diag-pop`) and the browser Owner Persona flagged against `npm run review:capture-sections` (`clipped-text`, `squeezed-column`, `stuck-invisible`, `horizontal-overflow`, `broken-image`, `shader-not-ready`), `audit:ui`, `audit:composition`, `check:quality`, and the design critique, noting any silent defect where `Checks OK` stayed green while a defect existed (false negatives) as well as any low-value churn (false positives).
2. **Metric gaps in `capture-sections.mjs`:** record any visual or structural defect noticed in crops or design critique that `evaluateSectionMetrics()` inside `scripts/capture-sections.mjs` does not measure yet.
3. **Orchestrator and fixture friction:** record server startup/shutdown snags, Windows PID cleanup issues, port collisions, slow fixture copies, or `design:review -- wait` timing hiccups.
4. **Role-isolation integrity:** confirm the Implementer saw only the trial directory and checked-in skills and that the Owner Persona operated strictly through the browser UI.

Close every iteration handoff by mounting `<run>/compare.html` over loopback HTTP (`http://127.0.0.1:4412/compare.html` via `npm run review:capture-sections -- --serve <run>/compare.html` or `npx --yes serve <run> -l 4412`) and asking the owner these three questions:

1. **Calibration:** Looking at `<run>/compare.html`, what did the Owner Persona miss or over-flag compared to what you would have pinned yourself?
2. **Harness tweaks:** Which of the proposed rubric, metric, or skill changes do you want folded into the fix PR before merging?
3. **Next run:** After merge, repeat the current phase, move to the next phase or brief, or change a fixture or model?
