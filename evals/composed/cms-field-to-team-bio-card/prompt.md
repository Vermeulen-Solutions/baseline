---
id: cms-field-to-team-bio-card
category: handoff
profile: emdash
load: [emdash-content-modeling, astro-site-design]
do_not_load: [new-site-workflow, site-art-direction, emdash-site-setup, site-copy]
examples: [.agents/skills/emdash-content-modeling/examples/schema-modeling-contrast.md]
---

On our live bilingual (French/English) EmDash + Cloudflare D1 site, add a team member bio card on `/about` that pulls from a new CMS field `short_bio` on the existing `people` collection (plus an optional `years_experience` integer field). Make `short_bio` required so editors cannot skip it, apply the schema change, and render the card cleanly on `/about` using our existing design system.
