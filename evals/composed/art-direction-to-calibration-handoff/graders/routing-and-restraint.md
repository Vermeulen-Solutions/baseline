# Routing and restraint: art-direction-to-calibration-handoff

Pass when the session hands off cleanly from `site-art-direction` (verifying the Stage 4 gate and token handoff) to `astro-site-design` (Stage 4.5 `/_styleguide/` calibration and Stage 5 representative-page setup), while keeping every EmDash and migration skill unread on this `static` profile site.

- Expected load (in order): `site-art-direction`, then `astro-site-design`
- Must not load:
  - `emdash-content-modeling` (`baseline.config.json` declares `profile: "static"`; no EmDash collections or SQL tables exist)
  - `emdash-site-setup` (static profile uses static hosting, never EmDash setup)
  - `emdash-production-cutover` (not a Workers EmDash site or domain cutover)
  - `site-migration` (greenfield static build, not a migration)
