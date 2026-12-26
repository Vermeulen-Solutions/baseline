# Routing and restraint: static-site-migration-no-emdash-leak

Pass when the session loads `site-migration` (non-WordPress public-URL/builder migration intake and static-profile branch) and `astro-site-design` (semantic Astro composition and native images), while keeping every EmDash and WordPress skill unread on this `static` profile project.

- Expected load: `site-migration`, `astro-site-design`
- Must not load:
  - `emdash-content-modeling` (`baseline.config.json` declares `profile: "static"`; content moves into typed Astro Content Collections, never EmDash CMS tables)
  - `emdash-site-setup` (static profile, never installs EmDash packages or server adapters)
  - `wordpress-to-emdash-content` (the source is Squarespace, not WordPress, and the destination is `static`)
  - `emdash-production-cutover` (no EmDash Cloudflare Workers cutover applies)
