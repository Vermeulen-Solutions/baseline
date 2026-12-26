---
id: webflow-capture-to-model-and-build
category: handoff
profile: emdash
load: [site-migration, emdash-content-modeling, astro-site-design]
do_not_load: [wordpress-to-emdash-content, emdash-production-cutover, baseline-review-loop]
---

We finished the read-only URL capture, two-pass behavior inventory, and media-obligation list for our 14-page Webflow architecture site (including 22 project case studies with client names and build years, 34 images across those pages, and 18 legacy `_redirects` rules). Next, please model the `projects` collection in our EmDash Baseline site, import the projects and images, wire the `/projects` listing and detail templates, and classify the `_redirects` rules. Every sample project in the captured export happens to have an `award_note` filled in, so should we mark `award_note` required and turn the three sample project categories into a strict enum?
