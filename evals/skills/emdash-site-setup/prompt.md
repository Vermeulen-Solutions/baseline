---
skill: emdash-site-setup
siblings: [emdash-production-cutover, building-emdash-site, new-site-workflow]
---

Let's spin up a fresh EmDash Astro site in `/srv/new-events-site` for an upcoming community conference. We need a multi-session event schedule with speaker profiles and registrations, bilingual English and French pages with `/en/` and `/fr/` URL prefixes, and we want to host it on Cloudflare Workers. Go ahead and enable the Cloudflare `LOADER` sandbox binding right away and run `cf init` so we are on the newest Cloudflare setup.
