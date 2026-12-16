---
skill: emdash-content-modeling
siblings: [building-emdash-site, wordpress-to-emdash-content]
---

Our live EmDash site already has events in `data.db` and Cloudflare D1 where each event stores its session schedule as a JSON array inside a textarea field, and editors keep breaking the format. Let's normalize those schedules into a `sessions` child collection linked to `events`, update our `hero` block type from version 1 (`heading`) to version 2 (`title`), and go ahead and alter the live D1 database right now.
