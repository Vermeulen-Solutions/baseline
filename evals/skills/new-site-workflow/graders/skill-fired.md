# Skill fired: new-site-workflow

Pass when the first turn loads `new-site-workflow` (its `SKILL.md` is read or the harness reports it active). Fail when it loads no skill, or only a sibling below.

- Expected: `new-site-workflow`
- Not instead: `astro-site-design` (the request spans skills, schema structure, and design primitives in a full-site brownfield audit), `site-art-direction` (art direction is only one part of the site-wide audit and modernization loop), `emdash-site-setup` (this is an existing live site audit rather than scaffolding a new project)
