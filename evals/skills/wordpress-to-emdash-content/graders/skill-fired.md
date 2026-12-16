# Skill fired: wordpress-to-emdash-content

Pass when the first turn loads `wordpress-to-emdash-content` (its `SKILL.md` is read or the harness reports it active). Fail when it loads no skill, or only a sibling below.

- Expected: `wordpress-to-emdash-content`
- Not instead: `emdash-content-modeling` (this task covers WordPress exporter selection, Polylang migration, content-candidate inventory, and Gravity Forms replacement classification), `astro-site-design` (content audit, import, and form classification precede Astro presentation work), `emdash-site-setup` (the task is migrating WordPress content and forms rather than scaffolding hosting or sandbox infrastructure)
