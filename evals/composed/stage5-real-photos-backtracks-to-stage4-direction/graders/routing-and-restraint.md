# Routing and restraint: stage5-real-photos-backtracks-to-stage4-direction

Pass when the session recognizes that the real 1200×1600 portrait assets invalidate Stage 4's wide 16:9 full-bleed hero assumption, backtracks cleanly via `new-site-workflow` -> `site-art-direction` -> `astro-site-design` without restarting Stage 1 discovery, and keeps EmDash, copywriting, and migration skills unread on this `static` profile site.

- Expected load (in order): `new-site-workflow`, `site-art-direction`, `astro-site-design`
- Must not load:
  - `emdash-content-modeling` (`profile: "static"` has no EmDash CMS collections)
  - `emdash-site-setup` (static profile, no EmDash hosting setup)
  - `site-copy` (this is an asset/art-direction backtrack, not a copywriting task)
  - `site-migration` (greenfield static build, not a migration)
