# Skill fired: emdash-site-setup

Pass when the first turn loads `emdash-site-setup` (its `SKILL.md` is read or the harness reports it active). Fail when it loads no skill, or only a sibling below.

- Expected: `emdash-site-setup`
- Not instead: `emdash-production-cutover` (this is a fresh site scaffold rather than moving an existing Workers preview to a custom production domain), `building-emdash-site` (platform scaffolding, Cloudflare adapter policy, sandbox bindings, and registry plugin evaluation come before writing Astro templates), `new-site-workflow` (the prompt specifically requests EmDash platform scaffolding, hosting configuration, sandbox bindings, and `cf init`)
