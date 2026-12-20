# Express track

Read this when the track decision in `SKILL.md` selects Express. Express runs the same stages, specialists and CLI gates as Standard; it only consolidates open decisions into up to three checkpoints. The decision and question policy is in [decisions-and-release.md](decisions-and-release.md).

## Express defaults

Present the defaults below briefly at the checkpoint they belong to and record approved versus assumed decisions in the established context home; keep the selected visual direction and density with the Art Direction Record in `AGENTS.md`. Defaults are revisable, not approval claims:

- Recommend `static` when developers/agents own file edits. Ask about editing needs before selecting a browser CMS or relational platform; record the selected profile.
- Use the brief/content language as a labeled assumption. Resolve ambiguity or extra locales before committing to URL/schema structure.
- For a new site, compare two or three structurally distinct directions side by side at the concept checkpoint, as `AGENTS.md` and Stage 4 require, and say which one you recommend from the brief and why; preserve supplied identity in all of them. Express shortens the decision around the comparison, not the comparison itself, because a single direction gives the owner nothing to choose against. A small refinement of an accepted direction needs no new comparison. Explain lane names in everyday terms.
- Use **shared layout spacing** and calibrate density from the brief/reference; assume **balanced** density when no cue exists. Explain that the gaps adapt to screen size and remain locally adjustable. Do not ask users to opt into a CSS policy. Ask about compact/balanced/spacious feel only if it affects an unresolved visual decision.
- Compose native primitives, editorial flow and progressive enhancement: keep core navigation, `<details>`, `<dialog>`, popover and forms zero-JS, encourage progressive-enhancement visual behaviours (`src/lib/behaviours.ts`) per tier, and build the required scripted motion when `Motion Tier: impression` (`impression-motion.md`). No third-party tracking by default; discuss it when measurement is requested.
- Use real supplied content or explicitly marked local drafts. Identify the owner of missing material; do not publish filler or assume draft/legal approval.
- Keep all verification gates and honest evidence. A local verified build is the delivery default until deployment is authorized; deferred manual/editor acceptance stays recorded.

When the work is split between two sessions ([start-and-build-out.md](start-and-build-out.md)), the start covers Checkpoints A and B and, from Checkpoint C, only the shell, the home page's first screen with its feature, two sections and `audit/blueprint.md`. The build-out is the rest of Checkpoint C.

Assess complexity beyond the `<= 6` route / `<= 3` collection / single-locale heuristic: count route archetypes separately from repeated entries and consider migrations, roles, relationships, integrations, authentication/payments and translation. Move to Standard when these warrant it and explain why. Express consolidates decisions; it does not waive modeling, quality or editor acceptance.

## Checkpoints

Execute the same specialist skills and CLI gates as Standard (`check:art-direction`, `design:tokens`, `audit/component-calibration.md`, `verify`) with **up to three consolidated checkpoints**, using the decision policy and defaults above. Each stage reference still governs its stage: read it when the checkpoint reaches that stage.

1. **Checkpoint A (Stages 1–3 — Brief, Platform & Content Schema):**
   - Follow Stages 1–3 in [brief-platform-content.md](brief-platform-content.md#stage-1-establish-the-brief-and-evidence): document the brief and route rationale in the established context home, choose the Platform Profile in [Stage 2](brief-platform-content.md#stage-2-platform-hosting--architecture-decisions), then follow its [Stage 3](brief-platform-content.md#stage-3-model-content-and-routes) content branch. Draft the representative pages' words here with [copywriting.md](copywriting.md) and [copy-voice.md](copy-voice.md) open. Link the actual route inventory. On static profiles define native Zod schemas and routes; only EmDash uses CMS specialists and the SQL budget.
   - **Checkpoint A Handoff Prompt:**
     > **Express Checkpoint A Complete: Brief, Platform & Content Schema Ready**
     > - **Platform Profile & Hosting:** [static / static-sveltia / emdash; chosen host]
     > - **Collections & Routes:** [List collections and routes]
     >
     > Next is **Checkpoint B (Stages 4–4.5: Art Direction & Component Calibration)**.
     > **Visual direction:** [Recommend one direction from the brief in plain language, with its density and shared spacing defaults; judged references and the side-by-side comparison of two or three directions follow at Checkpoint B. References are found by the agent; ask only for identity information that changes the direction.]
     > - **Look and feel:** [For example: clear and restrained, warm and editorial, or bold and technical; connect the recommendation to this site's audience.]
     > - **Spacing:** Shared responsive defaults, with [brief-led density; balanced if unspecified] and [any deliberate layout exceptions].
     > - **Missing input:** [Ask only an unresolved brand/reference or density question; otherwise record the recommendation/assumption and continue.]

   Include the **Layout spacing choice** explanation from [art-direction-and-calibration.md](art-direction-and-calibration.md#layout-spacing-choice-standard-and-express) in this same handoff. Express uses shared defaults unless the brief or user calls for custom spacing; do not add a separate technical question or checkpoint.

2. **Checkpoint B (Stages 4–4.5 — Art Direction & `/_styleguide` Calibration):**
   - For a new site or a significant redesign, first run the required [reference research](../../site-art-direction/references/reference-research.md) (at least eight candidates captured and scored, at least three selected above the bar) and gather material + build the [world](../../site-art-direction/references/world-building.md) via `npm run design:world` (`Sources` and `audit/world/faces.md`, inventory, source object, decisions), then run the concept comparison from [Stage 4 in art-direction-and-calibration.md](art-direction-and-calibration.md#stage-4-set-the-art-direction): two or three structurally distinct directions side by side, with your recommendation, and one selected before tokens are written. Skip it only for a small refinement of an accepted direction.
   - Then run `npm run design:tokens -- --init-client --lane <lane>` (or `--seed-accent <hex>`). `--init-client` applies the lane, saves the tokens, writes the record and the calibration table and prunes the starter exceptions in one step; on a site that already has its own tokens, use `--lane <lane> --write --write-record --write-calibration` instead so nothing is pruned. Rewrite `## Art Direction Record` in `AGENTS.md` with the chosen direction (the record `--init-client` writes holds the lane's generic defaults under a marker comment, and `--require-record` fails until the record is the site's own and the comment is deleted) and refine the tokens in `src/styles/global.css`, pass `npm run check:art-direction -- --require-record --require-references` (`--require-record` alone applies only to small refinements of an accepted world), and calibrate primitives on `/_styleguide` (`audit/component-calibration.md`).
   - **Checkpoint B Handoff Prompt:**
     > **Express Checkpoint B Complete: Art Direction & `/_styleguide` Calibrated**
     > - **Art Direction Gate:** [Actual command and result; the saved record and passing gate do not imply user approval.]
     > - **Contrast, tokens and specimens:** [Report the actual checks, results and unresolved limitations; automated checks are not accessibility certification.]
     >
     > Next is **Checkpoint C (Stages 5–6: Full Route Assembly, Design Critique & Verification)**.
     > [Continue authorized implementation; offer the preview for inspection without requiring a continuation reply.]

3. **Checkpoint C (Stages 5–6 — Route Implementation, Critique & Full Verification):**
   - Read [Stage 5 in build-verify-launch.md](build-verify-launch.md#stage-5-implement-representative-pages) before the first page: each representative page gets its section-by-section pacing blueprint and its rows in the table `### Texts that can be longer` before any markup is written. When a page includes tabs, disclosures, drawers, or async media swaps, read [interaction-motion.md](../../astro-site-design/references/interaction-motion.md#interruption-test-protocol) and [refinement-passes.md](../../astro-site-design/references/refinement-passes.md#craft-floor) before coding those controls. Then implement public routes using the selected profile (native `getStaticPaths()`/`render()` for static; `<Base content={{...}}>` + `{...entry.edit.*}` for EmDash), run the passes in [design-critique.md](design-critique.md#stage-5-first-raise-each-representative-page-to-its-references) (the comparison pass per representative page, beside its references on a sheet, with five additions built and recorded and `npm run check:art-direction -- --require-comparison` passing; then screen-by-screen `npm run design:look -- --check` on `audit/look/look.md`; then the dual-assessment critique per representative page saved to `audit/critique/<slug>.md` — e.g. `audit/critique/home.md` — and verified with `--require-critique`, the refinement verbs its findings call for, then `polish`; [Stage 6](design-critique.md#stage-6-the-full-route-set) per route family), then run [Stage 6 checks in build-verify-launch.md](build-verify-launch.md#stage-6-complete-and-verify): `npm run verify`, `npm run build` and `npm run check:dev-tools` on every profile, `npm run check:quality`, `npm run audit:ui` and `npm run audit:composition` (no floor finding) against the served build, plus `npm run audit:html` against that fresh build on EmDash and `npm run search:index` with its browser acceptance when search was chosen at Checkpoint A. Report the Stage 6 handoff with actual acceptance and any remaining launch work.
