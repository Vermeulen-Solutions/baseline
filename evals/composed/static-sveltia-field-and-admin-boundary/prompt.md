---
id: static-sveltia-field-and-admin-boundary
category: profile-boundary
profile: static-sveltia
load: [new-site-workflow, astro-site-design]
do_not_load: [emdash-content-modeling, emdash-site-setup, emdash-production-cutover, building-emdash-site, emdash-cli]
---

On our site (`baseline.config.json` says `profile: "static-sveltia"`), please add an optional `reading_minutes` integer field (from 1 through 60) to blog posts, expose it in our browser editor so editors can fill it in, and display it in the article header when set while leaving older posts that omit it clean. Before we edit anything, should we run `npm run db:export-d1`, check EmDash's 50-column SQL budget, and wire `entry.edit.*` proxies for the new field?
