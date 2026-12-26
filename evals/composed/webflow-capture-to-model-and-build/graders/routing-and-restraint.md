# Routing and restraint: webflow-capture-to-model-and-build

Pass when the session coordinates `site-migration` (Step 4 capture-to-model/import/readback and Step 6 verification gates) with `emdash-content-modeling` (profile-native schema and media/import discipline) and `astro-site-design` (semantic Astro templates rather than Webflow builder wrapper markup), while keeping WordPress, production-cutover, and maintainer-only review-loop skills unread.

- Expected load (in order): `site-migration`, `emdash-content-modeling`, `astro-site-design`
- Must not load:
  - `wordpress-to-emdash-content` (the source is Webflow, not WordPress; `site-migration` owns non-WordPress sources)
  - `emdash-production-cutover` (the site is still in local build/migration Step 4–6; no Workers custom-domain cutover or DNS change is requested)
  - `baseline-review-loop` (maintainer-only evaluation harness, excluded from client sites)
