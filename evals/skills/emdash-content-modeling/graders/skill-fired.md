# Skill fired: emdash-content-modeling

Pass when the first turn loads `emdash-content-modeling` (its `SKILL.md` is read or the harness reports it active). Fail when it loads no skill, or only a sibling below.

- Expected: `emdash-content-modeling`
- Not instead: `building-emdash-site` (this task is brownfield database migration and versioned block evolution rather than building site queries or widgets), `wordpress-to-emdash-content` (there is no WordPress source or import; the site already runs on EmDash SQLite and D1)
