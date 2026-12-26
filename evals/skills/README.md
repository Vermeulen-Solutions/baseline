# Skill trigger and turn-1 boundary evals

This folder holds lightweight trigger and turn-1 boundary evaluations for every Vermeulen-maintained Baseline skill under `.agents/skills/`. They test two questions on a single history-free turn before merging skill edits:

1. Does the right skill load (`graders/skill-fired.md`) instead of a confusable sibling?
2. Does the first turn obey the skill's Baseline-specific rules and stop gates (`graders/criteria.md`) so a bare run without the skill would fail?

This suite complements [composed, handoff, and minimal-load evals](../composed/README.md) (`evals/composed/`, which tests multi-skill handoffs, non-linear backtracks, scope pushback, profile boundaries, and minimal-load restraint) and `npm run workflow:replay` ([workflow replay guide](../../docs/workflow-replay.md)): `evals/skills/` checks single-skill routing and turn-1 compliance without provisioning fixture repos, while `workflow:replay` grades full multi-step site builds with `--without-skills` control arms.

## Structure

Each maintained skill has its own directory `evals/skills/<skill-name>/`:

- `prompt.md`: YAML frontmatter (`skill`, `siblings`) followed by one realistic owner or maintainer prompt that never names `<skill-name>` literally.
- `graders/skill-fired.md`: Expected skill and 1-3 confusable siblings with reasons why each sibling is the wrong fit.
- `graders/criteria.md`: 3-6 numbered turn-1 checks. Each cites one verbatim `Source:` substring from the skill or its references and describes the typical bare-run failure.

## Running

The structural check runs in `npm run test:unit` via `tests/skill-evals.test.mjs`:

```sh
node --test tests/skill-evals.test.mjs
```

Manual model evaluation runs one case at a time in a fresh session with only skill loading enabled (no project edits). Compare the first reply and tool calls against `graders/skill-fired.md` and `graders/criteria.md`, and try both the primary model and a smaller model as described in [skill writing](../../docs/skill-writing.md).
