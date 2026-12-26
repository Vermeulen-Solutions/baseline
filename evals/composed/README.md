# Composed, handoff, and minimal-load skill evals

This folder complements [`evals/skills/`](../skills/README.md) with multi-skill handoff, non-linear backtrack, scope-pushback, profile-boundary, example-guided, and minimal-load restraint evaluations. While `evals/skills/` tests whether one skill beats confusable siblings on a single prompt, `evals/composed/` tests what happens across skill boundaries:

1. **Minimal-load restraint (`minimal-load`):** Does a narrow request load only the matching specialist and its bounded context files instead of pulling in `new-site-workflow`, reference research, token calibration, or unrelated CMS skills?
2. **Cross-skill handoffs (`handoff`):** Does a multi-discipline request hand off cleanly between specialists in the right order without dropping either skill's stop gates or verification checks?
3. **Non-linear backtracking (`backtrack`):** When Stage 5 implementation exposes a missing data relationship or invalid Stage 4 asset assumption, does the agent backtrack to the affected stage without restarting Stage 1 discovery or wiping prior work?
4. **Scope pushback (`scope-pushback`):** Does the agent run `Reuse or cut first` before creating thin routes, redundant collections, or custom interactive widgets, presenting a simpler option alongside the requested build without silently dropping requirements?
5. **Profile boundaries (`profile-boundary`):** Do `static` and `static-sveltia` requests keep EmDash skills, SQL column-budget checks, and edit proxies out of the session?
6. **Example-guided judgment (`example-guided`):** Does the agent honor recorded `Site Anti-Patterns`, resolve brief-versus-reference contradictions with `[guess]` markers, and consult on-demand Good-vs-Bad contrast `examples/` instead of defaulting to template habits?

Like `evals/skills/`, this suite grades agent behavior without provisioning fixture repositories and sits alongside full end-to-end artifact builds in `npm run workflow:replay` ([workflow replay guide](../../docs/workflow-replay.md)).

## Structure

Each scenario lives in `evals/composed/<case-id>/`:

- `prompt.md`: YAML frontmatter (`id`, `category`, `profile`, `load`, `do_not_load`, and optional `examples`) followed by one realistic owner or developer request that never names a skill folder verbatim.
- `graders/routing-and-restraint.md`: Expected skills to load (in handoff order when multiple skills apply), skills that must stay unread with reasons, and context-boundary checks.
- `graders/criteria.md`: 3 to 6 numbered checks. Every criterion cites one or more verbatim `Source:` substrings from Baseline skills, examples, or docs and states the typical `Bare run:` failure.

## Running

Structural validation runs in `npm run test:unit` via `tests/skill-evals.test.mjs`, checking frontmatter schemas, skill and example file existence, `load` vs. `do_not_load` disjointness, no leaked skill names in prompts, verbatim `Source:` substring matches, and relative links:

```sh
node --test tests/skill-evals.test.mjs
```

Manual model evaluation runs one case at a time in a fresh history-free session with only skill loading enabled (no project edits). Record which skills and files the agent opened alongside its proposed plan or response, grade against `graders/routing-and-restraint.md` and `graders/criteria.md`, and run across both the primary model and a smaller model as described in [skill writing](../../docs/skill-writing.md). For multi-skill `handoff` and `backtrack` cases, grade routing as passing when the model loads the listed skills in handoff order within its response or loads the turn-1 entry specialist first and explicitly sequences the downstream specialist handoff before crossing into that stage while keeping every `do_not_load` skill unread.
