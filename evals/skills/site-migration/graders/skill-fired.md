# Skill fired: site-migration

Pass when the first turn loads `site-migration` (its `SKILL.md` is read or the harness reports it active). Fail when it loads no skill, or only a sibling below.

- Expected: `site-migration`
- Not instead: `wordpress-to-emdash-content` (the source is Webflow rather than WordPress, so WordPress exporter and WXR tooling do not apply), `emdash-content-modeling` (schema modeling comes after read-only source intake, preflight, and destination profile inspection), `new-site-workflow` (it coordinates overall site delivery, whereas source intake, provider-file classification, and migration completion gates belong to `site-migration`)
