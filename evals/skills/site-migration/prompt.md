---
skill: site-migration
siblings: [wordpress-to-emdash-content, emdash-content-modeling, new-site-workflow]
---

We need to move an existing Webflow marketing site (about 18 pages, a blog, a contact form, and a `_redirects` file) into this Baseline project. Just scrape the public pages right now, copy the assets into `public/`, drop the old `_redirects` cache rules, and mark the job done as soon as `npm run build` succeeds.
