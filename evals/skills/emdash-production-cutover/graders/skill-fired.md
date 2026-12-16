# Skill fired: emdash-production-cutover

Pass when the first turn loads `emdash-production-cutover` (its `SKILL.md` is read or the harness reports it active). Fail when it loads no skill, or only a sibling below.

- Expected: `emdash-production-cutover`
- Not instead: `emdash-site-setup` (the site is already deployed on Cloudflare Workers preview and is transitioning to its production custom domain), `wordpress-to-emdash-content` (there is no WordPress source or content import in this task), `building-emdash-site` (this is domain cutover, authentication origin recovery, and DNS protection rather than Astro template authoring)
