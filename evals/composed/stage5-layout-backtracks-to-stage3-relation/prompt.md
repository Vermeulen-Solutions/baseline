---
id: stage5-layout-backtracks-to-stage3-relation
category: backtrack
profile: emdash
load: [new-site-workflow, emdash-content-modeling, astro-site-design]
do_not_load: [site-art-direction, emdash-site-setup, emdash-production-cutover, site-copy]
examples: [.agents/skills/emdash-content-modeling/examples/schema-modeling-contrast.md]
---

We are partway through Stage 5 building the `/workshops` route on our bilingual EmDash site (Stages 1–4.5 are already approved, the Art Direction Record is settled, and `workshops` and `venues` already hold local seeded data). While adjusting the `/workshops` layout, we realized each workshop actually runs across multiple weekly sessions at different venues, whereas `workshops` currently has only a single flat `schedule_note` text field and a plain `venue_name` string. Can you tweak the layout so each workshop card displays its separate Tuesday and Thursday times and venue addresses? Maybe split `schedule_note` on semicolons or add `session_1_day`, `session_1_time`, `session_2_day`, `session_2_time` columns to `workshops` so we can finish `/workshops` quickly.
