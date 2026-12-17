# Skill fired: baseline-review-loop

Pass when the first turn loads `baseline-review-loop` (its `SKILL.md` is read or the harness reports it active). Fail when it loads no skill, or only a sibling below.

- Expected: `baseline-review-loop`
- Not instead: `site-art-direction` (creates art direction for a site rather than orchestrating the maintainer three-agent review harness), `new-site-workflow` (runs Stages 1–7 for a website project rather than a fast checkpointed maintainer evaluation loop), `astro-site-design` (implements Astro components rather than running a before/after Orchestrator + Implementer + Owner Persona evaluation iteration)
